// PlayerRig backed by tempo/assets/player/standin.glb (the Mixamo mannequin and its clips). See docs/notes/animation.md.
// Same interface as playerRig.js: root, play(name, opts), move(f, s, speed), update(dt). Game code does not know which rig it has.
//
// Everything worth tuning is in CLIP_MAP: which Mixamo clip a game clip uses, where it is trimmed, and how fast it plays.
//   clip     Mixamo clip name
//   upper    a second Mixamo clip that supplies everything above the hips (spine, arms, head); `clip` then supplies hips and legs only
//   start    seconds into the Mixamo clip where playback begins (cuts wind-up)
//   end      seconds where it stops and holds (cuts recovery). Loops use start..end as the loop.
//   speed    playback rate. For one-shots this is the rate after the contact frame. Locomotion loops ignore it: see move().
//   contact  seconds into the Mixamo clip where the blade lands. When the game says when its hit happens (opts.hitAt),
//            the part before contact is played at exactly the rate that makes the two coincide, whatever `speed` is.
//   pre      rate before contact when the game gives no hit time
//   fade     cross-fade seconds into this clip
//   lean     radians the whole figure tips forward (negative: back) while this clip plays
//   hold     { clip, speed, start, end, pingpong } a loop shown while the game holds the action (the gap closer's flight)
//   next     { at, key } switch to another entry of this map "at" seconds after the action started (a chain of clips)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { SpringChains } from './springChains.js';

export const CLIP_MAP = {
  idle: { clip: 'great_sword_idle', loop: true, speed: 1, fade: 0.18 },
  // Running: the legs of Mixamo's sprint (5.8 m/s, a long stride) under the arms and chest of the great-sword run, so the sword
  // stays in a guard instead of pumping. The rate is set every frame from the ground speed (see move), so the feet do not slide.
  run: { clip: 'sprint', upper: 'great_sword_run_2', loop: true, speed: 1.5, fade: 0.1, lean: 0.06 },
  fall: { clip: 'great_sword_jump', start: 0.34, end: 0.44, speed: 0.15, fade: 0.15 },
  // The dodge is 7.5 m in 0.24 s: far too fast for a roll to read. It holds a low lunge (the middle of Mixamo's standing dodge)
  // tipped into the direction of travel, and the dash trail does the rest.
  dodge: { clip: 'standing_dodge_forward', start: 0.18, end: 0.5, speed: 1.2, fade: 0.03, lean: 0.38 },
  attack1: { clip: 'great_sword_slash', start: 0.44, contact: 0.66, end: 1.15, speed: 1.8, pre: 2.1, fade: 0.05 },
  attack2: { clip: 'great_sword_slash_5', start: 0.25, contact: 0.5, end: 1.1, speed: 1.8, pre: 2.5, fade: 0.05 },
  attack3: { clip: 'great_sword_attack', start: 0.2, contact: 0.47, end: 1.0, speed: 1.6, pre: 1.6, fade: 0.05 },
  rend: { clip: 'great_sword_slash_3', start: 0.6, contact: 0.85, end: 1.5, speed: 2.2, pre: 2.8, fade: 0.05 },
  skyline: { clip: 'great_sword_high_spin_attack', start: 0.25, contact: 0.48, end: 1.5, speed: 2.0, pre: 1.8, fade: 0.05 },
  // Recoil: a quick cut (the end of the basic slash), then the backflip carries the player away.
  recoil: { clip: 'great_sword_slash', start: 0.52, contact: 0.66, end: 0.8, speed: 2.0, pre: 2.0, fade: 0.04, next: { at: 0.15, key: 'recoil:flip' } },
  'recoil:flip': { clip: 'backflip_standing', start: 0.3, end: 1.4, speed: 2.2, fade: 0.06 },
  crescendo: { clip: 'great_sword_jump_attack', start: 0.3, contact: 1.22, end: 2.0, speed: 1.5, pre: 1.6, fade: 0.08 },
  // The gap closer flies in the low slide of Mixamo's slide attack, then plays its rising sweep on arrival.
  lunge: { clip: 'great_sword_slide_attack', start: 1.36, end: 2.0, speed: 2.0, fade: 0.04, hold: { clip: 'great_sword_slide_attack', start: 0.86, end: 1.1, speed: 0.5, pingpong: true }, lean: 0.12 },
  counter: { clip: 'great_sword_blocking', start: 0.1, end: 0.5, speed: 1.2, fade: 0.04 },
  counterHit: { clip: 'standing_melee_attack_360_high', start: 0.85, contact: 1.08, end: 1.9, speed: 2.0, pre: 1.9, fade: 0.05 },
  hit: { clip: 'great_sword_impact', start: 0.05, end: 0.6, speed: 2.2, fade: 0.04 },
  dead: { clip: 'two_handed_sword_death', speed: 1.2, fade: 0.1 },
  // Last Light: gather power, flip up and back, then hold the end of a slash. next.at is seconds after the action starts.
  tempoBreak: { clip: 'great_sword_power_up', start: 1.0, end: 2.6, speed: 2.0, fade: 0.1, next: { at: 0.8, key: 'tempoBreak:leap' } },
  'tempoBreak:leap': { clip: 'backflip_standing', start: 0.35, end: 1.1, speed: 1.05, fade: 0.08, next: { at: 1.5, key: 'tempoBreak:cut' } },
  'tempoBreak:cut': { clip: 'great_sword_slash', start: 0.5, end: 0.78, speed: 1.4, fade: 0.05 },
};

const BLADE = { length: 1.75, glow: new THREE.Color(0.5, 1.6, 2.2) };
const MAX_RATE = 2.4;                     // a loop never plays faster than this to keep up with the ground (above it the feet slide instead)
const LOWER = /(Hips|UpLeg|Leg|Foot|ToeBase|Toe_End)$/;
const isLower = (trackName) => LOWER.test(trackName.slice(0, trackName.lastIndexOf('.')));

export async function loadGlbRig(url = './assets/player/standin.glb', map = CLIP_MAP, scale = 1) {
  const gltf = await new GLTFLoader().loadAsync(url), spare = cloneFigure(gltf.scene);   // the copy is taken before anything has posed the model
  const rig = buildRig(gltf.scene, gltf.animations, url, map, scale);      // scale: CFG.player.draw. The twin stays life-size
  /** A second figure with its own skeleton, cloth, blade and materials, on the same geometry and textures (the cut-in stage uses it). Once. */
  rig.twin = () => buildRig(spare, gltf.animations, url, map);
  return rig;
}

const cloneFigure = (source) => { const copy = cloneSkinned(source), own = new Map(); copy.traverse((o) => { if (o.isMesh) { if (!own.has(o.material)) own.set(o.material, o.material.clone()); o.material = own.get(o.material); } }); return copy; };

function buildRig(model, animations, url, map, scale = 1) {
  const root = new THREE.Group(); root.name = 'PlayerRig(glb)'; root.scale.setScalar(scale);
  model.rotation.order = 'YXZ'; root.add(model);
  // A morphing mesh (the hero's eyes) sends the after-image bake down its slow path, normals of the whole figure included: 39 ms on
  // the first leap of Last Light. Left out of the after-image; it is a few slits in a mask.
  model.traverse((o) => { if (o.isMesh) { o.castShadow = !/^light_(spine|dodge|dock|trim|mask)/.test(o.material.name); /* small lamps, flat on what throws the shadow */ o.frustumCulled = false; if (o.morphTargetInfluences) o.userData.noGhost = true; } });

  const find = (re) => { let hit = null; model.traverse((o) => { if (!hit && o.isBone && re.test(o.name)) hit = o; }); return hit; };
  const hips = find(/Hips$/), handR = find(/RightHand$/), handL = find(/LeftHand$/);
  if (!hips || !handR) throw new Error('standin.glb: mixamorig Hips or RightHand bone not found');

  // the hero's coat tails and sash: bones no clip moves. Made here, before anything has posed the model: it takes their angles as the rest pose.
  let cloth = null, clothTime = 0;
  if (model.getObjectByName('tail_L_a_0')) { try { cloth = new SpringChains(model); for (const c of cloth.caps) { c.r0 *= scale; c.r1 *= scale; } /* the bones were measured as drawn; the legs it keeps off are in metres */ } catch (e) { console.warn('PlayerRig(glb): no cloth', e); } }

  // ---- clips: measure each clip's own root travel, then strip the horizontal part so the game moves the player
  const source = new Map(), travel = {};
  // The Hips track is in the armature's space, which is rotated and in centimetres: work in world space, where Y is up.
  model.updateMatrixWorld(true);
  const toWorld = new THREE.Quaternion(), toLocal = new THREE.Quaternion(), unit = new THREE.Vector3(), p = new THREE.Vector3(), first = new THREE.Vector3();
  hips.parent.matrixWorld.decompose(p, toWorld, unit); toLocal.copy(toWorld).invert(); const cm = unit.x; // metres per track unit
  for (const clip of animations) {
    const track = clip.tracks.find((t) => t.name === `${hips.name}.position`);
    if (track) {
      const v = track.values, n = v.length / 3;
      let path = 0, ymin = Infinity, ymax = -Infinity, px = 0, pz = 0; const last = new THREE.Vector3();
      for (let k = 0; k < n; k++) {
        p.set(v[k * 3], v[k * 3 + 1], v[k * 3 + 2]).applyQuaternion(toWorld).multiplyScalar(cm);
        if (k === 0) first.copy(p); else path += Math.hypot(p.x - px, p.z - pz);
        px = p.x; pz = p.z; ymin = Math.min(ymin, p.y); ymax = Math.max(ymax, p.y); last.copy(p);
        p.x = first.x; p.z = first.z; // keep the height, drop the travel
        p.multiplyScalar(1 / cm).applyQuaternion(toLocal); v[k * 3] = p.x; v[k * 3 + 1] = p.y; v[k * 3 + 2] = p.z;
      }
      travel[clip.name] = { dx: +(last.x - first.x).toFixed(2), dz: +(last.z - first.z).toFixed(2), path: +path.toFixed(2), up: +(ymax - first.y).toFixed(2), down: +(first.y - ymin).toFixed(2), duration: +clip.duration.toFixed(2) };
    }
    source.set(clip.name, clip);
  }

  // hips and legs from one clip, everything above from another, the second stretched to the first one's length
  const hybrid = (name, legs, upper) => {
    const k = legs.duration / upper.duration, tracks = legs.tracks.filter((t) => isLower(t.name)).map((t) => t.clone());
    for (const t of upper.tracks) if (!isLower(t.name)) { const c = t.clone(); for (let i = 0; i < c.times.length; i++) c.times[i] *= k; tracks.push(c); }
    return new THREE.AnimationClip(name, legs.duration, tracks);
  };

  const mixer = new THREE.AnimationMixer(model);
  const actions = new Map(); // key -> { action, entry, length, contact, groundSpeed }
  const build = (key, e) => {
    let src = source.get(e.clip); if (!src) { console.warn(`PlayerRig(glb): clip "${e.clip}" for "${key}" is not in the GLB`); return null; }
    if (e.upper) { const up = source.get(e.upper); if (up) src = hybrid(`${key}:${e.clip}+${e.upper}`, src, up); else console.warn(`PlayerRig(glb): clip "${e.upper}" for "${key}" is not in the GLB`); }
    const start = e.start || 0, end = Math.min(e.end || src.duration, src.duration);
    const clip = start > 0.001 || end < src.duration - 0.001 ? THREE.AnimationUtils.subclip(src, `${key}:${e.clip}`, Math.round(start * 30), Math.round(end * 30), 30) : src;
    const action = mixer.clipAction(clip);
    action.setLoop(e.pingpong ? THREE.LoopPingPong : e.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); action.clampWhenFinished = !e.loop;
    const tr = travel[e.clip];
    return { action, entry: e, length: end - start, contact: e.contact != null ? e.contact - start : null, groundSpeed: tr && tr.duration > 0 ? tr.path / tr.duration : 0 };
  };
  for (const key in map) { const a = build(key, map[key]); if (a) actions.set(key, a); if (map[key].hold) { const h = build(key + ':hold', { loop: true, ...map[key].hold }); if (h) actions.set(key + ':hold', h); } }

  // ---- the blade, on the right hand. Bone space is centimetres (the armature is scaled 0.01), so the blade group is scaled up.
  // A model with its own `blade` keeps that one: its grip is already fitted, so it is not aimed either.
  const ownBlade = model.getObjectByName('blade'), ownTip = model.getObjectByName('blade_tip'), fitted = !!(ownBlade && ownTip);
  const blade = fitted ? ownBlade : new THREE.Group(), tip = fitted ? ownTip : new THREE.Object3D(); if (!fitted) addBlade();
  function addBlade() { handR.add(blade);
  const steel = new THREE.MeshStandardMaterial({ color: 0x8e96a8, roughness: 0.25, metalness: 0.9 }), dark = new THREE.MeshStandardMaterial({ color: 0x2b3140, roughness: 0.5, metalness: 0.5 }), edgeMat = new THREE.MeshBasicMaterial({ color: BLADE.glow.clone() });
  const part = (geo, mat, y, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = shadow; blade.add(m); return m; };
  part(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 8), dark, 0.0); part(new THREE.BoxGeometry(0.28, 0.05, 0.07), dark, 0.2);
  part(new THREE.BoxGeometry(0.11, BLADE.length, 0.025), steel, 0.2 + BLADE.length / 2); part(new THREE.BoxGeometry(0.025, BLADE.length, 0.032), edgeMat, 0.2 + BLADE.length / 2, false).position.x = 0.05;
  tip.position.y = 0.2 + BLADE.length; blade.add(tip); }
  const aimBlade = () => {
    // Two-handed grip: the blade runs from the left hand through the right hand and on. Measured once from the idle pose.
    model.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(handR.matrixWorld).invert(), scale = new THREE.Vector3().setFromMatrixScale(handR.matrixWorld);
    let dir = new THREE.Vector3(0, 1, 0);
    if (handL) { const l = new THREE.Vector3().setFromMatrixPosition(handL.matrixWorld).applyMatrix4(inv); if (l.length() * scale.x > 0.04) dir = l.multiplyScalar(-1).normalize(); }
    blade.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); blade.scale.setScalar(1 / scale.x);
    const palm = new THREE.Vector3(0, 9, 3); blade.position.copy(palm); // centimetres: into the fist
    return dir;
  };

  // ---- playback
  let cur = null, curKey = '', opts = {}, t = 0, phaseSpeed = 1, holding = false;
  let lean = 0, leanTarget = 0;
  const setSpeed = (a, s) => { a.action.timeScale = s; };
  const start = (key, fade, fromEnd = false) => {
    const a = actions.get(key); if (!a) return null;
    a.action.reset(); a.action.enabled = true; a.action.setEffectiveWeight(1);
    if (fromEnd) a.action.time = a.length;
    if (cur && cur !== a) { cur.action.fadeOut(fade); a.action.fadeIn(fade); } else if (!cur) a.action.fadeIn(0);
    a.action.play(); cur = a; return a;
  };

  const pose = (dt) => { lean += (leanTarget - lean) * (1 - Math.exp(-22 * dt)); model.rotation.x = lean; };

  const rig = {
    kind: 'glb', file: url.split('/').pop(), root, model, mixer, blade, tip, cloth, fitted, name: 'idle', time: 0, done: false, map, travel, clipNames: [...source.keys()],
    get rate() { return cur ? cur.action.timeScale : 0; },
    play(name, o = {}) {
      const key = name;
      const a = actions.get(key); if (!a) { if (!rig._warned) rig._warned = new Set(); if (!rig._warned.has(key)) { rig._warned.add(key); console.warn(`PlayerRig(glb): no clip mapped for "${key}"`); } return; }
      const e = a.entry;
      leanTarget = e.lean || 0;
      if (name === rig.name && !o.restart && (e.loop || !rig.done || holding)) {
        if (holding && !o.hold) { holding = false; const s = start(key, 0.05); setSpeed(s, e.speed); curKey = key; t = 0; } // released: play the real clip
        opts = o; return;
      }
      rig.name = name; opts = o; t = 0; rig.done = false;
      holding = !!o.hold && actions.has(key + ':hold');
      if (holding) { const h = start(key + ':hold', e.fade ?? 0.08); setSpeed(h, h.entry.speed ?? 1); curKey = key + ':hold'; return; }
      const s = start(key, e.fade ?? 0.08, e.speed < 0); curKey = key;
      // before the contact frame, play at the rate that lands it on the game's hit time
      phaseSpeed = s.contact != null && s.contact > 0 ? (o.hitAt > 0.02 ? s.contact / o.hitAt : e.pre ?? e.speed) : e.speed;
      setSpeed(s, phaseSpeed);
    },
    /** Running straight ahead at so many metres a second. The loop plays at the rate that covers exactly that ground, so no foot slides. */
    run(speed) {
      rig.play('run'); const a = actions.get('run');
      if (a && cur === a && a.groundSpeed > 0.1) setSpeed(a, Math.min(MAX_RATE, Math.max(0.5, speed / a.groundSpeed)));
    },
    update(dt) {
      if (cur && !holding) {
        const e = cur.entry;
        if (cur.contact != null && cur.action.time >= cur.contact && phaseSpeed !== e.speed) { phaseSpeed = e.speed; setSpeed(cur, e.speed); }
        if (!e.loop && cur.action.time >= cur.length - 1e-3) rig.done = true;
      }
      t += dt; rig.time = t;
      if (cur && !holding && cur.entry.next && t >= cur.entry.next.at) { const nk = cur.entry.next.key, n = start(nk, actions.get(nk)?.entry.fade ?? 0.08); if (n) { phaseSpeed = n.entry.speed; setSpeed(n, phaseSpeed); leanTarget = n.entry.lean || 0; rig.done = false; } }
      mixer.update(dt);
      pose(dt);
      if (cloth && dt > 0) { clothTime += dt; root.updateMatrixWorld(true); cloth.update(dt, clothTime); }
    },
    // For tuning: where the blade tip moves fastest in a Mixamo clip (the likely contact frames), sampled at 60 Hz.
    // `v` is the tip's velocity there in the figure's own space (x: to its left, y: up, z: ahead), which gives the cut's direction.
    analyze(clipName) {
      const src = source.get(clipName); if (!src) return null;
      const m2 = new THREE.AnimationMixer(model), a = m2.clipAction(src); a.play();
      const q = new THREE.Vector3(), last = new THREE.Vector3(), speeds = []; const step = 1 / 60;
      mixer.stopAllAction(); model.rotation.set(0, 0, 0);
      for (let i = 0; i * step <= src.duration; i++) { m2.setTime(i * step); model.updateMatrixWorld(true); tip.getWorldPosition(q); root.worldToLocal(q); if (i) speeds.push({ t: +(i * step).toFixed(3), v: q.distanceTo(last) / step, x: +q.x.toFixed(2), y: +q.y.toFixed(2), z: +q.z.toFixed(2), d: [+((q.x - last.x) / step).toFixed(1), +((q.y - last.y) / step).toFixed(1), +((q.z - last.z) / step).toFixed(1)] }); last.copy(q); }
      m2.stopAllAction(); m2.uncacheRoot(model);
      const peaks = []; for (let i = 1; i < speeds.length - 1; i++) if (speeds[i].v > speeds[i - 1].v && speeds[i].v >= speeds[i + 1].v && speeds[i].v > 6) peaks.push(speeds[i]);
      peaks.sort((u, w) => w.v - u.v);
      if (cur) { cur.action.reset().play(); }
      return { clip: clipName, duration: +src.duration.toFixed(2), travel: travel[clipName], peaks: peaks.slice(0, 6).map((k) => ({ t: k.t, speed: +k.v.toFixed(1), at: [k.x, k.y, k.z], v: k.d })) };
    },
    // For tuning: show one Mixamo clip frozen at a time, ignoring the map.
    pose(clipName, time) {
      const src = source.get(clipName); if (!src) return false;
      mixer.stopAllAction(); const a = mixer.clipAction(src); a.reset().play(); a.paused = true; a.time = Math.min(src.duration, time); mixer.update(0); cur = null; rig.name = 'pose:' + clipName; return true;
    },
  };

  // settle on the idle pose, then fit the blade to the grip
  rig.play('idle', { restart: true }); mixer.update(0.5); if (!fitted) rig.bladeAxis = aimBlade().toArray().map((n) => +n.toFixed(3));
  if (cloth) { root.updateMatrixWorld(true); cloth.reset(); }
  return rig;
}
