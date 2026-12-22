// Replays Patrick's saved game exports (tools/exports/*.txt): no crash, and the
// grades agreed in the thread that discussed each game must hold.
// A file needs the export's replay line ("To replay exactly: seed .., start ..,
// level .., moves "..."") and may add, one per line:
//   <Name> is the human.               (default Alice)
//   GRADE turn N: g1 g2 ...           the human's move on turn N (1-based, as in the export)
//                                     must get one of these grades: match ok unsure violation
//   REASON turn N: text               a slip reason on turn N must contain this text
//   NOREASON turn N: text             no slip reason on turn N may contain it (a wrong explanation)
// Keep a short note at the top: the question, the agreed answer, the PR.
// usage: node tools/test_exports.js [-v]
const fs = require('fs'), path = require('path');
const H = require('./load.js');
const dir = path.join(__dirname, 'exports');
let games = 0, checks = 0;
const fails = [];
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.txt')).sort()) {
  const text = fs.readFileSync(path.join(dir, f), 'utf8');
  const m = text.match(/seed\s+(\d+),\s*start\s+(\d+),\s*level\s+(\d+),\s*moves\s+"([^"]*)"/);
  if (!m) { fails.push(f + ': no replay line'); continue; }
  const hm = text.match(/(\w+) is the human/);
  const human = hm && H.NAMES.indexOf(hm[1]) >= 0 ? H.NAMES.indexOf(hm[1]) : 0;
  const moves = m[4].trim().split(/\s+/).filter(Boolean).map(t => {
    let k = t.match(/^c(\d)([1-5]|[rygbp])$/);
    if (k) return { type: 'clue', target: +k[1], clue: /\d/.test(k[2]) ? { kind: 'rank', value: +k[2] } : { kind: 'colour', value: H.SUITS.indexOf(k[2]) } };
    k = t.match(/^([pd])(\d+)$/);
    if (k) return { type: k[1] === 'p' ? 'play' : 'discard', order: +k[2] };
    throw new Error(f + ': bad move ' + t);
  });
  let rv;
  try { rv = H.review(+m[1], +m[2], moves, human, 4, { level: +m[3] }); }
  catch (e) { fails.push(f + ': crash ' + e.message); continue; }
  games++;
  // (an export from before the maximum-score ending may go on past it; those moves are dropped)
  if (rv.summary.dropped && rv.summary.endReason !== 'max') fails.push(`${f}: replayed ${rv.turns.length} of ${moves.length} moves`);
  for (const g of text.matchAll(/^GRADE turn (\d+):\s*(.+)$/gm)) {
    checks++;
    const t = rv.turns[+g[1] - 1], want = g[2].trim().split(/\s+/);
    if (!t || t.seat !== human) { fails.push(`${f}: turn ${g[1]} is not the human's`); continue; }
    if (want.indexOf(t.grade) < 0) fails.push(`${f}: turn ${g[1]} graded ${t.grade}, agreed ${want.join('/')}` + (t.problems.length ? ' (' + t.problems.map(p => p.text).join(' ') + ')' : ''));
  }
  for (const g of text.matchAll(/^(NO)?REASON turn (\d+):\s*(.+)$/gm)) {
    checks++;
    const t = rv.turns[+g[2] - 1], found = !!t && (t.problems || []).some(p => p.text.includes(g[3].trim()));
    if (found === !!g[1]) fails.push(`${f}: turn ${g[2]} ${g[1] ? 'still gives' : 'does not give'} the reason "${g[3].trim()}"`);
  }
  if (process.argv.includes('-v')) console.log(`${f}: score ${rv.summary.score}, ${rv.summary.violations.length} slip(s)`);
}
fails.forEach(x => console.log('FAIL ' + x));
console.log(`exports: ${games} game(s), ${checks} agreed grade(s) and reason(s), ${fails.length ? fails.length + ' failed' : 'ok'}`);
process.exit(fails.length ? 1 : 0);
