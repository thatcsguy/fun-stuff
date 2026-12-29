// How long do people of different skill last? A player who sees late, sometimes wrongly, and moves late.   node tools/people.mjs [runs]
import { Sim } from '../js/sim.js'; import { jumpOf } from '../js/course.js'; import { random } from '../js/course.js';
const N = +(process.argv[2] ?? 300);
function human(sim, rnd, { slip, late, blind }) { // slip: chance of getting a row wrong; late: spread of timing (s); blind: chance of doing nothing at all
  let row = null, plan = null, ready = 0; return () => { const c = sim.course, v = sim.v, next = c.route.find((r) => r.s > sim.s + 0.7), last = c.route.filter((r) => r.s <= sim.s + 0.7).pop(); if (!next) return;
    if (row !== next.s) { row = next.s; const e = rnd(), hard = 1 + Math.max(0, (v - 14) / 9); plan = { lane: e < slip * hard * 0.5 ? next.lane + (rnd() < 0.5 ? -1 : 1) : next.lane, act: e > 1 - slip * hard * 0.4 ? '' : next.act, off: (rnd() + rnd() - 1) * late * hard, did: false, none: rnd() < blind * hard }; ready = sim.t + 0.1 + rnd() * 0.12; }
    if (plan.none || sim.t < ready) return; const clear = !last || sim.s - last.s > (c.items.some((q) => q.kind === 'mover' && Math.abs(q.s - last.s) < 1) ? 5.4 : 1.7) || (last.up && next.up);
    if (sim.move >= 1 && clear && plan.lane >= 0 && plan.lane < 3 && sim.lane !== plan.lane) sim.side(Math.sign(plan.lane - sim.lane));
    const d = next.s - sim.s + plan.off * v; if (!plan.did && sim.lane === plan.lane) { if (plan.act === 'jump' && d < jumpOf(v).time * v * 0.5) { sim.jump(); plan.did = true; } else if (plan.act === 'roll' && d < v * 0.22) { sim.duck(); plan.did = true; } } }; }
for (const [who, o] of Object.entries({ first: { slip: 0.10, late: 0.17, blind: 0.02 }, fair: { slip: 0.05, late: 0.12, blind: 0.01 }, good: { slip: 0.02, late: 0.08, blind: 0.003 }, great: { slip: 0.007, late: 0.05, blind: 0.001 } })) {
  const t = [], m = []; for (let k = 0; k < N; k++) { const sim = new Sim(k * 31 + 7), rnd = random(k + 99), f = human(sim, rnd, o); while (!sim.over && sim.t < 1200) { f(); if (sim.near > 0 && !sim.safe && sim.cars) sim.bumper(); sim.step(1 / 60); sim.take(); } t.push(sim.t); m.push(sim.stolen / 60); }
  t.sort((a, b) => a - b); m.sort((a, b) => a - b); const q = (a, p) => a[Math.floor(N * p)].toFixed(0); console.log(who.padEnd(6), `seconds: 25% ${q(t, .25)}  half ${q(t, .5)}  75% ${q(t, .75)}  best ${q(t, .995)}   stolen minutes: half ${q(m, .5)}  best ${q(m, .995)}`);
}
