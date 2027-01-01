// Everything the player has, saved in this browser.
import { FIZZ_FULL } from './rules/gacha.js';
import { fresh as noMissions } from './rules/missions.js';
import { fresh as noAwards, merge as awards } from './rules/achievements.js';
import { JACKPOT_SEED } from './rules/slot.js';
import { HEAT_FULL } from './rules/pachinko.js';
// The machines are free. What they pay is keys, or gold, and this much gold is cast into a key.
// In the code gold is called dust, because st.gold has always been the diamond keys.
export const DUST = 100;
// ?admin in the address opens a separate save, so testing never reads or writes the real one
export const TEST = new URLSearchParams(globalThis.location?.search || '').has('admin');
export const KEY = TEST ? 'pleasure-casino-test' : 'pleasure-casino-v1', TAB = KEY + '-tab';
const fresh = () => ({
  v: 1, started: Date.now(), seen: Date.now(),
  dust: 0, keys: 0, gold: 0, fizz: 0,
  pity5: 0, pity4: 0, owned: {}, met: [], newIds: [], host: null,
  pot: JACKPOT_SEED, power: .83, log: [],
  love: {}, dates: {},          // affection points and finished dates, by guest
  heat: 0, lit: {}, spins: [], fever: 0,          // pachinko: the red tube, lit lanterns, wheel spins still to show, seconds of fever left
  mis: noMissions(),            // the mission board, the crew that is out, who is resting, and the gift bag
  ...noAwards(),                // achievements, usable items, neon colors and other looks, the stamp card
  sound: .7, music: .5, calm: false,
  unlocked: { keys: false }, tips: {},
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
  // the pachinko board was rebuilt, and the best spot for Auto moved a little to the right
  if (!st.tips.aim2) { st.tips.aim2 = true; if (st.power >= .7 && st.power < .82) st.power = .83; }
  const old = 'coins' in st; return { old, traded: trade(st) };
}
// Saves from when the machines took coins and pearls: the house buys what is left. A hundred pearls used to come to about thirteen keys.
export function trade(s) {
  if (!('coins' in s) && !('pearls' in s)) return 0;
  const n = Math.round((s.pearls || 0) * .13) + Math.min(10, Math.floor((s.coins || 0) / 1000));
  s.keys += n; if (n) s.unlocked.keys = true; s.pot = JACKPOT_SEED; s.stats.best = 0; if (s.heat) s.heat *= HEAT_FULL / 65;      // the red tube was smaller too
  delete s.coins; delete s.pearls; delete s.bet; delete s.unlocked.pearls; dirty = true; return n;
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

// Lifetime counters in st.stats. count adds, peak keeps the best, once collects different things. achievements/achievements.txt uses these names.
export const count = (k, n = 1) => { st.stats[k] = (st.stats[k] || 0) + n; changed('stat', k); };
export const peak = (k, v) => { if (v > (st.stats[k] || 0)) { st.stats[k] = v; changed('stat', k); } };
export const once = (k, id) => { const o = st.stats[k] ||= {}; if (!o[id]) { o[id] = 1; changed('stat', k); } };
// called on every spin and ball: a later calendar date than last time is a new day (turning the clock back is not)
export const played = () => { const d = new Date(), k = d.getFullYear() * 1e4 + (d.getMonth() + 1) * 100 + d.getDate(); if (k > (st.stats.day || 0)) { st.stats.day = k; count('days'); } };

// Gold goes in here. Returns how many keys came out of it, and says nothing, so a machine can save first and show later.
export function cast(n) { st.dust += n; const k = Math.floor(st.dust / DUST); st.dust -= k * DUST; st.keys += k; dirty = true; return k; }
export function give(kind, n, from) {
  if (!n) return;
  const k = kind === 'dust' ? cast(n) : (st[kind] += n, kind === 'keys' ? n : 0);
  if (kind === 'fizz') while (st.fizz >= FIZZ_FULL) { st.fizz -= FIZZ_FULL; st.gold++; changed('tower'); }
  if (kind === 'gold') st.unlocked.keys = true;
  if (k && !st.unlocked.keys) { st.unlocked.keys = true; changed('unlock', 'keys'); }
  changed(kind, { n, from }); if (kind === 'dust' && k) { changed('keys', { n: k }); changed('cast', k); }
}
