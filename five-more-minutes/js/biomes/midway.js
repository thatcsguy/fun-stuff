// The midway at dusk: the first ride of the run, and the way into the park.
//   act 1  the gate, carts, the roundabout        act 2  the game stalls
//   act 3  over the water, through the big wheel  act 4  the arcade of bulbs
import { LANE, PATH, SEG, box, front, lay, pick, ramp, side } from '../kit.js';
export { ART } from './pens/midway-art.js';

const TAU = Math.PI * 2, FLAT = -Math.PI / 2, G = -0.5, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const ACTS = [0.26, 0.55, 0.78], actOf = (t) => t < ACTS[0] ? 0 : t < ACTS[1] ? 1 : t < ACTS[2] ? 2 : 3, WHEEL = 0.665;
/** The dark under a thing, once the cast has one to lend. */
const dark = (g, x, z, w, len, o = {}) => { if (!g.stage.sheets.has('shadow')) return null; const c = g.place('shadow', x, 0.02, z, { kind: 'soft', tilt: FLAT, order: 45, ...o }), s = c.batch.sheet; c.sx = w / s.w; c.sy = len / s.h; return c; };
const clap = (c, now) => { const h = now.hit; c.cell = h > 0.62 ? 3 : h > 0.34 ? 2 : h > 0.14 ? 1 : 0; };
const chase = (c, now) => { c.cell = Math.floor(now.beat * 2 + c.phase) & 1; };
const glow = (place, x, y, z, k, gain = 0.5) => place('mw_glow', x, y, z, { kind: 'glow', scale: k, gain, act: (c, now) => { c.gain = gain * (0.8 + 0.35 * now.hit); } });

// ------------------------------------------------ what goes beside and over the path
const masts = (place, z, x = 5.35) => { for (const s of [-1, 1]) { place('mw_pole', s * x, G, z, { paint: 0.35 }); glow(place, s * x, 9.4, z - 0.1, 1.9, 0.35); } };
const strung = (place, z) => { masts(place, z); place('mw_string', 0, 8.5, z, { act: chase }); };
const flags = (place, z) => { masts(place, z); place('mw_bunt', 0, 8.5, z, { bend: 0.12 }); };
const says = (place, z, cell) => { masts(place, z, 5.5); place('mw_banner', 0, 8.9, z, { cell }); };
const stall = (place, s, z, cell, x = 7.35) => place('mw_stall', s * x, G, z, { cell, yaw: -s * 0.30, paint: 0.4 });
const cart = (place, s, z, cell, x = 6.6) => place('mw_cart', s * x, G, z, { cell, yaw: -s * 0.24, paint: 0.4 });
const folk = (place, x, z, v, o = {}) => place('mw_folk', x, G, z, { from: v * 2, count: 2, fps: 3, paint: 0.35, ...o });
const behind = (place, s, z, cell, x, k) => place('mw_back', s * x, G, z, { cell, scale: k, paint: 0.6, yaw: -s * 0.12, sx: s * k });
/** The roundabout: a roof, a middle, a skirt, and eight beasts that really go round. */
function roundabout(place, x, z) {
  place('mw_carousel', x, G, z, { paint: 0.35 }); place('mw_carbase', x, G + 0.35, z - 4.2, { paint: 0.35 }); lay(place, 'mw_under', x, G + 0.55, z - 4.2, 10, 8, { gain: 0.9, tx: 0.2, ty: 0.2 });
  for (let i = 0; i < 8; i++) place('mw_horse', x, 2, z, { cell: i % 4, act: (c, now) => { const a = now.t * 0.75 + i / 8 * TAU, up = Math.cos(a); c.x = x + Math.sin(a) * 4.1; c.z = z - up * 3.4; c.y = 1.85 + 0.32 * Math.sin(now.t * 3 + i * 2.1); c.sx = (up > 0 ? -1 : 1) * (0.45 + 0.55 * Math.abs(up)); c.gain = 0.72 + 0.28 * up; } });
  glow(place, x, 5.6, z - 5, 5, 0.35);
}
const water = (place, k, rnd) => { for (let i = 0; i < 5; i++) { const z = 1.2 + i * 2.4, v = (i + k) % 2, y = -2.3 - 0.1 * v; for (const s of [-1, 1]) for (const n of [0, 1]) place('mw_wave', s * (11.6 + n * 21), y, z, { cell: v, sx: s * (n ? 1.6 : 1), sy: 1, paint: 0.35, gain: 1, act: (c, now) => { c.y = y + 0.16 * Math.sin(now.t * 1.7 + i * 1.9 + k); c.x = s * (11.6 + n * 21) + 0.5 * Math.sin(now.t * 0.9 + i * 2.6 + n); } }); } void rnd; };
const hands = (place, z, rnd) => { for (const s of [-1, 1]) { const v = Math.floor(rnd() * 3); place('mw_lift', s * 4.55, -0.2, z + rnd(), { from: v * 4, count: 4, paint: 0.2, act: (c, now) => { c.cell = v * 4 + (Math.floor(now.beat * 4) & 3); } }); } };

export default {
  id: 'midway',
  look: { inkA: [0.05, 0.615, 0.73], inkB: [0.93, 0.18, 0.07], gloom: [0.62, 0.74, 0.76], haze: [0.27, 0.50, 0.47], far: [40, 125], bend: [0, -0.0009], spot: 1 },

  sky(place) {
    const far = { haze: -1 };
    place('mw_sky', 0, 18, 150, { ...far, scale: 1.24 });
    let from = null, long = 1; const ride = (now) => { const r = now.game?.sim?.ride; if (r?.id === 'midway') { from = r.from; long = r.to - r.from; } return from == null ? 0 : clamp((now.s - from) / long); };
    // the moon gets up as the minute goes by, and is not at all awake
    place('mw_moon', -25, 30, 147, { ...far, scale: 1.45, act: (c, now) => { const t = ride(now), q = now.t % 9; c.y = 40 + 26 * t; c.x = -27 + 8 * t; c.roll = 0.05 * Math.sin(now.t * 0.7); c.cell = q > 6.2 && q < 6.5 ? 2 : q >= 6.5 && q < 8 ? 3 : q >= 8 && q < 8.4 ? 2 : (now.t % 3.1) < 0.14 ? 1 : 0; } });
    for (const [x, y, k, v, w] of [[24, 50, 1.3, 0, 0.5], [-34, 31, 1.1, 1, 0.35], [34, 34, 1.2, 1, 0.3]]) place('mw_cloud', x, y, 144 - v, { ...far, cell: v, scale: k, act: (c, now) => { c.x = x + 5 * Math.sin(now.t * 0.03 * w * 2 + x); } });
    place('mw_coaster', 17, 5, 128, { ...far, scale: 1.2 });
    for (const s of [-1, 1]) place('mw_skyline', s * 34.4, 2.2, 118, { ...far, sx: -s * 1.15, scale: 1.15, sy: 1.15 });
    // the big wheel: always there at the end of the path, until at last he runs through it
    let z = 104; const HUB = 20.2, rim = place('mw_wheel', 0, HUB, z, { paint: 0.3 });
    rim.act = (c, now) => { ride(now); z = from == null ? 104 : Math.min(104, from + long * WHEEL - now.s); c.z = z; c.on = z > -9; c.roll = now.t * 0.22; c.haze = -0.42; };
    for (let i = 0; i < 12; i++) place('mw_cabin', 0, 0, 0, { cell: i % 3 === 1 ? 1 : 0, scale: 1.12, act: (c, now) => { const a = now.t * 0.22 + i / 12 * TAU; c.on = z > -9; c.x = Math.cos(a) * 10.4; c.y = HUB + Math.sin(a) * 10.4; c.z = z - 0.25; c.haze = -0.42; c.roll = 0.09 * Math.sin(now.t * 2 + i); } });
    for (const s of [-1, 1]) place('mw_leg', s * -8.4, -1.4, 0, { sx: s, scale: 1.08, act: (c) => { c.sx = s * 1.08; c.on = z > -9; c.z = z - 0.7; c.haze = -0.42; } });
  },

  gate(place, info) { const z = info.n === 0 ? 17 : 0.5; place('mw_gate', 0, G, z, {}); for (const s of [-1, 1]) glow(place, s * 3, 12, z - 0.2, 5, 0.3); },

  floor(place, z, len, x0, x1, s) {
    const oy = (s + z) / 6, w = x1 - x0, m = (x0 + x1) / 2, L = x0 < -3.6, R = x1 > 3.6;
    if (!L && !R) { lay(place, 'mw_deckm', m, 0, z, w, len, { per: 6, tx: 1, oy }); return; }
    const c = lay(place, 'mw_deck', m, 0, z, w, len, { per: 6, tx: w / PATH, oy }); if (!L) c.sx = -c.sx;
  },

  segment(place, k, rnd, info) {
    const a = actOf(info.t), dt = 1 / info.count, wet = a === 2, n = k;
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) place('mw_lamp', s * 3.58, 0.02, i * 2 + 0.6, { act: clap });
    if (!wet) for (const s of [-1, 1]) lay(place, 'mw_grass', s * (3.7 + 24), G, 0, 48, SEG, { paint: 0.45 });
    if (wet && actOf(info.t + dt) !== 2) for (const s of [-1, 1]) front(place, 'mw_under', s * (3.7 + 22.2), -3.2, SEG - 0.02, 44.4, 2.75, { gain: 0.7 });
    if (a === 3 && (info.count - k) % 6 === 4) { // a breath of sky between two lengths of it
      const next = info.count - k === 4; says(place, 6, next ? 4 : 1); for (const s of [-1, 1]) { stall(place, s, 4, (k + (s > 0 ? 2 : 5)) % 6); stall(place, s, 10, (k + (s > 0 ? 4 : 1)) % 6); behind(place, s, 6, s > 0 ? 3 : 0, 15, 1.3); folk(place, s * 4.6, 2, s > 0 ? 5 : 1); folk(place, s * 4.8, 7, s > 0 ? 0 : 2); } return;
    }
    if (a === 3) { // bulbs over bulbs over bulbs
      for (const z of [0, 6]) place('mw_arcade', 0, G, z, { act: (c, now) => { c.cell = (Math.floor(now.beat * 2) + (k * 2 + z / 6)) & 1; } });
      for (const s of [-1, 1]) { folk(place, s * (4.75 + rnd() * 0.5), 2 + rnd(), Math.floor(rnd() * 6)); folk(place, s * (4.7 + rnd() * 0.5), 8 + rnd() * 2, Math.floor(rnd() * 6)); if (n % 2 === (s > 0 ? 1 : 0)) behind(place, s, 3, pick(rnd, [0, 1, 2, 3, 4]), 13 + rnd() * 3, 1.2); glow(place, s * 4.5, 5.5, 3, 4.5, 0.22); }
      return;
    }
    if (wet) {
      water(place, k, rnd); hands(place, 2, rnd); hands(place, 8, rnd); const s = k % 2 ? 1 : -1;
      if (k % 3 === 1) place('mw_cart', s * (8 + rnd() * 2), -1.8, 5, { cell: 5, paint: 0.3, act: (c, now) => { c.y = -1.85 + 0.12 * Math.sin(now.t * 2 + k); c.roll = 0.05 * Math.sin(now.t * 1.6 + k); c.x += now.dt * s * -0.0; } });
      if (Math.abs(info.t - WHEEL) > 0.035) { if (k % 3 === 0) strung(place, 4); else if (k % 6 === 2) flags(place, 5); }
      if (k % 4 === 0) behind(place, -s, 9, [1, 3, 2][(k >> 2) % 3], 17 + rnd() * 3, 1.3); if (k % 4 === 2) behind(place, s, 9, [3, 1, 4][(k >> 2) % 3], 22 + rnd() * 3, 1.3);
      return;
    }
    // on dry land: a row of flats either side, a taller row behind, people between
    const start = info.n === 0 && k < 2, spin = k === 7 || k === Math.floor(info.count * 0.40);
    for (const s of [-1, 1]) {
      const big = spin && s === (k === 7 ? -1 : 1), after = (k === 8 || k === Math.floor(info.count * 0.40) + 1) && s === (k === 8 ? -1 : 1);
      if (big) { roundabout(place, s * 10.4, 7); folk(place, s * 4.9, 1, 1); folk(place, s * 5.4, 10.5, 3); continue; }
      if (after) { behind(place, s, 6, 4, 8.6, 0.62); behind(place, s, 9, 0, 15, 1.2); folk(place, s * 4.9, 3, 2); continue; }
      if (a === 0) {
        const c = (k * 2 + (s > 0 ? 3 : 0)) % 7;
        if (c < 5) cart(place, s, 3.2, [0, 1, 2, 3, 4][c]); else behind(place, s, 3.4, 4, 7.6, 0.6);
        if (rnd() < 0.55) stall(place, s, 9.2, Math.floor(rnd() * 6)); else cart(place, s, 9.4, [0, 2, 1, 3][Math.floor(rnd() * 4)]);
      } else { stall(place, s, 2.4, (k * 2 + (s > 0 ? 3 : 0)) % 6); if ((k + (s > 0 ? 1 : 0)) % 4 === 3) cart(place, s, 9, Math.floor(rnd() * 5)); else stall(place, s, 8.6, (k * 2 + 1 + (s > 0 ? 3 : 0)) % 6); }
      behind(place, s, 4 + rnd() * 4, (k * 2 + (s > 0 ? 1 : 3)) % 5, 14 + rnd() * 2, 1.15 + rnd() * 0.25); if (k % 2) behind(place, s, 10, (k + (s > 0 ? 2 : 0)) % 5, 24 + rnd() * 3, 1.5);
      if (!start) { folk(place, s * (4.4 + rnd() * 0.5), 1 + rnd() * 3, Math.floor(rnd() * 6)); if (rnd() < 0.7) folk(place, s * (4.5 + rnd() * 0.7), 6.5 + rnd() * 3, Math.floor(rnd() * 6)); }
    }
    const words = { 4: 0, 13: 2, 22: 3, 31: 1, 40: 0 }[k];
    if (start) return; if (words != null) says(place, 6, words); else if (k % 4 === 0) strung(place, 6); else if (k % 4 === 2) flags(place, 5); else for (const s of [-1, 1]) { place('mw_pole', s * 4.3, G, 6, { scale: 0.46, sx: 0.62, paint: 0.3 }); }
  },

  item(it, place, g) {
    const r = it.rnd ?? 0, v3 = Math.floor(r * 3) % 3;
    if (it.kind === 'hop') { place('mw_hop', 0, 0, 0.05, { from: v3 * 2, count: 2, fps: 5 }); place('mw_hop', 0, 0, 0.42, { cell: v3 * 2 + 1, gain: 0.8 }); dark(g, 0, 0.1, 2.3, 1); }
    else if (it.kind === 'duck') { const sway = v3 === 2 ? 0.16 : 0.03; place('mw_duck', 0, 0, 0.1, { cell: v3, act: (c, now) => { c.yaw = sway * Math.sin(now.t * 2.6 + r * 9); } }); if (v3 < 2) place('mw_duck', 0, 0, 0.45, { cell: v3, gain: 0.66 }); for (const s of [-1, 1]) place('mw_rope', s * 0.72, 3.3, 0.12, { sy: 5 }); dark(g, 0, 0.2, 2.1, 0.6); }
    else if (it.kind === 'bar') { place('mw_bar', 0, 0, 0.1, { count: 2, fps: 3 }); dark(g, 0, 0.1, 2.2, 0.5); }
    else if (it.kind === 'wall') { place('mw_wall', 0, 0, 0.02, { cell: v3 }); place('mw_wall', 0, 0, 0.55, { cell: v3, gain: 0.6 }); dark(g, 0, 0.2, 2.5, 1.3); }
    else if (it.kind === 'block' || it.kind === 'mover') {
      const m = it.kind === 'mover', len = it.len; box(place, { top: 'mw_roof', left: 'mw_flank' }, 0, 0, 0, 2, 2.4, len, { side: { tx: Math.max(1, Math.round(len / 4)), ty: 1 }, top: { tx: 1, ty: Math.round(len / 2) } });
      if (m) { place('mw_face', 0, 0, -0.03, { from: 2, count: 2, fps: 5 }); for (const s of [-1, 1]) { place('mw_glow', s * 0.64, 0.6, -0.1, { kind: 'glow', scale: 1.0, gain: 0.8 }); place('mw_beam', s * 0.64, 0.06, -0.4, { kind: 'glow', tilt: FLAT, gain: 0.8, sx: 1.1 }); } } else place('mw_face', 0, 0, -0.03, { cell: r < 0.5 ? 0 : 1 });
      if (it.ramp) ramp(place, 'mw_ramp', 0, 0, 2); dark(g, 0, len / 2 - 0.5, 2.7, len + 1.4, { long: true });
    } else if (it.kind === 'sweep') { place('mw_ball', 0, 0.47, 0.4, { cell: r < 0.6 ? 0 : 1, act: (c) => { c.roll = -g.x / 0.47; } }); dark(g, 0, 0.4, 1.2, 0.6); }
    else if (it.kind === 'slam') {
      place('mw_mark', 0, 0.025, 0.45, { tilt: FLAT, order: 1, act: (c, now) => { c.gain = 0.86 + 0.2 * now.hit; } });
      const sh = dark(g, 0, 0.45, 2.2, 1.2), k = sh ? [sh.sx, sh.sy] : 0; if (sh) sh.act = (c) => { const q = 1 - clamp(g.lift / 4) * 0.6; c.sx = k[0] * q; c.sy = k[1] * q; };
      for (const z of [0.1, 0.8]) place('mw_mallet', 0, 0, z, { gain: z > 0.5 ? 0.7 : 1, act: (c) => { c.y = g.lift; } });
      place('mw_rope', 0, 6, 0.12, { sy: 7, sx: 1.6, act: (c) => { c.y = 5.95 + g.lift; } });
    } else if (it.kind === 'pit') {
      const w = it.wide === 3 ? PATH : LANE, H = 1.75, n = it.wide === 3 ? 3 : 1;
      lay(place, 'mw_grass', 0, -2.95, -H, w, H * 2, { gain: 0.45 }); front(place, 'mw_under', 0, -3.2, H, w, 3.2, { tx: w / PATH }); front(place, 'mw_under', 0, -3.2, -H, w, 3.2, { tx: w / PATH, gain: 0.5 });
      for (const s of [-1, 1]) side(place, 'mw_under', s * w / 2, -3.2, -H, H * 2, 3.2, -s, { tx: 0.45, gain: 0.7 });
      for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * (PATH / 3), sx = n > 1 ? 1.12 : 1; place('mw_splint', x, 0.03, -H + 0.02, { tilt: FLAT, sx, order: 1 }); place('mw_splint', x, 0.03, H - 0.02, { tilt: FLAT, roll: Math.PI, sx, order: 1 }); }
      for (let i = 0; i < n; i++) { const v = (Math.floor(r * 9) + i) % 3; place('mw_lift', (i - (n - 1) / 2) * 2.3, -0.5, H - 0.3, { act: (c, now) => { c.cell = v * 4 + (Math.floor(now.beat * 4) & 3); } }); }
    }
  },

  /** Easy hills, long corners. */
  update(now, turn) { turn.bend[0] = 0.00042 * Math.sin(now.s * 0.0062) * smooth(20, 160, now.s); turn.bend[1] = -0.0009 + 0.00022 * Math.sin(now.s * 0.0083); },
};
