// Round the picture on a wide screen: the front of the show at night, lights down. One still drawing, painted when the window has settled.
import { C, inside, line, oval, poly, rng, shape, spline } from '../ink.js';
import { Cel, env, hands, print } from './cel.js';
import * as A from './art.js';
import { rbox } from './art.js';

const NIGHT = { a: [0.03, 0.36, 0.44], b: [0.72, 0.13, 0.08] };
let last = '', timer = 0;
export function surround(cv, W, H, w, h, app) {
  const boxed = W - w > 16 || H - h > 16, key = [W, H, w, h].join(); cv.style.display = boxed ? 'block' : 'none'; if (!boxed || key === last) return; clearTimeout(timer); timer = setTimeout(() => { last = key; draw(cv, W, H, w, h, app); }, cv.width > 2 ? 160 : 0);
}
function draw(cv, W, H, w, h) {
  const d = Math.min(1.5, devicePixelRatio || 1), raw = document.createElement('canvas'); raw.width = Math.round(W * d); raw.height = Math.round(H * d); const ctx = raw.getContext('2d', { willReadFrequently: true }), u = Math.max(h, 420) / 10.8, p = u * d, X = W / u, Y = H / u, fw = w / u, fh = h / u, x0 = (X - fw) / 2, x1 = x0 + fw, y0 = (Y - fh) / 2, y1 = y0 + fh, side = x0, r = rng(5);
  hands({ boil: 0.012 }, 0); ctx.setTransform(p, 0, 0, -p, 0, raw.height);
  // boards of the front, going up into the dark
  ctx.fillStyle = C.deep; ctx.fillRect(0, 0, X, Y); const bw = .92; for (let x = X / 2 - Math.ceil(X / 2 / bw) * bw, i = 0; x < X; x += bw, i++) { if (i % 2) { ctx.fillStyle = 'rgba(47,122,116,.32)'; ctx.fillRect(x, 0, bw, Y); } line(ctx, Array.from({ length: 14 }, (_, k) => [x + .01 * Math.sin(k), Y * k / 13]), { w: .035, taper: [1, 1], seed: i }); for (let k = 0; k < 3; k++) { const y = r() * Y; line(ctx, [[x + .2 + r() * .4, y], [x + .25 + r() * .4, y + .5], [x + .22 + r() * .4, y + 1.1]], { w: .018, taper: [.1, .1], color: C.night, seed: i + k }); } }
  // curtains either side of the picture
  const cur = Math.min(1.25, side * .55); for (const s of [-1, 1]) { const e = s < 0 ? x0 : x1, q = poly([[e, -.2], [e + s * cur, -.2], [e + s * cur * .82, Y * .3], [e + s * cur * .74, Y * .62], [e + s * cur * 1.25, Y + .2], [e, Y + .2]], .1); shape(ctx, q, C.brick, { w: .06 }); inside(ctx, q, () => { for (let i = 0; i < 6; i++) { const t = (i + .5) / 6, m = e + s * cur * t; line(ctx, spline([[m * 1 + s * .16 * t, Y + .1], [m - s * .22 * t, Y * .62], [m - s * .14 * t, Y * .3], [m, -.1]], false, .1), { w: i % 2 ? .10 : .05, color: i % 2 ? C.verm : C.umber, taper: [.6, .6], seed: i }); } }); if (cur > .5) { shape(ctx, spline([[e, Y * .585], [e + s * cur * .8, Y * .60], [e + s * cur * .86, Y * .635], [e, Y * .625]], true, .05), C.bone, { w: .04 }); } }
  // the frame that the picture hangs in
  const m = .20, out = rbox(x0 - m, y0 - m, fw + 2 * m, fh + 2 * m, .4); shape(ctx, out, C.verm, { w: .06 }); shape(ctx, rbox(x0 - .03, y0 - .03, fw + .06, fh + .06, .34), C.ink, { w: .03 }); if (side > .5) A.along(out.map(([x, y]) => [x + (x < X / 2 ? .1 : -.1), y]), .52).forEach(([x, y], i) => { if (y > .1 && y < Y - .1) A.bulb(ctx, x, y, .062, i % 5 === 0); });
  // two boards, if there is room for them
  const bwid = 3.7, room = side - cur - .35, k = Math.min(1.12, room / bwid);
  if (k > .5) for (const s of [-1, 1]) {
    const cx = s < 0 ? (side - cur) / 2 : X - (side - cur) / 2, bh = 5.2; ctx.save(); ctx.translate(cx, Y * .50); ctx.scale(k, k); const a = rbox(-bwid / 2, -bh / 2, bwid, bh, .12); for (const q of [-1.2, 1.2]) A.rope(ctx, q, bh / 2 - .1, Y / k, .06, q); ctx.save(); ctx.translate(.06, -.08); shape(ctx, a, C.ink, { line: false }); ctx.restore(); shape(ctx, a, s < 0 ? C.brick : C.teal, { w: .05 }); shape(ctx, rbox(-bwid / 2 + .15, -bh / 2 + .16, bwid - .3, bh - .31, .07), null, { w: .028, color: C.bone }); for (const i of [-1, 1]) for (const j of [-1, 1]) A.bolt(ctx, i * (bwid / 2 - .15), j * (bh / 2 - .155), .05);
    if (s < 0) { A.centre(ctx, 'PARK RULES', 0, 1.70, .44, C.cream, { seed: 3 }); const L = ['No running.', 'No shouting.', 'No sweets', 'before dinner.', 'Leave when you', 'are told to.']; L.forEach((t, i) => A.centre(ctx, t, 0, [1.0, .42, -.16, -.54, -1.12, -1.50][i], .27, C.bone, { seed: 5 + i })); line(ctx, spline([[-.98, 1.10], [-.3, 1.18], [.2, 1.08], [1.0, 1.2]], false, .05), { w: .07, color: C.coral, taper: [.5, .3] }); line(ctx, spline([[1.02, 1.12], [.3, 1.02], [-.4, 1.12], [-.9, 1.02]], false, .05), { w: .05, color: C.coral, taper: [.4, .3] }); A.centre(ctx, '- the management', .42, -2.12, .19, C.bone, { seed: 9 }); }
    else { A.centre(ctx, 'HOW TO RUN', 0, 1.70, .42, C.cream, { seed: 3 }); const row = (y, keys, t) => { let x = -1.50; for (const [n, wd] of keys) { const a = A.key(n, { w: wd })(); ctx.save(); ctx.translate(x, y - .36); a.draw(ctx, 0); ctx.restore(); x += wd - .02; } A.write(ctx, t, Math.max(x + .14, .12), y - .06, .26, C.cream, { seed: y * 9 | 0 }); }; row(1.02, [['left', .74], ['right', .74]], 'dodge'); row(.18, [['up', .74]], 'jump'); row(-.66, [['down', .74]], 'roll'); row(-1.50, [['Space', 1.5]], 'bumper'); A.centre(ctx, 'P: wait a bit    M: hush', 0, -2.2, .18, C.bone, { seed: 9 }); }
    ctx.restore();
  }
  // the fringe of the roof, and the backs of a few heads who have come to watch
  const n = Math.ceil(X / .62), fr = (y, hh, a, b) => { for (let i = -1; i <= n; i++) { const x = X / 2 + (i - n / 2) * .62, q = spline([[x, Y + .3], [x + .01, y + hh * .4], [x + .14, y + .06], [x + .31, y], [x + .48, y + .06], [x + .61, y + hh * .4], [x + .62, Y + .3]], false, .05); shape(ctx, q, i % 2 ? a : b, { w: .045 }); } }; if (side > .3) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, x0 - m, Y); ctx.rect(x1 + m, 0, X, Y); ctx.clip(); fr(Y - .62, .8, C.verm, C.bone); ctx.restore(); }
  if (room > .8) for (const s of [-1, 1]) for (let i = 0; i < Math.ceil((side - .3) / .98); i++) { const x = s < 0 ? x0 - .75 - i * .98 : x1 + .75 + i * .98, b = r() * .22, t = r(), col = i % 3 ? C.umber : C.night; shape(ctx, spline([[x - .52, -.3], [x - .44, .30 + b], [x, .52 + b], [x + .44, .30 + b], [x + .52, -.3]], false, .05).concat([[x + .5, -.4], [x - .5, -.4]]), col, { w: .05 }); shape(ctx, oval(x, .78 + b, .27, .31, 0, 28), C.umber, { w: .05 }); if (t < .3) { shape(ctx, rbox(x - .24, .98 + b, .48, .42, .04), C.night, { w: .04 }); shape(ctx, oval(x, .99 + b, .42, .07, 0, 24), C.night, { w: .04 }); } else if (t < .55) shape(ctx, spline([[x - .36, .90 + b], [x - .2, 1.13 + b], [x + .1, 1.17 + b], [x + .36, .92 + b], [x, .86 + b]], true, .04), C.brick, { w: .04 }); else if (t < .8) { shape(ctx, oval(x, 1.14 + b, .15, .14, 0, 20), C.umber, { w: .04 }); } }
  // lights down
  ctx.setTransform(1, 0, 0, 1, 0, 0); const g = ctx.createRadialGradient(raw.width / 2, raw.height * .45, h * d * .25, raw.width / 2, raw.height * .45, Math.max(raw.width, raw.height) * .62); g.addColorStop(0, 'rgba(8,12,14,.28)'); g.addColorStop(1, 'rgba(6,10,12,.80)'); ctx.fillStyle = g; ctx.fillRect(0, 0, raw.width, raw.height);
  cv.width = raw.width; cv.height = raw.height; print(raw, cv, NIGHT, .8);
}
let turned = null;
/** A telephone lying on its side. */
export function turnMe(el) { if (turned) return; const k = env.k; env.k = Math.min(1.1, innerHeight / 390); turned = [new Cel(A.ART.turn()), new Cel({ w: 4.2, h: .7, n: 2, draw(ctx) { A.centre(ctx, 'STAND ME UP, PLEASE!', 2.1, .2, .32, C.cream, { seed: 4 }); } })]; for (const c of turned) { c.ready(); el.append(c.el); } env.k = k; el.setAttribute('aria-label', 'Please turn your phone upright'); }
