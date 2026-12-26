// Getting shaders, pictures and shapes onto the graphics card without the page ever standing still (js/slice.js says how).
//   await shaders(r, jobs, say)     jobs: [{ objs, cam, scene, rt }] every shader these objects need when drawn like that, built a few at a time and then looked through one by one
//   record(r, f), await replay(r, L)  runs f, which draws into pictures of its own, but only notes what it would draw; replay builds the shaders and then draws it in pieces
//   await shoot(pm, scene, o)       PMREMGenerator.fromScene, one side at a time
import * as THREE from 'three';
import { GPU, breathe, idle, run } from './slice.js';

const mats = (o) => [].concat(o.material || []), drawn = (o) => o.isMesh || o.isPoints || o.isLine || o.isSprite, bag = (o) => ({ traverse(f) { f(o); }, traverseVisible() {} });
// what three.js makes a shader of its own for: the material, and what kind of object wears it
const kind = (o) => { const g = o.geometry, a = g && g.attributes; return mats(o).map((m) => m.uuid + m.version).join() + [o.isSkinnedMesh, o.isInstancedMesh, o.isInstancedMesh && !!o.instanceColor, o.isPoints, o.receiveShadow, a && Object.keys(a).sort().join(), a && a.color && a.color.itemSize, g && Object.keys(g.morphAttributes || {}).join()].join('|'); };
const known = new WeakSet();
export async function shaders(r, jobs, say = () => {}) {
  const gl = r.getContext(), t0 = performance.now(), todo = []; for (const { objs, cam, scene, rt = null, face = 0 } of jobs) { const seen = new Set(); let n = 0; for (const o of objs) { if (!drawn(o) || !o.material) continue; if ((++n & 63) === 0) await breathe(); const k = kind(o); if (!seen.has(k)) { seen.add(k); todo.push([o, cam, scene, rt, face]); } } }
  // the driver builds them on threads of its own: with one on every core the page itself would get no turn, so never more than a few at a time
  const most = Math.max(2, (navigator.hardwareConcurrency || 8) / 2 | 0), busy = () => { let n = 0; for (const p of r.info.programs) if (!known.has(p) && !p.isReady()) n++; return n; };
  let made = r.info.programs.length, i = 0; for (const [o, cam, scene, rt, face] of todo) {
    const was = r.getRenderTarget(), f = r.getActiveCubeFace(), m = r.getActiveMipmapLevel(); r.setRenderTarget(rt, face); try { r.compile(bag(o), cam, scene || o); } catch (e) { console.warn('[shader]', e); } r.setRenderTarget(was, f, m); say(++i / todo.length * .6);
    if (r.info.programs.length > made + 1) { made = r.info.programs.length; await idle(gl); while (busy() >= most && performance.now() - t0 < 25000 && !gl.isContextLost()) { await new Promise((ok) => setTimeout(ok, 4)); await breathe(); } } else await breathe(); // the texts of two shaders at a time: more would fill the way to the graphics card, and the page would wait
  }
  await settled(r, (k) => say(.6 + .4 * k), t0);
}
// until all shaders are built, then ask each for its uniforms: the first time is a question to the graphics card
export async function settled(r, say = () => {}, t0 = performance.now()) {
  const gl = r.getContext(), L = r.info.programs.filter((p) => !known.has(p)); if (!L.length) { say(1); return; } let left = L.slice(); while (left.length) { left = left.filter((p) => !p.isReady()); say(.7 * (1 - left.length / L.length)); if (!left.length || gl.isContextLost()) break; if (performance.now() - t0 > 25000) { console.warn(`[warm] ${left.length} shaders are taking more than 25 seconds: going on without waiting`); break; } await idle(gl); }
  await idle(gl); let n = 0; for (const p of L) { if (gl.isContextLost()) return; if (left.includes(p)) continue; p.getUniforms(); p.getAttributes(); known.add(p); say(.7 + .3 * ++n / L.length); await breathe(); }
}

// pictures, one at a time, letting the card catch up every few megabytes
export async function textures(r, scene, say = () => {}) {
  const gl = r.getContext(), L = new Set(), add = (t) => { if (t && t.isTexture && !t.isRenderTargetTexture && (t.image || t.source.data)) L.add(t); }; scene.traverse((o) => { for (const m of mats(o)) { for (const k in m) add(m[k]); if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k]; add(v && v.value); } } });
  let n = 0, mb = 0; for (const t of L) { const P = r.properties.get(t); if (P.__webglTexture && P.__version === t.version) { say(++n / L.size); continue; } try { r.initTexture(t); } catch (e) { console.warn('[warm]', e.message); } const i = t.image; mb += (i && i.width ? i.width * i.height * (i.depth || 1) * 4 : 0) / 1e6; say(++n / L.size); if (mb > 12) { mb = 0; await idle(gl); } else await breathe(); }
}

// Everything once, a handful at a time: shapes are sent, and what the driver only builds at the first draw is built. shadows: called before each handful
export async function draw(r, scene, cam, rt, shadows, say = () => {}) {
  const gl = r.getContext(), L = []; scene.traverse((o) => { if (drawn(o) && o.material && o.layers.mask) L.push([o, o.layers.mask, o.geometry]); }); let n = 0; for (const e of L) { const g = e[2]; if (e[0].isSkinnedMesh && e[0].boundingSphere === null) { e[0].computeBoundingSphere(); await breathe(); } if (g && g.attributes.position) { if (!g.boundingSphere) { g.computeBoundingSphere(); await breathe(); } if (!g.boundingBox && !g.isInstancedBufferGeometry) { g.computeBoundingBox(); await breathe(); } } }
  const sent = new Set(), size = (g) => { if (!g || sent.has(g)) return 0; sent.add(g); let s = g.index ? g.index.array.byteLength : 0; for (const k in g.attributes) { const a = g.attributes[k]; s += (a.array || (a.data && a.data.array) || { byteLength: 0 }).byteLength; } return s / 1e6; };
  try { for (const [o] of L) o.layers.mask = 0; for (let i = 0; i < L.length;) { let mb = 0, k = i; do { mb += size(L[k][2]); L[k][0].layers.mask = L[k][1]; k++; } while (k < L.length && k - i < 14 && mb < 2); shadows(); const was = r.getRenderTarget(), ac = r.autoClear; r.autoClear = true; r.setRenderTarget(rt); r.render(scene, cam); r.autoClear = ac; r.setRenderTarget(was); for (let j = i; j < k; j++) L[j][0].layers.mask = 0; n += k - i; i = k; say(n / L.length); await idle(gl); } }
  finally { for (const [o, m] of L) o.layers.mask = m; }
}

// ---- pictures made by drawing: noted down first, drawn later
const copy = (v) => (v && v.clone && !v.isTexture && !v.isRenderTarget ? v.clone() : v);
const uniforms = (scene) => { const S = []; const f = (o) => { for (const m of mats(o)) if (m.uniforms) for (const k in m.uniforms) { const u = m.uniforms[k]; if (u) S.push([u, copy(u.value)]); } }; scene.traverse ? scene.traverse(f) : f(scene); return S; };
export function record(r, f) {
  const L = [], drop = [], M = THREE.Material.prototype, B = THREE.BufferGeometry.prototype, md = M.dispose, bd = B.dispose, was = [r.render, r.clear, r.clearDepth], note = (o) => { const t = r.getRenderTarget(), x = t && t.texture; L.push({ t, face: r.getActiveCubeFace(), mip: r.getActiveMipmapLevel(), view: t && t.viewport.clone(), auto: x && x.mipmapsAutoUpdate, ac: r.autoClear, ...o }); };
  r.render = (scene, cam) => { const wear = []; const O = scene.overrideMaterial || null, gone = [], cc = r.getClearColor(new THREE.Color()), sm = r.shadowMap; scene.traverse((o) => { if (o.material) wear.push([o, o.material]); if (!o.visible) gone.push(o); }); scene.updateMatrixWorld(); if (!cam.parent) cam.updateMatrixWorld(); note({ scene, cam, wear, u: uniforms(scene), gone, look: [O, scene.background, scene.environment], clear_: [cc, r.getClearAlpha()], sm: [sm.autoUpdate, sm.needsUpdate] }); }; r.clear = (...a) => note({ clear: a }); r.clearDepth = () => note({ clear: [false, true, false] });
  M.dispose = function () { drop.push([md, this]); }; B.dispose = function () { drop.push([bd, this]); }; try { L.out = f(); } finally { [r.render, r.clear, r.clearDepth] = was; M.dispose = md; B.dispose = bd; } L.drop = drop; return L;
}
const wearing = (j, f) => { const now_ = j.wear.map(([o]) => o.material); j.wear.forEach(([o, m]) => { o.material = m; }); try { return f(); } finally { j.wear.forEach(([o], i) => { o.material = now_[i]; }); } };
// what was hidden then, the one material for everything if there was one, the colour behind it
const asItWas = (r, j, f) => {
  const s = j.scene, all = []; s.traverse((o) => all.push([o, o.visible])); const look = [s.overrideMaterial, s.background, s.environment], cc = r.getClearColor(new THREE.Color()), al = r.getClearAlpha(), sm = r.shadowMap, k = [sm.autoUpdate, sm.needsUpdate], no = new Set(j.gone);
  for (const [o] of all) o.visible = !no.has(o); if (s.isScene) [s.overrideMaterial, s.background, s.environment] = j.look; r.setClearColor(...j.clear_); if (j.look[0]) [sm.autoUpdate, sm.needsUpdate] = j.sm;
  try { return f(); } finally { for (const [o, v] of all) o.visible = v; if (s.isScene) [s.overrideMaterial, s.background, s.environment] = look; r.setClearColor(cc, al); if (j.look[0]) [sm.autoUpdate, sm.needsUpdate] = k; }
};
export async function replay(r, L) {
  const gl = r.getContext(), first = []; { const seen = new Set(); for (const j of L) if (j.scene && j.look[0]) { const no = new Set(j.gone), all = (o) => { if (no.has(o)) return; if (drawn(o) && o.material && o.layers.test(j.cam.layers)) first.push({ objs: [Object.create(o, { material: { value: j.look[0] } })], cam: j.cam, scene: j.scene, rt: j.t, face: j.face }); for (const c of o.children) all(c); }; all(j.scene); } else if (j.scene) for (const [o, m] of j.wear) if (!seen.has(m)) { seen.add(m); const q = Object.create(o, { material: { value: m } }); /* o itself, bones and all, wearing what it wore then */ first.push({ objs: [q], cam: j.cam, scene: j.scene.isScene ? j.scene : null, rt: j.t, face: j.face }); } } await shaders(r, first);
  let n = 0; for (const j of L) {
    const was = r.getRenderTarget(), f = r.getActiveCubeFace(), m = r.getActiveMipmapLevel(), ac = r.autoClear, t = j.t, x = t && t.texture, view = t && t.viewport.clone(), auto = x && x.mipmapsAutoUpdate; if (t) { t.viewport.copy(j.view); if (x) x.mipmapsAutoUpdate = j.auto; } r.autoClear = j.ac; r.setRenderTarget(t, j.face, j.mip);
    if (j.clear) r.clear(...j.clear); else { const old = j.u.map(([u]) => u.value); j.u.forEach(([u, v]) => { u.value = v; }); wearing(j, () => asItWas(r, j, () => r.render(j.scene, j.cam))); j.u.forEach(([u], i) => { u.value = old[i]; }); }
    if (t) { t.viewport.copy(view); if (x) x.mipmapsAutoUpdate = auto; } r.autoClear = ac; r.setRenderTarget(was, f, m); if (++n % 6 === 0) await idle(gl); else await breathe();
  }
  for (const [d, o] of L.drop) d.call(o); await idle(gl); return L.out;
}
// what a scene looks like all round, sharp to blurred. The sides are drawn one at a time; hide() and show() are called round each
export async function shoot(pm, scene, { near = .1, far = 100, size = 256, position = new THREE.Vector3(), before = () => {}, after = () => {} } = {}) {
  const r = pm._renderer, gl = r.getContext(); pm._setSize(size); const out = pm._allocateTarget(), src = pm._getSourceTarget(true), c = new THREE.CubeCamera(near, far, src); c.position.copy(position); c.coordinateSystem = r.coordinateSystem; c.updateCoordinateSystem(); c.updateMatrixWorld(true);
  for (let i = 0; i < 6; i++) { const was = r.getRenderTarget(), ac = r.autoClear, bg = scene.background, auto = src.texture.mipmapsAutoUpdate; r.autoClear = true; src.texture.mipmapsAutoUpdate = i === 5; before(); try { r.setRenderTarget(src, i); r.render(scene, c.children[i]); } finally { after(); src.texture.mipmapsAutoUpdate = auto; scene.background = bg; r.autoClear = ac; r.setRenderTarget(was); } await idle(gl); }
  await replay(r, record(r, () => pm._applyPMREM(out))); return out;
}
export { GPU, run };
