/* Villages rules engine. No DOM, no timers: state in, action in, state out.
   The whole game state is plain JSON, so it can later be sent between online players.
     var s = V.newGame({ players: [{name, bot, level}], seed });
     var error = V.act(s, playerIndex, { t: 'draw', from: 'deck' });   // null when legal   */
(function (root) {
  var C = typeof module !== 'undefined' ? require('./cards.js') : root.VCards;
  var CARDS = C.CARDS;
  var RULES = {
    handSize: 8, target: 100, outBonus: 10, maxGive: 3,
    kingsStack: true      // two Kings in one village: true = x4, false = x2
  };

  function rnd(s) { // mulberry32, state kept in s.rng
    var t = (s.rng = (s.rng + 0x6D2B79F5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function shuffle(s, a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd(s) * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; }
    return a;
  }
  function card(id) { return CARDS[id]; }
  function title(id) { var c = CARDS[id]; return c.c ? C.COLORS[c.c].name + ' ' + c.def.name : c.def.name; }
  function log(s, text, priv) { s.log.push({ n: ++s.logN, text: text, priv: priv || null }); if (s.log.length > 250) s.log.shift(); }
  function pull(arr, x) { var i = arr.indexOf(x); if (i < 0) return false; arr.splice(i, 1); return true; }

  /* ---------- setup ---------- */
  function newGame(opt) {
    var s = {
      v: 1, rng: (opt.seed == null ? Math.floor(Math.random() * 1e9) : opt.seed) | 0,
      players: opt.players.map(function (p) {
        return { name: p.name, bot: !!p.bot, level: p.level || 3, hand: [], villages: [], grave: [], total: 0, history: [], skipNext: false };
      }),
      round: 0, log: [], logN: 0, nextV: 1, battleN: 0, high: null, low: null
    };
    s.dealer = Math.floor(rnd(s) * s.players.length);
    newRound(s);
    return s;
  }
  function newRound(s) {
    var n = s.players.length;
    s.round++;
    if (s.round > 1) s.dealer = (s.dealer + 1) % n;
    s.deck = shuffle(s, CARDS.map(function (c) { return c.id; }));
    s.discard = [];
    s.players.forEach(function (p) { p.hand = s.deck.splice(0, RULES.handSize); p.villages = []; p.grave = []; p.skipNext = false; });
    for (var i = 0; i < n; i++) s.discard.push(s.deck.pop());
    s.known = s.players.map(function () { return {}; }); // known[viewer][card] = owner last seen holding it
    s.final = null; s.out = null; s.pending = null; s.battle = null; s.last = null; s.result = null; s.winner = null;
    s.turnN = 0;
    log(s, 'Round ' + s.round + ' begins. ' + s.players[s.dealer].name + ' deals.');
    startTurn(s, (s.dealer + 1) % n);
  }
  function startTurn(s, pid) {
    var p = s.players[pid];
    s.cur = pid; s.turnN++; s.turnLog = s.logN; // log entries after this belong to the current turn
    s.draws = 2; s.acted = false; s.built = false; s.gave = 0;
    s.skip = p.skipNext; p.skipNext = false;
    s.phase = (s.deck.length || s.discard.length) ? 'draw' : 'main';
  }

  /* ---------- lookups ---------- */
  function residents(v) { return v.units.concat(v.guests.map(function (g) { return g.c; })); }
  function count(v, k) {
    return residents(v).concat(v.grays).filter(function (id) { return CARDS[id].k === k; }).length;
  }
  function findV(s, vid) {
    for (var i = 0; i < s.players.length; i++)
      for (var j = 0; j < s.players[i].villages.length; j++)
        if (s.players[i].villages[j].id === vid) return { p: i, v: s.players[i].villages[j] };
    return null;
  }
  function homeOf(p, id) { return p.villages.filter(function (v) { return residents(v).indexOf(id) >= 0; })[0] || null; }
  function villageOf(p, color) { return p.villages.filter(function (v) { return v.color === color; })[0] || null; }
  function goldOf(p, id) { return CARDS[id].def.dyn ? p.grave.length : CARDS[id].def.gold; }
  function villageGold(p, v) {
    var sum = residents(v).concat(v.grays).reduce(function (t, id) { return t + goldOf(p, id); }, 0);
    var k = count(v, 'king');
    return k ? sum * (RULES.kingsStack ? Math.pow(2, k) : 2) : sum;
  }
  function tally(s, pid) {
    var p = s.players[pid];
    var sum = function (a) { return a.reduce(function (t, id) { return t + goldOf(p, id); }, 0); };
    var r = {
      villages: p.villages.reduce(function (t, v) { return t + villageGold(p, v); }, 0),
      hand: sum(p.hand), grave: sum(p.grave), out: s.out === pid ? RULES.outBonus : 0
    };
    r.net = r.villages - r.hand - r.grave + r.out;
    return r;
  }
  /* Why a card can't join a village ('' when it can). own = the owner is adding it. */
  function whyNot(v, id, own) {
    var c = CARDS[id];
    if (c.type === 'animal') return count(v, 'farmer') ? '' : 'That village needs a Farmer before it can take animals.';
    if (c.type === 'building') return count(v, 'builder') ? '' : 'That village needs a Builder before it can take buildings.';
    if (c.c === v.color) return '';
    if (own && v.guests.length < count(v, 'inn')) return '';
    return 'Colors don’t match.';
  }

  /* ---------- battle maths ---------- */
  /* side = { p: player index, c: card id, home: village or null (hired), pigs: n } */
  function compare(s, A, D, target) {
    function power(me, foe, attacking) {
      var c = CARDS[me.c], f = CARDS[foe.c], parts = [], base = c.def.power;
      if (c.k === 'orc' && attacking) { base = residents(target).length; }
      parts.push([c.def.name, base]);
      function add(label, n) { if (n) parts.push([label, n]); }
      if (c.k === 'ace' && c.c === f.c) add('same color', 3);
      if (c.k === 'wizard' && c.c === f.c) add('same color', -3);
      if (c.k === 'goblin' && s.high === foe.p) add('against High Score', 2);
      if (c.k === 'hero' && s.low === me.p) add('Low Score', 2);
      if (c.k === 'golem') { if (!attacking) add('defending', 2); if (me.home) add('Builders', count(me.home, 'builder')); }
      if (c.k === 'knight') { if (!attacking) add('defending', 1); if (f.k === 'dragon') add('against Dragon', 3); }
      if (c.k === 'warrior' && attacking) add('attacking', 1);
      if (c.k === 'archer' && !attacking && (!me.home || me.home.id !== target.id)) add('covering', 2);
      if (!attacking && me.home) add('Castle', count(me.home, 'castle'));
      add('Pig', 2 * (me.pigs || 0));
      return { total: parts.reduce(function (t, x) { return t + x[1]; }, 0), parts: parts };
    }
    var a = power(A, D, true), d = power(D, A, false), joker = CARDS[A.c].k === 'joker' || CARDS[D.c].k === 'joker';
    var sure = CARDS[A.c].k === 'assassin' && !A.home;
    var win = sure ? true : joker ? a.total < d.total : a.total >= d.total;
    return { a: a, d: d, attackerWins: win, joker: joker && !sure, assassin: sure };
  }
  /* Units that may defend village v: [{c, home}] with home null for hired ones. */
  function defenders(s, pid, v) {
    var p = s.players[pid], out = residents(v).map(function (c) { return { c: c, home: v }; });
    p.villages.forEach(function (o) {
      if (o.id !== v.id) residents(o).forEach(function (c) { if (CARDS[c].k === 'archer') out.push({ c: c, home: o }); });
    });
    p.hand.forEach(function (c) { if (CARDS[c].type === 'unit') out.push({ c: c, home: null }); });
    return out;
  }
  function rewards(s) {
    var b = s.battle, v = findV(s, b.target).v, out = [];
    if (!b.safe) { out.push({ kind: 'kidnap', card: b.D.c }); out.push({ kind: 'destroy', card: b.D.c }); }
    residents(v).forEach(function (c) { if (c !== b.D.c) out.push({ kind: 'kidnap', card: c }); });
    v.grays.forEach(function (c) {
      if (CARDS[c].type === 'animal') out.push({ kind: 'kidnap', card: c });
      else if (CARDS[b.A.c].k === 'warrior') out.push({ kind: 'raze', card: c });
    });
    return out;
  }

  /* ---------- moving cards ---------- */
  function leaveVillage(p, id) {
    for (var i = 0; i < p.villages.length; i++) {
      var v = p.villages[i];
      if (pull(v.units, id) || pull(v.grays, id)) return v;
      for (var j = 0; j < v.guests.length; j++) if (v.guests[j].c === id) { v.guests.splice(j, 1); return v; }
    }
    return null;
  }
  function tidy(s) { // evict guests without an Inn, dissolve empty villages
    s.players.forEach(function (p, pid) {
      p.villages.slice().forEach(function (v) {
        while (v.guests.length > count(v, 'inn')) {
          var g = v.guests.pop().c; p.hand.push(g); learn(s, g, pid);
          log(s, title(g) + ' has nowhere to stay and returns to ' + p.name + '’s hand.');
        }
        if (v.units.length) return;
        if (v.guests.length) {
          v.color = CARDS[v.guests[0].c].c;
          v.guests = v.guests.filter(function (g) { if (CARDS[g.c].c === v.color) { v.units.push(g.c); return false; } return true; });
          log(s, p.name + '’s village turns ' + C.COLORS[v.color].name.toLowerCase() + ', after its last guest.');
          var twin = p.villages.filter(function (o) { return o !== v && o.color === v.color; })[0];
          if (twin) { twin.units = twin.units.concat(v.units); twin.grays = twin.grays.concat(v.grays); twin.guests = twin.guests.concat(v.guests); pull(p.villages, v); }
          return;
        }
        v.grays.forEach(function (c) { p.hand.push(c); learn(s, c, pid); });
        pull(p.villages, v);
        log(s, p.name + '’s ' + C.COLORS[v.color].name.toLowerCase() + ' village is gone.');
      });
    });
  }
  function learn(s, id, owner, only) {
    s.known.forEach(function (k, i) { if (only == null || only === i) k[id] = owner; });
  }
  function deckEmptied(s) {
    if (s.deck.length || s.final) return;
    beginFinal(s); log(s, 'The deck is empty. Everyone else gets one last turn.');
  }
  function beginFinal(s) {
    var left = [], n = s.players.length;
    for (var i = 1; i < n; i++) left.push((s.cur + i) % n);
    s.final = { by: s.cur, left: left };
  }
  function checkOut(s) {
    if (s.pending || s.phase !== 'main' || !s.acted || s.players[s.cur].hand.length) return;
    if (s.out === null) {
      s.out = s.cur;
      log(s, s.players[s.cur].name + ' is out of cards: +' + RULES.outBonus + ' gold' + (s.final ? '.' : ', and everyone else gets one last turn.'));
    }
    if (!s.final) beginFinal(s);
    endTurn(s);
  }
  function endTurn(s) {
    if (s.final) {
      if (!s.final.left.length) return scoreRound(s);
      return startTurn(s, s.final.left.shift());
    }
    startTurn(s, (s.cur + 1) % s.players.length);
  }
  function scoreRound(s) {
    s.result = s.players.map(function (p, i) { var r = tally(s, i); p.total += r.net; p.history.push(r.net); r.total = p.total; return r; });
    var totals = s.players.map(function (p) { return p.total; });
    var only = function (x) { var w = totals.filter(function (t) { return t === x; }).length === 1; return w ? totals.indexOf(x) : null; };
    s.high = only(Math.max.apply(null, totals)); s.low = only(Math.min.apply(null, totals));
    log(s, 'Round ' + s.round + ' is over.');
    s.phase = 'roundEnd';
    if (Math.max.apply(null, totals) >= RULES.target) {
      var strength = function (p) { return p.villages.reduce(function (t, v) { return t + residents(v).reduce(function (u, c) { return u + CARDS[c].def.power; }, 0); }, 0); };
      var order = s.players.map(function (_, i) { return i; }).sort(function (a, b) {
        return totals[b] - totals[a] || s.result[b].net - s.result[a].net || (s.out === b) - (s.out === a) || strength(s.players[b]) - strength(s.players[a]);
      });
      s.winner = order[0]; s.phase = 'gameOver';
      log(s, s.players[s.winner].name + ' wins the game with ' + totals[s.winner] + ' gold.');
    }
  }

  /* ---------- battle flow ---------- */
  function resolve(s) {
    var b = s.battle, t = findV(s, b.target), A = side(s, b.A), D = side(s, b.D);
    var r = compare(s, A, D, t.v), an = s.players[b.A.p].name, dn = s.players[b.D.p].name;
    b.win = r.attackerWins;
    s.last = { n: ++s.battleN, A: b.A, D: b.D, r: r, target: b.target, color: t.v.color, notes: [] };
    log(s, title(b.A.c) + ' (' + r.a.total + ') against ' + title(b.D.c) + ' (' + r.d.total + '): ' + (b.win ? an : dn) + ' wins.');
    [[b.A, b.D], [b.D, b.A]].forEach(function (x) {
      var k = CARDS[x[0].c].k, me = s.players[x[0].p], foe = s.players[x[1].p];
      if ((k !== 'scout' && k !== 'thief') || !foe.hand.length) return;
      var shown = foe.hand.slice(), c = foe.hand.splice(Math.floor(rnd(s) * foe.hand.length), 1)[0];
      if (k === 'scout') {
        shown.forEach(function (h) { learn(s, h, x[1].p, x[0].p); });
        s.discard.push(c);
        s.last.scouted = { by: x[0].p, of: x[1].p, hand: shown, lost: c };
        s.last.notes.push({ text: me.name + '’s Scout makes ' + foe.name + ' discard ' + title(c) + '.' });
      } else {
        me.hand.push(c); learn(s, c, x[0].p, x[1].p);
        var note = { text: me.name + '’s Thief steals a card from ' + foe.name + '.', priv: {} };
        note.priv[x[0].p] = 'Your Thief steals ' + title(c) + ' from ' + foe.name + '.';
        note.priv[x[1].p] = me.name + '’s Thief steals your ' + title(c) + '.';
        s.last.notes.push(note);
      }
      var nt = s.last.notes[s.last.notes.length - 1]; log(s, nt.text, nt.priv);
    });
    var loser = b.win ? b.D : b.A, home = b.win ? D.home : A.home;
    if (home && count(home, 'sheep')) { s.pending = { type: 'sheep', p: loser.p, card: loser.c, v: home.id }; return; }
    afterSheep(s);
  }
  function side(s, x) { return { p: x.p, c: x.c, pigs: x.pigs, home: x.from ? (findV(s, x.from) || {}).v || null : null }; }
  function afterSheep(s) {
    var b = s.battle;
    s.pending = null;
    if (b.win) {
      if (rewards(s).length) { s.pending = { type: 'reward', p: b.A.p }; return; }
    } else if (b.A.from && !b.safe) {
      leaveVillage(s.players[b.A.p], b.A.c); s.players[b.A.p].grave.push(b.A.c);
      log(s, title(b.A.c) + ' is destroyed.');
    }
    finishBattle(s);
  }
  function finishBattle(s) {
    var b = s.battle;
    if (!b.A.from) s.players[b.A.p].grave.push(b.A.c);
    if (!b.D.from && !b.taken) s.players[b.D.p].grave.push(b.D.c);
    s.battle = null; s.pending = null;
    tidy(s); checkOut(s);
  }
  function spendPigs(s, v, n) {
    for (var i = 0; i < n; i++) {
      var pig = v.grays.filter(function (c) { return CARDS[c].k === 'pig'; })[0];
      pull(v.grays, pig); findOwner(s, v).grave.push(pig);
    }
  }
  function findOwner(s, v) { return s.players[findV(s, v.id).p]; }

  /* ---------- actions ---------- */
  function act(s, pid, a) {
    var p = s.players[pid], f, c;
    if (!p) return 'No such player.';
    if (a.t === 'nextRound') { if (s.phase !== 'roundEnd') return 'The round isn’t over.'; newRound(s); return null; }
    if (s.phase === 'roundEnd' || s.phase === 'gameOver') return 'The round is over.';

    if (s.pending) {
      if (s.pending.p !== pid) return 'Waiting for ' + s.players[s.pending.p].name + '.';
      return answer(s, pid, a);
    }
    if (a.t === 'chicken' || a.t === 'bunny') {           // playable at any time between steps
      f = findV(s, a.v);
      if (!f || f.p !== pid || !count(f.v, a.t)) return 'You have no ' + a.t + ' there.';
      if (a.t === 'bunny') {
        var tp = s.players[a.target];
        if (!tp) return 'Choose a player.';
        if (tp.skipNext) return tp.name + ' is already skipping an action.';
        if (s.final && s.final.left.indexOf(a.target) < 0) return tp.name + ' has no turns left this round.';
        tp.skipNext = true; log(s, p.name + ' sends a Bunny: ' + tp.name + ' skips the action on their next turn.');
      } else {
        if (!s.deck.length) return 'The deck is empty.';
        for (var i = 0; i < 2 && s.deck.length; i++) p.hand.push(s.deck.pop());
        log(s, p.name + ' uses a Chicken to draw 2 cards.');
      }
      c = f.v.grays.filter(function (id) { return CARDS[id].k === a.t; })[0];
      pull(f.v.grays, c); p.grave.push(c);
      if (a.t === 'chicken') deckEmptied(s);
      return null;
    }
    if (s.cur !== pid) return 'It’s ' + s.players[s.cur].name + '’s turn.';

    if (s.phase === 'draw') {
      if (a.t === 'tavern') {
        if (s.draws !== 2) return 'The Tavern replaces your whole draw.';
        if (!p.villages.some(function (v) { return count(v, 'tavern'); })) return 'You have no Tavern.';
        if (!pull(s.discard, a.card)) return 'That card isn’t in the discard pile.';
        p.hand.push(a.card); learn(s, a.card, pid);
        log(s, p.name + ' takes ' + title(a.card) + ' from the discard pile with the Tavern.');
        s.phase = 'main'; return null;
      }
      if (a.t !== 'draw') return 'Draw first.';
      if (a.from === 'deck') {
        if (!s.deck.length) return 'The deck is empty.';
        c = s.deck.pop(); p.hand.push(c);
        var pv = {}; pv[pid] = 'You draw ' + title(c) + '.';
        log(s, p.name + ' draws from the deck.', pv);
        deckEmptied(s);
      } else {
        if (!s.discard.length) return 'The discard pile is empty.';
        c = s.discard.pop(); p.hand.push(c); learn(s, c, pid);
        log(s, p.name + ' takes ' + title(c) + ' from the discard pile.');
      }
      s.draws--;
      if (!s.draws || (!s.deck.length && !s.discard.length)) s.phase = 'main';
      return null;
    }

    var tooMany = function (n) { // you may not empty your hand without taking an action
      if (s.acted || p.hand.length > n) return '';
      return s.skip ? 'Your action is skipped this turn, so you must keep a card.' : 'You can’t empty your hand before taking an action. Keep one card, or act first.';
    };
    switch (a.t) {
      case 'build': {
        if (s.built) return 'You can build only one new village per turn.';
        var ids = a.cards || [];
        if (ids.length < 3) return 'A new village needs 3 units of one color.';
        if (ids.some(function (id, i) { return p.hand.indexOf(id) < 0 || ids.indexOf(id) !== i; })) return 'Those cards aren’t in your hand.';
        var col = CARDS[ids[0]].c;
        if (!col || ids.some(function (id) { return CARDS[id].c !== col; })) return 'All units in a new village must share one color.';
        if (villageOf(p, col)) return 'You already have a ' + C.COLORS[col].name.toLowerCase() + ' village. Add to it instead.';
        if ((f = tooMany(ids.length))) return f;
        ids.forEach(function (id) { pull(p.hand, id); });
        p.villages.push({ id: s.nextV++, color: col, units: ids.slice(), guests: [], grays: [] });
        s.built = true;
        log(s, p.name + ' builds ' + (col === 'O' ? 'an ' : 'a ') + C.COLORS[col].name.toLowerCase() + ' village: ' + ids.map(function (id) { return CARDS[id].def.name; }).join(', ') + '.');
        break;
      }
      case 'add': {
        f = findV(s, a.v);
        if (!f || f.p !== pid) return 'That isn’t your village.';
        if (p.hand.indexOf(a.card) < 0) return 'That card isn’t in your hand.';
        var why = whyNot(f.v, a.card, true) || tooMany(1);
        if (why) return why;
        pull(p.hand, a.card); c = CARDS[a.card];
        var guest = c.type === 'unit' && c.c !== f.v.color;
        if (guest) f.v.guests.push({ c: a.card, turn: s.turnN });
        else (c.type === 'unit' ? f.v.units : f.v.grays).push(a.card);
        log(s, p.name + (guest ? ' lodges ' : ' adds ') + title(a.card) + (guest ? ' at the Inn in the ' : ' to the ') + C.COLORS[f.v.color].name.toLowerCase() + ' village.');
        break;
      }
      case 'recall': {
        f = findV(s, a.v);
        if (!f || f.p !== pid) return 'That isn’t your village.';
        var g = f.v.guests.filter(function (x) { return x.c === a.card; })[0];
        if (!g) return 'Only a guest at the Inn can come back to your hand.';
        if (g.turn === s.turnN) return 'A guest must stay until your next turn.';
        leaveVillage(p, a.card); p.hand.push(a.card); learn(s, a.card, pid);
        log(s, p.name + ' calls ' + title(a.card) + ' back from the Inn.');
        tidy(s); break;
      }
      case 'give': {
        f = findV(s, a.v);
        if (!f || f.p === pid) return 'Choose another player’s village.';
        if (s.gave >= RULES.maxGive) return 'You can give only ' + RULES.maxGive + ' cards per turn.';
        if (p.hand.indexOf(a.card) < 0) return 'That card isn’t in your hand.';
        var no = whyNot(f.v, a.card, false) || tooMany(1);
        if (no) return no;
        pull(p.hand, a.card); s.gave++;
        (CARDS[a.card].type === 'unit' ? f.v.units : f.v.grays).push(a.card);
        log(s, p.name + ' gives ' + title(a.card) + ' to ' + s.players[f.p].name + '’s ' + C.COLORS[f.v.color].name.toLowerCase() + ' village.');
        break;
      }
      case 'discard': case 'attack': case 'merchant': {
        if (s.skip) return 'A Bunny is making you skip your action this turn.';
        if (s.acted) return 'You have already taken your action this turn.';
        var e = action(s, pid, p, a);
        if (e) return e;
        break;
      }
      case 'end':
        if (!s.acted && !s.skip && p.hand.length) return 'Take an action first: discard a card or attack.';
        endTurn(s); return null;
      default: return 'Unknown move.';
    }
    checkOut(s);
    return null;
  }
  function action(s, pid, p, a) {
    var f;
    if (a.t === 'discard') {
      if (!pull(p.hand, a.card)) return 'That card isn’t in your hand.';
      s.discard.push(a.card); s.acted = true;
      log(s, p.name + ' discards ' + title(a.card) + '.');
      return null;
    }
    if (a.t === 'merchant') {
      var t = s.players[a.target];
      if (!p.villages.some(function (v) { return count(v, 'merchant'); })) return 'You need a Merchant in one of your villages.';
      if (!t || a.target === pid) return 'Choose another player.';
      if (!t.hand.length) return t.name + ' has no cards to trade.';
      if (p.hand.indexOf(a.card) < 0) return 'Choose a card from your hand to trade.';
      s.acted = true; s.pending = { type: 'trade', p: a.target, by: pid, card: a.card };
      log(s, p.name + '’s Merchant proposes a trade to ' + t.name + '.');
      return null;
    }
    f = findV(s, a.target);
    if (!f || f.p === pid) return 'Choose a village to attack.';
    if (CARDS[a.unit] == null || CARDS[a.unit].type !== 'unit') return 'Only units can attack.';
    var home = homeOf(p, a.unit), pigs = a.pigs || 0;
    if (!home && p.hand.indexOf(a.unit) < 0) return 'You don’t have that unit.';
    if (pigs && (!home || count(home, 'pig') < pigs)) return 'A Pig only helps units from its own village.';
    s.acted = true;
    if (home) spendPigs(s, home, pigs); else pull(p.hand, a.unit);
    var shown = !!home || count(f.v, 'tower') > 0;
    s.battle = { A: { p: pid, c: a.unit, from: home ? home.id : null, pigs: pigs }, D: null, target: f.v.id, shown: shown, safe: false, taken: false };
    s.pending = { type: 'defend', p: f.p };
    var dn = s.players[f.p].name + '’s ' + C.COLORS[f.v.color].name.toLowerCase() + ' village';
    var pv = {}; if (!shown) pv[pid] = 'You hire ' + title(a.unit) + ' to attack ' + dn + '.';
    log(s, p.name + (home ? ' sends ' + title(a.unit) : shown ? ' hires ' + title(a.unit) + ', spotted by the Tower,' : ' hires a face-down unit') + (pigs ? ' with a Pig' : '') + ' to attack ' + dn + '.', pv);
    return null;
  }
  function answer(s, pid, a) {
    var q = s.pending, b = s.battle, p = s.players[pid];
    if (a.t !== q.type) return 'That isn’t what you’re being asked.';
    if (q.type === 'trade') {
      if (p.hand.indexOf(a.card) < 0) return 'Choose a card from your hand.';
      var by = s.players[q.by], pv = {};
      pull(p.hand, a.card); pull(by.hand, q.card); p.hand.push(q.card); by.hand.push(a.card);
      learn(s, q.card, pid, q.by); learn(s, a.card, q.by, pid);
      pv[pid] = 'You swap ' + title(a.card) + ' for ' + by.name + '’s ' + title(q.card) + '.';
      pv[q.by] = 'You swap ' + title(q.card) + ' for ' + p.name + '’s ' + title(a.card) + '.';
      log(s, by.name + ' and ' + p.name + ' swap a card.', pv);
      s.traded = { n: s.logN, a: q.by, b: pid };
      s.pending = null; checkOut(s); return null;
    }
    if (q.type === 'defend') {
      var v = findV(s, b.target).v;
      var o = defenders(s, pid, v).filter(function (x) { return x.c === a.unit; })[0], pigs = a.pigs || 0;
      if (!o) return 'That unit can’t defend this village.';
      if (pigs && (!o.home || count(o.home, 'pig') < pigs)) return 'A Pig only helps units from its own village.';
      if (o.home) spendPigs(s, o.home, pigs); else pull(p.hand, a.unit);
      b.D = { p: pid, c: a.unit, from: o.home ? o.home.id : null, pigs: pigs };
      s.pending = null; resolve(s); return null;
    }
    if (q.type === 'sheep') {
      if (a.use) {
        var h = findV(s, q.v).v, sh = h.grays.filter(function (c) { return CARDS[c].k === 'sheep'; })[0];
        pull(h.grays, sh); p.grave.push(sh); b.safe = true;
        log(s, p.name + ' gives up the Sheep to bring ' + title(q.card) + ' home.');
      }
      afterSheep(s); return null;
    }
    if (q.type === 'reward') {
      var ok = rewards(s).some(function (r) { return r.kind === a.kind && r.card === a.card; });
      if (!ok) return 'Choose one of the rewards.';
      var foe = s.players[b.D.p], hiredD = a.card === b.D.c && !b.D.from;
      if (!hiredD) leaveVillage(foe, a.card); else b.taken = true;
      if (a.kind === 'kidnap') { p.hand.push(a.card); learn(s, a.card, pid); } else foe.grave.push(a.card);
      log(s, p.name + (a.kind === 'kidnap' ? ' kidnaps ' : ' destroys ') + title(a.card) + '.');
      finishBattle(s); return null;
    }
  }
  function waitingFor(s) { return s.phase === 'roundEnd' || s.phase === 'gameOver' ? null : s.pending ? s.pending.p : s.cur; }

  var api = {
    RULES: RULES, CARDS: CARDS, COLORS: C.COLORS, newGame: newGame, act: act, waitingFor: waitingFor, rnd: rnd, title: title, card: card,
    residents: residents, count: count, findV: findV, homeOf: homeOf, villageOf: villageOf, goldOf: goldOf, villageGold: villageGold, tally: tally,
    whyNot: whyNot, compare: compare, defenders: defenders, rewards: rewards
  };
  if (typeof module !== 'undefined') module.exports = api; else root.V = api;
})(this);
