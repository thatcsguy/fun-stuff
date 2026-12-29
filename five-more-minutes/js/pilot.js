// Plays the game by following the way through that the course was laid around. For tests, pictures and the title screen.
import { jumpOf } from './course.js';

export function pilot(sim) {
  let done = -1;
  return () => {
    if (sim.over) return; const { route, items } = sim.course, v = sim.v;
    const next = route.find((r) => r.s > sim.s + 0.7), last = route.filter((r) => r.s <= sim.s + 0.7).pop(); if (!next) return;
    // settle into the lane for the next row once what stood in this one is behind
    const busy = last && last.lane !== next.lane && !(last.up && next.up) ? Math.max(1.4, ...items.filter((q) => (q.lane - last.lane) * (next.lane - last.lane) > 0 && Math.abs(q.s - last.s) < 1).map((q) => (q.kind === 'mover' ? 5.4 : q.kind === 'sweep' ? 2.5 : 1.7))) : -9;
    if (sim.move >= 1 && (!last || sim.s - last.s > busy) && sim.lane !== next.lane && next.s - sim.s < v * 1.1) sim.side(Math.sign(next.lane - sim.lane));
    const d = next.s - sim.s, j = jumpOf(v);
    if (done !== next.s && Math.abs(sim.lane - next.lane) < 1) {
      if (next.act === 'jump' && d < j.time * v * 0.5 && !sim.air) { sim.jump(); done = next.s; }
      else if (next.act === 'roll' && d < v * 0.22) { sim.duck(); done = next.s; }
    }
  };
}
