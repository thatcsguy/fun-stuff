// The fun house: nothing is where it was left.
//   act 1  the laughing front and the first rooms   act 2  doors in doors, furniture on the ceiling
//   act 3  the barrel, turning                      act 4  the hall of mirrors        act 5  the slide, out
import { LANE, PATH, SEG, box, front, lay, pick, ramp, side } from '../kit.js';
export { ART } from './pens/funhouse-art.js';

const TAU = Math.PI * 2, FLAT = -Math.PI / 2, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const ACTS = [0.36, 0.585, 0.835], actOf = (t) => t < ACTS[0] ? 0 : t < ACTS[1] ? 1 : t < ACTS[2] ? 2 : 3, HIGH = 12.6;
const dark = (g, x, z, w, len, o = {}) => { if (!g.stage.sheets.has('shadow')) return null; const c = g.place('shadow', x, 0.02, z, { kind: 'soft', tilt: FLAT, order: 45, ...o }), s = c.batch.sheet; c.sx = w / s.w; c.sy = len / s.h; return c; };
const wink = (c, now) => { const h = now.hit; c.cell = h > 0.6 ? 3 : h > 0.32 ? 2 : h > 0.12 ? 1 : 0; };
/** Eyes that keep an eye on him. */
const eyes = (place, x, y, z, k = 1, a = 0) => place('fh_eyes', x, y, z, { scale: k, roll: a, paint: 0.2, act: (c, now) => { const b = (now.t + c.phase * 5) % 4.3, d = now.x * 1.4 - x; c.cell = b < 0.16 ? 3 : d > 2.6 ? 2 : d < -2.6 ? 0 : 1; } });
const says = (place, z, cell, y = 9.7, k = 1) => place('fh_words', 0, y, z, { cell, scale: k, act: (c, now) => { c.roll = 0.03 * Math.sin(now.t * 1.8 + z); } });
const chair = (place, x, y, z, cell, o = {}) => place('fh_furn', x, y, z, { cell, paint: 0.4, ...o });
/** Everything that belongs on the floor, on the ceiling. */
const above = (place, x, z, cell, k = 1) => place('fh_furn', x, HIGH, z, { cell, roll: Math.PI, scale: k, paint: 0.35, act: (c, now) => { c.roll = Math.PI + 0.035 * Math.sin(now.t * 1.5 + x + z); } });

let span = [0, 1]; // where this ride runs from and to, for the tilting

export default {
  id: 'funhouse',
  look: { inkA: [0.30, 0.14, 0.86], inkB: [1.0, 0.53, 0.15], gloom: [0.70, 0.76, 0.86], haze: [0.15, 0.36, 0.42], far: [34, 122], bend: [0, -0.0008], spot: 1 },

  sky(place) { // a spiral that never gets anywhere
    place('fh_spiral', 0, 26, 150, { haze: -1, scale: 112, act: (c, now) => { c.roll = -now.t * 0.05; const r = now.game?.sim?.ride; if (r?.id === 'funhouse') span = [r.from, r.to]; } });
  },

  gate(place, info, g) {
    const z = info.n === 0 ? 24 : 0.4; place('fh_house', 0, -0.4, z, {}); for (const [x, y, k] of [[-5.0, 14.0, 1], [5.1, 14.3, 0.9]]) place('fh_pupil', x, y, z - 0.12, { scale: k, act: (c, now) => { const d = clamp((now.x - x) / 9, -1, 1), a = 0.16 * now.hit; c.x = x + d * 0.75; c.y = y - 0.75 + a; } });
    place('fh_teeth', 0, 6.9, z + 0.25, { act: (c, now) => { c.y = 7.15 - 0.38 * now.hit; } }); lay(place, 'fh_tongue', 0, 0.022, z - (info.n ? 7 : 7), 7.4, 17, { order: 1 }); void g;
  },

  floor(place, z, len, x0, x1, s, g) {
    const w = x1 - x0, m = (x0 + x1) / 2, L = x0 < -3.6, R = x1 > 3.6, out = g.slide, name = out ? 'fh_chute' : 'fh_floor', per = out ? 6 : 8, oy = ((s + z) / per) % 1;
    if (!L && !R) { lay(place, 'fh_floorm', m, 0, z, w, len, { per: 8, tx: 1, oy: ((s + z) / 8) % 1 }); return; }
    if (g.whirl && L && R && len > SEG - 0.01) { this.whirl(place, g.whirl); g.whirl = 0; } // only on a floor with no hole in it
    const c = lay(place, name, m, 0, z, w, len, { per, tx: w / PATH, oy }); if (!L) c.sx = -c.sx;
  },

  segment(place, k, rnd, info, g) {
    const a = actOf(info.t), n = info.count, first = (t) => Math.ceil(t * n - 0.001), flip = k % 2 ? 1 : -1; g.slide = a === 3; g.whirl = 0;
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) place('fh_lamp', s * 3.56, 0.02, i * 3 + 0.8, { act: wink });
    if (a !== 1) for (const s of [-1, 1]) lay(place, 'fh_boards', s * (3.7 + 14), -0.35, 0, 28, SEG, { paint: 0.4, gain: a === 3 ? 0.8 : 1 });

    if (a === 0) { // rooms: a crooked way in every twelve metres, and between them whatever has been moved about
      const v = k % 3, way = place('fh_way', 0, 0, SEG - 0.5, { cell: v, paint: 0.42 }); if (k % 2) way.sx = -1; const open = 6.6;
      lay(place, 'fh_ceil', 0, HIGH + 0.15, 0, 24, SEG, { gain: 0.9, paint: 0.3 });
      for (const s of [-1, 1]) { eyes(place, s * (open + rnd() * 1.8), 4.6 + rnd() * 5, SEG - 0.62, 0.9 + rnd() * 0.5, (rnd() - 0.5) * 0.5); if (v === 0) eyes(place, s * (open + 0.6 + rnd()), 11.4 + rnd() * 2, SEG - 0.62, 1.2, (rnd() - 0.5) * 0.5); }
      const list = [0, 1, 2, 3, 4, 5, 6, 7], q = (k * 3) % 8;
      chair(place, -6.3 - rnd() * 0.5, -0.35, 2 + rnd() * 2, list[q], { roll: (rnd() - 0.5) * 0.14, yaw: 0.25 }); chair(place, 6.3 + rnd() * 0.5, -0.35, 3.5 + rnd() * 2, list[(q + 5) % 8], { roll: (rnd() - 0.5) * 0.14, yaw: -0.25, sx: -1 });
      if (k % 2) chair(place, flip * 7.0, -0.35, 8.2, list[(q + 2) % 8], { yaw: -flip * 0.3 });
      above(place, -flip * 5.4, 3, list[(q + 4) % 8], 1.1); if (![2, 3, 8, 9, 16, 17, 23, 24].includes(k)) above(place, flip * 1.6, 6.5, list[(q + 1) % 8], 0.72); if (k % 2) above(place, flip * 6.2, 5.5, list[(q + 7) % 8], 1.1);
      const w = { 3: 2, 9: 0, 17: 1, 24: 3 }[k]; if (w != null) says(place, -0.9, w, 8.5);
      if (k % 5 === 2) g.whirl = 6;
      return;
    }
    if (a === 1) { // the barrel
      const start = first(ACTS[0]); for (let i = 0; i < 3; i++) { const v = (k * 3 + i) % 2, d = v ? 1 : -1; place('fh_ring', 0, 3.6, i * 4 + 1, { cell: v, paint: 0.3, act: (c, now) => { c.roll = d * now.t * 0.55 + k * 0.7 + i; } }); }
      if (k === start) front(place, 'fh_boards', 0, -9, -0.3, 40, 8.6, { gain: 0.7 }); // the sill it is set in
      for (const s of [-1, 1]) if ((k + (s > 0 ? 1 : 0)) % 2) place('fh_mat', s * 4.7, 0.05, 4, { count: 2, fps: 3, paint: 0.2, act: (c, now) => { c.roll = 0.35 * Math.sin(now.t * 1.7 + k * 1.3); c.y = 0.1 + 0.4 * Math.abs(Math.sin(now.t * 1.7 + k * 1.3)); } });
      if (k % 6 === 3) says(place, 3, 2, 8.9);
      return;
    }
    if (a === 2) { // mirrors, two deep, and him in every one of them
      for (let i = 0; i < 2; i++) for (const s of [-1, 1]) { const v = (k * 2 + i + (s > 0 ? 1 : 0)) % 3, m = (k * 2 + i + (s > 0 ? 2 : 0) + (k >> 1)) % 4, z = i * 6 + (s > 0 ? 3 : 0), x = s * 6.5, y = -0.3; place('fh_mirror', x, y, z, { cell: v, yaw: -s * 0.42, paint: 0.3 }); place('fh_me', x - s * 0.06, y + 0.15, z - 0.14, { yaw: -s * 0.42, sx: -s * (m ? 0.94 : 0.8), sy: 1.16, act: (c, now) => { c.cell = m * 2 + (Math.floor(now.t * 7 + i) & 1); c.x = x - s * 0.06 + clamp(now.x * 0.16, -0.3, 0.3); c.y = y + 0.15 + 0.10 * Math.abs(Math.sin(now.t * 11 + i)) + Math.max(0, now.y) * 0.35; } }); }
      for (const s of [-1, 1]) { const v = (k + (s > 0 ? 2 : 0)) % 3; place('fh_mirror', s * 11.5, 0.8, 6, { cell: v, yaw: -s * 0.3, paint: 0.6, scale: 1.7, sx: 1.7, sy: 1.7 }); place('fh_mirror', s * (4.6 + (k % 2) * 1.8), 17.2, 5, { cell: (v + 1) % 3, roll: Math.PI + s * 0.12, paint: 0.4 }); }
      if (k % 3 === 0) place('fh_arch', 0, 0, 10, { paint: 0.25 }); if (k % 9 === 4) says(place, 1, k % 2 ? 0 : 1, 7.5, 0.74);
      if (k % 6 === 2) g.whirl = 6;
      return;
    }
    // the slide: up over the top and down into the night
    const left = n - k; if (k % 3 === 0) place('fh_loop', 0, -0.35, 6, { sx: flip, paint: 0.25 }); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) place('fh_rail', s * 5.1, -0.3, i * 4 + 1, { paint: 0.15, act: (c, now) => { c.y = -0.3 + 0.18 * now.hit * ((i + k) % 2 ? 1 : 0.2); } });
    for (const s of [-1, 1]) { place('fh_mat', s * 7.3, 0.3, 0, { count: 2, fps: 3, paint: 0.2, act: (c, now) => { const u = (now.t * 9 + k * 5 + (s > 0 ? 6 : 0)) % 12; c.z = u; c.y = 0.25 + 0.25 * Math.abs(Math.sin(now.t * 4 + k)); } }); chair(place, s * (10.5 + rnd() * 3), -0.35 + 2.2 * rnd(), 3 + rnd() * 6, Math.floor(rnd() * 8), { roll: (rnd() - 0.5) * 1.2, scale: 1.4, act: (c, now) => { c.y += 0.004 * Math.sin(now.t * 1.4 + c.phase * 9); } }); }
    if (k % 3 === 1) says(place, 6, left < 6 ? 4 : k % 2 ? 3 : 1);
  },
  /** A whirl painted on the floor, which has not stopped. */
  whirl(place, z) { place('fh_spin', 0, 0.015, z, { tilt: FLAT, order: -1, long: true, act: (c, now) => { c.roll = now.t * 0.5; } }); },

  item(it, place, g) {
    const r = it.rnd ?? 0, v3 = Math.floor(r * 3) % 3;
    if (it.kind === 'hop') { place('fh_hop', 0, 0, 0.05, { from: v3 * 2, count: 2, fps: v3 === 2 ? 7 : 5 }); place('fh_hop', 0, 0, 0.42, { cell: v3 * 2 + 1, gain: 0.78 }); dark(g, 0, 0.1, 2.3, 1); }
    else if (it.kind === 'duck') { const sway = v3 === 2 ? 0.1 : 0.05; place('fh_duck', 0, 0, 0.1, { cell: v3, act: (c, now) => { c.x = 0.05 * Math.sin(now.t * 3 + r * 9); c.yaw = sway * Math.sin(now.t * 2.4 + r * 9); } }); place('fh_duck', 0, 0, 0.45, { cell: v3, gain: 0.66 }); for (const s of v3 === 2 ? [-0.7, 0.7] : [0]) place('fh_rope', s, 3.3, 0.12, { sy: 5, sx: 1.4 }); dark(g, 0, 0.2, 2.1, 0.6); }
    else if (it.kind === 'bar') { place('fh_bar', 0, 0, 0.1, { count: 2, fps: 4 }); dark(g, 0, 0.1, 2.2, 0.5); }
    else if (it.kind === 'wall') { place('fh_wall', 0, 0, 0.02, { cell: v3 }); place('fh_wall', 0, 0, 0.55, { cell: v3, gain: 0.6 }); dark(g, 0, 0.2, 2.5, 1.3); }
    else if (it.kind === 'block' || it.kind === 'mover') {
      const m = it.kind === 'mover', len = it.len; box(place, { top: 'fh_roof', left: 'fh_flank' }, 0, 0, 0, 2, 2.4, len, { side: { tx: Math.max(1, Math.round(len / 4)), ty: 1 }, top: { tx: 1, ty: Math.round(len / 2) } });
      if (m) place('fh_face', 0, 0, -0.03, { from: 2, count: 2, fps: 6 }); else place('fh_face', 0, 0, -0.03, { cell: r < 0.5 ? 0 : 1 }); if (it.ramp) ramp(place, 'fh_ramp', 0, 0, 2); dark(g, 0, len / 2 - 0.5, 2.7, len + 1.4, { long: true });
    } else if (it.kind === 'sweep') { place('fh_ball', 0, 0.47, 0.4, { cell: r < 0.7 ? 0 : 1, act: (c) => { c.roll = -g.x / 0.47; } }); dark(g, 0, 0.4, 1.2, 0.6); }
    else if (it.kind === 'slam') {
      place('fh_mark', 0, 0.03, 0.45, { tilt: FLAT, order: 1, act: (c, now) => { c.gain = 0.86 + 0.2 * now.hit; } }); const sh = dark(g, 0, 0.45, 2.2, 1.2), q = sh ? [sh.sx, sh.sy] : 0; if (sh) sh.act = (c) => { const u = 1 - clamp(g.lift / 4) * 0.6; c.sx = q[0] * u; c.sy = q[1] * u; };
      place('fh_piano', 0, 0, 0.1, { act: (c) => { c.y = g.lift; } }); place('fh_piano', 0, 0, 0.8, { gain: 0.6, act: (c) => { c.y = g.lift; } }); place('fh_rope', 0, 2.1, 0.12, { sy: 7, sx: 1.6, act: (c) => { c.y = 2.1 + g.lift; } });
    } else if (it.kind === 'pit') {
      const w = it.wide === 3 ? PATH : LANE, H = 1.75, n = it.wide === 3 ? 3 : 1; lay(place, 'fh_boards', 0, -3, -H, w, H * 2, { gain: 0.5 }); front(place, 'fh_under', 0, -3.2, H, w, 3.2, { tx: w / PATH }); front(place, 'fh_under', 0, -3.2, -H, w, 3.2, { tx: w / PATH, gain: 0.5 });
      for (const s of [-1, 1]) side(place, 'fh_boards', s * w / 2, -3.2, -H, H * 2, 3.15, -s, { gain: 0.7 });
      for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * (PATH / 3), sx = n > 1 ? 1.12 : 1; place('fh_flap', x, -0.02, -H, { tilt: FLAT - 0.9, sx, order: 1, act: (c, now) => { c.tilt = FLAT - 0.95 - 0.12 * Math.sin(now.t * 2 + i + r * 9); } }); place('fh_flap', x, -0.02, H - 0.04, { tilt: Math.PI + 0.12, sx, act: (c, now) => { c.tilt = Math.PI + 0.16 + 0.1 * Math.sin(now.t * 2.2 + i); } }); }
      for (let i = 0; i < n; i++) eyes(place, (i - (n - 1) / 2) * 2.3, -1.55 - 0.3 * (i % 2), 0.9, 0.8);
    }
  },

  /** The house leans one way, thinks better of it, and leans the other. */
  update(now, turn) {
    const t = clamp((now.s - span[0]) / Math.max(1, span[1] - span[0])), a = actOf(t), m = smooth(0, 0.05, t) * (1 - smooth(0.97, 1, t));
    turn.roll = m * (a === 1 ? 0.15 : a === 3 ? 0.10 : 0.075) * Math.sin(now.t * (a === 1 ? 0.9 : 0.62)); turn.bend[0] = m * (a === 3 ? 0.0009 : 0.00032) * Math.sin(now.s * (a === 3 ? 0.016 : 0.011)); turn.bend[1] = -0.0008 - (a === 3 ? 0.0009 * smooth(ACTS[2], ACTS[2] + 0.05, t) * (1 - smooth(0.95, 1, t)) : 0) + 0.0002 * Math.sin(now.s * 0.012);
  },
};
