// The review's complex-clue marks (H.complexClue): a clue is marked when it is
// more than a plain Play Clue, Save Clue or 5 Stall. Replays the bots' own games
// through H.review and checks each mark against how the clue really connects.
// usage: node tools/test_complex.js [games per level=25] [-v]
const H = require('./load.js');
const N = +(process.argv[2] || 25);
const fails = [], count = {};
let clues = 0, marked = 0;
for (let L = 1; L <= H.LEVELS.MAX; L++) for (let seed = 1; seed <= N; seed++) {
  const st = H.newGame({ seed, level: L }), K = H.newKnowledge(st), moves = [], start = st.cur;
  while (!st.over) {
    const mv = H.chooseMove(st, K, st.cur).move;
    moves.push({ type: mv.type, order: mv.order, target: mv.target, clue: mv.clue });
    H.interpret(st, K, H.apply(st, mv));
  }
  for (const t of H.review(seed, start, moves, 0, 4, { level: L }).turns) {
    const cx = t.complex, where = `level ${L} seed ${seed} turn ${t.turn + 1}`, i = t.info;
    if (t.act.type !== 'clue') { if (cx) fails.push(where + ': a play or discard is marked'); continue; }
    clues++;
    // what the reading itself says, not its name
    const waits = i.trueKind === 'play' && (i.truePath || []).some(s => s.type !== 'known');
    const special = !!(i.fix || i.chopMove || (i.tempo && i.trueKind === 'play') || waits);
    const plain = i.trueKind === 'save' || (i.trueKind === 'play' && !waits && !i.tempo);
    if (special && !cx) fails.push(`${where}: ${H.trueName(i, t.before.st)} is not marked`);
    if (plain && cx) fails.push(`${where}: a plain ${H.trueName(i, t.before.st)} is marked as ${cx.name}`);
    if (!cx) continue;
    marked++; count[cx.name] = (count[cx.name] || 0) + 1;
    if (!cx.name || !cx.text || !/^https:/.test(cx.link)) fails.push(`${where}: ${cx.name} has no explanation or link`);
    if (/undefined|NaN/.test(cx.text + cx.how)) fails.push(`${where}: broken text "${cx.how}"`);
    if (waits && !cx.how) fails.push(`${where}: ${cx.name} does not say what it waits on`);
  }
}
if (process.argv.includes('-v')) console.log(count);
fails.slice(0, 20).forEach(f => console.log('  ' + f));
if (!marked) fails.push('no complex clue in any game');
console.log(`${fails.length ? 'FAIL ' + fails.length : 'ok'}: ${marked} of ${clues} clues marked complex, ${Object.keys(count).length} kinds`);
process.exit(fails.length ? 1 : 0);
