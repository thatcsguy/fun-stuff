// Rendering core: asset loader, light-group materials, probe, planar reflection, volumetrics, post.
import * as THREE from 'three';
export { THREE };
export const $ = s => document.querySelector(s);
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const B2T = (x, y, z) => new THREE.Vector3(x, z, -y);          // blender -> three
const ZUP = new THREE.Matrix4().makeRotationX(-Math.PI / 2), ZUPi = ZUP.clone().invert();
export const ASSET = 'assets/';

// ------------------------------------------------------------------ tweening
export const tweens = new Set();
export function tween(dur, fn, ease = smooth, delay = 0) {
  return new Promise(res => { tweens.add({ t: -delay, dur: Math.max(dur, 1e-4), fn, ease, res }); });
}
export function stepTweens(dt) {
  for (const w of [...tweens]) {
    w.t += dt; if (w.t < 0) continue;
    const k = clamp(w.t / w.dur); w.fn(w.ease(k), k);
    if (k >= 1) { tweens.delete(w); w.res(); }
  }
}
export const wait = s => tween(s, () => { });
export const outBack = t => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
export const outCubic = t => 1 - Math.pow(1 - t, 3);
export const inCubic = t => t * t * t;

// ------------------------------------------------------------------ binary loader
export async function loadBin(url, onBytes) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  const chunks = []; const rd = r.body.getReader(); let n = 0;
  for (; ;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); n += value.length; onBytes && onBytes(value.length); }
  let blob = new Blob(chunks); // models travel as base64 inside JSON: {"b64":"..."}
  { const t = await blob.text(), b = atob(t.slice(t.indexOf(':"') + 2, t.lastIndexOf('"'))), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); blob = new Blob([u]); }
  const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  if (head[0] === 0x1f && head[1] === 0x8b) blob = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).blob();
  const buf = await blob.arrayBuffer(), dv = new DataView(buf), hl = dv.getUint32(0, true);
  const J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), base = 4 + hl;
  const out = { nodes: J.nodes, meta: J, prims: [] };
  for (const p of J.prims) {
    let o = base + p.off; const nv = p.nv;
    const u16 = c => { const a = []; for (let k = 0; k < c; k++) { const s = new Uint16Array(buf.slice(o, o + nv * 2)); let v = 0; for (let i = 0; i < nv; i++) { v = (v + s[i]) & 65535; s[i] = v; } a.push(s); o += nv * 2; } return a; };
    const P = u16(3), U = u16(2), L = p.lm ? u16(2) : null;
    const di = new Int32Array(buf.slice(o, o + p.ni * 4)); o += p.ni * 4; let v = 0; const idx = new Uint32Array(p.ni); for (let i = 0; i < p.ni; i++) { v += di[i]; idx[i] = v; }
    const g = new THREE.BufferGeometry(), pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), uv = new Float32Array(nv * 2);
    const N = new Int8Array(buf, o, nv * 3); o += nv * 3;
    for (let i = 0; i < nv; i++) {
      for (let k = 0; k < 3; k++) pos[i * 3 + k] = p.lo[k] + P[k][i] / 65535 * (p.hi[k] - p.lo[k]);
      nor[i * 4] = N[i]; nor[i * 4 + 1] = N[nv + i]; nor[i * 4 + 2] = N[2 * nv + i];
      uv[i * 2] = p.ulo[0] + U[0][i] / 65535 * (p.uhi[0] - p.ulo[0]); uv[i * 2 + 1] = p.ulo[1] + U[1][i] / 65535 * (p.uhi[1] - p.ulo[1]);
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (L) { const a = new Uint16Array(nv * 2); for (let i = 0; i < nv; i++) { a[i * 2] = L[0][i]; a[i * 2 + 1] = L[1][i]; } g.setAttribute('uv2', new THREE.BufferAttribute(a, 2, true)); }
    if (p.col) { const C = new Uint8Array(buf, o, nv * 3), a = new Uint8Array(nv * 4); for (let i = 0; i < nv; i++) { a[i * 4] = C[i]; a[i * 4 + 1] = C[nv + i]; a[i * 4 + 2] = C[2 * nv + i]; a[i * 4 + 3] = 255; } g.setAttribute('acol', new THREE.BufferAttribute(a, 4, true)); }
    g.setIndex(new THREE.BufferAttribute(nv < 65536 ? new Uint16Array(idx) : idx, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    out.prims.push({ node: p.node, mat: p.mat, geo: g, lm: p.lm, col: p.col });
  }
  return out;
}

// ------------------------------------------------------------------ light groups + shared uniforms
export const LG = {
  w: new THREE.Vector3(1, 1, 1),                // live weights: moon, lamps, furnace
  c: [new THREE.Color(.27, .45, .80), new THREE.Color(1.0, .68, .38), new THREE.Color(1.0, .30, .06)],
  scale: new THREE.Vector3(1, 1, 1), gain: 1.32,
};
export const U = {
  uTime: { value: 0 }, uLGm: { value: new THREE.Matrix3() }, lgMap: { value: null }, uProbeLum: { value: .35 }, uBoxMin: { value: new THREE.Vector3(-5, 0, -9.2) }, uBoxMax: { value: new THREE.Vector3(5, 5.9, 3.6) },
  uProbe: { value: new THREE.Vector3(0, 1.75, -.55) }, uRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, uReflOn: { value: 0 }, uAmb: { value: 1 }, uRes: { value: new THREE.Vector2(1, 1) },
  uDust: { value: 0 }, uSeaT: { value: 0 },
};
export function updateLG() {
  const m = U.uLGm.value.elements; for (let i = 0; i < 3; i++) { const k = LG.w.getComponent(i) * LG.scale.getComponent(i) * Math.PI * LG.gain; m[i * 3] = LG.c[i].r * k; m[i * 3 + 1] = LG.c[i].g * k; m[i * 3 + 2] = LG.c[i].b * k; }
}
// mode: 1 lightmap, 2 baked vertex light, 3 dynamic with vertex AO, 0 dynamic plain
function patch(mat, mode, opt = {}) {
  mat.defines = Object.assign(mat.defines || {}, { LGMODE: mode }); if (opt.counter) mat.defines.PLANAR = 1; if (opt.nr) mat.defines.NRMAP = 1; if (opt.rim) mat.defines.RIM = 1; if (opt.nodir) mat.defines.NODIR = 1; if (opt.lamp) mat.defines.LAMP = 1; if (opt.flow) mat.defines.FLOW = 1;
  mat.customProgramCacheKey = () => 'lg' + mode + (opt.counter ? 'c' : '') + (opt.nr ? 'n' : '') + (opt.rim ? 'r' : '') + (opt.nodir ? 'd' : '') + (opt.lamp ? 'l' : '') + (opt.tarn ? 't' : '') + (opt.wave ? 'w' : '') + (opt.sea ? 's' : '') + (opt.ice ? 'i' : '');
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, mat.userData.u || {});
    if (opt.tarn) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTarn; uniform sampler2D uNse; uniform vec3 uClean; float gCl=0.;').replace('#include <map_fragment>', '#include <map_fragment>\n{ float n=texture2D(uNse,vMapUv*.9).r*.6+texture2D(uNse,vMapUv*2.7+.3).g*.4; n=clamp((n-.5)*2.1+.5,0.,1.); gCl=smoothstep(uTarn-.07,uTarn+.07,n); vec3 cu=uClean*(.80+.4*texture2D(uNse,vMapUv*5.).b); diffuseColor.rgb=mix(diffuseColor.rgb,cu,gCl); }').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mix(metalness,1.,gCl); roughnessFactor=mix(roughnessFactor,.30,gCl);');
    if (opt.sea) s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
uniform float uSeaT; vec3 seaH(vec2 p){ float k=1.+.05*max(0.,p.y-6.); vec4 a=vec4(p.x*.55+p.y*.83,p.x*1.1-p.y*1.35+1.2,p.x*2.3+p.y*2.+.6,p.x*4.1-p.y*3.2)+uSeaT*vec4(1.15,1.6,-2.1,2.9),A=vec4(.16,.11,.06,.035); vec4 C=A*cos(a); return vec3(dot(A,sin(a)),dot(C,vec4(.55,1.1,2.3,4.1)),dot(C,vec4(.83,-1.35,2.,-3.2)))*k; }`).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n if(uSeaT>0.){ vec3 q=seaH(position.xy); objectNormal=normalize(vec3(-q.y,-q.z,1.)); }').replace('#include <begin_vertex>', '#include <begin_vertex>\n if(uSeaT>0.) transformed.z=-1.25+seaH(position.xy).x;');
    if (opt.ice) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uNse;').replace('#include <emissivemap_fragment>', '{ vec3 V=normalize(vViewPosition); float nv=clamp(dot(normalize(normal),V),0.,1.),f=pow(1.-nv,2.2); vec3 q=vW*9.; float c=abs(texture2D(uNse,q.xy*.9+q.z*.31).r-.5)+abs(texture2D(uNse,q.zy*1.3-q.x*.22).g-.5); float cr=smoothstep(.16,.03,c); totalEmissiveRadiance=vec3(.035,.105,.145)*(.55+.9*nv)+vec3(.30,.46,.56)*f+vec3(.26,.34,.38)*cr*nv; }');
    if (opt.wave) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uNse; float gW=0.,gF=0.;').replace('#include <map_fragment>', '{ gW=smoothstep(-1.3,1.45,vW.y); float a=texture2D(uNse,vec2(vW.x*.55+vW.y*.10,vW.y*.13+vW.z*.05)).r, b=texture2D(uNse,vec2(vW.x*1.7-vW.y*.2,vW.y*.45)).g; gF=smoothstep(.50,.66,a*.55+b*.35+pow(gW,4.)*.17-.02)*(.25+.75*gW); diffuseColor.rgb=mix(diffuseColor.rgb*(.25+.9*gW),vec3(.40,.60,.72),gF*.55); }').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness,.7,gF);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance*=pow(gW,2.6)*(1.6-1.1*gF);');
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
#if LGMODE==1
attribute vec2 uv2; varying vec2 vL;
#elif LGMODE>=2
attribute vec4 acol; varying vec3 vC;
#endif
varying vec3 vW;`).replace('#include <project_vertex>', `#include <project_vertex>
#if LGMODE==1
vL=uv2;
#elif LGMODE>=2
vC=acol.rgb;
#endif
{ vec4 wp=vec4(transformed,1.); 
#ifdef USE_INSTANCING
wp=instanceMatrix*wp;
#endif
vW=(modelMatrix*wp).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform mat3 uLGm; uniform sampler2D lgMap,uRefl; uniform float uProbeLum,uReflOn,uAmb,uTime; uniform vec3 uBoxMin,uBoxMax,uProbe; uniform mat4 uReflM; uniform vec2 uRes;
#if LGMODE==1
varying vec2 vL;
#elif LGMODE>=2
varying vec3 vC;
#endif
varying vec3 vW; vec3 gBaked=vec3(0.); float gSO=1.;
vec3 boxRefl(vec3 r){ vec3 a=(uBoxMax-vW)/r,b=(uBoxMin-vW)/r; vec3 f=max(a,b); float d=min(min(f.x,f.y),f.z); return vW+r*max(d,0.)-uProbe; }`)
      .replace('#include <roughnessmap_fragment>', opt.nr ? `float roughnessFactor=roughness*(.35+texture2D(normalMap,vNormalMapUv).b*1.3);` : '#include <roughnessmap_fragment>')
      .replace('#include <normal_fragment_maps>', opt.nr ? `
vec3 mapN=vec3(texture2D(normalMap,vNormalMapUv).xy*2.-1.,0.); mapN.xy*=normalScale; mapN.z=sqrt(max(0.,1.-dot(mapN.xy,mapN.xy))); normal=normalize(tbn*mapN);` : '#include <normal_fragment_maps>')
      .replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment.replace('reflectVec = inverseTransformDirection( reflectVec, viewMatrix );', 'reflectVec = normalize(boxRefl(inverseTransformDirection( reflectVec, viewMatrix )));'))
      .replace('#include <lights_fragment_maps>', `
#if LGMODE==1
 { vec3 g=texture2D(lgMap,vL).rgb; gBaked=uLGm*(g*g); }
#elif LGMODE==2
 { gBaked=uLGm*(vC*vC); }
#endif
#if LGMODE==1||LGMODE==2
 reflectedLight.directDiffuse=vec3(0.); irradiance+=gBaked; gSO=clamp(dot(gBaked,vec3(.3,.5,.2))/uProbeLum,0.04,1.15); gSO=mix(gSO,sqrt(gSO),.5); reflectedLight.directSpecular=min(reflectedLight.directSpecular*min(1.,gSO*1.6),gBaked*5.+.015);
#elif LGMODE==3
 float ao=vC.r;
#ifdef USE_ENVMAP
 iblIrradiance+=getIBLIrradiance(geometryNormal)*ao*uAmb;
#endif
 gSO=mix(ao*ao,1.,.15); reflectedLight.directDiffuse*=mix(ao,1.,.45); reflectedLight.directSpecular*=mix(ao,1.,.2);
#ifdef NODIR
 reflectedLight.directDiffuse=vec3(0.); reflectedLight.directSpecular=vec3(0.);
#endif

#elif defined(USE_ENVMAP)
 iblIrradiance+=getIBLIrradiance(geometryNormal)*uAmb;
#endif
#ifdef USE_ENVMAP
 vec3 rr=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness);
#ifdef PLANAR
 if(uReflOn>.5){ vec4 q=uReflM*vec4(vW,1.); vec2 ruv=q.xy/q.w+(geometryNormal.xy-nonPerturbedNormal.xy)*.05; float lod=material.roughness*7.+.4; vec4 pr=textureLod(uRefl,ruv,lod); pr+=textureLod(uRefl,ruv+vec2(0.,.004),lod+.6); pr*=.5; rr=mix(rr,pr.rgb/max(pr.a,.001),clamp(pr.a,0.,1.)); gSO=mix(gSO,1.,.65*clamp(pr.a,0.,1.)); }
 reflectedLight.directSpecular*=.18;
#endif
 radiance+=rr*gSO;
#ifdef USE_CLEARCOAT
 vec3 cr=getIBLRadiance(geometryViewDir,geometryClearcoatNormal,material.clearcoatRoughness);
#ifdef PLANAR
 if(uReflOn>.5){ vec4 q=uReflM*vec4(vW,1.); vec4 pr=textureLod(uRefl,q.xy/q.w,1.2); cr=mix(cr,pr.rgb/max(pr.a,.001),clamp(pr.a,0.,1.)); }
#endif
 clearcoatRadiance+=cr*gSO;
#endif
#endif`)
      .replace('#include <opaque_fragment>', `
#ifdef LAMP
 { float nv=saturate(dot(normal,geometryViewDir)); outgoingLight+=totalEmissiveRadiance*(2.6*pow(nv,3.)-.55); outgoingLight+=vec3(1.,.9,.6)*pow(nv,14.)*totalEmissiveRadiance.g*3.; }
#endif
#ifdef RIM
 { float f=pow(1.-saturate(dot(normal,geometryViewDir)),3.); outgoingLight+=diffuseColor.rgb*f*vec3(.30,.45,.9)*.40; }
#endif
#include <opaque_fragment>`);
  };
  return mat;
}
const TL = new THREE.TextureLoader(); const texCache = {};
export let pending = [];
export function tex(name, srgb, rep = 1) {
  const k = name + rep; if (texCache[k]) return texCache[k];
  const base = texCache[name + '#'] || (texCache[name + '#'] = new Promise((res, rej) => new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).load(ASSET + 'tex/' + name + '.webp', res, undefined, rej)));
  const t = new THREE.Texture(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(rep, rep); t.flipY = false;
  pending.push(base.then(im => { t.image = im; t.needsUpdate = true; })); return texCache[k] = t;
}
// name: [texture set, repeats per metre, tint, roughness, metalness, normalScale, extra]
export const MATS = {
  brass: ['metal', 1.6, [.83, .60, .30], .34, 1, .5], brass_dark: ['metal', 1.6, [.42, .30, .15], .55, 1, .7], copper: ['metal', 1.4, [.86, .42, .23], .38, 1, .5], gilt: ['metal', 2, [1.0, .76, .38], .28, 1, .3],
  steel: ['metal', 2, [.70, .70, .72], .30, 1, .5], iron: ['metal', 2, [.075, .08, .09], .62, .75, .8], signgold: ['metal', 1.5, [1.0, .70, .24], .3, 1, .3, { emissive: [1, .55, .15], ei: .25 }],
  verdi: ['patina', .9, [1, 1, 1], .75, .35, .8], enamel: ['metal', .8, [.020, .105, .082], .30, .0, .25, { cc: 1, ccr: .06 }], wood: ['wood', 1.1, [1, 1, 1], .75, 0, .6, { cc: .7, ccr: .16 }], wood_dark: ['wood', 1.1, [.5, .45, .42], 1.2, 0, .6],
  marble: ['marble', .75, [1, 1, 1], .42, 0, .2, { ior: 2.3 }], marble_w: ['marblew', 1.4, [.95, .92, .86], .9, 0, .2], plaster: ['plaster', .8, [1, .97, .9], 1, 0, .6], damask: ['damask', 1.0, [1, 1, 1], 1, 0, .6],
  tile: ['tile', 1.0, [.86, .82, .76], .75, 0, .8], rug: ['rug', .87, [1, 1, 1], 1, 0, .9], leather: ['leather', 3.2, [1, 1, 1], .85, 0, .7], leatherk: ['leather', 4, [.05, .035, .03], .8, 0, .7, { na: 1 }],
  china: ['', 1, [.93, .90, .83], .16, 0, 0, { cc: 1, ccr: .04 }], china2: ['', 1, [.90, .90, .86], .18, 0, 0, { cc: 1, ccr: .04 }], coffee: ['', 1, [.035, .013, .005], .12, 0, 0], felt: ['wool', 6, [.05, .14, .11], 1.1, 0, 1],
  bookr: ['leather', 3, [1.4, .8, .8], .9, 0, .6], bookg: ['leather', 3, [.28, 2.6, 2.4], .9, 0, .6], bookb: ['leather', 3, [.35, 1.4, 4], .9, 0, .6], bookt: ['leather', 3, [2.6, 6, 3.5], .9, 0, .6], paper: ['plaster', 3, [1, .92, .70], 1, 0, .3],
  leaf: ['', 1, [.055, .155, .04], .55, 0, 0, { ds: 1 }], soil: ['plaster', 2, [.06, .04, .025], 1, 0, 1], ebony: ['', 1, [.018, .014, .013], .22, 0, 0, { cc: .6, ccr: .1 }], cork: ['plaster', 5, [.6, .35, .18], 1, 0, 1], milk: ['', 1, [.93, .90, .84], .25, 0, 0],
  botA: ['', 1, [.02, .14, .10], .06, 0, 0], botB: ['', 1, [.28, .10, .015], .06, 0, 0], botC: ['', 1, [.14, .015, .022], .06, 0, 0], mirror: ['', 1, [.85, .86, .86], .06, 1, 0], icecube: ['', 1, [.75, .87, .92], .08, 0, 0, { op: .72 }],
  bean0: ['', 1, [.075, .030, .014], .42, 0, 0], bean1: ['', 1, [.21, .085, .035], .45, 0, 0], bean2: ['', 1, [.135, .075, .035], .5, 0, 0], bean3: ['', 1, [.035, .018, .020], .3, 0, 0],
  syr0: ['', 1, [.85, .62, .26], .15, 0, 0, { emissive: [.5, .3, .08], ei: .12 }], syr1: ['', 1, [.42, .17, .045], .15, 0, 0, { emissive: [.3, .1, .02], ei: .12 }], syr2: ['', 1, [.75, .20, .03], .15, 0, 0, { emissive: [.6, .12, .01], ei: .15 }],
  cloth1: ['wool', 3.2, [.10, .13, .20], 1, 0, .9, { rim: 1, sheen: 1 }], cloth2: ['brocade', 3.4, [.25, .06, .06], 1, 0, .9, { rim: 1, sheen: 1 }], silk: ['wool', 7, [.35, .05, .07], .55, 0, .4, { rim: 1, sheen: 1 }], shirt: ['wool', 6, [.80, .77, .70], 1, 0, .4], trim: ['metal', 5, [.80, .52, .20], .5, .85, 1],
  glove: ['leather', 15, [.5, .4, .3], .8, 0, .16, { na: 1 }], hat: ['wool', 5, [.06, .055, .06], .8, 0, .7, { rim: 1, sheen: 1 }], gem: ['', 1, [.02, .30, .22], .05, 0, 0, { emissive: [.05, .5, .35], ei: .3 }], hose: ['leather', 8, [.06, .035, .03], .9, 0, 1, { na: 1 }],
  vinyl: ['', 1, [.02, .02, .022], .2, 0, 0, { cc: 1, ccr: .1 }], label: ['', 1, [.45, .06, .05], .6, 0, 0], hornout: ['metal', 1.6, [.20, .022, .028], .34, .15, .2, { cc: 1, ccr: .08, ds: 0 }], hornin: ['metal', 1.6, [1, .66, .26], .34, 1, .4], helmin: ['', 1, [.03, .10, .11], .8, 0, 0], portdark: ['', 1, [.02, .06, .07], .05, .2, 0],
  cobble: ['cobble', .62, [.80, .82, .90], .62, .0, 1.1, { ior: 1.9 }], flag: ['stone', .55, [.80, .80, .78], .85, 0, .8], brick: ['brick', .80, [1, .95, .92], 1, 0, .9], stone: ['stone', .62, [1, .98, .94], .95, 0, .9], stucco: ['plaster', .9, [.86, .74, .58], 1, 0, .8], slate: ['stone', 1.5, [.24, .27, .34], .6, 0, .8], wet: ['cobble', .62, [.28, .29, .33], .30, 0, .5], puddle: ['cobble', .62, [.17, .18, .22], .16, 0, .10, { cc: 1, ccr: .03 }],
  windark: ['', 1, [.012, .018, .028], .06, 0, 0, { cc: 1, ccr: .03 }], paintg: ['metal', .9, [.045, .15, .11], .5, 0, .3], paintb: ['metal', .9, [.045, .085, .19], .5, 0, .3], paintr: ['metal', .9, [.24, .042, .035], .5, 0, .3], paintc: ['metal', .9, [.60, .55, .44], .6, 0, .3], terra: ['plaster', 3, [.62, .26, .14], 1, 0, .6], cloth: ['wool', 2.4, [.72, .68, .58], 1, 0, .6, { ds: 1 }], clothr: ['wool', 2.4, [.42, .12, .10], 1, 0, .6, { ds: 1 }],
  velvet: ['wool', 1.6, [.62, .020, .035], .95, 0, .5, { sheen: 1 }], ox: ['damask', .8, [2.2, .28, .25], .8, 0, .5], ivory: ['plaster', 1.2, [.95, .84, .66], .7, 0, .4], plank: ['wood', .9, [1.15, 1.25, 1.45], 1.0, 0, .7], parquet: ['wood', 1.2, [1.1, 1.05, 1.0], .7, 0, .5, { cc: .7, ccr: .14 }], giltflat: ['metal', 2, [.95, .66, .24], .5, .7, .3], waveA: ['plaster', 1.5, [.05, .16, .27], .8, 0, .3], waveB: ['plaster', 1.5, [.10, .27, .36], .8, 0, .3], canvas: ['wool', 2, [.60, .52, .38], 1, 0, .5, { ds: 1 }], rope: ['wool', 8, [.52, .39, .22], 1, 0, 1],
  aud: ['wool', 4, [.06, .06, .08], 1, 0, .5], audr: ['wool', 4, [.17, .03, .04], 1, 0, .5], audg: ['wool', 4, [.03, .09, .09], 1, 0, .5], glovew: ['', 1, [.72, .68, .58], .8, 0, 0], dialpaper: ['plaster', 3, [1, .9, .7], .9, 0, .2], snow: ['plaster', 2.5, [1.35, 1.5, 1.7], .9, 0, .6], ice: ['plaster', 5, [.62, .80, .95], .16, 0, .35, { cc: 1, ccr: .05, na: 1 }], sea: ['marble', .10, [.012, .055, .075], .10, 0, .9, { na: 1, cc: 1, ccr: .05 }], wave: ['marble', .42, [.030, .125, .150], .16, 0, 1.6, { na: 1, cc: 1, ccr: .08, emissive: [.035, .15, .19], ei: .42 }], foam: ['', 1, [.80, .87, .93], .5, 0, 0], drop: ['', 1, [.62, .78, .88], .04, .15, 0, { cc: 1, ccr: .02 }],
  gullw: ['', 1, [.80, .80, .78], .8, 0, 0, { ds: 1 }], gullg: ['', 1, [.38, .40, .44], .8, 0, 0, { ds: 1 }], hull: ['wood', .5, [.42, .36, .34], .9, 0, .8, { ds: 1 }], dome: ['metal', .5, [.028, .050, .135], .7, 0, .3], glassdark: ['', 1, [.02, .03, .06], .03, .3, 0, { cc: 1, ccr: .02 }], spring: ['metal', 1.5, [.52, .55, .62], .30, 1, .5], emberbean: ['', 1, [.10, .035, .015], .35, 0, 0, { emissive: [1, .28, .03], ei: 0 }],
  icecl: ['plaster', 6, [.34, .52, .62], .07, 0, .5, { na: 1, cc: 1, ccr: .04, emissive: [1, 1, 1], ei: 1 }],
  aqsand: ['plaster', 9, [.92, .76, .50], 1, 0, 1.2, { emissive: [.50, .40, .24], ei: .40 }], aqpeb: ['', 1, [.62, .40, .28], .6, 0, 0, { emissive: [.30, .18, .12], ei: .3 }], aqpebb: ['', 1, [.22, .40, .46], .6, 0, 0, { emissive: [.08, .18, .22], ei: .3 }], aqstone: ['plaster', 10, [.52, .60, .58], .9, 0, 1.2, { emissive: [.17, .23, .24], ei: .5 }], aqdark: ['', 1, [.01, .02, .02], .9, 0, 0],
  aqcoral: ['', 1, [1, .26, .30], .55, 0, 0, { emissive: [.80, .10, .14], ei: .55 }], aqcorb: ['', 1, [1, .52, .12], .55, 0, 0, { emissive: [.85, .30, .03], ei: .50 }], aqcory: ['plaster', 22, [.90, .80, .28], .7, 0, 3, { emissive: [.42, .34, .06], ei: .5 }], aqanem: ['', 1, [.72, .34, .92], .5, 0, 0, { emissive: [.40, .12, .62], ei: .6 }], aqtip: ['', 1, [1, .84, .92], .5, 0, 0, { emissive: [.8, .55, .62], ei: .5 }],
  aqbrass: ['', 1, [.80, .55, .20], .3, .9, 0, { emissive: [.35, .22, .05], ei: .35 }], aqgold: ['', 1, [1, .74, .24], .22, .9, 0, { emissive: [1, .62, .12], ei: .7 }], aqwood: ['wood', 9, [.62, .34, .18], .7, 0, .6, { emissive: [.22, .10, .04], ei: .5 }], aqweed: ['', 1, [.10, .52, .20], .5, 0, 0, { emissive: [.04, .34, .10], ei: .55 }], aqweedr: ['', 1, [.62, .14, .22], .5, 0, 0, { emissive: [.36, .04, .10], ei: .55 }],
  aqneon: ['', 1, [.08, .50, 1], .25, .2, 0, { emissive: [.02, .48, 1], ei: 1.3 }], aqred: ['', 1, [1, .12, .10], .3, 0, 0, { emissive: [1, .06, .04], ei: .8 }], aqangel: ['', 1, [1, .90, .58], .3, .1, 0, { emissive: [.70, .56, .24], ei: .5 }], aqhorse: ['', 1, [1, .66, .10], .4, 0, 0, { emissive: [.85, .42, .02], ei: .5 }], aqshell: ['', 1, [.86, .50, .34], .3, 0, 0, { cc: 1, ccr: .1, emissive: [.40, .16, .08], ei: .4 }],
  gravel: ['plaster', 8, [.75, .55, .35], 1, 0, 2], weed: ['', 1, [.05, .30, .10], .5, 0, 0], fish: ['', 1, [1.0, .30, .035], .28, .1, 0, { emissive: [1, .24, .02], ei: .35 }], fishfin: ['', 1, [1, .48, .12], .4, 0, 0, { emissive: [1, .3, .03], ei: .35, ds: 1, op: .85 }], fisheye: ['', 1, [.95, .92, .85], .1, 0, 0],
  planetb: ['patina', 6, [.35, .55, 1.6], .5, 0, .6], planetg: ['patina', 5, [1.6, 1.3, .7], .5, 0, .6], canary: ['metal', 4, [1.0, .68, .10], .34, .55, .3, { emissive: [.6, .3, .02], ei: .10 }], birdeye: ['', 1, [.02, .02, .02], .05, 0, 0], enamelk: ['', 1, [.018, .020, .028], .2, 0, 0, { cc: 1, ccr: .05 }], redhand: ['', 1, [.55, .04, .03], .3, 0, 0], redpaint: ['', 1, [.45, .035, .025], .25, 0, 0, { cc: 1, ccr: .08 }],
  patcopper: ['patina', 3, [1, 1, 1], .8, .45, .8], patbrass: ['patina', 4, [1.25, 1.2, .8], .7, .5, .6], poteye: ['', 1, [.05, .05, .05], .06, 0, 0], glassrod: ['', 1, [.7, .8, .8], .1, 0, 0, { op: .5 }], camlens: ['', 1, [.05, .03, .12], .03, .4, 0, { op: .8 }], petal: ['', 1, [.75, .20, .24], .6, 0, 0], sand: ['plaster', 9, [1.2, .85, .42], 1, 0, .5],
};
export const texMats = {};      // name -> canvas texture supplied by art.js
const matCache = {};
let GLOW = {};
export function glowMat(name, col, k) { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(...col).multiplyScalar(k), toneMapped: false }); m.userData.base = m.color.clone(); GLOW[name] = m; return m; }
const pane = () => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#8a8a8a'; g.fillRect(0, 0, 256, 256); let s = 9; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 46; i++) { const x = R() * 256, y = R() * 256, r = 26 + 60 * R(), v = R() < .5 ? 255 : 40; for (const a of [-256, 0, 256]) for (const b of [-256, 0, 256]) { const q = g.createRadialGradient(x + a, y + b, 0, x + a, y + b, r); q.addColorStop(0, `rgba(${v},${v},${v},.34)`); q.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = q; g.fillRect(0, 0, 256, 256); } } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(.45, .45); return t; }; let paneT; // lit rooms behind glass are never one flat colour
export function setGlow(name, k) { const m = GLOW[name]; if (m) m.color.copy(m.userData.base).multiplyScalar(k); }
export function material(name, mode, key = '') {
  const id = name + '|' + mode + '|' + key; if (matCache[id]) return matCache[id];
  let m;
  const glow = { glow: [[1, .62, .28], 16], opalglow: [[1, .66, .33], 3.6], opal: [[1, .74, .44], 1.5], firebox: [[1, .30, .045], 5], flame: [[1, .52, .14], 7], sun: [[1, .62, .22], 4.5], filament: [[1, .55, .16], 9], flashbulb: [[.8, .85, 1], .5], glowcoffee: [[1, .50, .14], 2.2], winlit: [[1, .56, .21], 1.5], winlit2: [[1, .50, .18], .55], foot: [[1, .62, .28], 13], dialglow: [[.55, .74, 1], 1.15], crackglow: [[1, .36, .06], 9], aqlight: [[1, .66, .26], 5], starglow: [[1, .80, .42], 7] }[name];
  if (glow) { const q = matCache[id] = glowMat(name + key, ...glow); if (name.startsWith('winlit')) { q.map = paneT ||= pane(); q.color.multiplyScalar(1.5); q.userData.base.copy(q.color); } return q; }
  const glass = { glass: [.75, .88, .84, .10], glassgreen: [.03, .20, .13, .92], glassamber: [.10, .28, .16, .94], lens: [.9, .95, .95, .07], cupglass: [.80, .93, .90, .16], headglass: [.85, .95, .95, .10], lampglass: [.95, .9, .75, .08] }[name];
  if (glass) {
    m = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(...glass), roughness: .04, metalness: 0, transparent: true, opacity: glass[3], depthWrite: glass[3] > .5, side: glass[3] > .5 ? THREE.FrontSide : THREE.DoubleSide, specularIntensity: 1, ior: 1.6 });
    if (glass[3] <= .5) { m.color.setScalar(0); m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.envMapIntensity = .8; }
    if (glass[3] > .5) { m.emissive = new THREE.Color(glass[0], glass[1], glass[2]); m.emissiveIntensity = .75; GLOW[name] = { color: m.emissive, userData: { base: m.emissive.clone() } }; m.transparent = false; m.opacity = 1; m.depthWrite = true; m.side = THREE.FrontSide; m.color.multiplyScalar(.6); return matCache[id] = patch(m, 0, { lamp: 1 }); }
    m.userData.glass = 1; return matCache[id] = patch(m, 0);
  }
  if (name === 'winglass') { m = new THREE.MeshBasicMaterial({ color: new THREE.Color(.80, .90, 1.0), blending: THREE.MultiplyBlending, transparent: true, depthWrite: false, premultipliedAlpha: true }); return matCache[id] = m; }
  if (/^stain/.test(name)) { const c = { stainA: [.24, .80, .62], stainB: [1.0, .66, .24], stainC: [.55, .82, 1] }[name]; m = new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), blending: THREE.MultiplyBlending, transparent: true, depthWrite: false, premultipliedAlpha: true }); return matCache[id] = m; }
  if (texMats[name]) { m = new THREE.MeshStandardMaterial({ map: texMats[name], roughness: .45, color: 0xffffff }); return matCache[id] = patch(m, mode === 1 ? 1 : mode); }
  const d = MATS[name]; if (!d) { console.warn('no material', name); return matCache[id] = patch(new THREE.MeshStandardMaterial({ color: 0xff00ff }), mode); }
  const [set, rep, tint, rough, metal, ns, x = {}] = d, phys = x.cc || x.sheen || x.ior, C = phys ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  m = new C({ color: new THREE.Color(...tint), roughness: rough, metalness: metal });
  if (set) { if (!x.na) m.map = tex(set + '_a', true, rep); m.normalMap = tex(set + '_n', false, rep); m.normalScale.set(ns, ns); }
  if (x.cc) { m.clearcoat = x.cc; m.clearcoatRoughness = x.ccr; } if (x.emissive) { m.emissive = new THREE.Color(...x.emissive); m.emissiveIntensity = x.ei; }
  if (x.ior) m.ior = x.ior; if (x.ds) m.side = THREE.DoubleSide; if (x.op) { m.transparent = true; m.opacity = x.op; }
  if (x.sheen) { m.sheen = .14; m.sheenRoughness = .5; m.sheenColor = new THREE.Color(...tint).lerp(new THREE.Color(1, 1, 1), .25).multiplyScalar(.6); }
  if (name === 'wave' || name === 'icecl') m.userData.u = { uNse: { value: tex('noise', false) } };
  if (name === 'patcopper' || name === 'patbrass') { m.userData.u = { uTarn: { value: 1.2 }, uNse: { value: tex('noise', false) }, uClean: { value: new THREE.Color(...(name === 'patcopper' ? [.86, .42, .23] : [.90, .66, .32])) } }; }
  m.name = name; return matCache[id] = patch(m, mode, { nr: !!set, counter: name === 'marble' && mode === 1, rim: x.rim && mode === 3, nodir: key === 'nd', tarn: !!m.userData.u?.uTarn, wave: name === 'wave', sea: name === 'sea', ice: name === 'icecl' });
}
export const patchMat = patch;

// ------------------------------------------------------------------ instancing a bin into a scene graph (z-up inside)
export class Kit {
  constructor(bin) {
    this.bin = bin; this.by = {}; for (const p of bin.prims) (this.by[p.node] ||= []).push(p);
    this.world = {}; for (const k in bin.nodes) this.world[k] = new THREE.Matrix4().fromArray(bin.nodes[k].m);
  }
  has(n) { return !!(this.bin.nodes[n] || this.by[n]); }
  node(name, { key = '', shadow = true, mats } = {}) {
    const g = new THREE.Group(); g.name = name;
    for (const p of this.by[name] || []) {
      const mode = p.lm ? 1 : p.col ? ((this.bin.meta.lmscale && /^(static|near|aud|clap)/.test(name)) ? 2 : 3) : 0;
      const mt = (mats && mats(p.mat, mode)) || material(p.mat, mode, key), me = new THREE.Mesh(p.geo, mt); me.name = p.mat;
      const tr = mt.transparent; me.castShadow = shadow && !tr && !(mt.isMeshBasicMaterial); me.receiveShadow = shadow && !tr; if (tr) me.renderOrder = mt.blending === THREE.MultiplyBlending ? 2 : 5; g.add(me);
    } return g;
  }
  // full hierarchy below a root node; returns {root, n:{name:group}}
  tree(names, opt) {
    const n = {}, root = new THREE.Group(); root.applyMatrix4(ZUP); for (const k of names) n[k] = this.node(k, opt);
    for (const k of names) { const par = this.bin.nodes[k]?.parent, M = this.world[k] || new THREE.Matrix4(); const pm = par && n[par] ? this.world[par].clone().invert().multiply(M) : M; pm.decompose(n[k].position, n[k].quaternion, n[k].scale); n[k].userData.rest = { p: n[k].position.clone(), q: n[k].quaternion.clone() }; (par && n[par] ? n[par] : root).add(n[k]); }
    return { root, n };
  }
}

// ------------------------------------------------------------------ renderer + frame graph
const VS = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
const fsq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), fsqS = new THREE.Scene(), fsqC = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); fsqS.add(fsq); fsq.frustumCulled = false;
const pass = (fs, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
export class Engine {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false });
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.info.autoReset = false; r.shadowMap.autoUpdate = true;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(40, 16 / 9, .05, 120); this.q = { scale: 1, msaa: 4, refl: 1, vol: 1, dof: 1 };
    this.fx = { focus: 4.2, aperture: .35, bloom: .42, exposure: 1.0, vignette: .32, warmth: 0, sat: 1.06, fade: 0, flash: 0, ca: .0012, volMoon: 1, volLamp: 1, contrast: 1.12, tint: new THREE.Color(1, 1, 1) };
    const T = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o }); this.T = T;
    this.initPasses(); this.volLights = [];
  }
  initPasses() {
    const u = v => ({ value: v });
    this.pDown = pass(`varying vec2 v; uniform sampler2D t; uniform vec2 px; uniform float first; vec3 s(vec2 o){ vec3 c=min(texture2D(t,v+o*px).rgb,vec3(60.)); return c; }
      float w(vec3 c){ return 1./(1.+max(c.r,max(c.g,c.b))*first); }
      void main(){ vec3 a=s(vec2(-1.,-1.)),b=s(vec2(1.,-1.)),c=s(vec2(-1.,1.)),d=s(vec2(1.,1.)),e=s(vec2(0.)),f=s(vec2(-2.,0.)),g=s(vec2(2.,0.)),h=s(vec2(0.,-2.)),i=s(vec2(0.,2.)),j=s(vec2(-2.,-2.)),k=s(vec2(2.,-2.)),l=s(vec2(-2.,2.)),m=s(vec2(2.,2.));
      vec3 A=(a+b+c+d)*.25,B=(j+h+f+e)*.25,C=(h+k+e+g)*.25,D=(f+e+l+i)*.25,E=(e+g+i+m)*.25; float wa=.5*w(A),wb=.125*w(B),wc=.125*w(C),wd=.125*w(D),we=.125*w(E);
      gl_FragColor=vec4((A*wa+B*wb+C*wc+D*wd+E*we)/(wa+wb+wc+wd+we),1.); }`, { t: u(null), px: u(new THREE.Vector2()), first: u(0) });
    this.pUp = pass(`varying vec2 v; uniform sampler2D t; uniform vec2 px; uniform float k; void main(){ vec3 c=vec3(0.); for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){ float w=(x==0?2.:1.)*(y==0?2.:1.); c+=texture2D(t,v+vec2(x,y)*px).rgb*w; } gl_FragColor=vec4(c/16.*k,1.); }`, { t: u(null), px: u(new THREE.Vector2()), k: u(1) }, { blending: THREE.AdditiveBlending, transparent: true });
    this.pCoc = pass(`varying vec2 v; uniform sampler2D t,d; uniform vec2 px; uniform float focus,ap,near,far; float lin(float z){ return near*far/(far-z*(far-near)); } void main(){ float z=lin(texture2D(d,v).r); float c=clamp((z-focus)/z*ap,-1.,1.); if(c<0.)c*=1.15; vec3 A=vec3(0.); float W=0.; for(int i=0;i<4;i++){ vec2 o=(vec2(float(i%2),float(i/2))-.5)*2.*px; vec3 q=min(texture2D(t,v+o).rgb,vec3(40.)); float w=1./(1.+max(q.r,max(q.g,q.b))); A+=q*w; W+=w; } gl_FragColor=vec4(A/W,c); }`, { px: u(new THREE.Vector2()), t: u(null), d: u(null), focus: u(4), ap: u(.3), near: u(.05), far: u(120) });
    this.pBokeh = pass(`varying vec2 v; uniform sampler2D t; uniform vec2 px; uniform float R; void main(){ vec4 c0=texture2D(t,v); vec3 acc=c0.rgb; float W=1.; float m=abs(c0.a); float sz=R;
      for(int i=1;i<44;i++){ float f=float(i); float r=sqrt(f/43.); float a=f*2.39996; vec2 o=vec2(cos(a),sin(a))*r; vec4 s=texture2D(t,v+o*px*sz); float sc=abs(s.a); if(s.a>c0.a) sc=min(sc,m*2.); float w=smoothstep(r-.18,r+.06,sc); float hi=1.+.10*min(dot(s.rgb,vec3(.33)),12.); w*=hi; acc+=s.rgb*w; W+=w; } gl_FragColor=vec4(acc/W,m); }`, { t: u(null), px: u(new THREE.Vector2()), R: u(12) });
    this.pVol = pass(`varying vec2 v; uniform sampler2D d,mask,noise; uniform mat4 iVP; uniform vec3 cam,moonDir,moonCol; uniform float time,kM,kL,fogK,fogH; uniform vec3 fogC; uniform vec4 L[8]; uniform vec3 LC[8]; 
      float h(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
      void main(){ float z=texture2D(d,v).r; vec4 q=iVP*vec4(v*2.-1.,z*2.-1.,1.); vec3 W=q.xyz/q.w; vec3 r=W-cam; float D=length(r); r/=D; float D0=D; D=min(D,14.); vec3 acc=vec3(0.);
      const int N=20; float st=D/float(N); float t=st*h(gl_FragCoord.xy+fract(time*7.)*61.); float m=0.;
      if(kM>.001) for(int i=0;i<N;i++){ vec3 p=cam+r*t; if(p.z>-9.2&&p.y>0.){ float k=(-9.05-p.z)/moonDir.z; vec3 w=p+moonDir*k; vec2 e=(w.xy-vec2(0.,3.3))/2.02; float rr=dot(e,e); if(rr<1.){ float s=texture2D(mask,e*.5+.5).r; float n=texture2D(noise,p.xz*.11+vec2(time*.008,p.y*.13)).r*.8+texture2D(noise,p.xy*.23-vec2(time*.012,0.)).g*.6; m+=s*st*(.35+n)*exp(-.12*(-k)); } } t+=st; }
      float ph=.35+1.3*pow(max(dot(r,-moonDir)*-1.,0.),4.)+1.6*pow(max(dot(r,moonDir*-1.),0.),6.); acc+=moonCol*m*kM*ph*.015;
      for(int i=0;i<8;i++){ if(LC[i].r+LC[i].g+LC[i].b<.001) continue; vec3 o=cam-L[i].xyz; float b=dot(r,o),c=dot(o,o),s=1./sqrt(max(c-b*b,.0012)); float I=s*(atan((D+b)*s)-atan(b*s)); acc+=LC[i]*max(0.,I-.35)*L[i].w*kL; }
      float T=1.; if(fogK>0.){ float n=.72+.56*texture2D(noise,W.xz*.035+vec2(time*.006,W.y*.05)).r; float hh=max(.02,abs(r.y))*sign(r.y+1e-5); float a=exp(-max(cam.y,0.)*fogH)*(1.-exp(-min(D0,90.)*hh*fogH))/(hh*fogH); T=exp(-fogK*n*clamp(a,0.,90.)); acc+=fogC*(1.-T); }
      gl_FragColor=vec4(acc,T); }`, { fogK: u(0), fogH: u(.1), fogC: u(new THREE.Color(0, 0, 0)), d: u(null), mask: u(null), noise: u(null), iVP: u(new THREE.Matrix4()), cam: u(new THREE.Vector3()), moonDir: u(new THREE.Vector3(-.10, -.42, .80).normalize().multiplyScalar(-1)), moonCol: u(new THREE.Color(.34, .56, 1)), time: U.uTime, kM: u(1), kL: u(1), L: u(Array.from({ length: 8 }, () => new THREE.Vector4())), LC: u(Array.from({ length: 8 }, () => new THREE.Color(0, 0, 0))) });
    this.pBlur = pass(`varying vec2 v; uniform sampler2D t; uniform vec2 px; void main(){ vec4 c=vec4(0.); float W=0.; for(int x=-2;x<=2;x++)for(int y=-2;y<=2;y++){ float w=exp(-float(x*x+y*y)*.28); c+=texture2D(t,v+vec2(x,y)*px)*w; W+=w; } gl_FragColor=c/W; }`, { t: u(null), px: u(new THREE.Vector2()) });
    this.pOut = pass(`varying vec2 v; uniform sampler2D t,b,dof,vol; uniform float fogOn,kb,ex,vig,sat,fade,flash,ca,time,dofOn,warm,con,asp; uniform vec3 tint; uniform vec2 px;
      vec3 agx(vec3 c){ const mat3 A=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
        c=A*c; c=clamp(log2(max(c,1e-10)),-12.47393,4.026069); c=(c+12.47393)/16.5; vec3 x2=c*c,x4=x2*x2; c=15.5*x4*x2-40.14*x4*c+31.96*x4-6.868*x2*c+.4298*x2+.1191*c-.00232;
        float l=dot(c,vec3(.2126,.7152,.0722)); c=pow(max(c,0.),vec3(1.22*con)); c=l*.0+mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.28*sat);
        const mat3 B=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116); return clamp(B*c,0.,1.); }
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      vec3 S(vec2 u_){ vec3 c=texture2D(t,u_).rgb; if(dofOn>.5){ vec4 k=texture2D(dof,u_); c=mix(c,k.rgb,smoothstep(.06,.28,k.a)); } return c; }
      void main(){ vec2 e=v-.5; float r2=dot(e,e); vec2 o=e*r2*ca*8.; vec3 c=S(v); if(ca>0.){ c.r=mix(c.r,S(v+o).r,.9); c.b=mix(c.b,S(v-o).b,.9); }
        // light sharpen
        vec3 n=(texture2D(t,v+vec2(px.x,0.)).rgb+texture2D(t,v-vec2(px.x,0.)).rgb+texture2D(t,v+vec2(0.,px.y)).rgb+texture2D(t,v-vec2(0.,px.y)).rgb)*.25; vec3 c1=texture2D(t,v).rgb; vec3 dd=clamp(c1-n,-.12,.12); float bl=dofOn>.5?texture2D(dof,v).a:0.; c+=dd*.30*(1.-smoothstep(.03,.2,bl));
        { vec4 q=texture2D(vol,v); c=c*mix(1.,q.a,fogOn)+q.rgb; } c=mix(c,texture2D(b,v).rgb,kb*.11)+texture2D(b,v).rgb*kb*.03; c*=ex*tint; c*=mix(vec3(1.),vec3(1.08,.99,.86),warm); c+=flash*vec3(1.,.93,.8)*3.; vec2 g=e*vec2(mix(1.,asp/1.6,.5),1.); c*=mix(1.,smoothstep(1.05,.18,length(g)*1.25),vig*1.4);
        c=agx(c*1.25); 
        // grade: cool shadows, warm highlights
        float L=dot(c,vec3(.3,.59,.11)); c+=mix(vec3(-.006,.006,.016),vec3(.020,.006,-.020),smoothstep(.05,.75,L)); c+=(h(v*913.+fract(time))-.5)*.020*(1.-L*.6); c*=1.-fade; gl_FragColor=vec4(clamp(c,0.,1.),1.); }`,
      { t: u(null), b: u(null), dof: u(null), vol: u(null), fogOn: u(0), kb: u(.5), ex: u(1), vig: u(.3), sat: u(1), fade: u(0), flash: u(0), ca: u(0), time: U.uTime, dofOn: u(1), warm: u(0), con: u(1), asp: u(1.6), tint: u(new THREE.Color(1, 1, 1)), px: u(new THREE.Vector2()) });
  }
  setSize(cssW, cssH, dpr) {
    const w = Math.max(2, Math.round(cssW * dpr * this.q.scale)), h = Math.max(2, Math.round(cssH * dpr * this.q.scale)); if (w === this.w && h === this.h && this.main && this.mq === this.q.msaa) return; this.w = w; this.h = h; this.mq = this.q.msaa;
    this.r.setSize(w, h, false); const T = this.T; for (const k of ['main', 'coc', 'bok', 'vol0', 'vol1', 'refl']) this[k]?.dispose(); this.bl?.forEach(x => x.dispose());
    this.main = T(w, h, { samples: this.q.msaa, depthBuffer: true, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    const hw = w >> 1, hh = h >> 1; this.coc = T(hw, hh); this.bok = T(hw, hh); this.vol0 = T(w >> 2, h >> 2); this.vol1 = T(w >> 2, h >> 2); this.bl = []; let a = hw, b = hh; for (let i = 0; i < 7 && Math.min(a, b) > 4; i++) { this.bl.push(T(a, b)); a >>= 1; b >>= 1; }
    this.refl = T(Math.min(1024, hw), Math.min(1024, hh), { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); U.uRefl.value = this.refl.texture;
    this.cam.aspect = cssW / cssH; this.cam.updateProjectionMatrix(); U.uRes.value.set(w, h);
  }
  blit(mat, rt, clear = false) { fsq.material = mat; const ac = this.r.autoClear; this.r.autoClear = clear; this.r.setRenderTarget(rt); this.r.render(fsqS, fsqC); this.r.autoClear = ac; }
  captureProbe(pos, bounces = 2) {
    const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cc = new THREE.CubeCamera(.05, 60, rt); cc.position.copy(pos); U.uProbe.value.copy(pos); this.scene.add(cc); this.pm ||= new THREE.PMREMGenerator(this.r);
    const ro = U.uReflOn.value; U.uReflOn.value = 0; this.onProbe && this.onProbe(true);
    for (let i = 0; i < bounces; i++) { cc.update(this.r, this.scene); const old = this.env; this.env = this.pm.fromCubemap(rt.texture); this.scene.environment = this.env.texture; old?.dispose(); }
    this.onProbe && this.onProbe(false); U.uReflOn.value = ro; this.scene.remove(cc); rt.dispose();
  }
  // light and reflections for another place, kept apart from the café's own
  captureEnv(pos, bounces = 1) { const e = this.env, p = U.uProbe.value.clone(); this.env = null; this.captureProbe(pos, bounces); const n = this.env; this.env = e; this.scene.environment = e.texture; U.uProbe.value.copy(p); return n; }
  renderReflection() {
    const y = 1.0505, c = this.cam, m = this.rc ||= new THREE.PerspectiveCamera(); m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false;
    const F = new THREE.Matrix4().set(1, 0, 0, 0, 0, -1, 0, 2 * y, 0, 0, 1, 0, 0, 0, 0, 1);
    c.updateMatrixWorld(); m.projectionMatrix.copy(c.projectionMatrix); m.matrixWorld.multiplyMatrices(F, c.matrixWorld).multiply(new THREE.Matrix4().makeScale(-1, 1, 1)); // mirrored, then handed back so winding stays normal
    m.matrixWorldInverse.copy(m.matrixWorld).invert();
    // oblique clip at the counter plane
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y - .001).applyMatrix4(m.matrixWorldInverse), cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), P = m.projectionMatrix, q = new THREE.Vector4((Math.sign(cp.x) + P.elements[8]) / P.elements[0], (Math.sign(cp.y) + P.elements[9]) / P.elements[5], -1, (1 + P.elements[10]) / P.elements[14]);
    cp.multiplyScalar(2 / cp.dot(q)); P.elements[2] = cp.x; P.elements[6] = cp.y; P.elements[10] = cp.z + 1; P.elements[14] = cp.w; m.projectionMatrixInverse.copy(P).invert();
    m.layers.set(1); const su = this.r.shadowMap.autoUpdate; this.r.shadowMap.autoUpdate = false; U.uReflOn.value = 0; const bg = this.scene.background; this.scene.background = null;
    this.r.setRenderTarget(this.refl); this.r.setClearColor(0, 0); this.r.clear(); this.r.render(this.scene, m);
    this.scene.background = bg; this.r.shadowMap.autoUpdate = su; U.uReflOn.value = 1; const V = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1); U.uReflM.value.copy(V).multiply(c.projectionMatrix).multiply(m.matrixWorldInverse);
  }
  frame(dt) {
    const r = this.r, f = this.fx; r.info.reset(); updateLG(); U.uTime.value += dt; const c = this.cam; c.updateMatrixWorld();
    if (this.q.refl && this.reflOn !== false) this.renderReflection(); else U.uReflOn.value = 0;
    r.setRenderTarget(this.main); r.setClearColor(0x05070d, 1); r.clear(); r.render(this.scene, c);
    const T = this.main.texture; let dof = this.q.dof && f.aperture > .01;
    if (dof) { let p = this.pCoc.uniforms; p.px.value.set(1 / this.w, 1 / this.h); p.t.value = T; p.d.value = this.main.depthTexture; p.focus.value = f.focus; p.ap.value = f.aperture; p.near.value = c.near; p.far.value = c.far; this.blit(this.pCoc, this.coc); p = this.pBokeh.uniforms; p.t.value = this.coc.texture; p.px.value.set(1 / this.coc.width, 1 / this.coc.height); p.R.value = this.coc.height / 540 * 15; this.blit(this.pBokeh, this.bok); }
    const V = this.pVol.uniforms; V.fogK.value = f.fogK || 0; V.fogH.value = f.fogH || .1; if (f.fogC) V.fogC.value.copy(f.fogC); this.pOut.uniforms.fogOn.value = f.fogK > 0 ? 1 : 0; if (this.q.vol) { V.d.value = this.main.depthTexture; V.iVP.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).invert(); V.cam.value.setFromMatrixPosition(c.matrixWorld); V.kM.value = f.volMoon * LG.w.x; V.kL.value = f.volLamp; for (let i = 0; i < 8; i++) { const l = this.volLights[i]; if (l) { V.L.value[i].set(l.p.x, l.p.y, l.p.z, 1); V.LC.value[i].copy(l.c).multiplyScalar(l.k); } else V.LC.value[i].setRGB(0, 0, 0); }
      this.blit(this.pVol, this.vol0); this.pBlur.uniforms.t.value = this.vol0.texture; this.pBlur.uniforms.px.value.set(1.2 / this.vol0.width, 1.2 / this.vol0.height); this.blit(this.pBlur, this.vol1); }
    let src = T; this.bl.forEach((b, i) => { const p = this.pDown.uniforms; p.t.value = i ? this.bl[i - 1].texture : T; p.px.value.set(i ? 1 / this.bl[i - 1].width : 1 / this.w, i ? 1 / this.bl[i - 1].height : 1 / this.h); p.first.value = i ? 0 : 1; this.blit(this.pDown, b); });
    for (let i = this.bl.length - 1; i > 0; i--) { const p = this.pUp.uniforms; p.t.value = this.bl[i].texture; p.px.value.set(1 / this.bl[i].width, 1 / this.bl[i].height); p.k.value = 1.0; this.blit(this.pUp, this.bl[i - 1]); }
    const o = this.pOut.uniforms; o.t.value = T; o.b.value = this.bl[0].texture; o.dof.value = this.bok.texture; o.vol.value = this.vol1.texture; o.kb.value = f.bloom; o.ex.value = f.exposure; o.vig.value = f.vignette; o.sat.value = f.sat; o.fade.value = f.fade; o.flash.value = f.flash; o.ca.value = f.ca; o.dofOn.value = dof ? 1 : 0; o.warm.value = f.warmth; o.con.value = f.contrast; o.asp.value = c.aspect; o.tint.value.copy(f.tint); o.px.value.set(1 / this.w, 1 / this.h);
    this.blit(this.pOut, null); 
  }
}
