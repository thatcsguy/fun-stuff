// The lantern robot: shading and rig for assets/characters/robot.glb (built by art/characters/robot).
//
//   const D = dressRobot(gltf, { patch });          // patch from js/glsl.js
//   D.setLevel(.45); D.play('walk', .2); D.update(dt);
//   const k = D.keeper('kneel');                    // a stopped keeper: see the end of this list
//
// dressRobot(gltf, { patch, quality })   quality 'low' draws the light version of the body and lets only the big shapes cast shadows
// D = { group, mixer, clips, lampNode, setLevel, setDark, play, gesture, fidget, update, setLook, setGait, setMood, setWind, keeper, shine, current }
//   setLevel(0..1)   fill height and brightness of the light, the flames, and the lamplight on the robot's own metal
//   setDark(bool)    puts the last ember out (an empty lamp still holds one until this is called)
//   play(name, fade) what it should be doing now. Loops cross-fade. A gesture under way finishes before an idle takes over; anything that moves, pours
//                    or rides cuts in at once. Going dark plays 'collapse' first, leaving it 'wake'; 'rest' sits down first, leaving it 'rise'. fade 0 cuts.
//   gesture(name)    plays a one-shot (wave, awe, pat, peer, beckon, startle, tired_stop, fidget_*) over a standing idle, then goes back by itself.
//                    Returns false, and does nothing, if the robot is busy. startle is always allowed unless it is dark or riding.
//   fidget()         picks a small idle habit that suits how full its lamp is. It also happens by itself; D.autoFidget = false stops that
//   setLook(yaw, pitch)  radians, relative to where the robot faces: hat, eyes and body turn with it, on top of any clip
//   setGait(speed)   metres a second: sets the pace of the walks and the run so the feet grip. null leaves it to update's dt
//   setMood(name, k) 'calm' | 'curious' | 'happy' | 'sad' | 'scared': a slight, lasting change of posture and eyes on top of any clip
//   setWind(k, angle) 0..1 and where it blows from, relative to the robot's front (0 = in its face): leans, holds its hat low, the handle flaps
//   keeper(pose, { variant, lod })   a stopped keeper: a Group, a few draws, no clips, far version by itself. pose: stand (or dark), kneel, reach, carry,
//                    sit, look_up. variant: plain, tall, squat, bell; left out, each new keeper takes the next one. 'kneel:tall' also works as the pose.
import * as THREE from 'three';
import { now } from './slice.js';
import { G } from './glsl.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const ALIAS = { idle_tired: 'idle_dim', walk_tired: 'walk_dim', stand: 'pose_stand', kneel: 'pose_kneel', reach: 'pose_reach', carry: 'pose_carry', look_up: 'pose_look_up' };
const GEST = new Set(['awe', 'startle', 'pat', 'wave', 'peer', 'tired_stop', 'beckon', 'fidget_polish', 'fidget_hat', 'fidget_check', 'fidget_low']), ONCE = new Set(['hop', 'call', 'collapse', 'wake', 'sit', 'rise', ...GEST]), GAIT = { walk: 1.75, walk_dim: 1.05, run: 3.3, lean_wind: .95 };
const MOOD = { calm: {}, curious: { nod: -.05, tilt: .09, wide: 1.05, tall: 1.10, lean: .04 }, happy: { nod: -.07, lift: .005, wide: 1.10, tall: .70, bob: .004 }, sad: { nod: .16, tilt: .05, wide: .97, tall: .66, drop: .008, lean: .07 }, scared: { nod: .10, lift: -.004, wide: 1.08, tall: 1.12, lean: .10, shake: .012 } };
const isIdle = (n) => n === 'idle' || n === 'idle_dim', isStill = (n) => n === 'dark' || /^pose_/.test(n), isSeat = (n) => n === 'sit' || n === 'rest';
const FALL = { patch: (m) => m };                    // without the game's patch the materials still draw, plainly

// ---------------------------------------------------------------- materials
// The robot's metal. Its emissive map is the lamp's own light on it, baked, so it fades with the lamp.
function metal(m, patch, u) {
  m.side = THREE.FrontSide; m.envMapIntensity = 1; if (m.map) for (const t of [m.map, m.normalMap, m.roughnessMap, m.emissiveMap]) if (t) t.anisotropy = 4;
  // roughness, metalness and occlusion are one image: read it once, because the game's lights and shadows already use most of the 16 texture slots
  m.metalnessMap = null; m.aoMap = null;
  patch(m, { key: 'robot-metal', ambSelf: .13, uniforms: { uAsh: u.uAsh, uNoise: u.uNoise, uShine: u.uShine, uTint: u.uTint },
    fragPars: 'uniform float uAsh, uShine; uniform vec4 uTint; uniform sampler2D uNoise;',
    // settled dust on anything that has not moved for years
    fragEmissive: `#ifdef USE_ROUGHNESSMAP
      metalnessFactor *= texelRoughness.b;
      #endif
      // slivers seen edge-on would sparkle: the lamplit underside of the brim is many times brighter than the hat in front of it
      totalEmissiveRadiance *= smoothstep(.05, .34, abs(dot(normal, normalize(vViewPosition))));
      // enamel: other keepers have other colours, and the robot's own light soaks into it so it stays teal in a dark hall
      { float en_ = smoothstep(.02, .07, diffuseColor.b - diffuseColor.r) * smoothstep(-.004, .010, diffuseColor.b - diffuseColor.g), l_ = dot(diffuseColor.rgb, vec3(.2, .5, .3)); diffuseColor.rgb = mix(diffuseColor.rgb, uTint.rgb * l_ * 6., en_ * uTint.a); totalEmissiveRadiance += vec3(.03, .56, .52) * en_ * l_ * uShine * (.28 + .22 * smoothstep(.4, -.5, normalize((vec4(normal, 0.) * viewMatrix).xyz).y)); }
      if (uAsh > .001) { vec3 n_ = normalize((vec4(normal, 0.) * viewMatrix).xyz); float q_ = texture2D(uNoise, vWP.xz * 1.9 + vWP.y * .7).r * .6 + texture2D(uNoise, vWP.zy * 6.1).b * .4;
      float d_ = uAsh * clamp(smoothstep(.05, .95, n_.y) * smoothstep(.22, .62, q_) + .22 * q_, 0., 1.); diffuseColor.rgb = mix(diffuseColor.rgb * mix(1., .72, uAsh), vec3(.15, .155, .15), d_ * .85); roughnessFactor = mix(roughnessFactor, .95, d_); metalnessFactor *= 1. - d_ * .9; }` });
  const was = m.onBeforeCompile; m.onBeforeCompile = (s) => { was(s); s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', `#ifdef USE_ROUGHNESSMAP
    { float ao_ = texelRoughness.r; reflectedLight.indirectDiffuse *= ao_; reflectedLight.indirectSpecular *= clamp(pow(saturate(dot(normal, normalize(vViewPosition))) + ao_, exp2(-16. * roughnessFactor - 1.)) - 1. + ao_, 0., 1.); reflectedLight.directDiffuse *= mix(1., ao_, .35); }
    // its own lamp already lights it through the emissive map; keep a light that sits this close from burning the metal out
    reflectedLight.directDiffuse /= 1. + reflectedLight.directDiffuse * 1.6; reflectedLight.directSpecular /= 1. + reflectedLight.directSpecular * 1.1;
    #endif`); };
  return m;
}
const PREMUL = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
// The body of light. A cheap volume: how much of it the eye looks through, a hot heart round the mantles, slow drifts, and a bright line where its surface meets the glass.
function fill(patch, u) {
  const m = new THREE.MeshStandardMaterial({ name: 'lamp_glow', color: 0x000000, roughness: 1, metalness: 0, side: THREE.FrontSide, ...PREMUL }); m.envMapIntensity = 0;
  patch(m, { key: 'robot-fill', uniforms: { ...u }, vertPars: 'varying vec3 vL; uniform vec4 uSurf;',
    fragPars: 'varying vec3 vL; uniform vec4 uSurf; uniform float uLev, uGlow; uniform vec3 uHot, uDeep, uCamL; uniform sampler2D uNoise;',
    fragOut: `{ vec3 rd = normalize(vL - uCamL); vec3 n_ = normalize(normal); float face = clamp(dot(n_, normalize(vViewPosition)), 0., 1.);
      vec3 c_ = vec3(0., uSurf.y * .45 + uSurf.x * .55, .03); float b_ = dot(c_ - vL, rd); vec3 q_ = vL + rd * max(b_, 0.) - c_; float h_ = exp(-dot(q_, q_) * 46.);
      float a_ = atan(vL.x, vL.z) * .318; float n1 = texture2D(uNoise, vec2(a_ * .55 + uTime * .010, vL.y * .9 - uTime * .035)).r, n2 = texture2D(uNoise, vec2(a_ * 1.4 - uTime * .021, vL.y * 2.1 - uTime * .060)).b;
      float body = mix(.40, 1., face) * mix(.72, 1.22, n1) + (n2 - .5) * .22;
      float top = uSurf.y + dot(vL.xz, uSurf.zw), line = exp(-abs(vL.y - top) * 230.) * smoothstep(1., .93, uLev), under = exp(-max(0., top - vL.y) * 26.) * .35 * smoothstep(1., .8, uLev);
      float up_ = smoothstep(.55, .9, normalize((vec4(n_, 0.) * viewMatrix).xyz).y);
      vec3 g_ = mix(uDeep, uHot, clamp(h_ * 1.05 + under * .6 + up_ * .25, 0., 1.)); outgoingLight = g_ * uGlow * (body * (.74 + h_ * .55 + under * .9) + line * 1.5 + up_ * (.20 + n2 * .35));
      diffuseColor.a = clamp(.42 + .30 * face + line * .3, 0., .80) * smoothstep(0., .12, uGlow); }` });
  const was = m.onBeforeCompile; m.onBeforeCompile = (s) => { was(s); s.vertexShader = s.vertexShader.replace('#include <morphtarget_vertex>', '#include <morphtarget_vertex>\n transformed.y += dot(transformed.xz, uSurf.zw) * smoothstep(.35, 1., (transformed.y - uSurf.x) / max(.002, uSurf.y - uSurf.x)); vL = transformed;'); };
  return m;
}
// Two gas mantles. They cool from the tip down, so the last of the light is an ember at the foot of each.
function mantle(m, patch, u) {
  const done = (q) => { const was = q.onBeforeCompile; q.onBeforeCompile = (s) => { was(s); s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', 'reflectedLight.directDiffuse = min(reflectedLight.directDiffuse * .3, vec3(.05)); reflectedLight.directSpecular *= .2;'); }; return q; };
  m.emissive.set(0xffffff); m.emissiveIntensity = 1; m.color.setRGB(.36, .33, .30); m.roughness = .92; m.metalness = 0;
  return done(patch(m, { key: 'robot-mantle', ambSelf: .10, uniforms: { uHeat: u.uHeat, uNoise: u.uNoise, uFront: u.uFront }, vertPars: 'varying vec3 vL;', vertMain: 'vL = position;', fragPars: 'varying vec3 vL; uniform float uHeat, uFront; uniform sampler2D uNoise;',
    fragColor: '{ float a_ = atan(vL.z, vL.x - sign(vL.x) * .058); diffuseColor.rgb *= 1. - .85 * smoothstep(0., .3, uHeat); diffuseColor.rgb *= .75 + .35 * sin(a_ * 26.) * sin(vL.y * 900.); }',
    fragEmissive: `{ float y_ = clamp((vL.y + .050) / .106, 0., 1.), n_ = texture2D(uNoise, vL.xy * 3.1 + vec2(0., -uTime * .03)).r; float t_ = clamp(uHeat * 1.85 - y_ * (.95 - uHeat * .5) + (n_ - .5) * .35 * (1.2 - uHeat), 0., 1.) * smoothstep(0., .04, uHeat);
      vec3 c_ = mix(vec3(.9, .10, .012), vec3(1., .30, .035), smoothstep(.05, .5, t_)); c_ = mix(c_, vec3(1., .78, .44), smoothstep(.62, 1., t_)); float f_ = clamp(dot(normal, normalize(vViewPosition)), 0., 1.), w_ = mix(1., smoothstep(-.1, .85, f_) * smoothstep(-.12, .5, y_), smoothstep(.2, .7, t_)); // round, and softer at the foot, instead of a flat white shape
      totalEmissiveRadiance = mix(vec3(1., .42, .08), c_, w_) * t_ * t_ * mix(4.5, 13., uHeat * uHeat * uHeat) * mix(.34, 1., w_) * mix(.03, 1., uFront); }` }));
}
// Blown glass with no transmission pass: reflections, a rim that thickens and catches the lamp, a bent look at the room near the edge, and a dust film.
function glass(patch, u) {
  const m = new THREE.MeshStandardMaterial({ name: 'glass', color: 0x0b0a08, roughness: .05, metalness: 0, side: THREE.DoubleSide, ...PREMUL }); m.envMapIntensity = 1.15;
  patch(m, { key: 'robot-glass', ambSelf: .30, uniforms: { ...u }, vertPars: 'varying vec3 vL;', vertMain: 'vL = position;', fragPars: 'varying vec3 vL; uniform float uGlow, uLev, uAsh; uniform vec3 uHot, uDeep; uniform sampler2D uNoise;',
    fragOut: `{ vec3 v_ = normalize(vViewPosition); float nv = abs(dot(normal, v_)), e_ = 1. - nv, rim = pow(e_, 2.6), edge = smoothstep(.62, 1., e_); float a_ = atan(vL.x, vL.z) * .318;
      float film = texture2D(uNoise, vec2(a_ * 1.3, vL.y * 1.7)).r, streak = texture2D(uNoise, vec2(a_ * 6., vL.y * .5)).b, ends = smoothstep(.10, .19, abs(vL.y + .005)); film = smoothstep(.42, .85, film) * .5 + ends * (.25 + .6 * film) + smoothstep(.62, .85, streak) * .16; film *= .16 + uAsh * .42;
      vec3 spec = reflectedLight.directSpecular * 1.4 + reflectedLight.indirectSpecular * (1. + 2.2 * rim); vec3 bent = vec3(0.);
      #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_PMREM)
        bent = getIBLRadiance(v_, normalize(-normal * .55 + v_ * .85), .16) * ak_ * .55;
      #endif
      bent *= 1. - .75 * min(1., uGlow * 1.5); vec3 lit = mix(uDeep, uHot, .35) * uGlow; float under = mix(.35, 1., smoothstep(-.17, .05 - .2 * (1. - uLev), -vL.y));
      vec3 dust = reflectedLight.directDiffuse * 14. + irradiance * .10 + lit * .30;
      outgoingLight = spec + bent * edge * .5 + lit * (rim * .34 + .015) * under + dust * film + vec3(.55, .75, 1.) * edge * .012;
      diffuseColor.a = clamp(edge * .30 + film * .55 + .02, 0., .7); if (!gl_FrontFacing) { outgoingLight *= .45; diffuseColor.a *= .35; } }` });
  return m;
}

// ---------------------------------------------------------------- one dressed robot
let shared = null;                                    // textures of the first robot loaded; later copies of the file reuse them
export function dressRobot(gltf, opts = {}) {
  const patch = opts.patch || FALL.patch, group = new THREE.Group(), s = gltf.scene, N = {}; group.name = 'robot_dressed'; group.add(s); s.traverse((o) => { if (o.name && !N[o.name]) N[o.name] = o; });
  // a mesh with two materials arrives as a group of two meshes: keep looking up nodes by the group's name
  const noise = G.uNoise, V3 = (r, g, b) => ({ value: new THREE.Vector3(r, g, b) });
  const low = opts.quality === 'low', parts = (gltf.scenes || []).find((q) => q.name === 'robot_parts'), PT = {}; if (parts) for (const c of parts.children) PT[c.name] = c;
  const names = Object.keys(N).filter((n) => PT['lod_' + n] || n === 'glass' || n === 'lamp_core_glow'), rest = {}; s.updateMatrixWorld(true); const piece = (o) => o.isMesh && PT['lod_' + o.parent.name] && !PT['lod_' + o.name] && o.name.startsWith(o.parent.name + '_'); s.traverse((o) => { if (o.name && !piece(o)) rest[o.name] = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld); });
  const meshes = (n, from = N) => { const o = from[n]; return !o ? [] : o.isMesh ? [o] : o.children.filter((c) => c.isMesh && (from === PT || (c.name.startsWith(o.name + '_') && !PT['lod_' + c.name]))); };
  const u = { uNoise: noise, uShine: { value: 1 }, uFront: { value: 1 }, uTint: { value: new THREE.Vector4(0, 0, 0, 0) }, uLev: { value: 1 }, uGlow: { value: 1 }, uHeat: { value: 1 }, uAsh: { value: 0 }, uHot: V3(1, .54, .15), uDeep: V3(1, .27, .03), uSurf: { value: new THREE.Vector4(-.15, .17, 0, 0) }, uCamL: { value: new THREE.Vector3(0, 0, 2) } };
  const mats = {}, metals = []; let fillMesh = null, glassMesh = null, coreMesh = null;
  s.traverse((o) => {
    if (!o.isMesh) return; const n = o.userData.kind = o.material.name; o.castShadow = o.receiveShadow = true;
    if (n === 'glass') { glassMesh = o; o.material = mats.glass || (mats.glass = glass(patch, u)); o.renderOrder = 3; }
    else if (n === 'lamp_glow') { fillMesh = o; o.material = mats.fill || (mats.fill = fill(patch, u)); o.renderOrder = 2; o.frustumCulled = false; }
    else if (n === 'lamp_core_glow') { coreMesh = o; o.material = mats.core || (mats.core = mantle(o.material, patch, u)); }
    else { const k = 'm_' + n; if (!mats[k]) { const m = o.material; if (shared && shared[n]) for (const t of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) if (m[t] && shared[n][t]) m[t] = shared[n][t]; mats[k] = metal(m, patch, u); metals.push(m); } o.material = mats[k]; }
  });
  const lodGeo = {}; for (const n of names) { const L = lodGeo[n] = {}; for (const m of meshes('lod_' + n, PT)) L[m.material.name] = m.geometry; }
  if (low) for (const n of names) if (n !== 'glass' && n !== 'lamp_core_glow') for (const m of meshes(n)) if (lodGeo[n][m.material.name]) { Object.defineProperty(m.userData, 'full', { value: m.geometry, configurable: true, writable: true }); /* hidden, or every copy of the figure would write the whole shape out as text */ m.geometry = lodGeo[n][m.material.name]; }
  if (!shared) { shared = {}; for (const m of metals) shared[m.name] = { map: m.map, normalMap: m.normalMap, roughnessMap: m.roughnessMap, emissiveMap: m.emissiveMap }; }
  const lampNode = N.lamp || fillMesh; // the light starts inside the robot: its cage, glass and fire must not shadow their own lamp
  const noShadow = () => { for (const o of [fillMesh, glassMesh, coreMesh]) if (o) { o.castShadow = false; o.receiveShadow = false; } if (low) group.traverse((o) => { if (o.isMesh && o.material.name === 'robot_limbs_glow') o.castShadow = false; }); }; noShadow();

  // ---- level
  const gb = fillMesh && fillMesh.geometry, y = { lo: 0, hi: 1, base: 0 }; let iL = 0, iM = 1;
  if (gb) { gb.computeBoundingBox(); const b = gb.attributes.position; y.lo = Infinity; for (let i = 0; i < b.count; i++) y.lo = Math.min(y.lo, b.getY(i)); const d = fillMesh.morphTargetDictionary || {}; iL = d.level ?? 0; iM = d.level_mid ?? 1; const L = gb.morphAttributes.position && gb.morphAttributes.position[iL]; let hi = -Infinity; if (L) for (let i = 0; i < L.count; i++) hi = Math.max(hi, L.getY(i) + (gb.morphTargetsRelative ? b.getY(i) : 0)); y.hi = hi; }
  let level = 1, dark = false, ember = 1, flick = 1, t = Math.random() * 50, shown = -1; const D = { group, lampNode, shine: 1, current: null, materials: mats };
  function apply() {
    const v = level; if (fillMesh && v !== shown) { shown = v; const f = fillMesh.morphTargetInfluences; if (f) { f[iL] = v; if (f.length > 1) f[iM] = 4 * v * (1 - v); } fillMesh.visible = v > .003; u.uSurf.value.x = y.lo; u.uSurf.value.y = y.lo + (y.hi - y.lo) * v; }
    const b = v > 0 ? lerp(.10, 1, Math.pow(v, 1.15)) * smooth(0, .06, v) : 0; u.uLev.value = v; u.uGlow.value = b * flick; u.uHeat.value = ember * lerp(.30, 1, Math.pow(v, .8)) * lerp(1, flick, .8); D.shine = u.uShine.value = b * flick * ember;
    const w = smooth(.05, .95, v); u.uHot.value.set(1, lerp(.34, .50, w), lerp(.04, .12, w)); u.uDeep.value.set(lerp(.74, 1, w), lerp(.13, .24, w), lerp(.006, .020, w)); for (const m of metals) { m.emissiveIntensity = 1.5 * D.shine * lerp(.55, 1, v); m.emissive.setRGB(1, lerp(.72, 1, w), lerp(.5, 1, w)); }
  }
  D.setLevel = (v) => { level = clamp(v); apply(); }; D.setDark = (on) => { dark = !!on; };

  // ---- clips
  const mixer = D.mixer = new THREE.AnimationMixer(s), act = {}, clips = D.clips = {}; for (const c of gltf.animations || []) { clips[c.name] = c; const a = act[c.name] = mixer.clipAction(c); if (ONCE.has(c.name)) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } }
  for (const k in ALIAS) if (clips[ALIAS[k]] && !clips[k]) clips[k] = clips[ALIAS[k]];
  let cur = null, next = null, gait = null, asked = 'idle', still = 0, wait = 9, habit = Math.floor(Math.random() * 3);
  function start(n, fade, at = 0) { const a = act[n], b = cur && act[cur]; if (!a) return; if (!(fade > 0)) mixer.stopAllAction(); a.reset(); a.time = at; a.enabled = true; a.setEffectiveTimeScale(1); a.setEffectiveWeight(1); if (GAIT[n] && GAIT[cur] && b) a.time = b.time / b.getClip().duration * a.getClip().duration; a.play(); if (b && b !== a) { if (fade > 0) b.crossFadeTo(a, fade, false); else b.stop(); } cur = D.current = n; next = null; still = 0; }
  const left = (n) => clips[n].duration - act[n].time;
  D.play = (name, fade = .22) => {
    const n = act[name] ? name : ALIAS[name]; if (!act[n]) return; asked = n;
    if (n === cur) { if (GEST.has(n) && left(n) < .05) start(n, fade); else if (!GEST.has(n)) next = null; return; }
    if (fade > 0 && cur) {
      const T = act[cur].time, idle = isIdle(n); if (cur === 'collapse' && n === 'dark') return;                                 // it already ends there
      if (idle || n === 'pour') { if (cur === 'call' && T < 1.12) { next = [n, .25]; return; } if (cur === 'hop') { if (T < .655) act.hop.time = .655; if (act.hop.time < .92) { next = [n, .14]; return; } } if (cur === 'wake' && T < 5.2) { next = [n, .6]; return; } }
      if (idle && (GEST.has(cur) || cur === 'rise') && left(cur) > .2) { next = [n, .2]; return; }
      if (idle && isSeat(cur) && act.rise) { start('rise', .25); next = [n, .2]; return; }
      if (n === 'rest' && act.sit) { if (cur !== 'sit') start('sit', .2); next = ['rest', .25]; return; }
      if (n === 'dark' && (isSeat(cur) || cur === 'ride')) { start('dark', .9); return; }
      if (n === 'dark' && !isStill(cur) && act.collapse) { start('collapse', .35); return; } if (idle && (cur === 'dark' || cur === 'collapse') && act.wake) { start('wake', .25); next = [n, .6]; return; }
    }
    start(n, fade); if (n === 'sit') next = ['rest', .25];
  };
  D.gesture = (name) => { if (!GEST.has(name) || !act[name] || !cur || dark) return false; if (name === 'startle' ? isStill(cur) || cur === 'collapse' || cur === 'wake' || cur === 'ride' || cur === 'startle' : !isIdle(cur) && !/^fidget/.test(cur)) return false; start(name, name === 'startle' ? .06 : .18); next = [isStill(asked) || GEST.has(asked) ? 'idle' : asked, .2]; return true; };
  D.autoFidget = true; D.fidget = () => { habit++; return D.gesture(level < .35 ? (habit % 2 ? 'fidget_low' : 'tired_stop') : ['fidget_hat', 'fidget_check', 'fidget_polish'][habit % 3]); };
  D.setGait = (v) => { gait = v; };

  // ---- look, mood, wind: small turns added to whatever clip is playing. Every frame the clip's own values go back first
  const look = { y: 0, p: 0, ty: 0, tp: 0 }, HD = N.head, TO = N.torso, BL = N.bail, held = [HD, TO, BL, coreMesh].filter(Boolean).map((o) => ({ o, q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3() })), eu = new THREE.Euler(0, 0, 0, 'YXZ'), qq = new THREE.Quaternion();
  const turn = (o, x, y, z) => { if (o && Math.abs(x) + Math.abs(y) + Math.abs(z) > 1e-4) o.quaternion.multiply(qq.setFromEuler(eu.set(x, y, z))); };
  const calm = { nod: 0, tilt: 0, lift: 0, drop: 0, wide: 1, tall: 1, lean: 0, bob: 0, shake: 0 }, mood = { ...calm }, want = { ...calm }; D.setMood = (name, k = 1) => { const M = MOOD[name] || MOOD.calm; for (const q in want) want[q] = lerp(calm[q], M[q] ?? calm[q], k); };
  const wind = { k: 0, tk: 0, a: 0 }; D.setWind = (k, a = 0) => { wind.tk = clamp(k); wind.a = a; };
  const KEY = N.key, axis = new THREE.Vector3(0, .158, -.987), kq = KEY && KEY.quaternion.clone(), tick = { t: 0, a: 0, to: 0 };
  let seen = false; D.setLook = (yaw, pitch) => { look.ty = clamp(yaw, -1.1, 1.1); look.tp = clamp(pitch, -.8, .8); };
  const slosh = { x: 0, z: 0, vx: 0, vz: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), a: new THREE.Vector3(), first: true }, up = new THREE.Vector3(), w = new THREE.Vector3(), im = new THREE.Matrix4();
  function surface(dt) { // the light behaves like something poured: its surface stays level with the world and slaps when the robot stops
    fillMesh.updateWorldMatrix(true, false); const M = fillMesh.matrixWorld; w.setFromMatrixPosition(M); if (slosh.first || w.distanceToSquared(slosh.p) > 1) { slosh.p.copy(w); slosh.v.set(0, 0, 0); slosh.first = false; }
    const k = 1 / Math.max(dt, .004); up.subVectors(w, slosh.p).multiplyScalar(k); const ax = clamp((up.x - slosh.v.x) * k, -14, 14), az = clamp((up.z - slosh.v.z) * k, -14, 14); slosh.v.lerp(up, .5); slosh.p.copy(w); slosh.a.lerp(up.set(ax, 0, az), 1 - Math.exp(-dt * 10));
    up.set(-slosh.a.x * .35, 9.8, -slosh.a.z * .35).transformDirection(im.copy(M).invert()); const uy = Math.max(.3, up.y), tx = clamp(-up.x / uy, -.45, .45), tz = clamp(-up.z / uy, -.45, .45), h = Math.min(dt, .033), W = 15, Z = 2.6;
    slosh.vx += ((tx - slosh.x) * W * W * .5 - slosh.vx * Z) * h; slosh.vz += ((tz - slosh.z) * W * W * .5 - slosh.vz * Z) * h; slosh.x = clamp(slosh.x + slosh.vx * h, -.5, .5); slosh.z = clamp(slosh.z + slosh.vz * h, -.5, .5); const a = smooth(1, .72, level) * smooth(0, .14, level); u.uSurf.value.z = slosh.x * a; u.uSurf.value.w = slosh.z * a;
  }
  if (coreMesh) coreMesh.onBeforeRender = (r, sc, cam) => { w.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(im.copy(coreMesh.parent.matrixWorld).invert()); u.uFront.value = smooth(-.38, .06, w.z / Math.max(.01, Math.hypot(w.x, w.z))); coreMesh.material.uniformsNeedUpdate = true; };
  if (fillMesh) fillMesh.onBeforeRender = (r, sc, cam) => { u.uCamL.value.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(im.copy(fillMesh.matrixWorld).invert()); };
  let fresh = true; D.update = (dt) => {
    if (fresh) { noShadow(); fresh = false; }
    t += dt; ember = damp(ember, dark ? 0 : 1, dark ? 1.6 : 6, dt); if (dark && ember < .004) ember = 0;
    const lo = 1 - smooth(.08, .6, level), n = Math.sin(t * 11.3) * Math.sin(t * 3.7) * .5 + Math.sin(t * 23.1 + 2 * Math.sin(t * 1.3)) * .25, gut = lo * Math.max(0, Math.sin(t * .83) * Math.sin(t * .37 + 1) - .55) * 1.1; flick = damp(flick, 1 + n * lerp(.035, .11, lo) - gut, 22, dt); apply();
    if (cur && act[cur]) {
      const a = act[cur]; if (gait != null && GAIT[cur]) a.setEffectiveTimeScale(clamp(gait / GAIT[cur], .55, 1.5)); if (cur === 'hop' && !next && a.time > .60) a.time = .60;                         // still in the air
      if (next) { const T = a.time; if ((cur === 'call' && T > 1.12) || (cur === 'hop' && T > .92) || (cur === 'wake' && T > 5.35) || (cur !== 'call' && cur !== 'hop' && cur !== 'wake' && ONCE.has(cur) && left(cur) < .2) || !ONCE.has(cur)) start(next[0], next[1]); }
      else if ((GEST.has(cur) || cur === 'rise') && left(cur) < .1) start(level < .4 ? 'idle_dim' : 'idle', .25);                              // asked for and never taken back: go on breathing
      if (isIdle(cur) && D.autoFidget && !dark) { still += dt; if (still > wait) { wait = 9 + Math.random() * 9; still = 0; D.fidget(); } }
    }
    if (seen) for (const h of held) { h.o.quaternion.copy(h.q); h.o.position.copy(h.p); h.o.scale.copy(h.s); } mixer.update(dt); for (const h of held) { h.q.copy(h.o.quaternion); h.p.copy(h.o.position); h.s.copy(h.o.scale); } seen = true;
    const free = cur && (isStill(cur) || cur === 'collapse' || cur === 'wake') ? 0 : /^(fidget|tired)/.test(cur || '') ? .3 : 1; look.y = damp(look.y, look.ty * free, 9, dt); look.p = damp(look.p, look.tp * free, 9, dt); for (const q in mood) mood[q] = damp(mood[q], free ? want[q] : calm[q], 4, dt); wind.k = damp(wind.k, wind.tk * free, 2.5, dt);
    const W = wind.k * (cur === 'lean_wind' ? .25 : 1), gu = Math.sin(t * 5.3) * .5 + Math.sin(t * 13.7) * .3, wx = Math.cos(wind.a) * W, wz = Math.sin(wind.a) * W, sh = mood.shake * Math.sin(t * 71) * Math.sin(t * 9);
    turn(TO, -look.p * .22 + mood.lean + wx * (.17 + .02 * gu), look.y * .30, wz * -.10 + sh); turn(HD, -look.p * .70 + mood.nod + wx * (.10 + .05 * gu), look.y * .62, -look.y * .16 + mood.tilt + wz * (-.08 + .03 * gu) + sh); turn(BL, W * (-.5 * Math.cos(wind.a) + .22 * gu), 0, 0);
    if (HD) HD.position.y += mood.lift - mood.drop - W * .003 + mood.bob * Math.max(0, Math.sin(t * 7)); if (coreMesh) { coreMesh.position.x += look.y * .022; coreMesh.position.y += look.p * .016 - mood.drop; coreMesh.scale.x *= mood.wide; coreMesh.scale.z *= mood.wide; coreMesh.scale.y *= mood.tall * (1 - .35 * W); }
    if (KEY) { // the key on its back turns in clicks, slower as the light runs down, and stops with it
      const v = dark ? 0 : lerp(.10, 1, level) * (GAIT[cur] ? 1.8 : 1); tick.t += dt * v * 2.2; if (tick.t > 1) { tick.t -= 1; tick.to += Math.PI / 8; } tick.a = damp(tick.a, tick.to, 16, dt); if (tick.a > 6.2832) { tick.a -= 6.2832; tick.to -= 6.2832; } KEY.quaternion.setFromAxisAngle(axis, -tick.a).multiply(kq); }
    if (fillMesh && level > .003 && dt > 0) surface(dt);
  };

  // ---- stopped keepers
  const cache = {}, plain = () => {}, order = ['tall', 'bell', 'squat', 'plain']; let count = 0;
  D.keeper = (pose, o) => now(D.keeperS(pose, o));
  D.keeperS = function* (pose = 'stand', o = {}) {
    let [p, v] = String(pose).split(':'); v = o.variant ?? v; if (typeof v === 'number') v = order[v % 4]; if (!VARIANT[v]) v = order[count++ % 4];
    const n = p === 'sit' || p === 'rest' ? 'pose_sit' : ALIAS[p] || (act[p] ? p : 'dark'), g = new THREE.Group(), lod = new THREE.LOD(); g.name = `keeper_${n}_${v}`;
    const step = function* (far) { const id = n + v + far, q = new THREE.Group(); for (const [geo, m, sh, ro] of cache[id] || (cache[id] = yield* freeze({ gltf, rest, meshes, lodGeo, PT, mats, patch, noise }, n, v, far))) { const k = new THREE.Mesh(geo, m); k.castShadow = sh; k.receiveShadow = m.name !== 'glass'; k.renderOrder = ro; k.onBeforeRender = plain; q.add(k); } return q; };
    const far = parts && (yield* step(true)); if (far && (low || o.lod === 'far')) lod.addLevel(far, 0); else { lod.addLevel(yield* step(false), 0); if (far && o.lod !== 'near') lod.addLevel(far, 9, .1); } lod.addLevel(new THREE.Group(), 120); g.add(lod); return g;
  };
  D.variants = Object.keys(VARIANT); apply(); return D;
}

// How one keeper differs from another. girth: [height, scale] pairs, how wide the body is there. tall: how much the globe is stretched, squash: the tank.
// hat(r, y): the hat's own shape, y above the neck. tint: enamel colour. Everything reuses the robot's own surfaces, so no variant costs a texture.
const VARIANT = {
  plain: { ash: .85, tint: null, without: [] },
  tall: { ash: 1, tint: [.40, .34, .22], girth: [[.15, 1], [.26, .90], [.36, .86], [.75, .84]], tall: 1.20, squash: 1.04, without: ['bail', 'pack'], hat: (r, y) => [(r > .14 ? .14 + (r - .14) * .55 : r) * (y > .05 ? .93 : 1), y > .03 ? .03 + (y - .03) * 1.95 : y] },
  squat: { ash: .9, tint: [.42, .085, .05], girth: [[.15, 1], [.25, 1.10], [.36, 1.12], [.75, 1.13]], tall: .82, squash: .92, without: ['bail', 'pole'], hat: (r, y) => { const q = r > .13 ? .13 + (r - .13) * 1.95 : r; return [q * 1.08, y * .58 - Math.max(0, q - .13) * .16]; } },
  bell: { ash: 1, tint: [.17, .25, .085], girth: [[.15, 1], [.26, .97], [.75, .95]], tall: 1.03, squash: 1, without: ['pole', 'pack', 'hand_R'], hat: (r, y) => { const q = Math.max(0, r - .115) / .09; return [r > .115 ? .115 + (r - .115) * .80 : r, y * (y > .02 ? 1.12 : 1) - .040 * Math.pow(q, 1.6)]; } },
};
const curve = (P, y) => { if (!P) return 1; if (y <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (y <= P[i][0]) return lerp(P[i - 1][1], P[i][1], smooth(P[i - 1][0], P[i][0], y)); return P[P.length - 1][1]; };

// One pose of one keeper as a few merged, static meshes, with its lamp out and the dust of years on it.
const ashen = {};
function* freeze({ gltf, rest, meshes, lodGeo, PT, mats, patch, noise }, pose, variant, far) {
  const V = VARIANT[variant], V3 = THREE.Vector3, c = gltf.scene.clone(true), clip = gltf.animations.find((a) => a.name === pose), O = {}; c.traverse((o) => { if (o.name && !O[o.name]) O[o.name] = o; });
  for (const n of ['head', 'torso', 'bail', 'lamp_core_glow']) if (O[n]) O[n].scale.set(1, 1, 1); c.position.set(0, 0, 0); if (clip) { const mx = new THREE.AnimationMixer(c); mx.clipAction(clip).play(); mx.update(0); }
  // the same standing body, reshaped: heights and girths first, then the hat on top
  const Y = (y) => { const t = V.tall || 1, q = V.squash || 1; return y < .15 ? y : y < .345 ? .15 + (y - .15) * q : .15 + .195 * q + (y < .77 ? (y - .345) * t : .425 * t + y - .77); };
  const body = (p) => { const k = curve(V.girth, p.y); return p.set(p.x * k, Y(p.y), p.z * k); }, LEG = /^(robot|leg|foot)/, ARM = /^(arm|hand)/, HAT = /^(head|bail)$/, J = {};
  const joint = (n) => { if (J[n]) return J[n]; const r = rest[n]; let q; if (LEG.test(n)) q = r.clone(); else if (/^hand/.test(n)) { const a = n.replace('hand', 'arm'); q = r.clone().sub(rest[a]).add(joint(a)); } else if (n === 'bail') q = r.clone().sub(rest.head).add(joint('head')); else q = body(r.clone()); return J[n] = q; };
  const shape = (n, p) => { // a point of node n, standing, to where it is on this keeper; the result is relative to the joint
    if (LEG.test(n) || ARM.test(n) || n === 'lamp_core_glow') return p.sub(rest[n]); if (!HAT.test(n)) return body(p).sub(joint(n));
    if (!V.hat) return p.sub(rest[n]); const h = rest.head, x = p.x - h.x, z = p.z - h.z, r = Math.hypot(x, z), [q, y] = V.hat(r, p.y - h.y), k = r > 1e-5 ? q / r : 1; return p.set(h.x + x * k, h.y + y, h.z + z * k).sub(rest[n]); };
  for (const n in rest) { const o = O[n], up = o && o.parent && o.parent.name; if (o && up && rest[up]) o.position.add(joint(n)).sub(joint(up)).sub(rest[n]).add(rest[up]); } c.updateMatrixWorld(true);
  const by = {}, put = (k, g, m, n) => (by[k] || (by[k] = [])).push({ g, m, n }), gone = (n) => { for (let o = O[n]; o; o = o.parent) if (V.without.includes(o.name)) return true; return false; };
  const REAL = /^robot_(shell|limbs)/; for (const n in lodGeo) {
    if (gone(n)) continue; const m4 = O[n].matrixWorld; if (far && Object.keys(lodGeo[n]).some((k) => REAL.test(k) || k === 'glass')) { for (const k in lodGeo[n]) put(k, lodGeo[n][k], m4, n); continue; }
    for (const m of meshes(n)) { const name = m.userData.kind || m.material.name, core = name === 'lamp_core_glow'; if (name !== 'lamp_glow' && !(far && core)) put(core ? 'core' : name, m.userData.full || m.geometry, m4, n); } }
  if (pose === 'pose_carry' && PT.prop_lamp && O.hand_L) { const tip = new V3(.002, -.214, 0).applyMatrix4(O.hand_L.matrixWorld), m = new THREE.Matrix4().makeRotationY(.5).setPosition(tip.x, tip.y - .140, tip.z); put(PT.prop_lamp.material.name, PT.prop_lamp.geometry, m); if (PT.prop_glass) put('glass', PT.prop_glass.geometry, m); }
  const out = [], p = new V3(), o0 = new V3(), a = new V3(), b = new V3(), d = new V3(), nv = new V3(), nm = new THREE.Matrix3(), jac = new THREE.Matrix3(), e = 2e-3, bend = variant !== 'plain';
  for (const k in by) {
    let n = 0, ni = 0; for (const q of by[k]) { n += q.g.attributes.position.count; ni += q.g.index.count; }
    const P = new Float32Array(n * 3), Q = new Float32Array(n * 3), U = new Float32Array(n * 2), I = new (n > 65535 ? Uint32Array : Uint16Array)(ni); let v0 = 0, i0 = 0;
    for (const { g, m, n: node } of by[k]) {
      const pa = g.attributes.position, na = g.attributes.normal, uv = g.attributes.uv, f = (x, y, z, o) => shape(node, o.set(p.x + x, p.y + y, p.z + z)); nm.getNormalMatrix(m);
      for (let i = 0; i < pa.count; i++) {
        if ((i & 255) === 0) yield; p.fromBufferAttribute(pa, i); nv.fromBufferAttribute(na, i);
        if (node && bend && !LEG.test(node) && !ARM.test(node)) { p.add(rest[node]); f(0, 0, 0, o0); f(e, 0, 0, a).sub(o0); f(0, e, 0, b).sub(o0); f(0, 0, e, d).sub(o0); jac.set(a.x, b.x, d.x, a.y, b.y, d.y, a.z, b.z, d.z).multiplyScalar(1 / e); if (Math.abs(jac.determinant()) > 1e-4) nv.applyMatrix3(jac.invert().transpose()); p.copy(o0); }
        p.applyMatrix4(m).toArray(P, (v0 + i) * 3); nv.applyMatrix3(nm).normalize().toArray(Q, (v0 + i) * 3); if (uv) { U[(v0 + i) * 2] = uv.getX(i); U[(v0 + i) * 2 + 1] = uv.getY(i); }
      }
      yield; for (let i = 0; i < g.index.count; i++) I[i0 + i] = g.index.getX(i) + v0; v0 += pa.count; i0 += g.index.count;
    }
    const g = new THREE.BufferGeometry(), real = REAL.test(k); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); if (real) g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(new THREE.BufferAttribute(I, 1));
    const id = real ? k + variant : k; if (!ashen[id]) {
      const Z = () => ({ value: new V3() }), u = { uNoise: noise, uShine: { value: 0 }, uFront: { value: 1 }, uTint: { value: new THREE.Vector4(...(V.tint || [0, 0, 0]), V.tint ? .92 : 0) }, uLev: { value: 0 }, uGlow: { value: 0 }, uHeat: { value: 0 }, uAsh: { value: V.ash }, uHot: Z(), uDeep: Z() };
      if (k === 'glass') ashen[id] = glass(patch, u); else if (k === 'core') ashen[id] = patch(new THREE.MeshStandardMaterial({ name: 'mantle_dead', color: 0x8a847c, roughness: .95 }), { ambSelf: .10 });
      else { const q = mats['m_' + k], m = new THREE.MeshStandardMaterial({ name: k + '_dead', map: q.map, normalMap: q.normalMap, roughnessMap: q.roughnessMap, roughness: q.roughness, metalness: q.metalness }); m.normalScale.copy(q.normalScale); ashen[id] = metal(m, patch, u); }
    }
    out.push([g, ashen[id], /shell/.test(k) || (!far && real), k === 'glass' ? 3 : 0]);
  }
  return out;
}
