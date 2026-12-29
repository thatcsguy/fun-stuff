// One small scene for each rule:  node tools/rules.mjs
import { Sim, NEAR } from '../js/sim.js'; import { LANE, TOP } from '../js/course.js';
let ok = 0, no = 0; const is = (name, v, more = '') => { v ? ok++ : (no++, console.log('FAILED', name, more)); };
/** A run on an empty path with only these things on it. */
function scene(items, o = {}) { const s = new Sim(1); s.course.lay = () => {}; s.course.items = items.map((q, i) => ({ id: i + 1, x: (q.lane - 1) * LANE, rnd: 0.5, ride: 'midway', ...q })); s.course.tickets = []; s.course.prizes = []; s.near = 0; s.safe = false; Object.assign(s, o); return s; }
function go(s, secs, plan = {}) { const got = []; const keys = Object.entries(plan).map(([t, f]) => [+t, f]).sort((a, b) => a[0] - b[0]); const t0 = s.t; while (s.t - t0 < secs && !s.over) { while (keys.length && s.t - t0 >= keys[0][0]) keys.shift()[1](s); s.step(1 / 60); got.push(...s.take()); } return got.map((e) => e.type); }
let s, e;
s = scene([{ kind: 'wall', lane: 1, s: 12 }]); e = go(s, 2); is('wall ends it', s.over && e.includes('crash'));
s = scene([{ kind: 'hop', lane: 1, s: 12 }]); e = go(s, 2); is('hop only trips', !s.over && e.includes('stumble')); is('and they are near', s.near > 0);
s = scene([{ kind: 'hop', lane: 1, s: 12 }, { kind: 'hop', lane: 1, s: 30 }]); go(s, 4); is('twice is once too often', s.over);
s = scene([{ kind: 'hop', lane: 1, s: 12 }, { kind: 'hop', lane: 1, s: 12 + 12 * (NEAR + 2) }]); go(s, 10); is('unless they have dropped back', !s.over);
s = scene([{ kind: 'hop', lane: 1, s: 12 }]); e = go(s, 2, { 0.72: (q) => q.jump() }); is('jump clears a hop', !e.includes('stumble'));
for (const t of [0.5, 0.6, 0.7, 0.8, 0.86]) { s = scene([{ kind: 'hop', lane: 1, s: 12 }]); e = go(s, 2, { [t]: (q) => q.jump() }); is('jump window ' + t, !e.includes('stumble')); }
s = scene([{ kind: 'duck', lane: 1, s: 12 }]); e = go(s, 2, { 0.8: (q) => q.duck() }); is('roll clears a duck', !s.over && !e.includes('stumble'));
s = scene([{ kind: 'duck', lane: 1, s: 12 }]); go(s, 2, { 0.75: (q) => q.jump() }); is('no jumping a duck', s.over);
for (const f of ['jump', 'duck']) { s = scene([{ kind: 'bar', lane: 1, s: 12 }]); e = go(s, 2, { 0.74: (q) => q[f]() }); is('bar by ' + f, !e.includes('stumble') && !s.over); }
s = scene([{ kind: 'block', lane: 1, s: 14, len: 14, ramp: true }]); go(s, 1.7); is('up the ramp', !s.over && Math.abs(s.y - TOP) < 0.1, s.y); go(s, 1.5); is('and down again', !s.over && s.y === 0);
s = scene([{ kind: 'block', lane: 1, s: 14, len: 14 }]); go(s, 2); is('no ramp, no climb', s.over);
s = scene([{ kind: 'block', lane: 1, s: 14, len: 14, ramp: true }, { kind: 'block', lane: 2, s: 14, len: 14 }]); go(s, 1.9, { 1.6: (q) => q.side(1) }); is('from top to top', !s.over && s.y > 2.3 && s.lane === 2);
s = scene([{ kind: 'block', lane: 2, s: 8, len: 20 }]); e = go(s, 2, { 1: (q) => q.side(1) }); is('the side of a block trips', e.includes('stumble') && !s.over); is('and throws him back', s.lane === 1 && Math.abs(s.x) < 0.05, s.x);
s = scene([{ kind: 'pit', lane: 1, s: 12, wide: 3 }]); go(s, 2); is('pits are deep', s.over);
for (const v of [15, 20, 25]) { s = scene([{ kind: 'pit', lane: 1, s: 12, wide: 3 }]); s.t = v * 40; s.v = v; go(s, 2); is('and deep at a run ' + v, s.over); }
for (const t of [0.6, 0.7, 0.8]) { s = scene([{ kind: 'pit', lane: 1, s: 12, wide: 3 }]); go(s, 2, { [t]: (q) => q.jump() }); is('jump a pit ' + t, !s.over); }
s = scene([{ kind: 'pit', lane: 1, s: 12, wide: 3 }, { kind: 'wall', lane: 1, s: 30 }]); s.power.candy = 5; e = go(s, 2.5); is('sugar carries him over and through', !s.over && e.includes('smash'));
s = scene([{ kind: 'wall', lane: 1, s: 12 }]); s.bumper(); e = go(s, 3); is('the bumper car takes one', !s.over && e.includes('bumperhit') && s.power.bumper === 0 && s.cars === 0);
s = scene([{ kind: 'pit', lane: 1, s: 12, wide: 3 }]); s.bumper(); go(s, 3); is('even a pit', !s.over);
s = scene([{ kind: 'mover', lane: 1, s: 30, len: 7, v: 8 }]); go(s, 4); is('movers hurt', s.over); s = scene([{ kind: 'mover', lane: 1, s: 30, len: 7, v: 8 }]); go(s, 4, { 1.5: (q) => q.side(-1) }); is('and can be dodged', !s.over && s.near === 0);
s = scene([{ kind: 'slam', lane: 1, s: 24, down: true }]); go(s, 3); is('slam down', s.over || s.near > 0); s = scene([{ kind: 'slam', lane: 1, s: 24, down: false }]); go(s, 3); is('slam up is a bluff', !s.over && s.near === 0);
s = scene([]); go(s, 1, { 0.2: (q) => q.jump(), 0.4: (q) => q.duck() }); is('swipe down in the air', s.y === 0);
s = scene([]); e = go(s, 1.6, { 0.2: (q) => q.jump(), 0.8: (q) => q.jump() }); is('an early swipe is kept', e.filter((x) => x === 'jump').length === 2);
for (let k = 0; k < 40; k++) { const q = new Sim(k + 5); q.s = 0; q.cars = 0; for (let i = 0; i < 60 * 3; i++) { q.course.items.length = 0; q.step(1 / 60); } q.course.items.length = 0; const c = q.course; q.give('balloons'); let out = 0; while (q.power.balloons > 0 && !q.over) { q.step(1 / 60); } const y0 = q.y; while (q.y > 0.01 && !q.over && out++ < 200) q.step(1 / 60); is('balloons come down safely', !q.over && y0 > 4.5, q.s); }
console.log(`${ok} good, ${no} bad`);
