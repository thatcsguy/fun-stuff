// The signwriter's hand, with the characters that Theo's show never needed: digits, sums, and the rest of the alphabet.
import { noise1, resample, rng, spline } from '../ink.js';
import { card, width } from '../letters.js';

const arc = (cx, cy, rx, ry, a0, a1, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
const s = (...p) => ({ p, s: true }), l = (...p) => ({ p }), dot = (x, y) => ({ p: [[x, y], [x + .012, y - .006]], dot: true });
/** The horizontal bar of a plus or a dash is laid on thicker than the nib would. */
const bar = (...p) => ({ p, ny: 1.75 });
const X = {
  0: { w: .60, k: [{ p: arc(.30, .5, .235, .51, 90, 450) }] },
  1: { w: .60, k: [l([.12, .78], [.33, 1.0]), l([.33, 1.0], [.33, 0]), l([.14, 0], [.52, 0])] },
  2: { w: .60, k: [s([.08, .74], [.14, .94], [.31, 1.01], [.48, .90], [.49, .70], [.34, .42], [.08, .03]), l([.08, .02], [.54, .02])] },
  3: { w: .60, k: [s([.08, .86], [.22, 1.01], [.42, .97], [.49, .78], [.39, .59], [.22, .54]), s([.22, .54], [.43, .50], [.52, .29], [.44, .07], [.25, -.01], [.06, .13])] },
  4: { w: .60, k: [l([.36, 1.0], [.04, .30]), l([.04, .29], [.57, .29]), l([.42, .66], [.42, 0])] },
  5: { w: .60, k: [l([.13, .99], [.51, 1.0]), l([.13, .99], [.11, .56]), s([.11, .56], [.28, .64], [.47, .53], [.52, .29], [.43, .06], [.24, -.01], [.05, .12])] },
  6: { w: .60, k: [s([.46, .92], [.33, 1.01], [.17, .86], [.08, .54], [.10, .20], [.27, -.01], [.45, .08], [.51, .30], [.41, .52], [.25, .55], [.11, .40])] },
  7: { w: .60, k: [l([.05, .99], [.54, .99]), s([.54, .99], [.36, .58], [.24, 0])] },
  8: { w: .60, k: [s([.30, .54], [.13, .67], [.12, .88], [.30, 1.01], [.47, .88], [.46, .67], [.30, .54], [.10, .37], [.08, .13], [.30, -.01], [.51, .13], [.50, .37], [.30, .54])] },
  9: { w: .60, k: [s([.49, .62], [.36, .46], [.18, .48], [.08, .69], [.14, .92], [.32, 1.01], [.46, .90], [.51, .62], [.45, .22], [.29, 0], [.11, .07])] },
  '+': { w: .58, k: [l([.29, .16], [.29, .78]), bar([.04, .47], [.54, .47])] }, ':': { w: .24, k: [dot(.12, .66), dot(.12, .16)] }, '-': { w: .44, k: [bar([.06, .42], [.38, .42])] },
  '&': { w: .68, k: [s([.60, .01], [.22, .66], [.20, .90], [.34, 1.01], [.46, .88], [.38, .66], [.12, .40], [.07, .14], [.25, -.01], [.45, .10], [.60, .42])] }, '/': { w: .44, k: [l([.38, 1.02], [.06, -.04])] },
  B: { w: .62, k: [l([.09, 0], [.09, 1]), s([.09, 1], [.34, 1.0], [.48, .86], [.45, .64], [.28, .54], [.09, .54]), s([.28, .54], [.50, .46], [.55, .24], [.40, .02], [.09, 0])] },
  C: { w: .66, k: [{ p: arc(.36, .5, .29, .51, 46, 312) }] }, M: { w: .88, k: [l([.08, 0], [.11, 1]), l([.11, 1], [.43, .20]), l([.43, .20], [.75, 1]), l([.75, 1], [.79, 0])] },
  P: { w: .60, k: [l([.09, 0], [.09, 1]), s([.09, 1], [.32, 1.0], [.52, .88], [.52, .62], [.32, .48], [.09, .48])] }, Q: { w: .72, k: [{ p: arc(.35, .5, .29, .51, 90, 450) }, l([.38, .24], [.66, -.08])] },
  U: { w: .66, k: [s([.08, 1], [.08, .56], [.10, .22], [.22, .01], [.40, .0], [.54, .20], [.57, .56], [.57, 1])] }, V: { w: .62, k: [l([.04, 1], [.31, 0]), l([.31, 0], [.58, 1])] },
  X: { w: .62, k: [l([.05, 1], [.58, 0]), l([.57, 1], [.04, 0])] }, Z: { w: .60, k: [l([.06, .99], [.55, .99]), l([.54, .99], [.06, .01]), l([.06, .01], [.57, .01])] },
  c: { w: .48, k: [s([.42, .46], [.28, .59], [.12, .50], [.06, .28], [.14, .05], [.28, 0], [.43, .11])] }, j: { w: .26, k: [s([.15, .58], [.15, .10], [.13, -.20], [.02, -.33]), dot(.145, .84)] },
  q: { w: .54, k: [s([.42, .48], [.28, .58], [.12, .50], [.06, .28], [.14, .06], [.28, .02], [.41, .16]), l([.43, .58], [.43, -.36])] }, x: { w: .48, k: [l([.05, .58], [.43, 0]), l([.42, .58], [.04, 0])] },
  z: { w: .46, k: [l([.05, .57], [.40, .57]), l([.40, .57], [.05, .01]), l([.05, .01], [.42, .01])] },
};
const wide = (ch) => X[ch]?.w ?? width(ch, 1);
export const measure = (text, size, track = .1) => { let w = 0; for (const ch of text) w += (ch === ' ' ? .34 : wide(ch) + track) * size; return w - track * size; };

const glyphs = new Map();
/** The strokes of a character as points under a flat nib: [x, y, rx, ry]. Theo's letters are read off "card" itself, by letting it draw on a slip of carbon paper. */
function strokes(ch) {
  let g = glyphs.get(ch); if (g) return g; g = [];
  if (X[ch]) X[ch].k.forEach((k, ki) => { const pts = k.s ? spline(k.p, false, .03) : resample(k.p, .05); g.push(pts.map((p, n) => { const j = 1 + noise1(n / Math.max(1, pts.length - 1) * 3 + ki * 7, ch.charCodeAt(0) * .37) * .06; return [p[0], p[1], .098 * j * (k.dot ? 1.1 : 1), k.dot ? .085 : .046 * (k.ny ?? 1) * j]; })); });
  else { const none = () => {}; let now; card({ save: none, restore: none, translate: none, rotate: none, scale: none, moveTo: none, beginPath() { now = []; }, ellipse(x, y, rx, ry) { now.push([x, y, rx, ry]); }, fill() { g.push(ch === '!' ? now : now.filter((_, i) => i % 3 === 0 || i === now.length - 1)); } }, ch, 0, 0, 1, '', { bounce: 0, seed: 4 }); }
  glyphs.set(ch, g); return g;
}
/** Writes text with its left end on (x, y), capitals "size" high. o: seed, bounce, fat, tilt, track. */
export function write(ctx, text, x, y, size, color, o = {}) {
  const r = rng(o.seed ?? 4), b = o.bounce ?? .05, fat = o.fat ?? 1, track = o.track ?? .1; ctx.save(); ctx.strokeStyle = color; ctx.lineCap = ctx.lineJoin = 'round'; ctx.lineWidth = 2;
  for (const ch of text) {
    if (ch === ' ') { x += .34 * size; continue; } const w = wide(ch), dy = (r() - .5) * b * size * 2, rot = (r() - .5) * b * 1.6 + (o.tilt ?? 0);
    ctx.save(); ctx.translate(x + w * size / 2, y + dy); ctx.rotate(rot); ctx.translate(-w * size / 2, 0); ctx.scale(size, size);
    const step = ch === '!' ? 1 : 3; for (const k of strokes(ch)) for (let i = 0; i < k.length - 1 || i === 0; i += step) { // a few points at a time, so that the brush can swell; a scaled round pen is a flat nib
      const e = Math.min(k.length - 1, i + step), m = k[Math.min(k.length - 1, i + 1)], rx = m[2] * fat, ry = m[3] * fat; ctx.save(); ctx.scale(rx, ry); ctx.beginPath(); ctx.moveTo(k[i][0] / rx, k[i][1] / ry); for (let n = i + 1; n <= e; n++) ctx.lineTo(k[n][0] / rx, k[n][1] / ry); if (e === i) ctx.lineTo(k[i][0] / rx + .001, k[i][1] / ry); ctx.stroke(); ctx.restore();
    }
    ctx.restore(); x += (w + track) * size;
  }
  ctx.restore(); return x;
}
/** The same with its middle on x. */
export const centre = (ctx, text, x, y, size, color, o = {}) => write(ctx, text, x - measure(text, size, o.track) / 2, y, size, color, o);
/** Lettering cut out of board: ink all round, a thick side, a face. */
export function cut(ctx, text, x, y, size, o = {}) {
  const { face = '#fbeed2', side = '#8e2f1f', ink = '#10201f', deep = .07, edge = .62, fat = 1.12 } = o, d = size * deep, q = { ...o, fat: fat + edge }, go = o.left ? write : centre;
  for (const k of [1, .5, 0]) go(ctx, text, x + d * .55 * k, y - d * k, size, ink, q);
  for (const k of [1, .75, .5, .25]) go(ctx, text, x + d * .55 * k, y - d * k, size, side, { ...o, fat: fat + .1 });
  go(ctx, text, x, y, size, ink, { ...o, fat: fat + .16 }); go(ctx, text, x, y, size, face, { ...o, fat });
}
/** Broken into rows no wider than `most` (in capitals), of about the same length. */
export function rows(text, most) {
  const words = text.split(' '), all = measure(text, 1); let n = Math.max(1, Math.ceil(all / most)), best = [text];
  for (; n < 6; n++) { const out = ['']; let k = 0; for (const w of words) { const next = out[k] ? out[k] + ' ' + w : w; if (out[k] && k < n - 1 && measure(next, 1) > all / n + measure(w, 1) * .5) { out.push(w); k++; } else out[k] = next; } best = out; if (Math.max(...out.map((q) => measure(q, 1))) <= most) break; }
  return best;
}
