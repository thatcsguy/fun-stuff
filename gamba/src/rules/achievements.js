// Achievements, usable items, the stamp card and gold-foil cards: the rules only, no page.
// Content is in achievements/*.txt and explained in achievements/README.md. tools/sim.mjs runs this same code.
import * as R from './missions.js';
import { HEAT_FULL } from './pachinko.js';

export const ITEMS = ['comp', 'espresso', 'car', 'shot', 'pass'], FULL_PURSE = 10000, PASS_BET = 100, CARD = 10, FOIL_WINS = 5;
// what a full stamp card can be swapped for. No House Comp: one a card would make a full set a whole day faster.
export const STAMP_PICKS = { shot: 1, pass: 1, car: 2, espresso: 4 };
export const GROUPS = { slots: 'Slots', pachinko: 'Pachinko', floor: 'Velvet Floor', guests: 'Guests', hearts: 'Dates and gifts', missions: 'Missions', house: 'The house', secret: 'Secrets' };

const rows = t => t.split(/\r?\n/).filter(l => l.trim() && l[0] !== '#').map(l => l.split('|').map(s => s.trim()));
export function parse({ achievements, items, looks }) {
  const list = rows(achievements).map(([id, group, name, text, counter, target, reward, title, hide]) => ({
    id, group, name, text, counter, target: +target, title: title || '', hide: hide || '', family: id.replace(/\d+$/, ''),
    reward: reward.split(',').filter(Boolean).map(r => { const [kind, n] = r.trim().split(':'); return kind === 'neon' || kind === 'click' ? { kind, id: n } : { kind, n: +n }; }),
  }));
  return {
    list, byId: Object.fromEntries(list.map(a => [a.id, a])),
    items: Object.fromEntries(rows(items).map(([id, name, text, flavor, where]) => [id, { id, name, text, flavor, where }])),
    neon: rows(looks).filter(r => r[0] === 'neon').map(([, id, name, a, b]) => ({ id, name: name.replace(/ \(.*/, ''), a, b })),
    click: rows(looks).filter(r => r[0] === 'click').map(([, id, name, color, shape]) => ({ id, name: name.replace(/ \(.*/, ''), color, shape })),
  };
}

export const fresh = () => ({
  ach: { begun: false, got: {}, claimed: {}, foil: {} },
  items: { comp: 0, espresso: 0, car: 0, shot: 0, pass: 0 }, passOn: false,
  looks: { neon: [], click: [], title: [], on: { neon: 'rose', click: 'default', title: '' } },
  stamps: { taken: 0 },          // full cards already swapped; the stamps themselves are st.stats.days
});
export const merge = (f, t) => ({ ach: { ...f.ach, ...t.ach }, items: { ...f.items, ...t.items }, looks: { ...f.looks, ...t.looks, on: { ...f.looks.on, ...t.looks?.on } }, stamps: { ...f.stamps, ...t.stamps } });

const WARMUP = 20;                            // the welcome present: this many spins and this many balls
// --- counters. c is { A: this content, M: mission content, byId, roster, rnd, now }
const size = o => Object.keys(o || {}).length;
export function value(c, st, k) {
  const s = st.stats, own = f => c.roster.filter(g => st.owned[g.id] && f(g)).length;
  switch (k) {
    case 'warmup': return Math.min(WARMUP, s.spins || 0) + Math.min(WARMUP, s.balls || 0);
    case 'guests': return own(() => true);
    case 'fiveMet': return own(g => g.stars === 5);
    case 'suitH': case 'suitS': case 'suitD': case 'suitC': return own(g => g.suit === k[4]);
    case 'copiesMax': return Math.max(0, ...Object.values(st.owned));
    case 'dates': return Object.keys(st.dates).filter(i => !i.startsWith('duo-')).length;
    case 'duos': return Object.keys(st.dates).filter(i => i.startsWith('duo-')).length;
    case 'jobs': return st.mis.done; case 'jobsWon': return st.mis.won;
    case 'favorites': return size(st.mis.favoriteGiven);
    case 'lovedFound': return Object.values(st.mis.seen).filter(o => Object.values(o).includes('loved')).length;
    case 'missionKinds': return size(s.kinds); case 'starsWon': return size(s.starsWon);
    case 'foils': return size(st.ach.foil);
    case 'achieved': return Object.keys(st.ach.got).filter(i => !i.startsWith('meta')).length;
    default: return s[k] || 0;
  }
}
// a secret that belongs to a guest does not exist, not even as a question mark, until they have been met
export const exists = (st, a) => !a.hide || a.hide === 'secret' || !!st.owned[a.hide];
export const all = (c, st) => c.A.list.filter(a => exists(st, a));
// Marks everything that is now done, and returns what is new.
export function check(c, st) {
  const news = [], seen = {}; let again = true;
  while (again) { again = false; delete seen.achieved; for (const a of c.A.list) if (!st.ach.got[a.id] && exists(st, a) && (seen[a.counter] ??= value(c, st, a.counter)) >= a.target) { st.ach.got[a.id] = c.now || 1; news.push(a); again = true; } }
  return news;
}
export const waiting = (c, st) => c.A.list.filter(a => st.ach.got[a.id] && !st.ach.claimed[a.id] && exists(st, a));
// Hands over one reward. Gifts, items and looks go straight into the save; money is returned for the caller to pay out.
export function claim(c, st, id) {
  const a = c.A.byId[id]; if (!a || !st.ach.got[id] || st.ach.claimed[id] || !exists(st, a)) return null; st.ach.claimed[id] = 1; const out = [];
  for (const r of a.reward) {
    if (ITEMS.includes(r.kind)) { st.items[r.kind] += r.n; out.push(r); }
    else if (r.kind === 'gift') { const L = Object.keys(c.M.gifts); for (let i = 0; i < r.n; i++) { const g = L[Math.floor(c.rnd() * L.length)]; st.mis.gifts[g] = (st.mis.gifts[g] || 0) + 1; out.push({ kind: 'gift', id: g, n: 1 }); } }
    else if (r.kind === 'neon' || r.kind === 'click') { if (!st.looks[r.kind].includes(r.id)) st.looks[r.kind].push(r.id); out.push(r); }
    else if (['coins', 'pearls', 'fizz', 'gold'].includes(r.kind)) out.push(r);
  }
  if (a.title) { if (!st.looks.title.includes(a.title)) st.looks.title.push(a.title); out.push({ kind: 'title', id: a.title }); }
  return out;
}

// --- the stamp card: one stamp for each day played, ten make a full card
export const stamps = st => { const d = st.stats.days || 0, full = Math.max(0, Math.floor(d / CARD) - st.stamps.taken); return { n: d % CARD, full }; };
export function pickStamp(st, item) { if (!stamps(st).full || !STAMP_PICKS[item]) return false; st.stamps.taken++; st.items[item] += STAMP_PICKS[item]; return true; }

// --- gold-foil cards: their date watched, and five missions won together
export const foilWins = (st, id) => Math.min(FOIL_WINS, st.stats.wins?.[id] || 0);
export function checkFoil(c, st) { const L = c.roster.filter(g => st.owned[g.id] && !st.ach.foil[g.id] && st.dates[g.id] && foilWins(st, g.id) >= FOIL_WINS).map(g => g.id); for (const id of L) { st.ach.foil[id] = c.now || 1; st.items.espresso++; } return L; }

// --- items. Says why one can't be used right now, or null when it can.
export function cantUse(st, item, who, now = Date.now()) {
  if (!st.items[item]) return 'None left';
  if (item === 'comp') return st.coins >= FULL_PURSE ? 'Your purse is full' : null;
  if (item === 'espresso') return who ? (R.resting(st, who, now) && !R.isAway(st, who, now) ? null : 'Not resting') : Object.keys(st.mis.rest).some(id => !cantUse(st, 'espresso', id, now)) ? null : 'Nobody is resting';
  if (item === 'car') return !st.mis.out ? 'No crew is out' : R.back(st, now) ? 'They are already back' : null;
  if (item === 'shot') return !st.unlocked.pearls ? 'Pachinko isn’t open yet' : st.fever || st.heat >= HEAT_FULL ? 'A fever is already on' : null;
  if (item === 'pass') return st.passOn ? 'One is already waiting' : null;
  return 'Not usable';
}
// The change to the save. Filling the tube and the velvet doors themselves happen in the machines.
export function use(st, item, who, now = Date.now()) {
  if (cantUse(st, item, who, now) || (item === 'espresso' && !who)) return false; st.items[item]--; st.stats.itemsUsed = (st.stats.itemsUsed || 0) + 1;
  if (item === 'comp') st.coins = FULL_PURSE; if (item === 'espresso') delete st.mis.rest[who]; if (item === 'car') st.mis.out.end = now; if (item === 'pass') st.passOn = true; if (item === 'shot') st.heat = HEAT_FULL;
  return true;
}
