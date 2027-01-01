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
// Pays for 3, 4 and 5 of a kind, as a multiple of the whole bet.
export const PAY = {
  1: [4, 20, 0],        // five sevens win the jackpot pot
  2: [2, 8, 40],
  3: [1.4, 4.4, 22],
  4: [.8, 2.2, 11],
  5: [.4, 1.4, 7],
  6: [.24, .8, 3.6],
  7: [.24, .8, 3.6],
};
export const PEARL_PAY = { 3: 3, 4: 9, 5: 24, 6: 60 };   // pearls at a 50-coin bet
export const pearlsAt = (n, bet, mult = 1) => Math.max(1, Math.round(n * (bet / 50) ** .6 * mult));   // a bigger bet pays more pearls, but not in step, or the biggest bet would finish the game in a third of the time
export const DOORS_NEED = 3;
export const FREE_SPINS = 7;
export const BETS = [25, 50, 100, 250, 500];
export const JACKPOT_SEED = 2500, JACKPOT_CUT = .012;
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

export function score({ grid, wilds }, bet, mult = 1, pot = 0) {
  const g = grid.map(c => c.slice());
  if (wilds) for (const [r, k] of wilds) g[r][k] = 0;
  const wins = [];
  let coins = 0, jackpot = 0;
  LINES.forEach((line, i) => {
    let sym = g[0][line[0]], n = 1;
    if (sym >= 8) return;
    while (n < 5 && (g[n][line[n]] === 0 || g[n][line[n]] === sym)) n++;
    if (n < 3) return;
    let pay = PAY[sym][n - 3] * bet * mult;
    if (sym === 1 && n === 5) { if (jackpot) return; jackpot = pot * Math.max(1, bet / 50); pay = jackpot; }
    pay = Math.round(pay);
    coins += pay;
    wins.push({ line: i, sym, n, pay });
  });
  const cells = k => { const o = []; g.forEach((c, r) => c.forEach((v, j) => v === k && o.push([r, j]))); return o; };
  const pearlCells = cells(8), moonCells = cells(9), doorCells = cells(10);
  const pearls = pearlCells.length >= 3 ? pearlsAt(PEARL_PAY[Math.min(6, pearlCells.length)], bet, mult) : 0;
  return { grid: g, wins, coins, jackpot, pearls, pearlCells, moonCells, doorCells, free: moonCells.length >= 3 ? FREE_SPINS : 0, doors: doorCells.length >= DOORS_NEED };
}

export const windowAt = stops => stops.map((p, r) => [0, 1, 2].map(k => STRIPS[r][(p + k) % STRIPS[r].length]));

// --- Hold and nudge: some spins that win nothing come back as an offer, and the player decides what to do with it.
export const OFFER_ODDS = .24, OFFER_MULT = 1.5, OFFER_KEY = .1;   // what a hold or nudge wins is doubled, and one win in four drops a key
export const HEAT_KEYS = [5];                               // After Hours pays a key each time the heat reaches one of these
const mod = (a, n) => ((a % n) + n) % n;
export const bump = (stops, r, d) => stops.map((p, i) => i === r ? mod(p + d, STRIPS[r].length) : p);
export const worth = (stops, bet, mult = 1) => { const q = score({ grid: windowAt(stops) }, bet, mult); return { ...q, value: q.coins + q.pearls * 25 + (q.free ? bet * 12 : 0) + (q.doors ? bet * 10 : 0) }; };
export function bestNudge(stops, n, bet) {      // best result within n bumps, for deciding whether an offer is fair and for the simulation
  let best = { value: 0, moves: [] };
  const go = (s, left, moves) => { const v = worth(s, bet).value; if (v > best.value) best = { value: v, moves }; if (left) for (let r = 0; r < 5; r++) for (const d of [-1, 1]) go(bump(s, r, d), left - 1, [...moves, [r, d]]); };
  go(stops, n, []); return best;
}
// Nudges are only offered when some nudge wins. Everything else becomes a hold.
export function offer(rnd, stops, bet) {
  if (rnd() >= OFFER_ODDS) return null;
  const n = 1 + (rnd() < .25 ? 1 : 0);
  if (rnd() < .65 && bestNudge(stops, n, bet).value > 0) return { kind: 'nudge', n };
  return { kind: 'hold' };
}
export const respin = (rnd, stops, held) => { const s = stops.map((p, r) => held[r] ? p : Math.floor(rnd() * STRIPS[r].length)); return { stops: s, grid: windowAt(s), wilds: null }; };

// --- The velvet doors: nine doors, two bouncers. Coins are multiples of the bet, pearls are for a 50-coin bet, keys are the same at any bet.
export const DOORS = [{ kind: 'coins', n: 2 }, { kind: 'coins', n: 5 }, { kind: 'pearls', n: 5 }, { kind: 'pearls', n: 10 }, { kind: 'keys', n: 1 }, { kind: 'double' }, { kind: 'bribe' }, { kind: 'bouncer' }, { kind: 'bouncer' }];
// The doors are shuffled before the first pick, so which door is picked decides nothing the shuffle has not.
export function doors(rnd, bet) {
  const deck = DOORS.map(d => ({ ...d })); for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  // nobody is thrown out at the first door
  if (deck[0].kind === 'bouncer') { const k = deck.findIndex(d => d.kind !== 'bouncer'); [deck[0], deck[k]] = [deck[k], deck[0]]; }
  let coins = 0, pearls = 0, keys = 0, bribe = false, n = 0;
  for (const d of deck) {
    n++; if (d.kind === 'coins') coins += d.n * bet; if (d.kind === 'pearls') pearls += pearlsAt(d.n, bet);
    if (d.kind === 'keys') keys += d.n;
    if (d.kind === 'double') { coins *= 2; pearls *= 2; keys *= 2; } if (d.kind === 'bribe') bribe = true;
    d.coins = coins; d.pearls = pearls; d.keys = keys; if (d.kind === 'bouncer') { if (!bribe) break; bribe = false; d.bribed = true; }
  }
  return { deck, picks: n, coins, pearls, keys };
}
