// The line on the floor round the sleeping boss: crossing it starts the fight (CFG.fight.engage). Thin, still and cold, for orange and red on the floor mean danger here.
// It flares and is gone when the fight starts, and it is back with the next round.
import * as THREE from 'three';
import { vec3, float, uniform, positionLocal, length, abs, atan, smoothstep, max, fract } from 'three/tsl';
import { CFG } from '../core/config.js';

const NO_MIRROR = 3;                             // see heroMark.js

export function createEngageRing(world) {
  const { scene, bus, boss } = world, F = CFG.fight, R = F.engage, SIZE = R + 3;
  const uLevel = uniform(0), uFlare = uniform(0), at = length(positionLocal.xz).mul(SIZE), off = abs(at.sub(uFlare.mul(1.4).add(R)));      // in metres
  const line = smoothstep(uFlare.mul(0.12).add(0.05), 0.015, off), haze = smoothstep(0.9, 0, off).pow(2).mul(uFlare.mul(0.5).add(0.09)), dark = smoothstep(0.22, 0.05, off).mul(0.35);
  const turn = fract(atan(positionLocal.x, positionLocal.z).mul(24 / (Math.PI * 2))), tick = smoothstep(0.012, 0.004, abs(turn.sub(0.5))).mul(smoothstep(0.34, 0.3, abs(at.sub(float(R).add(0.2)))));      // 24 short marks, as on a dial
  const lit = max(max(line, tick.mul(0.8)), haze), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false }); m.name = 'engage-ring';
  m.colorNode = vec3(0.62, 0.95, 1.0).mul(uFlare.mul(3.2).add(0.95)).mul(lit); m.opacityNode = max(lit, dark).mul(uLevel);
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), m); ring.name = 'engage-ring'; ring.scale.setScalar(SIZE); ring.position.y = 0.055; ring.renderOrder = 2; ring.frustumCulled = false; ring.layers.set(NO_MIRROR); scene.add(ring);
  let flare = -1, warming = false;
  bus.on('fight:engage', (e) => { flare = e.why === 'test' ? 1 : 0; });
  const api = {
    mesh: ring,
    update(dt) {
      if (warming) return; if (!boss.awake) flare = -1; else if (flare >= 0 && flare < 1) flare = Math.min(1, flare + dt / F.flare);
      const rest = 0.62, on = flare < 0; ring.visible = on || flare < 1; if (!ring.visible) { uLevel.value = 0; return; }
      if (on) { uFlare.value = 0; uLevel.value += ((world.forming ? 0 : rest) - uLevel.value) * (1 - Math.exp(-4 * dt)); }
      else { uFlare.value = 1 - (1 - flare) ** 3; uLevel.value = (1 - flare) ** 1.5; }
    },
    warm(on) { warming = on; ring.visible = true; uLevel.value = on ? 0.01 : 0; },
  };
  return api;
}
