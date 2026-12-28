// Leaves out what cannot be in the picture. Everything beyond the platform is one ring round the arena, so the usual test (a ball round each mesh against the view) never drops any of it: from the
// middle one is always looking at some of the ball. But the fight's camera looks down, and mostly sees nothing but floor. Two tests, once a frame:
//   the picture    is every corner of the view on the platform, and the camera over it? Then so is all that lies between, and nothing outside can be seen
//   the mirror     its rays go up at least as steeply as the flattest of the view's comes down: what never stands that high over the floor is not in it
// Which camera sees a mesh is said with layers: one bit for the view, one for the mirror, one for the shadows.
import * as THREE from 'three';
import { NO_MIRROR_LAYER } from './structures.js';

const VIEW = 1 << 4, MIRROR = 1 << 5, SHADOW = 1 << 6, INSIDE = 45;      // m from the middle: the nearest thing outside is at 46.6, and the platform is solid to 47.6
const AT = [32, 38, 45];                                                // m: how far out the floor is that a mirrored ray starts from

/** groups: what is beyond the platform. low: the meshes among it (moved by nothing but their matrices) that may be too low for the mirror. */
export function createCull(groups, low, shadowCamera) {
  const items = [], v = new THREE.Vector3(), m = new THREE.Matrix4(), corners = [[-1, 1], [1, 1], [-1, -1], [1, -1]];
  // the steepest angle (its tangent) under which a mesh is seen from a floor of that radius
  const height = (o) => {
    const p = o.geometry.attributes.position, n = o.isInstancedMesh ? o.count : 1, best = AT.map(() => -1e9); o.updateWorldMatrix(true, false);
    for (let k = 0; k < n; k++) { if (o.isInstancedMesh) { o.getMatrixAt(k, m); m.premultiply(o.matrixWorld); } else m.copy(o.matrixWorld); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); const r = Math.hypot(v.x, v.z); AT.forEach((a, j) => { best[j] = Math.max(best[j], v.y <= 0 ? -1 : r > a ? v.y / (r - a) : 1e9); }); } }
    return best;
  };
  for (const g of groups) g.traverse((o) => { if (o.isMesh) items.push({ o, mirror: o.layers.mask !== 1 << NO_MIRROR_LAYER, tan: low.includes(o) ? height(o) : null }); });
  const api = {
    on: false, view: true, count: items.length,      // on: false shows everything
    /** A camera that looks at the scene, and the mirror's own. */
    see(camera, mirrored) { camera.layers.mask |= VIEW; if (mirrored) { mirrored.layers.mask &= ~VIEW; mirrored.layers.mask |= MIRROR; } },
    update(camera) {
      let view = true, k = AT.length, flat = 1e9;
      if (api.on) {
        camera.updateWorldMatrix(true, false); const e = camera.matrixWorld.elements, cx = e[12], cy = e[13], cz = e[14]; let far = Math.hypot(cx, cz);
        for (const [x, y] of corners) { v.set(x, y, 0.5).applyMatrix4(camera.projectionMatrixInverse).applyMatrix4(camera.matrixWorld); const dx = v.x - cx, dy = v.y - cy, dz = v.z - cz; if (dy >= -1e-4 || cy <= 0) { far = 1e9; flat = -1e9; break; } const t = -cy / dy; far = Math.max(far, Math.hypot(cx + dx * t, cz + dz * t)); flat = Math.min(flat, -dy / Math.hypot(dx, dz)); }
        view = far > INSIDE; k = AT.findIndex((a) => far <= a); if (k < 0) k = AT.length - 1;      // from further out than that no floor is seen, so nothing is mirrored either
      } else flat = -1e9;
      api.view = view; for (const q of items) q.o.layers.mask = SHADOW | (view ? VIEW : 0) | (q.mirror && !(q.tan && q.tan[Math.min(k, AT.length - 1)] < flat - 0.02) ? MIRROR : 0);
    },
  };
  if (shadowCamera) shadowCamera.layers.mask = 1 | 1 << NO_MIRROR_LAYER | SHADOW;
  api.update(null); return api;
}
