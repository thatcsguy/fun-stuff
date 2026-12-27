// Where a tower of Monolith Drop is going to land, also when that is off the screen: a thin ring on the floor that closes in on the spot and is there as the tower lands.
// Any piece of it is enough: its chevrons point at the middle, and how much it bends and how fast it comes tell how far that is.
// It is information, not danger, and must not look like it: line work only, cold white, moving inward. What hurts is red or purple, or a band of fire that rolls outward.
import * as THREE from 'three';
import { vec3, float, uniform, positionLocal, positionWorld, length, abs, atan, smoothstep, max, min, floor, fract, fwidth, step } from 'three/tsl';
import { CFG } from '../core/config.js';

const NO_MIRROR = 3;                             // see heroMark.js
const TAU = Math.PI * 2;

export function createDropMarks(scene) {
  const C = CFG.towerMark, plane = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const make = () => {
    const uSize = uniform(1), uR = uniform(1), uLevel = uniform(0), at = positionLocal.xz.mul(uSize), r = length(at), px = fwidth(r);      // in metres; px: how much floor one pixel covers
    const stroke = (d, wide) => { const half = max(float(wide / 2), px.mul(0.7)); return smoothstep(half.add(px.mul(0.6)), half.sub(px.mul(0.6)), abs(d)); };
    const line = stroke(r.sub(uR), C.width);
    // the chevrons run just inside the line, their points towards the middle. As the ring gets small there is no room for all of them: every third stays
    const turn = atan(at.x, at.y).mul(C.chevrons / TAU), along = abs(fract(turn).sub(0.5)).mul(TAU / C.chevrons).mul(r), size = min(float(C.size), uR.mul(0.16));
    const third = step(fract(floor(turn).div(3).add(0.01)), 0.2), few = max(third, smoothstep(10, 18, uR));
    const chevron = stroke(r.sub(uR).add(size.mul(1.7)).sub(along.mul(1.1)).mul(0.67), C.width * 1.5).mul(smoothstep(size, size.mul(0.9), along)).mul(few);
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false }); m.name = 'drop-mark';
    m.colorNode = vec3(...C.color); m.opacityNode = max(line.mul(0.8), chevron).mul(uLevel).mul(smoothstep(CFG.arena.edge, CFG.arena.edge - 1, length(positionWorld.xz)));      // not beyond the floor
    const o = new THREE.Mesh(plane, m); o.name = 'drop-mark'; o.position.y = 0.055; o.renderOrder = 4; o.frustumCulled = false; o.visible = false; o.layers.set(NO_MIRROR); scene.add(o);
    return { o, uSize, uR, uLevel, taken: false };
  };
  const pool = Array.from({ length: 4 }, make);      // three towers at most fall in one cast
  return {
    get shown() { return pool.filter((q) => q.o.visible).length; },
    /** One mark, closing on (x, z). set(t, telegraph): t s into the warning. cancel() at any time; null if none is free. */
    take(x, z) {
      const q = pool.find((p) => !p.taken); if (!q) return null; q.taken = true; q.o.position.x = x; q.o.position.z = z; let done = false;
      return {
        set(t, telegraph) {
          if (done) return; const u = Math.min(1, t / telegraph), left = (1 - u) ** C.ease, R = CFG.tower.radius + (C.from - CFG.tower.radius) * left;
          q.uR.value = R; q.uSize.value = R + 1; q.o.scale.setScalar(R + 1); q.uLevel.value = C.level * Math.min(1, t / C.fade) * (1 - (1 - C.far) * Math.min(1, R / C.from)); q.o.visible = true;
        },
        cancel() { if (!done) { done = true; q.taken = false; q.o.visible = false; } },
      };
    },
    /** Drawn once behind the loading cover, so that no shader is built in the fight. */
    warm(on) { for (const q of pool) { q.o.visible = on; q.uLevel.value = on ? 0.01 : 0; } },
  };
}
