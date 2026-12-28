// What keeps the hero findable from the high camera, and what answers the mouse on the floor:
//   a silhouette   he is drawn a second time, in flat glowing teal, only where something stands in front of him (the boss, a tower)
//   a ring         on the floor under him, with a notch that points the way he faces (Patrick 2026-12-28: not at the cursor any more, which shows that itself; his facing is what a look-away rule would ask about); seen through whatever is in front of it, fainter
//   a click mark   closing in on the spot a click sent him to, and a small dot there until he arrives
// None of it is in the floor's mirror. Colours are cold on purpose: in this arena orange and gold on the floor mean danger.
import * as THREE from 'three';
import { vec3, float, uniform, positionLocal, positionWorld, normalView, positionViewDirection, length, abs, atan, smoothstep, mix, max, min, saturate, step, fract } from 'three/tsl';
import { CFG } from '../core/config.js';
import { wrapAngle } from './camera.js';

const NO_MIRROR = 3;                             // the arena's layer for things its mirror must not draw (src/env/structures.js)
const HERO_ORDER = 51;                           // everything solid is drawn first, then the silhouette, then the hero over it
const ICE = [0.62, 0.95, 1.0];

export function createHeroMark(world) {
  const { scene, camera, player, bus } = world; camera.layers.enable(NO_MIRROR);
  const group = new THREE.Group(); group.name = 'hero-mark'; scene.add(group);

  // ---- the silhouette: opaque, "greater" depth test, between the scenery and the hero himself, so he never shows through his own body
  const ghostMat = new THREE.MeshBasicNodeMaterial({ fog: false, depthWrite: false, depthFunc: THREE.GreaterDepth }); ghostMat.name = 'hero-silhouette';
  { const rim = saturate(float(1).sub(abs(normalView.dot(positionViewDirection)))).pow(1.6); ghostMat.colorNode = mix(vec3(0.02, 0.16, 0.22), vec3(0.55, 2.1, 2.6), rim); ghostMat.opacityNode = step(0.04, positionWorld.y); ghostMat.alphaTest = 0.5; }
  const meshes = []; player.rig.root.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    const many = Array.isArray(o.material); if (!many && (o.material.transparent || /^light_(spine|dodge|dock|trim|mask)/.test(o.material.name))) { o.renderOrder = HERO_ORDER; continue; }      // his lamps lie flat on him: his body has their outline
    let g; if (o.isSkinnedMesh) { g = new THREE.SkinnedMesh(o.geometry, ghostMat); g.bindMode = o.bindMode; g.bind(o.skeleton, o.bindMatrix); } else g = new THREE.Mesh(o.geometry, ghostMat);
    g.position.copy(o.position); g.quaternion.copy(o.quaternion); g.scale.copy(o.scale); g.userData.noGhost = true; g.castShadow = g.receiveShadow = false; g.frustumCulled = false; g.renderOrder = HERO_ORDER - 1; g.layers.set(NO_MIRROR);
    g.name = 'silhouette'; o.parent.add(g); o.renderOrder = HERO_ORDER;
  }

  // ---- flat marks
  const plane = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const flat = (name, make, over = false) => {
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, depthFunc: over ? THREE.GreaterDepth : THREE.LessEqualDepth }); m.name = name; make(m);
    const o = new THREE.Mesh(plane, m); o.position.y = 0.06; o.renderOrder = 8; o.frustumCulled = false; o.layers.set(NO_MIRROR); group.add(o); return o;
  };
  const px = positionLocal.x, pz = positionLocal.z, rr = length(positionLocal.xz);
  const line = (at, half, soft = 0.03) => smoothstep(float(half).add(soft), half, abs(rr.sub(at)));

  // the ring: a thin bright line on a dark one, so that it reads on wet stone and on a glowing warning alike; the notch lies along +Z
  // While the dodge cools down the line is dark and fills up again, clockwise from the top of the screen; when it is ready it flashes and a second line runs outward.
  const R = 1.15, uPower = uniform(1), uUnder = uniform(0.55), uFill = uniform(1), uTurn = uniform(0), uPop = uniform(0), uAway = uniform(new THREE.Vector2(0, 1)), TAU = Math.PI * 2;
  const ringNode = (m) => {
    const turn = abs(atan(px, pz)), notch = smoothstep(0.03, 0.0, abs(px).sub(max(float(0), float(0.96).sub(pz).mul(0.62)))).mul(step(0.74, pz)).mul(step(pz, 0.97)), gap = smoothstep(0.17, 0.2, turn);
    const round = fract(float(CFG.camera.yaw).sub(atan(px, pz).add(uTurn)).div(TAU).add(2)), full = step(0.999, uFill), done = max(full, step(round, uFill)), head = smoothstep(0.03, 0, abs(round.sub(uFill))).mul(full.oneMinus());
    const arc = line(0.68, mix(float(0.026), float(0.009), full), 0.02).mul(mix(float(1), gap, full)).mul(mix(float(0.1), float(1), done)).mul(head.mul(0.9).add(1)), pop = line(uPop.oneMinus().mul(0.27).add(0.68), 0.02).mul(uPop);
    const lit = max(max(arc, notch.mul(mix(float(0.45), float(1), full))), pop), dark = max(line(0.68, 0.045, 0.04), smoothstep(0.08, 0, abs(px).sub(max(float(0), float(1.0).sub(pz).mul(0.7)))).mul(step(0.7, pz)).mul(step(pz, 1.0))), pool = smoothstep(0.68, 0.2, rr).mul(0.10);
    m.colorNode = vec3(...ICE).mul(lit.mul(uPop.mul(1.6).add(1.25 * CFG.player.ring))).add(vec3(0.1, 0.35, 0.45).mul(pool)); m.opacityNode = max(lit, max(dark.mul(0.5), pool)).mul(uPower);
  };
  const ring = flat('hero-ring', ringNode); ring.scale.setScalar(R);
  // The copy for what is in front of the ring is not drawn over the hero himself, who stands between the camera and the strip of floor behind his feet: uAway points along it.
  const under = flat('hero-ring-hidden', (m) => { const along = px.mul(uAway.x).add(pz.mul(uAway.y)), across = abs(px.mul(uAway.y).sub(pz.mul(uAway.x))); ringNode(m); m.opacityNode = m.opacityNode.mul(uUnder).mul(max(smoothstep(0.3, 0.42, across), smoothstep(0.02, -0.15, along))); }, true); under.scale.setScalar(R); under.visible = false;

  // click marks: a ring that closes on the spot with four ticks
  const marks = Array.from({ length: 4 }, () => {
    const u = uniform(1), o = flat('click-mark', (m) => {
      const at = mix(float(0.9), float(0.3), u.mul(2).min(1)), t = max(smoothstep(0.05, 0.02, abs(px)), smoothstep(0.05, 0.02, abs(pz))).mul(smoothstep(0.02, 0, rr.sub(at.add(0.12)))).mul(step(at, rr)), a = max(line(at, 0.03), t).mul(float(1).sub(u).pow(0.7));
      m.colorNode = vec3(...ICE).mul(1.3); m.opacityNode = max(a, line(at, 0.075, 0.05).mul(0.35).mul(float(1).sub(u)));
    }); o.visible = false; o.scale.setScalar(0.95); return { o, u, t: 1 };
  }); let next = 0;
  const dot = flat('goal-dot', (m) => { const d = smoothstep(0.42, 0.3, abs(px).add(abs(pz))); m.colorNode = vec3(...ICE).mul(1.1); m.opacityNode = max(d, smoothstep(0.75, 0.4, rr).mul(0.3)).mul(0.8); }); dot.scale.setScalar(0.3); dot.visible = false;
  bus.on('player:order', (e) => { const k = marks[next++ % marks.length]; k.t = 0; k.o.position.x = e.x; k.o.position.z = e.z; k.o.visible = true; });

  // is something tall between the camera and his feet? Upright cylinders again: the boss and the towers
  const hiddenBy = (o) => {
    const c = camera.position, p = player.pos, dx = c.x - p.x, dz = c.z - p.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, ox = o.x - p.x, oz = o.z - p.z, along = ox * ux + oz * uz, across = Math.abs(ox * uz - oz * ux);
    return along > 0 && across < o.r && (along - o.r) * (c.y / l) < o.h;
  };
  let warming = false, pop = 0; bus.on('player:dodgeReady', () => { pop = 1; });
  const api = {
    hidden: false,
    update(dt) {
      if (warming) return; const b = world.boss, p = player.pos, show = player.state !== 'cine' && player.state !== 'dead' && (player.watching || !world.cam.director.letterbox) && !world.ending;
      api.hidden = (b && b.alive && hiddenBy({ x: b.pos.x, z: b.pos.z, r: Math.max(b.radius, b.bodyRadius || 0), h: b.height })) || world.pillars.some((q) => q.sink < 0.5 && hiddenBy(q));
      ring.visible = show; under.visible = show; uUnder.value = api.hidden ? 0.55 : 0.8;   // also through loose scales and the hem of the coat
      ring.position.x = under.position.x = p.x; ring.position.z = under.position.z = p.z;
      const far = player.watching ? camera.position.distanceTo(p) * Math.tan(camera.fov * Math.PI / 360) / (CFG.camera.dist * Math.tan(CFG.camera.fov * Math.PI / 360)) : 1, size = R * Math.min(2.6, Math.max(1, far * 1.25)); ring.scale.setScalar(size); under.scale.setScalar(size);      // in the wide picture of a shot it stays as easy to find
      const aim = player.rigYaw /* the way the figure is drawn facing */; ring.rotation.y += wrapAngle(aim - ring.rotation.y) * (1 - Math.exp(-40 * dt)); under.rotation.y = uTurn.value = ring.rotation.y; { const x = p.x - camera.position.x, z = p.z - camera.position.z, l = Math.hypot(x, z) || 1, c = Math.cos(uTurn.value), s = Math.sin(uTurn.value); uAway.value.set((x * c - z * s) / l, (x * s + z * c) / l); } const left = player.dodge.readyAt - player.t; uFill.value = left > 0 ? Math.min(0.998, 1 - left / CFG.dodge.cooldown) : 1; pop = Math.max(0, pop - dt / 0.3); uPop.value = left > 0 ? 0 : pop; uPower.value = p.y > 0.4 ? 0.5 : 0.9;
      for (const k of marks) if (k.o.visible) { k.t += dt / 0.45; k.u.value = Math.min(1, k.t); if (k.t >= 1) k.o.visible = false; }
      dot.visible = show && !!player.goal && !world.input.held('move'); if (dot.visible) { dot.position.x = player.goal.x; dot.position.z = player.goal.z; }
    },
    clear() { pop = 0; for (const k of marks) { k.t = 1; k.o.visible = false; } dot.visible = false; },
    /** Draw every variant once behind the loading cover, so that no shader is built mid-fight. */
    warm(on) { warming = on; for (const o of [ring, under, dot, ...marks.map((k) => k.o)]) o.visible = on; },
  };
  return api;
}
