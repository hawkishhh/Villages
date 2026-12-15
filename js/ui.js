/* Browser interface. Seat 0 is the person; every other seat is a bot. */
(function () {
  var CARDS = V.CARDS, ME = 0, SAVE = 'villages-game', PREFS = 'villages-setup';
  var BOTS = ['Maud', 'Osric', 'Wilfred', 'Hilda'], STEP = 750;
  var s = null, sel = [], aim = null, pigs = 0, shownBattle = 0, shownTrade = 0, timer = 0, toastT = 0, dlg = null;
  var $ = function (q) { return document.querySelector(q); };
  var esc = function (t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var store = { get: function (k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set: function (k, v) { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch (e) {} } };
  var setup = store.get(PREFS) || { n: 2, level: [3, 3, 3, 3] };
  var col = function (c) { return V.COLORS[c].name.toLowerCase(); };
  var nm = function (i) { return i === ME ? 'You' : s.players[i].name; };
  var plural = function (n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); };

  /* ---------- drawing ---------- */
  function cardHTML(id, o) {
    o = o || {};
    var c = CARDS[id], g = o.p && c.def.dyn ? V.goldOf(o.p, id) : c.def.dyn ? '?' : c.def.gold;
    var cls = 'card' + (c.c ? ' c' + c.c : '') + (o.big ? ' big' : '') + (o.sel ? ' sel' : '') + (o.ring ? ' ring' : '') + (o.guest ? ' guest' : '');
    var tag = o.still ? 'div' : 'button';
    return '<' + tag + ' class="' + cls + '"' + (o.still ? '' : ' type="button" data-do="' + (o.act || 'look') + '" data-c="' + id + '"' + (o.sel != null ? ' aria-pressed="' + !!o.sel + '"' : '')) +
      ' title="' + esc(V.title(id) + ': ' + c.def.text) + '">' + (c.type === 'unit' ? '<span class="pw" aria-label="power">' + c.def.power + '</span>' : '') +
      '<span class="gd" aria-label="gold">' + g + '</span><svg viewBox="0 0 64 64" aria-hidden="true">' + VIcons[c.k] + '</svg><b>' + c.def.name + '</b>' + (o.big ? '<p>' + c.def.text + '</p>' : '') + '</' + tag + '>';
  }
  function backHTML(big) { return '<div class="card back' + (big ? ' big' : '') + '"><svg viewBox="0 0 64 64" aria-hidden="true">' + VIcons.inn + '</svg></div>'; }
  function villageHTML(pid, v) {
    var p = s.players[pid], on = aim && aim.villages && aim.villages.indexOf(v.id) >= 0, act = pid === ME ? 'mine' : 'look';
    var one = function (id, guest) { return cardHTML(id, { p: p, act: act, guest: guest, sel: pid === ME ? sel.indexOf(id) >= 0 : null, ring: s.battle && s.battle.A.c === id && s.battle.A.from }); };
    return '<div class="village' + (on ? ' aim' : '') + '" style="--v:var(--' + v.color + ')" data-v="' + v.id + '"' + (on ? ' tabindex="0" role="button" aria-label="Choose ' + esc(nm(pid)) + ' ' + col(v.color) + ' village"' : '') + '><header><span>' + V.COLORS[v.color].name + '</span><span>' + V.villageGold(p, v) + ' gold</span></header><div class="cards">' +
      v.units.map(function (c) { return one(c); }).join('') + v.grays.map(function (c) { return one(c); }).join('') + v.guests.map(function (g) { return one(g.c, true); }).join('') + '</div></div>';
  }
  function tags(i) { return (s.high === i ? '<span class="tag hi">High Score</span>' : '') + (s.low === i ? '<span class="tag">Low Score</span>' : '') + (s.players[i].skipNext ? '<span class="tag">Skips next action</span>' : '') + (s.out === i ? '<span class="tag hi">Out first</span>' : ''); }
  function sortHand(h) {
    var o = 'ROYGBP';
    return h.slice().sort(function (a, b) { var x = CARDS[a], y = CARDS[b]; return (x.c ? o.indexOf(x.c) : 9) - (y.c ? o.indexOf(y.c) : 9) || y.def.power - x.def.power || a - b; });
  }
  function render() {
    if (!s) return renderStart();
    if (!$('.table')) $('#app').innerHTML = '<main class="table"><div class="top"></div><section class="foes" aria-label="Opponents"></section><section class="mid"></section><section class="mine" aria-label="Your villages"></section><section class="dock"><div class="bar"></div><div class="hand" aria-label="Your hand"></div></section><aside class="log"><h2>What happened</h2><ol></ol></aside></main>';
    var me = s.players[ME], wait = V.waitingFor(s);
    sel = sel.filter(function (c) { return me.hand.indexOf(c) >= 0 || me.villages.some(function (v) { return V.residents(v).concat(v.grays).indexOf(c) >= 0; }); });
    $('.top').innerHTML = '<h1>Villages</h1><span>Round ' + s.round + '</span><button type="button" data-do="rules">Rules</button><button type="button" data-do="quit">New game</button>';
    var foes = $('.foes'); foes.style.setProperty('--n', Math.min(s.players.length - 1, window.innerWidth < 1250 ? 2 : 4));
    foes.innerHTML = s.players.map(function (p, i) {
      if (i === ME) return '';
      var on = aim && aim.players && aim.players.indexOf(i) >= 0;
      return '<div class="foe' + (s.cur === i && wait !== null ? ' turn' : '') + (on ? ' aim' : '') + '" data-p="' + i + '"' + (on ? ' tabindex="0" role="button" aria-label="Choose ' + esc(p.name) + '"' : '') + '><div class="who"><h2>' + esc(p.name) + '</h2><small>' + VAI.LEVELS[p.level] + ', ' + plural(p.hand.length, 'card') + (p.grave.length ? ', ' + p.grave.length + ' lost' : '') + '</small>' + tags(i) + '<span class="tot">' + p.total + ' gold</span></div><div class="villages">' +
        (p.villages.map(function (v) { return villageHTML(i, v); }).join('') || '<span class="empty">No villages yet</span>') + '</div></div>';
    }).join('');
    var drawing = wait === ME && s.phase === 'draw' && !s.pending, top = s.discard[s.discard.length - 1];
    $('.mid').innerHTML = '<div class="pile' + (drawing && s.deck.length ? ' go' : '') + '"><button type="button" data-do="deck" aria-label="Draw from the deck">' + (s.deck.length ? backHTML() : '<div class="slot"></div>') + '</button>Deck, ' + s.deck.length + '</div>' +
      '<div class="pile' + (drawing && top != null ? ' go' : '') + '">' + (top != null ? cardHTML(top, { act: 'discardpile' }) : '<div class="slot"></div>') + 'Discard, ' + s.discard.length + '</div><div class="say" aria-live="polite">' + status(wait) + '</div>';
    var t = V.tally(s, ME);
    var mine = $('.mine'); mine.className = 'mine' + (s.cur === ME ? ' turn' : '');
    mine.innerHTML = '<div class="who"><h2>You</h2><span class="tot">' + me.total + ' gold</span><small>this round so far: ' + String(t.net).replace('-', '\u2212') + (me.grave.length ? ' (graveyard −' + t.grave + ')' : '') + '</small>' + tags(ME) + '</div><div class="villages">' + (me.villages.map(function (v) { return villageHTML(ME, v); }).join('') || '<span class="empty">Lay down 3 units of one color to build your first village.</span>') + '</div>';
    $('.bar').innerHTML = bar(wait);
    var prev = null;
    $('.hand').innerHTML = sortHand(me.hand).map(function (c) { var k = CARDS[c].c, gap = prev !== null && prev !== k ? '<span class="gap"></span>' : ''; prev = k; return gap + cardHTML(c, { big: true, act: 'hand', p: me, sel: sel.indexOf(c) >= 0 }); }).join('');
    $('.log ol').innerHTML = s.log.slice(-60).reverse().map(function (l) { var pv = l.priv && l.priv[ME]; return '<li' + (pv ? ' class="me"' : '') + '>' + esc(you(pv || l.text)) + '</li>'; }).join('');
  }
  function you(t) { // the engine writes in the third person; the person is called "You"
    return t.replace(/^You (draws|takes|discards|builds|adds|gives|hires|sends|uses|kidnaps|destroys|calls|lodges|deals|wins)\b/, function (m, v) { return 'You ' + (v === 'discards' || v === 'destroys' ? v.replace(/s$|es$/, '') : v.replace(/s$/, '')); })
      .replace('You discard', 'You discard').replace(/^You gives? up/, 'You give up').replace(/\. You deals\./, '. You deal.').replace(/You is out/, 'You are out').replace(/: You wins/, ': you win').replace(/to You’s/, 'to your').replace(/You’s/g, function (m, i) { return i ? 'your' : 'Your'; })
      .replace(/: You skips the action on their/, ': you skip the action on your').replace(/makes You discard/, 'makes you discard').replace(/from You\b/, 'from you').replace(/trade to You\b/, 'trade to you').replace(/and You swap/, 'and you swap').replace(/You destroies/, 'You destroy');
  }
  function status(wait) {
    var last = s.final ? (s.final.by === s.cur ? 'This is the last round of turns: everyone else gets one more.' : 'Final turns. Anything left in hand counts against its owner.') : '';
    if (wait === null) return '<h3>Round over</h3>';
    if (s.pending) return '<h3>' + (wait === ME ? 'Your decision' : esc(nm(wait)) + ' is deciding') + '</h3><p>' + esc(you(s.log[s.log.length - 1].text)) + '</p>';
    if (wait !== ME) return '<h3>' + esc(nm(wait)) + '’s turn</h3><p>' + esc(you((s.log[s.log.length - 1].priv || {})[ME] || s.log[s.log.length - 1].text)) + '</p>' + (last ? '<p>' + last + '</p>' : '');
    var h = s.phase === 'draw' ? (s.draws === 2 ? 'Your turn: draw 2 cards' : 'Draw 1 more card') : s.acted ? 'Action taken. Play more cards or end your turn' : s.skip ? 'A Bunny skips your action this turn' : 'Play cards, then take one action';
    return '<h3>' + h + '</h3><p>' + (last || (s.phase === 'draw' ? 'Take from the deck or the top of the discard pile, in any mix.' : s.acted || s.skip ? 'You can still build, add and give.' : 'Your action is either a discard or an attack.')) + '</p>';
  }

  /* ---------- what can be done with the current selection ---------- */
  function bar(wait) {
    var me = s.players[ME], b = [], text = '', add = function (label, d, alt) { b.push('<button type="button" class="btn' + (alt ? ' alt' : '') + '" data-do="' + d + '">' + label + '</button>'); };
    var free = !s.pending && wait !== null;
    if (aim) {
      text = aim.text;
      if (aim.pigs) b.push('<button type="button" class="btn alt' + (pigs ? ' on' : '') + '" data-do="pig" aria-pressed="' + !!pigs + '">Pig +' + (pigs || 1) * 2 + (aim.pigs > 1 && pigs ? ' (' + pigs + ')' : '') + '</button>');
      add('Cancel', 'cancel', 1);
      return '<p>' + text + '</p>' + b.join('');
    }
    var turn = free && wait === ME && s.phase === 'main', one = sel.length === 1 ? sel[0] : null, c = one != null ? CARDS[one] : null, inHand = one != null && me.hand.indexOf(one) >= 0;
    var act = turn && !s.acted && !s.skip;
    if (c) text = '<b>' + V.title(one) + '.</b> ' + c.def.text;
    if (sel.length && sel.every(function (x) { return me.hand.indexOf(x) >= 0; })) {
      if (turn) {
        var cols = sel.map(function (x) { return CARDS[x].c; }), same = cols[0] && cols.every(function (x) { return x === cols[0]; });
        if (sel.length > 1) text = plural(sel.length, 'card') + ' selected.';
        if (same && !V.villageOf(me, cols[0])) {
          if (sel.length >= 3) { if (s.built) text += ' You can build only one new village per turn.'; else add('Build ' + (cols[0] === 'O' ? 'an ' : 'a ') + col(cols[0]) + ' village', 'build'); }
          else text += ' Select ' + (3 - sel.length) + ' more ' + col(cols[0]) + ' to build.';
        }
        me.villages.forEach(function (v) {
          var room = V.count(v, 'inn') - v.guests.length, guests = sel.filter(function (x) { return CARDS[x].c && CARDS[x].c !== v.color; }).length;
          if (sel.every(function (x) { return !V.whyNot(v, x, true); }) && guests <= room) add((guests ? 'Lodge at the Inn in ' : 'Add to ') + col(v.color), 'add:' + v.id);
        });
        if (one != null) {
          if (act) { add('Discard', 'discard'); if (c.type === 'unit' && targets().length) add('Hire to attack', 'attack', 1); if (me.villages.some(function (v) { return V.count(v, 'merchant'); })) add('Trade', 'trade', 1); }
          if (s.gave < 3 && givable(one).length) add('Give away', 'give', 1);
        }
      }
    } else if (one != null && !inHand) {
      var v = V.homeOf(me, one) || me.villages.filter(function (x) { return x.grays.indexOf(one) >= 0; })[0];
      if (act && c.type === 'unit' && targets().length) add('Send to attack', 'attack');
      if (turn && v.guests.some(function (g) { return g.c === one && g.turn !== s.turnN; })) add('Call back to hand', 'recall:' + v.id, 1);
      if (free && c.k === 'chicken' && s.deck.length) add('Use Chicken', 'chicken:' + v.id);
      if (free && c.k === 'bunny') add('Use Bunny', 'bunny:' + v.id);
    }
    if (free && wait === ME && s.phase === 'draw' && s.draws === 2 && s.discard.length && me.villages.some(function (v) { return V.count(v, 'tavern'); })) add('Use Tavern', 'tavern', 1);
    if (turn && (s.acted || s.skip || !me.hand.length)) add('End turn', 'end', !!sel.length);
    if (!text) text = turn ? (s.acted || s.skip ? '' : 'Select cards in your hand, or a unit in one of your villages.') : '';
    return '<p>' + text + '</p>' + b.join('');
  }
  function targets() { var r = []; s.players.forEach(function (p, i) { if (i !== ME) p.villages.forEach(function (v) { r.push(v.id); }); }); return r; }
  function givable(id) { var r = []; s.players.forEach(function (p, i) { if (i !== ME) p.villages.forEach(function (v) { if (!V.whyNot(v, id, false)) r.push(v.id); }); }); return r; }

  /* ---------- flow ---------- */
  function toast(t) { var e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { e.classList.remove('on'); }, 3200); }
  function doIt(a, pid) {
    var err = V.act(s, pid == null ? ME : pid, a);
    if (err) { toast(err); return false; }
    aim = null; pigs = 0; if (pid == null) sel = [];
    next(); return true;
  }
  function next() {
    clearTimeout(timer);
    if (!s) return;
    store.set(SAVE, s.phase === 'gameOver' ? null : { s: s, b: shownBattle, t: shownTrade });
    var w = V.waitingFor(s);
    if (aim && w !== ME) { aim = null; }
    render();
    if (s.last && s.last.n > shownBattle) { shownBattle = s.last.n; return battleDialog(); }
    if (s.traded && s.traded.n > shownTrade) { shownTrade = s.traded.n; if (s.traded.a === ME || s.traded.b === ME) toast(s.log.filter(function (l) { return l.n === s.traded.n; })[0].priv[ME]); }
    if (w === null) return scoreDialog();
    if (w !== ME) { timer = setTimeout(function () { doIt(VAI.choose(s, w), w); }, s.pending ? STEP * 1.4 : STEP); return; }
    if (s.pending) ({ defend: defendDialog, sheep: sheepDialog, reward: rewardDialog, trade: tradeDialog })[s.pending.type]();
  }
  function open(html, o) { dlg = o || {}; var d = $('#dialog'); d.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" tabindex="-1">' + html + '</div>'; d.hidden = false; d.scrollTop = 0; d.firstChild.focus({ preventScroll: true }); }
  function close() { $('#dialog').hidden = true; $('#dialog').innerHTML = ''; dlg = null; }

  function battleDialog() {
    var b = s.last, A = b.A, D = b.D, r = b.r, mine = A.p === ME || D.p === ME;
    var sideH = function (x, pw, lost, role) { return '<div class="' + (lost ? 'lost' : '') + '">' + cardHTML(x.c, { big: true, still: true, p: s.players[x.p] }) + '<strong>' + pw.total + '</strong><span><b>' + esc(nm(x.p)) + '</b> ' + role + '</span><small>' + pw.parts.map(function (y, i) { return (i && y[1] > 0 ? '+' : '') + String(y[1]).replace('-', '−') + ' ' + y[0]; }).join(', ') + (x.from ? '' : ' (hired)') + '</small></div>'; };
    var w = r.attackerWins ? A.p : D.p;
    var why = r.assassin ? 'A hired Assassin always wins.' : r.joker ? 'A Joker is fighting, so the lowest power wins and ties go to the defender.' : r.a.total === r.d.total ? 'Ties go to the attacker.' : '';
    var notes = b.notes.map(function (n) { return '<p>' + esc(you((n.priv && n.priv[ME]) || n.text)) + '</p>'; }).join('');
    if (b.scouted && b.scouted.by === ME) notes += '<h3>' + esc(s.players[b.scouted.of].name) + '’s hand</h3><div class="picks">' + b.scouted.hand.map(function (c) { return '<div class="pick">' + cardHTML(c, { big: true, still: true }) + (c === b.scouted.lost ? 'Discarded' : '') + '</div>'; }).join('') + '</div>';
    open('<h2>' + (w === ME ? 'You win the battle' : esc(nm(w)) + ' wins the battle') + '</h2>' + (why ? '<p>' + why + '</p>' : '') + '<div class="duel">' + sideH(A, r.a, !r.attackerWins, 'attacking') + sideH(D, r.d, r.attackerWins, 'defending') + '</div>' + notes + '<div class="foot"><button type="button" class="btn" data-do="ok">Continue</button></div>', { ok: function () { close(); next(); } });
    if (!mine) timer = setTimeout(function () { if (dlg && dlg.ok) dlg.ok(); }, 2600);
  }
  function pickDialog(title, text, picks, o) { // picks: [{c, note, value}]
    var chosen = o.only && picks.length === 1 ? 0 : null, pig = 0;
    function draw() {
      var x = chosen === null ? null : picks[chosen], maxPig = x && x.pigs || 0;
      open('<h2>' + title + '</h2>' + text(x, pig) + '<div class="picks">' + picks.map(function (k, i) { return '<div class="pick">' + cardHTML(k.c, { big: true, act: 'pick:' + i, sel: i === chosen, p: k.p }) + (k.note ? '<span>' + (typeof k.note === 'function' ? k.note(i === chosen ? pig : 0) : k.note) + '</span>' : '') + '</div>'; }).join('') + '</div><div class="foot">' +
        (maxPig ? '<button type="button" class="btn alt' + (pig ? ' on' : '') + '" data-do="dpig" aria-pressed="' + !!pig + '">Pig +' + 2 * (pig || 1) + '</button>' : '') + (o.cancel ? '<button type="button" class="btn alt" data-do="dcancel">Cancel</button>' : '') + '<button type="button" class="btn" data-do="dgo"' + (x ? '' : ' disabled') + '>' + (x ? o.go(x) : o.none) + '</button></div>', {
          pick: function (i) { var y = $('#dialog').scrollTop, z = $('.sheet').scrollTop; chosen = i; pig = 0; draw(); $('#dialog').scrollTop = y; $('.sheet').scrollTop = z; },
          pig: function () { pig = (pig + 1) % (maxPig + 1); draw(); },
          cancel: function () { close(); }, go: function () { if (!x) return; close(); o.done(x, pig); }
        });
    }
    draw();
  }
  function defendDialog() {
    var b = s.battle, v = V.findV(s, b.target).v, me = s.players[ME], A = { p: b.A.p, c: b.A.c, home: b.A.from ? V.findV(s, b.A.from).v : null, pigs: b.A.pigs };
    var picks = V.defenders(s, ME, v).map(function (o) {
      return { c: o.c, p: me, pigs: o.home ? V.count(o.home, 'pig') : 0, note: function (pig) {
        var where = !o.home ? 'Hire from hand' : o.home === v ? 'In this village' : 'Covering archer';
        if (!b.shown) return where;
        var r = V.compare(s, A, { p: ME, c: o.c, home: o.home, pigs: pig }, v);
        return where + '<br>' + (r.attackerWins ? 'Loses' : 'Wins') + ' ' + r.d.total + ' to ' + r.a.total;
      } };
    });
    pickDialog(esc(s.players[b.A.p].name) + ' attacks your ' + col(v.color) + ' village', function () {
      return '<div class="versus"><div class="pick">' + (b.shown ? cardHTML(b.A.c, { big: true, still: true }) : backHTML(true)) + (b.A.pigs ? 'With Pig +' + 2 * b.A.pigs : '') + '</div><p>' + (b.shown ? (b.A.from ? 'The attacker comes from their village.' : 'Your Tower spotted the hired attacker.') : 'The attacker was hired face down, so you can\u2019t see it yet.') + ' Choose who defends. A unit hired from your hand goes to your graveyard after the fight.</p></div>';
    }, picks, { only: true, none: 'Choose a defender', go: function (x) { return 'Send ' + V.title(x.c); }, done: function (x, pig) { doIt({ t: 'defend', unit: x.c, pigs: pig }); } });
  }
  function rewardDialog() {
    var b = s.battle, foe = s.players[b.D.p], lab = { kidnap: 'Kidnap to your hand', destroy: 'Destroy', raze: 'Destroy building' };
    var picks = V.rewards(s).map(function (r) { return { c: r.card, r: r, p: foe, note: lab[r.kind] + (r.card === b.D.c ? '<br>(the defender)' : '') }; });
    pickDialog('Choose your reward', function () { return '<p>Take one card from ' + esc(foe.name) + '. Destroyed cards count against their owner.</p>'; }, picks, { none: 'Choose a reward', go: function (x) { return (x.r.kind === 'kidnap' ? 'Kidnap ' : 'Destroy ') + V.title(x.c); }, done: function (x) { doIt({ t: 'reward', kind: x.r.kind, card: x.c }); } });
  }
  function tradeDialog() {
    pickDialog(esc(s.players[s.pending.by].name) + '’s Merchant demands a trade', function () { return '<p>You can’t refuse. Choose a card from your hand to swap for one you can’t see yet.</p>'; }, sortHand(s.players[ME].hand).map(function (c) { return { c: c, p: s.players[ME] }; }), { only: true, none: 'Choose a card', go: function (x) { return 'Trade ' + V.title(x.c); }, done: function (x) { doIt({ t: 'trade', card: x.c }); } });
  }
  function sheepDialog() {
    open('<h2>Use your Sheep?</h2><p>' + V.title(s.pending.card) + ' lost the battle. Destroy the Sheep to bring it home, safe from being destroyed or kidnapped.</p><div class="picks">' + cardHTML(s.pending.card, { big: true, still: true, p: s.players[ME] }) + '</div><div class="foot"><button type="button" class="btn alt" data-do="sheepno">Keep the Sheep</button><button type="button" class="btn" data-do="sheepyes">Use the Sheep</button></div>');
  }
  function scoreDialog() {
    var over = s.phase === 'gameOver', sg = function (n) { return n ? '−' + n : '0'; };
    open('<h2>' + (over ? (s.winner === ME ? 'You win the game' : esc(nm(s.winner)) + ' wins the game') : 'Round ' + s.round + ' results') + '</h2><p>' + (over ? 'Final totals are below.' : 'The first to 100 gold wins.') + '</p><table class="scores"><thead><tr><th></th><th>Villages</th><th>Hand</th><th>Graveyard</th><th>Out first</th><th>Round</th><th>Total</th></tr></thead><tbody>' +
      s.result.map(function (r, i) { return '<tr><th>' + esc(nm(i)) + '</th><td>' + r.villages + '</td><td>' + sg(r.hand) + '</td><td>' + sg(r.grave) + '</td><td>' + (r.out ? '+' + r.out : '') + '</td><td>' + String(r.net).replace('-', '−') + '</td><td>' + String(r.total).replace('-', '−') + '</td></tr>'; }).join('') + '</tbody></table>' +
      (over ? '' : '<p>' + (s.high === null ? 'The lead is tied, so nobody holds the High Score card. ' : 'High Score: ' + esc(nm(s.high)) + '. ') + (s.low === null ? 'Last place is tied, so nobody holds the Low Score card.' : 'Low Score: ' + esc(nm(s.low)) + '.') + '</p>') +
      '<div class="foot">' + (over ? '<button type="button" class="btn" data-do="again">New game</button>' : '<button type="button" class="btn" data-do="nextround">Start round ' + (s.round + 1) + '</button>') + '</div>');
  }
  function rulesDialog() {
    clearTimeout(timer);
    var seen = {}, list = CARDS.filter(function (c) { if (seen[c.k]) return false; return (seen[c.k] = 1); });
    open('<h2>How to play</h2><p>Build villages, protect them, and be the first to 100 gold over several rounds.</p>' +
      '<h3>Your turn</h3><ul><li><b>Draw</b> 2 cards from the deck or discard pile, in any mix.</li><li><b>Build</b> one new village from 3 or more units of one color. You can have one village per color, and add cards to them freely.</li><li><b>Give</b> up to 3 cards to matching villages of other players.</li><li><b>Act</b> once: discard a card or attack. You can’t empty your hand until you have acted.</li></ul>' +
      '<h3>Animals and buildings</h3><p>Animals need a Farmer in the village and buildings need a Builder. If that unit leaves, the cards already there stay.</p>' +
      '<h3>Battles</h3><ul><li>Attack with a unit from a village, or hire one face down from your hand. The defender answers the same way.</li><li>Higher power wins. Ties go to the attacker.</li><li>A winning attacker destroys or kidnaps the defender, or kidnaps any other unit or animal in that village. A losing attacker is destroyed.</li><li>Hired units go to their owner’s graveyard afterwards.</li></ul>' +
      '<h3>Ending a round</h3><p>When someone empties their hand on their own turn, or the deck runs out, everyone else gets one last turn. You score the gold in your villages, minus the gold in your hand and graveyard, plus 10 if you went out first.</p>' +
      '<h3>Cards</h3><div class="picks">' + list.map(function (c) { return '<div class="pick">' + cardHTML(c.id, { big: true, still: true }) + '</div>'; }).join('') + '</div><div class="foot"><button type="button" class="btn" data-do="ok">Close</button></div>', { ok: function () { close(); if (s) next(); } });
  }

  /* ---------- start screen ---------- */
  function renderStart() {
    var saved = store.get(SAVE), pick = [['builder', 'R'], ['dragon', 'O'], ['king', 'Y'], ['archer', 'G'], ['wizard', 'B'], ['thief', 'P'], ['castle', null]].map(function (k) { return CARDS.filter(function (c) { return c.k === k[0] && c.c === k[1]; })[0].id; });
    var bots = ''; for (var i = 0; i < setup.n; i++) bots += '<div class="bot"><label for="b' + i + '"><span>' + BOTS[i] + '</span><output id="o' + i + '">' + VAI.LEVELS[setup.level[i]] + '</output></label><input id="b' + i + '" data-bot="' + i + '" type="range" min="1" max="5" step="1" value="' + setup.level[i] + '" aria-valuetext="' + VAI.LEVELS[setup.level[i]] + '"></div>';
    $('#app').innerHTML = '<main class="start"><div><h1>Villages</h1><p class="lead">Gather three of a color, build a village, and hold on to it while your rivals come for your Princess.</p><div class="hamlet">' + pick.map(function (c) { return cardHTML(c, { still: true }); }).join('') + '</div></div><form class="setup"><h2>New game</h2><fieldset><legend>Opponents</legend><div class="seg">' + [1, 2, 3, 4].map(function (n) { return '<button type="button" class="btn alt' + (n === setup.n ? ' on' : '') + '" data-do="n:' + n + '" aria-pressed="' + (n === setup.n) + '">' + n + '</button>'; }).join('') + '</div></fieldset><fieldset><legend>Difficulty</legend>' + bots + '</fieldset><div class="row"><button type="button" class="btn" data-do="start">Start game</button>' + (saved ? '<button type="button" class="btn alt" data-do="resume">Resume round ' + saved.s.round + '</button>' : '') + '<button type="button" class="btn alt" data-do="rules">Rules</button></div></form></main>';
  }

  /* ---------- input ---------- */
  function click(d, id) {
    var k = d.split(':'), arg = k[1], i = id != null ? +id : null;
    switch (k[0]) {
      case 'n': setup.n = +arg; store.set(PREFS, setup); return renderStart();
      case 'start': store.set(PREFS, setup); sel = []; aim = null; shownBattle = shownTrade = 0;
        s = V.newGame({ players: [{ name: 'You' }].concat(BOTS.slice(0, setup.n).map(function (n, j) { return { name: n, bot: true, level: setup.level[j] }; })) });
        $('#app').innerHTML = ''; window.scrollTo(0, 0); return next();
      case 'resume': var g = store.get(SAVE); s = g.s; shownBattle = g.b; shownTrade = g.t; $('#app').innerHTML = ''; return next();
      case 'rules': return rulesDialog();
      case 'quit': clearTimeout(timer); s = null; aim = null; sel = []; return renderStart();
      case 'again': close(); s = null; return renderStart();
      case 'nextround': close(); sel = []; return doIt({ t: 'nextRound' });
      case 'ok': clearTimeout(timer); return dlg.ok();
      case 'pick': return dlg.pick(+arg);
      case 'dpig': return dlg.pig();
      case 'dgo': return dlg.go();
      case 'dcancel': return dlg.cancel();
      case 'sheepyes': case 'sheepno': close(); return doIt({ t: 'sheep', use: k[0] === 'sheepyes' });
      case 'deck': return doIt({ t: 'draw', from: 'deck' });
      case 'discardpile': if (V.waitingFor(s) === ME && s.phase === 'draw' && !s.pending) return doIt({ t: 'draw', from: 'discard' }); return toast(V.title(i) + ': ' + CARDS[i].def.text);
      case 'look': return toast(V.title(i) + ': ' + CARDS[i].def.text);
      case 'hand': case 'mine': {
        var paused = aim && V.waitingFor(s) !== ME; aim = null; pigs = 0;
        var me = s.players[ME], hand = k[0] === 'hand', at = sel.indexOf(i);
        if (at >= 0) sel.splice(at, 1);
        else { if (!hand) sel = []; else sel = sel.filter(function (c) { return me.hand.indexOf(c) >= 0; }); sel.push(i); }
        return paused ? next() : render();
      }
      case 'cancel': aim = null; pigs = 0; return next();
      case 'pig': pigs = (pigs + 1) % (aim.pigs + 1); return render();
      case 'build': return doIt({ t: 'build', cards: sel.slice() });
      case 'add': { // several cards at once; stop at the first that isn't allowed
        var list = sel.slice(), err = null;
        for (var j = 0; j < list.length && !err; j++) err = V.act(s, ME, { t: 'add', card: list[j], v: +arg });
        if (err) toast(err); sel = []; return next();
      }
      case 'discard': return doIt({ t: 'discard', card: sel[0] });
      case 'end': return doIt({ t: 'end' });
      case 'recall': return doIt({ t: 'recall', card: sel[0], v: +arg });
      case 'chicken': return doIt({ t: 'chicken', v: +arg });
      case 'attack': {
        var u = sel[0], home = V.homeOf(s.players[ME], u);
        aim = { text: 'Choose a village for ' + V.title(u) + ' to attack.', villages: targets(), pigs: home ? V.count(home, 'pig') : 0, go: function (v) { doIt({ t: 'attack', unit: u, target: v, pigs: pigs }); } };
        return point();
      }
      case 'give': { var gc = sel[0]; aim = { text: 'Choose a village to receive ' + V.title(gc) + '.', villages: givable(gc), go: function (v) { doIt({ t: 'give', card: gc, v: v }); } }; return point(); }
      case 'trade': { var tc = sel[0]; aim = { text: 'Choose who must trade a card for your ' + V.title(tc) + '.', players: others(function (p) { return p.hand.length; }), goP: function (p) { doIt({ t: 'merchant', target: p, card: tc }); } }; return point(); }
      case 'bunny': aim = { text: 'Choose who skips the action on their next turn.', players: others(function (p, n) { return !p.skipNext && (!s.final || s.final.left.indexOf(n) >= 0); }), goP: function (p) { doIt({ t: 'bunny', v: +arg, target: p }); } };
        if (!aim.players.length) { aim = null; return toast('Nobody has an action left to skip.'); }
        clearTimeout(timer); return point(); // the bots wait while you choose
      case 'tavern':
        return pickDialog('Take any card from the discard pile', function () { return '<p>This replaces your whole draw, so you take one card instead of two.</p>'; }, s.discard.slice().reverse().map(function (c) { return { c: c }; }), { none: 'Choose a card', cancel: true, go: function (x) { return 'Take ' + V.title(x.c); }, done: function (x) { doIt({ t: 'tavern', card: x.c }); } });
    }
  }
  function point() { render(); var e = $('.aim'); if (e && (e.getBoundingClientRect().top < 0 || e.getBoundingClientRect().bottom > window.innerHeight - 260)) e.scrollIntoView({ block: 'center' }); }
  function others(f) { return s.players.map(function (_, i) { return i; }).filter(function (i) { return i !== ME && f(s.players[i], i); }); }
  function hit(e) {
    if (aim) {
      var v = e.target.closest('.village.aim'), p = e.target.closest('.foe.aim');
      if (v) { aim.go(+v.dataset.v); return true; }
      if (p) { aim.goP(+p.dataset.p); return true; }
    }
    return false;
  }
  document.addEventListener('click', function (e) {
    if (hit(e)) return;
    var b = e.target.closest('[data-do]'); if (b && !b.disabled) click(b.dataset.do, b.dataset.c);
  });
  document.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.aim') && hit(e)) e.preventDefault();
    if (e.key === 'Escape' && aim) { aim = null; pigs = 0; next(); }
  });
  document.addEventListener('input', function (e) {
    var b = e.target.dataset.bot; if (b == null) return;
    setup.level[b] = +e.target.value; $('#o' + b).textContent = VAI.LEVELS[e.target.value]; e.target.setAttribute('aria-valuetext', VAI.LEVELS[e.target.value]); store.set(PREFS, setup);
  });
  window.addEventListener('resize', function () { if (s) render(); });
  render();
})();
