// One command for every Hanabi engine check (plain Node, CPU only). Prints one
// line per check and PASS/FAIL. Run from hanabi/: node tools/check.js [--quick]
// --quick: fewer games (for a fast loop while fixing; run the full one before merging).
// The definition of done is in hanabi/README.md.
const { spawnSync } = require('child_process');
const path = require('path');
const H = require('./load.js');
const quick = process.argv.includes('--quick');
const G = quick ? { sp: 100, au: 6, hu: 20 } : { sp: 300, au: 12, hu: 60 };
const tool = f => path.join(__dirname, f);
const MAX = H.LEVELS.MAX;

const checks = [
  ['golden (level 1 lock)', ['golden.js'], o => /lock intact/.test(o), o => last(o)],
  ['guide scenarios, both sides', ['test_scenarios.js'], null, o => last(o)],
  ['saved game exports', ['test_exports.js'], null, o => last(o)],
  ['how games end (maximum score rule)', ['test_end.js', quick ? 20 : 60], null, o => last(o)],
  ['complex-clue marks in the review', ['test_complex.js'], null, o => last(o)],
];
for (let L = 1; L <= MAX; L++) checks.push([`self-play L${L} (${G.sp} games) + floors`, ['selfplay.js', G.sp, 1, '--level', L, '-q', '--floors'],
  o => / unexplained 0 /.test(o) && /games with problems 0/.test(o) && /^floors level \d+: ok/m.test(o),
  o => { const a = (o.match(/avg score ([\d.]+)/) || [])[1], u = (o.match(/unexplained (\d+)/) || [])[1], p = (o.match(/games with problems (\d+)/) || [])[1];
    const f = (o.match(/^floors level \d+: (.*)$/m) || [])[1] || '?';
    return `avg ${a}, unexplained strikes ${u}, games with problems ${p}, floors ${f}`; }]);
// self-play seeds that once broke (level 5): each must stay clean
// 216: a clue duplicated the card a Layered Finesse was waiting for; 768: a Hidden Finesse
// re-read ignored a finesse already on another player; 428: a Layered Finesse queued on a
// player still blind-playing another; 306: an Ambiguous Finesse whose wrong note vanished by
// the end of the round; 2506: a clue duplicated an outer layer still to be blind-played
// (all 2026-12-21, when the bots started giving Layered Finesses)
checks.push(['self-play regression seeds (L5)', ['selfplay.js', '--seeds', '216,306,428,768,2506', '--level', 5],
  o => / unexplained 0 /.test(o) && /games with problems 0/.test(o), o => (o.match(/strikes \d+ unexplained \d+ +games with problems \d+/) || ['?'])[0]]);
checks.push([`refused-clue audit, bots (${G.au} games/level)`, ['audit_rejects.js', '--games', G.au], null, o => summary(o)]);
checks.push([`refused-clue audit, sloppy human (${G.au} games/level)`, ['audit_rejects.js', '--games', G.au, '--human'], null, o => summary(o)]);
checks.push([`sloppy humans L1 (${G.hu} games per kind)`, ['test_human.js', G.hu], null, o => o.trim().split('\n').filter(l => /crashes [1-9]|unfinished [1-9]|written off [1-9]/.test(l)).join('; ') || 'no crashes, stalls or good cards written off']);
checks.push([`  ... at level ${MAX}`, ['test_human.js', G.hu, '--level', MAX], null, o => o.trim().split('\n').filter(l => /crashes [1-9]|unfinished [1-9]|written off [1-9]/.test(l)).join('; ') || 'no crashes, stalls or good cards written off']);

function last(o) { const l = o.trim().split('\n'); return l[l.length - 1]; }
function summary(o) { const lines = o.trim().split('\n'); const bad = lines.filter(l => /^\s+(NEW|OVER)/.test(l)); return last(o) + (bad.length ? ' | ' + bad.slice(0, 3).map(s => s.trim()).join(' | ') : ''); }

const t0 = Date.now();
let failed = 0;
for (const [name, argv, ok, sum] of checks) {
  const t = Date.now();
  const r = spawnSync(process.execPath, [tool(argv[0]), ...argv.slice(1).map(String)], { encoding: 'utf8', cwd: path.join(__dirname, '..'), maxBuffer: 64 << 20 });
  const out = (r.stdout || '') + (r.stderr || '');
  const pass = r.status === 0 && (!ok || ok(out));
  if (!pass) failed++;
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name.padEnd(46)} ${sum(out)}  (${((Date.now() - t) / 1000).toFixed(0)} s)`);
}
console.log(`${failed ? 'FAIL: ' + failed + ' check(s)' : 'ALL PASS'} in ${((Date.now() - t0) / 1000).toFixed(0)} s${quick ? ' (quick)' : ''}`);
process.exit(failed ? 1 : 0);
