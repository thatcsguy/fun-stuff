// The storm, raymarched. A slab of cloud 1 to 3.6 km up turns round an opening straight overhead; it is marched into a
// 2048 x 2048 dome map, one small tile per frame, and the sky and every reflection just sample that map.
// Each full bake is a keyframe. The sky shows a crossfade of the last two, each turned rigidly by how far the storm has
// spun since it was baked, so the motion is smooth although a keyframe takes about a second to draw.
// The map holds light terms, not colours, so a phase change can recolour the storm instantly:
//   r  transmittance (1 = clear sky)      g  sunlight scattered to the viewer (without the phase function)
//   b  ambient light scattered            a  light from the opening scattered (the glowing eye wall)
// Mapping: stereographic. uv = 0.5 + 0.5 * d.xz / (1 + d.y) * SCALE, straight up in the middle, the horizon at the edge.
import * as THREE from 'three';
import { Fn, If, Loop, vec2, vec3, vec4, float, uniform, uv, texture, texture3D, positionGeometry, smoothstep, saturate, normalize, length, dot, exp, log, max, min, sin, cos, atan, sqrt, fract, mix, int, select } from 'three/tsl';

const SCALE = 0.985;

function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

// 64^3 tileable noise. r: billowy base (value fbm carved by Worley)   g: fine Worley fbm
function noise3D() {
  const N = 64, rand = rng(0x3c6ef372), data = new Uint8Array(N * N * N * 4), A = new Float32Array(N * N * N), B = new Float32Array(N * N * N);
  const mod = (a, n) => ((a % n) + n) % n, fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const value = (P) => { const g = new Float32Array(P * P * P); for (let i = 0; i < g.length; i++) g[i] = rand();
    return (x, y, z) => { const X = x * P, Y = y * P, Z = z * P, i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z), u = fade(X - i), v = fade(Y - j), w = fade(Z - k); let s = 0;
      for (let c = 0; c < 8; c++) { const a = c & 1, b = (c >> 1) & 1, d = c >> 2; s += g[(mod(k + d, P) * P + mod(j + b, P)) * P + mod(i + a, P)] * (a ? u : 1 - u) * (b ? v : 1 - v) * (d ? w : 1 - w); } return s; }; };
  const worley = (P) => { const n = P * P * P, px = new Float32Array(n), py = new Float32Array(n), pz = new Float32Array(n); for (let i = 0; i < n; i++) { px[i] = rand(); py[i] = rand(); pz[i] = rand(); }
    return (x, y, z) => { const X = x * P, Y = y * P, Z = z * P, i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z); let b = 9;
      for (let c = -1; c < 2; c++) for (let d = -1; d < 2; d++) for (let e = -1; e < 2; e++) { const q = (mod(k + c, P) * P + mod(j + d, P)) * P + mod(i + e, P), ax = i + e + px[q] - X, ay = j + d + py[q] - Y, az = k + c + pz[q] - Z, r = ax * ax + ay * ay + az * az; if (r < b) b = r; }
      return 1 - Math.min(1, Math.sqrt(b)); }; };
  const v1 = value(4), v2 = value(8), v3 = value(16), w1 = worley(4), w2 = worley(8), w3 = worley(16);
  for (let z = 0, i = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { const a = x / N, b = y / N, c = z / N, W2 = w2(a, b, c), W3 = w3(a, b, c);
    A[i] = (v1(a, b, c) * 0.55 + v2(a, b, c) * 0.3 + v3(a, b, c) * 0.15) * 0.55 + (w1(a, b, c) * 0.6 + W2 * 0.3 + W3 * 0.1) * 0.45; B[i] = W2 * 0.6 + W3 * 0.4; }
  const stretch = (f) => { let lo = 9, hi = -9; for (const v of f) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < f.length; i++) f[i] = (f[i] - lo) / (hi - lo); };
  stretch(A); stretch(B); for (let i = 0; i < A.length; i++) { data[i * 4] = A[i] * 255; data[i * 4 + 1] = B[i] * 255; data[i * 4 + 3] = 255; }
  const t = new THREE.Data3DTexture(data, N, N, N); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.name = 'env-noise3d'; t.needsUpdate = true;
  return t;
}

export function createClouds(renderer, pal, opts = {}) {
  const size = opts.size ?? 2048, G = opts.grid ?? 8, STEPS = opts.steps ?? 52;
  const maps = [0, 1, 2].map((i) => { const rt = new THREE.RenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false }); rt.texture.name = 'env-cloud-map-' + i; rt.texture.minFilter = rt.texture.magFilter = THREE.LinearFilter; return { rt, spin: 0 }; });
  const tex3 = noise3D();
  const U = { phase: uniform(0), spin: uniform(0), boil: uniform(0), spiral: uniform(1.15), sigma: uniform(4.2), scale: uniform(1 / 5.2) };
  const n3 = (p) => texture3D(tex3, p);

  const LO = 1.0, HI = 3.6, RP = 170;                       // km: cloud base, cloud top, a small planet so the deck bends down to the horizon
  const hole = pal.U.oculus.mul(3.0);                      // km: radius of the opening
  // cloud amount at p (km, y = height). detail: also erode the edges
  const density = (p, detail) => {
    const rho = length(p.xz), a = log(rho.add(0.55)).mul(U.spiral).add(U.spin), c = cos(a), s = sin(a);
    const q = vec3(p.x.mul(c).sub(p.z.mul(s)), p.y.mul(1.35).add(U.boil), p.x.mul(s).add(p.z.mul(c)));
    const hf = saturate(p.y.sub(LO).div(HI - LO));
    const arm = cos(atan(q.z, q.x).mul(3)).mul(smoothstep(0.8, 3, rho));
    const wall = exp(rho.sub(hole.mul(1.35)).div(0.85).pow2().negate());
    const cover = pal.U.cloudCover.add(arm.mul(0.10)).add(wall.mul(0.24)).sub(smoothstep(hole.mul(1.12), hole.mul(0.78), rho).mul(1.2));
    const body = smoothstep(0, 0.10, hf).mul(smoothstep(1.0, mix(float(0.35), float(0.8), wall), hf));
    const n = n3(q.mul(U.scale)).r;
    let d = n.sub(float(1).sub(cover)).mul(3.2).mul(body);
    if (detail) { const f = n3(q.mul(U.scale.mul(3.7)).add(0.37)).g, f2 = n3(q.mul(U.scale.mul(11.3)).add(0.11)).g; d = d.sub(f.oneMinus().mul(0.42).add(f2.oneMinus().mul(0.20)).mul(saturate(d.mul(1.2)).oneMinus())); }
    return saturate(d);
  };

  const march = Fn(() => {
    const p2 = uv().sub(0.5).mul(2 / SCALE), r2 = dot(p2, p2);
    const d = normalize(vec3(p2.x.mul(2), float(1).sub(r2).max(0.012), p2.y.mul(2)));
    const shell = (h) => { const b = d.y.mul(RP); return sqrt(b.mul(b).add(2 * RP * h + h * h)).sub(b); };
    const t0 = shell(LO), t1 = shell(HI), dt = t1.sub(t0).div(STEPS);
    const L = pal.U.sunDir;
    const T = float(1).toVar(), S = float(0).toVar(), A = float(0).toVar(), O = float(0).toVar();
    const jitter = fract(fract(dot(uv().mul(size).floor(), vec2(0.06711056, 0.00583715))).mul(52.9829189).add(U.phase));   // interleaved gradient noise, shifted by half between keyframes, so the crossfade averages it out
    Loop({ start: int(0), end: int(STEPS), type: 'int', condition: '<' }, ({ i }) => {
      If(T.greaterThan(0.012), () => {
        const t = t0.add(dt.mul(float(i).add(jitter)));
        const alt = t.mul(d.y).add(t.mul(t).mul(float(1).sub(d.y.mul(d.y))).div(2 * RP));      // height above a curved ground
        const p = vec3(d.x.mul(t), alt, d.z.mul(t)).toVar();
        const den = density(p, true).toVar();
        If(den.greaterThan(0.004), () => {
          let tau = float(0);
          for (const [s, w] of [[0.10, 0.16], [0.30, 0.26], [0.70, 0.55], [1.5, 1.0]]) tau = tau.add(density(p.add(L.mul(s)), false).mul(w));
          tau = tau.mul(U.sigma);
          const sun = exp(tau.negate()).add(exp(tau.mul(-0.22)).mul(0.28)).mul(exp(den.mul(-3)).oneMinus().mul(0.75).add(0.25));
          const hf = saturate(alt.sub(LO).div(HI - LO)), rho = length(p.xz);
          const amb = mix(float(0.42), float(1), hf).mul(exp(den.mul(-1.3)));
          const inward = vec3(p.x.div(rho).negate(), 0.25, p.z.div(rho).negate());
          const occ = exp(density(p.add(inward.mul(0.30)), false).mul(-2.6));
          const gl = exp(rho.sub(hole).max(0).mul(-1.7)).mul(occ).mul(hf.mul(0.75).add(0.25));
          const step = exp(den.mul(U.sigma).mul(dt).negate()), seen = T.mul(step.oneMinus());
          S.addAssign(sun.mul(seen)); A.addAssign(amb.mul(seen)); O.addAssign(gl.mul(seen)); T.mulAssign(step);
        });
      });
    });
    return vec4(T, S, A, O);
  });

  const mat = new THREE.NodeMaterial(); mat.name = 'env-cloud-march'; mat.depthTest = false; mat.depthWrite = false; mat.fog = false; mat.toneMapped = false; mat.blending = THREE.NoBlending;
  mat.fragmentNode = march();
  const quad = new THREE.QuadMesh(mat); quad.name = 'env-cloud-march';

  const tw = size / G, count = G * G;
  let [older, newer, baking] = maps, tile = 0, spin = 0, boil = 0, primed = false, due = 0;
  const texA = texture(older.rt.texture), texB = texture(newer.rt.texture);
  const V = { turnA: uniform(0), turnB: uniform(0), fade: uniform(1) };
  // draw n tiles of the keyframe being baked
  const render = (n) => {
    const old = renderer.getRenderTarget(), ac = renderer.autoClear, mrt = renderer.getMRT(), rt = baking.rt;
    if (tile === 0) { U.spin.value = baking.spin = spin; U.boil.value = boil; U.phase.value = (U.phase.value + 0.5) % 1; }
    renderer.setMRT(null); renderer.autoClear = false; rt.scissorTest = true; renderer.setRenderTarget(rt);
    for (let k = 0; k < n && tile < count; k++, tile++) { rt.scissor.set((tile % G) * tw, ((tile / G) | 0) * tw, tw, tw); quad.render(renderer); }
    renderer.setRenderTarget(old); renderer.autoClear = ac; renderer.setMRT(mrt);
    if (tile >= count) { tile = 0; [older, newer, baking] = [newer, baking, older]; texA.value = older.rt.texture; texB.value = newer.rt.texture; }
  };
  // one tile every sixtieth of a second, more while a phase change moves the light. By the clock and not by the frame: a screen of 144 Hz would only pay for a sky that turns no differently. Never more than one a frame (or four): a slow machine gets a slower sky, not more work
  const update = (dt, busy) => {
    spin += dt * 0.0045 * pal.now.swirl; boil += dt * 0.0022 * pal.now.swirl;
    if (!primed) refresh(); else if (dt > 0) { due = Math.min(1, due + dt * 62); if (due >= 1) { due = 0; render(busy ? 4 : api.rate); } }
    V.fade.value = tile / count; V.turnA.value = spin - older.spin; V.turnB.value = spin - newer.spin;
  };
  const refresh = () => { primed = true; for (let k = 0; k < 2; k++) { tile = 0; render(count); } V.fade.value = 0; V.turnA.value = V.turnB.value = 0; };   // redraw everything at once (a cut, not a blend)

  // TSL: the four light terms along direction d. Below the horizon it repeats the horizon.
  const sample = (d) => { const y = d.y.max(0.0), h = normalize(vec3(d.x, y, d.z).add(vec3(1e-5, 0, 0)));
    const m = h.xz.div(h.y.add(1)).mul(0.5 * SCALE), at = (a) => { const c = cos(a), s = sin(a); return vec2(m.x.mul(c).sub(m.y.mul(s)), m.x.mul(s).add(m.y.mul(c))).add(0.5); };
    // four taps 0.8 of a texel out: the march's dither is made to average out over 3 x 3 texels; with one tap it shows as a weave where the sky is magnified (the low shots)
    const soft = (t, a) => { const u = at(a).toVar(), e = 0.8 / size; return t.sample(u.add(vec2(e, e))).add(t.sample(u.add(vec2(-e, e)))).add(t.sample(u.add(vec2(e, -e)))).add(t.sample(u.add(vec2(-e, -e)))).mul(0.25); };
    return mix(soft(texA, V.turnA), soft(texB, V.turnB), V.fade); };
  const api = { maps, U, update, refresh, sample, tiles: count, rate: 1 };
  return api;
}
