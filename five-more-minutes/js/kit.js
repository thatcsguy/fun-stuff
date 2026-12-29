// Carpentry for the rides: laying floors, standing walls, building boxes out of card. No Three.js here, so drawing code may import it too.
export const SEG = 12, PATH = 7.4, LANE = 2.2, TOP = 2.4, RAMP = 4;
const fit = (c, w, h) => { const s = c.batch.sheet; c.sx = w / s.w; c.sy = h / s.h; return s; };
/** A tile lying face up. (x, z) is the middle of its near edge; `w` across, `len` forward. `per` = metres of path one copy covers (default: the sheet's own size). */
export function lay(place, name, x, y, z, w, len, o = {}) {
  const c = place(name, 0, 0, 0, { kind: 'tile', tilt: -Math.PI / 2, ...o }), s = fit(c, w, len);
  c.tx = o.tx ?? w / (o.perX ?? s.w); c.ty = o.ty ?? len / (o.per ?? s.h); c.x = x - (s.w / 2 - s.ax) * c.sx; c.y = y; c.z = z + s.ay * c.sy; return c;
}
/** A tile standing along the path. dir 1 faces right (+x), -1 faces left. (x, y, z): its near lower corner; it runs `len` forward and `h` up. */
export function side(place, name, x, y, z, len, h, dir, o = {}) {
  const c = place(name, 0, 0, 0, { kind: 'tile', yaw: dir * Math.PI / 2, ...o }), s = fit(c, len, h);
  c.tx = o.tx ?? len / (o.per ?? s.w); c.ty = o.ty ?? h / (o.perY ?? s.h); c.x = x; c.y = y + s.ay * c.sy; c.z = z + (dir > 0 ? s.ax * c.sx : (s.w - s.ax) * c.sx); return c;
}
/** A tile standing across the path, facing the camera. (x, y): the middle of its foot. */
export function front(place, name, x, y, z, w, h, o = {}) {
  const c = place(name, 0, 0, z, { kind: 'tile', ...o }), s = fit(c, w, h);
  c.tx = o.tx ?? w / (o.per ?? s.w); c.ty = o.ty ?? h / (o.perY ?? s.h); c.x = x - (s.w / 2 - s.ax) * c.sx; c.y = y + s.ay * c.sy; return c;
}
/** A box: { front, top, left, right } are sheet names (left and right may share one). (x, z): the middle of its near face, on the ground. */
export function box(place, names, x, y, z, w, h, len, o = {}) {
  const out = []; const { front: f, top, left, right } = names;
  if (f) out.push(front(place, f, x, y, z, w, h, { tx: 1, ty: 1, ...o.front }));
  if (top) out.push(lay(place, top, x, y + h, z, w, len, { ...o.top }));
  if (left) out.push(side(place, left, x - w / 2, y, z, len, h, -1, { ty: 1, ...o.side }));
  if (right ?? left) out.push(side(place, right ?? left, x + w / 2, y, z, len, h, 1, { ty: 1, ...o.side }));
  return out;
}
/** A slope up to a block: near edge on the ground at z - len, far edge at height h at z. */
export function ramp(place, name, x, z, w, h = TOP, len = RAMP, o = {}) {
  const a = Math.atan2(h, len), L = Math.hypot(h, len), c = place(name, 0, 0, 0, { kind: 'tile', tilt: -Math.PI / 2 + a, ...o }), s = fit(c, w, L);
  c.tx = o.tx ?? 1; c.ty = o.ty ?? 1; c.x = x - (s.w / 2 - s.ax) * c.sx; c.y = Math.sin(a) * s.ay * c.sy; c.z = z - len + Math.cos(a) * s.ay * c.sy; return c;
}
/** The soft dark under a thing. */
export const shade = (place, x, z, w, len = 0.9, o = {}) => { const c = place('shadow', x, 0.02, z, { kind: 'soft', tilt: -Math.PI / 2, order: 45, gain: 1, ...o }), s = c.batch.sheet; c.sx = w / s.w; c.sy = len / s.h; return c; };
export const pick = (rnd, list) => list[Math.floor(rnd() * list.length) % list.length];
