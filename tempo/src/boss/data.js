// QUORUM shard data: loads tempo/assets/boss/ (format: docs/notes/boss-data.md) and bakes the light-blocking numbers
// the shader needs: how open each shard is to the sky, to the core and to the key light.
//
// A shard mesh is unit length along local +Z (tip), outer face +Y, width along X.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export const STRIDE = 20;
export const FORM_IDS = ['conductor', 'wyrm', 'eye'];
const MAT_ID = { outer: 0, under: 1, voice: 2 };

/** One geometry per cut: flat normals, and matId (0 outer, 1 under, 2 voice) per vertex. Shared corners of one flat face are welded. */
function geometryOf(node) {
  const pos = [], nor = [], mat = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  node.traverse((m) => {
    if (!m.isMesh) return;
    const id = MAT_ID[m.material && m.material.name] ?? 0, p = m.geometry.attributes.position, ix = m.geometry.index, cnt = ix ? ix.count : p.count;
    for (let i = 0; i < cnt; i += 3) {
      const at = (k) => (ix ? ix.getX(i + k) : i + k);
      a.fromBufferAttribute(p, at(0)); b.fromBufferAttribute(p, at(1)); c.fromBufferAttribute(p, at(2));
      n.crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
      for (const v of [a, b, c]) { pos.push(v.x, v.y, v.z); nor.push(Math.round(n.x * 1e4) / 1e4, Math.round(n.y * 1e4) / 1e4, Math.round(n.z * 1e4) / 1e4); mat.push(id); }
    }
  });
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('matId', new THREE.Float32BufferAttribute(mat, 1));
  return mergeVertices(g, 1e-4);
}

async function loadCuts(url) {
  const gltf = await new GLTFLoader().loadAsync(url), out = { lod0: [], lod1: [] };
  for (let i = 0; i < 5; i++) {
    const n0 = gltf.scene.getObjectByName('cut' + i), n1 = gltf.scene.getObjectByName('cut' + i + '_lod1'), g0 = n0 && geometryOf(n0);
    if (!g0) throw new Error('shards.glb has no mesh cut' + i);
    out.lod0.push(g0); out.lod1.push((n1 && geometryOf(n1)) || g0);
  }
  return out;
}

async function fetchOk(url) { const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error(url.split('/').pop() + ' ' + r.status); return r; }

/**
 * Returns { shardCount, manifest, cuts: { lod0, lod1 }, forms: { conductor, wyrm, eye } }.
 * A form is { id, data: Float32Array(shardCount * 20), occ: Float32Array(shardCount * 4), core, parts, meta } (meta: the manifest entry).
 */
export async function loadQuorumData(base) {
  base = base || new URL('../../assets/boss/', import.meta.url).href;
  const man = await (await fetchOk(base + 'quorum.json')).json(), N = man.shardCount, forms = {};
  if (man.stride !== STRIDE) throw new Error('quorum.json stride is ' + man.stride + ', this renderer reads ' + STRIDE);
  if (man.version !== 1) console.warn('[quorum] data format version ' + man.version + ', written for version 1');
  const [cuts] = await Promise.all([loadCuts(base + (man.shards || 'shards.glb')), ...man.forms.map(async (f) => {
    const buf = await (await fetchOk(base + f.file)).arrayBuffer();
    if (buf.byteLength !== N * STRIDE * 4) throw new Error(f.file + ' is ' + buf.byteLength + ' bytes, expected ' + N * STRIDE * 4);
    forms[f.id] = { id: f.id, data: new Float32Array(buf), core: f.core, parts: f.parts, meta: f };
  })]);
  for (const id of FORM_IDS) if (!forms[id]) throw new Error('quorum.json has no form ' + id);
  const width = man.kinds.map((k) => k.width);
  for (const id of FORM_IDS) forms[id].occ = bakeOcclusion(forms[id], width, N);
  return { shardCount: N, manifest: man, cuts, forms };
}

// ---------------------------------------------------------------- occlusion
// The shards of the stored pose are splatted into a density grid, and short rays are marched through it. This is what
// lets the core's light come out only where the shell has gaps, and keeps creases and undersides dark, for nothing per
// frame. It rides along with each shard when parts move, so it is approximate in a pose far from the stored one.
//   occ = (openness of the outer side, how much core light arrives, how much key light arrives, 1 if the shard is loose)
const LOOSE = /^(flocks|motes|debris|escort|vortex)$/;
const KEY = new THREE.Vector3(-0.5, 0.82, 0.28).normalize();       // where the key light comes from, boss facing +Z
export { KEY as KEY_DIR };

function bakeOcclusion(form, width, N) {
  const d = form.data, S = STRIDE, cell = form.id === 'conductor' ? 0.34 : form.id === 'wyrm' ? 0.42 : 0.55, occ = new Float32Array(N * 4);
  const loose = form.parts.map((p) => LOOSE.test(p.name)), tower = form.parts.map((p) => /^tower_/.test(p.name));
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < N; i++) { if (loose[d[i * S + 14]]) continue; for (let k = 0; k < 3; k++) { const v = d[i * S + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } }
  const nx = Math.ceil((hi[0] - lo[0]) / cell) + 3, ny = Math.ceil((hi[1] - lo[1]) / cell) + 3, nz = Math.ceil((hi[2] - lo[2]) / cell) + 3;
  const grid = new Float32Array(nx * ny * nz), ox = lo[0] - cell, oy = lo[1] - cell, oz = lo[2] - cell, ic = 1 / cell;
  for (let i = 0; i < N; i++) {
    const k = i * S, pa = d[k + 14]; if (loose[pa]) continue;
    const s = d[k + 7], area = s * s * width[d[k + 8]] * d[k + 18] * 0.62, n = Math.max(1, Math.ceil(s / cell));
    // spread long blades along their length (local +Z)
    const qx = d[k + 3], qy = d[k + 4], qz = d[k + 5], qw = d[k + 6], zx = 2 * (qx * qz + qw * qy), zy = 2 * (qy * qz - qw * qx), zz = 1 - 2 * (qx * qx + qy * qy);
    for (let j = 0; j < n; j++) {
      const t = ((j + 0.5) / n - 0.5) * s, x = ((d[k] + zx * t - ox) * ic) | 0, y = ((d[k + 1] + zy * t - oy) * ic) | 0, z = ((d[k + 2] + zz * t - oz) * ic) | 0;
      if (x >= 0 && y >= 0 && z >= 0 && x < nx && y < ny && z < nz) grid[(z * ny + y) * nx + x] += area / n;
    }
  }
  const dens = 0.62 * ic * ic * ic * cell * 0.9;                       // area per cell -> optical depth per step of 0.9 cells (mean projected area about 0.62)
  const march = (px, py, pz, dx, dy, dz, from, dist) => {
    let tau = 0; const step = cell * 0.9;
    for (let t = from; t < dist; t += step) {
      const x = ((px + dx * t - ox) * ic) | 0, y = ((py + dy * t - oy) * ic) | 0, z = ((pz + dz * t - oz) * ic) | 0;
      if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) { if (t > 2 * cell) break; continue; }
      tau += grid[(z * ny + y) * nx + x]; if (tau * dens > 5) return 0;
    }
    return Math.exp(-tau * dens);
  };
  const C = form.core, skip = cell * 1.25, world = form.id !== 'wyrm';
  for (let i = 0; i < N; i++) {
    const k = i * S, o = i * 4, pa = d[k + 14], px = d[k], py = d[k + 1], pz = d[k + 2];
    if (loose[pa]) { occ[o] = 1; occ[o + 1] = 0.6; occ[o + 2] = 2; occ[o + 3] = 1; continue; }      // key light 2 = full light and loose: the material fades loose shards close to the camera
    const qx = d[k + 3], qy = d[k + 4], qz = d[k + 5], qw = d[k + 6];
    const nx_ = 2 * (qx * qy - qw * qz), ny_ = 1 - 2 * (qx * qx + qz * qz), nz_ = 2 * (qy * qz + qw * qx);                  // local +Y, the outer face
    const zx = 2 * (qx * qz + qw * qy), zy = 2 * (qy * qz - qw * qx), zz = 1 - 2 * (qx * qx + qy * qy), bx = ny_ * zz - nz_ * zy, by = nz_ * zx - nx_ * zz, bz = nx_ * zy - ny_ * zx;
    let a = march(px, py, pz, nx_, ny_, nz_, skip, 4) * 1.4;
    for (const [u, v] of [[0.75, 0], [-0.75, 0], [0, 0.75], [0, -0.75]]) { const r = 1 / Math.hypot(1, 0.75); a += march(px, py, pz, (nx_ + zx * u + bx * v) * r, (ny_ + zy * u + by * v) * r, (nz_ + zz * u + bz * v) * r, skip, 4); }
    occ[o] = Math.min(1, a / 5.4);
    const cx = C[0] - px, cy = C[1] - py, cz = C[2] - pz, cl = Math.max(0.01, Math.hypot(cx, cy, cz));
    occ[o + 1] = cl > 26 || tower[pa] ? 0.25 : march(px, py, pz, cx / cl, cy / cl, cz / cl, skip, cl - 0.5);
    occ[o + 2] = world ? march(px, py, pz, KEY.x, KEY.y, KEY.z, skip, 9) : occ[o];
    occ[o + 3] = 0;
  }
  return occ;
}
