// Shared TSL helpers for the VFX library: noise, random, small maths.
import * as THREE from 'three';
import { Fn, vec2, vec3, vec4, float, sin, cos, hash, uint, texture, mix, dot, normalize, cross, abs, max, min, length, clamp, atan, sign, sqrt, select, floor, fract } from 'three/tsl';

// A cheap divergence-free flow field ("curl-like" turbulence). Each component
// never depends on its own coordinate, so each octave has zero divergence:
// particles swirl instead of bunching up. Three octaves, the later ones on a
// permuted and warped domain to hide the lattice. About 12 trig calls.
export const flowNoise = /*@__PURE__*/ Fn(([p, t]) => {
  const v = vec3(
    sin(p.y.mul(1.0).add(t)).add(cos(p.z.mul(1.3).sub(t.mul(0.7)))),
    sin(p.z.mul(1.1).add(t.mul(0.9))).add(cos(p.x.mul(1.2).add(t.mul(0.5)))),
    sin(p.x.mul(0.9).sub(t.mul(0.8))).add(cos(p.y.mul(1.4).add(t.mul(0.6)))),
  ).toVar();
  const q = vec3(p.z, p.x, p.y).mul(2.17).add(v.mul(0.55)).toVar();
  v.addAssign(vec3(
    sin(q.y.add(t.mul(1.7))).add(cos(q.z.mul(1.2).sub(t.mul(1.1)))),
    sin(q.z.mul(0.9).sub(t.mul(1.3))).add(cos(q.x.mul(1.1).add(t.mul(0.8)))),
    sin(q.x.mul(1.3).add(t.mul(1.5))).add(cos(q.y.mul(0.8).sub(t.mul(1.9)))),
  ).mul(0.5));
  const r = vec3(q.y, q.z, q.x).mul(2.31).add(v.mul(0.4)).toVar();
  v.addAssign(vec3(
    sin(r.y.sub(t.mul(2.3))).add(cos(r.z.mul(1.1).add(t.mul(2.9)))),
    sin(r.z.add(t.mul(2.1))).add(cos(r.x.mul(1.3).sub(t.mul(1.7)))),
    sin(r.x.mul(0.8).add(t.mul(2.6))).add(cos(r.y.mul(1.2).add(t.mul(2.2)))),
  ).mul(0.25));
  return v;
});

// 2D cell noise: returns F2 - F1 (0 on the borders between cells): cracked-slab patterns.
const hash22 = /*@__PURE__*/ Fn(([p]) => {
  const q = fract(vec3(p.x, p.y, p.x).mul(vec3(0.1031, 0.1030, 0.0973))).toVar();
  q.addAssign(dot(q, vec3(q.y, q.z, q.x).add(33.33)));
  return fract(vec2(q.x.add(q.y), q.x.add(q.z)).mul(vec2(q.z, q.y)));
});
export const cellEdge = /*@__PURE__*/ Fn(([p]) => {
  const n = floor(p), f = fract(p), f1 = float(8).toVar(), f2 = float(8).toVar();
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const g = vec2(i, j), r = g.add(hash22(n.add(g))).sub(f), d = dot(r, r);
    f2.assign(min(f2, max(f1, d))); f1.assign(min(f1, d));
  }
  return sqrt(f2).sub(sqrt(f1));
});

// n-th random float in [0,1) for a uint seed
export const rnd = (seed, n) => hash(seed.add(uint(n * 7919 + 13)));

// Rodrigues rotation of v around unit axis k by angle a
export const rotateAxis = /*@__PURE__*/ Fn(([v, k, a]) => {
  const c = cos(a), s = sin(a);
  return v.mul(c).add(cross(k, v).mul(s)).add(k.mul(dot(k, v)).mul(c.oneMinus()));
});

// ---------------------------------------------------------------------------
// Tileable noise texture, made once on the CPU. R, G, B, A hold four different
// fbm fields (R: soft 4-octave, G: finer, B: ridged, A: very soft blobs).
let _noiseTex = null;
export function noiseTexture() {
  if (_noiseTex) return _noiseTex;
  const N = 256, data = new Uint8Array(N * N * 4);
  const rand = (() => { let s = 0x2f6e2b1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) / 4294967296); }; })();
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const layer = (period) => { // periodic value noise lattice
    const g = new Float32Array(period * period); for (let i = 0; i < g.length; i++) g[i] = rand();
    return (x, y) => { // x, y in [0,1)
      const fx = x * period, fy = y * period, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fade(fx - x0), ty = fade(fy - y0);
      const x1 = (x0 + 1) % period, y1 = (y0 + 1) % period, a = g[y0 * period + x0], b = g[y0 * period + x1], c = g[y1 * period + x0], d = g[y1 * period + x1];
      return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
    };
  };
  const fbm = (periods, ridged) => {
    const ls = periods.map(layer); let amp = 1, tot = 0; const amps = ls.map(() => { const a = amp; tot += a; amp *= 0.5; return a; });
    return (x, y) => { let v = 0; for (let i = 0; i < ls.length; i++) { let n = ls[i](x, y); if (ridged) n = 1 - Math.abs(n * 2 - 1); v += n * amps[i]; } return v / tot; };
  };
  const ch = [fbm([4, 8, 16, 32]), fbm([8, 16, 32, 64, 128]), fbm([4, 8, 16, 32, 64], true), fbm([2, 4, 8])];
  const mins = [1, 1, 1, 1], maxs = [0, 0, 0, 0], tmp = new Float32Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let c = 0; c < 4; c++) { const v = ch[c](x / N, y / N); tmp[(y * N + x) * 4 + c] = v; if (v < mins[c]) mins[c] = v; if (v > maxs[c]) maxs[c] = v; }
  for (let i = 0; i < N * N; i++) for (let c = 0; c < 4; c++) data[i * 4 + c] = Math.round(255 * (tmp[i * 4 + c] - mins[c]) / (maxs[c] - mins[c]));
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
  _noiseTex = t; return t;
}
export const noise = (uvNode) => texture(noiseTexture(), uvNode);

// Small seeded PRNG so a frozen lab frame is the same every run.
export function makeRng(seed = 12345) {
  let s = seed >>> 0 || 1;
  const f = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  f.range = (a, b) => a + (b - a) * f();
  f.reset = (v = seed) => { s = v >>> 0 || 1; };
  return f;
}

// HDR colour helper: accepts a hex number, THREE.Color, [r,g,b] or Vector3; returns Vector3 (linear, scaled).
const _c = new THREE.Color();
export function hdr(c, scale = 1, out = new THREE.Vector3()) {
  if (c == null) return out.set(scale, scale, scale);
  if (typeof c === 'number' || typeof c === 'string') { _c.set(c); return out.set(_c.r * scale, _c.g * scale, _c.b * scale); }
  if (c.isColor) return out.set(c.r * scale, c.g * scale, c.b * scale);
  if (Array.isArray(c)) return out.set(c[0] * scale, c[1] * scale, c[2] * scale);
  return out.set(c.x * scale, c.y * scale, c.z * scale);
}

// Any unit vector perpendicular to n.
export function perp(n, out = new THREE.Vector3()) {
  if (Math.abs(n.y) < 0.9) out.set(0, 1, 0); else out.set(1, 0, 0);
  return out.cross(n).normalize();
}
