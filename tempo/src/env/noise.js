// Textures the arena makes for itself on the CPU, once: a tileable noise atlas and a tileable stone detail map.
// Nothing is downloaded. Both tile, both have mipmaps, both are linear data (not colour).
import * as THREE from 'three';
import { texture } from 'three/tsl';

function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);

// periodic value noise on a `period` lattice; x, y in [0, 1)
function lattice(period, rand) {
  const g = new Float32Array(period * period); for (let i = 0; i < g.length; i++) g[i] = rand();
  return (x, y) => {
    const fx = x * period, fy = y * period, x0 = Math.floor(fx) % period, y0 = Math.floor(fy) % period, tx = fade(fx - Math.floor(fx)), ty = fade(fy - Math.floor(fy));
    const x1 = (x0 + 1) % period, y1 = (y0 + 1) % period, a = g[y0 * period + x0], b = g[y0 * period + x1], c = g[y1 * period + x0], d = g[y1 * period + x1];
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  };
}
function fbm(periods, rand, mode = 0, gain = 0.5) {
  const ls = periods.map((p) => lattice(p, rand)); let amp = 1, tot = 0; const amps = ls.map(() => { const a = amp; tot += a; amp *= gain; return a; });
  return (x, y) => { let v = 0; for (let i = 0; i < ls.length; i++) { let n = ls[i](x, y); if (mode === 1) n = 1 - Math.abs(n * 2 - 1); else if (mode === 2) n = Math.abs(n * 2 - 1); v += n * amps[i]; } return v / tot; };
}
// periodic Worley F1 (distance to the nearest of one jittered point per cell), 0 at a point, about 1 far from all
function worley(period, rand) {
  const px = new Float32Array(period * period), py = new Float32Array(period * period);
  for (let i = 0; i < px.length; i++) { px[i] = rand(); py[i] = rand(); }
  return (x, y) => {
    const fx = x * period, fy = y * period, cx = Math.floor(fx), cy = Math.floor(fy); let best = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const gx = cx + i, gy = cy + j, k = ((gy % period + period) % period) * period + ((gx % period + period) % period);
      const dx = gx + px[k] - fx, dy = gy + py[k] - fy, d = dx * dx + dy * dy; if (d < best) best = d;
    }
    return Math.min(1, Math.sqrt(best));
  };
}
function normalise(f, N, C) { // each channel stretched to 0..1
  for (let c = 0; c < C; c++) { let lo = Infinity, hi = -Infinity; for (let i = c; i < f.length; i += C) { if (f[i] < lo) lo = f[i]; if (f[i] > hi) hi = f[i]; } const k = 1 / Math.max(1e-6, hi - lo); for (let i = c; i < f.length; i += C) f[i] = (f[i] - lo) * k; }
  return f;
}
function toTexture(f, N, name) {
  const data = new Uint8Array(f.length); for (let i = 0; i < f.length; i++) data[i] = Math.max(0, Math.min(255, Math.round(f[i] * 255)));
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace; t.name = name; t.needsUpdate = true;
  return t;
}

let _noise = null, _detail = null;

// R: soft fbm (clouds, puddles)   G: fine fbm   B: billowy cloud shape (fbm minus Worley)   A: very soft blobs
export function noiseTexture() {
  if (_noise) return _noise;
  const N = 256, rand = rng(0x51a7e3), f = new Float32Array(N * N * 4);
  const a = fbm([4, 8, 16, 32, 64], rand), b = fbm([8, 16, 32, 64, 128], rand), c = fbm([4, 8, 16, 32], rand, 0, 0.55), d = fbm([2, 4, 8], rand);
  const w1 = worley(6, rand), w2 = worley(13, rand), w3 = worley(27, rand);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = (y * N + x) * 4;
    f[i] = a(u, v); f[i + 1] = b(u, v);
    const puff = 1 - (w1(u, v) * 0.55 + w2(u, v) * 0.3 + w3(u, v) * 0.15);
    f[i + 2] = c(u, v) * 0.6 + puff * 0.4; f[i + 3] = d(u, v);
  }
  _noise = toTexture(normalise(f, N, 4), N, 'env-noise'); return _noise;
}

// Stone detail, 2 m tile. RG: normal x, z (0.5 = flat)   B: cavity / height   A: roughness variation
export function detailTexture() {
  if (_detail) return _detail;
  const N = 512, rand = rng(0x7c11d9), h = new Float32Array(N * N), f = new Float32Array(N * N * 4);
  const grain = fbm([16, 32, 64, 128, 256], rand, 0, 0.6), lumps = fbm([3, 6, 12], rand), ridged = fbm([6, 12, 24, 48], rand, 1), rough = fbm([5, 10, 20, 40, 80], rand);
  const pits = worley(40, rand), pits2 = worley(90, rand);
  // a handful of long fine scratches, as lines in the periodic domain
  const scr = []; for (let i = 0; i < 46; i++) { const a = rand() * Math.PI, len = 0.05 + rand() * 0.3; scr.push([rand(), rand(), Math.cos(a), Math.sin(a), len, 0.3 + rand() * 0.7]); }
  const wrapd = (d) => d - Math.round(d);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N; let s = 0;
    for (const q of scr) { const dx = wrapd(u - q[0]), dy = wrapd(v - q[1]), along = dx * q[2] + dy * q[3], across = Math.abs(-dx * q[3] + dy * q[2]); if (Math.abs(along) < q[4] && across < 0.0022) s = Math.max(s, (1 - across / 0.0022) * q[5] * (1 - Math.abs(along) / q[4])); }
    const p = Math.max(0, 1 - pits(u, v) / 0.16), p2 = Math.max(0, 1 - pits2(u, v) / 0.2);
    h[y * N + x] = lumps(u, v) * 0.9 + ridged(u, v) * 0.35 + grain(u, v) * 0.22 - p * p * 0.5 - p2 * p2 * 0.22 - s * 0.3;
  }
  let lo = Infinity, hi = -Infinity; for (const v of h) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const K = 26; // slope scale: how strong the stored normal is
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, xl = h[y * N + ((x + N - 1) % N)], xr = h[y * N + ((x + 1) % N)], yd = h[((y + N - 1) % N) * N + x], yu = h[((y + 1) % N) * N + x];
    let nx = -(xr - xl) * K, nz = -(yu - yd) * K; const l = Math.hypot(nx, nz, 1); nx /= l; nz /= l;
    f[i * 4] = nx * 0.5 + 0.5; f[i * 4 + 1] = nz * 0.5 + 0.5; f[i * 4 + 2] = (h[i] - lo) / (hi - lo); f[i * 4 + 3] = rough(x / N, y / N);
  }
  // only the roughness channel is stretched; the normal channels must keep 0.5 as flat
  let rlo = Infinity, rhi = -Infinity; for (let i = 3; i < f.length; i += 4) { if (f[i] < rlo) rlo = f[i]; if (f[i] > rhi) rhi = f[i]; }
  for (let i = 3; i < f.length; i += 4) f[i] = (f[i] - rlo) / (rhi - rlo);
  _detail = toTexture(f, N, 'env-detail'); return _detail;
}

export const noise = (uvNode) => texture(noiseTexture(), uvNode);
export const detail = (uvNode) => texture(detailTexture(), uvNode);
