// Audit of wrongly refused clues (giver-side false refusals).
// Plays seeded games; at every turn with a clue token it takes each clue the
// engine REFUSES that touches only useful, unduplicated cards, plays it forward
// two rounds with the bots, and keeps the ones that play out cleanly (no misplay,
// no touched card discarded, a touched card played, score at least the engine
// pick's). Those are grouped by the engine's refusal reason.
// Every group must be in tools/audit_allow.js with a verdict ("correct, because
// ...") and a ceiling per 100 games; a new group, or a count over its ceiling,
// fails. Bugs found this way get fixed, not allowlisted.
//
// usage: node tools/audit_rejects.js [--games N] [--level L | --levels 1-5] [--human] [-v]
//   --human   seat 0 is a sloppy human (random clues half the time), as in test_human.js
//   -v        print an example position for every group
const H = require('./load.js');
const ALLOW = require('./audit_allow.js');
const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const GAMES = +arg('--games', 20);
const lv = arg('--levels', arg('--level', '1-' + H.LEVELS.MAX)).split('-').map(Number);
const LEVELS = []; for (let l = lv[0]; l <= (lv[1] || lv[0]); l++) LEVELS.push(l);
const HUMAN = args.includes('--human'), VERBOSE = args.includes('-v');

// group key: the first refusal reason with card and player names taken out
const norm = p => p.replace(/\b(red|yellow|green|blue|purple) [1-5]\b/g, 'X').replace(/\b(Alice|Bob|Cathy|Donald)('s)?\b/g, 'P').replace(/\b(they|he|she)\b/g, 'P');
function rnd(st) { return H.rng(st.seed * 7919 + st.turn)(); }

function goodTouch(st, K, e) {
  const fresh = (e.info && e.info.fresh) || [];
  if (!fresh.length) return null;
  const ids = fresh.map(o => st.cards[o].id);
  if (ids.some(id => H.isTrash(st, id)) || new Set(ids).size < ids.length) return null;
  for (let p = 0; p < st.nP; p++) for (const o of st.hands[p]) if (fresh.indexOf(o) < 0 && H.touched(K.notes[o]) && ids.indexOf(st.cards[o].id) >= 0) return null;
  return fresh;
}

function auditLevel(level) {
  const groups = {};
  let turns = 0, refused = 0, skipped = 0;
  for (let seed = 1; seed <= GAMES; seed++) {
    const st = H.newGame({ seed, level }), K = H.newKnowledge(st), start = st.cur, toks = [];
    const tok = m => m.type === 'clue' ? 'c' + m.target + (m.clue.kind === 'rank' ? m.clue.value : H.SUITS[m.clue.value]) : (m.type === 'play' ? 'p' : 'd') + m.order;
    let g = 0;
    while (!st.over && g++ < 400) {
      const seat = st.cur;
      let d = H.chooseMove(st, K, seat);
      if (st.clues > 0 && !(HUMAN && seat === 0)) {
        turns++;
        const n = 2 * st.nP;
        let base = null;
        for (const e of H.evalAll(st, K, seat)) {
          if (e.legal || e.layerNote) continue;
          const fresh = goodTouch(st, K, e);
          if (!fresh) continue;
          refused++;
          // reasons that are right by principle are not played forward (saves most of the time)
          const k0 = norm(e.problems[0] || '?');
          if (ALLOW.some(a => a.skip && a.reason.test(k0))) { skipped++; continue; }
          base = base || H.rollForward(st, K, d.move, n, []);
          const r = H.rollForward(st, K, e.move, n, fresh);
          if (r.strike || r.lost || r.played < 1 || r.gain < base.gain) continue;
          const k = norm(e.problems[0] || '?');
          const gr = groups[k] = groups[k] || { n: 0, ex: '' };
          gr.n++;
          if (!gr.ex) gr.ex = `seed ${seed} turn ${st.turn} ${H.NAMES[seat]} clues ${H.clueStr(e.move.clue)} to ${H.NAMES[e.move.target]} (gain ${r.gain} vs engine ${base.gain}); see: node tools/replay_export.js --seed ${seed} --level ${level} ` + (HUMAN ? `--start ${start} --moves "${toks.join(' ')}"` : '--selfplay') + ` --clues ${st.turn + 1}`;
        }
      }
      if (HUMAN && seat === 0 && st.clues > 0 && rnd(st) < 0.5) {
        const ms = H.legalMoves(st).filter(m => m.type === 'clue');
        if (ms.length) d = { move: ms[Math.floor(rnd(st) * ms.length)] };
      }
      toks.push(tok(d.move));
      const act = H.apply(st, d.move); H.interpret(st, K, act);
    }
  }
  return { groups, turns, refused, skipped };
}

// allowlist lookup: entries {levels: [lo, hi], reason: RegExp, per100, why}
function allowed(level, key) {
  return ALLOW.find(a => level >= a.levels[0] && level <= a.levels[1] && a.reason.test(key) && (!a.human || HUMAN));
}

let bad = 0;
const t0 = Date.now();
const out = [];
for (const L of LEVELS) {
  const r = auditLevel(L);
  const keys = Object.keys(r.groups).sort((a, b) => r.groups[b].n - r.groups[a].n);
  const fails = [];
  // counts are summed per allowlist entry (one entry can cover several wordings)
  const perEntry = new Map();
  for (const k of keys) {
    const a = allowed(L, k);
    if (!a) { fails.push(`NEW group (${r.groups[k].n}): ${k}\n      e.g. ${r.groups[k].ex}`); continue; }
    perEntry.set(a, (perEntry.get(a) || 0) + r.groups[k].n);
  }
  for (const [a, n] of perEntry) {
    const cap = Math.ceil(a.per100 * GAMES / 100) + 2;
    if (n > cap) fails.push(`OVER ceiling: ${n} > ${cap} for "${a.reason.source}" (${a.why})`);
  }
  const total = keys.reduce((s, k) => s + r.groups[k].n, 0);
  out.push(`L${L}${HUMAN ? ' +human' : ''}: ${r.turns} turns, ${r.refused} refused good-touch clues (${r.skipped} skipped as correct by principle), ${total} play out cleanly in ${keys.length} group(s) ${fails.length ? 'FAIL' : 'ok'}`);
  fails.forEach(f => out.push('   ' + f));
  if (VERBOSE) keys.forEach(k => out.push(`   ${String(r.groups[k].n).padStart(4)} ${k}\n        e.g. ${r.groups[k].ex}`));
  if (fails.length) bad++;
}
out.forEach(l => console.log(l));
console.log(`audit ${bad ? 'FAIL' : 'ok'} (${GAMES} games per level, ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
process.exit(bad ? 1 : 0);
