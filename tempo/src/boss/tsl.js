// Small TSL helpers for the boss renderer: quaternions, hashes, a cheap flow field.
import { Fn, vec3, vec4, float, uint, sin, cos, cross, dot, normalize, mix, select, hash, instanceIndex, max, sqrt } from 'three/tsl';

/** rotate v by unit quaternion q (xyzw) */
export const qrot = /*@__PURE__*/ Fn(([q, v]) => { const t = cross(q.xyz, v).mul(2).toVar(); return v.add(t.mul(q.w)).add(cross(q.xyz, t)); });
/** a * b (apply b first) */
export const qmul = /*@__PURE__*/ Fn(([a, b]) => vec4(a.xyz.mul(b.w).add(b.xyz.mul(a.w)).add(cross(a.xyz, b.xyz)), a.w.mul(b.w).sub(dot(a.xyz, b.xyz))));
export const qAxisAngle = /*@__PURE__*/ Fn(([axis, ang]) => vec4(axis.mul(sin(ang.mul(0.5))), cos(ang.mul(0.5))));
/** shortest rotation taking unit a onto unit b */
export const qFromTo = /*@__PURE__*/ Fn(([a, b]) => {
  const w = dot(a, b).add(1).toVar(), c = cross(a, b).toVar();
  // opposite vectors: any perpendicular axis
  const q = select(w.lessThan(1e-4), vec4(normalize(cross(a, vec3(0.3, 0.9, 0.31))), 0), vec4(c, w));
  return normalize(q);
});
/** normalised lerp along the short way */
export const qnlerp = /*@__PURE__*/ Fn(([a, b, t]) => { const bb = select(dot(a, b).lessThan(0), b.negate(), b); return normalize(mix(a, bb, t)); });

/** n-th random float in [0,1) for this instance (or for an explicit uint id) */
export const irand = (n, id = instanceIndex) => hash(id.add(uint(n * 7919 + 13)));

/** unit vector from two randoms in [0,1) */
export const rndDir = /*@__PURE__*/ Fn(([a, b]) => { const z = a.mul(2).sub(1), r = sqrt(max(float(0), z.mul(z).oneMinus())), ang = b.mul(6.2831853); return vec3(r.mul(cos(ang)), z, r.mul(sin(ang))); });

/** cheap swirling vector field, roughly in [-2, 2] per component: two octaves of crossed sines (no component depends on its own coordinate) */
export const flow = /*@__PURE__*/ Fn(([p, t]) => {
  const v = vec3(
    sin(p.y.add(t)).add(cos(p.z.mul(1.3).sub(t.mul(0.7)))),
    sin(p.z.mul(1.1).add(t.mul(0.9))).add(cos(p.x.mul(1.2).add(t.mul(0.5)))),
    sin(p.x.mul(0.9).sub(t.mul(0.8))).add(cos(p.y.mul(1.4).add(t.mul(0.6)))),
  ).toVar();
  const q = vec3(p.z, p.x, p.y).mul(2.17).add(v.mul(0.55)).toVar();
  v.addAssign(vec3(
    sin(q.y.add(t.mul(1.7))).add(cos(q.z.mul(1.2).sub(t.mul(1.1)))),
    sin(q.z.mul(0.9).sub(t.mul(1.3))).add(cos(q.x.mul(1.1).add(t.mul(0.8)))),
    sin(q.x.mul(1.3).add(t.mul(1.5))).add(cos(q.y.mul(0.8).sub(t.mul(1.9)))),
  ).mul(0.5));
  return v;
});

/** smooth 0..1 blotches a few metres across (seams of failure for setIntegrity) */
export const blotch = /*@__PURE__*/ Fn(([p]) => {
  const a = sin(p.x.mul(0.83).add(sin(p.y.mul(1.31)).mul(1.3))).mul(sin(p.y.mul(0.71).add(sin(p.z.mul(1.17)).mul(1.2))));
  const b = sin(p.z.mul(0.93).add(p.x.mul(0.57)).add(sin(p.y.mul(2.1)))).mul(0.5);
  return a.add(b).mul(0.33).add(0.5).clamp(0, 1);
});

export const rotY = /*@__PURE__*/ Fn(([v, a]) => { const c = cos(a), s = sin(a); return vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s))); });

/** orientation with the shard's outer face (+Y) towards unit vector d and its length (+Z) as near to `up` as that allows */
export const qFacing = /*@__PURE__*/ Fn(([d, up]) => {
  const q1 = qFromTo(vec3(0, 1, 0), d).toVar(), z1 = qrot(q1, vec3(0, 0, 1)), u = normalize(up.sub(d.mul(dot(up, d))).add(vec3(1e-4, 0, 1e-4)));
  return qmul(qFromTo(z1, u), q1);
});
