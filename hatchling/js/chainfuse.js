// Many small lamps, one draw. The glowing parts of a zone's lamps and lamp chains that share a look are joined into one mesh,
// and each lamp keeps its own brightness through a number per vertex that looks up a small table in the shader.
// The zone goes on writing emissiveIntensity to what it thinks is each lamp's material; that is now a stand-in the table reads.
import * as THREE from 'three';
import { now } from './slice.js';

const MAX = 96, GLOW = /_glow(\.?\d+)?$/i;
const look = (m, g) => [m.type, m.color.getHex(), m.emissive.getHex(), m.map, m.normalMap, m.roughnessMap, m.emissiveMap, m.aoMap].map((q) => (q && q.isTexture ? q.uuid : q)).concat(m.roughness.toFixed(3), m.metalness.toFixed(3), m.blending, m.transparent, m.depthWrite, m.alphaTest, m.side, m.vertexColors, Object.keys(g.attributes).filter((k) => k !== 'tangent').sort().join()).join('|');

function* join(list) { // [mesh, step]: baked into world space as plain floats
  const names = Object.keys(list[0][0].geometry.attributes).filter((k) => k !== 'tangent'), out = new THREE.BufferGeometry(), arr = {}, size = {}; let nv = 0, ni = 0;
  for (const [o] of list) { const g = o.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  for (const k of names) { size[k] = Math.max(...list.map(([o]) => o.geometry.attributes[k].itemSize)); arr[k] = new Float32Array(nv * size[k]); }
  const step = new Float32Array(nv), index = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), v = new THREE.Vector3(), N = new THREE.Matrix3(); let a = 0, b = 0;
  for (const [o, s] of list) {
    const g = o.geometry, n = g.attributes.position.count; N.getNormalMatrix(o.matrixWorld);
    for (const k of names) { const A = g.attributes[k], S = size[k], T = arr[k]; for (let i = 0; i < n; i++) { if ((i & 1023) === 0) yield; if (k === 'position' || k === 'normal') { v.fromBufferAttribute(A, i); if (k === 'position') v.applyMatrix4(o.matrixWorld); else v.applyMatrix3(N).normalize(); v.toArray(T, (a + i) * 3); } else for (let c = 0; c < S; c++) T[(a + i) * S + c] = c < A.itemSize ? A.getComponent(i, c) : 1; } }
    step.fill(s, a, a + n); if (g.index) for (let i = 0; i < g.index.count; i++) index[b++] = a + g.index.getX(i); else for (let i = 0; i < n; i++) index[b++] = a + i; a += n;
  }
  for (const k of names) out.setAttribute(k, new THREE.BufferAttribute(arr[k], size[k])); out.setAttribute('aStep', new THREE.BufferAttribute(step, 1)); out.setIndex(new THREE.BufferAttribute(index, 1)); out.computeBoundingSphere(); out.computeBoundingBox(); return out;
}

// returns a function to call once a frame, after the zone has set its lamps
export const fuseLamps = (zone) => now(fuseLampsS(zone));
export function* fuseLampsS(zone) {
  const sets = new Map(), owners = [...Object.values(zone.light).filter((L) => L.id !== 'egg'), ...Object.values(zone.chains).flat()];
  for (const L of owners) if (L.node) L.node.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || Array.isArray(o.material) || !GLOW.test(o.material.name) || !L.mats.includes(o.material) || (o.geometry.morphAttributes && Object.keys(o.geometry.morphAttributes).length)) return;
    const k = look(o.material, o.geometry); if (!sets.has(k)) sets.set(k, []); sets.get(k).push([o, L, o.material]);
  });
  const run = [];
  for (const all of sets.values()) {
    if (all.length < 3) continue; const mats = [...new Set(all.map((q) => q[2]))]; if (mats.length > MAX) continue;
    const stub = mats.map((m) => ({ name: m.name, userData: { base: m.userData.base }, emissiveIntensity: m.emissiveIntensity, emissive: m.emissive })), M = mats[0], table = new Float32Array(MAX), was = M.onBeforeCompile, key = M.customProgramCacheKey.call(M);
    const geo = yield* join(all.map(([o, , m]) => [o, mats.indexOf(m)])), first = all[0][0]; M.emissiveIntensity = 1;
    M.onBeforeCompile = (s, r) => { was.call(M, s, r); s.uniforms.uStep = { value: table };
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float aStep; uniform float uStep[${MAX}]; varying float vStep;`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvStep = uStep[int(aStep + .5)];');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vStep;').replace('#include <map_fragment>', '#include <map_fragment>' + (/^bones_glow|add_glow/.test(M.name) || M.map ? '' : '\ndiffuseColor.rgb = mix(vec3(.045, .058, .066), diffuseColor.rgb, clamp(vStep * 4., 0., 1.)); // the glass of a dead lamp is grey: no amber until it burns')).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vStep;' + (/^bones_glow/.test(M.name) ? '\n#ifdef USE_COLOR\ntotalEmissiveRadiance *= max(0., (vColor.r - .35) / .65) * 2.2; // how much of the lamps under water falls here\n#endif' : '')); };
    M.customProgramCacheKey = () => key + '|fused'; M.needsUpdate = true;
    for (const [o, L, m] of all) { const i = L.mats.indexOf(m); if (i >= 0) L.mats[i] = stub[mats.indexOf(m)]; o.material = M; o.visible = false; } // still in the tree: scripts measure lamps and bones by their boxes
    const mesh = new THREE.Mesh(geo, M); mesh.name = 'fused_' + M.name; mesh.castShadow = false; mesh.receiveShadow = first.receiveShadow; mesh.renderOrder = first.renderOrder; mesh.layers.mask = first.layers.mask; mesh.matrixAutoUpdate = false; mesh.userData.reflect = true;
    if (zone.waterY !== undefined && geo.boundingBox.max.y < zone.waterY) { mesh.userData.noReflect = true; } // nothing under water shows in the mirror
    zone.own(mesh); const laid = M.blending === THREE.AdditiveBlending; run.push(() => { let on = false; for (let i = 0; i < stub.length; i++) { const e = stub[i].emissiveIntensity; table[i] = e; if (e > .002) on = true; } if (laid) mesh.visible = on || !zone.game.ready; });
  }
  zone.fusedDraws = run.length; const far = distance(zone), wind = leaves(zone), night = cold(zone); return () => { for (const f of run) f(); far(); wind(); night(); };
}

// Things too small to matter from afar but made of many pieces: stopped keepers, and the brass and stone of key lamps and gates.
// Lamp cores and globes are left alone: a lit lamp has to be seen from anywhere. Measured from the camera, so a cut to another place is right at once.
function distance(zone) {
  zone.root.traverse((o) => { if (o.isMesh && /^[A-L]_(dry)?flags|^[A-L]_leaf_litter|^part_gate_\d+_flags/.test(o.name)) o.userData.noReflect = true; }); // the mirror looks up from under the water: the top of a floor is never in it
  let list = null, wide = null; const p = new THREE.Vector3(), q = new THREE.Vector3(), collect = () => {
    list = []; wide = []; for (const k of zone.keepers) if (k.model) list.push([k.model, k.node.getWorldPosition(new THREE.Vector3()), 60]);
    zone.root.traverse((o) => { if (o.userData.ghost) return; /* merged into another: what is left of it is a plain box, not to be shown */ if (o.isMesh && /^[A-L]_(brass|flags|dryflags|leaf_litter|moss_light)/.test(o.name)) wide.push([o, new THREE.Box3().setFromObject(o)]); if (!o.isMesh || !/^part_(keylamp|gate)/.test(o.name)) return; const m = [].concat(o.material)[0]; if (GLOW.test(m.name) || /glass/.test(m.name)) return; list.push([o, null, /^part_gate/.test(o.name) ? 120 : 75]); }); };
  return () => {
    const g = zone.game; if (!g.ready || !g.stage) return; // everything is drawn once while loading, so nothing has to be prepared later
    if (!list) collect(); g.stage.camera.getWorldPosition(p); for (const [o, at, d] of list) o.visible = (at || o.getWorldPosition(q)).distanceToSquared(p) < d * d; for (const [o, box] of wide) o.visible = box.distanceToPoint(p) < 150; }; // floors, rails and moss that far off are lost in the mist
}

// Leaf cards: one quad each, seen from both sides. The shading normal belongs to the whole crown, so it is not turned over on the far side, only leaned towards whoever looks.
// Seen from below, a leaf lets some of the sky through. Branch ends stir and hanging vines swing a little, more the further they are from where they hold on.
function leaves(zone) {
  const T = { value: 0 }, seen = new Set(); zone.root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m.name === 'leaf') seen.add(m); });
  for (const m of seen) { const was = m.onBeforeCompile, key = m.customProgramCacheKey.call(m); m.onBeforeCompile = (s, r) => { was.call(m, s, r); s.uniforms.uWind = T;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind;').replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec2 q_ = vec2(uv.x, 1. - uv.y) * 2., c_ = floor(q_), f_ = q_ - c_; float w_ = c_.y > .5 ? f_.y * .035 : c_.x > .5 ? (1. - f_.y) * .15 : f_.y * f_.y * .075, a_ = uWind + position.x * .55 + position.z * .40;
        transformed.x += w_ * (sin(a_ * .9) + .35 * sin(a_ * 2.3 + position.y * 1.7)); transformed.z += w_ * .6 * sin(a_ * 1.1 + 1.3); transformed.y += w_ * .35 * sin(a_ * 1.7 + position.y); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      { normal *= faceDirection; vec3 v_ = normalize(vViewPosition); normal = normalize(normal + v_ * max(0., .30 - dot(normal, v_)) * 1.2); nonPerturbedNormal = normal;
      #ifdef USE_NORMALMAP_TANGENTSPACE
        tbn[2] = normal;
      #endif
      }`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float under_ = clamp(-dot(normalize(vViewPosition), (viewMatrix * vec4(0., 1., 0., 0.)).xyz), 0., 1.); totalEmissiveRadiance += diffuseColor.rgb * vec3(.40, .50, .56) * under_; }`); };
    m.customProgramCacheKey = () => key + '|leaf'; m.needsUpdate = true; }
  return () => { T.value = zone.t || 0; };
}

// What there is to see before anything burns. All of it is cold: the light of the broken cloud along edges and on wet stone, strongest looking towards the storm,
// a line of pale moss where the walls meet the water, and mist that lifts what is far away from what is near. It gives way as the beacon comes on.
function cold(zone) {
  const K = { value: 1 }, W = { value: zone.waterY ?? 0 }, seen = new Set(), NAMES = /^(flags|dryflags|dressed|facade|stone|copper2?|bark|brass|iron|far)$/; zone.root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m.isMeshStandardMaterial && NAMES.test(m.name)) seen.add(m); });
  for (const m of seen) { const was = m.onBeforeCompile, key = m.customProgramCacheKey.call(m), vista = m.name === 'far' ? 1 : 0, metal = /copper|brass|iron/.test(m.name) ? .6 : m.name === 'bark' ? .4 : 1, brass = m.name === 'brass'; m.onBeforeCompile = (s, r) => { was.call(m, s, r); s.uniforms.uCold = K; s.uniforms.uWet = W;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uCold, uWet;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec3 n_ = normalize((vec4(normal, 0.) * viewMatrix).xyz), v_ = vWP - cameraPosition; float d_ = length(v_); v_ /= max(d_, .001);
        float up_ = clamp(n_.y, -1., 1.), floor_ = smoothstep(.45, .8, up_), f_ = 1. - clamp(-dot(v_, n_), 0., 1.), wet_ = smoothstep(.62, .22, roughnessFactor), h_ = vWP.y - uWet;
        vec2 st_ = normalize(uStorm.xz); float s_ = .35 + .65 * pow(max(0., dot(normalize(v_.xz + 1e-4), st_)), 2.);
        vec3 sky_ = vec3(.19, .27, .38), rf_ = reflect(v_, n_); float glint_ = pow(max(0., dot(rf_, normalize(vec3(st_.x, .16, st_.y)))), 22.) * .9 + pow(max(0., dot(rf_, normalize(vec3(st_.x, .30, st_.y)))), 5.) * .10;
        vec2 cl_ = rf_.xz / (abs(rf_.y) + .22); cl_ += .35 * sin(cl_.yx * 2.3 + 1.7); float br_ = .5 + .5 * sin(cl_.x * 2.1 + 3.1 * sin(cl_.y * 1.3 + .6)) * sin(cl_.y * 3.7 + 1.2 * sin(cl_.x * 2.9)); glint_ *= .10 + 1.15 * br_ * br_; // the breaks in the cloud, seen in the puddles
        vec3 rim_ = sky_ * (pow(f_, 4.) * smoothstep(-.35, .4, up_) * (1. - floor_) * s_ * ${(.50 * metal).toFixed(2)} + glint_ * wet_ * wet_ * (.25 + .75 * floor_) * ${(.62 * metal).toFixed(2)});
        float w1_ = sin(vWP.x * 3.1 + vWP.z * 4.3) + sin(vWP.x * 7.7 - vWP.z * 6.1) * .6 + sin((vWP.x + vWP.z) * 15.3 + h_ * 9.) * .35, w2_ = sin(vWP.x * .43 + 1.) * sin(vWP.z * .37) + .4 * sin((vWP.x + vWP.z) * 1.3);
        float a_ = smoothstep(.0, .05, h_) * exp(-max(0., h_) * (7. - 1.6 * w1_)) * (1. - smoothstep(.4, .8, up_)) * (.12 + .88 * smoothstep(-.1, .9, w2_ + .15 * w1_)) * (.55 + .45 * dot(diffuseColor.rgb, vec3(4.)));
        float far_ = 1. - exp(-max(0., d_ - 26.) * .0085);
        vec3 mist_ = vec3(.030, .046, .064) * exp(-max(0., h_) * .05);
        totalEmissiveRadiance += uCold * (rim_ + a_ * vec3(.026, .150, .128) * (1. - .5 * far_) + mist_ * far_ * ${vista ? '.5' : '1.'}); diffuseColor.rgb *= (1. - .45 * far_ * uCold) * (1. - .35 * uCold * wet_ * floor_);${brass ? ' diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(.3, .6, .1)) * vec3(.62, .74, .76), .6 * uCold); // tarnish: a bright brass ball far off looks like a small lamp' : ''}
      }`); };
    m.customProgramCacheKey = () => key + '|cold' + vista + metal + brass; m.needsUpdate = true; }
  const B = zone.light.biglamp_02; return () => { K.value = 1 - .65 * Math.min(1, B ? B.state : 0); };
}
