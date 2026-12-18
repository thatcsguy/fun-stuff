// Level 1 lock: the move list of 500 seeded four-AI games at level 1 must never change.
// usage: node tools/golden.js          check against tools/golden-level1.json
//        node tools/golden.js --write  record (only before any engine change!)
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const H = require('./load.js');
const FILE = path.join(__dirname, 'golden-level1.json');
const N = 500;

function movesOf(seed) {
  const st = H.newGame({ seed, level: 1 });
  const K = H.newKnowledge(st);
  const out = [];
  let guard = 0;
  while (!st.over && guard++ < 400) {
    const d = H.chooseMove(st, K, st.cur, { practice: false });
    const m = d.move;
    out.push(m.type[0] + (m.type === 'clue' ? m.target + (m.clue.kind === 'rank' ? m.clue.value : H.SUITS[m.clue.value]) : m.order) + ':' + d.rule);
    const act = H.apply(st, Object.assign({ seat: st.cur }, m));
    H.interpret(st, K, act);
  }
  return out.join(' ') + ' =' + H.score(st);
}
const hash = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 10);

const got = [];
for (let s = 1; s <= N; s++) got.push(hash(movesOf(s)));
if (process.argv.includes('--write')) {
  fs.writeFileSync(FILE, JSON.stringify(got) + '\n');
  console.log('wrote', N, 'games');
} else {
  const want = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  const bad = [];
  want.forEach((h, i) => { if (got[i] !== h) bad.push(i + 1); });
  console.log(bad.length ? 'LEVEL 1 LOCK BROKEN: seeds ' + bad.slice(0, 20).join(', ') + (bad.length > 20 ? ' …' : '') + ` (${bad.length} of ${N})` : `level 1 lock intact (${N} games)`);
  process.exit(bad.length ? 1 : 0);
}
