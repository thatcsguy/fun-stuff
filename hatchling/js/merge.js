// Fewer draw calls. Things that never move and share a material become one mesh per patch of ground, a chain of little lamps becomes one
// mesh, and a jointed figure of rigid parts becomes one mesh per material that its joints carry. Nothing about the look changes.
import * as THREE from 'three';
import { now } from './slice.js';

const _v = new THREE.Vector3(), _n = new THREE.Matrix3(), DIR = new Set(['normal', 'tangent']);
// parts: [{ g: geometry, m: matrix or null, tag: number }]. Every part has the same attributes. tag goes into an attribute called `tagName`.
export const join = (...a) => now(joinS(...a));
export function* joinS(parts, tagName, tagSize = 1) {
  let nv = 0, ni = 0; for (const p of parts) { p.nv = p.g.attributes.position.count; p.ni = p.g.index ? p.g.index.count : p.nv; nv += p.nv; ni += p.ni; }
  const out = new THREE.BufferGeometry(), I = new (nv > 65535 ? Uint32Array : Uint16Array)(ni), first = parts[0].g.attributes;
  for (const k in first) {
    const dir = DIR.has(k), n = k === 'normal' ? 4 : first[k].itemSize, A = dir ? new Int16Array(nv * n) : new Float32Array(nv * n); let at = 0;
    for (const p of parts) {
      const a = p.g.attributes[k], m = p.m; if (m && dir) _n.getNormalMatrix(m); const det = m ? m.determinant() < 0 : false;
      for (let i = 0; i < p.nv; i++, at += n) {
        if ((i & 2047) === 0) yield;
        if (k === 'position') { _v.fromBufferAttribute(a, i); if (m) _v.applyMatrix4(m); A[at] = _v.x; A[at + 1] = _v.y; A[at + 2] = _v.z; }
        else if (dir) { _v.fromBufferAttribute(a, i); if (m) k === 'normal' ? _v.applyMatrix3(_n) : _v.transformDirection(m); _v.normalize(); A[at] = Math.round(_v.x * 32767); A[at + 1] = Math.round(_v.y * 32767); A[at + 2] = Math.round(_v.z * 32767); if (k === 'tangent') A[at + 3] = (a.getW(i) < 0) !== det ? -32767 : 32767; }
        else for (let c = 0; c < n; c++) A[at + c] = a.getComponent(i, c);
      }
    }
    out.setAttribute(k, new THREE.BufferAttribute(A, n, dir));
  }
  if (tagName) { const T = tagSize > 1 ? new Uint16Array(nv * tagSize) : new Float32Array(nv); let at = 0; for (const p of parts) for (let i = 0; i < p.nv; i++, at += tagSize) T[at] = p.tag; out.setAttribute(tagName, new THREE.BufferAttribute(T, tagSize)); }
  let v0 = 0, i0 = 0; for (const p of parts) { const x = p.g.index, flip = p.m ? p.m.determinant() < 0 : !!p.flip; yield; for (let i = 0; i < p.ni; i += 3) for (let c = 0; c < 3; c++) { const q = flip && c ? 3 - c : c; I[i0 + i + c] = (x ? x.getX(i + q) : i + q) + v0; } v0 += p.nv; i0 += p.ni; }
  out.setIndex(new THREE.BufferAttribute(I, 1)); yield; out.computeBoundingBox(); yield; out.computeBoundingSphere(); return out;
}
// what is left of a mesh that has been merged: a box, so that measuring the object still works
export function ghost(o) {
  const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox, q = new THREE.BufferGeometry(), P = []; for (let i = 0; i < 8; i++) P.push(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z);
  q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.geometry = q; o.userData.ghost = true; if (o.children.length) o.layers.mask = 0; else o.visible = false; return g;
}
export const kindOf = (g) => Object.keys(g.attributes).sort().map((k) => k + g.attributes[k].itemSize).join();

// Everything still in a zone. `skip(o)` says what has to stay by itself. Call it when all the materials are final.
export const mergeStatic = (...a) => now(mergeS(...a));
export function* mergeS(z, skip, cell = 30) {
  const groups = new Map(), used = new Map(), plain = THREE.Object3D.prototype.onBeforeRender, box = new THREE.Box3(), c = new THREE.Vector3(), o0 = z.center; z.root.updateMatrixWorld(true); const all = []; z.root.traverse((o) => { all.push(o); });
  const sort = (o) => {
    if (o.geometry) used.set(o.geometry, (used.get(o.geometry) || 0) + 1); if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || !o.visible || Array.isArray(o.material) || !o.material.isMeshStandardMaterial || o.onBeforeRender !== plain || Object.keys(o.geometry.morphAttributes).length || o.geometry.groups.length > 1 || skip(o)) return;
    for (let p = o.parent; p; p = p.parent) if (!p.visible) return;
    box.setFromObject(o).getCenter(c); const k = [o.material.uuid, kindOf(o.geometry), o.castShadow, o.receiveShadow, o.renderOrder, o.layers.mask, z.small.includes(o), Math.floor((c.x - o0.x) / cell + .5), Math.floor((c.y - o0.y) / cell + .5), Math.floor((c.z - o0.z) / cell + .5)].join('|');
    if (!groups.has(k)) groups.set(k, []); groups.get(k).push(o);
  }; for (const o of all) { sort(o); yield; }
  let n = 0; for (const L of groups.values()) {
    if (L.length < 2) continue; const a = L[0], g = yield* joinS(L.map((o) => ({ g: o.geometry, m: o.matrixWorld }))), m = new THREE.Mesh(g, a.material); m.name = 'merged_' + a.name; m.castShadow = a.castShadow; m.receiveShadow = a.receiveShadow; m.renderOrder = a.renderOrder; m.layers.mask = a.layers.mask; m.matrixAutoUpdate = false;
    for (const o of L) { const i = z.small.indexOf(o); if (i >= 0) { z.small.splice(i, 1); if (!z.small.includes(m)) z.small.push(m); } const was = ghost(o), u = used.get(was) - 1; used.set(was, u); if (!u) was.dispose(); yield; } z.own(m); n += L.length - 1;
  }
  return n;
}

// Rigid parts carried by joints, drawn as one skinned mesh per material. want(o) picks the parts. The originals stay, unseen, for the joints and for copies.
export function fuseRig(group, want) {
  const by = new Map(), out = []; group.updateMatrixWorld(true); group.traverse((o) => { if (!o.isMesh || o.isSkinnedMesh || !want(o)) return; const k = o.material.uuid + kindOf(o.geometry); if (!by.has(k)) by.set(k, []); by.get(k).push(o); });
  for (const L of by.values()) {
    if (L.length < 2) continue; const g = join(L.map((o, i) => ({ g: o.geometry, m: null, tag: i, flip: o.matrixWorld.determinant() < 0 })), 'skinIndex', 4), w = new Float32Array(g.attributes.position.count * 4); for (let i = 0; i < w.length; i += 4) w[i] = 1; g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4));
    const m = new THREE.SkinnedMesh(g, L[0].material); m.name = 'fused_' + L[0].material.name; m.bind(new THREE.Skeleton(L, L.map(() => new THREE.Matrix4())), new THREE.Matrix4()); m.frustumCulled = false; m.castShadow = L[0].castShadow; m.receiveShadow = L[0].receiveShadow; group.add(m); for (const o of L) { o.layers.mask = 0; o.userData.ghost = true; } out.push(m);
  }
  return out;
}
