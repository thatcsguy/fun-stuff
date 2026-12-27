// Stand-in player figure behind the PlayerRig interface from the build plan:
//   rig.root            Object3D, origin at the feet, facing +Z
//   rig.play(name, o)   start a clip. o: { duration (s), loop, restart, dir (-1|1) }
//   rig.run(speed)      the running loop, straight ahead, at a ground speed
//   rig.update(dt)      advance it
// The real Mixamo-driven rig replaces this file's export and maps the same clip names (listed in CLIPS) to its own animations.
// Everything here is procedural: a few joint angles per clip, blended.
import * as THREE from 'three';

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const seg = (t, a, b) => clamp01((t - a) / (b - a));
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const easeIn = (x) => x * x;
const easeInOut = (x) => x * x * (3 - 2 * x);
const lerp = (a, b, t) => a + (b - a) * t;

// Joint set. w* is the weapon pivot (Euler order YXZ): wx tips the blade forward (pi/2 = pointing ahead), wy swings it sideways (negative = to the character's right).
const REST = { lean: 0, roll: 0, twist: 0, crouch: 0, flip: 0, wx: 2.15, wy: -0.55, wz: 0.2, armL: 0.2, armR: 0.5, legL: 0, legR: 0, glow: 0.35, stretch: 1 };

// Each clip: (j, u, t, o) writes joint targets. u = 0..1 through the clip, t = seconds. `snap` clips skip blending (fast swings must not be smoothed away).
const CLIPS = {
  idle: { loop: true, duration: 2.4, fn(j, u) { const b = Math.sin(u * Math.PI * 2); j.crouch = -0.015 + b * 0.012; j.wx = 2.15 + b * 0.03; j.armL = 0.2 + b * 0.03; } },
  run: { loop: true, duration: 0.5, fn(j, u) { const s = Math.sin(u * Math.PI * 2); j.lean = 0.3; j.legL = s * 0.95; j.legR = -s * 0.95; j.armL = s * 0.8; j.armR = -0.5; j.crouch = -0.04 + Math.abs(s) * 0.05; j.wx = -2.35; j.wy = 0.25; j.wz = 0.1; j.glow = 0.3; } },
  fall: { loop: true, duration: 1, fn(j) { j.lean = -0.05; j.legL = 0.3; j.legR = -0.2; j.armL = -1.5; j.wx = -1.9; j.wy = 0.2; } },
  dodge: { snap: true, duration: 0.24, fn(j, u, t, o) { const e = Math.sin(u * Math.PI); j.lean = 0.75; j.crouch = -0.38 * e - 0.08; j.legL = 0.9; j.legR = -1.1; j.armL = -1.2; j.wx = -1.75; j.wy = 0.3; j.stretch = 1 + 0.25 * e; j.glow = 1.4; } },
  // basic combo: right-to-left, left-to-right, overhead
  attack1: { snap: true, duration: 0.4, fn(j, u, t) { const s = easeOut(seg(t, 0.03, 0.15)); j.wx = 1.5; j.wy = lerp(-1.9, 1.9, s); j.wz = 0.2; j.twist = lerp(-0.5, 0.6, s); j.lean = 0.22; j.legL = 0.5; j.legR = -0.4; j.armL = -0.3; j.glow = 2.2 - u; } },
  attack2: { snap: true, duration: 0.4, fn(j, u, t) { const s = easeOut(seg(t, 0.03, 0.15)); j.wx = lerp(1.15, 1.75, s); j.wy = lerp(1.9, -1.9, s); j.wz = -0.3; j.twist = lerp(0.6, -0.6, s); j.lean = 0.22; j.legL = -0.4; j.legR = 0.5; j.armL = 0.6; j.glow = 2.2 - u; } },
  attack3: { snap: true, duration: 0.55, fn(j, u, t) { const up = easeOut(seg(t, 0, 0.09)), s = easeIn(seg(t, 0.09, 0.19)); j.wx = lerp(lerp(1.2, -0.9, up), 2.45, s); j.wy = 0; j.wz = 0; j.lean = lerp(-0.15, 0.5, s); j.crouch = -0.22 * s; j.legL = 0.7 * s; j.legR = -0.5 * s; j.armL = 0.4; j.glow = 3 - u * 1.5; j.stretch = lerp(1.1, 0.95, s); } },
  rend: { snap: true, duration: 0.55, fn(j, u, t) { const a = easeOut(seg(t, 0.02, 0.12)), b = easeOut(seg(t, 0.18, 0.28)); j.wx = lerp(lerp(0.9, 2.0, a), 0.95, b); j.wy = lerp(lerp(-1.8, 1.8, a), -1.8, b); j.twist = lerp(lerp(-0.6, 0.7, a), -0.7, b); j.lean = 0.3; j.legL = 0.6; j.legR = -0.5; j.glow = 2.6; } },
  skyline: { snap: true, duration: 0.7, fn(j, u, t) { const s = easeOut(seg(t, 0.04, 0.18)); j.wx = lerp(2.6, -0.5, s); j.wy = -0.1; j.lean = lerp(0.45, -0.3, s); j.crouch = lerp(-0.3, 0, s); j.legL = 0.5; j.legR = -0.8 * s; j.armL = -1.4 * s; j.glow = 3; j.twist = Math.PI * 2 * easeOut(seg(t, 0.1, 0.5)); j.stretch = 1.1; } },
  recoil: { snap: true, duration: 0.8, fn(j, u, t) { const s = easeOut(seg(t, 0.02, 0.12)), f = easeInOut(seg(t, 0.12, 0.62)); j.wx = 1.45; j.wy = lerp(-1.9, 1.7, s); j.twist = lerp(-0.5, 0.4, s); j.flip = -Math.PI * 2 * f; j.crouch = -0.25 * Math.sin(f * Math.PI); j.legL = 0.9 * Math.sin(f * Math.PI); j.legR = 0.7 * Math.sin(f * Math.PI); j.lean = 0.2 * (1 - f); j.glow = 2.4; } },
  crescendo: { snap: true, duration: 1.05, fn(j, u, t) { const w = easeOut(seg(t, 0, 0.4)), s = easeIn(seg(t, 0.46, 0.57)); j.wx = lerp(lerp(2.0, -1.25, w), 2.55, s); j.wy = 0; j.wz = 0; j.lean = lerp(lerp(0, -0.35, w), 0.7, s); j.crouch = lerp(-0.12 * w, -0.4, s); j.legL = lerp(-0.3 * w, 0.9, s); j.legR = lerp(0.3 * w, -0.7, s); j.armL = -2.2 * w * (1 - s); j.glow = 1 + 4 * w; j.stretch = lerp(1 + 0.1 * w, 0.9, s); } },
  lunge: { snap: true, duration: 0.5, fn(j, u, t) { const e = easeOut(seg(t, 0.04, 0.3)); j.wx = lerp(1.57, 2.1, e); j.wy = lerp(-0.1, -0.5, e); j.lean = lerp(0.85, 0.1, e); j.crouch = lerp(-0.3, 0, e); j.legL = lerp(1.1, 0, e); j.legR = lerp(-1.2, 0, e); j.armL = -1.3; j.stretch = lerp(1.3, 1, e); j.glow = 3; } },
  counter: { snap: true, duration: 0.5, fn(j, u, t) { const e = easeOut(seg(t, 0, 0.07)); j.wx = lerp(2.0, 0.35, e); j.wy = lerp(-0.5, 0.55, e); j.wz = lerp(0.2, 0.9, e); j.lean = -0.08; j.crouch = -0.16; j.legL = 0.4; j.legR = -0.5; j.armL = 0.9; j.glow = 2 + 3 * (1 - u); } },
  counterHit: { snap: true, duration: 0.6, fn(j, u, t) { const s = easeOut(seg(t, 0, 0.14)); j.wx = 1.4; j.wy = lerp(1.8, -2.0, s); j.twist = lerp(0.6, -0.8, s); j.lean = 0.35; j.legL = -0.5; j.legR = 0.6; j.glow = 5; } },
  potion: { duration: 0.5, fn(j, u) { j.armL = -2.4; j.lean = -0.12; } },
  hit: { snap: true, duration: 0.3, fn(j, u) { const e = 1 - u; j.lean = -0.4 * e; j.crouch = -0.12 * e; j.roll = 0.2 * e; } },
  dead: { duration: 0.8, fn(j, u) { const e = easeOut(u); j.lean = -1.45 * e; j.crouch = -0.75 * e; j.wx = 1.6; j.wy = -1.5; j.glow = 0; } },
  // Last Light placeholder: crouch and charge, leap, the cut, landing hold. The game moves the root; the clip only poses.
  tempoBreak: { snap: true, duration: 3.4, fn(j, u, t) {
    const charge = easeOut(seg(t, 0, 0.7)), leap = seg(t, 0.7, 1.5), cut = easeOut(seg(t, 1.5, 1.72)), hold = seg(t, 1.72, 3.2);
    j.crouch = lerp(-0.5 * charge, 0, seg(t, 0.7, 0.8)); j.lean = lerp(0.25 * charge, -0.2, leap);
    j.wx = lerp(lerp(2.1, -1.1, charge), 1.5, cut); j.wy = lerp(lerp(-0.5, -1.6, leap), 2.0, cut); j.wz = 0.2;
    j.flip = -Math.PI * 2 * easeInOut(seg(t, 0.75, 1.45)); j.twist = lerp(0, 0.8, cut); j.legL = 0.8 * Math.sin(leap * Math.PI); j.legR = 0.5 * Math.sin(leap * Math.PI);
    j.glow = 2 + 6 * charge; if (t > 1.72) { j.lean = 0.3; j.crouch = -0.3; j.legL = 0.7; j.legR = -0.6; j.glow = lerp(8, 1, hold); }
  } },
};
export const CLIP_NAMES = Object.keys(CLIPS);

export function createStandInRig() {
  const root = new THREE.Group(); root.name = 'PlayerRig(stand-in)';
  const pivot = new THREE.Group(); pivot.position.y = 0.95; root.add(pivot);

  const suit = new THREE.MeshStandardMaterial({ color: 0x5a6680, roughness: 0.55, metalness: 0.4 });
  const plate = new THREE.MeshStandardMaterial({ color: 0xc9ccd6, roughness: 0.35, metalness: 0.7 });
  const accent = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2.4, 3.2) });
  const cloth = new THREE.MeshStandardMaterial({ color: 0xa3222b, roughness: 0.8 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x8e96a8, roughness: 0.25, metalness: 0.9 });
  const edgeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 1.6, 2.2) });
  const add = (parent, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };

  add(pivot, new THREE.CapsuleGeometry(0.24, 0.42, 6, 14), suit, 0, 0.3, 0);                 // torso
  add(pivot, new THREE.BoxGeometry(0.36, 0.3, 0.12), plate, 0, 0.4, 0.2);                    // chest plate: the front
  add(pivot, new THREE.BoxGeometry(0.2, 0.08, 0.06), accent, 0, 0.42, 0.27);                 // chest light
  add(pivot, new THREE.SphereGeometry(0.15, 16, 12), plate, 0, 0.74, 0.01);                  // head
  add(pivot, new THREE.BoxGeometry(0.2, 0.05, 0.09), accent, 0, 0.76, 0.12);                 // visor
  add(pivot, new THREE.BoxGeometry(0.3, 0.14, 0.2), plate, 0.33, 0.52, 0);                   // shoulders
  add(pivot, new THREE.BoxGeometry(0.3, 0.14, 0.2), plate, -0.33, 0.52, 0);
  const scarf = add(pivot, new THREE.BoxGeometry(0.16, 0.7, 0.03), cloth, 0.06, 0.25, -0.3); scarf.rotation.x = -0.35; // a tail down the back

  const limb = (x, y, len, r, mat) => { const g = new THREE.Group(); g.position.set(x, y, 0); const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), mat); m.position.y = -len / 2 - r * 0.5; m.castShadow = true; g.add(m); pivot.add(g); return g; };
  const armL = limb(0.36, 0.5, 0.5, 0.075, suit), armR = limb(-0.36, 0.5, 0.5, 0.075, suit);
  const legL = limb(0.13, -0.02, 0.72, 0.1, suit), legR = limb(-0.13, -0.02, 0.72, 0.1, suit);

  const weapon = new THREE.Group(); weapon.position.set(-0.34, 0.2, 0.22); weapon.rotation.order = 'YXZ'; pivot.add(weapon);
  add(weapon, new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8), suit, 0, 0.02, 0);            // grip
  add(weapon, new THREE.BoxGeometry(0.26, 0.05, 0.07), plate, 0, 0.25, 0);                   // guard
  add(weapon, new THREE.BoxGeometry(0.11, 1.72, 0.025), steel, 0, 1.13, 0);                  // blade, 1.7 m
  const edge = add(weapon, new THREE.BoxGeometry(0.025, 1.72, 0.032), edgeMat, 0.05, 1.13, 0); edge.castShadow = false;
  const tip = new THREE.Object3D(); tip.position.set(0, 1.95, 0); weapon.add(tip);

  const j = { ...REST }, target = { ...REST };
  let clip = CLIPS.idle, name = 'idle', t = 0, duration = clip.duration, opts = {}, blendRate = 14;
  const edgeColor = new THREE.Color();

  const rig = {
    kind: 'proc', root, weapon, tip, name: 'idle', time: 0, done: false,
    play(n, o = {}) {
      const c = CLIPS[n]; if (!c) { console.warn(`PlayerRig: no clip "${n}"`); return; }
      if (n === name && !o.restart && (c.loop || t < duration)) { opts = o; return; }
      clip = c; name = n; rig.name = n; t = 0; opts = o; duration = o.duration || c.duration; rig.done = false;
      blendRate = c.snap ? 60 : 14;
    },
    run() { rig.play('run'); },
    update(dt) {
      if (!opts.hold) t += dt; rig.time = t;
      let u = t / duration;
      if (clip.loop) u -= Math.floor(u); else if (u >= 1) { u = 1; rig.done = true; }
      Object.assign(target, REST);
      clip.fn(target, u, clip.loop ? u * duration : Math.min(t, duration), opts);
      const k = 1 - Math.exp(-blendRate * dt);
      for (const key in j) j[key] = key === 'flip' || key === 'twist' ? (clip.snap ? target[key] : j[key] + (target[key] - j[key]) * k) : j[key] + (target[key] - j[key]) * k;
      pivot.position.y = 0.95 + j.crouch;
      pivot.rotation.set(j.lean + j.flip, j.twist, j.roll, 'YXZ');
      pivot.scale.set(1 / Math.sqrt(j.stretch), 1, j.stretch); // stretch along the facing axis for speed poses
      weapon.rotation.set(j.wx, j.wy, j.wz);
      armL.rotation.x = j.armL; armR.rotation.x = -Math.min(2.6, Math.max(0.2, j.wx * 0.5)); armR.rotation.z = j.wy * 0.4;
      legL.rotation.x = -j.legL; legR.rotation.x = -j.legR;
      scarf.rotation.x = -0.35 - j.lean * 0.9;
      edgeMat.color.copy(edgeColor.setRGB(0.5, 1.6, 2.2)).multiplyScalar(0.25 + j.glow);
    },
    joints: j,
  };
  rig.update(0);
  return rig;
}
