// The enemy under the cursor. Every enemy in world.enemies offers:
//   alive, pos ({ x, z }), radius (its footprint), height
//   body(out)    optional: adds its hit volumes, capsules { a, b, radius } in world metres, to `out`
//   gapTo(p)     metres from p to the nearest part of it that a blow can reach
// The test is made on the screen: how far the cursor is from the outline of its body. Within CFG.aim.pad counts as on it.
import * as THREE from 'three';
import { CFG } from '../core/config.js';

export function createTargeting(world) {
  const { cam } = world, u = new THREE.Vector3(), w = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3();
  const list = [], column = { a: new THREE.Vector3(), b: new THREE.Vector3(), radius: 0 };
  let kept = null, left = 0;       // the last target, and how long it still counts once the cursor has slipped off it

  // From the ray to the capsule's surface, as a share of the screen's height at that depth. Below 0: the ray goes through it.
  const miss = ({ o, d }, v) => {
    u.copy(v.b).sub(v.a); w.copy(v.a).sub(o); const uu = u.dot(u), ud = u.dot(d), den = uu - ud * ud;
    let k = den > 1e-6 ? (ud * w.dot(d) - u.dot(w)) / den : 0; k = k < 0 ? 0 : k > 1 ? 1 : k;
    p.copy(v.a).addScaledVector(u, k); const t = p.dot(d) - o.dot(d); if (t <= 0) return Infinity;
    return (p.distanceTo(q.copy(o).addScaledVector(d, t)) - v.radius) / (2 * t * Math.tan(CFG.camera.fov * Math.PI / 360));
  };
  const outline = (ray, e) => {
    list.length = 0; if (e.body) e.body(list);
    column.a.set(e.pos.x, e.radius * 0.5, e.pos.z); column.b.set(e.pos.x, Math.max(column.a.y, e.height * 0.8), e.pos.z); column.radius = e.radius; list.push(column);   // the middle of it always counts, also while it is scattered
    let best = Infinity; for (const v of list) best = Math.min(best, miss(ray, v)); return best;
  };
  return {
    /** The enemy under (x, y) on the screen, or null. Call it once a frame. */
    update(dt, x, y) {
      const ray = cam.ray(x, y); let best = null, at = CFG.aim.pad; for (const e of world.enemies) if (e.alive) { const m = outline(ray, e); if (m <= at) { at = m; best = e; } }
      if (best) { kept = best; left = CFG.aim.keep; return best; }
      left -= dt; if (left <= 0 || !kept || !kept.alive) kept = null; return kept;
    },
    clear() { kept = null; },
  };
}
