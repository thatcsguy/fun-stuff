// Which way the boss faces, on the floor: a thin ring round its base, three quarters of the way round, and an arrowhead in the open quarter. Always there, before the fight as well.
// Pale and still, for orange and red on the floor mean danger here. A counter has to be made from in front of it, so while it can be countered (CFG.facing.counter) the ring turns
// the light blue of its body and the two edges of the cone in which a counter lands show faintly, as far out as it reaches.
import * as THREE from 'three';
import { vec3, float, uniform, positionLocal, length, abs, atan, smoothstep, max, mix } from 'three/tsl';
import { CFG } from '../core/config.js';

const NO_MIRROR = 3;                             // see heroMark.js

export function createBossFacing(world) {
  const { scene, boss } = world, F = CFG.facing, R = F.radius, FAR = CFG.boss.radius + CFG.counter.range, SIZE = FAR + 0.5, CONE = CFG.counter.cone / 2 * Math.PI / 180;
  const uLevel = uniform(0), uOpen = uniform(0), px = abs(positionLocal.x).mul(SIZE), pz = positionLocal.z.mul(SIZE), at = length(positionLocal.xz).mul(SIZE), turn = abs(atan(positionLocal.x, positionLocal.z));      // in metres; it faces +Z
  const off = abs(at.sub(R)), arc = smoothstep(float(F.gap / 2 * Math.PI / 180), F.gap / 2 * Math.PI / 180 + 0.025, turn);
  // the arrowhead: tip outward, its back hollowed. d: m inside its nearest edge
  const tip = R + F.point, back = R - 0.2, k = F.point * 0.62 / (tip - back), d = float(tip).sub(pz).mul(k).sub(px).mul(0.8).min(pz.sub(back).sub(float(0.42).sub(px.mul(0.6)).max(0)));
  const head = smoothstep(0, 0.05, d), line = smoothstep(F.width, F.width * 0.45, off).mul(arc), dark = max(smoothstep(F.width * 3.2, F.width, off).mul(arc), smoothstep(-0.16, 0, d));
  const side = abs(turn.sub(CONE)).mul(at), edges = smoothstep(0.09, 0.03, side).mul(smoothstep(R - 0.2, R + 0.4, at)).mul(smoothstep(FAR, FAR - 2.5, at)).mul(uOpen).mul(0.6);
  const lit = max(max(line, head), edges), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false }); m.name = 'boss-facing';
  m.colorNode = mix(vec3(0.80, 0.86, 0.90), vec3(0.5, 1.25, 2.2), uOpen).mul(lit); m.opacityNode = max(lit, dark.mul(0.45)).mul(uLevel);
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), m); ring.name = 'boss-facing'; ring.scale.setScalar(SIZE); ring.position.y = 0.058; ring.renderOrder = 7; ring.frustumCulled = false; ring.layers.set(NO_MIRROR); scene.add(ring);
  let warming = false;
  const api = {
    mesh: ring,
    update(dt) {
      if (warming) return; const ease = (u, to, rate) => { u.value += (to - u.value) * (1 - Math.exp(-rate * dt)); };
      ease(uLevel, boss.alive && !world.forming && !world.player.watching && world.player.state !== 'cine' ? F.level : 0, 8); ease(uOpen, F.counter && boss.counterable ? 1 : 0, 22);
      ring.visible = uLevel.value > 0.004; ring.position.x = boss.pos.x; ring.position.z = boss.pos.z; ring.rotation.y = boss.yaw;
    },
    warm(on) { warming = on; ring.visible = true; uLevel.value = on ? 0.01 : 0; },
  };
  return api;
}
