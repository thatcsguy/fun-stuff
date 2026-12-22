// Seat 0 plays badly on purpose. The AIs must never crash or get stuck,
// notes must repair themselves, and no AI may write off a card it can prove is
// good, whatever clue the human gave (e.g. a Fix Clue misread). usage: node tools/test_human.js [games=200]
const H = require('./load.js');
const { playGame } = require('./selfplay.js');
const N = +process.argv[2] || 200;
const LEVEL = process.argv.indexOf('--level') >= 0 ? +process.argv[process.argv.indexOf('--level') + 1] : 1;
function rnd(st) { return H.rng(st.seed * 7919 + st.turn)(); }
const humans = {
  random: (st, K, seat) => { const ms = H.legalMoves(st); return { move: ms[Math.floor(rnd(st) * ms.length)], rule: 'human' }; },
  ignoreFinesse: (st, K, seat, d) => {
    if (d.rule === 'finesse' || d.rule === 'prompt') {
      const c = H.chopOf(st, K, seat);
      if (st.clues < 8 && c >= 0) return { move: { type: 'discard', seat, order: c }, rule: 'human' };
      const ms = H.legalMoves(st).filter(m => m.type === 'clue');
      if (ms.length) return { move: ms[0], rule: 'human' };
    }
  },
  offChop: (st, K, seat, d) => { if (d.move.type === 'discard') return { move: { type: 'discard', seat, order: st.hands[seat][0] }, rule: 'human' }; },
  badClues: (st, K, seat, d) => {
    if (st.clues > 0 && rnd(st) < 0.5) { const ms = H.legalMoves(st).filter(m => m.type === 'clue'); return { move: ms[Math.floor(rnd(st) * ms.length)], rule: 'human' }; }
  }
};
let failed = 0;
for (const name in humans) {
  let total = 0, maxTurns = 0, crashes = 0, unfinished = 0, thrown = 0;
  for (let s = 1; s <= N; s++) {
    try {
      const r = playGame(s, { human: humans[name], level: LEVEL });
      total += r.score; maxTurns = Math.max(maxTurns, r.turns);
      if (r.problems.some(p => p.what === 'game did not end')) unfinished++;
      const w = LEVEL >= 3 && r.problems.find(p => /^good card written off/.test(p.what));
      if (w) { thrown++; if (thrown < 4) console.log(name, 'seed', s, 'turn', w.turn, w.what); }
    } catch (e) { crashes++; if (crashes < 3) console.log(name, 'seed', s, e.stack.split('\n').slice(0, 4).join(' | ')); }
  }
  console.log(`L${LEVEL} ${name.padEnd(14)} games ${N}  avg score ${(total / N).toFixed(2)}  longest ${maxTurns} turns  crashes ${crashes}  unfinished ${unfinished}  good cards written off ${thrown}`);
  if (crashes || unfinished || thrown) failed++;
}
process.exit(failed ? 1 : 0);
