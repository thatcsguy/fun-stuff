// Seeded AI-only games: soundness checks and a score report.
// usage: node tools/selfplay.js [games=200] [firstSeed=1] [--verbose seed] [--level N] [--floors]
//   --seeds a,b,c  play exactly these seeds (regression seeds in tools/check.js)
//   --floors  also check every convention's usage floor (src/25_levels.js: use + floor per 1000 games)
const H = require('./load.js');
const args = process.argv.slice(2);
const verbose = args.indexOf('--verbose') >= 0 ? +args[args.indexOf('--verbose') + 1] : null;
const pos = args.filter((a, i) => !a.startsWith('-') && !['--verbose', '--level', '--seeds'].includes(args[i - 1]));
const N = verbose != null ? 1 : (+pos[0] || 200), first = verbose != null ? verbose : (+pos[1] || 1);
const quiet = args.indexOf('-q') >= 0;
const LEVEL = args.indexOf('--level') >= 0 ? +args[args.indexOf('--level') + 1] : 1;

function handStr(st, K, p) {
  return st.hands[p].map(o => {
    const n = K.notes[o];
    let s = H.idStr(st.cards[o].id);
    if (n.clued) s += '*';
    if (n.finessed) s += '!';
    if (H.touched(n)) s += '{' + H.maskStr(n.cands & H.explicit(n)).replace(/ /g, '') + (n.promise ? ' p:' + H.maskStr(n.promise) : '') + '}';
    return s;
  }).join(' ');
}

// The card's identity when its clues alone (no conventions) prove to its holder
// that it is a still-useful card with no other clued copy in sight; else -1.
function provenGood(st, K, p, o) {
  const X = H.single(H.explicit(K.notes[o]) & ~H.countedOut(st, K, [p], o));
  if (X < 0 || H.isTrash(st, X)) return -1;
  for (let q = 0; q < st.nP; q++) if (st.hands[q].some(o2 => o2 !== o && H.touched(K.notes[o2]) && (q !== p ? st.cards[o2].id === X : H.has(H.explicit(K.notes[o2]) & K.notes[o2].cands, X)))) return -1;
  return X;
}

function playGame(seed, opts) {
  opts = opts || {};
  const st = H.newGame({ seed, level: opts.level || 1 });
  const K = H.newKnowledge(st);
  const res = { seed, problems: [], strikes: [], clues: 0, plays: 0, discards: 0, rules: {}, conv: {}, use: {} };
  const use = k => { res.use[k] = (res.use[k] || 0) + 1; };
  let guard = 0;
  while (!st.over && guard++ < 400) {
    const seat = st.cur;
    let d = H.chooseMove(st, K, seat);
    if (opts.human && seat === 0) d = opts.human(st, K, seat, d) || d;
    else if (d.move.type === 'clue' && !(d.ev && d.ev.legal) && ['savebad', 'tempo', 'H2'].indexOf(d.rule) < 0)
      res.problems.push({ turn: st.turn, what: 'AI clue that is not legal: ' + d.rule });
    // Save Principle: does the next seat lose a card that this seat could have saved?
    if (st.clues > 0) {
      const q = (seat + 1) % st.nP, c = H.chopOf(st, K, q);
      if (c >= 0 && H.needsSave(st, K, seat, q, c) && !(d.move.type === 'clue' && d.move.target === q)) res.watch = { q, c, turn: st.turn };
      else res.watch = null;
    }
    res.rules[d.rule] = (res.rules[d.rule] || 0) + 1;
    // checks before acting
    if (d.move.type === 'discard') {
      res.discards++;
      if (res.watch && res.watch.q === seat && res.watch.c === d.move.order && !(opts.human && seat === 0)) res.lostSaves = (res.lostSaves || 0) + 1;
      if (st.earlyGame && d.rule !== 'discardtrash' && d.rule !== 'sarcastic') {
        const legal = st.clues > 0 && H.evalAll(st, K, seat).some(e => e.legal && !e.layerNote && e.kind !== 'fix' && e.kind !== 'chopmove');
        if (legal) res.problems.push({ turn: st.turn, what: 'early-game discard while a legal clue existed' });
      }
    }
    const pre = d.move.type !== 'clue' ? { id: st.cards[d.move.order].id, note: H.cloneNote(K.notes[d.move.order]) } : null;
    const act = H.apply(st, d.move);
    const info = H.interpret(st, K, act);
    if (opts.verbose) {
      let line = `T${act.turn} ${H.NAMES[seat]}: ${d.rule} ` + (act.type === 'clue' ? `${H.clueStr(act.clue)} -> ${H.NAMES[act.target]} focus ${H.idStr(info.trueId)} kind ${info.kind} cands {${H.maskStr(info.cands)}} react ${JSON.stringify(info.reactions.map(r => [H.NAMES[r.seat], r.type, H.idStr(st.cards[r.order].id), H.maskStr(r.ids)]))}` : `${act.type} ${H.idStr(act.id)} ${act.success === false ? 'MISPLAY' : ''}`);
      console.log(line + '   | ' + d.text);
      for (let p = 0; p < st.nP; p++) console.log('     ' + H.NAMES[p] + ': ' + handStr(st, K, p));
      console.log('     stacks ' + st.stacks.join('') + ' clues ' + st.clues + ' strikes ' + st.strikes + ' deck ' + st.deck.length);
    }
    // usage labels for the floors: rule:<decision rule>, clue:<clue name>, info:<reading flag>
    if (!(opts.human && seat === 0)) {
      use('rule:' + d.rule);
      if (act.type === 'clue') { use('clue:' + H.trueName(info, st)); if (d.ev && d.ev.ambiguous) use('clue:Ambiguous Finesse'); }
      ['chopMove', 'orderChopMove', 'cmUndo', 'layered', 'hiddenFinesse', 'urgency', 'cmFocus', 'fix'].forEach(k => { if (info && info[k]) use('info:' + k); });
      if (info && info.onesCount >= 2) use('info:onesMulti');
    }
    // convention usage (levels 4+)
    const cv = k => { res.conv[k] = (res.conv[k] || 0) + 1; };
    if (info.chopMove) cv(info.chopMove.type);
    if (info.orderChopMove) cv('ocm');
    if (info.cmUndo) cv('cmUndo');
    if (info.layered) cv('layer played');
    if (info.hiddenFinesse) cv('hidden finesse revealed');
    if (info.urgency) cv('urgency re-read');
    if (info.cmFocus) cv('cm focus');
    if (act.type === 'clue' && info.truePath) {
      if (info.truePath.some(s => s.hidden)) cv('hidden finesse clue');
      if (info.truePath.some(s => s.layered)) cv('layered finesse clue');
    }
    if (act.type === 'play' && pre.note.finessed && st.hands[seat].some(o => K.notes[o].finessed && K.notes[o].finesseTurn < pre.note.finesseTurn)) cv('queued out of order');
    if (act.type === 'clue') res.clues++;
    if (act.type === 'play') {
      res.plays++;
      if (!act.success) {
        const explained = pre.note.badTouch || pre.note.kind === 'repaired' ? 'bad-touch note' : '';
        res.strikes.push({ turn: act.turn, seat, id: H.idStr(act.id), rule: d.rule, explained, note: H.maskStr(pre.note.cands), promise: H.maskStr(pre.note.promise), fin: pre.note.finessed });
      }
    }
    // soundness: every note holds the truth (except knowingly bad-touched cards)
    for (let p = 0; p < st.nP; p++) st.hands[p].forEach(o => {
      const n = K.notes[o];
      if (!H.touched(n) || n.badTouch || n.trash) return;
      // level 5: an outer layer of a Layered Finesse is blind-played under the wrong name, by design
      if (n.finessed && !n.clued && H.has(H.playableMask(st), st.cards[o].id)) return;
      if (!H.has(n.cands & H.explicit(n), st.cards[o].id))
        res.problems.push({ turn: act.turn, what: `wrong note on ${H.NAMES[p]}'s ${H.idStr(st.cards[o].id)}: {${H.maskStr(n.cands)}} after ${act.type}` + (act.type === 'clue' ? ` ${H.clueStr(act.clue)}->${H.NAMES[act.target]}` : '') });
    });
    // soundness: a card written off as trash is not one its holder can prove is good
    for (let p = 0; p < st.nP; p++) st.hands[p].forEach(o => {
      if (!K.notes[o].trash) return;
      const X = provenGood(st, K, p, o);
      if (X >= 0) res.problems.push({ turn: act.turn, what: `good card written off as trash: ${H.NAMES[p]} knows it is ${H.idStr(X)}, after ${act.type}` + (act.type === 'clue' ? ` ${H.clueStr(act.clue)}->${H.NAMES[act.target]}` : '') });
    });
  }
  res.score = H.score(st); res.strikeout = st.endReason === 'strikes'; res.turns = st.turn; res.endReason = st.endReason;
  if (guard >= 400) res.problems.push({ what: 'game did not end' });
  // engine invariant: 50 cards accounted for
  const total = st.deck.length + st.discard.length + st.hands.reduce((a, h) => a + h.length, 0) + H.score(st);
  if (total !== 50) res.problems.push({ what: 'card count ' + total });
  return res;
}

if (require.main === module) {
  const all = [];
  const t0 = Date.now();
  const seedsArg = args.indexOf('--seeds') >= 0 ? args[args.indexOf('--seeds') + 1].split(',').map(Number) : null;
  const seedList = seedsArg || Array.from({ length: N }, (_, i) => first + i);
  for (const s of seedList) {
    const r = playGame(s, { verbose: verbose != null, level: LEVEL });
    all.push(r);
    if (!quiet && (r.problems.length || r.strikes.some(x => !x.explained))) {
      console.log('seed', s, 'score', r.score, JSON.stringify(r.problems.slice(0, 3)), JSON.stringify(r.strikes.filter(x => !x.explained)));
    }
  }
  const avg = all.reduce((a, r) => a + r.score, 0) / all.length;
  const unexplained = all.reduce((a, r) => a + r.strikes.filter(x => !x.explained).length, 0);
  console.log('important cards discarded right after the previous seat could have saved them: ' + all.reduce((a, r) => a + (r.lostSaves || 0), 0));
  const rules = {};
  all.forEach(r => { for (const k in r.rules) rules[k] = (rules[k] || 0) + r.rules[k]; });
  console.log(`level ${LEVEL}  games ${all.length}  avg score ${avg.toFixed(2)}  20+ ${(100 * all.filter(r => r.score >= 20).length / all.length).toFixed(1)}%  25: ${all.filter(r => r.score === 25).length}  strikeouts ${(100 * all.filter(r => r.strikeout).length / all.length).toFixed(1)}%`);
  console.log(`strikes ${all.reduce((a, r) => a + r.strikes.length, 0)} unexplained ${unexplained}  games with problems ${all.filter(r => r.problems.length).length}  time ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  console.log('rules', JSON.stringify(rules));
  const conv = {};
  all.forEach(r => { for (const k in r.conv) conv[k] = (conv[k] || 0) + r.conv[k]; });
  console.log('conventions', JSON.stringify(conv));
  if (args.includes('--floors')) process.exitCode = checkFloors(all, LEVEL) ? 0 : 1;
}

// Usage floors: every convention on at this level that declares `use` (a label
// pattern) and `floor` (uses per 1000 games) must reach it. Conventions without
// a floor say why (noFloor) or are Known gaps (gap).
function checkFloors(all, level) {
  const use = {};
  all.forEach(r => { for (const k in r.use) use[k] = (r.use[k] || 0) + (use[k] || 0); });
  const low = [], gaps = [];
  H.LEVELS.REG.forEach(c => {
    if (c.kind !== 'conv' || c.level > level) return;
    if (c.gap) { gaps.push(c.name); return; }
    if (!c.use) { if (!c.noFloor) low.push(c.id + ': no floor, noFloor or gap in the registry'); return; }
    const n = Object.keys(use).filter(k => c.use.test(k)).reduce((a, k) => a + use[k], 0);
    const need = Math.ceil(c.floor * all.length / 1000);
    if (n < need) low.push(`${c.id}: ${n} uses in ${all.length} games, floor ${need} (${c.floor}/1000)`);
  });
  console.log(`floors level ${level}: ${low.length ? 'FAIL ' + low.join('; ') : 'ok'}` + (gaps.length ? ` | known gaps: ${gaps.join(', ')}` : ''));
  return !low.length;
}
module.exports = { playGame };
