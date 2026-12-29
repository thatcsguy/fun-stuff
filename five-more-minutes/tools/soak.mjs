// Runs the rules without pictures: is every pattern passable, and can a player who follows the known way through run for ever?
//   node tools/soak.mjs [runs] [minutes]
import { allPatterns, solve, RIDES, LANE } from '../js/course.js';
import { Sim } from '../js/sim.js';
import { pilot } from '../js/pilot.js';

const tell = (k, sim, it, what) => console.log(what, 'run', k, 't', sim.t.toFixed(1), it.kind, it.lane, '@', it.s?.toFixed(1), 'hero', sim.s.toFixed(1), 'lane', (sim.x / LANE + 1).toFixed(2), 'y', sim.y.toFixed(2), 'roll', sim.roll.toFixed(2), 'v', sim.v.toFixed(1), JSON.stringify(sim.course.route.filter((r) => Math.abs(r.s - sim.s) < 30).map((r) => `${r.s.toFixed(0)}:${r.lane}${r.up ? '^' : ''}${r.act}`)), sim.course.items.filter((r) => Math.abs(r.s - sim.s) < 30).map((r) => `${r.kind}${r.lane}@${r.s.toFixed(0)}`).join(' '));
let bad = 0;
for (const [who, p] of allPatterns()) for (const from of [0, 1, 2]) if (!solve(p.rows, from)) { bad++; console.log('no way through', who, p.rows.join(' ')); }
const runs = +(process.argv[2] ?? 60), mins = +(process.argv[3] ?? 8); const deaths = {}, times = []; let stumbles = 0, tickets = 0, seen = new Set();
for (let k = 0; k < runs; k++) {
  const sim = new Sim(k * 7919 + 1, RIDES[k % 6]), fly = pilot(sim); sim.cars = 0; let last = null;
  while (!sim.over && sim.t < mins * 60) {
    fly(1 / 60); sim.step(1 / 60);
    for (const e of sim.take()) { if (e.type === 'stumble') { if (process.argv[4]) tell(k, sim, e.it, 'STUMBLE'); stumbles++; last = e; (deaths['stumble ' + e.it.kind + ' ' + sim.ride.id] ??= 0); deaths['stumble ' + e.it.kind + ' ' + sim.ride.id]++; } if (e.type === 'caught') last = e; if (e.type === 'ride') seen.add(e.ride.id); }
  }
  times.push(sim.t); tickets += sim.tickets;
  if (sim.over) { const w = last?.it?.kind + ' ' + sim.ride.id; deaths[w] = (deaths[w] ?? 0) + 1; if (process.argv[4]) tell(k, sim, last.it, 'END'); }
}
times.sort((a, b) => a - b);
console.log({ patterns: allPatterns().length, bad, runs, finished: times.filter((t) => t >= mins * 60 - 0.1).length, shortest: times[0].toFixed(1), median: times[runs >> 1].toFixed(1), stumbles, tickets: Math.round(tickets / runs), rides: [...seen].length, deaths });
