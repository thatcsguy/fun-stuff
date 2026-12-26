// Shared GLSL and the uniforms every lit surface, the sky, the dust and the volumetric pass read from.
import * as THREE from 'three';
import { now } from './slice.js';

export const MAX_WHALE = 9;
export const G = {
  uTime: { value: 0 },
  // where things are
  uDome: { value: new THREE.Vector4(0, 6, 0, 12) },          // xyz centre, w radius
  uOutDir: { value: new THREE.Vector3(1, 0, 0) },            // horizontal, hall centre -> balcony
  uCorr: { value: new THREE.Vector4(-1, 0, 0, 3) },          // xyz horizontal, hall centre -> corridor; w ceiling height of the corridor
  // ambient strength in corridor / hall / outside, and a coloured fill for the hall
  uAmb: { value: new THREE.Vector3(0.02, 0.03, 0.5) },
  uHallFill: { value: new THREE.Color(0, 0, 0) },
  // projector
  uProjPos: { value: new THREE.Vector3(0, 8, 0) },
  uProjOn: { value: new THREE.Vector3(0, 0, 0) },            // stars, whales, beams
  uStarRot: { value: new THREE.Matrix3() },
  uStarMap: { value: null },
  uBeamMap: { value: null },
  uFigMap: { value: null },
  uWhaleMap: { value: null },
  uWhaleC: { value: Array.from({ length: MAX_WHALE }, () => new THREE.Vector4(0, 1, 0, .5)) },  // direction, length in radians
  uWhaleF: { value: Array.from({ length: MAX_WHALE }, () => new THREE.Vector4(1, 0, 0, 0)) },   // heading, swim phase
  uWhaleD: { value: Array.from({ length: MAX_WHALE }, () => new THREE.Vector4(0, 0, 1, 0)) },   // back, strength
  // air
  uHaze: { value: new THREE.Vector4(0.0022, 0.02, 0, 1) },   // density, height falloff, base height, amount
  uHazeCol: { value: new THREE.Color(0.038, 0.057, 0.080) },
  uZenCol: { value: new THREE.Color(0.010, 0.016, 0.027) },
  uStorm: { value: new THREE.Vector3(1, 0.05, 0) },          // direction of the storm tower
  uFlash: { value: new THREE.Vector4(1, 0.1, 0, 0) },        // direction, strength
  // the picture used for reflections (js/envmap.js): where it was taken, and the box of things round it. w 0: none, reflections are read as if infinitely far away
  uProbeP: { value: new THREE.Vector4(0, 0, 0, 0) }, uProbeA: { value: new THREE.Vector3() }, uProbeB: { value: new THREE.Vector3() },
  uNoise: { value: null },
  uNoise3: { value: null },
};

export const REGION = /* glsl */`
uniform vec4 uDome; uniform vec3 uOutDir; uniform vec4 uCorr;
// x corridor, y hall, z outside
vec3 regionOf(vec3 P, vec3 N, float vista){
  if (vista > .5) return vec3(0., 0., 1.);
  vec3 q = P - uDome.xyz; float h = length(q.xz);
  float d = q.y > 0. ? length(q) : h;
  float outward = dot(N, normalize(vec3(q.x, max(q.y, 0.), q.z) + 1e-4));
  float hall = 1. - smoothstep(uDome.w + .75, uDome.w + 1.3, d);
  hall *= 1. - smoothstep(.2, .6, outward) * smoothstep(uDome.w - .3, uDome.w + .05, d);
  float corr = smoothstep(uCorr.w + .6, uCorr.w, P.y) * smoothstep(-.35, .05, dot(q.xz / max(h, .01), uCorr.xz));
  corr *= 1. - hall;
  return vec3(corr, hall, max(0., 1. - hall - corr));
}
float inHall(vec3 P){
  vec3 q = P - uDome.xyz; float d = q.y > 0. ? length(q) : length(q.xz);
  return 1. - smoothstep(uDome.w + .3, uDome.w + 1.1, d);
}
`;

export const PROJ = /* glsl */`
uniform vec3 uProjPos, uProjOn; uniform mat3 uStarRot; uniform samplerCube uStarMap; uniform sampler2D uFigMap;
const vec3 STAR_COOL = vec3(.55,.75,1.), STAR_WARM = vec3(1.,.72,.38);
vec3 figCoord(vec3 d){ float r = acos(clamp(d.y, -1., 1.)) / 2.1; vec2 a = normalize(d.xz + vec2(1e-5)); return vec3(.5 + .5 * r * a, r); }
`;
// fragment shaders only
// a small lamp reaches 8 m or so. Beyond that its light is exactly nothing, so do not work it out: the picture is the same
for (const l of ['pointShadowMap', 'spotShadowMap']) { const C = THREE.ShaderChunk, a = C.lights_fragment_begin.indexOf(l), b = C.lights_fragment_begin.indexOf('RE_Direct( directLight', a); if (a > 0 && b > 0) C.lights_fragment_begin = C.lights_fragment_begin.slice(0, b) + 'if ( directLight.visible ) ' + C.lights_fragment_begin.slice(b); }
// on low: no fine relief beyond 14 m, where it can hardly be seen
THREE.ShaderChunk.normal_fragment_maps = THREE.ShaderChunk.normal_fragment_maps.replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', '#ifdef NEAR_RELIEF\nvec3 mapN = vec3(0., 0., 1.); { vec2 a_ = dFdx(vNormalMapUv), b_ = dFdy(vNormalMapUv); if (vViewPosition.z < 14.) mapN = mix(textureGrad(normalMap, vNormalMapUv, a_, b_).xyz * 2. - 1., mapN, smoothstep(9., 14., vViewPosition.z)); }\n#else\nvec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;\n#endif');
export const OPT = { stars: true, plain: false };                         // off in zones with no projector: a shorter shader and four textures fewer
const NO_STARS = 'vec3 starLight(vec3 P){ return vec3(0.); }\n', STARLIGHT = /* glsl */`
uniform sampler2D uWhaleMap; uniform samplerCube uBeamMap; uniform vec4 uWhaleC[${MAX_WHALE}], uWhaleF[${MAX_WHALE}], uWhaleD[${MAX_WHALE}];
vec3 whales(vec3 dir){
  vec3 gx = dFdx(dir), gy = dFdy(dir), c = vec3(0.);
  for (int i = 0; i < ${MAX_WHALE}; i++) {
    vec4 C = uWhaleC[i]; float z = dot(dir, C.xyz); if (uWhaleD[i].w < .004 || z < cos(C.w * .78)) continue;
    vec3 F = uWhaleF[i].xyz, D = uWhaleD[i].xyz; float k = 1. / (z * C.w), ph = uWhaleF[i].w;
    vec2 q = vec2(.5 - dot(dir, F) * k, dot(dir, D) * k - .02); float a = .008 + .055 * q.x * q.x; q.y -= a * sin(q.x * 4.2 - ph); q.y += q.y < -.10 && q.x < .6 ? .05 * sin(ph * .7) * (q.y + .10) : 0.;
    vec2 s = 1. / vec2(1.4, .7); vec2 uv = (q + vec2(.13, .42)) * s; if (any(greaterThan(abs(uv - .5), vec2(.5)))) continue;
    vec2 t = textureGrad(uWhaleMap, uv, vec2(-dot(gx, F), dot(gx, D)) * k * s, vec2(-dot(gy, F), dot(gy, D)) * k * s).rg;
    c += (t.x * vec3(.34, .86, 1.45) + t.y * vec3(1.5, 1.6, 1.7)) * uWhaleD[i].w;
  }
  return c;
}
vec3 starLight(vec3 P){
  vec3 v = P - uProjPos; float d = length(v); vec3 dir = v / max(d, 1e-3);
  if (uProjOn.x + uProjOn.y < .001) return vec3(0.);
  float fall = min(pow(uDome.w / max(d, 1.), 1.3), 5.) * smoothstep(-.96, -.3, dir.y) * smoothstep(.9, 2.2, d);
  vec2 s = texture(uStarMap, uStarRot * dir).rg, b_ = texture(uBeamMap, uStarRot * dir).rg;
  vec3 c = (s.x * STAR_WARM + s.y * STAR_COOL) * uProjOn.x * mix(.45, 1., smoothstep(-.25, .05, dir.y));
  vec3 f = figCoord(dir);
  if (f.z < 1.) { vec4 g = texture(uFigMap, f.xy); c += g.g * vec3(.09,.24,.60) * uProjOn.y * smoothstep(-.35, .12, dir.y); }
  c += whales(dir) * uProjOn.y;
  c += vec3(.009, .040, .118) * smoothstep(-.30, .30, dir.y) * uProjOn.x + (b_.x * STAR_WARM + b_.y * STAR_COOL) * .10 * uProjOn.z;
  return c * fall;
}
`;

export const HAZE = /* glsl */`
uniform vec4 uHaze; uniform vec3 uHazeCol, uZenCol, uStorm; uniform vec4 uFlash;
vec3 hazeColor(vec3 d){
  float up = clamp(d.y, -1., 1.);
  vec3 c = mix(uHazeCol, uZenCol, smoothstep(0., .5, abs(up)));
  float s = max(0., dot(normalize(d + vec3(0.,1e-4,0.)), normalize(uStorm)));
  c += uHazeCol * vec3(.8,.95,1.15) * (.9 * pow(s, 14.) + .25 * pow(s, 3.)) * exp(-abs(up - uStorm.y) * 5.);
  float f = max(0., dot(d, normalize(uFlash.xyz)));
  c += vec3(.55,.66,1.) * uFlash.w * (.30 * pow(f, 40.) + .05 * pow(f, 6.) + .006);
  return c;
}
float hazeAmount(vec3 cam, vec3 P){
  vec3 v = P - cam; float d = length(v), b = uHaze.y;
  float y0 = max(cam.y - uHaze.z, -200.), dy = v.y;
  float k = abs(b * dy) > 1e-3 ? (1. - exp(-clamp(b * dy, -30., 30.))) / (b * dy) : 1.;
  float od = uHaze.x * d * exp(-clamp(b * y0, -4., 30.)) * clamp(k, 0., 60.);
  return (1. - exp(-od)) * uHaze.w;
}
`;

const PROBE = /* glsl */`
uniform vec4 uProbeP; uniform vec3 uProbeA, uProbeB;
vec3 probeDir(vec3 r){ if (uProbeP.w < .5 || uVista > .5) return r; vec3 p = clamp(vWP, uProbeA + .05, uProbeB - .05), i = 1. / (r + step(abs(r), vec3(1e-4)) * 1e-4), t = max((uProbeA - p) * i, (uProbeB - p) * i); return p - uProbeP.xyz + r * max(0., min(min(t.x, t.y), t.z)); }
`;
const PHYS_ENV = THREE.ShaderChunk.envmap_physical_pars_fragment.replace('envMapRotation * reflectVec', 'envMapRotation * probeDir(reflectVec)');

export const HASH = /* glsl */`
float h11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 h33(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056,.00583715)))); }
`;

// Adds to any MeshStandard/Physical material: region-aware ambient, the star projection, and aerial haze.
export function patch(mat, o = {}) {
  if (mat.userData.patched) return mat;
  mat.userData.patched = true;
  const own = { uAmbSelf: { value: o.ambSelf || 0 }, uVista: { value: o.vista ? 1 : 0 }, ...(o.uniforms || {}) };
  mat.userData.u = own;
  mat.onBeforeCompile = (s) => {
    for (const k in G) s.uniforms[k] = G[k];
    for (const k in own) s.uniforms[k] = own[k];
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP;\n${o.vertPars || ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${o.vertNormal || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vertMain || ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 w_ = vec4(transformed, 1.);
        #ifdef USE_BATCHING
          w_ = batchingMatrix * w_;
        #endif
        #ifdef USE_INSTANCING
          w_ = instanceMatrix * w_;
        #endif
        vWP = (modelMatrix * w_).xyz; }`);
    s.fragmentShader = (OPT.plain ? '#define NEAR_RELIEF\n' : '') + s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP; uniform vec3 uAmb, uHallFill; uniform float uAmbSelf, uVista, uTime;\n${REGION}${PROJ}${OPT.stars ? STARLIGHT : NO_STARS}${HAZE}${PROBE}${o.fragPars || ''}`)
      .replace('#include <envmap_physical_pars_fragment>', PHYS_ENV)
      .replace('#include <map_fragment>', `${o.fragDiscard || ''}\n#include <map_fragment>\n${o.fragColor || ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.fragEmissive || ''}`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        vec3 wN_ = normalize((vec4(normal, 0.) * viewMatrix).xyz);
        vec3 rg_ = regionOf(vWP, wN_, uVista);
        float ak_ = max(dot(rg_, uAmb), uAmbSelf);
        irradiance *= ak_; radiance *= ak_;
        radiance *= mix(1., max(1., .95 / max(ak_, .05)), uProbeP.w * (1. - material.roughness)); // a real picture is already as dark as the place
        #ifdef USE_CLEARCOAT
          clearcoatRadiance *= ak_;
        #endif
        irradiance += uHallFill * rg_.y * (.65 + .35 * wN_.y) * mix(.6, 2.6, smoothstep(-1., 7., vWP.y - uDome.y));
        irradiance += vec3(.55,.66,1.) * uFlash.w * rg_.z * (.35 + .65 * max(0., dot(wN_, normalize(uFlash.xyz + vec3(0.,.35,0.))))) * mix(.10, .035, uVista);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        if (rg_.y > .01 && uProjOn.x + uProjOn.y > .001) {
          vec3 pd_ = uProjPos - vWP; float pl_ = length(pd_);
          float nl_ = max(0., dot(wN_, pd_ / pl_));
          float sh_ = 1.;
          #if defined(USE_SHADOWMAP) && NUM_POINT_LIGHT_SHADOWS > 0
            sh_ = receiveShadow ? getPointShadow(pointShadowMap[0], pointLightShadows[0].shadowMapSize, 1., pointLightShadows[0].shadowBias, pointLightShadows[0].shadowRadius, vPointShadowCoord[0], pointLightShadows[0].shadowCameraNear, pointLightShadows[0].shadowCameraFar) : 1.;
          #endif
          vec3 st_ = starLight(vWP) * rg_.y * sh_ * smoothstep(0., .35, nl_);
          reflectedLight.directDiffuse += st_ * (material.diffuseColor * .6 + .16);
          reflectedLight.directSpecular += st_ * material.specularColorBlended * .35 * (1. - material.roughness);
        }`)
      .replace('#include <opaque_fragment>', `${o.fragOut || ''}
        outgoingLight = mix(outgoingLight, hazeColor(normalize(vWP - cameraPosition)), hazeAmount(cameraPosition, vWP) * max(rg_.z, uVista));
        #include <opaque_fragment>`);
  };
  const key = o.key || 'base';
  mat.customProgramCacheKey = () => (OPT.stars ? 'hatch-' : 'plain-') + (OPT.plain ? 'near-' : '') + key;
  return mat;
}

// Tileable noise. RGBA = soft fbm, second fbm, billowy fbm, white.
export const makeNoise2D = (n) => now(noise2DS(n)), makeNoise3D = (n) => now(noise3DS(n));
export function* noise2DS(n = 512) {
  const rnd = mulberry(7), lat = (p, q) => { const a = new Float32Array(p * p); for (let i = 0; i < a.length; i++) a[i] = q(); return a; };
  const out = new Uint8Array(n * n * 4), acc = [new Float32Array(n * n), new Float32Array(n * n), new Float32Array(n * n)];
  for (let c = 0; c < 3; c++) {
    let amp = 0.5;
    for (let o = 0; o < 7; o++) {
      const p = 4 << o; if (p > n) break;
      const L = lat(p, rnd);
      for (let y = 0; y < n; y++) {
        if ((y & 63) === 0) yield; const fy = y / n * p, y0 = fy | 0, ty = sm(fy - y0), y1 = (y0 + 1) % p;
        for (let x = 0; x < n; x++) {
          const fx = x / n * p, x0 = fx | 0, tx = sm(fx - x0), x1 = (x0 + 1) % p;
          const a = L[y0 * p + x0], b = L[y0 * p + x1], d = L[y1 * p + x0], e = L[y1 * p + x1];
          let v = (a + (b - a) * tx) + ((d + (e - d) * tx) - (a + (b - a) * tx)) * ty;
          if (c === 2) v = 1 - Math.abs(v * 2 - 1);
          acc[c][y * n + x] += v * amp;
        }
      }
      amp *= 0.5;
    }
  }
  for (let c = 0; c < 3; c++) {
    yield; let lo = 1e9, hi = -1e9; for (const v of acc[c]) { if (v < lo) lo = v; if (v > hi) hi = v; }
    for (let i = 0; i < n * n; i++) out[i * 4 + c] = 255 * (acc[c][i] - lo) / (hi - lo);
  }
  for (let i = 0; i < n * n; i++) out[i * 4 + 3] = rnd() * 255;
  const t = new THREE.DataTexture(out, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
export function* noise3DS(n = 48) {
  const rnd = mulberry(11), out = new Uint8Array(n * n * n), acc = new Float32Array(n * n * n);
  let amp = 0.6;
  for (const p of [6, 12, 24]) {
    const L = new Float32Array(p * p * p); for (let i = 0; i < L.length; i++) L[i] = rnd();
    const g = (x, y, z) => L[((z % p) * p + (y % p)) * p + (x % p)];
    for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
      if (x === 0 && (y & 7) === 0) yield;
      const fx = x / n * p, fy = y / n * p, fz = z / n * p, a = fx | 0, b = fy | 0, c = fz | 0, tx = sm(fx - a), ty = sm(fy - b), tz = sm(fz - c);
      const l = (u, v, t) => u + (v - u) * t;
      acc[i] += amp * l(l(l(g(a, b, c), g(a + 1, b, c), tx), l(g(a, b + 1, c), g(a + 1, b + 1, c), tx), ty),
        l(l(g(a, b, c + 1), g(a + 1, b, c + 1), tx), l(g(a, b + 1, c + 1), g(a + 1, b + 1, c + 1), tx), ty), tz);
    }
    amp *= 0.45;
  }
  let lo = 1e9, hi = -1e9; for (const v of acc) { if (v < lo) lo = v; if (v > hi) hi = v; }
  for (let i = 0; i < out.length; i++) out[i] = 255 * (acc[i] - lo) / (hi - lo);
  const t = new THREE.Data3DTexture(out, n, n, n);
  t.format = THREE.RedFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter;
  t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
const sm = (t) => t * t * (3 - 2 * t);
export function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const angDelta = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
