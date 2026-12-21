// Runs the beginner's-guide scenarios against the convention engine and policy.
const { build, parseClue, clueKey, H } = require('./scenario_lib.js');
const fs = require('fs'), path = require('path');
// Scenario files: guide.js (level 1, the beginner's guide) and level-N.js.
// A scenario runs at its own level (sc.level, default 1) and again at every
// higher built level, unless marked supersededAt: N (with a reason).
// sc.below: expectations when run one level below its own (the convention must
// be neither used nor read there).
const GUIDE_CONV = { chop: 'chop', 'play-clues': 'playClue', 'delayed-play-clues': 'delayedPlay', '5-save': 'fiveSave',
  '2-save': 'twoSave', 'critical-save': 'criticalSave', 'single-card-focus': 'focus', 'clue-interpretation': 'focus',
  'good-touch-principle': 'goodTouch', 'minimum-clue-value-principle': 'mcvp', 'early-game': 'earlyGame', prompt: 'prompt',
  finesse: 'finesse', 'other-general-strategy': 'chopCheck', 'two-types-of-clues': 'playClue', 'card-notes': 'goodTouch' };
const scen = [];
for (const f of fs.readdirSync(path.join(__dirname, 'scenarios')).sort()) {
  require('./scenarios/' + f).forEach(sc => {
    sc.level = sc.level || 1;
    if (!sc.conv) { const k = Object.keys(GUIDE_CONV).filter(p => sc.id.startsWith(p + '-')).sort((a, b) => b.length - a.length)[0]; sc.conv = k ? [GUIDE_CONV[k]] : []; }
    scen.push(sc);
  });
}
const verbose = process.argv.includes('-v');
const only = process.argv.find(a => a.startsWith('--only='));
const maxArg = process.argv.find(a => a.startsWith('--max='));

function maskOf(s) { return s ? s.split(',').map(x => 1 << H.parseId(x.trim())).reduce((a, b) => a | b, 0) : 0; }
function orderAt(st, seat, slot) { return st.hands[seat][slot - 1]; }

function doClue(st, K, c) {
  st.cur = c.from;
  const act = H.apply(st, { type: 'clue', seat: c.from, target: c.to, clue: parseClue(c.c) });
  st.clues++; // keep the token count steady for follow-up questions
  return H.interpret(st, K, act);
}

function check(st, K, info, ex, fail, spec) {
  if (ex.chop) { const o = H.chopOf(st, K, ex.chop.seat); const slot = o < 0 ? 0 : st.hands[ex.chop.seat].indexOf(o) + 1; if (slot !== ex.chop.slot) fail(`chop slot ${slot}, expected ${ex.chop.slot}`); }
  if (ex.cannotDiscard != null) { if (H.chopOf(st, K, ex.cannotDiscard) >= 0) fail('has a chop'); }
  if (ex.focus != null && info && info.focusSlot !== ex.focus) fail(`focus slot ${info.focusSlot}, expected ${ex.focus}`);
  if (ex.kind && info && info.kind !== ex.kind) fail(`kind ${info.kind}, expected ${ex.kind}`);
  (ex.note || []).forEach(n => {
    const o = orderAt(st, n.seat, n.slot), note = K.notes[o];
    const got = note.cands & H.explicit(note);
    if (got !== maskOf(n.cands)) fail(`note on ${H.NAMES[n.seat]} slot ${n.slot}: {${H.maskStr(got)}}, expected {${n.cands}}`);
  });
  (ex.promise || []).forEach(n => {
    const o = orderAt(st, n.seat, n.slot), note = K.notes[o];
    if (note.promise !== maskOf(n.ids)) fail(`promise on ${H.NAMES[n.seat]} slot ${n.slot}: {${H.maskStr(note.promise)}}, expected {${n.ids}}`);
  });
  (ex.trash || []).forEach(n => {
    const note = K.notes[orderAt(st, n.seat, n.slot)];
    if (!note.fixed && !note.trash) fail(`${H.NAMES[n.seat]} slot ${n.slot} should be known trash`);
  });
  (ex.notTrash || []).forEach(n => {
    const note = K.notes[orderAt(st, n.seat, n.slot)];
    if (note.fixed || note.trash) fail(`${H.NAMES[n.seat]} slot ${n.slot} should not be known trash`);
  });
  if (ex.oneOrder) {
    const os = ex.oneOrder.slots.map(sl => K.notes[orderAt(st, ex.oneOrder.seat, sl)].oneOrder);
    const ok = os.every((v, i) => v != null && (i === 0 || v > os[i - 1]));
    if (!ok) fail(`1s order on ${H.NAMES[ex.oneOrder.seat]} slots ${ex.oneOrder.slots}: [${os}], expected increasing`);
  }
  (ex.sarc || []).forEach(n => {
    const note = K.notes[orderAt(st, n.seat, n.slot)];
    const want = n.id ? H.parseId(n.id) : undefined;
    if (note.sarc !== want) fail(`${H.NAMES[n.seat]} slot ${n.slot} sarcastic mark ${note.sarc == null ? 'none' : H.idName(note.sarc)}, expected ${n.id || 'none'}`);
  });
  if (ex.reactions && info) {
    const got = info.reactions.filter(r => !r.self).map(r => `${r.seat}:${r.type}:${st.hands[r.seat].indexOf(r.order) + 1}`).sort();
    const want = ex.reactions.map(r => `${r.seat}:${r.type}:${r.slot}`).sort();
    if (got.join() !== want.join()) fail(`reactions [${got}], expected [${want}]`);
  }
  (ex.finessed || []).forEach(f => {
    const o = orderAt(st, f.seat, f.slot), n = K.notes[o];
    if (!n.finessed) fail(`${H.NAMES[f.seat]} slot ${f.slot} not finessed`);
    else if (f.ids && (n.cands & H.explicit(n)) !== maskOf(f.ids)) fail(`finessed note on ${H.NAMES[f.seat]} slot ${f.slot}: {${H.maskStr(n.cands)}}, expected {${f.ids}}`);
  });
  (ex.chopMoved || []).forEach(f => { if (!K.notes[orderAt(st, f.seat, f.slot)].cm) fail(`${H.NAMES[f.seat]} slot ${f.slot} is not Chop Moved`); });
  (ex.notChopMoved || []).forEach(f => { if (K.notes[orderAt(st, f.seat, f.slot)].cm) fail(`${H.NAMES[f.seat]} slot ${f.slot} is Chop Moved`); });
  (ex.notFinessed || []).forEach(f => { if (K.notes[orderAt(st, f.seat, f.slot)].finessed) fail(`${H.NAMES[f.seat]} slot ${f.slot} is finessed`); });
  if (ex.knownPlayable) { const o = orderAt(st, ex.knownPlayable.seat, ex.knownPlayable.slot); if (!H.knownPlayable(st, K, ex.knownPlayable.seat, o)) fail('not known playable: {' + H.maskStr(H.belief(st, K, ex.knownPlayable.seat, o)) + '}'); }
  const seat = ex.moveSeat != null ? ex.moveSeat : (spec.seat != null ? spec.seat : 0);
  if (ex.legal || ex.illegal || ex.tempo) {
    st.cur = seat;
    const evs = H.evalAll(st, K, seat);
    if (ex.legal) {
      const got = evs.filter(e => e.legal).map(e => clueKey(e.move.target, e.move.clue)).sort();
      if (got.join() !== ex.legal.slice().sort().join()) fail(`legal clues [${got}], expected [${ex.legal}]`);
    }
    (ex.illegal || []).forEach(k => { const e = evs.find(e => clueKey(e.move.target, e.move.clue) === k); if (e && e.legal) fail(`${k} should be illegal`); });
    if (ex.tempo) {
      const got = evs.filter(e => e.sound && e.kind === 'tempo' && e.badTouches === 0 && e.cardsPlayed > 0).map(e => clueKey(e.move.target, e.move.clue)).sort();
      if (got.join() !== ex.tempo.slice().sort().join()) fail(`tempo clues [${got}], expected [${ex.tempo}]`);
    }
    if (verbose) evs.forEach(e => console.log('   ', clueKey(e.move.target, e.move.clue), e.legal ? 'LEGAL' : '', e.kind, e.name, e.problems.join('; ')));
  }
  if (ex.move) {
    st.cur = seat;
    const d = H.chooseMove(st, K, seat);
    const m = d.move, w = ex.move;
    const desc = m.type === 'clue' ? `clue ${clueKey(m.target, m.clue)}` : `${m.type} slot ${st.hands[seat].indexOf(m.order) + 1}`;
    if (w.type && m.type !== w.type) fail(`move ${desc} (${d.rule}: ${d.text}), expected ${w.type}`);
    else if (w.slot && st.hands[seat].indexOf(m.order) + 1 !== w.slot) fail(`move ${desc}, expected slot ${w.slot}`);
    else if (w.to != null && m.target !== w.to) fail(`move ${desc}, expected clue to ${w.to}`);
    else if (w.c && w.c.indexOf(clueKey(m.target, m.clue).split(':')[1]) < 0) fail(`move ${desc}, expected ${w.c}`);
    else if (w.anyOf && w.anyOf.indexOf(clueKey(m.target, m.clue)) < 0) fail(`move ${desc}, expected one of ${w.anyOf}`);
    else if (w.notPlaySlot && m.type === 'play' && st.hands[seat].indexOf(m.order) + 1 === w.notPlaySlot) fail(`plays slot ${w.notPlaySlot}`);
    else if (w.focusSlot && (m.type !== 'clue' || d.ev.info.focusSlot !== w.focusSlot)) fail(`move ${desc}, expected a clue focusing slot ${w.focusSlot}`);
    if (verbose) console.log('    move:', desc, d.rule, d.text);
  }
  if (ex.discardEndsEarly) {
    st.cur = ex.discardEndsEarly.seat;
    const o = orderAt(st, st.cur, ex.discardEndsEarly.slot);
    const act = H.apply(st, { type: 'discard', seat: st.cur, order: o }); H.interpret(st, K, act);
    if (st.earlyGame) fail('still early game');
  }
}

// One action of a scenario's follow-up: a clue, play or discard.
function doStep(st, K, t) {
  if (t.clue) return doClue(st, K, t.clue);
  const seat = t.seat;
  st.cur = seat;
  const act = H.apply(st, { type: t.type, seat, order: orderAt(st, seat, t.slot) });
  if (t.type === 'discard') st.clues = Math.max(0, st.clues - 1);
  return H.interpret(st, K, act);
}

// The position a scenario describes. Fillers on the clued player's expected-note
// slots are pinned to those notes, so the real cards agree with the reading.
function specOf(sc, level) {
  const spec = Object.assign({}, sc.pos, { level });
  if (sc.clue) {
    spec.clue = sc.clue;
    const pin = ((sc.expect && sc.expect.note) || []).filter(n => n.seat === sc.clue.to && n.cands);
    if (pin.length && !spec.pin) spec.pin = pin;
  }
  return spec;
}

function runAt(sc, level, expect) {
  const errs = [];
  const fail = m => errs.push(m);
  try {
    const spec = specOf(sc, level);
    const { st, K } = build(spec);
    let info = sc.clue ? doClue(st, K, sc.clue) : null;
    if (expect) check(st, K, info, expect, fail, spec);
    let t = expect === sc.expect ? sc.then : null;
    while (t) {
      info = doStep(st, K, t);
      if (t.expect) check(st, K, info, t.expect, fail, spec);
      t = t.next || null;
    }
  } catch (e) { errs.push('error: ' + e.stack.split('\n').slice(0, 3).join(' | ')); }
  return errs;
}

// Giver side: the scenario's clue, judged by the player giving it. The guide gives
// these clues as good ones unless the scenario says giver: 'bad' (the guide shows
// it as a mistake) or giver: {skip: 'reason'}. A good clue must be legal, be on the
// giver's valid moves list, and not be graded a slip by the review.
function giverCheck(sc, level) {
  const g = sc.giver || 'good';
  if (!sc.clue || g.skip) return [];
  const errs = [];
  try {
    const { st, K } = build(specOf(sc, level));
    const seat = sc.clue.from, clue = parseClue(sc.clue.c), key = clueKey(sc.clue.to, clue);
    st.cur = seat;
    const ev = H.evalClue(st, K, seat, sc.clue.to, clue);
    if (g === 'bad') { if (ev.legal) errs.push(`giver: ${key} is legal, the guide calls it bad`); return errs; }
    if (!ev.legal) return [`giver: ${key} refused (${ev.kind}): ${ev.problems.join('; ')}`];
    const mv = { type: 'clue', seat, target: sc.clue.to, clue };
    if (!H.rankedMoves(st, K, seat).some(x => H.sameMove(x.move, mv))) errs.push(`giver: ${key} is legal but not on the valid moves list`);
    const gr = H.gradeMove(st, K, seat, mv, H.chooseMove(st, K, seat));
    if (gr.grade === 'violation') errs.push(`giver: review grades ${key} a slip: ${gr.problems.map(p => p.text).join(' ')}`);
  } catch (e) { errs.push('giver error: ' + e.message); }
  return errs;
}

let pass = 0, failN = 0;
const MAX = maxArg ? +maxArg.slice(6) : H.LEVELS.MAX; // --max=N also runs levels not selectable yet
for (const sc of scen) {
  if (only && sc.id !== only.slice(7)) continue;
  if (sc.level > MAX) continue;
  const runs = [];
  for (let L = sc.level; L <= MAX; L++) if (!(sc.supersededAt && L >= sc.supersededAt)) runs.push([L, sc.expect]);
  if (sc.below && sc.level > 1) runs.push([sc.level - 1, sc.below]);
  for (const [L, ex] of runs) {
    const errs = runAt(sc, L, ex);
    if (ex === sc.expect) errs.push(...giverCheck(sc, L));
    const tag = sc.id + (L !== sc.level ? ' @level ' + L : '');
    if (errs.length) { failN++; console.log('FAIL', tag, '\n   ' + errs.join('\n   ')); } else { pass++; if (verbose) console.log('ok  ', tag); }
  }
}
// Coverage: every built convention has at least one scenario.
const missing = H.LEVELS.REG.filter(c => c.kind === 'conv' && c.level <= MAX && !scen.some(sc => sc.conv.indexOf(c.id) >= 0));
if (missing.length && !only) { failN++; console.log('FAIL coverage: no scenario for ' + missing.map(c => c.id + ' (level ' + c.level + ')').join(', ')); }
console.log(`${pass} passed, ${failN} failed of ${pass + failN} (levels 1-${MAX})`);
process.exit(failN ? 1 : 0);
