import * as SL from '../src/rules/slot.js';
import * as GA from '../src/rules/gacha.js';
import * as PA from '../src/rules/pachinko.js';
import * as MI from '../src/rules/missions.js';
import * as AC from '../src/rules/achievements.js';
import fs from 'node:fs';
import { roster } from './jobs.mjs';
let seed = 12345; const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// --- slot
const HAND = !process.env.AUTO;               // AUTO=1 plays the way the Auto button does: no holds, no nudges
function holds(stops) {                         // what a sensible person would hold
  const g = SL.windowAt(stops), has = k => g.map(c => c.includes(k)), n = a => a.filter(Boolean).length;
  for (const k of [10, 9, 8]) if (n(has(k)) >= 2) return has(k);
  let best = [0, 0, 0, 0, 0], v = 0;
  for (const line of SL.LINES) { const y = g[0][line[0]]; if (y >= 8) continue; let k = 1; while (k < 5 && (g[k][line[k]] === y || g[k][line[k]] === 0)) k++; const w = k >= 2 ? SL.PAY[y][0] * k : 0; if (w > v) { v = w; best = [0, 1, 2, 3, 4].map(i => i < k); } }
  return v ? best : has(8);
}
function play(bet, st) {   // one paid spin including any free spins
  st.pot += bet * SL.JACKPOT_CUT;
  const first = SL.spin(rnd); let r = SL.score(first, bet, 1, st.pot), off = 0;
  if (HAND && !first.wilds && !r.coins && !r.pearls && !r.free && !r.doors) { const o = SL.offer(rnd, first.stops, bet); if (o) { off = 1; if (o.kind === 'nudge') { let s = first.stops; for (const [a, d] of SL.bestNudge(s, o.n, bet).moves) s = SL.bump(s, a, d); r = SL.score({ grid: SL.windowAt(s) }, bet, 1, st.pot); } else r = SL.score(SL.respin(rnd, first.stops, holds(first.stops)), bet, 1, st.pot); } }
  let dr = r.doors ? 1 : 0, coins = r.coins, pearls = r.pearls, spins = 1, any = coins || pearls || r.free, fs = 0;
  if (r.jackpot) st.pot = SL.JACKPOT_SEED;
  let left = r.free, mult = 1;
  while (left-- > 0) { fs = 1; spins++; const q = SL.score(SL.spin(rnd, { free: true }), bet, mult, st.pot); if (q.jackpot) st.pot = SL.JACKPOT_SEED; coins += q.coins; pearls += q.pearls; if (q.doors) dr++; if (q.coins || q.pearls) mult = Math.min(8, mult + 1); if (spins < 30) left += q.free ? 4 : 0; }
  for (let i = 0; i < dr; i++) { const d = SL.doors(rnd, bet); coins += d.coins; pearls += d.pearls; }
  return { offKind: off ? (r.coins || r.pearls || r.free || r.doors ? 1 : 0) : 0, off, dr, coins, pearls, spins, any, fs, jp: r.jackpot ? 1 : 0 };
}
{
  const N = 4e5, st = { pot: 2500 }; let c = 0, p = 0, h = 0, fs = 0, jp = 0, off = 0, dr = 0, ch = 0, big = 0;
  for (let i = 0; i < N; i++) { const r = play(50, st); c += r.coins; p += r.pearls; h += r.any ? 1 : 0; ch += r.coins >= 50; fs += r.fs; jp += r.jp; off += r.off; dr += r.dr; big += r.coins >= 500; }
  console.log(`SLOT ${HAND ? 'by hand' : 'auto   '} coin return ${(c / N / 50).toFixed(3)}  pearls/spin ${(p / N).toFixed(3)}  hit ${(h / N).toFixed(3)}  win>=bet ${(ch / N).toFixed(3)}  offers 1/${(N / (off || 1)).toFixed(1)}  doors 1/${(N / dr).toFixed(0)}  free 1/${(N / fs).toFixed(0)}  10x 1/${(N / big).toFixed(0)}  jackpot 1/${(N / (jp || 1)).toFixed(0)}`);
}
if (process.env.SLOT) process.exit();
// --- pachinko: real balls on the real board. Which power reaches what, then whole strategies.
const HB = 1 / 300, GAP = 165;
function strategy(aim, n) {
  const c = { plain: 0, gold: 0, pearls: 0, coins: 0, heat: 0 };
  const B = new PA.Board(rnd, (e, b, x, how) => { if (e === 'wheel') c[x ? 'gold' : 'plain']++; if (e === 'pocket') for (const k in x.pay) c[k] += x.pay[k]; if (e === 'lantern') { if (how === 'pay') c.pearls++; if (how === 'lit') { c.heat += PA.LANTERN_HEAT; c.pearls += PA.LANTERN_PEARLS; } } if (e === 'return') c.pearls++; });
  for (let i = 0; i < n; i++) { B.launch(aim(B)); for (let k = 0; k < GAP; k++) B.tick(HB); }
  for (const k in c) c[k] /= n; return c;
}
const hits = {};
for (let p = .25; p < .96; p += .05) {
  const c = { ll: 0, lc: 0, lr: 0, wheel: 0 }, n = 700, B = new PA.Board(rnd, (e, b, x) => { if (b?.kid) return; if (e === 'lantern') c[x.id]++; if (e === 'wheel') c.wheel++; });
  for (let i = 0; i < n; i++) { B.lit = {}; B.launch(p); for (let k = 0; k < GAP; k++) B.tick(HB); } for (const k in c) c[k] /= n; hits[p.toFixed(2)] = c;
}
const top = k => +Object.keys(hits).sort((a, b) => hits[b][k] - hits[a][k])[0], AIM = { ll: top('ll'), lc: top('lc'), lr: top('lr'), wheel: top('wheel') };
const chase = B => { const left = ['lr', 'll', 'lc'].filter(k => !B.lit[k]); if (!left.length) return AIM.wheel; return +Object.keys(hits).sort((a, b) => left.reduce((x, k) => x + hits[b][k] - hits[a][k], 0))[0]; };   // whichever power reaches the most unlit lanterns
const fevers = Array.from({ length: 80 }, () => { let got = 0; const B = new PA.Board(rnd, e => { if (e === 'gate') got++; }); B.openGate(); for (let t = 0, next = 0; B.gate || t < 1; t += HB) { if (t >= next && t < PA.GATE_TIME) { B.launch(PA.GATE_POWER); next += PA.FEVER_RATE; } B.tick(HB); } return got; });
const feverAvg = fevers.reduce((a, b) => a + b) / fevers.length;
const EV = g => PA.WHEELS[g].reduce((a, d) => { const k = d.kind === 'fever' ? 'heat' : d.kind; a[k] = (a[k] || 0) + d.w / 100 * (d.kind === 'fever' ? PA.HEAT_FULL : d.n); return a; }, { keys: 0, heat: 0, pearls: 0, coins: 0 });
const E0 = EV('plain'), E1 = EV('gold');
function report(name, c) {
  const g = k => (c[k] || 0) + c.plain * E0[k] + c.gold * E1[k], wheelKeys = g('keys'), fk = g('heat') / PA.HEAT_FULL * feverAvg, spent = 1 - g('pearls');
  console.log(name.padEnd(12), `gold 1/${(1 / c.gold).toFixed(0)} plain 1/${(1 / c.plain).toFixed(0)} fever 1/${(PA.HEAT_FULL / g('heat')).toFixed(0)} balls  pearls back ${g('pearls').toFixed(2)}  keys per 100 pearls: wheel ${(100 * wheelKeys / spent).toFixed(1)} + fever ${(100 * fk / spent).toFixed(1)} = ${(100 * (wheelKeys + fk) / spent).toFixed(1)}`);
}
const L = strategy(chase, +process.env.BALLS || 12000);
if (!process.env.Q) {
  for (const p in hits) console.log('power', p, Object.entries(hits[p]).map(([k, v]) => `${k} ${(v * 100).toFixed(0)}%`).join('  '));
  console.log('aim', AIM, 'fever keys', feverAvg.toFixed(1), Math.min(...fevers), Math.max(...fevers));
  for (let p = .35; p < .91; p += .05) report('always ' + p.toFixed(2), strategy(() => p, 6000));
}
report('chase', L);
// --- whole economy, one full bank a day
const CAP = 10000, BET = +process.env.BET || 50;
// missions: how many a day, sent out the way a sensible person would (MISSIONS=0 leaves them out)
const JOBS = +(process.env.MISSIONS ?? 4), txt = f => fs.readFileSync(new URL(`../missions/${f}.txt`, import.meta.url), 'utf8');
const M = MI.parse({ missions: txt('missions'), traits: txt('traits'), guests: txt('guests'), gifts: txt('gifts') }), byId = Object.fromEntries(roster.map(c => [c.id, c]));
const WORTH = { keys: 1, pearls: .09, coins: .0015, fizz: .1, gift: .1, favorite: .3, crewlove: .02, guest: 20 }, WILD = { seraphine: .1, nyx: .5, silas: .2, azrael: .5, ophelia: .5, valkyra: .3, corvin: .15, solenne: .5, marisol: .2, minase: .3, leontine: .5, kirill: .1, yuelan: .3, aurelian: .3, haru: .2, isolde: .1, zephyr: .1, thaddeus: .05, idris: .05, dante: .05 };
// achievements, items and the stamp card (ACH=0 leaves them out). The player here claims at once, spends items well, goes on two dates a day once people know them, and gives every gift.
const ACH = process.env.ACH !== '0', atxt = f => fs.readFileSync(new URL(`../achievements/${f}.txt`, import.meta.url), 'utf8'), A = AC.parse({ achievements: atxt('achievements'), items: atxt('items'), looks: atxt('looks') }), paidOut = {};
const tally = { sent: 0, won: 0, keys: 0, invites: 0 };
function job(c, st, give) {
  MI.refresh(c, st); const m = st.mis; if (!MI.isOpen(st)) return;
  if (m.tab && c.now - m.tab.from > 4.9 * 864e5) give(MI.takeTab(c, st));
  const free = Object.keys(st.owned).filter(i => MI.canGo(st, i, c.now)), four = free.filter(i => byId[i].stars === 4); let best = null;
  for (const p of MI.posters(st)) for (const f of [null, ...free.filter(i => byId[i].stars === 5)]) {
    const crew = f ? [f] : [], want = p.suits.slice(); if (f && f !== 'yuelan') { const k = want.indexOf(byId[f].suit); if (k >= 0) want.splice(k, 1); }
    for (const s of want) { const g = four.find(i => byId[i].suit === s && !crew.includes(i)); if (g && crew.length < MI.slots(c, crew)) crew.push(g); } for (const g of four) if (crew.length < MI.slots(c, crew) && !crew.includes(g)) crew.push(g);
    if (!MI.crewOk(c, crew)) continue; const v = MI.odds(c, st, p, crew).chance / 100 * M.missions[p.id].pay.reduce((a, x) => a + x.n * WORTH[x.kind], 0) * (1 + (f && !MI.satOut(f, p.id) ? WILD[f] || 0 : 0)); if (!best || v > best.v) best = { v, p, crew };
  }
  if (!best || !MI.send(c, st, best.p, best.crew)) return;
  for (let legs = 0; m.out && legs < 3; legs++) {
    c.now = m.out.end; MI.open(c, st); tally.sent++;
    for (let d; !d?.done;) { const v = MI.view(c, st).map(a => a.id), o = m.out; d = MI.act(c, st, v.includes('fold') ? (o.chance < 50 ? 'fold' : 'see') : v.find(a => /^(double|sign|card0|encore|claim|again)$/.test(a)) || v.find(a => /^(blame|crown)/.test(a)) || (v.includes('tab') ? 'tab' : v.includes('song') && o.songs < 2 ? 'song' : v.at(-1))); if (d?.done) { if (d.done.win) tally.won++; give(d.done.paid); } }
  }
}
const kindOf = { shot: true };
function run(days, log) {
  let spun = false, fv = 0; const st = { pot: 2500, coins: CAP, pearls: 0, heat: 0, keys: 0, fizz: 0, pity5: 0, pity4: 0, owned: {}, dates: {}, love: {}, stats: {}, unlocked: { pearls: true }, mis: MI.fresh(), ...AC.fresh() };
  const S = st.stats, up = (k, n = 1) => { S[k] = (S[k] || 0) + n; }, max = (k, v) => { S[k] = Math.max(S[k] || 0, v); }; let dry = 0;
  const c = { M, byId, roster, rnd, now: 0 }, give = list => { for (const h of list) { if (h.kind === 'guest') { const id = st.mis.invite; st.owned[id] = 1; st.mis.invite = null; tally.invites++; } else if (h.kind in st && h.kind !== 'mis') { st[h.kind] += h.n; if (h.kind === 'keys') tally.keys += h.n; } } };
  let t = 0, pulls = 0, day = 0, first = null, half = 0;
  for (day = 1; day <= days; day++) {
    if (day > 1) st.coins = Math.max(st.coins, CAP);
    t = 0; const p0 = pulls; if (ACH) { up('days'); if (AC.stamps(st).full) AC.pickStamp(st, 'shot'); for (const id of Object.keys(st.owned).filter(i => !st.dates[i]).slice(0, day > 1 ? 2 : 0)) st.dates[id] = 1; }
    for (let guard = 0; guard < 40 && pulls - p0 < 2000; guard++) {
      while (st.coins >= BET || (ACH && AC.use(st, 'comp', null, c.now))) { st.coins -= BET; const r = play(BET, st); st.coins += r.coins; st.pearls += r.pearls; up('spins', r.spins); up('doors', r.dr); up('after', r.fs); up('jackpots', r.jp); if (r.coins >= BET * 25) up('megaWins'); if (r.offKind) up(rnd() < .5 ? 'holdWins' : 'nudgeWins'); dry = r.any || r.coins ? 0 : dry + 1; max('dryBest', dry); if (AC.use(st, 'pass', null, c.now)) { st.passOn = false; const d = SL.doors(rnd, AC.PASS_BET); st.coins += d.coins; st.pearls += d.pearls; up('doors'); } t += r.spins * 4.2 + (r.fs ? 8 : 0) + r.off * 6 + r.dr * 20; }
      let n = 0;
      for (let g2 = 0; st.pearls >= 1 && g2 < 20000; g2++) {
        st.pearls--; n++; t += .6; up('balls'); if (kindOf.shot && AC.use(st, 'shot', null, c.now)) st.heat = PA.HEAT_FULL;
        const w = rnd(), kind = w < L.gold ? 'gold' : w < L.gold + L.plain ? 'plain' : null;
        if (kind) { const d = PA.WHEELS[kind][PA.spinWheel(rnd, kind === 'gold', !spun)]; spun = true; if (kind === 'gold') up('goldWheels'); if (d.kind === 'keys' && d.n === 10) up('tenWedge'); t += kind === 'gold' ? 7 : 0; if (d.kind === 'fever') st.heat = PA.HEAT_FULL; else st[d.kind] += d.n; }
        st.heat += L.heat; if (st.heat >= PA.HEAT_FULL) { st.heat = 0; fv++; up('fevers'); const k = fevers[Math.floor(rnd() * fevers.length)]; max('feverBest', k); st.keys += k; t += PA.GATE_TIME + 7; }
        st.pearls += L.pearls; st.coins += L.coins;
      }
      const take = g => { const r = GA.pull(rnd, st, roster, g); pulls++; up('pulls'); if (g) up('diamonds'); if (r.stars === 5) up('five'); max('pityBest', st.pity5); if (r.item) { r.item.kind === 'fizz' ? st.fizz += r.item.n : st[r.item.kind] += r.item.n; t += .8; } else { st.fizz += r.fizz; t += r.stars === 5 ? 15 : 6; } };
      while (st.keys >= 1) { st.keys--; take(false); while (st.fizz >= GA.FIZZ_FULL) { st.fizz -= GA.FIZZ_FULL; take(true); } }
      if (ACH) { const q = { A, M, byId, roster, rnd, now: c.now }; AC.check(q, st); for (const a of AC.waiting(q, st)) for (const h of AC.claim(q, st, a.id)) { if (['coins', 'pearls', 'fizz'].includes(h.kind)) st[h.kind] += h.n; if (h.n) paidOut[h.kind] = (paidOut[h.kind] || 0) + h.n; } }
      if (st.coins < BET && st.pearls < 1 && !(ACH && st.items.comp)) break;
    }
    const cars = ACH ? st.items.car : 0; st.items.car = 0; for (let j = 0; j < JOBS + cars; j++) { c.now = Math.max(c.now, day * 864e5 + j * 36e5); const w = st.mis.won; job(c, st, give); if (st.mis.won > w && rnd() < .1) up('invites'); }
    up('giftsGiven', Object.values(st.mis.gifts).reduce((a, n) => a + n, 0)); st.mis.gifts = {};
    const got = Object.keys(st.owned).length;
    if (day === 1) first = { min: t / 60, fv, pulls, got, five: roster.filter(c => c.stars === 5 && st.owned[c.id]).length };
    if (!half && got >= 50) half = day;
    if (got === 100) break;
  }
  return { first, day, half, pulls };
}
const runs = Array.from({ length: +process.env.N || 60 }, () => run(250));
const q = (f, p) => runs.map(f).sort((a, b) => a - b)[Math.floor(runs.length * p)];
for (const [n, f] of [['first minutes', r => r.first.min], ['first pulls', r => r.first.pulls], ['first fevers', r => r.first.fv], ['first guests', r => r.first.got], ['first fives', r => r.first.five], ['days to 50', r => r.half], ['days to 100', r => r.day], ['pulls to 100', r => r.pulls]])
  console.log(n.padEnd(16), [.1, .5, .9].map(p => q(f, p).toFixed(1)).join('  '));
if (JOBS) console.log(`missions: ${(100 * tally.won / tally.sent).toFixed(0)}% won, ${(tally.keys / tally.sent).toFixed(2)} keys and ${(tally.invites / tally.sent * 100).toFixed(1)} invitations per 100 sent, ${(tally.sent / runs.reduce((a, r) => a + r.day, 0)).toFixed(1)} a day`);

console.log('mean days', (runs.reduce((a, r) => a + r.day, 0) / runs.length).toFixed(1));
if (ACH) console.log('achievements pay, per full set:', Object.entries(paidOut).map(([k, n]) => `${k} ${(n / runs.length).toFixed(1)}`).join('  '));
