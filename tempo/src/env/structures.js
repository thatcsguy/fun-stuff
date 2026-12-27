// Everything solid that is not the fighting floor: the rim of the platform and the drum it sits on, the great gears
// under it, twelve hovering hour stones, the ring of colossal blades with pointed arches between them, the Eye
// that hangs behind them, armillary rings turning round the whole place, and the dead city's skyline.
// All of it is unlit-material geometry shaded by hand (key + sky + a lacquer reflection of the sky + fog), so it costs
// almost nothing and never depends on how many lights the game adds.
import * as THREE from 'three';
import { vec2, vec3, float, uniform, mix, smoothstep, saturate, normalize, length, dot, exp, max, min, abs, sin, cos, fract, floor, atan, pow, reflect, step, fwidth, positionWorld, positionLocal, normalWorld, cameraPosition, attribute, instanceIndex } from 'three/tsl';
import { TAU, onDial, flat, lathe, sweep, blade, tagStrip, place, merge } from './geo.js';
import { noise } from './noise.js';
import { worldCoord } from './palette.js';
import { buildRibs } from './ribs.js';
import { createEye } from './eye.js';

export const NO_MIRROR_LAYER = 3;
const hash1 = (n) => fract(sin(n.mul(12.9898).add(78.233)).mul(43758.5453));

export function createStructures(pal, fog, sky, uTime, uBeat, opts = {}) {
  const q = opts.quality ?? 1;
  const root = new THREE.Group(); root.name = 'env-structures';
  const rng = (() => { let s = 0x9e3779b9 >>> 0; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; })();
  const add = (mesh, { mirror = true, shadow = false, name } = {}) => {
    if (name) mesh.name = name; mesh.castShadow = shadow; mesh.receiveShadow = false;
    if (!mirror) mesh.layers.set(NO_MIRROR_LAYER);
    root.add(mesh); return mesh;
  };

  // ---- shading ---------------------------------------------------------------------------------------------------
  const rW = length(positionWorld.xz), wc = worldCoord(rW);
  const shade = ({ albedo, gloss = 0.6, emissive = null, envBoost = 1, bump = null, normal = null, haze = 1 }) => {      // normal: in the world, for a mesh placed in its own shader; haze: its share of the fog
    const N = normal ? normalize(normal) : bump ? normalize(normalWorld.add(bump)) : normalize(normalWorld), V = normalize(cameraPosition.sub(positionWorld));
    const key = pal.U.keyColor.mul(pal.U.keyIntensity);
    const hemi = mix(pal.U.hemiGround, pal.U.hemiSky, N.y.mul(0.5).add(0.5)).mul(pal.U.hemiIntensity).mul(1.7);
    let col = vec3(albedo).mul(key.mul(saturate(dot(N, pal.U.sunDir))).add(hemi).mul(0.32));
    const R = reflect(V.negate(), N);
    const fres = pow(saturate(dot(N, V)).oneMinus(), 3.5).mul(0.85).add(0.10).mul(gloss);
    col = col.add(sky.color(normalize(vec3(R.x, abs(R.y).add(0.02), R.z)), false).mul(fres).mul(envBoost));
    col = col.add(key.mul(pow(saturate(dot(R, pal.U.sunDir)), 48)).mul(gloss).mul(0.22));
    if (emissive) col = col.add(emissive);
    return fog.apply(col, positionWorld, haze);
  };
  const basic = (name, colorNode, extra = {}) => { const m = new THREE.MeshBasicNodeMaterial({ fog: false, ...extra }); m.name = name; m.colorNode = colorNode; return m; };

  // strip lights: aStrip.x is metres from the centre line of the strip (99 where there is none)
  const aStrip = attribute('aStrip', 'vec3');
  const stripMask = (half) => { const fw = fwidth(aStrip.x), w = max(float(half), fw.mul(0.8)); return smoothstep(w.mul(2.0), w.mul(0.2), abs(aStrip.x)).mul(float(half).div(w)); };
  const stripLight = (half, level, seedNode = aStrip.z) => {
    const run = sin(aStrip.y.mul(0.045).sub(uTime.mul(0.9)).add(seedNode.mul(TAU))).mul(0.5).add(0.5);   // a slow pulse climbing the blade
    return pal.mix('strip', wc).mul(stripMask(half)).mul(run.pow(3).mul(0.9).add(0.55)).mul(level).mul(pal.edge(wc, 0.03).mul(3).add(1));
  };
  const lacquer = vec3(0.010, 0.011, 0.014);
  const bladeMat = basic('env-blade', shade({ albedo: lacquer, gloss: 1.0, emissive: stripLight(0.2, 3.4) }));

  // ---- the rim: curb, deck, gear teeth, the drum below ------------------------------------------------------------
  {
    const profile = [[40.0, -0.4], [40.0, 0.30], [40.2, 0.42], [41.3, 0.42], [41.5, 0.22], [44.6, 0.22], [44.6, -0.5], [47.6, -0.5], [47.6, -2.2], [46.2, -3.6], [46.2, -27], [42.5, -32], [29, -45], [17, -53], [17, -430]];
    const g = lathe(profile, q >= 1 ? 240 : 120);
    const turn = atan(positionWorld.x, positionWorld.z.negate()).div(TAU), y = positionWorld.y;
    const cell12 = fract(turn.mul(12).add(0.5)).sub(0.5), arc12 = abs(cell12).mul(rW).mul(TAU / 12);
    const cell120 = abs(fract(turn.mul(120)).sub(0.5)).mul(rW).mul(TAU / 120);
    const grain = noise(vec2(turn.mul(24), y.mul(0.05))).r, streak = noise(vec2(turn.mul(170), y.mul(0.012))).g;
    const plates = smoothstep(0.03, 0.0, cell120).mul(step(40.3, rW));                                   // seams in the deck plating
    const albedo = mix(vec3(0.036, 0.037, 0.043), vec3(0.060, 0.052, 0.045), grain).mul(streak.mul(0.6).add(0.55)).mul(plates.mul(0.6).oneMinus());
    const curb = step(rW, 40.08).mul(smoothstep(0.03, 0.06, y)).mul(smoothstep(0.2, 0.15, y));          // the light at the foot of the curb
    const deckLine = smoothstep(0.07, 0.02, abs(rW.sub(43.05))).mul(step(0.1, y));
    const drum = smoothstep(0.34, 0.14, arc12).mul(step(46.0, rW)).mul(smoothstep(-3.2, -4.2, y)).mul(exp(y.mul(0.03)));   // hour strips running down the drum
    const front = pal.edge(wc, 0.03).mul(3).add(1);
    const emissive = pal.mix('inlay', wc).mul(curb.mul(2.6).add(deckLine.mul(0.5))).mul(pal.U.inlayGain).add(pal.mix('strip', wc).mul(drum).mul(2.2)).mul(front);
    add(new THREE.Mesh(g, basic('env-rim', shade({ albedo, gloss: 0.75, emissive }))), { name: 'env-rim' });

    // teeth round the deck: the platform is the top wheel of the mechanism
    const tooth = flat(new THREE.BoxGeometry(2.7, 1.7, 2.7)), teeth = new THREE.InstancedMesh(tooth, basic('env-teeth', shade({ albedo: vec3(0.045, 0.044, 0.048), gloss: 0.7 })), 60);
    const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    for (let i = 0; i < 60; i++) { const t = (i + 0.5) / 60; onDial(t, 48.7, -1.35, p); e.set(0, -t * TAU, 0); teeth.setMatrixAt(i, m4.compose(p, qt.setFromEuler(e), s)); }
    teeth.frustumCulled = false; add(teeth, { name: 'env-teeth', mirror: false });
  }

  // ---- the great gears under the platform: they advance one tooth on every beat -----------------------------------
  const gears = [];
  {
    const brass = (tone) => shade({ albedo: vec3(0.10, 0.072, 0.036).mul(tone), gloss: 0.8 });
    const mk = (R, y, nTeeth, thick, toothLen, tone, dir) => {
      const grp = new THREE.Group(); grp.position.y = y;
      const ring = lathe([[R - 9, -thick / 2], [R, -thick / 2], [R, thick / 2], [R - 9, thick / 2], [R - 9, -thick / 2]], 96);
      grp.add(new THREE.Mesh(ring, basic('env-gear', brass(tone))));
      const tw = TAU * R / nTeeth * 0.5, teeth = new THREE.InstancedMesh(flat(new THREE.BoxGeometry(tw, thick, toothLen)), basic('env-gear-teeth', brass(tone * 1.1)), nTeeth);
      const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
      for (let i = 0; i < nTeeth; i++) { const t = i / nTeeth; onDial(t, R + toothLen / 2 - 0.2, 0, p); e.set(0, -t * TAU, 0); teeth.setMatrixAt(i, m4.compose(p, qt.setFromEuler(e), s)); }
      teeth.frustumCulled = false; grp.add(teeth);
      grp.traverse((o) => { o.layers.set(NO_MIRROR_LAYER); o.castShadow = false; });
      root.add(grp); gears.push({ grp, step: TAU / nTeeth * dir, angle: 0, vel: 0, target: 0 });
    };
    mk(60, -9.5, 48, 3.2, 5.5, 1.0, 1);
    mk(74, -21, 60, 4.0, 6.5, 0.7, -1);
  }

  // ---- hour stones and loose fragments: blades that hover, like the boss's shards ---------------------------------
  const floaterGeo = tagStrip(blade([[0.02, -9], [0.8, -1], [1.0, 8], [0.85, 15.5], [0.02, 19]], 2.4, 1.05)), floaterList = [];
  const fragAt = (base, spread, n, sMin, sMax) => { for (let i = 0; i < n; i++) { const sc = sMin + rng() * (sMax - sMin); floaterList.push({ p: base.clone().add(new THREE.Vector3((rng() - 0.5) * spread, rng() * spread * 0.9, (rng() - 0.5) * spread)), ry: rng() * TAU, rx: (rng() - 0.5) * 1.6, rz: (rng() - 0.5) * 1.6, s: new THREE.Vector3(sc, sc * (0.5 + rng() * 0.7), sc) }); } };
  {
    for (let k = 0; k < 12; k++) {                    // the twelve hour stones
      const t = k / 12, h = 0.82 + rng() * 0.5;
      floaterList.push({ p: onDial(t, 63 + rng() * 2.5, 3 + rng() * 2.5), ry: -t * TAU, rx: (rng() - 0.5) * 0.10, rz: (rng() - 0.5) * 0.10, s: new THREE.Vector3(1, h, 1) });
    }
  }

  // ---- the crown of ribs and its tracery (ribs.js) ------------------------------------------------------------------
  {
    const ribs = buildRibs(rng, q);
    const y = positionWorld.y, turn = atan(positionWorld.x, positionWorld.z).div(TAU);
    const wear = noise(vec2(turn.mul(36), y.mul(0.024))).g, broad = noise(vec2(turn.mul(9), y.mul(0.010))).r;
    const streak = noise(vec2(turn.mul(150), y.mul(0.006))).r;                                    // rain has run down them for a very long time
    const course = smoothstep(0.10, 0.0, abs(fract(y.div(3.1)).sub(0.5)).mul(3.1)).mul(0.35);     // courses
    const albedo = mix(vec3(0.011, 0.012, 0.016), vec3(0.052, 0.049, 0.050), wear.mul(0.6).add(broad.mul(0.4)).pow(1.6)).mul(streak.mul(0.8).add(0.45)).mul(course.oneMinus());
    // every face is a cut plate: a worn bright bevel, a groove set in from the edge, a slight pillow, hammered metal between
    const aF = attribute('aFace', 'vec4'), edgeM = aF.y.sub(abs(aF.x)), endM = min(aF.z, aF.w.sub(aF.z)), fw = max(fwidth(aF.x), fwidth(aF.z)).max(1e-4), big = smoothstep(1.2, 2.6, aF.y);
    const far = smoothstep(0.7, 0.15, fw);                                                         // detail fades before it can shimmer
    const bevel = smoothstep(max(float(0.22), fw.mul(1.6)), 0, edgeM.add(wear.mul(0.12))).mul(wear.mul(0.9).add(0.35));
    const inset = min(edgeM.sub(0.95), endM.sub(1.3)), groove = smoothstep(max(float(0.10), fw), 0, abs(inset)).mul(big).mul(far), inner = smoothstep(0, 0.12, inset).mul(big);
    const dn = noise(vec2(aF.x.mul(0.10).add(aF.w.mul(0.37)), aF.z.mul(0.10))).rg.sub(0.5).mul(0.34).mul(far);
    const bump = vec3(dn.x, dn.y.mul(0.7), dn.y.add(dn.x).mul(0.5)).add(normalize(cameraPosition.sub(positionWorld)).mul(bevel).mul(-0.25));
    const alb = albedo.mul(groove.mul(0.85).oneMinus()).mul(inner.mul(0.35).add(0.75)).add(vec3(0.17, 0.155, 0.14).mul(bevel));
    add(new THREE.Mesh(ribs.stone, basic('env-ribs', shade({ albedo: alb, bump, gloss: mix(float(0.95), float(0.25), wear).mul(groove.oneMinus()).add(bevel.mul(0.8)), envBoost: bevel.mul(2.2).add(1) }))), { name: 'env-ribs', shadow: true });
    // their lights: a slow pulse, and on every beat a wave that climbs from the drop to the tips
    const f = fract(uBeat), climb = exp(aStrip.y.sub(f.mul(190).sub(20)).div(20).pow2().negate()).mul(f.oneMinus());
    const run = sin(aStrip.y.mul(0.045).sub(uTime.mul(0.6)).add(aStrip.z.mul(TAU))).mul(0.5).add(0.5);
    add(new THREE.Mesh(ribs.strips, basic('env-rib-lights', fog.apply(pal.mix('strip', wc).mul(run.mul(0.7).add(0.45).add(climb.mul(2.6))).mul(1.7).mul(pal.edge(wc, 0.03).mul(3).add(1))))), { name: 'env-rib-lights' });
    for (const t of ribs.tips) fragAt(t, 24, 6, 0.4, 1.5);
  }

  // ---- the shuttered eye that hangs behind the boss (eye.js) ---------------------------------------------------------
  const eye = createEye(pal, fog, uTime, shade, {});
  root.add(eye.group);

  // ---- hovering pieces, one instanced mesh ------------------------------------------------------------------------
  {
    const g = floaterGeo, list = floaterList, mesh = new THREE.InstancedMesh(g, null, list.length);
    const seed = hash1(float(instanceIndex).add(3.1));
    const fw3 = noise(vec2(positionWorld.x.add(positionWorld.z).mul(0.11), positionWorld.y.mul(0.045))).g, chip = noise(vec2(positionWorld.x.sub(positionWorld.z).mul(0.03), positionWorld.y.mul(0.02))).b;
    const cuts = smoothstep(0.09, 0.03, abs(fract(positionLocal.y.div(3.4)).sub(0.5)).mul(3.4));
    const mat = basic('env-floaters', shade({ albedo: mix(vec3(0.012, 0.013, 0.017), vec3(0.075, 0.070, 0.072), smoothstep(0.35, 0.8, fw3.mul(0.6).add(chip.mul(0.4)))).mul(cuts.mul(0.8).oneMinus()), gloss: mix(float(1), float(0.3), smoothstep(0.3, 0.7, fw3)), emissive: stripLight(0.11, 3.0, seed) }));
    mat.positionNode = positionLocal.add(vec3(0, sin(uTime.mul(seed.mul(0.25).add(0.22)).add(seed.mul(40))).mul(0.55), 0));   // each bobs to its own slow count
    mesh.material = mat;
    const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), e = new THREE.Euler();
    list.forEach((o, i) => { e.set(o.rx, o.ry, o.rz, 'YXZ'); mesh.setMatrixAt(i, m4.compose(o.p, qt.setFromEuler(e), o.s)); });
    mesh.frustumCulled = false; add(mesh, { name: 'env-floaters', shadow: true });
  }

  // ---- armillary rings round the whole place, slowly precessing ---------------------------------------------------
  const armillary = [];
  {
    const mk = (R, tiltX, tiltZ, gap, speed, barR) => {
      const pts = [], n = 180, a0 = gap[1], a1 = gap[0] + 1, m = Math.round(n * (a1 - a0));
      for (let i = 0; i <= m; i++) { const a = (a0 + (a1 - a0) * i / m) * TAU; pts.push(new THREE.Vector3(Math.sin(a) * R, 0, Math.cos(a) * R)); }
      const upN = new THREE.Vector3(0, 1, 0);
      const bar = sweep(pts, (s) => barR * Math.min(1, Math.min(s, 1 - s) * 30 + 0.1), 4, { planeNormal: upN, squash: 0.55 });
      const ipts = pts.slice(2, -2).map((p) => p.clone().multiplyScalar((R - barR * 1.05) / R));
      const lineG = sweep(ipts, 0.13, 4, { planeNormal: upN }); const d = new Float32Array(lineG.attributes.position.count * 3); for (let i = 0; i < d.length; i += 3) { d[i] = 0; d[i + 1] = 0; d[i + 2] = R * 0.01; } lineG.setAttribute('aStrip', new THREE.BufferAttribute(d, 3));
      const mesh = new THREE.Mesh(merge([bar, lineG]), bladeMat);
      const tilt = new THREE.Group(); tilt.rotation.set(tiltX, 0, tiltZ); tilt.add(mesh);
      const spin = new THREE.Group(); spin.position.y = 18; spin.add(tilt);
      mesh.castShadow = false; mesh.frustumCulled = false; root.add(spin); armillary.push({ spin, mesh, speed });
    };
    mk(236, 0.62, -0.26, [0.58, 0.70], -0.007, 3.0);
    mk(285, 0.24, 0.40, [0.30, 0.47], 0.004, 4.2);
  }

  // ---- the dead city: a skyline in the fog --------------------------------------------------------------------------
  {
    const tower = merge([
      flat(new THREE.BoxGeometry(1, 1, 1).translate(0, -0.5, 0)),
      flat(new THREE.BoxGeometry(0.62, 0.05, 0.62).translate(0, 0.025, 0)),
      flat(new THREE.BoxGeometry(0.30, 0.05, 0.30).translate(0, 0.075, 0)),
      flat(new THREE.BoxGeometry(0.07, 0.10, 0.07).translate(0.08, 0.15, 0.05)),
    ]);
    const spike = lathe([[0.72, -1], [1.0, -0.22], [0.74, -0.04], [0.02, 0.14]], 6);
    const cityShade = (kind) => {
      const N = normalWorld, wp = positionWorld, side = step(abs(N.y), 0.5);
      const along = wp.x.mul(N.z).sub(wp.z.mul(N.x));                                              // horizontal coordinate on the face
      const cu = along.div(2.7), cv = wp.y.div(3.9), id = floor(cu).mul(7.13).add(floor(cv).mul(3.71)).add(float(instanceIndex).mul(0.731));
      const blurW = smoothstep(0.25, 0.8, max(fwidth(cu), fwidth(cv))), dist = noise(vec2(cv.mul(0.02).add(float(instanceIndex).mul(0.137)), cu.mul(0.03))).r;   // some districts still have power
      const lit = mix(step(0.93, hash1(id)).mul(step(abs(fract(cu).sub(0.5)), 0.2)).mul(step(abs(fract(cv).sub(0.5)), 0.27)), float(0.018), blurW).mul(smoothstep(0.45, 0.65, dist)).mul(side);
      const flick = sin(uTime.mul(hash1(id.add(2.2)).mul(1.5).add(0.3)).add(id)).mul(0.25).add(0.75);
      const lamp = pal.mix('lamp', wc).mul(lit).mul(flick).mul(kind === 0 ? 3.0 : 0.0);
      const seams = smoothstep(0.06, 0.0, abs(fract(wp.y.div(30)).sub(0.5))).mul(side);
      return shade({ albedo: vec3(0.020, 0.021, 0.026).mul(seams.mul(0.5).oneMinus()), gloss: 0.5, emissive: lamp });
    };
    const N1 = Math.round(430 * Math.min(1, q + 0.2)), N2 = Math.round(240 * Math.min(1, q + 0.2));
    const towers = new THREE.InstancedMesh(tower, basic('env-city', cityShade(0)), N1), spikes = new THREE.InstancedMesh(spike, basic('env-city-spikes', cityShade(1)), N2);
    const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const cluster = (t) => 0.55 + 0.45 * Math.sin(t * TAU * 5 + 1.3) * Math.sin(t * TAU * 3 + 0.4);       // districts: denser in some directions
    const fill = (mesh, n, spiky) => {
      let i = 0, guard = 0;
      while (i < n && guard++ < n * 30) {
        const t = rng(), rr = 190 + Math.pow(rng(), 1.15) * 640; if (rng() > cluster(t) + 0.15) continue;
        const w = (spiky ? 9 : 12) + rng() * (spiky ? 16 : 26) * (0.6 + rr / 800), top = -78 + Math.pow(rng(), 2.2) * (46 + rr * 0.13) + (rr > 330 && rng() < 0.035 ? 70 + rng() * 130 : 0);
        onDial(t, rr, top, p); e.set(0, rng() * TAU, 0);
        if (spiky) s.set(w * 0.5, 320 * (0.7 + rng() * 0.6), w * 0.5 * (0.6 + rng() * 0.5)); else s.set(w, top + 330, w * (0.6 + rng() * 0.7));
        mesh.setMatrixAt(i++, m4.compose(p, qt.setFromEuler(e), s));
      }
      mesh.count = i; mesh.frustumCulled = false; mesh.instanceMatrix.needsUpdate = true;
    };
    fill(towers, N1, false); fill(spikes, N2, true);
    add(towers, { name: 'env-city' }); add(spikes, { name: 'env-city-spikes' });
  }

  // ---- motion ------------------------------------------------------------------------------------------------------
  let lastBeat = 0;
  const update = (dt, beat, camera, follow) => {
    eye.update(dt, camera, follow);
    const whole = Math.floor(beat + 1e-4);
    if (whole !== lastBeat) { const n = whole - lastBeat; lastBeat = whole; if (Math.abs(n) <= 4) for (const g of gears) g.target += g.step * n; else for (const g of gears) { g.target += g.step; } }
    for (const g of gears) {                                 // a stiff, slightly under-damped spring: each tick lands with a small knock
      const k = 190, c = 17; g.vel += ((g.target - g.angle) * k - g.vel * c) * Math.min(dt, 0.033); g.angle += g.vel * Math.min(dt, 0.033);
      g.grp.rotation.y = g.angle;
    }
    for (const a of armillary) a.spin.rotation.y += a.speed * dt;
  };

  return { root, update, gears, armillary, eye };
}
