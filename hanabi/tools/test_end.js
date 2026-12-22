// How a game ends: at once when the score reaches the most that is still
// possible (cards whose copies are all discarded, and everything above them,
// are lost), and otherwise as in the rules (25, three strikes, deck run out).
// Also checks that review, export and replay line agree on the ending.
// usage: node tools/test_end.js [bot games per level=60]
const H = require('./load.js');
const { build } = require('./scenario_lib.js');
const N = +(process.argv[2] || 60);
const fails = [];
let positions = 0;
const eq = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) fails.push(`${what}: got ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`); };

// ---- set positions: seat 0 plays or discards its slot 1
function position(name, spec, type, want) {
  positions++;
  const { st } = build(Object.assign({ players: ['r1 r1 y1 y1', 'x x x x', 'x x x x', 'x x x x'], clues: 4, seat: 0 }, spec));
  if (spec.strikes) st.strikes = spec.strikes;
  H.apply(st, { type, seat: 0, order: st.hands[0][0] });
  eq(name, { over: st.over, reason: st.endReason, score: H.score(st), max: H.maxScore(st) }, { over: !!want.reason, reason: want.reason || '', score: want.score, max: want.max });
  if (want.text) eq(name + ' (text)', H.endText(st), want.text);
}
const S = (r, y, g, b, p) => `r${r} y${y} g${g} b${b} p${p}`;

// Patrick's example (2026-12-22): both green 4s gone, everything else played
position('last green 4 discarded at 23', { stacks: S(5, 5, 3, 5, 5), discarded: 'g4', players: ['g4 r1 r1 y1', 'x x x x', 'x x x x', 'x x x x'] }, 'discard',
  { reason: 'max', score: 23, max: 23, text: 'Maximum possible score reached: no green 4 left to play.' });
position('last playable card played with green dead', { stacks: S(5, 5, 3, 5, 4), discarded: 'g4 g4', players: ['p5 r1 r1 y1', 'x x x x', 'x x x x', 'x x x x'] }, 'play', { reason: 'max', score: 23, max: 23 });
position('a misplay that loses nothing for good', { stacks: S(5, 5, 2, 5, 5), discarded: 'g3', players: ['g4 r1 r1 y1', 'x x x x', 'x x x x', 'x x x x'] }, 'play', { score: 22, max: 25 });
// (a misplay alone never ends the game this way: the next card of a suit is playable, so it cannot be misplayed)
position('a misplayed last green 4 caps green at 3, game goes on', { stacks: S(5, 5, 2, 5, 5), discarded: 'g4', players: ['g4 r1 r1 y1', 'x x x x', 'x x x x', 'x x x x'] }, 'play', { score: 22, max: 23 });
position('a lower card gone kills the suit above it', { stacks: S(5, 5, 1, 5, 5), discarded: 'g2', players: ['g2 r1 r1 y1', 'x x x x', 'x x x x', 'x x x x'] }, 'discard', { reason: 'max', score: 21, max: 21 });
position('two suits lost', { stacks: S(5, 5, 3, 4, 5), discarded: 'g4 g4', players: ['b5 r1 r1 y1', 'x x x x', 'x x x x', 'x x x x'] }, 'discard',
  { reason: 'max', score: 22, max: 22, text: 'Maximum possible score reached: no green 4 or blue 5 left to play.' });
position('one green 4 still out there', { stacks: S(5, 5, 3, 5, 5), players: ['g4 r1 r1 y1', 'x x x x', 'x x x x', 'x x x x'] }, 'discard', { score: 23, max: 25 });
position('another suit can still score', { stacks: S(5, 5, 3, 5, 4), discarded: 'g4', players: ['g4 r1 r1 y1', 'x x x x', 'x x x x', 'x x x x'] }, 'discard', { score: 22, max: 23 });
position('third strike still counts as a strike-out', { stacks: S(5, 5, 3, 5, 4), discarded: '', strikes: 2, players: ['r1 r1 y1 y1', 'x x x x', 'x x x x', 'x x x x'] }, 'play', { reason: 'strikes', score: 22, max: 25, text: 'Three strikes.' });
position('25 is a perfect game', { stacks: S(5, 5, 4, 5, 5), players: ['g5 r1 r1 y1', 'x x x x', 'x x x x', 'x x x x'] }, 'play', { reason: 'perfect', score: 25, max: 25, text: 'Perfect game.' });

// ---- whole bot games: the game is over exactly when it should be, and every reader agrees
const tok = m => m.type === 'clue' ? 'c' + m.target + (m.clue.kind === 'rank' ? m.clue.value : H.SUITS[m.clue.value]) : (m.type === 'play' ? 'p' : 'd') + m.order;
const replayLine = text => text.match(/moves "([^"]*)"/)[1];
const ends = {};
for (let L = 1; L <= H.LEVELS.MAX; L++) for (let seed = 1; seed <= N; seed++) {
  const st = H.newGame({ seed, level: L }), K = H.newKnowledge(st), start = st.cur, moves = [], where = `level ${L} seed ${seed}`;
  while (!st.over) {
    const mv = H.chooseMove(st, K, st.cur).move;
    moves.push({ type: mv.type, order: mv.order, target: mv.target, clue: mv.clue });
    H.interpret(st, K, H.apply(st, mv));
    if (!st.over && H.score(st) >= H.maxScore(st)) fails.push(`${where} turn ${st.turn}: score ${H.score(st)} is the maximum but the game goes on`);
  }
  ends[st.endReason] = (ends[st.endReason] || 0) + 1;
  if (st.endReason === 'deck' && H.score(st) >= H.maxScore(st)) fails.push(where + ': ended by the deck at the maximum');
  if (st.endReason !== 'max') continue;
  if (H.score(st) !== H.maxScore(st) || H.score(st) === 25) fails.push(where + ': "max" ending at the wrong score');
  // review and export (the replay line must rebuild the same game)
  const text = H.exportGame(seed, start, moves, 0, { level: L });
  if (!text.includes(`Game over: score ${H.score(st)}/25, ${st.strikes} strike(s). ${H.endText(st)}`)) fails.push(where + ': the export does not say why the game ended');
  eq(where + ' replay line', replayLine(text), moves.map(tok).join(' '));
  // a game saved before this rule went on past the end: same ending, extra moves dropped
  const old = moves.concat(st.hands[(st.cur + 1) % st.nP].slice(0, 2).map(o => ({ type: 'discard', order: o })));
  const rv = H.review(seed, start, old, 0, 4, { level: L });
  eq(where + ' old game', [rv.turns.length, rv.summary.score, rv.summary.endReason, rv.summary.dropped], [moves.length, H.score(st), 'max', 2]);
  const oldText = H.exportGame(seed, start, old, 0, { level: L });
  eq(where + ' old game replay line', replayLine(oldText), moves.map(tok).join(' '));
  if (!/played on for 2 more move/.test(oldText)) fails.push(where + ': the export does not mention the dropped moves');
}
if (!ends.max) fails.push('no bot game ended at the maximum possible score');
fails.slice(0, 20).forEach(f => console.log('FAIL ' + f));
console.log(`endings: ${positions} positions, ${N * H.LEVELS.MAX} bot games (${Object.keys(ends).map(k => k + ' ' + ends[k]).join(', ')}), ${fails.length ? fails.length + ' failed' : 'ok'}`);
process.exit(fails.length ? 1 : 0);
