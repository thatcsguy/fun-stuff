// The Velvet Floor: pull rules, pity and the champagne tower.
export const RATE5 = .008, SOFT5 = 36, SOFT_STEP = .065, HARD5 = 50;
export const RATE4 = .07, HARD4 = 10;
export const LATE = 95, FRESH = .5;          // once this many guests have been met, half of all repeats are swapped for somebody new, so the end does not drag
export const FIZZ_FULL = 150;               // a full tower is one Diamond Key: always somebody new
export const DUPE_FIZZ = { 4: 6, 5: 30 };
export const MAX_HEARTS = 5;

export const rate5 = pity => pity + 1 >= HARD5 ? 1 : pity + 1 < SOFT5 ? RATE5 : RATE5 + (pity + 2 - SOFT5) * SOFT_STEP;

const FILLER = [
  { w: 44, kind: 'fizz', n: 1, name: 'A splash of fizz' },
  { w: 18, kind: 'fizz', n: 3, name: 'A full flute' },
  { w: 4, kind: 'fizz', n: 10, name: 'A magnum' },
  { w: 18, kind: 'coins', n: 100, name: 'Coat-check coins' },
  { w: 4, kind: 'coins', n: 500, name: 'A forgotten wallet' },
  { w: 9, kind: 'pearls', n: 10, name: 'Loose pearls' },
  { w: 3, kind: 'pearls', n: 40, name: 'A broken necklace' },
];

// state: { pity5, pity4, owned: {id: copies} }
export function pull(rnd, state, pool, golden = false) {
  const pick = a => a[Math.floor(rnd() * a.length)];
  let stars = 0;
  if (!golden && !Object.keys(state.owned).length && !state.pity5) state.pity4 = HARD4 - 1;   // the very first door always has someone behind it
  if (golden) {
    const fresh = pool.filter(c => !state.owned[c.id]);
    const five = fresh.filter(c => c.stars === 5), four = fresh.filter(c => c.stars === 4);
    const from = four.length && (!five.length || rnd() > .15) ? four : five.length ? five : pool;
    const c = pick(from);
    const isNew = !state.owned[c.id];
    state.owned[c.id] = (state.owned[c.id] || 0) + 1;
    return { stars: c.stars, id: c.id, isNew, golden: true, fizz: isNew ? 0 : DUPE_FIZZ[c.stars] };
  }
  if (rnd() < rate5(state.pity5)) stars = 5;
  else if (state.pity4 + 1 >= HARD4 || rnd() < RATE4) stars = 4;
  state.pity5 = stars === 5 ? 0 : state.pity5 + 1;
  state.pity4 = stars ? 0 : state.pity4 + 1;
  if (!stars) {
    let r = rnd() * FILLER.reduce((a, f) => a + f.w, 0);
    const f = FILLER.find(f => (r -= f.w) < 0) || FILLER[0];
    return { stars: 3, item: { kind: f.kind, n: f.n, name: f.name } };
  }
  const all = pool.filter(c => c.stars === stars); let c = pick(all);
  if (state.owned[c.id] && Object.keys(state.owned).length >= LATE && rnd() < FRESH) { const fresh = all.filter(c => !state.owned[c.id]); if (fresh.length) c = pick(fresh); }
  const isNew = !state.owned[c.id];
  state.owned[c.id] = (state.owned[c.id] || 0) + 1;
  return { stars, id: c.id, isNew, fizz: isNew ? 0 : DUPE_FIZZ[stars] };
}
