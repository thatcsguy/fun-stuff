// Everything slow happens while the loading lamp is up: shaders are built, textures sent, and every object a zone will ever show is drawn once,
// so that a reveal never has to wait for the graphics card. Also the room's own reflections, made ahead for each state of the light and blended.
import * as THREE from 'three';
import { G, clamp } from './glsl.js';
import { lap } from './load.js';
import { bar, breathe, idle } from './slice.js';
import { shaders, settled, textures, draw, record, replay } from './prepare.js';

// three.js draws every shadow with one shared material and picks its shader again whenever a boned thing follows a plain one, from whatever the lights
// and the last object happened to be. New shaders then turn up at any moment. One material per kind of object is settled once and for all.
const shades = new Map(), SIDE = { 0: 1, 1: 0, 2: 2 }, blind = (m) => { for (const k of ['map', 'alphaMap']) Object.defineProperty(m, k, { get: () => null, set() {} }); return m; }; // a solid shadow never looks at the picture on its object; three.js would keep the last one, even after its zone is gone
function settleShadows(scene) {
  scene.traverse((o) => {
    const m = o.material; if (!o.isMesh || !(o.castShadow || o.userData.shadow_only) || !m || Array.isArray(m) || o.customDepthMaterial || m.alphaTest > 0 || m.alphaToCoverage || m.displacementMap) return; const g = o.geometry, k = [m.shadowSide ?? m.side, !!o.isSkinnedMesh, !!o.isInstancedMesh, (g.morphAttributes.position || []).length].join();
    if (!shades.has(k)) shades.set(k, [new THREE.MeshDepthMaterial(), new THREE.MeshDistanceMaterial()].map(blind).map((q) => { q.side = m.shadowSide ?? SIDE[m.side]; q.fresh = o; return q; })); [o.customDepthMaterial, o.customDistanceMaterial] = shades.get(k);
  });
}

// their shaders, built side by side with all the others
function shadowShaders() {
  const T = []; for (const L of shades.values()) for (const m of L) if (m.fresh) { const q = m.fresh.clone(false); m.fresh = null; q.material = m; T.push(q); }
  return T;
}

const hasLight = (o) => { let k = false; o.traverse((q) => { if (q.isLight) k = true; }); return k; };

// The flight's pictures. Its cloud shaders write two pictures at once, which the browser on Windows only builds when they first draw (1.6 s, on the graphics
// thread): asked for early, that happens while the other shaders are being built elsewhere.
export async function flightPictures(game) {
  const s = game.stage, r = s.renderer, gl = r.getContext(), was = r.getRenderTarget(), ac = r.autoClear, m0 = s.quad.material;
  const F = game.flight; if (F && F.storm) { const S = F.storm; F.fx.showAll(true); r.autoClear = false; r.setRenderTarget(s.rtC); r.render(S.fx, s.camera); F.fx.showAll(false); await idle(gl); s.quad.material = null; for (const [m, rt] of [[S.mStorm, S.raw], [S.mMarch, S.raw], [S.mAcc, S.hs[0]], [S.mComp, s.rtC]]) if (m && rt) { s.quad.material = m; r.setRenderTarget(rt); r.render(s.qs, s.qc); await idle(gl); } r.setRenderTarget(null); }
  r.setRenderTarget(was); r.autoClear = ac; s.quad.material = m0;
}

// between: made once the shaders are ready and before everything is drawn, because it changes what the materials reflect
export async function warm(game, between) {
  const s = game.stage, r = s.renderer, gl = r.getContext(), z = game.zone, def = z.def, on = game.projection.on, undo = [], extra = def.warm ? def.warm(z) : [], set = (o, k, v) => { const was = o[k]; if (was === v) return; o[k] = v; undo.push(() => { o[k] = was; }); };
  extra.forEach((o) => s.scene.add(o)); if (z.undo) { undo.push(...z.undo); z.undo = null; }
  settleShadows(s.scene);
  // show what is hidden, except collision shapes and what has been merged. Lights stay as they are: their number is part of every shader.
  s.scene.traverse((o) => { if (o.userData.never || o.userData.ghost) return; if (!o.visible && !o.isLight) { if (hasLight(o)) o.traverse((q) => { if (q.isLight) set(q, 'visible', false); }); set(o, 'visible', true); } if (o.frustumCulled) set(o, 'frustumCulled', false); });
  await textures(r, s.scene, (k) => bar.at('pictures', k)); lap('pictures sent'); const lights = () => { z.sun.shadow.needsUpdate = game.robot.spot.shadow.needsUpdate = true; if (z.pl) z.pl.shadow.needsUpdate = true; }; lights(); if (def.dome) { game.projection.on = 1; game.projection.update(0); }
  const all = (sc) => { const L = []; sc.traverseVisible((o) => L.push(o)); return L; }, build = (say) => shaders(r, [{ objs: all(s.scene), cam: s.camera, scene: s.scene, rt: s.rtS }, { objs: shadowShaders(), cam: s.camera, scene: s.scene, rt: s.rtS }], say); await build((k) => bar.at('shaders', k)); lap('shaders'); 
  const t = G.uTime.value, first = [], drop = []; for (const f of z.live) { try { if (f.touch && f.level !== undefined) f.touch(new THREE.Vector3(z.spawn.x, f.level, z.spawn.z), .3, .0001); /* so that rings have been drawn once */ const L = record(r, () => f.update(.034, t)); first.push(...L); drop.push(...L.drop); } catch (e) { console.warn('[warm]', e); } await breathe(); } first.drop = drop; await replay(r, first); await settled(r); lap('first update');
  await draw(r, s.scene, s.camera, s.rtS, lights, (k) => bar.at('objects', k)); lap('everything drawn once'); if (between) { await between(); await build(); lap('surroundings, shaders again'); }
  // the whole picture twice: the passes that finish it on their own first, then all of it, as the game will draw it
  { const L = []; s.scene.traverse((o) => { if (o.material && o.layers.mask) L.push([o, o.layers.mask]); }); for (const e of L) e[0].layers.mask = 0; try { s.render(); } finally { for (const [o, m] of L) o.layers.mask = m; } await settled(r); await idle(gl); lap('finishing passes'); }
  if (def.dome) await rooms(game); lap('rooms');
  { r.setRenderTarget(null); lights(); s.render(); await idle(gl); /* the graphics card has really done it all */ } undo.reverse().forEach((f) => f()); extra.forEach((o) => { o.visible = false; }); game.projection.on = on; s.cut(); bar.at('rooms', 1);
}

// ---- the room as its own metal and glass see it: dark, under the stars, and with the dome open
let mix = null;
async function rooms(game) {
  const z = game.zone, s = game.stage, r = s.renderer, low = s.q.name === 'low', on = Object.values(z.light).filter((L) => L.id !== 'egg'), glow = [...on.flatMap((L) => L.mats), ...z.hallGlow], was = glow.map((m) => m.emissiveIntensity), con = Object.values(z.conduits), keep = [z.pl.intensity, z.sun.intensity, G.uAmb.value.clone(), G.uHallFill.value.clone(), G.uProjOn.value.clone(), s.scene.environment, game.sky.m.visible], h = on.find((L) => L.kind === 'heart'), at = (h ? h.p : z.proj).clone().addScaledVector(z.out, -1.6); at.y = (h ? h.p.y : z.proj.y) + 1.1;
  const state = (k, sun) => { glow.forEach((m, i) => { m.emissiveIntensity = k ? m.userData.base || was[i] : was[i]; }); con.forEach((c) => { c.u.uFront.value = k ? 1.1 : 0; }); z.pl.intensity = k * (2.4 - .9 * sun); z.sun.intensity = sun * .62; G.uProjOn.value.set(k * 1.35 * (1 - .3 * sun), k * 1.5 * (1 - .5 * sun), k * .75 * (1 - .72 * sun)); G.uHallFill.value.setRGB(.0045 + .0025 * k + .006 * sun, .0055 + .0155 * k + .011 * sun, .0075 + .0525 * k + .02 * sun); game.sky.m.visible = sun > 0; };
  // two rounds, so light that has bounced once lights the next picture
  let n = 0; const all = async () => { let last = null; for (let i = 0; i < (low ? 1 : 2); i++) { if (i) G.uAmb.value.set(.3, .85, 1.25); else G.uAmb.value.set(.12, .40, .42); s.scene.environment = last ? last.texture : game.baseEnv; const rt = await game.capture(at); bar.at('rooms', ++n / (low ? 3 : 6)); if (last) last.dispose(); last = rt; } return last; };
  const A = []; state(0, 0); A.push(await all()); state(1, 0); A.push(await all()); const c = z.clip('dome_open'); let a = null, t = 0; if (c) { a = z.mixer.clipAction(c); a.play(); t = a.time; a.time = c.duration; z.mixer.update(0); z.root.updateMatrixWorld(true); }
  z.sun.shadow.needsUpdate = r.shadowMap.needsUpdate = true; state(1, 1); A.push(await all()); if (a) { a.time = 0; z.mixer.update(0); a.stop(); z.root.updateMatrixWorld(true); }
  glow.forEach((m, i) => { m.emissiveIntensity = was[i]; }); con.forEach((q) => { q.u.uFront.value = 0; }); [z.pl.intensity, z.sun.intensity] = keep; G.uAmb.value.copy(keep[2]); G.uHallFill.value.copy(keep[3]); G.uProjOn.value.copy(keep[4]); s.scene.environment = keep[5]; game.sky.m.visible = keep[6]; z.sun.shadow.needsUpdate = z.pl.shadow.needsUpdate = true;
  const out = game.pm._allocateTarget(); z.rooms = { A, out, at: null, dispose() { for (const q of [...A, out]) q.dispose(); } }; await replay(r, record(r, () => blend(z, 0, 0)));
}
// k: how far the stars are up, sun: how far the dome is open. Each is a small cube map with a level per roughness.
export function blend(z, k, sun) {
  const game = z.game, R = z.rooms; if (!R) return; const key = Math.round(k * 24) + '|' + Math.round(sun * 24); if (R.at === key) return; R.at = key; const r = game.stage.renderer, rt = r.getRenderTarget();
  if (!mix) mix = new THREE.ShaderMaterial({ side: THREE.BackSide, blending: THREE.NoBlending, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { a: { value: null }, b: { value: null }, c: { value: null }, k: { value: new THREE.Vector3() } }, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 d; uniform samplerCube a, b, c; uniform vec3 k; void main(){ vec3 n = normalize(d); gl_FragColor = vec4(mix(mix(textureLod(a, n, k.z).rgb, textureLod(b, n, k.z).rgb, k.x), textureLod(c, n, k.z).rgb, k.y), 1.); }' });
  const u = mix.uniforms; u.a.value = R.A[0].texture; u.b.value = R.A[1].texture; u.c.value = R.A[2].texture; for (let l = 0; l < R.out.texture.mipmaps.length; l++) { u.k.value.set(clamp(k), clamp(sun), l); game.pm._cubeMapGenerator.render(R.out, l, mix); } r.setRenderTarget(rt);
}
