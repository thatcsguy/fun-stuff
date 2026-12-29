// Hands of lettering, all built from the same skeleton strokes, no fonts.
// `card`: the signwriter's fat-and-thin brush. `blot`: what the Smudge does with its own ink. `pen`: Robin's notebook. `scratch`: whoever is under the boards.
import { C, line, noise1, rng, spline, resample } from './ink.js';

const arc = (cx , cy , rx , ry , a0 , a1 , n = 14) =>
  Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });

const G = {
  H: { w: .66, k: [{ p: [[.08, 0], [.08, 1]] }, { p: [[.58, 0], [.58, 1]] }, { p: [[.08, .47], [.58, .53]] }] },
  E: { w: .54, k: [{ p: [[.08, 0], [.08, 1]] }, { p: [[.08, 1], [.5, 1.0]] }, { p: [[.08, .54], [.42, .54]] }, { p: [[.08, 0], [.52, 0]] }] },
  "'": { w: .16, k: [{ p: [[.10, 1.06], [.05, .78]] }] },
  S: { w: .58, k: [{ p: [[.50, .83], [.40, .98], [.22, 1.0], [.08, .87], [.10, .66], [.28, .53], [.44, .42], [.52, .24], [.42, .04], [.22, -.01], [.05, .15]], s: true }] },
  G: { w: .70, k: [{ p: arc(.36, .5, .29, .51, 48, 330) }, { p: [[.62, .02], [.62, .42]] }, { p: [[.40, .42], [.66, .42]] }] },
  R: { w: .62, k: [{ p: [[.08, 0], [.08, 1]] }, { p: [[.08, 1], [.30, 1.0], [.50, .90], [.50, .64], [.30, .52], [.08, .52]], s: true }, { p: [[.28, .52], [.42, .30], [.58, 0]], s: true }] },
  A: { w: .66, k: [{ p: [[.33, 1.02], [.04, 0]] }, { p: [[.33, 1.02], [.62, 0]] }, { p: [[.15, .32], [.52, .32]] }] },
  T: { w: .62, k: [{ p: [[.31, 0], [.31, 1]] }, { p: [[.02, 1], [.60, 1]] }] },
  ',': { w: .20, k: [{ p: [[.10, .06], [.10, -.04], [.03, -.20]], s: true }] },
  F: { w: .50, k: [{ p: [[.08, 0], [.08, 1]] }, { p: [[.08, 1], [.50, 1]] }, { p: [[.08, .52], [.42, .52]] }] },
  O: { w: .70, k: [{ p: arc(.35, .5, .29, .51, 90, 450, 26) }] },
  L: { w: .50, k: [{ p: [[.08, 0], [.08, 1]] }, { p: [[.08, 0], [.48, 0]] }] },
  K: { w: .62, k: [{ p: [[.08, 0], [.08, 1]] }, { p: [[.54, 1], [.12, .44]] }, { p: [[.24, .58], [.58, 0]] }] },
  '!': { w: .22, k: [{ p: [[.12, 1.04], [.10, .34]] }, { p: [[.09, .04], [.10, .02]] }] },
  N: { w: .68, k: [{ p: [[.08, 0], [.08, 1]] }, { p: [[.08, 1], [.60, 0]] }, { p: [[.60, 0], [.60, 1]] }] },
  Y: { w: .62, k: [{ p: [[.04, 1], [.31, .46]] }, { p: [[.58, 1], [.31, .46]] }, { p: [[.31, .48], [.31, 0]] }] },
  D: { w: .68, k: [{ p: [[.10, 0], [.10, 1]] }, { p: [[.02, .98], [.30, 1.0], [.56, .80], [.60, .46], [.48, .12], [.24, 0], [.02, .02]], s: true }] },
  o: { w: .50, k: [{ p: arc(.25, .29, .20, .28, 100, 470, 20) }] },
  n: { w: .52, k: [{ p: [[.08, .60], [.08, 0]] }, { p: [[.08, .36], [.20, .56], [.36, .56], [.43, .38], [.44, 0]], s: true }] },
  t: { w: .40, k: [{ p: [[.20, .94], [.18, .20], [.26, .01], [.38, .08]], s: true }, { p: [[.02, .62], [.38, .66]] }] },
  s: { w: .44, k: [{ p: [[.38, .48], [.26, .59], [.10, .52], [.10, .38], [.28, .28], [.36, .14], [.24, .0], [.05, .08]], s: true }] },
  I: { w: .24, k: [{ p: [[.12, 0], [.12, 1]] }] },
  J: { w: .50, k: [{ p: [[.38, 1], [.38, .22], [.26, .0], [.10, .03], [.04, .18]], s: true }] },
  W: { w: .92, k: [{ p: [[.04, 1], [.24, 0]] }, { p: [[.24, 0], [.46, .86]] }, { p: [[.46, .86], [.68, 0]] }, { p: [[.68, 0], [.88, 1]] }] },
  '.': { w: .18, k: [{ p: [[.08, .035], [.095, .03]] }] },
  '?': { w: .52, k: [{ p: [[.06, .80], [.14, .97], [.32, 1.0], [.45, .84], [.40, .64], [.26, .50], [.24, .30]], s: true }, { p: [[.23, .04], [.24, .03]] }] },
  a: { w: .52, k: [{ p: [[.42, .48], [.28, .58], [.12, .50], [.06, .28], [.14, .06], [.28, .02], [.41, .16]], s: true }, { p: [[.42, .58], [.42, .12], [.50, .01]], s: true }] },
  b: { w: .52, k: [{ p: [[.09, 1.02], [.09, .02]] }, { p: [[.09, .40], [.22, .57], [.40, .50], [.45, .27], [.34, .04], [.20, .0], [.09, .10]], s: true }] },
  d: { w: .54, k: [{ p: [[.41, .46], [.26, .57], [.11, .48], [.06, .26], [.15, .04], [.29, .02], [.41, .14]], s: true }, { p: [[.42, 1.02], [.42, .0]] }] },
  e: { w: .50, k: [{ p: [[.07, .30], [.42, .34], [.38, .52], [.24, .59], [.10, .48], [.06, .26], [.16, .04], [.30, .0], [.44, .10]], s: true }] },
  f: { w: .38, k: [{ p: [[.38, .92], [.28, 1.02], [.17, .92], [.16, .60], [.16, 0]], s: true }, { p: [[.02, .56], [.34, .58]] }] },
  g: { w: .52, k: [{ p: [[.41, .46], [.26, .57], [.11, .48], [.06, .28], [.15, .08], [.29, .06], [.41, .18]], s: true }, { p: [[.42, .58], [.42, -.10], [.34, -.32], [.18, -.36], [.06, -.24]], s: true }] },
  h: { w: .52, k: [{ p: [[.09, 1.02], [.09, 0]] }, { p: [[.09, .36], [.21, .56], [.36, .55], [.43, .38], [.44, 0]], s: true }] },
  i: { w: .22, k: [{ p: [[.11, .56], [.11, .0]] }, { p: [[.105, .84], [.115, .83]] }] },
  k: { w: .50, k: [{ p: [[.09, 1.02], [.09, 0]] }, { p: [[.42, .56], [.12, .24]] }, { p: [[.20, .32], [.46, 0]] }] },
  l: { w: .22, k: [{ p: [[.10, 1.02], [.11, .0]] }] },
  m: { w: .80, k: [{ p: [[.08, .58], [.08, 0]] }, { p: [[.08, .38], [.20, .56], [.32, .54], [.38, .38], [.38, 0]], s: true }, { p: [[.38, .38], [.50, .56], [.63, .54], [.70, .38], [.71, 0]], s: true }] },
  r: { w: .38, k: [{ p: [[.09, .58], [.09, 0]] }, { p: [[.09, .34], [.20, .54], [.36, .55]], s: true }] },
  u: { w: .52, k: [{ p: [[.08, .58], [.08, .20], [.18, .02], [.32, .04], [.42, .20]], s: true }, { p: [[.42, .58], [.43, .0]] }] },
  v: { w: .48, k: [{ p: [[.04, .58], [.23, .0]] }, { p: [[.23, .0], [.43, .58]] }] },
  w: { w: .70, k: [{ p: [[.04, .58], [.18, .0]] }, { p: [[.18, .0], [.35, .50]] }, { p: [[.35, .50], [.52, .0]] }, { p: [[.52, .0], [.66, .58]] }] },
  y: { w: .48, k: [{ p: [[.05, .58], [.25, .06]] }, { p: [[.44, .58], [.24, .04], [.14, -.24], [.02, -.32]], s: true }] },
  p: { w: .52, k: [{ p: [[.08, .60], [.09, -.36]] }, { p: [[.09, .44], [.24, .58], [.42, .48], [.44, .22], [.30, .02], [.10, .10]], s: true }] },
};

export function width(text , size , track = .1) {
  let w = 0; for (const ch of text) w += (ch === ' ' ? .34 : G[ch].w + track) * size; return w - track * size;
}

/** Signwriter's capitals: a flat nib, fat down-strokes, bouncing on the baseline as if they were smiling too hard. */
export function card(ctx , text , x , y , size , color , o = {}) {
  const r = rng(o.seed ?? 4), b = o.bounce ?? .05, fat = o.fat ?? 1;
  for (const ch of text) {
    if (ch === ' ') { x += .34 * size; continue; }
    const g = G[ch], dy = (r() - .5) * b * size * 2, rot = (r() - .5) * b * 1.6 + (o.tilt ?? 0);
    ctx.save(); ctx.translate(x + g.w * size / 2, y + dy); ctx.rotate(rot); ctx.translate(-g.w * size / 2, 0); ctx.scale(size, size);
    ctx.fillStyle = color;
    g.k.forEach((k, ki) => {
      const pts = k.s ? spline(k.p, false, .012) : resample(k.p, .012);
      const nx = .098 * fat, ny = .046 * fat;
      ctx.beginPath();
      pts.forEach((p, i) => {
        const t = i / (pts.length - 1), j = 1 + noise1(t * 3 + ki * 7, x) * .06, ex = ch === '!' && ki === 0 ? 1.25 - t * .75 : 1;
        const dot = ('!?i'.includes(ch) && ki === 1) || ch === '.'; ctx.moveTo(p[0] + nx * j * ex, p[1]); ctx.ellipse(p[0], p[1], nx * j * ex, dot ? .075 : ny * j, 0, 0, 7);
      });
      ctx.fill();
    });
    ctx.restore();
    x += (g.w + .1) * size;
  }
}

/** The Smudge's hand: a loaded brush, blobs where it stopped to think, runs where it didn't. */
export function blot(ctx , text , x , y , size , color = C.ink, seed = 3, boilSeed = 0) {
  const r = rng(seed);
  for (const ch of text) {
    if (ch === ' ') { x += .3 * size; continue; }
    const g = G[ch], dy = (r() - .5) * .14 * size, rot = (r() - .45) * .2;
    ctx.save(); ctx.translate(x, y + dy); ctx.rotate(rot); ctx.scale(size, size); ctx.fillStyle = color;
    g.k.forEach((k, ki) => {
      const pts = k.s ? spline(k.p, false, .01) : resample(k.p, .01);
      const s0 = r() * 50;
      ctx.beginPath();
      pts.forEach((p, i) => {
        const t = i / (pts.length - 1);
        const w = (.088 + .03 * noise1(t * 4, s0) + .012 * noise1(t * 22 + boilSeed * 9, s0) + .045 * Math.exp(-t * 9) + (ch === '!' && ki === 0 ? .06 * (1 - t) : 0)) * (('!?i'.includes(ch) && ki === 1) || ch === '.' ? 1.3 : 1);
        ctx.moveTo(p[0] + w, p[1]); ctx.arc(p[0], p[1], w, 0, 7);
      });
      ctx.fill();
      if (r() < .62) { // a run
        const e = pts[Math.floor(pts.length * (r() < .5 ? .98 : .55))], l = .16 + r() * .3;
        line(ctx, resample([[e[0], e[1]], [e[0] + .01, e[1] - l]], .03), { w: .055, color, taper: [1.2, .7], boil: .004, seed: ki });
        ctx.beginPath(); ctx.ellipse(e[0] + .01, e[1] - l, .042, .055, 0, 0, 7); ctx.fill();
      }
    });
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(r() * g.w * 1.2, r() * 1.1 - .1, .008 + r() * r() * .035, 0, 7); ctx.fill(); }
    ctx.restore();
    x += (g.w + .13) * size;
  }
}

/** Robin's own writing: a soft pencil held tight, leaning forward, gone over twice. */
export function pen(ctx , text , x , y , size , color = C.ink, seed = 3) {
  const r = rng(seed);
  for (const ch of text) {
    if (ch === ' ') { x += .34 * size; continue; }
    const g = G[ch], dy = (r() - .5) * .05 * size;
    ctx.save(); ctx.translate(x, y + dy); ctx.transform(1, 0, .16, 1, 0, 0); ctx.scale(size, size);
    g.k.forEach((k, ki) => { const pts = k.s ? spline(k.p, false, .015) : resample(k.p, .015), dot = ('!?i'.includes(ch) && ki === 1) || ch === '.';
      for (const q of [0, 1]) line(ctx, dot ? [[pts[0][0] - .02, pts[0][1]], [pts[0][0] + .03, pts[0][1] + .01]] : pts, { w: dot ? .15 : q ? .085 : .115, color, taper: [.8, .5], boil: q ? .012 : .004, seed: ki + q * 9 + x * 3, vary: .3 }); });
    ctx.restore(); x += (g.w + .1) * size;
  }
}
/** Something said through a floor: thin, tight, scratched rather than written. */
export function scratch(ctx , text , x , y , size , color = C.cream, seed = 3) {
  const r = rng(seed);
  for (const ch of text) {
    if (ch === ' ') { x += .34 * size; continue; }
    const g = G[ch]; ctx.save(); ctx.translate(x, y + (r() - .5) * .10 * size); ctx.rotate((r() - .5) * .10); ctx.scale(size, size);
    g.k.forEach((k, ki) => { const pts = k.s ? spline(k.p, false, .06) : resample(k.p, .1), dot = ('?i'.includes(ch) && ki === 1) || ch === '.'; for (let q = 0; q < 3; q++) line(ctx, dot ? [[pts[0][0] - .03, pts[0][1]], [pts[0][0] + .04, pts[0][1] + .01]] : pts, { w: dot ? .13 : .072, color, taper: [.7, .4], boil: .030, seed: ki + q * 5 + x, vary: .5 }); });
    ctx.restore(); x += (g.w + .1) * size;
  }
}

// ---------------------------------------------------------------- a line, set

export const handOf = (speaker ) => (speaker === 'CARD' ? 'card' : speaker === 'ROBIN' ? 'robin' : speaker === 'SMUDGE' ? 'smudge' : speaker === 'VOICES' ? 'voices' : 'theo');

/** Broken into rows of about the same length, capitals 1 m high. */
export function setLine(speaker , text ) {
  const hand = handOf(speaker), most = hand === 'voices' ? 17 : 10.5, track = hand === 'smudge' ? .13 : .1, wide = (t ) => width(t, 1, track), words = text.split(' '), total = wide(text), n = Math.max(1, Math.ceil(total / most)), rows = ['']; let k = 0;
  for (const q of words) { const next = rows[k] ? rows[k] + ' ' + q : q; if (rows[k] && k < n - 1 && wide(rows.slice(0, k).join(' ') + next) > (total * (k + 1)) / n + wide(q) * .45) { k++; rows.push(q); } else rows[k] = next; }
  const lead = 1.55, h = (rows.length - 1) * lead + 1; let from = 0;
  const out = rows.map((t, i) => { const q = { text: t, w: wide(t), y: ((rows.length - 1) / 2 - i) * lead - .5, from }; from += t.length + 1; return q; });
  return { hand, rows: out, w: Math.max(...out.map((q) => q.w)), h, pad: hand === 'card' ? [1.15, .95] : hand === 'voices' ? [.6, .42] : [.95, .72], size: 1 };
}
/** Where each letter of the line ends, across its row. */
export function letterEnds(s ) { const track = s.hand === 'smudge' ? .13 : .1; return s.rows.flatMap((r, i) => [...r.text, ' '].map((_, k) => ({ row: i, x: -r.w / 2 + width(r.text.slice(0, k + 1) || ' ', 1, track) + .12 }))); }
