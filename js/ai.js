/* Bots. VAI.choose(state, playerIndex) returns one legal action for whoever is being waited on.
   Bots only use what a person at the table could know: their own hand, everything face up,
   hand sizes, and cards they have actually seen change hands. Higher levels plan better; none cheat. */
(function (root) {
  var V = typeof module !== 'undefined' ? require('./engine.js') : root.V;
  var CARDS = V.CARDS;
  //                      1     2     3     4     5
  var NOISE      = [0, 3.0,  3.0,  1.8,  0.7,  0 ];  // random error added to every judgement, in gold
  var LEVELS = ['', 'Peasant', 'Squire', 'Knight', 'Duke', 'Emperor'];
  function at(n) { return function (L) { return L >= n; }; }
  var usesDiscard = at(1), hires = at(2), countsOdds = at(2), gives = at(2), watchesNext = at(4), usesAnimals = at(3), holdsBack = at(4), plansExit = at(1);

  function gauss() { return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.28318 * Math.random()); }
  function sum(a, f) { return a.reduce(function (t, x) { return t + f(x); }, 0); }
  function best(list) { return list.reduce(function (m, x) { return !m || x.u > m.u ? x : m; }, null); }

  /* ---------- knowledge ---------- */
  function unseen(s, me) { // cards that could be in the deck or an unknown hand
    var gone = {};
    s.players[me].hand.concat(s.discard).forEach(function (c) { gone[c] = 1; });
    s.players.forEach(function (p) { p.grave.forEach(function (c) { gone[c] = 1; }); p.villages.forEach(function (v) { V.residents(v).concat(v.grays).forEach(function (c) { gone[c] = 1; }); }); });
    if (s.battle) { if (s.battle.A.p === me || s.battle.shown) gone[s.battle.A.c] = 1; }
    s.players.forEach(function (p, i) { if (i !== me) knownHand(s, me, i).forEach(function (c) { gone[c] = 1; }); });
    return CARDS.filter(function (c) { return !gone[c.id]; }).map(function (c) { return c.id; });
  }
  function knownHand(s, me, other) { return s.players[other].hand.filter(function (c) { return s.known[me][c] === other; }); }
  function lateness(s) { // 0 early in the round, 1 when it's about to end
    if (s.final) return 1;
    var h = Math.min.apply(null, s.players.map(function (p) { return p.hand.length; }));
    return Math.max(0, Math.min(1, Math.max(1 - h / 6, 1 - s.deck.length / 20)));
  }
  function weight(s, me, foe) { // how much a rival's lost gold is worth to me
    var n = s.players.length - 1;
    if (n === 1) return 1;
    var lead = s.players.every(function (p, i) { return i === foe || i === me || p.total <= s.players[foe].total; });
    return 0.2 + 0.5 / n + (lead ? 0.15 : 0);
  }

  /* ---------- valuing cards ---------- */
  function delta(p, v, id) { // gold a card adds to village v
    var before = V.villageGold(p, v), g = CARDS[id].type === 'unit' ? 'units' : 'grays';
    v[g].push(id); var after = V.villageGold(p, v); v[g].pop();
    return after - before;
  }
  function lossOf(p, v, id) { // gold a village loses when the card leaves
    var copy = { units: v.units.filter(function (c) { return c !== id; }), grays: v.grays.filter(function (c) { return c !== id; }), guests: v.guests.filter(function (g) { return g.c !== id; }) };
    return V.villageGold(p, v) - V.villageGold(p, copy);
  }
  function handValue(s, me, hand) {
    var p = s.players[me], late = lateness(s), by = {}, t = 0;
    var last = !!s.final && s.cur === me, spareBuild = !s.built || !last;
    var farm = p.villages.some(function (v) { return V.count(v, 'farmer'); }), build = p.villages.some(function (v) { return V.count(v, 'builder'); });
    var topKing = Math.max.apply(null, [0].concat(p.villages.map(function (v) { return V.villageGold(p, v); })));
    hand.forEach(function (id) {
      var c = CARDS[id], g = V.goldOf(p, id);
      if (c.type === 'unit') (by[c.c] = by[c.c] || []).push(id);
      else {
        var key = c.type === 'animal' ? 'farmer' : 'builder', have = c.type === 'animal' ? farm : build;
        var held = hand.some(function (h) { return CARDS[h].k === key && V.villageOf(p, CARDS[h].c); });
        t += have || held ? g : last ? -g : g * (0.15 - 0.9 * late);
      }
      if (c.type === 'unit' && !last) t += c.k === 'assassin' ? 1.6 : 0.3 * Math.max(0, c.def.power - 1);
    });
    var sets = 0;
    Object.keys(by).forEach(function (col) {
      var a = by[col], v = V.villageOf(p, col), g = sum(a, function (id) { return V.goldOf(p, id); });
      if (v) { a.forEach(function (id) { t += CARDS[id].k === 'king' ? Math.max(1, topKing * 0.8) : delta(p, v, id) + 0.4; }); return; }
      if (a.some(function (id) { return CARDS[id].k === 'king'; })) g += a.length > 2 ? g : 0.8;
      if (a.length >= 3 && spareBuild) { sets++; t += (sets > 1 ? 0.95 - 0.8 * late : 1) * g + 2; }
      else if (last) t -= g;
      else if (a.length === 2) t += g * (0.4 - 1.2 * late) + 1.4 * (1 - late);
      else t += g * (0.05 - 0.95 * late) + 0.2;
    });
    return t;
  }
  function without(h, id) { var i = h.indexOf(id), r = h.slice(); r.splice(i, 1); return r; }

  /* ---------- battles ---------- */
  function beatsAsHired(s, A, foe, id, v) { return !V.compare(s, A, { p: foe, c: id, home: null, pigs: 0 }, v).attackerWins; }
  function winChance(s, me, A, f, pool, L) {
    if (!A.home && CARDS[A.c].k === 'assassin') return 1;
    var foe = f.p, v = f.v, seen = !!A.home || V.count(v, 'tower') > 0;
    var opts = V.defenders(s, foe, v).filter(function (o) { return o.home; });
    if (!countsOdds(L)) { // crude: compare with the strongest printed power
      var m = Math.max.apply(null, opts.map(function (o) { return CARDS[o.c].def.power; }));
      return CARDS[A.c].def.power >= m ? 0.7 : 0.2;
    }
    var known = knownHand(s, me, foe), h = s.players[foe].hand.length - known.length;
    var beat = pool.filter(function (id) { return CARDS[id].type === 'unit' && beatsAsHired(s, A, foe, id, v); }).length / Math.max(1, pool.length);
    var pHand = known.some(function (id) { return CARDS[id].type === 'unit' && beatsAsHired(s, A, foe, id, v); }) ? 1 : 1 - Math.pow(1 - beat, h);
    var loses = function (o) { return V.compare(s, A, { p: foe, c: o.c, home: o.home, pigs: 0 }, v).attackerWins; };
    if (seen) return opts.every(loses) ? 1 - pHand * 0.55 : 0.03;
    opts.sort(function (a, b) { return CARDS[b.c].def.power - CARDS[a.c].def.power; });
    var p = opts.length === 1 ? +loses(opts[0]) : 0.7 * loses(opts[0]) + 0.3 * sum(opts.slice(1), loses) / (opts.length - 1);
    return p * (1 - 0.2 * pHand);
  }
  function rewardValue(s, me, foe, v, r) {
    var q = s.players[foe], p = s.players[me], w = weight(s, me, foe), home = v;
    var isD = s.battle && s.battle.D && s.battle.D.c === r.card;
    if (isD) home = s.battle.D.from ? V.findV(s, s.battle.D.from).v : null;
    var g = V.goldOf(q, r.card), lose = home ? lossOf(q, home, r.card) : 0;
    if (r.kind !== 'kidnap') return w * (home ? lose + g : 0);
    return w * (home ? lose : -g) + handValue(s, me, p.hand.concat(r.card)) - handValue(s, me, p.hand);
  }
  function attacks(s, me, L, pool) {
    var p = s.players[me], out = [], src = [], base = handValue(s, me, p.hand), last = !!s.final;
    p.villages.forEach(function (v) { V.residents(v).forEach(function (c) { src.push({ c: c, home: v, cost: lossOf(p, v, c) + V.goldOf(p, c) }); }); });
    if (hires(L)) p.hand.forEach(function (c) { if (CARDS[c].type === 'unit') src.push({ c: c, home: null, cost: base - handValue(s, me, without(p.hand, c)) + V.goldOf(p, c) }); });
    s.players.forEach(function (q, foe) {
      if (foe === me) return;
      q.villages.forEach(function (v) {
        var prizes = V.residents(v).concat(v.grays.filter(function (c) { return CARDS[c].type === 'animal'; })).map(function (c) { return rewardValue(s, me, foe, v, { kind: 'kidnap', card: c }); });
        var top = Math.max.apply(null, prizes);
        src.forEach(function (x) {
          var A = { p: me, c: x.c, home: x.home, pigs: 0 }, k = CARDS[x.c].k, R = top;
          if (k === 'warrior') v.grays.forEach(function (c) { if (CARDS[c].type === 'building') R = Math.max(R, rewardValue(s, me, foe, v, { kind: 'raze', card: c })); });
          var perk = q.hand.length && (k === 'scout' || k === 'thief') ? (last ? 0.2 : 0.9) : 0;
          var pigMax = x.home && usesAnimals(L) ? Math.min(1, V.count(x.home, 'pig')) : 0;
          for (var pigs = 0; pigs <= pigMax; pigs++) {
            A.pigs = pigs;
            var win = winChance(s, me, A, { p: foe, v: v }, pool, L);
            var u = win * R + perk - (x.home ? (1 - win) * x.cost : x.cost) - 2 * pigs;
            out.push({ u: u, win: win, a: { t: 'attack', unit: x.c, target: v.id, pigs: pigs } });
          }
        });
      });
    });
    return out;
  }

  /* ---------- going out ---------- */
  /* Everything that could be laid down this turn, in order, and what would be left over. */
  function layout(s, me, L) {
    var p = s.players[me], hand = p.hand.slice(), moves = [], cols = {}, left = [];
    var vs = p.villages.map(function (v) { return { id: v.id, color: v.color, farm: V.count(v, 'farmer'), build: V.count(v, 'builder'), inn: V.count(v, 'inn') - v.guests.length }; });
    if (!s.built) {
      var by = {};
      hand.forEach(function (id) { var c = CARDS[id].c; if (c && !V.villageOf(p, c)) (by[c] = by[c] || []).push(id); });
      var pick = best(Object.keys(by).filter(function (c) { return by[c].length > 2; }).map(function (c) { return { u: sum(by[c], function (i) { return V.goldOf(p, i); }) + 3 * by[c].length, c: c }; }));
      if (pick) { cols.build = by[pick.c]; moves.push({ t: 'build', cards: by[pick.c] }); hand = hand.filter(function (i) { return by[pick.c].indexOf(i) < 0; }); }
    }
    hand.forEach(function (id) {
      var c = CARDS[id];
      if (c.type !== 'unit') return;
      var v = vs.filter(function (x) { return x.color === c.c; })[0];
      if (v) { moves.push({ t: 'add', card: id, v: v.id }); if (c.k === 'farmer') v.farm++; if (c.k === 'builder') v.build++; } else left.push(id);
    });
    hand.forEach(function (id) {
      var c = CARDS[id];
      if (c.type === 'unit') return;
      var v = vs.filter(function (x) { return c.type === 'animal' ? x.farm : x.build; }).sort(function (a, b) { return kings(s, b) - kings(s, a); })[0];
      if (v) { moves.push({ t: 'add', card: id, v: v.id }); if (c.k === 'inn') v.inn++; } else left.push(id);
    });
    left.sort(function (a, b) { return V.goldOf(p, b) - V.goldOf(p, a); });
    left.slice().forEach(function (id) {
      var v = CARDS[id].type === 'unit' && vs.filter(function (x) { return x.inn > 0; }).sort(function (a, b) { return kings(s, b) - kings(s, a); })[0];
      if (v) { v.inn--; moves.push({ t: 'add', card: id, v: v.id }); left = without(left, id); }
    });
    return { moves: moves, left: left };
  }
  function kings(s, x) { var f = V.findV(s, x.id); return f ? V.count(f.v, 'king') : 0; }
  function giveMoves(s, me, ids) { // ways to hand off cards, cheapest recipient first
    var out = [];
    ids.forEach(function (id) {
      var o = [];
      s.players.forEach(function (q, i) {
        if (i !== me) q.villages.forEach(function (v) { if (!V.whyNot(v, id, false)) o.push({ u: -delta(q, v, id) * weight(s, me, i), a: { t: 'give', card: id, v: v.id }, card: id }); });
      });
      var b = best(o); if (b) out.push(b);
    });
    return out.sort(function (a, b) { return b.u - a.u; });
  }

  /* ---------- decisions ---------- */
  function choose(s, me) {
    var L = s.players[me].level, q = s.pending;
    if (q) return { defend: defend, sheep: sheep, reward: reward, trade: trade }[q.type](s, me, L);
    if (s.phase === 'draw') return draw(s, me, L);
    return main(s, me, L);
  }
  function draw(s, me, L) {
    var p = s.players[me];
    if (!s.deck.length) return { t: 'draw', from: 'discard' };
    if (!s.discard.length) return { t: 'draw', from: 'deck' };
    if (!usesDiscard(L)) return { t: 'draw', from: Math.random() < 0.25 ? 'discard' : 'deck' };
    var base = handValue(s, me, p.hand), gain = function (id) { return handValue(s, me, p.hand.concat(id)) - base; };
    var pool = unseen(s, me), avg = sum(pool, gain) / Math.max(1, pool.length), n = NOISE[L];
    if (s.draws === 2 && L >= 3 && p.villages.some(function (v) { return V.count(v, 'tavern'); })) {
      var t = best(s.discard.map(function (c) { return { u: gain(c), c: c }; }));
      if (t.u > Math.max(avg, gain(s.discard[s.discard.length - 1])) + Math.max(0, avg) + 0.5) return { t: 'tavern', card: t.c };
    }
    return { t: 'draw', from: gain(s.discard[s.discard.length - 1]) + gauss() * n * 0.6 > avg + 0.3 ? 'discard' : 'deck' };
  }
  function main(s, me, L) {
    var p = s.players[me], last = !!s.final, room = s.acted ? 99 : p.hand.length - 1, noAct = s.skip;
    var lay = layout(s, me, L), pool = unseen(s, me), need = s.acted ? 0 : 1;
    var givable = gives(L) ? giveMoves(s, me, lay.left).slice(0, 3 - s.gave) : [];
    var plan = !noAct && plansExit(L) && p.hand.length && lay.left.length - givable.length <= need;
    var all = last || plan; // lay everything down now

    // 1. animals that act at any time
    if (usesAnimals(L)) {
      for (var i = 0; i < p.villages.length; i++) {
        var v = p.villages[i];
        if (V.count(v, 'bunny')) {
          var t = best(s.players.map(function (o, j) {
            var can = j !== me && !o.skipNext && (!s.final || s.final.left.indexOf(j) >= 0) && o.villages.length;
            return { u: can ? (o.hand.length <= 4 ? 5 - o.hand.length : 0) + (s.final && !plan ? 0.5 : 0) + (plan ? 2 : 0) : -1, j: j };
          }));
          if (t.u > 1.9 + 2 * V.count(v, 'king')) return { t: 'bunny', v: v.id, target: t.j };
        }
        if (V.count(v, 'chicken') && !last && !plan && s.acted && s.deck.length > 16 && p.hand.length <= 3 && lay.left.length >= 2 && !V.count(v, 'king')) return { t: 'chicken', v: v.id };
      }
    }
    // 2. new village
    var b = lay.moves[0];
    if (b && b.t === 'build') {
      var cards = b.cards.slice().sort(function (x, y) { return sturdy(p, y) - sturdy(p, x); });
      if (!all && holdsBack(L)) cards = cards.slice(0, 3);
      if (cards.length > room) cards = cards.slice(0, room);
      if (cards.length >= 3) return { t: 'build', cards: cards };
    }
    // 3. act early when it pays, so prizes can be laid down this turn
    var acts = noAct || s.acted ? [] : actions(s, me, L, pool), top = best(acts);
    // 4. add cards to villages
    if (room >= 1) {
      var adds = lay.moves.filter(function (m) { return m.t === 'add' && p.hand.indexOf(m.card) >= 0 && V.findV(s, m.v) && !V.whyNot(V.findV(s, m.v).v, m.card, true); });
      var strongFirst = adds.filter(function (m) { return CARDS[m.card].def.power >= 2; })[0];
      if (all && !s.acted && strongFirst) return strongFirst;
      if (all && !(top && top.a.t === 'attack' && top.u > 0) && adds.length) return adds[0];
      if (!all) {
        var ok = adds.filter(function (m) { return wantsDown(s, p, m, L); })[0];
        if (ok) return ok;
      }
      if (all && givable.length && lay.left.length > need && !adds.length) {
        var worth = givable.filter(function (g) { return plan && !last ? true : g.u + V.goldOf(p, g.card) > 0; })[0];
        if (worth) return worth.a;
      }
    }
    if (top) return top.a;
    return { t: 'end' };
  }
  function sturdy(p, id) { var c = CARDS[id]; return c.def.power * 1.2 - V.goldOf(p, id) - (c.k === 'king' ? 4 : 0) + (c.k === 'farmer' || c.k === 'builder' ? 1.5 : 0) + (c.k === 'knight' || c.k === 'golem' ? 1 : 0); }
  function wantsDown(s, p, m, L) { // lay it now, or keep it hidden until the end?
    if (!holdsBack(L)) return !(L === 3 && (CARDS[m.card].k === 'princess' || CARDS[m.card].k === 'king'));
    var v = V.findV(s, m.v).v, c = CARDS[m.card];
    if (c.type !== 'unit') return c.k === 'castle' || c.k === 'tower' || c.k === 'tavern' || c.k === 'sheep';
    if (c.c !== v.color || V.goldOf(p, m.card) > 3) return false;
    var need = c.k === 'farmer' ? 'animal' : c.k === 'builder' ? 'building' : '';
    if (need && p.hand.some(function (h) { return CARDS[h].type === need && 'castle tower tavern sheep'.indexOf(CARDS[h].k) >= 0; })) return true;
    var strongest = Math.max.apply(null, V.residents(v).map(function (x) { return CARDS[x].def.power; }));
    return c.def.power > strongest;
  }
  function actions(s, me, L, pool) {
    var p = s.players[me], base = handValue(s, me, p.hand), n = NOISE[L], list = [], next = s.players[(me + 1) % s.players.length];
    var nextPlays = !s.final || s.final.left.length;
    p.hand.forEach(function (c) {
      var u = handValue(s, me, without(p.hand, c)) - base;
      if (watchesNext(L) && nextPlays && CARDS[c].c && V.villageOf(next, CARDS[c].c)) u -= 0.5 + 0.4 * V.goldOf(p, c);
      list.push({ u: u, a: { t: 'discard', card: c } });
    });
    if (L === 1) { if (Math.random() < 0.6) list = attacks(s, me, L, pool).concat(list); }
    else list = list.concat(attacks(s, me, L, pool));
    if (L >= 2 && p.hand.length > 1 && p.villages.some(function (v) { return V.count(v, 'merchant'); })) {
      var give = best(p.hand.map(function (c) { return { u: handValue(s, me, without(p.hand, c)) - base, c: c }; }));
      var avg = sum(pool, function (c) { return handValue(s, me, p.hand.concat(c)) - base; }) / Math.max(1, pool.length);
      s.players.forEach(function (o, j) { if (j !== me && o.hand.length) list.push({ u: give.u + avg * 0.6 - 0.3 + (o.hand.length < 3 ? 0.4 : 0), a: { t: 'merchant', target: j, card: give.c } }); });
    }
    list.forEach(function (x) { x.u += gauss() * n; });
    return list;
  }
  function defend(s, me, L) {
    var b = s.battle, v = V.findV(s, b.target).v, p = s.players[me], A = { p: b.A.p, c: b.A.c, home: b.A.from ? V.findV(s, b.A.from).v : null, pigs: b.A.pigs };
    var base = handValue(s, me, p.hand), w = 1;
    var prize = function (skip) { return Math.max.apply(null, [0].concat(V.residents(v).concat(v.grays).filter(function (c) { return c !== skip && CARDS[c].type !== 'building'; }).map(function (c) { return lossOf(p, v, c) + 0.6 * V.goldOf(p, c); }))); };
    var pool = b.shown ? null : unseen(s, me).concat(knownHand(s, me, b.A.p)).filter(function (c) { return CARDS[c].type === 'unit'; });
    var opts = [];
    V.defenders(s, me, v).forEach(function (o) {
      if (!o.home && !hires(L)) return;
      var pigMax = o.home && usesAnimals(L) ? Math.min(1, V.count(o.home, 'pig')) : 0;
      for (var pigs = 0; pigs <= pigMax; pigs++) {
        var D = { p: me, c: o.c, home: o.home, pigs: pigs }, lose;
        if (b.shown) lose = +V.compare(s, A, D, v).attackerWins;
        else if (!countsOdds(L)) lose = 1 - CARDS[o.c].def.power / 6;
        else { // a hidden attacker is usually something worth hiring
          var tw = 0, tl = 0;
          pool.forEach(function (c) {
            var r = V.compare(s, { p: b.A.p, c: c, home: null, pigs: 0 }, D, v), wt = CARDS[c].k === 'assassin' ? 5 : Math.max(0.3, r.a.total) / (1 + 0.3 * CARDS[c].def.gold);
            tw += wt; if (r.attackerWins) tl += wt;
          });
          lose = tw ? tl / tw : 0.5;
        }
        var hired = !o.home, hc = hired ? base - handValue(s, me, without(p.hand, o.c)) + V.goldOf(p, o.c) : 0;
        var own = hired ? 0 : lossOf(p, o.home, o.c) + V.goldOf(p, o.c);
        var sheepSafe = o.home && V.count(o.home, 'sheep');
        var pain = Math.max(prize(sheepSafe ? o.c : null), sheepSafe ? 0 : own);
        var k = CARDS[o.c].k, perk = s.players[b.A.p].hand.length && (k === 'scout' || k === 'thief') ? 0.8 : 0;
        opts.push({ u: -(lose * pain * w + hc + 2 * pigs) + perk + gauss() * NOISE[L] * 0.7, a: { t: 'defend', unit: o.c, pigs: pigs } });
      }
    });
    return best(opts).a;
  }
  function sheep(s, me, L) {
    var p = s.players[me], f = V.findV(s, s.pending.v), g = lossOf(p, f.v, s.pending.card) + V.goldOf(p, s.pending.card);
    return { t: 'sheep', use: g + CARDS[s.pending.card].def.power * 0.3 > (L < 3 ? 1 : 2.4) };
  }
  function reward(s, me, L) {
    var foe = s.battle.D.p, v = V.findV(s, s.battle.target).v;
    var r = best(V.rewards(s).map(function (r) { return { u: rewardValue(s, me, foe, v, r) + gauss() * NOISE[L] * 0.7, r: r }; })).r;
    return { t: 'reward', kind: r.kind, card: r.card };
  }
  function trade(s, me, L) {
    var h = s.players[me].hand;
    return { t: 'trade', card: best(h.map(function (c) { return { u: L === 1 ? Math.random() : handValue(s, me, without(h, c)) - 0.3 * V.goldOf(s.players[me], c) + gauss() * NOISE[L] * 0.4, c: c }; })).c };
  }

  var api = { choose: choose, LEVELS: LEVELS };
  if (typeof module !== 'undefined') module.exports = api; else root.VAI = api;
})(this);
