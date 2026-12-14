// Runs the beginner's-guide scenarios against the convention engine and policy.
const { build, parseClue, clueKey, H } = require('./scenario_lib.js');
const scen = require('./scenarios/guide.js');
const verbose = process.argv.includes('-v');
const only = process.argv.find(a => a.startsWith('--only='));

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
  if (ex.reactions && info) {
    const got = info.reactions.filter(r => !r.self).map(r => `${r.seat}:${r.type}:${st.hands[r.seat].indexOf(r.order) + 1}`).sort();
    const want = ex.reactions.map(r => `${r.seat}:${r.type}:${r.slot}`).sort();
    if (got.join() !== want.join()) fail(`reactions [${got}], expected [${want}]`);
  }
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

let pass = 0, failN = 0;
for (const sc of scen) {
  if (only && sc.id !== only.slice(7)) continue;
  const errs = [];
  const fail = m => errs.push(m);
  try {
    const spec = Object.assign({}, sc.pos); if (sc.clue) spec.clue = sc.clue;
    const { st, K } = build(spec);
    let info = sc.clue ? doClue(st, K, sc.clue) : null;
    check(st, K, info, sc.expect, fail, spec);
    let t = sc.then;
    while (t) {
      info = doClue(st, K, t.clue);
      if (t.expect) check(st, K, info, t.expect, fail, spec);
      if (t.next) { t = t.next; } else t = null;
    }
  } catch (e) { errs.push('error: ' + e.stack.split('\n').slice(0, 3).join(' | ')); }
  if (errs.length) { failN++; console.log('FAIL', sc.id, '\n   ' + errs.join('\n   ')); } else { pass++; if (verbose) console.log('ok  ', sc.id); }
}
console.log(`${pass} passed, ${failN} failed of ${pass + failN}`);
process.exit(failN ? 1 : 0);
