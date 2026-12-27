// The Eye: a colossal shuttered eye, 170 m across and made of the same black shards as the boss, that hangs beyond the ribs. It rides slowly round the horizon, so that it always ends up behind
// the boss as the camera sees it, and foreshadows his last form. Shut, only a seam of light shows between the lids.
//
// One number opens it: `open`, 0 shut .. 1 wide open (arena.setEye(open, seconds)). The lids breathe, a slow wave lifts their scales, and two loose streams of shards circle it.
// It is about 1,300 shards of ten triangles in two draws, placed in the vertex shader from a few numbers each, and one quad behind them: the light within, the ball and the iris, and the glow in the wet air.
// No compute: it is the same with WebGL2.
import * as THREE from 'three';
import { vec2, vec3, vec4, float, uniform, mix, smoothstep, saturate, length, dot, cross, normalize, exp, max, min, abs, sign, sin, cos, fract, floor, atan, fwidth, positionLocal, positionWorld, normalLocal, modelWorldMatrix, attribute, select, varying } from 'three/tsl';
import { TAU, flat } from './geo.js';

const W = 84, UP = 40, LOW = 27, SEAM = -7, BULGE = 21;      // m: half its width, the outline over and under the middle, where the lids meet, how far the ball stands out
const IRIS = 21, BALL = 56, BAY = Math.PI / 6;

// the common shard: a cut kite, one unit long with its tip at +Z, +Y its outer face with a ridge that carries the light, X its width
function shardGeometry() {
  const tip = [0, 0, 0.5], tail = [0, 0, -0.5], L = [-0.5, 0, -0.06], R = [0.5, 0, -0.06], A = [0, 0.5, 0.14], B = [0, 0.5, -0.26], pos = [];
  for (const t of [[tip, L, A], [L, B, A], [L, tail, B], [tip, A, R], [R, A, B], [R, B, tail], [tip, R, L], [tail, L, R]]) for (const v of t) pos.push(...v);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return flat(g);
}

export function createEye(pal, fog, uTime, shade, opts = {}) {
  const DIST = opts.distance ?? 190, Y = opts.height ?? 64;
  const U = { open: uniform(0), gain: uniform(1), look: uniform(new THREE.Vector2()) };       // open: with the breathing in it
  const group = new THREE.Group(); group.name = 'env-eye';
  let seed = 0x51ed27; const rng = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };
  const base = shardGeometry(), a0 = attribute('a0', 'vec4'), a1 = attribute('a1', 'vec4'), a2 = attribute('a2', 'vec2');      // a1: length, width, thickness, a random number; a2: light on its ridge, gold

  const instanced = (rows, name, radius) => {
    const g = new THREE.InstancedBufferGeometry(), A = [[], [], []]; for (const k of ['position', 'normal']) g.setAttribute(k, base.attributes[k]); g.instanceCount = rows.length;
    for (const r of rows) { A[0].push(...r[0]); A[1].push(...r[1]); A[2].push(...r[2]); } [4, 4, 2].forEach((n, i) => g.setAttribute('a' + i, new THREE.InstancedBufferAttribute(new Float32Array(A[i]), n)));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), radius); const m = new THREE.Mesh(g, null); m.name = name; group.add(m); return m;
  };
  // a shard at c, its tip towards f, its outer face towards n; `near`: light that falls on it from the seam
  const material = (name, c, f, n, near) => {
    const F = normalize(f), X = normalize(cross(n, F)), N = cross(F, X), p = positionLocal, q = normalLocal, m = new THREE.MeshBasicNodeMaterial({ fog: false }); m.name = name;
    m.positionNode = c.add(X.mul(p.x.mul(a1.y))).add(N.mul(p.y.mul(a1.z))).add(F.mul(p.z.mul(a1.x)));
    const nw = varying(modelWorldMatrix.mul(vec4(X.mul(q.x.div(a1.y)).add(N.mul(q.y.div(a1.z))).add(F.mul(q.z.div(a1.x))), 0)).xyz), side = varying(p.x.mul(a1.y)), along = varying(p.z), top = varying(p.y), lit = varying(a2.x), gold = varying(a2.y), warm = varying(near), id = varying(a1.w);
    const fw = fwidth(side).max(1e-4), w = max(float(0.16), fw.mul(0.8)), ridge = smoothstep(w.mul(1.9), w.mul(0.3), abs(side)).mul(float(0.16).div(w)).mul(smoothstep(0.02, 0.1, top)).mul(smoothstep(0.46, 0.2, abs(along)));
    const slow = sin(uTime.mul(0.5).add(id.mul(TAU))).mul(0.35).add(0.65), light = pal.mix('eye', 0.45);
    const emissive = light.mul(ridge.mul(lit).mul(slow).mul(3.2).add(warm)).mul(U.gain).mul(pal.edge(0.45, 0.03).mul(4).add(1));
    m.colorNode = shade({ albedo: mix(vec3(0.010, 0.011, 0.014).mul(id.mul(0.8).add(0.6)), vec3(0.34, 0.24, 0.13), gold), gloss: 0.42, normal: nw, emissive, haze: 0.2 });      // darker and clearer than its distance would have it: it must stand out from the storm
    return m;
  };

  // ---- the lids: rows of scales from the outline to the edge, each row's tips over the next row's backs; and the lashes, outward from the outline ----------------------------------------------
  const rows = [], columns = 62;
  for (const [side, n, len] of [[1, 8, 15], [-1, 4, 10]]) for (let r = 1; r <= n; r++) for (let i = 0; i <= columns; i++) {
    const u = ((i + (r % 2) * 0.5) / columns * 2 - 1) * 0.985; if (Math.abs(u) > 0.985) continue; const s = 1 - u * u, last = r === n, k = 0.38 + 0.62 * Math.sqrt(s), h = rng();
    rows.push([[u, r / n, side, 0], [len * k * (last ? 1.1 : 1), 4.3 * (0.6 + 0.4 * k) * (last ? 1.5 : 1.06), 1.5, h], [last ? 0.12 : h > 0.93 ? 0.4 : 0.02, !last && r === 1 && i % 5 === 0 ? 0.8 : 0]]);
  }
  for (const [side, n, len] of [[1, 27, 34], [-1, 21, 15]]) for (let i = 0; i < n; i++) { const u = (i / (n - 1) * 2 - 1) * 0.93, s = 1 - u * u, big = i % 2 === 0; rows.push([[u, -1, side, 0], [len * (0.42 + 0.58 * s) * (big ? 1 : 0.6), big ? 4.4 : 3, 2.4, rng()], [big ? 1 : 0.1, big ? 0 : 0.55]]); }
  {
    const u = a0.x, v = a0.y, side = a0.z, s = u.mul(u).oneMinus(), lash = v.lessThan(0), upper = side.greaterThan(0);
    const out = select(upper, float(UP), float(-LOW)).mul(s), seam = float(SEAM).mul(s), edge = mix(seam.sub(side.mul(0.9).mul(s)), out.mul(0.9), select(upper, U.open, U.open.sqrt()));      // shut, the two edges reach past each other. The lower lid goes first: a slit is a level heavy lid over a curve, a gaze and not a grin
    const y = select(lash, out.add(side.mul(2)), mix(out, edge, v)), tx = u.mul(W).mul(select(lash, float(1), mix(float(1.03), float(1), v)));
    const ball = (x, yy) => max(x.mul(x).oneMinus(), 0).mul(yy.div(BALL).pow2().oneMinus()).mul(BULGE);
    const flatU = floor(u.mul(4.5)).add(0.5).div(4.5), nu = mix(u, flatU, 0.75), ny = mix(y, floor(y.div(11)).add(0.5).mul(11), 0.6);      // scales lie in flat fields, as on the boss: one field, one facet of light
    const wave = sin(u.mul(8).add(y.mul(0.09)).sub(uTime.mul(0.42))).mul(0.10);                                                             // the slow life in them
    const nrm = normalize(vec3(nu.mul(BULGE * 2.6 / W).mul(ny.div(BALL).pow2().oneMinus()), nu.mul(nu).oneMinus().mul(ny).mul(BULGE * 2.6 / (BALL * BALL)).sub(side.mul(-0.16)).add(wave), 1));
    const down = vec3(u.mul(-0.10), side.negate(), 0), fLid = down.sub(nrm.mul(dot(down, nrm))).add(nrm.mul(0.12)), rise = mix(float(0.62), float(1.0), U.open);
    const fLash = normalize(vec3(u.mul(1.25), side.mul(s.mul(0.75).add(0.35)).mul(rise), 0.22)), f = select(lash, fLash, fLid), F = normalize(f);
    const tip = vec3(tx, y, ball(u, y).add(v.mul(0.5))), c = select(lash, vec3(tx, y, 1).add(F.mul(a1.x.mul(0.42))), tip.sub(F.mul(a1.x.mul(0.5))));
    const spill = select(lash, float(0), exp(abs(y.sub(edge)).mul(-0.20)).mul(exp(u.mul(3.4).pow2().negate()).mul(1.3).add(0.12)).mul(s).mul(0.04));
    const m = instanced(rows, 'env-eye-lids', 135); m.material = material('env-eye-lids', c, f, select(lash, vec3(0, 0, 1), nrm), spill);
  }

  // ---- two loose streams of shards round it --------------------------------------------------------------------------------------------------------------------------------------------------
  {
    const list = []; for (let i = 0; i < 560; i++) { const ring = i % 5 < 3 ? 0 : 1, clump = Math.floor(rng() * 7), a = (clump + 0.5 + (rng() + rng() - 1) * 0.62) / 7 * TAU, L = 1.8 + rng() * rng() * 5; list.push([[a, (rng() + rng() + rng() - 1.5) * 9, ring, rng()], [L, L * 0.30, L * 0.12, rng()], [rng() > 0.8 ? 0.8 : 0, rng() > 0.93 ? 0.8 : 0]]); }
    const ring = a0.z, way = mix(float(1), float(-1), ring), a = a0.x.add(uTime.mul(mix(float(0.020), float(0.034), a0.w)).mul(way)), rad = a0.y.add(sin(uTime.mul(0.3).add(a0.w.mul(TAU))).mul(1.2));
    const A = mix(float(112), float(120), ring).add(rad), B = mix(float(62), float(74), ring).add(rad.mul(0.7)), tilt = mix(float(0.7), float(-0.6), ring);
    const c = vec3(cos(a).mul(A), sin(a).mul(B).add(cos(a).mul(tilt).mul(10)), sin(a.add(tilt)).mul(26).add(a0.w.mul(8)).sub(8));
    const f = vec3(sin(a).mul(A).negate(), cos(a).mul(B).sub(sin(a).mul(tilt).mul(10)), cos(a.add(tilt)).mul(26)).mul(way), roll = uTime.mul(a1.w.mul(0.5).add(0.1)).add(a1.w.mul(40));
    const m = instanced(list, 'env-eye-streams', 150); m.material = material('env-eye-streams', c, f, vec3(sin(roll).mul(0.6), cos(roll).mul(0.6), 0.8), float(0));
  }

  // ---- the quad behind: the ball, the iris and the light within, which the lids cover; round them a glow in the wet air, and the sky a little dimmed so that it all stands out -------------------
  {
    const p = positionLocal.xy, u = p.x.div(W), s = u.mul(u).oneMinus(), h = select(p.y.greaterThan(0), float(UP), float(LOW)), y01 = p.y.div(h), q = length(vec2(u.mul(0.92), y01.mul(0.8)));
    const fw = fwidth(p.y).max(1e-3), inside = smoothstep(fw, fw.negate(), abs(p.y).sub(s.mul(h).sub(0.8))).mul(smoothstep(1, 0.97, abs(u)));
    const o = U.open, d = p.sub(vec2(U.look.x, mix(float(SEAM), U.look.y.add(3), smoothstep(0.1, 0.7, U.open)))), r = length(d).div(IRIS), ang = atan(d.x, d.y).div(TAU);
    // iris: nine leaves of a shutter, a hot pupil that is a slit first and round when it is wide open
    const leaf = abs(fract(ang.mul(9).add(r.mul(0.55)).sub(uTime.mul(0.004))).sub(0.5)).mul(r), blade2 = abs(fract(ang.mul(27).add(r.mul(1.65))).sub(0.5)).mul(r);
    const inIris = smoothstep(1.0, 0.97, r), lines = smoothstep(0.07, 0.0, leaf).mul(1.3).add(smoothstep(0.10, 0.0, blade2).mul(0.22)), pupil = exp(length(vec2(d.x.mul(mix(float(2.2), float(1), o)), d.y)).div(IRIS).pow2().mul(-14));
    const rim = smoothstep(0.05, 0.0, abs(r.sub(1))).mul(o.mul(4).min(1.1)), glowIn = exp(r.mul(-1.4)).mul(0.6);
    const eyeLight = inIris.mul(lines.add(0.05)).add(rim).add(pupil.mul(5)).add(glowIn);
    const seamLight = exp(abs(p.y.sub(s.mul(SEAM))).mul(-0.22)).mul(exp(u.mul(3).pow2().negate()).mul(0.9).add(0.14)).mul(s).mul(o.mul(2.5).oneMinus().max(0)).mul(sin(p.x.mul(0.06).sub(uTime.mul(0.35))).mul(0.25).add(0.85)).mul(1.7);
    const halo = exp(q.mul(q).mul(-1.7)).mul(0.17).add(exp(abs(q.sub(0.85)).mul(-5)).mul(0.05)).mul(smoothstep(1.75, 1.0, q));
    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending }); mat.name = 'env-eye-light'; mat.blendSrc = THREE.OneFactor; mat.blendDst = THREE.OneMinusSrcAlphaFactor;
    mat.opacityNode = max(inside.mul(0.96), smoothstep(1.7, 0.7, q).mul(0.40)).mul(U.gain.min(1));
    mat.colorNode = pal.mix('eye', saturate(q.mul(0.3).add(0.3))).mul(mix(halo, eyeLight.mul(smoothstep(0.02, 0.09, o)).mul(1.5).add(seamLight), inside)).mul(U.gain).mul(fog.amount(positionWorld).oneMinus().mul(0.75).add(0.25)).mul(pal.edge(saturate(q.mul(0.3).add(0.3)), 0.03).mul(4).add(1));
    const light = new THREE.Mesh(new THREE.PlaneGeometry(W * 3.4, 190), mat); light.name = 'env-eye-light'; light.renderOrder = -20; group.add(light);
  }

  // ---- motion ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
  let az = Math.PI, set = false, open = opts.open ?? 0.1; const go = { from: open, to: open, t: 1, T: 1 };
  const update = (dt, camera, follow) => {
    const t = uTime.value; if (go.t < 1) { go.t = Math.min(1, go.t + dt / go.T); const e = go.t * go.t * (3 - 2 * go.t); open = go.from + (go.to - go.from) * e; }
    U.open.value = Math.max(0, Math.min(1, open + (0.010 + 0.009 * Math.sin(t * 0.55) + 0.004 * Math.sin(t * 1.31)) * (1 - open * 0.6)));      // it breathes: about 11 s
    U.look.value.set(Math.sin(t * 0.11) * 5 + Math.sin(t * 0.37) * 1.5, Math.sin(t * 0.17) * 1.5);
    if (follow && camera) {                                    // glide round to sit opposite the camera; ease in, never faster than about 14 degrees a second
      let want = Math.atan2(-camera.position.x, -camera.position.z); const bay = Math.round(want / BAY) * BAY, off = (want - bay) / (BAY / 2); want = bay + off * off * off * (BAY / 2);      // it lingers in the arches (one every 30 degrees) and is quick past the ribs, which would hide the iris
      if (camera.position.x ** 2 + camera.position.z ** 2 > 16) {
        let d = want - az; d = Math.atan2(Math.sin(d), Math.cos(d));
        if (!set) { az = want; set = true; } else az += Math.sign(d) * Math.min(Math.abs(d) * 0.55, 0.25) * dt;
      }
    }
    group.position.set(Math.sin(az) * DIST, Y + Math.sin(t * 0.21) * 1.1, Math.cos(az) * DIST); group.rotation.set(0.16, az + Math.PI, 0, 'YXZ');      // bent a little down, towards the floor
  };
  update(0, null, false);
  return { group, U, update, snap: () => { set = false; }, get open() { return open; }, setOpen(v, seconds = 0) { v = Math.max(0, Math.min(1, v)); go.from = open; go.to = v; go.T = seconds; go.t = seconds > 0 ? 0 : 1; if (!(seconds > 0)) open = v; } };
}
