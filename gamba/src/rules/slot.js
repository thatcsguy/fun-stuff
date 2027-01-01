// Slot machine rules: five reels, three rows, ten lines. No drawing in here,
// so tools/sim.mjs can play millions of spins with the same code.
export const SYM = ['wild', 'seven', 'diamond', 'lips', 'champagne', 'rose', 'cherry', 'dice', 'pearl', 'moon', 'door'];
export const S = Object.fromEntries(SYM.map((n, i) => [n, i]));

// How many of each symbol on each reel's strip.
const COUNTS = [
  //        wild 7 dia lips champ rose cherry dice pearl moon door
  /* r1 */ [0, 2, 2, 3, 4, 5, 6, 6, 3, 3, 0],
  /* r2 */ [2, 1, 2, 3, 4, 5, 6, 6, 3, 0, 4],
  /* r3 */ [2, 1, 2, 3, 4, 5, 6, 5, 3, 4, 3],
  /* r4 */ [2, 1, 2, 3, 4, 5, 6, 6, 3, 0, 3],
  /* r5 */ [2, 1, 2, 3, 4, 5, 6, 6, 3, 3, 0],
];
// A fixed shuffle keeps the same strips for everyone, with no symbol next to itself.
function strip(counts, seed) {
  let s = seed;
  const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647);
  const left = counts.slice(), out = [];
  const total = counts.reduce((a, b) => a + b, 0);
  for (let i = 0; i < total; i++) {
    let best = -1, score = -1;
    for (let k = 0; k < left.length; k++) {
      if (!left[k] || out[i - 1] === k || (k >= 8 && out[i - 2] === k)) continue;
      const v = left[k] / counts[k] + rnd() * .55;
      if (v > score) { score = v; best = k; }
    }
    if (best < 0) best = left.findIndex(v => v);
    left[best]--; out.push(best);
  }
  return out;
}
export const STRIPS = COUNTS.map((c, i) => strip(c, 7001 + i * 131));

export const LINES = [
  [1, 1, 1, 1, 1], [0, 0, 0, 0, 0], [2, 2, 2, 2, 2], [0, 1, 2, 1, 0], [2, 1, 0, 1, 2],
  [0, 0, 1, 2, 2], [2, 2, 1, 0, 0], [1, 0, 0, 0, 1], [1, 2, 2, 2, 1], [1, 0, 1, 2, 1],
];
// A spin is free. Everything it wins is gold, and every 100 gold is cast into a key (DUST in src/state.js; the code calls gold "dust", because st.gold are the diamond keys).
// Gold for 3, 4 and 5 of a kind.
export const PAY = {
  1: [30, 150, 0],      // five sevens win the jackpot, which is paid in whole keys
  2: [15, 60, 300],
  3: [8, 30, 200],
  4: [4, 15, 100],
  5: [2, 10, 60],
  6: [1, 5, 25],
  7: [1, 5, 25],
};
export const SHELL_PAY = { 3: 8, 4: 30, 5: 120, 6: 300 };   // gold for shells anywhere on the reels
export const DOORS_NEED = 3;
export const FREE_SPINS = 7;
export const JACKPOT_SEED = 25, JACKPOT_GROW = .004;       // in keys: where the pot starts, and what every spin adds
export const SMALL = 5, BIG = 100, MEGA = 200;             // gold from one spin that counts as a win worth a cheer, a big win (a whole key) and a mega win
export const FAVOUR_ODDS = 1 / 55;                          // a guest throws wilds on the reels

export function spin(rnd, { free = false, favour = true } = {}) {
  const stops = STRIPS.map(s => Math.floor(rnd() * s.length));
  const grid = stops.map((p, r) => [0, 1, 2].map(k => STRIPS[r][(p + k) % STRIPS[r].length]));
  let wilds = null;
  if (rnd() < (free ? .16 : favour ? FAVOUR_ODDS : 0)) {
    wilds = [];
    const n = 2 + Math.floor(rnd() * 3);
    while (wilds.length < n) {
      const r = 1 + Math.floor(rnd() * 4), k = Math.floor(rnd() * 3);
      if (grid[r][k] < 8 && !wilds.some(w => w[0] === r && w[1] === k)) wilds.push([r, k]);
      else if (rnd() < .05) break;
    }
  }
  return { stops, grid, wilds };
}

export function score({ grid, wilds }, mult = 1, pot = 0) {
  const g = grid.map(c => c.slice());
  if (wilds) for (const [r, k] of wilds) g[r][k] = 0;
  const wins = [];
  let dust = 0, jackpot = 0;
  LINES.forEach((line, i) => {
    let sym = g[0][line[0]], n = 1;
    if (sym >= 8) return;
    while (n < 5 && (g[n][line[n]] === 0 || g[n][line[n]] === sym)) n++;
    if (n < 3) return;
    if (sym === 1 && n === 5) { if (jackpot) return; jackpot = Math.floor(pot); wins.push({ line: i, sym, n, pay: 0 }); return; }
    const pay = Math.round(PAY[sym][n - 3] * mult);
    dust += pay;
    wins.push({ line: i, sym, n, pay });
  });
  const cells = k => { const o = []; g.forEach((c, r) => c.forEach((v, j) => v === k && o.push([r, j]))); return o; };
  const shellCells = cells(8), moonCells = cells(9), doorCells = cells(10);
  const shells = shellCells.length >= 3 ? Math.round(SHELL_PAY[Math.min(6, shellCells.length)] * mult) : 0;
  return { grid: g, wins, dust: dust + shells, jackpot, shells, shellCells, moonCells, doorCells, free: moonCells.length >= 3 ? FREE_SPINS : 0, doors: doorCells.length >= DOORS_NEED };
}

export const windowAt = stops => stops.map((p, r) => [0, 1, 2].map(k => STRIPS[r][(p + k) % STRIPS[r].length]));

// --- Hold and nudge: some spins that win nothing come back as an offer, and the player decides what to do with it.
export const OFFER_ODDS = .24, OFFER_MULT = 1.5, OFFER_KEY = .3;   // what a hold or nudge wins is paid one and a half times, and this share of those wins also drops a key
export const HEAT_KEYS = [5];                               // After Hours pays a key each time the heat reaches one of these
const mod = (a, n) => ((a % n) + n) % n;
export const bump = (stops, r, d) => stops.map((p, i) => i === r ? mod(p + d, STRIPS[r].length) : p);
export const worth = (stops, mult = 1) => { const q = score({ grid: windowAt(stops) }, mult, 1); return { ...q, value: q.dust + q.jackpot * 2000 + (q.free ? 120 : 0) + (q.doors ? 90 : 0) }; };
export function bestNudge(stops, n) {      // best result within n bumps, for deciding whether an offer is fair and for the simulation
  let best = { value: 0, moves: [] };
  const go = (s, left, moves) => { const v = worth(s).value; if (v > best.value) best = { value: v, moves }; if (left) for (let r = 0; r < 5; r++) for (const d of [-1, 1]) go(bump(s, r, d), left - 1, [...moves, [r, d]]); };
  go(stops, n, []); return best;
}
// Nudges are only offered when some nudge wins. Everything else becomes a hold.
export function offer(rnd, stops) {
  if (rnd() >= OFFER_ODDS) return null;
  const n = 1 + (rnd() < .25 ? 1 : 0);
  if (rnd() < .65 && bestNudge(stops, n).value > 0) return { kind: 'nudge', n };
  return { kind: 'hold' };
}
export const respin = (rnd, stops, held) => { const s = stops.map((p, r) => held[r] ? p : Math.floor(rnd() * STRIPS[r].length)); return { stops: s, grid: windowAt(s), wilds: null }; };

// --- The velvet doors: nine doors, two bouncers. They hold gold and keys.
export const DOORS = [{ kind: 'dust', n: 5 }, { kind: 'dust', n: 10 }, { kind: 'dust', n: 15 }, { kind: 'dust', n: 30 }, { kind: 'keys', n: 1 }, { kind: 'double' }, { kind: 'bribe' }, { kind: 'bouncer' }, { kind: 'bouncer' }];
// The doors are shuffled before the first pick, so which door is picked decides nothing the shuffle has not.
export function doors(rnd) {
  const deck = DOORS.map(d => ({ ...d })); for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  // nobody is thrown out at the first door
  if (deck[0].kind === 'bouncer') { const k = deck.findIndex(d => d.kind !== 'bouncer'); [deck[0], deck[k]] = [deck[k], deck[0]]; }
  let dust = 0, keys = 0, bribe = false, n = 0;
  for (const d of deck) {
    n++; if (d.kind === 'dust') dust += d.n; if (d.kind === 'keys') keys += d.n;
    if (d.kind === 'double') { dust *= 2; keys *= 2; } if (d.kind === 'bribe') bribe = true;
    d.dust = dust; d.keys = keys; if (d.kind === 'bouncer') { if (!bribe) break; bribe = false; d.bribed = true; }
  }
  return { deck, picks: n, dust, keys };
}
