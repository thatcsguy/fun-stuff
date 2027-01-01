import * as SL from '../src/rules/slot.js';
import * as GA from '../src/rules/gacha.js';
import * as PA from '../src/rules/pachinko.js';
import * as MI from '../src/rules/missions.js';
import * as AC from '../src/rules/achievements.js';
import fs from 'node:fs';
import { roster } from './jobs.mjs';
let seed = 12345; const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// --- slot
const DUST = 100;                             // gold in a key, as DUST in src/state.js
const HAND = !(process.env.AUTO || /^auto/.test(process.env.PACE || ''));               // AUTO=1 plays the way the Auto button does: no holds, no nudges
function holds(stops) {                         // what a sensible person would hold
  const g = SL.windowAt(stops), has = k => g.map(c => c.includes(k)), n = a => a.filter(Boolean).length;
  for (const k of [10, 9, 8]) if (n(has(k)) >= 2) return has(k);
  let best = [0, 0, 0, 0, 0], v = 0;
  for (const line of SL.LINES) { const y = g[0][line[0]]; if (y >= 8) continue; let k = 1; while (k < 5 && (g[k][line[k]] === y || g[k][line[k]] === 0)) k++; const w = k >= 2 ? SL.PAY[y][0] * k : 0; if (w > v) { v = w; best = [0, 1, 2, 3, 4].map(i => i < k); } }
  return v ? best : has(8);
}
function play(st) {   // one spin including any free spins
  st.pot += SL.JACKPOT_GROW;
  const first = SL.spin(rnd); let r = SL.score(first, 1, st.pot), off = 0; const won = q => q.dust || q.jackpot || q.free || q.doors;
  if (HAND && !first.wilds && !won(r)) { const o = SL.offer(rnd, first.stops); if (o) { off = 1; if (o.kind === 'nudge') { let s = first.stops; for (const [a, d] of SL.bestNudge(s, o.n).moves) s = SL.bump(s, a, d); r = SL.score({ grid: SL.windowAt(s) }, SL.OFFER_MULT, st.pot); } else r = SL.score(SL.respin(rnd, first.stops, holds(first.stops)), SL.OFFER_MULT, st.pot); } }
  const from = { lines: 0, shells: 0, heat: 0, doors: 0, offers: 0, jackpot: 0 }; let keys = 0; if (off && won(r) && rnd() < SL.OFFER_KEY) from.offers++;
  const take = q => { from.lines += (q.dust - q.shells) / DUST; from.shells += q.shells / DUST; if (q.jackpot) { from.jackpot += q.jackpot; st.pot = SL.JACKPOT_SEED; jp++; } };
  let dr = r.doors ? 1 : 0, spins = 1, any = won(r), fs = 0, jp = 0, best = r.dust; take(r);
  let left = r.free, mult = 1;
  while (left-- > 0) { fs = 1; spins++; const q = SL.score(SL.spin(rnd, { free: true }), mult, st.pot); take(q); best = Math.max(best, q.dust); if (q.doors) dr++; if (q.dust && mult < 8 && SL.HEAT_KEYS.includes(++mult)) from.heat++; if (spins < 30) left += q.free ? 4 : 0; }
  for (let i = 0; i < dr; i++) { const d = SL.doors(rnd); from.doors += d.dust / DUST + d.keys; }
  for (const k in from) keys += from[k];
  return { keys, from, offKind: off && won(r) ? 1 : 0, off, dr, spins, any, fs, jp, best };
}
// Seconds for one spin, one offer, one ball shot by hand, and how much people dawdle. A spin takes 1.8 s by itself (0.9 s on Fast), a shot 0.9 s of holding the button.
const PACE = { calm: { spin: 4.4, offer: 6, ball: 1.3, look: 1.15 }, brisk: { spin: 3.1, offer: 3.5, ball: 1.15, look: 1 }, fast: { spin: 1.7, offer: 3, ball: 1.15, look: 1 }, auto: { spin: 2.7, offer: 0, ball: PA.AUTO_RATE, look: 1 }, autofast: { spin: 1.7, offer: 0, ball: PA.AUTO_RATE, look: 1 } }, T = PACE[process.env.PACE || (HAND ? 'calm' : 'auto')];
const spinTime = r => (r.spins * T.spin + (r.fs ? 8 : 0) + r.off * T.offer + r.dr * 20) * T.look;
{
  const N = HAND ? 2e5 : 4e5, st = { pot: SL.JACKPOT_SEED }, sum = {}; let h = 0, fs = 0, jp = 0, off = 0, dr = 0, big = 0, mega = 0, ks = 0, t = 0;
  for (let i = 0; i < N; i++) { const r = play(st); ks += r.keys; t += spinTime(r); for (const k in r.from) sum[k] = (sum[k] || 0) + r.from[k]; h += r.any ? 1 : 0; fs += r.fs; jp += r.jp; off += r.off; dr += r.dr; big += r.best >= SL.BIG; mega += r.best >= SL.MEGA; }
  console.log(`SLOT ${HAND ? 'by hand' : 'auto   '} keys per 100 spins ${(100 * ks / N).toFixed(1)} (${Object.keys(sum).map(k => `${k} ${(100 * sum[k] / N).toFixed(1)}`).join(', ')})  hit ${(h / N).toFixed(3)}  offers 1/${(N / (off || 1)).toFixed(1)}  doors 1/${(N / dr).toFixed(0)}  free 1/${(N / fs).toFixed(0)}  big 1/${(N / big).toFixed(0)}  mega 1/${(N / mega).toFixed(0)}  jackpot 1/${(N / (jp || 1)).toFixed(0)}`);
  console.log(`slots alone: ${(ks / t * 3600).toFixed(0)} keys an hour`);
}
if (process.env.SLOT) process.exit();
// --- pachinko: real balls on the real board. Which power reaches what, then whole strategies.
const AUTO_AIM = .83;                         // the best single strength to leave Auto at
const GOLD_TIME = 14;                         // how long the gold wheel takes, all five spins
const HB = 1 / 300, GAP = Math.round(T.ball * 300);
function strategy(aim, n) {
  const c = { plain: 0, gold: 0, dust: 0, heat: 0 };
  const B = new PA.Board(rnd, (e, b, x, how) => { if (e === 'wheel') c[x ? 'gold' : 'plain']++; if (e === 'pocket') for (const k in x.pay) c[k] += x.pay[k]; if (e === 'lantern') { if (how === 'lit') c.heat += PA.LANTERN_HEAT; } });
  for (let i = 0; i < n; i++) { B.launch(aim(B)); for (let k = 0; k < GAP; k++) B.tick(HB); }
  for (const k in c) c[k] /= n; return c;
}
const hits = {};
for (let p = .3; p < .99; p += .04) {
  const c = { ll: 0, lc: 0, lr: 0, wheel: 0 }, n = 700, B = new PA.Board(rnd, (e, b, x) => { if (b?.kid) return; if (e === 'lantern') c[x.id]++; if (e === 'wheel') c.wheel++; });
  for (let i = 0; i < n; i++) { B.lit = {}; B.launch(p); for (let k = 0; k < GAP; k++) B.tick(HB); } for (const k in c) c[k] /= n; hits[p.toFixed(2)] = c;
}
const top = k => +Object.keys(hits).sort((a, b) => hits[b][k] - hits[a][k])[0], AIM = { ll: top('ll'), lc: top('lc'), lr: top('lr'), wheel: top('wheel') };
const chase = B => { const left = ['lr', 'll', 'lc'].filter(k => !B.lit[k]); if (!left.length) return AIM.wheel; return +Object.keys(hits).sort((a, b) => left.reduce((x, k) => x + hits[b][k] - hits[a][k], 0))[0]; };   // whichever power reaches the most unlit lanterns
const fevers = Array.from({ length: 80 }, () => { let got = 0; const B = new PA.Board(rnd, e => { if (e === 'gate') got++; }); B.openGate(); for (let t = 0, next = 0; B.gate || t < 1; t += HB) { if (t >= next && t < PA.GATE_TIME) { B.launch(PA.GATE_POWER); next += PA.FEVER_RATE; } B.tick(HB); } return got; });
const feverAvg = fevers.reduce((a, b) => a + b) / fevers.length;
const EV = g => PA.WHEELS[g].reduce((a, d) => { const k = d.kind === 'fever' ? 'heat' : d.kind; a[k] = (a[k] || 0) + d.w / 100 * (d.kind === 'fever' ? PA.HEAT_FULL : d.n); return a; }, { keys: 0, heat: 0, dust: 0 });
const E0 = EV('plain'), E1 = EV('gold');
function report(name, c) {
  const g = k => (c[k] || 0) + c.plain * E0[k] + c.gold * PA.GOLD_SPINS * E1[k], keys = g('keys'), fk = g('heat') / PA.HEAT_FULL * feverAvg, dust = g('dust') / DUST, all = keys + fk + dust, sec = T.ball * T.look + c.gold * GOLD_TIME + g('heat') / PA.HEAT_FULL * (PA.GATE_TIME + 7);
  console.log(name.padEnd(12), `gold 1/${(1 / c.gold).toFixed(0)} plain 1/${(1 / c.plain).toFixed(0)} fever 1/${(PA.HEAT_FULL / g('heat')).toFixed(0)} balls  keys per 100 balls: wheel ${(100 * keys).toFixed(1)} + fever ${(100 * fk).toFixed(1)} + gold ${(100 * dust).toFixed(1)} = ${(100 * all).toFixed(1)}  alone: ${(all / sec * 3600).toFixed(0)} keys an hour, ${((all - fk) / sec * 3600).toFixed(0)} without fevers`);
}
const SLIP = +(process.env.SLIP ?? .03), L = strategy(!HAND ? () => AUTO_AIM : B => Math.max(.2, Math.min(1, chase(B) + (rnd() + rnd() + rnd() - 1.5) * 2 * SLIP)), +process.env.BALLS || 12000);
if (!process.env.Q) {
  for (const p in hits) console.log('power', p, Object.entries(hits[p]).map(([k, v]) => `${k} ${(v * 100).toFixed(0)}%`).join('  '));
  console.log('aim', AIM, 'fever keys', feverAvg.toFixed(1), Math.min(...fevers), Math.max(...fevers));
  for (let p = .35; p < .91; p += .05) report('always ' + p.toFixed(2), strategy(() => p, 5000));
}
report(HAND ? 'chase' : 'auto ' + AUTO_AIM, L);
// --- whole economy, by hours of play
// HOURS is how long a sitting lasts, DATES=0 skips the dates, MIX is the share of time at the slots (1 = only slots, 0 = only pachinko).
const SIT = +process.env.HOURS || 4, MIX = +(process.env.MIX ?? .5), DATE = process.env.DATES === '0' ? 0 : 170;
const txt = f => fs.readFileSync(new URL(`../missions/${f}.txt`, import.meta.url), 'utf8'), atxt = f => fs.readFileSync(new URL(`../achievements/${f}.txt`, import.meta.url), 'utf8');
const A = AC.parse({ achievements: atxt('achievements'), items: atxt('items'), looks: atxt('looks') }), M = MI.parse({ missions: txt('missions'), traits: txt('traits'), guests: txt('guests'), gifts: txt('gifts') }), byId = Object.fromEntries(roster.map(c => [c.id, c]));
const LOOK = T.look;
const MARKS = [1, 10, 25, 50, 75, 90, 100];
function run() {
  const st = { pot: SL.JACKPOT_SEED, dust: 0, heat: 0, keys: 0, gold: 0, fizz: 0, pity5: 0, pity4: 0, owned: {}, dates: {}, love: {}, stats: {}, mis: MI.fresh(), ...AC.fresh() }, S = st.stats;
  const up = (k, n = 1) => { S[k] = (S[k] || 0) + n; }, c = { A, M, byId, roster, rnd, now: 0 }, at = {}, src = { slots: 0, wheel: 0, fever: 0, cups: 0, jobs: 0, awards: 0, doors: 0 }, hour = [];
  let t = 0, sit = 0, pulls = 0, fv = 0, next = 0, spun = false, warm = 0, jobAt = 1800;
  const pass = (x, s = x * LOOK) => { t += s; sit += s; warm += s; };
  const key = (n, k) => { st.keys += n; src[k] += n; };
  const met = () => { const n = Object.keys(st.owned).length; while (MARKS[next] <= n) at[MARKS[next++]] = t / 3600; hour[Math.floor(t / 3600)] = n; };
  const door = g => { const r = GA.pull(rnd, st, roster, g); pulls++; up('pulls'); if (g) up('diamonds'); if (r.stars === 5) up('five'); if (r.item) { if (r.item.kind === 'fizz') st.fizz += r.item.n; else key(r.item.kind === 'keys' ? r.item.n : r.item.n / DUST, 'doors'); pass(.8); } else { st.fizz += r.fizz; pass(r.isNew ? r.stars === 5 ? 15 : 8 : 3); } while (st.fizz >= GA.FIZZ_FULL) { st.fizz -= GA.FIZZ_FULL; st.gold++; } met(); };
  const claim = () => { c.now = t * 1e3; AC.check(c, st); for (const a of AC.waiting(c, st)) { for (const h of AC.claim(c, st, a.id)) if (h.kind === 'keys') key(h.n, 'awards'); else if (['fizz', 'gold'].includes(h.kind)) st[h.kind] += h.n; pass(4); } };
  while (next < MARKS.length && t < 3600 * 200) {
    if (sit > SIT * 3600) { sit = 0; up('days'); }
    // a while at the slots, then a while at pachinko
    const turn = S.spins || S.balls ? 480 : 120;
    for (const end = t + turn * MIX; t < end;) { const r = play(st); key(r.keys, 'slots'); up('spins', r.spins); up('doors', r.dr); up('after', r.fs); if (r.best >= SL.MEGA) up('megaWins'); if (r.offKind) up(rnd() < .5 ? 'holdWins' : 'nudgeWins'); pass(spinTime(r), spinTime(r)); }
    for (const end = t + turn * (1 - MIX); t < end;) {
      up('balls'); pass(T.ball); const w = rnd(), kind = w < L.gold ? 'gold' : w < L.gold + L.plain ? 'plain' : null;
      if (kind) { if (kind === 'gold') { up('goldWheels'); pass(GOLD_TIME); } for (const i of PA.winSpins(rnd, kind === 'gold', !spun).list) { const d = PA.WHEELS[kind][i]; spun = true; if (d.kind === 'fever') st.heat += PA.HEAT_FULL; else if (d.kind === 'keys') key(d.n, 'wheel'); else if (d.kind === 'dust') key(d.n / DUST, 'wheel'); else st.heat += d.n; } }
      st.heat += L.heat; if (st.heat >= PA.HEAT_FULL) { st.heat -= PA.HEAT_FULL; fv++; up('fevers'); key(fevers[Math.floor(rnd() * fevers.length)], 'fever'); pass(PA.GATE_TIME + 7); }
      key(L.dust / DUST, 'cups');
    }
    claim(); pass(12);                                                              // walking between rooms and looking around
    while (st.gold || st.keys >= 1) { if (st.gold) { st.gold--; door(true); } else { st.keys--; door(false); } }
    if (t > jobAt && Object.keys(st.owned).length > 2) { jobAt = t + 2400; pass(45); key(rnd() < .62 ? 1 : 0, 'jobs'); }        // a mission now and then, at the average it pays
    if (DATE && warm > 1500 && Object.keys(st.dates).length < Object.keys(st.owned).length) { warm = 0; st.dates[Object.keys(st.owned).find(i => !st.dates[i])] = 1; pass(DATE); }
  }
  const h = t / 3600; return { at, h, pulls, fv, src, perHour: Object.values(src).reduce((a, b) => a + b) / h, hour, dates: Object.keys(st.dates).length, spins: S.spins, balls: S.balls };
}
const runs = Array.from({ length: +process.env.N || 60 }, run), q = (f, p) => runs.map(f).sort((a, b) => a - b)[Math.floor(runs.length * p)], mean = f => runs.reduce((a, r) => a + f(r), 0) / runs.length;
console.log('hours to N guests   lucky  usual  unlucky'); for (const m of MARKS) console.log(String(m).padStart(6), [.1, .5, .9].map(p => q(r => r.at[m], p).toFixed(m < 10 ? 2 : 1).padStart(18 - 11)).join(''));
console.log(`keys an hour ${mean(r => r.perHour).toFixed(0)} (${['slots', 'fever', 'wheel', 'cups', 'jobs', 'awards', 'doors'].map(k => `${k} ${mean(r => r.src[k] / r.h).toFixed(0)}`).join(', ')})  doors ${mean(r => r.pulls).toFixed(0)}  a fever every ${(60 * mean(r => r.h / r.fv)).toFixed(0)} min  spins ${mean(r => r.spins).toFixed(0)}  balls ${mean(r => r.balls).toFixed(0)}  dates ${mean(r => r.dates).toFixed(0)}`);
console.log('guests after hour 1..8:', [0, 1, 2, 3, 4, 5, 6, 7].map(i => q(r => r.hour[i] ?? 100, .5)).join(' '));
