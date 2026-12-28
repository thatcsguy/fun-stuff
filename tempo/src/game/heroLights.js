// The hero's lights as a display (docs/notes/hero-b-duelist.md): the spine is lit, and beats in Last Light, the two bars go dark for the length of a dodge, the coat
// piping flares on a dash, the eyes on a counter and in Last Light, the blade's edge on a strike. A model without these
// materials gets null and nothing happens. Runs on real time, so a flare plays through a hit-stop.

import * as THREE from 'three';
import { attribute, float, uniform, uniformArray, vec3, normalViewGeometry, positionViewDirection, materialEmissive, saturate, smoothstep, mix } from 'three/tsl';
import { CFG } from '../core/config.js';

const damp = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));
const NAMES = [0, 1, 2, 3, 4].map((i) => 'light_spine_' + i).concat('light_dodge_0', 'light_dodge_1', 'light_tail_piping', 'light_blade_edge', 'light_mask_line');

/**
 * The small lamps on his body are nine meshes, a few triangles each, and every mesh costs as much to hand to the graphics card as his whole coat does, twice over with the mirror. Drawn as one here: the same
 * triangles, each with the number of the lamp it belongs to. The nine stay in the model, hidden, and their materials stay what everything else sets. To be called once everybody who wants the model as it was loaded has had it (the cut-in's copy).
 */
export function mergeLamps(model) {
  const parts = []; model.traverse((o) => { if (o.isSkinnedMesh && o.visible && /^light_(spine|dodge|dock|trim)/.test(o.material.name)) parts.push(o); }); const a = parts[0];
  const alike = (o) => { const m = o.material, n = a.material; return o.parent === a.parent && o.skeleton === a.skeleton && o.bindMatrix.equals(a.bindMatrix) && o.geometry.index && !o.morphTargetInfluences && m.emissive.equals(n.emissive) && m.color.equals(n.color) && m.roughness === n.roughness && m.metalness === n.metalness && m.side === n.side && !m.map && !m.emissiveMap; };
  if (parts.length < 2 || !parts.every(alike)) return null;
  const verts = parts.reduce((n, o) => n + o.geometry.attributes.position.count, 0), g = new THREE.BufferGeometry(), lamp = new Float32Array(verts), index = []; let at = 0;
  for (const k of ['position', 'normal', 'skinIndex', 'skinWeight']) { const src = a.geometry.attributes[k], out = new THREE.BufferAttribute(new src.array.constructor(verts * src.itemSize), src.itemSize); let o = 0; for (const q of parts) { const b = q.geometry.attributes[k]; for (let i = 0; i < b.count; i++, o++) for (let j = 0; j < b.itemSize; j++) out.setComponent(o, j, b.getComponent(i, j)); } g.setAttribute(k, out); }
  parts.forEach((o, n) => { const q = o.geometry, c = q.attributes.position.count; lamp.fill(n, at, at + c); for (let i = 0; i < q.index.count; i++) index.push(at + q.index.getX(i)); at += c; });
  g.setAttribute('lamp', new THREE.BufferAttribute(lamp, 1)); g.setIndex(index);
  const m = a.material.clone(), U = uniformArray(parts.map((o) => o.material.emissiveIntensity), 'float'), c = a.material.emissive; m.name = 'hero_lamps'; m.emissiveNode = uniform(new THREE.Color().copy(c)).mul(U.element(attribute('lamp', 'float').add(0.5).toInt()));
  const o = new THREE.SkinnedMesh(g, m); o.name = 'hero_lamps'; o.bindMode = a.bindMode; o.bind(a.skeleton, a.bindMatrix); o.position.copy(a.position); o.quaternion.copy(a.quaternion); o.scale.copy(a.scale); o.frustumCulled = false; o.castShadow = false; o.receiveShadow = a.receiveShadow; o.renderOrder = a.renderOrder; o.layers.mask = a.layers.mask;
  a.parent.add(o); for (const q of parts) q.visible = false;
  return { mesh: o, update() { for (let i = 0; i < parts.length; i++) U.array[i] = parts[i].material.emissiveIntensity; } };
}

export function createHeroLights(model, bus) {
  const L = {}; model.traverse((o) => { if (o.isMesh && NAMES.includes(o.material.name) && !L[o.material.name]) L[o.material.name] = { m: o.material, full: o.material.emissiveIntensity, k: 1 }; });
  // The edge light: he is some 70 pixels tall in the fight, so what tells him from the floor is his outline. A cold rim, as from a lamp above and behind him; nothing but a term
  // on top of what his materials glow with, so no lamp is added to the scene. The cut-in's own copy of him does not get it (materials are copied without their nodes).
  const uRim = uniform(0);
  { const n = normalViewGeometry /* the plain shape: the fine grain of the cloth would only sparkle at this size */, edge = saturate(float(1).sub(saturate(n.dot(positionViewDirection)))).pow(2.4), rim = vec3(0.6, 0.88, 1).mul(edge).mul(mix(float(0.3), float(1), smoothstep(-0.3, 0.6, n.y))).mul(uRim), done = new Set();
    model.traverse((o) => { if (o.isMesh && o.material.isMeshStandardMaterial && !o.material.transparent && !/^light_/.test(o.material.name) && !done.has(o.material)) { done.add(o.material); o.material.emissiveNode = materialEmissive.add(rim); } }); }
  if (!Object.keys(L).length) return null;
  const mask = model.getObjectByName('mask_light'), morph = mask && mask.morphTargetDictionary ? { w: mask.morphTargetInfluences, d: mask.morphTargetDictionary } : null;
  const set = (n, want, rate, dt) => { const l = L[n]; if (l) { l.k = damp(l.k, want, rate, dt); l.m.emissiveIntensity = l.full * l.k; } };
  let dash = 0, eyes = 0, edge = 0, time = 0;
  bus.on('player:dodge', () => { dash = 1; });
  bus.on('player:slash', (e) => { edge = Math.max(edge, e.big ? 1 : 0.65); });
  bus.on('player:counter', () => { edge = 1; eyes = 1; });
  bus.on('tempoBreak:cut', () => { edge = 1; });
  return {
    get levels() { const o = {}; for (const n in L) o[n] = +L[n].k.toFixed(2); return o; },
    /** shot: how far the camera is in an authored shot (0 = the fight's own view), which keeps the light it was made with. */
    update(dt, player, shot = 0) {
      uRim.value = CFG.player.rim * 1.7 * (1 - Math.min(1, shot)) * (player.state === 'dead' ? 0.3 : 1);
      time += dt; dash = Math.max(0, dash - dt * 2.2); eyes = Math.max(0, eyes - dt * 0.9); edge = Math.max(0, edge - dt * 3.5);
      const cine = player.state === 'cine', dead = player.state === 'dead', dim = dead ? 0.1 : 1;
      for (let i = 0; i < 5; i++) set('light_spine_' + i, dim * (cine ? 1.35 + 0.35 * Math.sin(time * 7) : 0.8), 10, dt);
      const ready = player.t >= player.dodge.readyAt; for (let i = 0; i < 2; i++) set('light_dodge_' + i, dim * (ready ? 1 : 0.04), 18, dt);      // lit: he can dodge
      set('light_tail_piping', dim * (0.8 + 2.2 * dash + (cine ? 0.8 : 0)), 20, dt); set('light_blade_edge', dim * (0.75 + 1.1 * edge + (cine ? 0.5 : 0)), 26, dt);
      const e = Math.max(eyes, cine ? 1 : 0); set('light_mask_line', dim * (1 + 1.6 * e), 22, dt);
      if (morph) { if (morph.d.flare != null) morph.w[morph.d.flare] = damp(morph.w[morph.d.flare], e, 18, dt); if (morph.d.narrow != null) morph.w[morph.d.narrow] = damp(morph.w[morph.d.narrow], player.parryActive && !e ? 1 : 0, 18, dt); }
    },
  };
}
