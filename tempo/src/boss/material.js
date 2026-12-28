// QUORUM drawing: instanced shard meshes that read the simulation's `out` buffer; the core (a small star in a cage),
// the light filaments inside the limbs, and the glow behind the body.
//
// The shards use a hand-made light model instead of scene lights:
//   outer face  black lacquer (or pale gold): reflects a fake sky that is always lit from behind the boss as the
//               camera sees it (that is the rim that cuts the silhouette out), one key light, and the core
//   under face  pale lining lit by the core as a point light through the baked gaps, plus its own voice
//   voice       the strip light: emissive HDR, never drawn thinner than about a pixel (it dims instead of shimmering)
// Small shards are lit per vertex (their faces are flat and tiny, so it is nearly exact); plates and blades per pixel.
import * as THREE from 'three';
import { Fn, uniform, uniformArray, attribute, varying, vec2, vec3, vec4, float, int, sin, cos, mix, normalize, cross, dot, length, max, min, smoothstep, saturate, select, pow, reflect, positionGeometry, normalGeometry, storage, positionWorld, cameraPosition, uv, atan, exp, time, sqrt, clamp } from 'three/tsl';
import { qrot } from './tsl.js';
import { KEY_DIR } from './data.js';

export const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

/** scale: how large the figure is drawn (Quorum.scale). The shading below works in the boss's own metres, so the camera is brought into them. */
export function createLook(scale = 1) {
  return {
    camera: cameraPosition.div(scale), camClear: uniform(8 / scale),
    corePos: uniform(V3(0, 7, 0)), coreCol: uniform(V3(1, 0.62, 0.26)), coreInt: uniform(1), coreR: uniform(1.9), coreVisK: uniform(1),
    eyePos: uniform(V3(0, 11, 1)), eyeInt: uniform(0),
    voiceCol: uniform(V3(1, 0.4, 0.09)), voiceMix: uniform(0), voiceGain: uniform(9),
    rimCol: uniform(V3(0.1, 0.42, 0.6)), rimInt: uniform(1), viewDir: uniform(V3(0, 0, -1)),
    keyDir: uniform(KEY_DIR.clone()), keyCol: uniform(V3(0.5, 0.66, 0.9)), keyBake: uniform(1), fillDir: uniform(V3(0, 0.4, 1)), fillCol: uniform(V3(0, 0, 0)),
    skyCol: uniform(V3(0.05, 0.09, 0.14)), groundCol: uniform(V3(0.012, 0.013, 0.017)),
    lacquer: uniform(V3(0.022, 0.024, 0.03)), gold: uniform(V3(0.95, 0.62, 0.25)), under: uniform(V3(0.55, 0.31, 0.13)),
    calm: uniform(0), flashCol: uniform(V3(0.1, 0.42, 0.95)), flash: uniform(0), exposure: uniform(1), quiet: uniform(0), pixel: uniform(0.0007),
  };
}

/** One InstancedBufferGeometry per cut and level of detail, each drawing the shards of that cut. */
export function createShards(sim, data, L, camera) {
  const N = data.shardCount, rows = data.forms.conductor.data, lists = [[], [], [], [], []];
  for (let i = 0; i < N; i++) lists[Math.min(4, Math.max(0, Math.round(rows[i * 20 + 8])))].push(i);
  // in no order, so that the first so many of a list are a fair share of every part of him: the floor's mirror can do with fewer (api.echo)
  for (const l of lists) for (let i = l.length - 1, s = 0x9e3779b9; i > 0; i--) { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; const j = s % (i + 1), t = l[i]; l[i] = l[j]; l[j] = t; }
  let MAX_LEN = 0; for (const id in data.forms) { const d = data.forms[id].data; for (let i = 0; i < N; i++) MAX_LEN = Math.max(MAX_LEN, d[i * 20 + 7]); }
  const out = storage(sim.out.value, 'vec4', N * 5).toReadOnly();
  const sid = attribute('sid', 'float'), matId = attribute('matId', 'float'), b = int(sid).mul(int(5));
  const row = (k) => out.element(b.add(int(k)));

  // local point of the mesh -> world. Voice strips are widened to about a pixel; `thin` is how much they were widened.
  const place = () => {
    const o0 = row(0), o1 = row(1), wm = row(3).w, tm = row(4).x;
    const dist = length(L.camera.sub(o0.xyz)), px = dist.mul(L.pixel);
    const thin = select(matId.greaterThan(1.5), clamp(px.mul(1.15).div(o0.w.mul(wm).mul(0.026)), 1, 5.5), float(1));
    const loose = saturate(row(4).w.sub(1));
    const near = smoothstep(mix(float(1.4), float(5), loose), mix(float(3.7), float(17), loose), dist).mul(mix(float(1), smoothstep(L.camClear.mul(0.5), L.camClear.max(0.001), dist), loose)).mul(smoothstep(-0.9, -0.35, o0.y));      // never fill the lens with one shard, thin out the loose ones near the camera, and draw nothing under the floor
    // and whatever a simulation step does: none longer than the longest there is, nor than a share of its distance (a loose one a tenth, one of the body a half)
    const len = min(o0.w, MAX_LEN), scl = vec3(wm, tm, 1).mul(len).mul(min(near, mix(float(0.5), mix(float(0.1), float(0.022), L.quiet), loose).mul(dist).div(max(len, 0.001))));
    return { scl, thin, wp: qrot(o1, positionGeometry.mul(vec3(thin, 1, 1)).mul(scl)).add(o0.xyz), px };
  };

  const shade = (I) => {        // I: { wp, N, bodyN, flip, glow, energy, dull, col, ao, vis, key, mat, thin, soft }
    const V = normalize(L.camera.sub(I.wp)).toVar(), n = I.N;
    const NV = saturate(dot(n, V)).toVar(), fres = pow(NV.oneMinus(), 4).toVar(), calmK = L.calm.oneMinus().toVar();
    // the core as a point light, let through only where the shell has gaps
    const Lc = L.corePos.sub(I.wp).toVar(), dC = length(Lc).toVar(), Lcn = Lc.div(max(dC, 0.01)).toVar();
    const att = L.coreInt.mul(calmK.mul(0.6).add(0.4)).div(dC.div(L.coreR).pow2().add(0.35)).mul(exp(dC.div(L.coreR).mul(-0.16))).mul(1.15).mul(mix(float(1), I.vis, L.coreVisK)).toVar();
    const NLc = dot(n, Lcn).toVar();
    // second small star in the head
    const Le = L.eyePos.sub(I.wp).toVar(), dE = length(Le).toVar(), attE = L.eyeInt.div(dE.mul(dE).mul(1.6).add(0.12)).toVar(), NLe = dot(n, Le.div(max(dE, 0.01))).toVar();
    // what the lacquer reflects: a dark sky, a black floor, and a broad glow behind the boss from wherever the camera stands
    const R = reflect(V.negate(), n).toVar(), back = saturate(dot(R, L.viewDir)).toVar();
    const env = mix(L.groundCol, L.skyCol, smoothstep(-0.25, 0.5, R.y)).add(L.rimCol.mul(L.rimInt).mul(pow(back, 3).mul(smoothstep(-0.5, 0.25, R.y).mul(0.85).add(0.15)))).mul(I.ao.mul(0.85).add(0.15)).toVar();
    const specW = mix(float(60), float(18), I.soft), specA = mix(float(1), float(0.45), I.soft);
    const keyVis = mix(I.ao, min(I.key, 1), L.keyBake).toVar(), NK = saturate(dot(n, L.keyDir)).mul(keyVis).toVar();      // the baked shadow is only right for the direction it was baked with
    const NF = saturate(dot(n, L.fillDir)).mul(I.ao).toVar(), specF = pow(saturate(dot(n, normalize(L.fillDir.add(V)))), specW).mul(specA).mul(I.ao).mul(L.fillCol).toVar();
    const specK = pow(saturate(dot(n, normalize(L.keyDir.add(V)))), specW).mul(specA).mul(keyVis).mul(L.keyCol).add(specF).toVar();
    const specC = pow(saturate(dot(n, normalize(Lcn.add(V)))), specW.mul(0.7)).mul(specA).mul(saturate(NLc.mul(4))).mul(att).toVar();
    const coreD = L.coreCol.mul(att).mul(saturate(NLc.mul(0.85).add(0.15))).add(L.coreCol.mul(attE).mul(saturate(NLe.mul(0.8).add(0.2)))).toVar();
    const voiceC = mix(I.col, L.voiceCol, L.voiceMix).toVar();
    // outer face
    const black = L.lacquer.mul(NK.mul(L.keyCol).add(NF.mul(L.fillCol)).mul(1.6).add(coreD.mul(2.2)).add(env)).add(env.mul(fres.mul(1.0).add(0.05))).add(specK.mul(0.12)).add(L.coreCol.mul(specC).mul(0.9));
    const envG = mix(vec3(dot(env, vec3(0.3, 0.45, 0.25))), env, 0.08).toVar();
    const goldC = L.gold.mul(envG.mul(0.95).add(NK.mul(L.keyCol).add(NF.mul(L.fillCol)).mul(0.42)).add(specK.mul(0.8)).add(L.coreCol.mul(specC).mul(1.4)).add(coreD.mul(0.6)));
    // `quiet` (the fight's view from above): the loose swarm keeps its place and motion, but its pale gold pieces go dark and its glints are held down, so it reads as one dark cloud and not as confetti
    const hush = L.quiet.mul(select(I.key.greaterThan(1.5), float(1), float(0))).toVar();
    const outer = mix(black, goldC, I.flip.mul(hush.mul(0.75).oneMinus())).add(voiceC.mul(I.glow.pow2()).mul(I.spill).mul(0.6).mul(calmK)).mul(I.dull.mul(0.4).oneMinus()).mul(hush.mul(0.35).oneMinus()).toVar();
    // the counter: blue light on him, not blue paint: bright on the edges, on the side turned to the glow behind him and round the core, deep blue in between; the swarm darker than the body, so that the figure stands out from it
    const blue = L.flashCol.mul(fres.mul(2.8).add(pow(back, 3).mul(1.1)).add(NK.mul(0.34)).add(att.mul(saturate(NLc.mul(0.8).add(0.2))).mul(0.8).min(1.6)).add(I.ao.mul(0.16)).add(0.06)).mul(select(I.key.greaterThan(1.5), float(0.45), float(1))), lit = saturate(L.flash).mul(I.lit), bright = max(L.flash, 1);
    // under face: the lantern lining
    const under = L.under.mul(L.coreCol.mul(att).mul(saturate(NLc.mul(0.7).add(0.3)).pow2()).mul(1.5).add(L.coreCol.mul(attE).mul(saturate(NLe.mul(0.7).add(0.3)))).add(env.mul(0.5)).add(NK.mul(L.keyCol).mul(0.25)))
      .add(voiceC.mul(pow(max(I.glow, 0.0001), 1.6)).mul(I.lining).mul(I.dull.oneMinus()).mul(calmK.mul(0.7).add(0.3))).mul(hush.mul(0.6).oneMinus());      // glowing shards light their own lining: seams, the inside of the chest and the throat
    // strip light
    const voice = voiceC.mul(I.glow.mul(I.glow).add(I.energy.mul(0.22)).mul(L.voiceGain).add(0.012)).mul(I.dull.oneMinus()).mul(calmK.mul(0.82).add(0.18)).div(pow(I.thin, 0.85));
    return mix(select(I.mat.lessThan(0.5), outer, select(I.mat.lessThan(1.5), under, voice)), blue.mul(bright).mul(select(I.mat.lessThan(1.5), float(1), float(2.2))), lit.mul(0.92)).mul(L.exposure);
  };
  const inputs = () => { const o1 = row(1), o2 = row(2), o3 = row(3), o4 = row(4), P = place();
    return { wp: P.wp, N: normalize(qrot(o1, normalGeometry.div(vec3(max(o3.w, 0.05), max(o4.x, 0.05), 1)))), flip: o2.x, glow: o2.y, energy: o2.z, dull: o2.w, col: o3.xyz, ao: o4.y, vis: o4.z, key: select(o4.w.lessThan(0), o4.w.negate().sub(1), o4.w), lit: select(o4.w.lessThan(0), float(0), float(1)), mat: matId, thin: P.thin, soft: smoothstep(0.03, 0.16, P.px.div(row(0).w)), spill: float(0.04), lining: float(0.7) }; };

  const small = new THREE.MeshBasicNodeMaterial({ side: THREE.FrontSide }), large = new THREE.MeshBasicNodeMaterial({ side: THREE.FrontSide });
  for (const m of [small, large]) m.positionNode = Fn(() => place().wp)();
  small.colorNode = varying(Fn(() => { const I = inputs(); I.wp = I.wp.toVar(); I.N = I.N.toVar(); return shade(I); })(), 'vShard');
  {
    const I = inputs(), v = (node, name) => varying(node, name), a = v(vec4(I.flip, I.glow, I.energy, I.dull), 'vA'), c = v(vec4(I.col, I.mat), 'vC'), d = v(vec4(I.ao, I.vis, I.key, I.thin), 'vD');
    const wp = v(I.wp, 'vWp'), lp = v(positionGeometry.xz, 'vLp'), n = v(I.N, 'vN'), soft = v(vec2(I.soft, I.lit), 'vSoft');
    large.colorNode = Fn(() => shade({ wp, N: normalize(n).toVar(), flip: a.x, glow: a.y, energy: a.z, dull: a.w, col: c.xyz, mat: c.w, ao: d.x, vis: d.y, key: d.z, thin: d.w, soft: soft.x, lit: soft.y, spill: exp(lp.x.add(0.012).abs().mul(-75)).mul(0.32).mul(smoothstep(0.62, 0.25, lp.y.abs())).add(0.004), lining: exp(lp.x.abs().mul(-13)).mul(0.6).add(0.05) }))();
  }

  const group = new THREE.Group(); group.name = 'quorum:shards'; group.matrixAutoUpdate = false;
  const mk = (geo, list, name, mat) => {
    const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    g.setAttribute('sid', new THREE.InstancedBufferAttribute(new Float32Array(list), 1)); g.instanceCount = list.length;
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.matrixAutoUpdate = false; m.name = name; m.castShadow = false; m.receiveShadow = false;
    m.onBeforeRender = (r, s, cam) => { g.instanceCount = cam === camera ? list.length : Math.ceil(list.length * api.echo); }; return m;
  };
  const lod0 = [], lod1 = [];
  for (let k = 0; k < 5; k++) {
    if (!lists[k].length) continue;
    const big = k > 2, a = mk(data.cuts.lod0[k], lists[k], 'quorum:cut' + k, big ? large : small); lod0.push(a); group.add(a);
    if (big) { lod1.push(a); continue; }                                       // only 1,271 plates and blades: always the full mesh
    const c = mk(data.cuts.lod1[k], lists[k], 'quorum:cut' + k + '_lod1', small); c.visible = false; lod1.push(c); group.add(c);
  }
  let lod = 0;
  const api = {
    echo: 1,      // the share of the shards that any other camera than the game's draws, which is the mirror's
    group, small, large, lod0, lod1, maxLen: MAX_LEN, counts: lists.map((l) => l.length),
    get lod() { return lod; },
    setLod(n) { if (n === lod) return; lod = n; for (const m of lod0) m.visible = n === 0; for (const m of lod1) m.visible = n === 1; if (n === 0) for (const m of lod0) m.visible = true; },
    triangles() { let t = 0; for (const m of lod ? lod1 : lod0) t += m.geometry.instanceCount * m.geometry.index.count / 3; return t; },
    dispose() { small.dispose(); large.dispose(); for (const m of new Set([...lod0, ...lod1])) m.geometry.dispose(); },
  };
  return api;
}

const additive = (o = {}) => ({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, ...o });

/** The core: a small star in a gold armillary cage, a halo that the shell cuts into shafts, its pool of light on the floor, and the lesser star in the head. */
export function createCore(L, o = {}) {
  const group = new THREE.Group(); group.name = 'quorum:core';
  const U = { open: uniform(1), pulse: uniform(0), halo: uniform(1), pool: uniform(1), eye: uniform(1) };
  const hot = L.coreCol.mul(L.calm.mul(0.5).oneMinus()), white = mix(L.coreCol, vec3(1, 1, 1), 0.6);

  const starGeo = new THREE.IcosahedronGeometry(1, 3), starMat = new THREE.MeshBasicNodeMaterial({ fog: false });
  starMat.colorNode = white.mul(U.pulse.mul(1.2).add(1)).mul(L.calm.mul(0.4).oneMinus()).mul(U.halo.mul(3.6).add(1.9));
  const star = new THREE.Mesh(starGeo, starMat); group.add(star);

  const cage = new THREE.Group(); group.add(cage);
  const cageMat = new THREE.MeshBasicNodeMaterial({ fog: false }); cageMat.colorNode = L.gold.mul(hot).mul(3.4).add(L.gold.mul(0.05));
  const rings = [1.7, 2.1, 2.52].map((r, i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.058, 6, 64), cageMat); m.rotation.set(i * 1.1, i * 0.7, 0); cage.add(m); return m; });

  const haloMat = (gain, eye) => {
    const m = new THREE.SpriteNodeMaterial(additive()), d = uv().sub(0.5).mul(2), r = length(d), a = atan(d.y, d.x);
    const soft = float(1).div(r.mul(20).pow2().add(1)).mul(0.5).add(exp(r.mul(-7)).mul(0.05));
    const ray = (k, sp, ph) => pow(saturate(sin(a.mul(k).add(time.mul(sp)).add(ph)).mul(0.5).add(0.5)), 5);
    const streaks = ray(7, 0.13, 0).add(ray(11, -0.09, 1.7)).add(ray(17, 0.05, 4.1).mul(0.6)).mul(exp(r.mul(-4.2))).mul(eye ? 0 : 0.05);
    m.colorNode = hot.mul(soft.add(streaks)).mul(smoothstep(1.0, 0.5, r)).mul(U.pulse.add(1)).mul(gain); m.opacityNode = float(1); return m;
  };
  const halo = new THREE.Sprite(haloMat(U.open.mul(U.halo))); halo.renderOrder = 5; group.add(halo);

  // pool of light on the floor (FrontSide, so a planar reflection does not show it twice)
  const poolMat = new THREE.MeshBasicNodeMaterial(additive({ side: THREE.FrontSide }));
  { const r = length(uv().sub(0.5).mul(2)); poolMat.colorNode = hot.mul(exp(r.mul(r).mul(-5)).sub(0.0067).max(0)).mul(U.pool).mul(0.10); }
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), poolMat); pool.renderOrder = 1; pool.name = 'quorum:pool';

  const eye = new THREE.Group(); eye.name = 'quorum:eye';
  const eyeMat = new THREE.MeshBasicNodeMaterial({ fog: false }); eyeMat.colorNode = white.mul(U.eye).mul(7);
  const eyeStar = new THREE.Mesh(starGeo, eyeMat); eyeStar.scale.setScalar(0.22); eye.add(eyeStar);
  for (const [r, ax] of [[0.42, 0], [0.5, 1.4]]) { const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.016, 6, 48), cageMat); m.rotation.x = Math.PI / 2 - 0.25 + ax; eye.add(m); }
  const eyeHalo = new THREE.Sprite(haloMat(U.eye.mul(0.7), true)); eyeHalo.scale.setScalar(5); eyeHalo.renderOrder = 5; eye.add(eyeHalo);

  const light = o.light === false ? null : new THREE.PointLight(0xffb45c, 0, 70, 2); if (light) group.add(light);
  return {
    group, pool, light, star, halo, eye, U, cage,
    /** pos: world position; s: star radius in metres; k: 0..1 visibility */
    update(dt, pos, s, k, col, calm, lightPower) {
      group.position.copy(pos); star.visible = cage.visible = halo.visible = k > 0.001;      // never the group: its lamp would leave the scene with it, and every material in the arena would be built again (1.3 s)
      star.scale.setScalar(Math.max(1e-3, s * k)); cage.scale.setScalar(Math.max(1e-3, s * k)); halo.scale.setScalar(s * 44); U.open.value = k;
      rings[0].rotation.x += dt * 0.9; rings[1].rotation.y += dt * 0.7; rings[2].rotation.z += dt * 0.5; rings[2].rotation.x += dt * 0.31;
      const h = Math.max(0.5, pos.y); pool.position.set(pos.x, 0.035, pos.z); pool.scale.setScalar(8 + h * 1.5); U.pool.value = k * 30 / (h * h + 26) * (s / 0.42); pool.visible = k > 0.01;
      if (light) { light.color.setRGB(col.x, col.y, col.z); light.intensity = lightPower * k * (1 - 0.55 * calm); }
    },
    dispose() { starGeo.dispose(); for (const m of [starMat, cageMat, halo.material, poolMat, eyeMat, eyeHalo.material]) m.dispose(); rings.forEach((m) => m.geometry.dispose()); pool.geometry.dispose(); },
  };
}

/** Light filaments: camera-facing ribbons along up to `max` points; a point with width 0 breaks the line. */
export function createFilaments(L, cap = 260) {
  const pts = Array.from({ length: cap + 1 }, () => new THREE.Vector4()), P = uniformArray(pts, 'vec4');
  const g = new THREE.BufferGeometry(), pos = new Float32Array((cap - 1) * 4 * 3), ix = [];
  for (let i = 0; i < cap - 1; i++) { for (let k = 0; k < 4; k++) { pos[(i * 4 + k) * 3] = i + (k >> 1); pos[(i * 4 + k) * 3 + 1] = (k & 1) * 2 - 1; pos[(i * 4 + k) * 3 + 2] = i; } const a = i * 4; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(ix);
  const gain = uniform(1), m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false });
  m.positionNode = Fn(() => {
    const i = int(positionGeometry.x), s = int(positionGeometry.z), A = P.element(s).toVar(), B = P.element(s.add(int(1))).toVar(), p = P.element(i).toVar();
    const T = normalize(B.xyz.sub(A.xyz).add(vec3(1e-5, 2e-5, 0))), view = L.camera.sub(p.xyz).toVar(), side = normalize(cross(T, view).add(vec3(0, 1e-6, 0)));
    const w = max(p.w, length(view).mul(L.pixel).mul(0.8)).mul(select(A.w.greaterThan(0.0001).and(B.w.greaterThan(0.0001)), 1, 0));
    return p.xyz.add(side.mul(w).mul(positionGeometry.y));
  })();
  const c = varying(positionGeometry.y);
  m.colorNode = mix(L.voiceCol, L.coreCol, 0.35).mul(c.mul(c).oneMinus().mul(0.8).add(0.35)).mul(gain).mul(L.calm.mul(0.7).oneMinus()).mul(4.2);
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.name = 'quorum:filaments';
  let n = 0;
  return { mesh, gain, begin() { n = 0; }, add(x, y, z, w) { if (n < cap) pts[n++].set(x, y, z, w); }, cut() { if (n < cap && n > 0) { const q = pts[n - 1]; pts[n++].set(q.x, q.y, q.z, 0); } }, end() { for (let i = n; i <= cap; i++) pts[i].set(0, -50, 0, 0); mesh.visible = n > 0; g.setDrawRange(0, Math.max(6, (n - 1) * 6)); }, dispose() { g.dispose(); m.dispose(); } };
}

/** A wide soft glow that always hangs behind the boss as the camera sees it: lit fog, so the black body reads as a silhouette. */
export function createBackGlow(L) {
  const U = { k: uniform(1) }, m = new THREE.SpriteNodeMaterial(additive({ depthTest: true })), d = uv().sub(0.5).mul(2), r = length(d);
  m.colorNode = L.rimCol.mul(exp(r.mul(r).mul(-4.2)).sub(0.015).max(0)).mul(smoothstep(0, 8, positionWorld.y)).mul(U.k).mul(L.calm.mul(0.5).oneMinus()); m.opacityNode = float(1);
  const s = new THREE.Sprite(m); s.renderOrder = -5; s.name = 'quorum:backglow';
  return { mesh: s, U, update(from, centre, size, k) { const v = _v.copy(centre).sub(from); const l = v.length(); s.position.copy(centre).addScaledVector(v, (size * 0.45) / Math.max(l, 0.1)); s.scale.setScalar(size * 2.2); U.k.value = k; s.visible = k > 0.001; }, dispose() { m.dispose(); } };
}
const _v = V3(0, 0, 0);
