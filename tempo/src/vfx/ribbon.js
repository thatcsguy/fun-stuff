// Ribbon / trail mesh: a strip of quads through a history of (a, b) edge pairs.
// Blade trails push (hilt, tip) each frame; the laser's floor scar pushes
// (left, right) as its impact point moves. Each point remembers when it was
// born, so the shader fades or cools it by age. CPU side is tiny: a few
// hundred floats shifted per push.
import * as THREE from 'three';

export class Ribbon {
  /** @param {THREE.Material} material shared ribbon material (see materials.js)  @param {number} maxPoints */
  constructor(material, maxPoints = 96) {
    const N = this.max = maxPoints;
    this.pos = new Float32Array(N * 2 * 3); this.uvs = new Float32Array(N * 2 * 2); this.birth = new Float32Array(N * 2);
    const idx = new Uint16Array((N - 1) * 6);
    for (let i = 0; i < N - 1; i++) { const a = i * 2, o = i * 6; idx[o] = a; idx[o + 1] = a + 1; idx[o + 2] = a + 2; idx[o + 3] = a + 1; idx[o + 4] = a + 3; idx[o + 5] = a + 2; }
    const g = this.geometry = new THREE.BufferGeometry();
    g.setAttribute('position', this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', this.aUv = new THREE.BufferAttribute(this.uvs, 2).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('birth', this.aBirth = new THREE.BufferAttribute(this.birth, 1).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false;
    this.count = 0; this.dist = 0; this.lastBirth = -1e9; this.live = true; this.mesh.visible = false;
    this._mid = new THREE.Vector3(); this._last = new THREE.Vector3();
  }

  clear() { this.count = 0; this.dist = 0; this.geometry.setDrawRange(0, 0); this.mesh.visible = false; }

  _write(i, a, b, time, dist) {
    const p = this.pos, o = i * 6; p[o] = a.x; p[o + 1] = a.y; p[o + 2] = a.z; p[o + 3] = b.x; p[o + 4] = b.y; p[o + 5] = b.z;
    const u = this.uvs, q = i * 4; u[q] = 0; u[q + 1] = dist; u[q + 2] = 1; u[q + 3] = dist;
    this.birth[i * 2] = time; this.birth[i * 2 + 1] = time;
  }

  /** Add a new cross-section (a = inner / left edge, b = outer / right edge) born at `time`. */
  push(a, b, time) {
    if (this.count === this.max) { // drop the oldest
      this.pos.copyWithin(0, 6); this.uvs.copyWithin(0, 4); this.birth.copyWithin(0, 2); this.count--;
    }
    this._mid.addVectors(a, b).multiplyScalar(0.5);
    if (this.count > 0) this.dist += this._mid.distanceTo(this._last);
    this._last.copy(this._mid);
    this._write(this.count++, a, b, time, this.dist); this.lastBirth = time;
    this._flush();
  }

  /** Move the newest cross-section without adding one (keeps the head glued to a moving point between pushes). */
  setHead(a, b, time) {
    if (this.count === 0) return this.push(a, b, time);
    this._mid.addVectors(a, b).multiplyScalar(0.5);
    let d = 0;
    if (this.count > 1) { const p = this.pos, o = (this.count - 2) * 6; _t.set((p[o] + p[o + 3]) / 2, (p[o + 1] + p[o + 4]) / 2, (p[o + 2] + p[o + 5]) / 2); d = this.uvs[(this.count - 2) * 4 + 1] + this._mid.distanceTo(_t); }
    this._write(this.count - 1, a, b, time, d); this.dist = d; this._last.copy(this._mid);
    this._flush();
  }

  _flush() {
    this.aPos.needsUpdate = true; this.aUv.needsUpdate = true; this.aBirth.needsUpdate = true;
    this.geometry.setDrawRange(0, Math.max(0, this.count - 1) * 6);
    this.mesh.visible = this.live && this.count > 1;   // never submit an empty draw
  }

  dispose() { this.geometry.dispose(); }
}
const _t = new THREE.Vector3();
