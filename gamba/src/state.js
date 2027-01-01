// Everything the player has, saved in this browser.
import { FIZZ_FULL } from './rules/gacha.js';
import { fresh as noMissions } from './rules/missions.js';
import { fresh as noAwards, merge as awards } from './rules/achievements.js';
export const COIN_CAP = 10000, REFILL_SECONDS = 2 * 3600;
// ?admin in the address opens a separate save, so testing never reads or writes the real one
export const TEST = new URLSearchParams(globalThis.location?.search || '').has('admin');
export const KEY = TEST ? 'pleasure-casino-test' : 'pleasure-casino-v1', TAB = KEY + '-tab';
const fresh = () => ({
  v: 1, started: Date.now(), seen: Date.now(),
  coins: COIN_CAP, pearls: 0, keys: 0, gold: 0, fizz: 0,
  pity5: 0, pity4: 0, owned: {}, met: [], newIds: [], host: null,
  pot: 2500, bet: 50, power: .55, log: [],
  love: {}, dates: {},          // affection points and finished dates, by guest
  heat: 0, lit: {}, spins: [], fever: 0,          // pachinko: the red tube, lit lanterns, wheel spins still to show, seconds of fever left
  mis: noMissions(),            // the mission board, the crew that is out, who is resting, and the gift bag
  ...noAwards(),                // achievements, usable items, neon colors and other looks, the stamp card
  sound: .7, music: .5, calm: false,
  unlocked: { pearls: false, keys: false }, tips: {},
  stats: { spins: 0, balls: 0, pulls: 0, best: 0, fevers: 0, five: 0, playMs: 0 },
});
export let st = fresh();
const subs = new Set();
export const onChange = f => { subs.add(f); return () => subs.delete(f); };
export const changed = (k, d) => { dirty = true; subs.forEach(f => f(k, d)); };
let dirty = false, frozen = false, storageOk = true;

export function load() {
  try { localStorage.setItem(TAB, Math.random().toString(36).slice(2)); } catch { /* reported below */ }   // the newest tab owns the save
  try {
    const t = JSON.parse(localStorage.getItem(KEY));
    if (t && t.v === 1) { const f = fresh(); st = { ...f, ...t, stats: { ...f.stats, ...t.stats }, mis: { ...f.mis, ...t.mis }, unlocked: { ...f.unlocked, ...t.unlocked }, tips: { ...t.tips }, ...awards(f, t) }; }
  } catch { storageOk = false; }
  const before = Math.floor(st.coins);
  refill();
  return { away: Math.floor(st.coins) - before };
}
export function save() {
  if (frozen) return;
  try { localStorage.setItem(KEY, JSON.stringify(st)); dirty = false; storageOk = true; } catch { storageOk = false; }
}
export const canSave = () => storageOk;
setInterval(() => dirty && save(), 1500);
addEventListener('pagehide', save);
document.addEventListener('visibilitychange', () => document.hidden && save());
// a newer tab has claimed the save, so this older one stops writing to it
addEventListener('storage', e => { if (e.key === TAB && e.newValue && !frozen) { frozen = true; subs.forEach(f => f('othertab')); } });
// for src/sync.js: another save takes this one's place, and nothing more is written until the page loads again
export const parse = t => { try { const o = JSON.parse(t); return o && o.v === 1 && o.owned && o.stats ? o : null; } catch { return null; } };
export const isFrozen = () => frozen;
export function replace(t) { localStorage.setItem(KEY, t); frozen = true; }
export function wipe() { frozen = true; if (!TEST) localStorage.removeItem('pleasure-casino-sync'); localStorage.removeItem(KEY); location.reload(); }

// Coins trickle in at one steady rate, a full purse every two hours, and stop at the cap.
export function refill() {
  const now = Date.now(), dt = Math.max(0, now - st.seen) / 1000;
  st.seen = now;
  if (st.coins < COIN_CAP) { st.coins = Math.min(COIN_CAP, st.coins + dt * COIN_CAP / REFILL_SECONDS); dirty = true; return true; }
  return false;
}
export const secondsToFull = () => Math.max(0, (COIN_CAP - st.coins) / COIN_CAP * REFILL_SECONDS);

// Lifetime counters in st.stats. count adds, peak keeps the best, once collects different things. achievements/achievements.txt uses these names.
export const count = (k, n = 1) => { st.stats[k] = (st.stats[k] || 0) + n; changed('stat', k); };
export const peak = (k, v) => { if (v > (st.stats[k] || 0)) { st.stats[k] = v; changed('stat', k); } };
export const once = (k, id) => { const o = st.stats[k] ||= {}; if (!o[id]) { o[id] = 1; changed('stat', k); } };
// called on every paid spin and ball: a later calendar date than last time is a new day (turning the clock back is not)
export const played = () => { const d = new Date(), k = d.getFullYear() * 1e4 + (d.getMonth() + 1) * 100 + d.getDate(); if (k > (st.stats.day || 0)) { st.stats.day = k; count('days'); } };

export function give(kind, n, from) {
  if (!n) return;
  st[kind] += n;
  if (kind === 'fizz') while (st.fizz >= FIZZ_FULL) { st.fizz -= FIZZ_FULL; st.gold++; changed('tower'); }
  if (kind === 'pearls' && !st.unlocked.pearls) { st.unlocked.pearls = true; changed('unlock', 'pearls'); }
  if (kind === 'gold') st.unlocked.keys = true;
  if ((kind === 'keys') && !st.unlocked.keys) { st.unlocked.keys = true; changed('unlock', 'keys'); }
  changed(kind, { n, from });
}
export function pay(kind, n) {
  if (Math.floor(st[kind]) < n) return false;
  st[kind] -= n; changed(kind, { n: -n });
  return true;
}
