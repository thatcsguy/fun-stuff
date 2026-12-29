// Everything the menus are made of, drawn with the show's own kit. 1 unit = 100 pixels in a frame 390 wide, y up, (0, 0) lower left.
import { C, box, clamp, hose, inside, lerp, line, oval, poly, rng, shape, spline } from '../ink.js';
import { RAINBOW } from '../cast.js';
import { centre, cut, measure, rows, write } from './hand.js';

const TAU = Math.PI * 2, cos = Math.cos, sin = Math.sin;
const at = (ctx, x, y, r, k, f) => { ctx.save(); ctx.translate(x, y); if (r) ctx.rotate(r); if (k !== 1) ctx.scale(k, k); f(); ctx.restore(); };
const dot = (ctx, x, y, rx, ry, col, r = 0) => { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, r, 0, 7); ctx.fill(); };
/** A rectangle with round corners, as an outline. */
export const rbox = (x, y, w, h, r = .08) => { const p = [], q = [[x + w - r, y + r, -90], [x + w - r, y + h - r, 0], [x + r, y + h - r, 90], [x + r, y + r, 180]]; for (const [cx, cy, a] of q) for (let i = 0; i <= 5; i++) { const g = (a + i * 18) * Math.PI / 180; p.push([cx + cos(g) * r, cy + sin(g) * r]); } return poly(p, .05); };
/** Cloth or paper that was never quite square. */
const cloth = (x, y, w, h, sag = .03, seed = 1) => { const r = rng(seed), p = [], n = Math.max(4, Math.round(w / .45)), m = Math.max(2, Math.round(h / .4)), j = () => (r() - .5) * .035;
  for (let i = 0; i < n; i++) p.push([x + w * i / n + j(), y + j() - sag * sin(i / n * Math.PI)]); for (let i = 0; i < m; i++) p.push([x + w + j(), y + h * i / m + j()]); for (let i = 0; i < n; i++) p.push([x + w - w * i / n + j(), y + h + j() - sag * 1.3 * sin(i / n * Math.PI)]); for (let i = 0; i < m; i++) p.push([x + j(), y + h - h * i / m + j()]); return spline(p, true, .04); };
const rope = (ctx, x, y0, y1, w = .05, seed = 1) => { line(ctx, [[x, y0], [x + .01, (y0 + y1) / 2], [x, y1]].flatMap((q, i, a) => i ? Array.from({ length: 6 }, (_, k) => [lerp(a[i - 1][0], q[0], (k + 1) / 6), lerp(a[i - 1][1], q[1], (k + 1) / 6)]) : [q]), { w: w + .03, taper: [1, 1], vary: .1, seed }); ctx.fillStyle = C.bone; ctx.fillRect(x - w / 2, y0, w, y1 - y0); for (let y = y0; y < y1; y += .075) line(ctx, [[x - w * .5, y], [x + w * .5, y + .05]], { w: .013, taper: [1, 1], vary: .1, seed: y }); };
const bolt = (ctx, x, y, r = .035) => { shape(ctx, oval(x, y, r, r, 0, 16), C.bone, { w: .016 }); line(ctx, [[x - r * .5, y - r * .4], [x + r * .5, y + r * .4]], { w: .012, taper: [1, 1] }); };
/** Boards, side by side: grain, joints and a nail here and there. */
const grainOf = (ctx, x, y, w, h, n, col, seed = 3) => { const r = rng(seed); for (let i = 1; i < n; i++) line(ctx, [[x, y + h * i / n], [x + w / 2, y + h * i / n + .006], [x + w, y + h * i / n]], { w: .014, color: C.ink, seed: i }); ctx.save(); ctx.globalAlpha *= .5; for (let i = 0; i < n * 3; i++) { const yy = y + h * (i + .3 + r() * .4) / (n * 3), a = x + r() * w * .6, b = a + w * (.15 + r() * .3); line(ctx, [[a, yy], [(a + b) / 2, yy + .015], [b, yy]], { w: .011, color: col, taper: [.1, .1], seed: i }); } ctx.restore(); };
/** Paints fill only where mask has painted. */
export function masked(ctx, mask, fill) {
  const cv = ctx.canvas, t = document.createElement('canvas'), m = document.createElement('canvas'); t.width = m.width = cv.width; t.height = m.height = cv.height; const x = t.getContext('2d'), y = m.getContext('2d'); x.setTransform(ctx.getTransform()); y.setTransform(ctx.getTransform()); fill(x); mask(y); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'destination-in'; x.drawImage(m, 0, 0);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(t, 0, 0); ctx.restore();
}

/** Bulbs round the edge of a path. on(i, k): is number i lit in drawing k? */
const bulb = (ctx, x, y, r, lit) => { if (lit) { ctx.save(); const g = ctx.createRadialGradient(x, y, r * .5, x, y, r * 2.7); g.addColorStop(0, 'rgba(255,240,205,.55)'); g.addColorStop(1, 'rgba(255,240,205,0)'); ctx.fillStyle = g; ctx.fillRect(x - r * 3, y - r * 3, r * 6, r * 6); ctx.restore(); } shape(ctx, oval(x, y, r, r, 0, 18), lit ? '#fffdf2' : C.coral, { w: r * .32, mis: .4 }); if (!lit) dot(ctx, x - r * .3, y + r * .35, r * .22, r * .16, C.peach, .6); };
const along = (pts, gap) => { const out = []; let d = 0, all = 0; const n = pts.length; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; all += Math.hypot(b[0] - a[0], b[1] - a[1]); } const m = Math.max(3, Math.round(all / gap / 3) * 3), step = all / m; let next = step / 2; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); while (next <= d + l && out.length < m) { const t = (next - d) / l; out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]); next += step; } d += l; } return out; };

// ------------------------------------------------------------------------------------------------ the lollipop
/** The boy's sweet, as js/cast.js draws it, for wherever the page needs one. `tw`: turned by. */
export function sweet(ctx, R, tw = 0) {
  shape(ctx, oval(0, 0, R, R, tw, 72), RAINBOW[0], { w: R * .15, vary: .15, mis: 0, boil: .003 });
  inside(ctx, oval(0, 0, R * .945, R * .945, 0, 64), () => {
    const N = 6, turn = 2.5, st = 30;
    for (let k = 0; k < N; k++) {
      const edge = (o) => Array.from({ length: st + 1 }, (_, i) => { const q = i / st, r = R * (1 - q) * 1.02, g = tw + (k + o) / N * TAU + turn * Math.pow(q, 1.25); return [cos(g) * r, sin(g) * r]; }), g0 = tw + k / N * TAU;
      ctx.fillStyle = RAINBOW[k]; ctx.beginPath(); edge(0).forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.lineTo(0, 0); edge(1.04).reverse().forEach((p) => ctx.lineTo(p[0], p[1])); for (let i = 6; i >= 0; i--) { const g = g0 + i / 6 * 1.04 / N * TAU; ctx.lineTo(cos(g) * R * 1.02, sin(g) * R * 1.02); } ctx.fill();
    }
    ctx.lineWidth = R * .10; ctx.strokeStyle = 'rgba(40,0,50,.20)'; ctx.beginPath(); ctx.arc(0, 0, R * .95, -2.2, .6); ctx.stroke();
  }, 0);
  line(ctx, Array.from({ length: 12 }, (_, i) => { const g = 1.75 + i / 11; return [cos(g) * R * .7, sin(g) * R * .7]; }), { w: R * .15, color: '#ffffff', taper: [.5, .5], boil: .001, vary: .1 }); dot(ctx, cos(1.42) * R * .71, sin(1.42) * R * .71, R * .07, R * .07, '#ffffff');
}
const stick = (ctx, x, y0, y1, w = .07) => { shape(ctx, rbox(x - w / 2, y0, w, y1 - y0, w * .45), C.cream, { w: .026 }); };
const rainbow = (x, x0, y0, w, h, slope = .55, band = .13) => { for (let i = -20; i < 60; i++) { const a = x0 + i * band; x.fillStyle = RAINBOW[((i % 6) + 6) % 6]; x.beginPath(); x.moveTo(a, y0); x.lineTo(a + band * 1.04, y0); x.lineTo(a + band * 1.04 + h * slope, y0 + h); x.lineTo(a + h * slope, y0 + h); x.fill(); } };

// ------------------------------------------------------------------------------------------------ icons, about 1 across, middle at (0, 0)
const I = C.ink, ico = {
  pause(ctx) { for (const s of [-1, 1]) shape(ctx, rbox(s * .17 - .085, -.28, .17, .56, .05), I, { w: .02, mis: 0 }); },
  play(ctx) { shape(ctx, spline([[-.20, .30], [-.22, 0], [-.20, -.30], [.08, -.15], [.32, 0], [.08, .15]], true, .03), I, { w: .03, mis: 0 }); },
  again(ctx) { line(ctx, Array.from({ length: 30 }, (_, i) => { const g = 1.05 + i / 29 * 5.0; return [cos(g) * .27, sin(g) * .27]; }), { w: .115, taper: [.8, .9], vary: .15 }); shape(ctx, poly([[.02, .44], [.34, .30], [.10, .07]]), I, { w: .03, mis: 0 }); },
  home(ctx) { shape(ctx, poly([[-.36, .02], [0, .36], [.36, .02], [.25, .02], [.25, -.30], [-.25, -.30], [-.25, .02]]), I, { w: .03, mis: 0 }); shape(ctx, rbox(-.075, -.29, .15, .26, .05), C.cream, { line: false, mis: 0 }); shape(ctx, poly([[-.03, .34], [.02, .52], [.24, .42], [.02, .36]]), C.verm, { w: .02 }); },
  sound(ctx, on = true) { shape(ctx, spline([[-.34, .10], [-.34, -.10], [-.18, -.12], [.04, -.30], [.07, 0], [.04, .30], [-.18, .12]], true, .03), I, { w: .03, mis: 0 }); if (on) for (const [r, w] of [[.18, .06], [.32, .065]]) line(ctx, Array.from({ length: 12 }, (_, i) => { const g = -.75 + i / 11 * 1.5; return [.08 + cos(g) * r, sin(g) * r]; }), { w, taper: [.5, .5] }); else for (const s of [-1, 1]) line(ctx, [[.17, s * .13], [.29, 0], [.41, -s * .13]], { w: .08, color: C.verm, taper: [.8, .8] }); },
  music(ctx, on = true) { for (const [x, y] of [[-.20, -.24], [.20, -.17]]) shape(ctx, oval(x, y, .125, .095, .35, 20), I, { w: .02, mis: 0 }); line(ctx, [[-.10, -.22], [-.10, .0], [-.10, .25]], { w: .055, taper: [1, 1] }); line(ctx, [[.30, -.14], [.30, .1], [.30, .34]], { w: .055, taper: [1, 1] }); shape(ctx, poly([[-.12, .16], [-.12, .29], [.32, .39], [.32, .26]]), I, { w: .02, mis: 0 }); if (!on) line(ctx, [[-.38, -.36], [0, 0], [.38, .36]], { w: .10, color: C.verm, taper: [.7, .7] }); },
  cog(ctx) { const p = []; for (let i = 0; i < 16; i++) { const g = i / 16 * TAU + .1, r = i % 2 ? .27 : .38; for (const q of [-.11, .11]) p.push([cos(g + q) * r, sin(g + q) * r]); } shape(ctx, poly(p, .04), I, { w: .03, mis: 0 }); dot(ctx, 0, 0, .13, .13, C.cream); dot(ctx, .0, 0, .055, .055, C.verm); },
  shake(ctx, on = true) { at(ctx, 0, 0, -.18, 1, () => { shape(ctx, rbox(-.16, -.28, .32, .56, .05), I, { w: .02, mis: 0 }); shape(ctx, rbox(-.11, -.18, .22, .36, .03), C.cream, { line: false, mis: 0 }); }); if (on) for (const s of [-1, 1]) for (const k of [0, 1]) line(ctx, spline([[s * (.29 + k * .1), .15 - k * .03], [s * (.33 + k * .1), 0], [s * (.29 + k * .1), -.15 + k * .03]], false, .02), { w: .045 }); },
};
/** A round token to press. */
const token = (name, o = {}) => () => { const s = o.s ?? .56; return { w: s, h: s, n: 2, seed: o.seed ?? 5, draw(ctx) { const c = s / 2; shape(ctx, oval(c + .012, c - .022, c - .035, c - .035, 0, 40), C.ink, { line: false, mis: 0 }); shape(ctx, oval(c, c, c - .045, c - .045, 0, 44), o.rim ?? C.verm, { w: .028 }); shape(ctx, oval(c, c, c - .098, c - .098, 0, 40), C.cream, { w: .016, mis: .6 }); at(ctx, c, c, 0, s * .60, () => ico[name](ctx, o.on)); } }; };

// ------------------------------------------------------------------------------------------------ what he wants
function horse(ctx) { // the magnet
  const u = (r) => Array.from({ length: 21 }, (_, i) => { const g = Math.PI + i / 20 * Math.PI; return [cos(g) * r, -.02 + sin(g) * r]; });
  const arch = [[-.34, .30], ...u(.34), [.34, .30], [.13, .30], ...u(.13).reverse(), [-.13, .30]]; shape(ctx, poly(arch, .03), '#ee2a2f', { w: .055, mis: 0 }); inside(ctx, poly(arch, .03), () => { ctx.fillStyle = '#f4f6f8'; ctx.fillRect(-.5, .13, 1, .3); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.arc(0, -.02, .28, 3.4, 4.3); ctx.arc(0, -.02, .23, 4.3, 3.4, true); ctx.fill(); }, 0);
  for (const s of [-1, 1]) { line(ctx, [[s * .13, .135], [s * .34, .135]], { w: .03, taper: [1, 1] }); line(ctx, [[s * .235, .37], [s * .235, .47]], { w: .045, color: '#ffdc1e' }); line(ctx, [[s * .36, .36], [s * .44, .43]], { w: .04, color: '#ffdc1e' }); }
}
const power = {
  magnet: horse,
  candy(ctx) { shape(ctx, poly([[-.10, -.02], [.10, -.02], [.015, -.48], [-.015, -.48]], .03), '#fff3d6', { w: .04, mis: 0 }); line(ctx, [[-.05, -.16], [.06, -.10]], { w: .02 }); const p = Array.from({ length: 11 }, (_, i) => { const g = i / 11 * TAU, r = i % 2 ? .355 : .30; return [cos(g) * r * 1.05, .15 + sin(g) * r * .92]; }); shape(ctx, spline(p, true, .02), '#ff7ac6', { w: .055, mis: 0 }); line(ctx, Array.from({ length: 34 }, (_, i) => { const q = i / 33, g = .6 + q * 8.5, r = .27 * (1 - q * .85); return [cos(g) * r, .15 + sin(g) * r * .85]; }), { w: .055, color: '#ffc2e6', taper: [.3, .3] }); dot(ctx, -.14, .30, .07, .04, '#ffffff', .6); },
  balloons(ctx) { for (const [x, y, c, l] of [[-.20, .12, '#1c86ee', '#9fd0ff'], [.21, .10, '#35c046', '#a9eab3'], [.0, .24, '#ffdc1e', '#fff6b8']]) { line(ctx, spline([[x, y - .2], [x * .5, -.2], [0, -.48]], false, .03), { w: .022, taper: [1, 1] }); shape(ctx, oval(x, y, .17, .205, 0, 30), c, { w: .045, mis: 0 }); dot(ctx, x - .06, y + .08, .035, .055, l, -.4); } },
  double(ctx) { shape(ctx, oval(0, 0, .40, .40, 0, 40), '#8b3ed6', { w: .055, mis: 0 }); shape(ctx, oval(0, 0, .32, .32, 0, 40), '#a65ce8', { line: false, mis: 0 }); write(ctx, 'x2', -.26, -.16, .36, C.ink, { fat: 1.9, bounce: .02 }); write(ctx, 'x2', -.26, -.16, .36, '#ffdc1e', { fat: 1.05, bounce: .02 }); },
  bumper(ctx) { shape(ctx, spline([[-.42, -.18], [-.44, .0], [-.30, .13], [0, .17], [.30, .13], [.44, .0], [.42, -.18], [0, -.25]], true, .03), '#ff8a14', { w: .055, mis: 0 }); shape(ctx, spline([[-.46, -.16], [-.45, -.28], [0, -.36], [.45, -.28], [.46, -.16], [0, -.23]], true, .03), '#39424a', { w: .035, mis: 0 }); shape(ctx, spline([[-.19, .12], [-.17, .30], [0, .33], [.17, .30], [.19, .12], [0, .15]], true, .03), '#1c86ee', { w: .04, mis: 0 }); line(ctx, [[.20, .10], [.22, .30], [.23, .46]], { w: .035 }); dot(ctx, .23, .47, .045, .045, '#ee2a2f'); for (const s of [-1, 1]) shape(ctx, oval(s * .27, -.07, .055, .055, 0, 14), '#fff6b8', { w: .025, mis: 0 }); },
};
/** The very things he picks up, off the cast's own sheets, once those are here. get(kind) -> { image, cw, ch } or nothing. */
export function pickups(get) { for (const k in power) { const mine = power[k]; power[k] = (ctx) => { const q = get(k); if (!q) return mine(ctx); const s = 1.06 / Math.max(q.cw, q.ch); ctx.save(); ctx.scale(1, -1); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(q.image, 0, 0, q.cw, q.ch, -q.cw * s / 2, -q.ch * s / 2, q.cw * s, q.ch * s); ctx.restore(); }; } }
/** A power-up, ringed with bulbs that go out one after the other. left: how many of the 12 still burn. */
const charm = (kind, left = 12) => () => ({ w: .76, h: .76, n: 1, draw(ctx) { shape(ctx, oval(.38, .38, .335, .335, 0, 44), C.night, { w: .03 }); for (let i = 0; i < 12; i++) { const g = Math.PI / 2 - i / 12 * TAU; bulb(ctx, .38 + cos(g) * .312, .38 + sin(g) * .312, .036, i < left); } }, pop(ctx) { at(ctx, .38, .38, 0, .54, () => power[kind](ctx)); } });
/** The bumper cars in his pocket: full ones and empty places. */
const pocket = (n = 1) => () => ({ w: 1.02, h: .54, n: 1, draw() {}, pop(ctx) { for (let i = n - 1; i >= 0; i--) at(ctx, .24 + i * .26, .27, i * -.03, .46, () => power.bumper(ctx)); } });

// ------------------------------------------------------------------------------------------------ boards and cloths
/** A cloth on two pegs, or held up on two poles. */
const napkin = (text, o = {}) => () => {
  const size = o.size ?? .27, r = rows(text, (o.most ?? 2.9) / size), lead = size * 1.42, tw = Math.max(...r.map((q) => measure(q, size))), w = tw + .62, h = lead * r.length + (o.poles ? .30 : .34), up = o.up ?? .34, low = o.low ?? 0;
  return { w: w + .24, h: h + up + low, n: 2, seed: o.seed ?? 3, draw(ctx) {
    const x = .12, y = low; if (o.poles) for (const s of [.34, w - .10]) shape(ctx, rbox(s - .03, -.3, .075, h + low + .42, .03), C.coral, { w: .024 }); else for (const s of [.40, w - .16]) rope(ctx, s, y + h - .08, y + h + up + .1, .035, s);
    const p = cloth(x, y + .03, w, h - .05, .035, o.seed ?? 3); ctx.save(); ctx.translate(.025, -.035); shape(ctx, p, C.ink, { line: false, mis: 0 }); ctx.restore(); shape(ctx, p, C.cream, { w: .032 });
    inside(ctx, p, () => { for (const [a, b, c] of [[.075, .028, C.verm], [.125, .014, C.coral]]) for (const s of [0, 1]) line(ctx, spline([[x - .1, s ? y + h - a : y + a + .01], [x + w / 2, (s ? y + h - a : y + a + .01) - .035], [x + w + .1, s ? y + h - a : y + a + .01]], false, .06), { w: b, color: c, taper: [1, 1], vary: .2 }); });
    r.forEach((q, i) => centre(ctx, q, x + w / 2, y + h / 2 - .02 + ((r.length - 1) / 2 - i) * lead - size * .42, size, C.ink, { seed: 7 + i, bounce: .06 }));
    if (!o.poles) for (const s of [.40, w - .16]) shape(ctx, rbox(s - .035, y + h - .14, .07, .20, .025), C.coral, { w: .02 }); else for (const s of [.34, w - .10]) shape(ctx, oval(s + .008, y + h - .04, .035, .035, 0, 12), C.bone, { w: .016 });
  } };
};
/** A painted board on ropes, bolts in its corners. sub: a smaller line under the first. */
const board = (text, sub = '', o = {}) => () => {
  const size = o.size ?? .40, r = rows(text, (o.most ?? 2.75) / size), lead = size * 1.4, ss = .185, tw = Math.max(...r.map((q) => measure(q, size)), sub ? measure(sub, ss) : 0), w = tw + .66, h = lead * r.length + (sub ? .30 : 0) + .30, up = o.up ?? .5;
  return { w: w + .1, h: h + up + .06, n: 2, seed: o.seed ?? 4, draw(ctx) {
    const x = .04, y = .06, face = o.face ?? C.verm, dark = o.dark ?? C.brick; for (const s of [x + w * .16, x + w * .84]) rope(ctx, s, y + h - .06, y + h + up + .1, .045, s); shape(ctx, rbox(x + .03, y - .045, w, h, .07), C.ink, { line: false, mis: 0 });
    const p = rbox(x, y, w, h, .07); shape(ctx, p, face, { w: .036 }); inside(ctx, p, () => { ctx.fillStyle = dark; ctx.fillRect(x, y, w, .07); grainOf(ctx, x, y, w, h, 2 + r.length, dark); }); const q = rbox(x + .085, y + .095, w - .17, h - .18, .04); shape(ctx, q, null, { w: .022, color: C.cream, vary: .2 });
    for (const a of [x + .085, x + w - .085]) for (const b of [y + .095, y + h - .085]) bolt(ctx, a, b, .036);
    const top = y + h - .15 - lead / 2; r.forEach((t, i) => { const yy = top - i * lead - size * .5; centre(ctx, t, x + w / 2 + .02, yy - .028, size, C.ink, { seed: 3 + i, fat: 1.12 }); centre(ctx, t, x + w / 2, yy, size, C.cream, { seed: 3 + i, fat: 1.05 }); }); if (sub) centre(ctx, sub, x + w / 2, y + .19, ss, C.bone, { seed: 9, bounce: .03 });
  } };
};
export const CLOCK = .84;
/** The clock of the run: a little board on ropes, a paper face, a plate for the tickets below. */
const clock = () => ({ k: CLOCK, w: 2.06, h: 1.30, n: 2, seed: 8, draw(ctx) {
  for (const s of [.36, 1.70]) rope(ctx, s, .98, 1.4, .04, s); for (const s of [.80, 1.26]) line(ctx, [[s, .30], [s, .46]], { w: .025, taper: [1, 1] });
  shape(ctx, rbox(.08, .385, 1.95, .66, .09), C.ink, { line: false, mis: 0 }); const p = rbox(.05, .42, 1.95, .66, .09); shape(ctx, p, C.verm, { w: .034 }); shape(ctx, rbox(.125, .495, 1.80, .51, .05), C.cream, { w: .02 }); for (const x of [.088, 1.962]) for (const y of [.50, 1.0]) bolt(ctx, x, y, .026);
  shape(ctx, rbox(.63, .035, .83, .30, .06), C.ink, { line: false, mis: 0 }); shape(ctx, rbox(.61, .06, .83, .30, .06), C.deep, { w: .026 });
}, });
const stubPath = (x, y, w, h) => { const p = []; const n = 5; for (let i = 0; i <= n; i++) p.push([x + (i % 2 ? .035 : 0), y + h * i / n]); for (let i = 0; i <= n; i++) p.push([x + w - (i % 2 ? .035 : 0), y + h - h * i / n]); return poly(p, .04); };
/** A small dark label. */
const label = (text, o = {}) => () => { const size = o.size ?? .20, w = measure(text, size) + .42, h = size + .26; return { w: w + .06, h: h + .05, n: 1, seed: 7, draw(ctx) { shape(ctx, rbox(.045, .02, w, h, .09), C.ink, { line: false, mis: 0 }); shape(ctx, rbox(.03, .04, w, h, .09), C.deep, { w: .026 }); centre(ctx, text, .03 + w / 2, .04 + h / 2 - size * .48, size, C.cream, { seed: 5, bounce: .03 }); } }; };
const stub = () => ({ k: CLOCK, w: .34, h: .24, n: 1, draw(ctx) { at(ctx, .17, .12, .16, 1, () => { shape(ctx, stubPath(-.135, -.075, .27, .15), C.coral, { w: .022 }); shape(ctx, rbox(-.075, -.045, .15, .09, .015), C.cream, { line: false }); }); } });
/** The big button: a ticket for one more go. */
const pass = (text, o = {}) => () => { const w = o.w ?? 2.3, h = o.h ?? 1.0, size = o.size ?? .56; return { w, h, n: 3, seed: 6, draw(ctx) {
  const edge = (x, y, W, H) => { const p = [], n = 7; for (let i = 0; i < n; i++) { p.push([x, y + H * i / n], [x, y + H * (i + .28) / n], [x + .055, y + H * (i + .5) / n], [x, y + H * (i + .72) / n]); } p.push([x, y + H], [x + W, y + H]); for (let i = n - 1; i >= 0; i--) p.push([x + W, y + H * (i + .72) / n], [x + W - .055, y + H * (i + .5) / n], [x + W, y + H * (i + .28) / n], [x + W, y + H * i / n]); return poly(p, .05); };
  shape(ctx, edge(.08, .04, w - .13, h - .12), C.ink, { line: false, mis: 0 }); const p = edge(.05, .09, w - .13, h - .13); shape(ctx, p, C.verm, { w: .042 }); inside(ctx, p, () => { ctx.fillStyle = C.brick; ctx.fillRect(0, 0, w, .19); ctx.fillStyle = C.coral; ctx.fillRect(0, h - .10, w, .04); });
  shape(ctx, rbox(.19, .175, w - .41, h - .30, .06), null, { w: .022, color: C.cream }); cut(ctx, text, w / 2 - .01, (h + .05) / 2 - size * .5 + .015, size, { seed: 5, deep: .09, edge: .5, side: C.brick });
} }; };
const plate = (text, o = {}) => () => { const w = o.w ?? 2.5, h = .56, size = Math.min(.25, (w - (o.icon ? .84 : .3) - (o.on != null ? .55 : 0)) / measure(text, 1)); return { w, h, n: 1, seed: o.seed ?? 5, draw(ctx) { shape(ctx, rbox(.05, .02, w - .08, h - .08, .1), C.ink, { line: false, mis: 0 }); shape(ctx, rbox(.03, .055, w - .08, h - .09, .1), o.face ?? C.teal, { w: .03 }); shape(ctx, rbox(.085, .11, w - .19, h - .20, .06), null, { w: .014, color: C.cream }); if (o.icon) at(ctx, .36, h / 2 + .01, 0, .36, () => { dot(ctx, 0, 0, .56, .56, C.ink); dot(ctx, 0, 0, .50, .50, C.cream); ico[o.icon](ctx, o.on); }); const tx = o.icon ? .66 : w / 2; (o.icon ? write : centre)(ctx, text, tx, h / 2 + .01 - size * .5, size, C.cream, { seed: 4, bounce: .03 }); if (o.on != null) { const x = w - .60; shape(ctx, rbox(x, h / 2 - .075, .42, .18, .085), o.on ? C.coral : C.night, { w: .02 }); shape(ctx, oval(x + (o.on ? .33 : .09), h / 2 + .015, .105, .105, 0, 20), C.cream, { w: .022 }); } } }; };
const line2 = () => ({ w: .16, h: 3.4, n: 1, draw(ctx) { rope(ctx, .08, -.1, 3.6, .045, 3); } });
/** The cloth behind the choices. */
const sheetOf = (title, o = {}) => () => { const w = 3.2, h = o.h ?? 4.2, up = .5; return { w: w + .2, h: h + up, n: 2, seed: 11, draw(ctx) {
  for (const s of [.5, w - .3]) rope(ctx, s, h - .1, h + up + .1, .045, s); const p = cloth(.08, .06, w, h - .1, .05, 5); ctx.save(); ctx.translate(.035, -.045); shape(ctx, p, C.ink, { line: false, mis: 0 }); ctx.restore(); shape(ctx, p, C.cream, { w: .038 });
  inside(ctx, p, () => { for (const [a, b, c] of [[.10, .036, C.verm], [.17, .016, C.coral]]) { for (const s of [0, 1]) line(ctx, spline([[-.1, s ? h - a - .03 : a + .06], [w / 2, (s ? h - a - .03 : a + .06) - .05], [w + .3, s ? h - a - .03 : a + .06]], false, .08), { w: b, color: c, taper: [1, 1], vary: .2 }); for (const s of [0, 1]) line(ctx, poly([[s ? w + .08 - a : .08 + a, 0], [s ? w + .08 - a : .08 + a, h]], .1).slice(0, Math.ceil(h / .1)), { w: b, color: c, taper: [1, 1], vary: .2 }); } });
  for (const s of [.5, w - .3]) shape(ctx, rbox(s - .045, h - .15, .09, .25, .03), C.coral, { w: .024 }); const ts = Math.min(.42, 2.45 / measure(title, 1)); centre(ctx, title, w / 2 + .08, h - .38 - ts, ts, C.verm, { seed: 3, fat: 1.1 });
} }; };

// ------------------------------------------------------------------------------------------------ the sign over the gate
const SIGN = { w: 3.78, h: 3.42 }, signPath = () => { const x0 = .16, x1 = 3.62, y0 = .16, y1 = 2.36, mid = 1.89; const p = [[x0 + .10, y0], [mid, y0 - .03], [x1 - .10, y0], [x1, y0 + .10], [x1, y1 - .12]]; for (let i = 0; i <= 14; i++) { const g = i / 14 * Math.PI; p.push([mid + cos(g) * 1.36, y1 + .02 + Math.pow(sin(g), .8) * .52]); } p.push([x0, y1 - .12], [x0, y0 + .10]); return poly(p, .05); };
const shrink = (pts, d) => { const n = pts.length; let ar = 0; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; ar += a[0] * b[1] - b[0] * a[1]; } const s = ar > 0 ? 1 : -1; return pts.map((q, i) => { const a = pts[(i - 2 + n) % n], b = pts[(i + 2) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [q[0] - dy / l * s * d, q[1] + dx / l * s * d]; }); };
const sign = () => ({ ...SIGN, n: 3, seed: 2, boil: .008, draw(ctx) {
  for (const s of [.78, 3.0]) rope(ctx, s, 2.55, 3.6, .07, s); const out = signPath(), inn = shrink(out, .21); ctx.save(); ctx.translate(.05, -.075); shape(ctx, out, C.ink, { line: false, mis: 0 }); ctx.restore();
  shape(ctx, out, C.verm, { w: .05 }); inside(ctx, out, () => { ctx.fillStyle = C.brick; ctx.fillRect(0, 0, 4, .24); line(ctx, shrink(out, .045), { w: .02, color: C.coral, taper: [1, 1] }); }); shape(ctx, inn, C.deep, { w: .034 });
  inside(ctx, inn, () => { for (let i = 0; i < 26; i += 2) { const a = i / 26 * TAU + .06, b = (i + 1) / 26 * TAU + .06; ctx.fillStyle = C.teal; ctx.beginPath(); ctx.moveTo(1.89, 1.35); ctx.lineTo(1.89 + cos(a) * 4, 1.35 + sin(a) * 4); ctx.lineTo(1.89 + cos(b) * 4, 1.35 + sin(b) * 4); ctx.fill(); } const g = ctx.createRadialGradient(1.89, 1.3, .3, 1.89, 1.3, 2); g.addColorStop(0, 'rgba(13,43,47,0)'); g.addColorStop(1, 'rgba(13,43,47,.75)'); ctx.fillStyle = g; ctx.fillRect(0, 0, 4, 3.4); });
  centre(ctx, 'the park closes in', 1.89, 2.485, .165, C.bone, { seed: 5, bounce: .03 });
  cut(ctx, 'FIVE', 1.89, 1.72, .62, { seed: 3, track: .14, side: C.verm }); cut(ctx, 'MINUTES', 1.89, .43, .56, { seed: 12, track: .08, side: C.verm });
} });
const signLights = () => ({ ...SIGN, n: 3, seed: 2, boil: .002, draw(ctx, k) { along(shrink(signPath(), .108), .235).forEach(([x, y], i) => bulb(ctx, x, y, .062, (i + k) % 3 !== 0)); } });
/** What he has added to it. */
const signMore = () => ({ w: 3.78, h: 1.6, n: 3, seed: 4, boil: .012, draw() {}, pop(ctx) { const go = (x, fat, col) => { at(x, 1.98, .46, .075, 1, () => { centre(x, 'MORE', 0, 0, .60, col, { seed: 21, bounce: .10, fat, track: .13 }); line(x, [[-1.42, -.14], [-1.33, .02], [-1.24, .18], [-1.13, .02], [-1.04, -.16]], { w: .10 * fat, color: col, taper: [.9, .9] }); }); }; go(ctx, 2.15, C.ink); go(ctx, 1.62, '#fffaf0'); masked(ctx, (x) => go(x, 1.12, '#fff'), (x) => rainbow(x, -1.46, -.2, 5, 2, .5, .27)); } });

// ------------------------------------------------------------------------------------------------ learning to run
const glove = (ctx) => { // one finger, pointing up
  const p = spline([[-.10, -.42], [-.20, -.18], [-.30, -.02], [-.33, .10], [-.24, .13], [-.13, .02], [-.12, .20], [-.11, .44], [-.03, .52], [.05, .44], [.05, .18], [.12, .20], [.17, .13], [.23, .14], [.27, .06], [.31, .02], [.30, -.12], [.24, -.28], [.20, -.42]], true, .02); shape(ctx, p, C.cream, { w: .042 }); for (const [x, y] of [[.05, .15], [.16, .10], [.255, .03]]) line(ctx, [[x, y], [x + .004, y - .12]], { w: .022, taper: [1, .3] }); shape(ctx, rbox(-.17, -.56, .40, .16, .05), C.verm, { w: .034 }); };
const swipe = (dir) => () => ({ w: 1.5, h: 1.5, n: 2, seed: 3, draw(ctx) { at(ctx, .75, .75, { up: 0, left: Math.PI / 2, down: Math.PI, right: -Math.PI / 2 }[dir] ?? 0, 1, () => { const p = poly([[-.15, -.55], [-.15, .12], [-.36, .10], [0, .60], [.36, .10], [.15, .12], [.15, -.55]], .05); ctx.save(); ctx.translate(.03, -.04); shape(ctx, p, C.ink, { line: false, mis: 0 }); ctx.restore(); shape(ctx, p, C.verm, { w: .042 }); line(ctx, [[-.07, -.46], [-.07, .16]], { w: .035, color: C.coral, taper: [.4, .4] }); }); } });
const key = (t, o = {}) => () => { const w = o.w ?? .74; return { w, h: .78, n: 2, seed: 3, draw(ctx) { shape(ctx, rbox(.04, .03, w - .08, .66, .12), C.brick, { w: .036 }); shape(ctx, rbox(.075, .15, w - .15, .56, .09), C.cream, { w: .024 }); at(ctx, w / 2, .43, { left: Math.PI / 2, down: Math.PI, right: -Math.PI / 2 }[t] ?? 0, 1, () => { if (['left', 'right', 'up', 'down'].includes(t)) shape(ctx, poly([[-.055, -.17], [-.055, .02], [-.16, .02], [0, .19], [.16, .02], [.055, .02], [.055, -.17]], .03), C.ink, { w: .012, mis: 0 }); else centre(ctx, t, 0, -.11, .22, C.ink, { bounce: .02 }); }); } }; };

/** One thing to learn: a board with an arrow (or a key) and a word. */
const lesson = (k, word, keyed) => () => { const size = word.length > 6 ? .30 : .44, tw = measure(word, size), pw = keyed ? (k === 'car' ? 1.5 : .8) : k === 'car' ? .9 : 1.2, w = tw + pw + .62, h = 1.14; return { w: w + .1, h: h + .56, n: 2, seed: 4, draw(ctx) {
  const x = .04, y = .06; for (const s of [x + w * .14, x + w * .86]) rope(ctx, s, y + h - .06, y + h + .6, .045, s); shape(ctx, rbox(x + .03, y - .045, w, h, .09), C.ink, { line: false, mis: 0 }); shape(ctx, rbox(x, y, w, h, .09), C.deep, { w: .036 }); shape(ctx, rbox(x + .08, y + .09, w - .16, h - .17, .05), null, { w: .022, color: C.cream });
  const cx = x + .20 + pw / 2, cy = y + h / 2; if (keyed) at(ctx, cx - (k === 'car' ? .75 : .37), cy - .38, 0, 1, () => key(k === 'car' ? 'Space' : k, { w: k === 'car' ? 1.5 : .74 })().draw(ctx, 0)); else if (k !== 'car') at(ctx, cx, cy, { up: 0, left: Math.PI / 2, down: Math.PI, right: -Math.PI / 2 }[k], .68, () => { shape(ctx, poly([[-.15, -.55], [-.15, .12], [-.36, .10], [0, .60], [.36, .10], [.15, .12], [.15, -.55]], .05), C.verm, { w: .042 }); line(ctx, [[-.07, -.46], [-.07, .16]], { w: .035, color: C.coral, taper: [.4, .4] }); });
  cut(ctx, word, x + pw + .32 + tw / 2, cy - size * .47, size, { seed: 5, side: C.verm, deep: .08, edge: .45 });
} }; };

// ------------------------------------------------------------------------------------------------ waiting, turning, icons
/** The loading lollipop. gone: 0 a whole sweet, 1 the bare stick. */
const lick = (gone = 0) => () => ({ w: 1.9, h: 2.5, n: 1, seed: 3, draw(ctx) { stick(ctx, .95, .10, 1.62, .10); }, pop(ctx) { if (gone >= 1) return; const R = .72, cx = .95, cy = 1.62, y1 = cy + R - gone * R * 2; // each lick takes a round bite off the top
  const t = document.createElement('canvas'); t.width = ctx.canvas.width; t.height = ctx.canvas.height; const x = t.getContext('2d'); x.setTransform(ctx.getTransform()); at(x, cx, cy, 0, 1, () => sweet(x, R, .3));
  if (gone > 0) { const n = 5, bites = Array.from({ length: n }, (_, i) => [cx + (i - (n - 1) / 2) * .36 + .05, y1 + .22 + (i % 2 ? .05 : -.02)]); x.globalCompositeOperation = 'source-atop'; x.fillStyle = C.ink; for (const [a, b] of bites) { x.beginPath(); x.arc(a, b, .30, 0, 7); x.fill(); } x.globalCompositeOperation = 'destination-out'; for (const [a, b] of bites) { x.beginPath(); x.arc(a, b, .235, 0, 7); x.fill(); } x.fillRect(-1, y1 + .2, 4, 3); }
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(t, 0, 0); ctx.restore(); } });
const turn = () => ({ w: 3.4, h: 2.4, n: 3, seed: 5, draw(ctx, i) { const wig = [0, .05, -.03][i]; at(ctx, .92, .72, 0, 1, () => { shape(ctx, rbox(-.81, -.51, 1.66, .98, .16), C.ink, { line: false, mis: 0 }); shape(ctx, rbox(-.85, -.47, 1.7, .96, .16), C.brick, { w: .045 }); shape(ctx, rbox(-.67, -.36, 1.34, .74, .05), C.sea, { w: .028 }); for (const q of [-.15, .13]) line(ctx, spline([[.14, q - .07], [.07, q], [.14, q + .07]], false, .02), { w: .03 }); line(ctx, spline([[-.09, -.09], [-.15, 0], [-.09, .09]], false, .02), { w: .03 }); }); at(ctx, 2.35, 1.18, wig, 1, () => { shape(ctx, rbox(-.46, -.84, .98, 1.72, .16), C.ink, { line: false, mis: 0 }); shape(ctx, rbox(-.50, -.80, 1.0, 1.7, .16), C.verm, { w: .045 }); shape(ctx, rbox(-.39, -.62, .78, 1.34, .05), C.cream, { w: .028 }); for (const s of [-1, 1]) { shape(ctx, oval(s * .13, .22, .06, .10, 0, 20), C.cream, { w: .024 }); dot(ctx, s * .12, .20, .03, .05, C.ink); dot(ctx, s * .24, .02, .06, .04, C.coral); } line(ctx, spline([[-.16, -.02], [0, -.13], [.16, -.02]], false, .02), { w: .035 }); }); line(ctx, spline([[.86, 1.42], [1.02, 1.92], [1.46, 2.06]], false, .03), { w: .07, color: C.cream, taper: [.4, 1] }); shape(ctx, poly([[1.42, 2.22], [1.74, 2.05], [1.44, 1.90]], .04), C.cream, { w: .026 }); } });
/** The picture on the home screen. pad: how much of the edge a round mask may take. */
const badge = (pad = 0, bare = false) => () => ({ w: 5.12, h: 5.12, n: 1, seed: 3, rough: .5, draw(ctx) {
  const c = 2.56; if (!bare) { ctx.fillStyle = C.deep; ctx.fillRect(0, 0, 6, 6); for (let i = 0; i < 20; i += 2) { const a = i / 20 * TAU + .1, b = (i + 1) / 20 * TAU + .1; ctx.fillStyle = C.teal; ctx.beginPath(); ctx.moveTo(c, 3); ctx.lineTo(c + cos(a) * 9, 3 + sin(a) * 9); ctx.lineTo(c + cos(b) * 9, 3 + sin(b) * 9); ctx.fill(); } }
  at(ctx, c, c, 0, 1 - pad, () => { at(ctx, .12, .5, -.20, 1, () => { shape(ctx, rbox(-.17, -3.9, .34, 3.4, .1), C.cream, { w: .11 }); line(ctx, [[.07, -3], [.07, -1.8]], { w: .06, color: C.bone }); }); at(ctx, -.35, -1.86, -.2, 3.1, () => { hose(ctx, [[-.05, -.8], [-.04, -.4], [0, -.08]], .34, C.peach, .04, 5); shape(ctx, spline([[-.20, -.13], [0, -.20], [.20, -.13], [.225, .02], [.17, .17], [0, .20], [-.17, .17], [-.225, 0]], true, .02), C.peach, { w: .04 }); for (const q of [-.075, .04]) line(ctx, [[.03, q], [.21, q + .01]], { w: .028, taper: [.3, 1] }); }); });
}, pop(ctx) { at(ctx, 2.56, 2.56, 0, 1 - pad, () => at(ctx, .22, .62, 0, 1, () => sweet(ctx, bare ? 1.75 : 1.6, .3))); } });

export const ART = {
  sign, signLights, signMore, run: pass('RUN!'), more: pass('ONE MORE?', { w: 3.0, h: 1.0, size: .43 }), clock, stub, pocket1: pocket(1), pocket3: pocket(3),
  pause: token('pause', { s: .6 }), sound: token('sound', { on: true }), quiet: token('sound', { on: false }), cog: token('cog'), home: token('home'),
  magnet: charm('magnet'), candy: charm('candy', 9), balloons: charm('balloons', 6), double: charm('double', 3), bumper: charm('bumper', 1),
  ride: board('THE TUNNEL OF LOVE'), five: board('FIVE MORE MINUTES!', 'that is +10:00 so far', { face: C.teal, dark: C.deep }), says: napkin('We said FIVE minutes!', { poles: true, low: .3 }), says2: napkin('I am not even tired. I am VERY tired.', { poles: true, low: .3 }),
  up: swipe('up'), left: swipe('left'), glove: () => ({ w: .8, h: 1.2, n: 2, draw(ctx) { at(ctx, .38, .60, 0, 1, () => glove(ctx)); } }), keyUp: key('up'), keySpace: key('Space', { w: 1.5 }),
  panel: sheetOf('HOLD ON!'), plateGo: plate('CARRY ON', { icon: 'play', w: 2.6, face: C.verm }), plateSound: plate('SOUND', { icon: 'sound', on: true, w: 2.6 }), plateMusic: plate('MUSIC', { icon: 'music', on: false, w: 2.6 }), plateShake: plate('SHAKING', { icon: 'shake', on: true, w: 2.6 }),
  jump: lesson('up', 'JUMP!'), key: lesson('car', 'BUMPER CAR!', true), lick0: lick(0), lick4: lick(.4), lick8: lick(.8), turn, badge: badge(0),
};
export { bulb, along, badge, board, C, charm, clamp, dot, at, glove, ico, key, label, line2, lesson, lick, napkin, pass, plate, pocket, power, rope, sheetOf, shrink, sign, signLights, signMore, stick, stub, swipe, token, turn, clock, centre, write, cut, measure, box, grainOf, cloth, bolt };
