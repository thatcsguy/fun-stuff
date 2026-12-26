// The storm and the cloud sea: one raymarched cloud deck (y 260 to 420) that works from below, inside and above.
// It hooks into Stage without editing it: attach() wraps stage.pass, and after the scene has been combined it
// marches the clouds at reduced resolution, accumulates them over time, and lays them over the picture at full
// resolution. Things that glow in the air (rain, bolts, the beam) live in storm.fx and are drawn after the clouds.
import * as THREE from 'three';
import { G, HASH, clamp, smooth } from './glsl.js';

export const BASE = 260, TOP = 420;
const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

export const TIERS = {
  low: { div: 3.4, divC: 2.8, steps: 40, sun: 2, noise: 64, fine: 1, near: 1, ridges: 6, scud: 5, puff: 2, veils: 5, rain: 1800, motes: 700, rays: 6, keep: .86, far: 3200 },
  med: { div: 2.8, divC: 2.55, steps: 52, sun: 3, noise: 96, fine: 1, near: 2, scud: 7, puff: 3, veils: 9, rain: 4500, motes: 1600, rays: 10, keep: .86, far: 4200 },
  high: { div: 2, divC: 1.8, steps: 100, sun: 5, noise: 128, fine: 2, near: 2, scud: 10, puff: 4, veils: 13, rain: 9000, motes: 3200, rays: 16, keep: .86, far: 6000 },
};
export function tierName(q, fallback = 'high') {
  if (typeof q === 'string') return TIERS[q] ? q : fallback;
  if (q && typeof q === 'object') { if (TIERS[q.name]) return q.name; if (q.steps) return q.steps <= 14 ? 'low' : q.steps <= 22 ? 'med' : 'high'; }
  return fallback;
}

// ---------------------------------------------------------------- tileable cloud noise, made on the GPU
// R billows (soft), G fine cauliflower, B large cauliflower, A smooth
const NOISE_FS = /* glsl */`precision highp float; precision highp int; varying vec2 vUv; uniform float uZ;
uvec3 pcg(uvec3 v){ v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 hash(vec3 c, float n){ c = mod(c, n); return vec3(pcg(uvec3(c) + uvec3(uint(n) * 7u))) / 4294967295.; }
float worley(vec3 p, float n){ p *= n; vec3 i = floor(p), f = p - i; float d = 9.; for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec3 o = vec3(x, y, z), q = o + hash(i + o, n) - f; d = min(d, dot(q, q)); } return 1. - sqrt(d); }
float grad(vec3 p, float n){ p *= n; vec3 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6. - 15.) + 10.); float r = 0.;
  for (int k = 0; k < 8; k++) { vec3 o = vec3(k & 1, (k >> 1) & 1, (k >> 2) & 1), g = hash(i + o, n) * 2. - 1.; vec3 w = mix(1. - u, u, o); r += dot(g, f - o) * w.x * w.y * w.z; } return r; }
float wf(vec3 p, float n){ return worley(p, n) * .6 + worley(p, n * 2.) * .27 + worley(p, n * 4.) * .13; }
float gf(vec3 p, float n){ return (grad(p, n) + grad(p, n * 2.) * .5 + grad(p, n * 4.) * .25) * .62 + .5; }
float re(float x, float a, float b){ return clamp((x - a) / (b - a), 0., 1.); }
void main(){ vec3 p = vec3(vUv, uZ); float w4 = wf(p, 4.), g = gf(p, 3.);
  gl_FragColor = vec4(re(g + (w4 - .45) * .75, .12, .88), re(wf(p, 6.), .15, .78), re(wf(p + .37, 3.), .15, .78), re(gf(p + .61, 4.), .1, .9)); }`;

export function makeCloudNoise(renderer, n) {
  const rt = new THREE.WebGL3DRenderTarget(n, n, n, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
  const t = rt.texture; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: NOISE_FS, uniforms: { uZ: { value: 0 } }, depthTest: false, depthWrite: false });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), s = new THREE.Scene(), c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); q.frustumCulled = false; s.add(q);
  const was = renderer.getRenderTarget();
  for (let z = 0; z < n; z++) { m.uniforms.uZ.value = (z + .5) / n; renderer.setRenderTarget(rt, z); renderer.render(s, c); }
  renderer.setRenderTarget(was); m.dispose(); q.geometry.dispose(); return rt;
}

// ---------------------------------------------------------------- the shape of the clouds
// s is metres inside the cloud (negative: metres of clear air), which lets the march leap over empty space.
export const SHAPE = /* glsl */`
uniform highp sampler3D uCN; uniform sampler2D uNoise; uniform float uTime, uSpin, uCoarse; uniform vec3 uCam;
uniform vec4 uShape, uBurn, uHole, uPlume; uniform vec2 uHoleC;
const float BASE = ${BASE}., TOP = ${TOP}., SOFT = 8.;
vec2 rot2(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
float seg(vec3 P, vec3 a, vec3 b){ vec3 d = b - a, v = P - a; return length(v - d * clamp(dot(v, d) / max(dot(d, d), 1e-3), 0., 1.)); }
float topY; // height of the cloud top above the last sample
float cloudS(vec3 P, float t, int lod){
  vec3 P0 = P; P.xz -= uHoleC; float r = length(P.xz); vec2 q = rot2(P.xz, uSpin + 1.7 * exp(-r / 240.)); vec3 Q = vec3(q.x, P.y, q.y);
  vec2 w2 = textureLod(uNoise, q / 5200. + .17, 0.).rg, w3 = textureLod(uNoise, q.yx / 1500. + .43, 0.).rg;
  float far = smoothstep(260., 1500., r); topY = TOP + ((w2.x - .5) * 150. + (w3.x - .5) * 70.) * uShape.y * mix(.25, 1., far) + smoothstep(.60, .86, w2.y) * 420. * uShape.z * smoothstep(1100., 2600., r);
  vec4 big = textureLod(uCN, Q / 430., 0.); float b2 = textureLod(uCN, Q.zxy / 1190. + .3, 0.).b - .5;
  float s = min(P.y - BASE, topY - P.y) + (big.b - .5) * (62. - 34. * uCoarse * smoothstep(500., 1300., t)) * mix(1., 1.25, uShape.y) + b2 * 60.;
  if (uHole.x > .1) { float h = clamp((P.y - BASE) / 160., 0., 1.4); float hr = r - uHole.x * (1. + uHole.y * h * h); s = min(s, uHole.z > 1. ? max(hr, P.y - uHole.z) : hr); }
  if (uPlume.w > .001) { float d = length(vec2(r - uPlume.x, (P.y - uPlume.y) * .62)) ; s = max(s, uPlume.z - d); }
  if (uBurn.w > .1) s = min(s, min(length(P0 - uBurn.xyz) - uBurn.w, seg(P0, uCam, uBurn.xyz) - 7. - 15. * uShape.y));
  if (s < -26.) return s + 13.;
  float ft = smoothstep(500., 2400., t); vec4 md = textureLod(uCN, Q / mix(148., 210., step(1500., t)) + vec3(0., -uTime * .004, 0.), 0.); float mid = mix(md.g, md.b, ft) - .5; s += mid * mix(34., 25., ft) * (1. - uCoarse * smoothstep(380., 1100., t));
  float sm = 0.;
  if (lod > 0 && t < 900.) { sm = (textureLod(uCN, Q / 41. + vec3(0., -uTime * .012, 0.), 0.).g - .5) * (1. - smoothstep(350., 900., t)); s += sm * 13.; }
  if (lod > 1 && t < 170.) s += (textureLod(uCN, Q / 12.5 + vec3(uTime * .02), 0.).g - .5) * 5.6 * (1. - smoothstep(70., 170., t));
  return s;
}
`;

// The storm the climb goes through. It is far taller than the cloud sea it ends in (the white-out at the break hides
// the change): a floor of cloud, thunderheads standing on it in rows either side of a winding canyon, a roof, and at
// the canyon's end a wall with a shaft up through it. X runs along the canyon, W across it. js/flight.js flies the
// same curves, so keep canyonW, shaftX and shaftW the same in both.
export const FLOOR = 218, DECK = 286, YS = 620, YT = 1240;
export const canyonW = (x) => (40 * Math.sin((x - 300) * .0118) + 11 * Math.sin(x * .031)) * smooth(180, 420, x);
export const shaftX = (y) => 1050 + 160 * (1 - Math.exp(-(y - YS) / 140)), shaftW = (y) => canyonW(shaftX(y)) + 13 * Math.sin((y - YS) * .026);
export const STORM = /* glsl */`
uniform highp sampler3D uCN; uniform sampler2D uNoise; uniform float uTime; uniform vec3 uCam;
uniform vec4 uSt, uSt2, uBurn; uniform vec4 uGateC[2], uGateN[2], uGateA[2];
const float SOFT = 2.4;
float crz; // 0 in the creases between billows, 1 on their crowns, at the last sample
float hs(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
float smx(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return max(a, b) + h * h * k * .25; }
float canyonW(float x){ return (40. * sin((x - 300.) * .0118) + 11. * sin(x * .031)) * smoothstep(180., 420., x); }
float seg(vec3 P, vec3 a, vec3 b){ vec3 d = b - a, v = P - a; return length(v - d * clamp(dot(v, d) / max(dot(d, d), 1e-3), 0., 1.)); }
float tower(vec2 q, float y, float i, float j, float sd, float off, float LX){ // one thunderhead: a stack of swellings under a domed crown
  float h = i * 7.31 + j * 31.7 + sd * 13.3, a = hs(h), b = hs(h + 1.7), c = hs(h + 3.1), d = hs(h + 5.9); vec2 o = vec2((i + (a - .5) * .34) * LX + off, 126. + j * 184. + (d - .5) * 36.);
  float R = 60. + 30. * c + j * 14., top = 400. + b * 330. + j * 70., yy = y - top + R; float rr = length(q - o); R *= .84 + .16 * sin(y * .052 + a * 6.28) + .22 * exp(-max(y - 280., 0.) / 46.) + .16 * smoothstep(top - 190., top - 60., y);
  return R - (yy > 0. ? length(vec2(rr, yy * .92)) : rr); }
float cloudS(vec3 P, float t, int lod){
  vec2 q = P.xz - uSt.xy; float X = dot(q, uSt.zw), W = dot(q, vec2(-uSt.w, uSt.z)), y = P.y, w = W - canyonW(min(X, 1230.)), aw = abs(w), sd = w < 0. ? -1. : 1.; crz = .5;
  vec4 big = textureLod(uCN, P / 610. + .13, 0.);
  float s = min(y - 218., 286. - y) + (big.b - .5) * 54.;
  if (y > 196.) {
    float j = clamp(floor((aw - 34.) / 184.), 0., 3.), LX = 158. + j * 22., off = hs(j * 3.7 + sd) * LX, f = (X - off) / LX, i = floor(f + .5), c = tower(vec2(X, aw), y, i, j, sd, off, LX), c2 = tower(vec2(X, aw), y, i + (f > i ? 1. : -1.), j, sd, off, LX);
    c = smx(c, c2, 24.) + (big.r - .5) * 30.; float edge = min(aw - 34. - j * 184., 184. * (j + 1.) + 34. - aw); if (j < .5) edge = 218. - aw; c = max(c, -edge - 26.); // never leap past the edge of what was looked at
    s = smx(s, c, 30.); s = smx(s, y - 880. + (big.b - .5) * 150., 50.); s = smx(s, X - 1010. + max(y - 560., 0.) * .16 + (big.r - .5) * 60., 34.);
    float Wm = 33. + 11. * sin(X * .021 + 1.); s = min(s, max(max(aw - Wm, 292. - y), X - 1075.));
    if (y > 560.) { float e = 1. - exp(-(y - 620.) / 140.), Xc = 1050. + 160. * e, Wc = canyonW(Xc) + 13. * sin((y - 620.) * .026); s = min(s, max(length(vec2(X - Xc, W - Wc)) - uSt2.y, max(y - uSt2.x, 604. - y))); }
  }
  if (uBurn.w > .1) s = min(s, min(length(P - uBurn.xyz) - uBurn.w, seg(P, uCam, uBurn.xyz) - 6.5));
  float gs = -99.; for (int i = 0; i < 2; i++) if (uGateC[i].w > .01) { vec3 v = P - uGateC[i].xyz; gs = max(gs, min(uGateN[i].w - abs(dot(v, uGateN[i].xyz)), 50. - length(v))); }
  if (max(s, gs) < -46.) return max(s, gs) + 30.;
  vec4 md = textureLod(uCN, P / 164. + vec3(0., -uTime * .006, 0.), 0.); float lump = (md.b - .5) * 38. + (md.g - .5) * 14.; crz = md.b * .6 + md.g * .4; s += lump;
  float sm = 0.;
  if (lod > 0 && t < 560.) { float g = textureLod(uCN, P / 43. + vec3(0., -uTime * .016, 0.), 0.).g - .5; sm = g * (1. - smoothstep(110., 560., t)); s += sm * 11.; crz += sm * .8; }
  if (lod > 1 && t < 150.) { float g = textureLod(uCN, P / 13.5 + vec3(uTime * .02), 0.).g - .5; g *= 1. - smoothstep(45., 130., t); s += g * 5.; crz += g * .5; if (t < 40.) { g = (textureLod(uCN, P / 4.7 + vec3(uTime * .03), 0.).g - .5) * (1. - smoothstep(14., 40., t)); s += g * 1.7; crz += g * .4; } }
  for (int i = 0; i < 2; i++) if (uGateC[i].w > .01) { vec3 v = P - uGateC[i].xyz; float n = abs(dot(v, uGateN[i].xyz)); vec3 a = P - uGateA[i].xyz; a -= uGateN[i].xyz * dot(a, uGateN[i].xyz);
    float g = min(min(uGateN[i].w - n, length(a) - uGateA[i].w + lump * .22), 46. - length(v)) + lump * .30 + sm * 9.; s = max(s, g - (1. - uGateC[i].w) * 60.); }
  if (uBurn.w > .1) s = min(s, min(length(P - uBurn.xyz) - uBurn.w, seg(P, uCam, uBurn.xyz) - 9.) + (crz - .5) * 5.); // the whale's own warmth keeps the way to it clear
  return s;
}
`;

// Light in the storm, light above it, and the air between.
export const LIGHT = /* glsl */`
uniform vec3 uSun, uSunCol, uAmbLo, uAmbHi, uAirLo, uAirSun; uniform float uDay, uFog, uFogDay, uLeak, uCamAbove;
uniform vec4 uFl[3], uFlC[3], uFlD[3]; uniform vec4 uWh, uWhC, uWk; uniform vec4 uBeam; uniform float uTear;
const vec3 LEAK = vec3(1., .86, .70);
float hg(float c, float g){ return (1. - g * g) / pow(1. + g * g - 2. * g * c, 1.5) * .0796; }
vec3 skyDay(vec3 d){
  float y = max(d.y, 0.), c = max(dot(d, uSun), 0.), az = max(dot(normalize(d.xz + 1e-5), normalize(uSun.xz)), 0.);
  vec3 top = vec3(.026, .072, .215), mid = vec3(.115, .205, .41), hor = mix(vec3(.30, .30, .46), vec3(1.75, .74, .28), pow(az, 4.));
  vec3 s = mix(hor, mid, 1. - exp(-y * 6.5)); s = mix(s, top, 1. - exp(-y * 2.1)); s += vec3(1.7, .78, .30) * pow(c, 24.) * .55 * exp(-y * 3.) + vec3(2.2, 1.25, .6) * pow(c, 260.) * .9;
  return s; }
vec3 airDay(vec3 d){ return mix(vec3(.10, .13, .23), mix(skyDay(vec3(d.x, .02, d.z)), vec3(.20, .25, .43), .30), smoothstep(.15, .85, length(d.xz))); } // straight down there is no towards or away from the sun
vec3 airLow(vec3 d){
  vec3 c = uAirLo * mix(.55, 1.35, smoothstep(-.3, .55, d.y));
  for (int k = 0; k < 3; k++) if (uFlC[k].w > .001) { vec3 L = uFl[k].xyz - uCam; float D = length(L); c += uFlC[k].rgb * uFlC[k].w * (.0016 + .012 * pow(max(dot(L / D, d), 0.), 10.)) * exp(-D * .0022); }
  c += LEAK * uLeak * (.0006 + .0034 * uTear + (.10 + 1.2 * uTear) * pow(max(d.y, 0.), 26.)); return c; }
`;

const DEPTHS = /* glsl */`
uniform sampler2D tDepth; uniform mat4 uInvProj, uCamW; uniform float uRev, uFar;
vec3 viewRay(vec2 uv){ vec4 p = uInvProj * vec4(uv * 2. - 1., uRev > .5 ? .5 : 0., 1.); return p.xyz / p.w; }
float distAt(vec2 uv, vec3 v){ float z = textureLod(tDepth, uv, 0.).r; if (uRev > .5 ? z < 1e-7 : z > .9999999) return 1e6; vec4 p = uInvProj * vec4(uv * 2. - 1., uRev > .5 ? z : z * 2. - 1., 1.); return length(p.xyz / p.w); }
`;

export class Storm {
  constructor(stage, quality) {
    this.stage = stage; this.tier = tierName(quality); const T = this.T = TIERS[this.tier]; this.r = stage.renderer;
    this.noise = makeCloudNoise(this.r, T.noise); this.noise.texture.minFilter = THREE.LinearFilter;
    const V3 = (x = 0, y = 0, z = 0) => ({ value: new THREE.Vector3(x, y, z) }), V4 = (x = 0, y = 0, z = 0, w = 0) => ({ value: new THREE.Vector4(x, y, z, w) }), F = (v = 0) => ({ value: v }), A = (n) => ({ value: Array.from({ length: n }, () => new THREE.Vector4()) });
    const u = this.u = {
      uCN: { value: this.noise.texture }, uNoise: G.uNoise, uTime: G.uTime, uCam: stage.depthU.uCam, uSpin: F(0),
      uSt: V4(0, 0, 1, 0), uSt2: V4(1e4, 30, 0, 0), uKey: V3(.3, .4, .5), uKeyD: { value: new THREE.Vector3(.2, .8, .4).normalize() }, uLeakP: V3(0, 430, 0), uShape: V4(0, 1, 1, 0), uBurn: V4(), uHole: V4(0, .5, 0, 0), uHoleC: { value: new THREE.Vector2() }, uPlume: V4(), uGateC: A(2), uGateN: A(2), uGateA: A(2),
      uSun: { value: new THREE.Vector3(1, .10, .22).normalize() }, uSunCol: V3(6.6, 2.95, 1.02), uAmbLo: V3(.078, .092, .115), uAmbHi: V3(.080, .122, .262), uAirLo: V3(.026, .034, .045), uAirSun: V3(), uDay: F(0), uFog: F(.0035), uFogDay: F(.00007), uLeak: F(0), uCamAbove: F(0),
      uFl: A(3), uFlC: A(3), uFlD: A(3), uZap: F(0), uTear: F(0), uWk: V4(1, 0, 0, 0), uReach: F(3.9), uCoarse: F(T.ridges ? .86 : 0), /* the low tier's long steps cannot catch small puffs far off: they would speckle, so they are smoothed away */ uHard: F(0), uMist: F(0), uFoot: V4(), uWh: V4(), uWhC: V4(1, .62, .28, 0), uBeam: V4(0, 420, 64, 0),
      uHaloK: F(1), uSplit: F(40), uFrame: F(0), uFlash: G.uFlash, uWhite: F(0), uSeaOn: F(1), uSeaY: F(0),
      ...Object.fromEntries(['tDepth', 'uInvProj', 'uCamW', 'uRev', 'uFar'].map((k) => [k, stage.depthU[k]])),
    };
    this.fx = new THREE.Scene(); this.lite = false; this.on = true; this.climb = false; this.w = this.h = 0; this.hist = 0; this.ok = false; this.lights = []; this.exclude = null;
    this.make();
  }

  make() {
    const T = this.T, u = this.u, mk = (fs, extra = {}, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS.replace('varying', 'out').replace('void', 'void'), fragmentShader: fs, glslVersion: THREE.GLSL3, uniforms: { ...u, ...extra }, depthTest: false, depthWrite: false, toneMapped: false, ...o });
    this.mMarch = mk(/* glsl */`precision highp float; precision highp sampler3D; in vec2 vUv; layout(location = 0) out vec4 oFar; layout(location = 1) out vec4 oNear; layout(location = 2) out vec4 oD;
      uniform float uSplit, uFrame; ${HASH}${DEPTHS}${SHAPE}${LIGHT}
      const float SIG = .13;
      vec3 shade(vec3 P, float s, float t, vec3 rd, float jit){
        vec2 Pc = P.xz - uHoleC; float in_ = max(s, 0.), ty = topY, rr = length(Pc), dep = max(TOP + 10. - P.y, 0.);
        float sky = uDay * clamp(max(exp(-dep / 60.), uHole.x > .1 ? exp(-max(rr - uHole.x * 1.2, 0.) / 14.) * exp(-dep / 120.) : 0.), 0., 1.);
        float ao = exp(-in_ * .05);
        // storm: a little light from above and whatever is glowing nearby
        vec3 c = uAmbLo * (.42 + .58 * ao) * (.30 + 1.1 * exp(-rr / 150.)) * (1. - sky);
        vec3 dom = vec3(-Pc / (rr + 1.), .35); dom = dom.xzy * 1.2; vec3 L; float d, a;
        vec3 fl[3];
        for (int k = 0; k < 3; k++) { fl[k] = vec3(0.); if (uFlC[k].w > .002) { L = uFl[k].xyz - P; d = length(L); a = uFlC[k].w * exp(-d * .011) / (1. + d * d * .0011); fl[k] = uFlC[k].rgb * a; dom += L / d * a * 9.; } }
        L = uWh.xyz - P; d = length(L); float wa = uWhC.w * exp(-d * .045) / (1. + d * d * .012); dom += L / d * wa * 9.;
        float rel = 1.; if (sky < .97) { vec3 D = normalize(dom); float s2 = cloudS(P + D * 14., t + 200., 0); rel = .16 + 1.40 * exp(-max(s2, 0.) * .15); }
        c *= rel;
        for (int k = 0; k < 3; k++) c += fl[k] * rel;
        c += uWhC.rgb * vec3(1., .86, .72) * wa * rel * .55;
        if (uBeam.x > .001) { float by = smoothstep(uBeam.z - 30., uBeam.z + 10., P.y); float hr = max(rr - uHole.x, 0.); c += (vec3(1., .58, .25) * mix(.26 / (1. + hr * .010 + hr * hr * .00008), .62 * exp(-hr * .050), uCamAbove) * (.05 + rel) + vec3(1., .66, .33) * .05 * exp(-hr * hr / 520.) * (.2 + rel)) * uBeam.x * by * (.35 + .65 * exp(-in_ * .09)); } // the storm lit from its own wound: a burning rim, then warm bellies going off into the dark
        // sun
        if (sky > .004) {
          float tau = 0., o = 0.; for (int j = 0; j < ${T.sun}; j++) { float len = ${T.sun > 3 ? '6.' : '9.'} * pow(${T.sun > 3 ? '2.1' : '2.7'}, float(j)); vec3 Q = P + uSun * (o + len * mix(.35, .65, jit)); o += len; tau += clamp(cloudS(Q, t + 200., 0) / SOFT, 0., 1.) * SIG * 1.9 * len; if (Q.y > ty + 160.) break; }
          float cs = dot(rd, uSun); float ph = .62 * hg(cs, .62) + .38 * hg(cs, -.1);
          float lit = ph * exp(-tau) * 4.2 + (.034 + .15 * hg(cs, .30)) * exp(-tau * .34) + .016 * exp(-tau * .08);
          lit *= 1. - .18 * exp(-in_ * .45) * (1. - max(cs, 0.));
          float val = smoothstep(ty - 95., ty + 15., P.y);
          vec3 amb = uAmbHi * (.30 + .70 * ao) * mix(.42, 1.05, val) * mix(vec3(.82, .86, 1.12), vec3(1.), val);
          amb += vec3(.95, .42, .20) * .16 * (1. - val) * exp(-tau * .05);
          c += (uSunCol * lit + amb) * sky;
        }
        return c;
      }
      void main(){
        vec3 v = viewRay(vUv); float vl = length(v); vec3 rd = normalize(mat3(uCamW) * v); float zS = distAt(vUv, v);
        float jit = fract(ign(gl_FragCoord.xy) + uFrame * .61803);
        float tMax = ${T.far}.; if (zS > uSplit) tMax = min(tMax, zS);
        float yLo = BASE - 62., yHi = TOP + 90. + 460. * uShape.z; float t0 = 0., t1 = tMax;
        if (abs(rd.y) > 1e-4) { float a = (yLo - uCam.y) / rd.y, b = (yHi - uCam.y) / rd.y; t0 = max(0., min(a, b)); t1 = min(t1, max(a, b)); } else if (uCam.y < yLo || uCam.y > yHi) t1 = 0.;
        vec3 C = vec3(0.), nC = vec3(0.); float T = 1., nT = 1., dSum = 0., wSum = 0.; bool nd = false;
        float t = t0 + jit * 1.6 + jit * t0 * .012; vec3 air = mix(airLow(rd), airDay(rd), uCamAbove); float fog = mix(uFog, uFogDay, uCamAbove);
        if (t >= uSplit) nd = true;
        for (int i = 0; i < ${T.steps}; i++) {
          if (!nd && t >= uSplit) { nC = C; nT = T; C = vec3(0.); T = 1.; nd = true; }
          if (t >= t1 || T < .012 || (!nd && T < .01)) break;
          vec3 P = uCam + rd * t; float s = cloudS(P, t, ${T.fine}); float dt, dm = .9 + t * ${(1.1 / T.steps).toFixed(5)} + max(t - ${T.ridges ? '420' : '700'}., 0.) * ${((T.ridges ? 5.2 : 1.8) / T.steps).toFixed(5)};
          if (s <= 0.) dt = max(-s * .62, dm * 1.3); else {
            dt = dm * (1.25 + .8 * jit) + min(s * .10, 5.); float den = clamp(s / (min(SOFT, 4. + t * .03) + t * .010), 0., 1.) * SIG, a = 1. - exp(-den * dt);
            vec3 c = shade(P, s, t, rd, jit); c = mix(air, c, exp(-fog * t));
            C += T * a * c; dSum += T * a * t; wSum += T * a; T *= 1. - a;
          }
          dt *= mix(1., .72 + .56 * fract(jit + float(i) * .754877), smoothstep(60., 400., t)); if (!nd) dt = min(dt, max(uSplit - t, .02)); t += dt;
        }
        if (!nd) { nC = C; nT = T; C = vec3(0.); T = nT < .02 ? 0. : 1.; }
        if (T < .02) T = 0.;
        oFar = vec4(C, T); oNear = vec4(nC, nT); oD = vec4(wSum > .001 ? dSum / wSum : min(t1, 4000.), 1. - T * nT, 0., 1.);
        if (!(C.r + C.g + C.b + nC.r + nC.g + nC.b >= 0.)) { oFar = vec4(0., 0., 0., 1.); oNear = oFar; }
      }`);
    this.mStorm = mk(/* glsl */`precision highp float; precision highp sampler3D; in vec2 vUv; layout(location = 0) out vec4 oFar; layout(location = 1) out vec4 oNear; layout(location = 2) out vec4 oD;
      uniform float uSplit, uFrame; uniform vec2 uPxM; uniform vec3 uKey, uKeyD, uLeakP; uniform float uHard, uReach; ${HASH}${DEPTHS}${STORM}${LIGHT}
      const float SIG = .24;
      float facing(float g){ g = clamp(g * .52 + .36, 0., 1.); return g * g * (1.6 - .6 * g); }
      float edge_(float g){ float a = clamp(g * .52 + .36, 0., 1.), b = clamp(g * .95 - .10, 0., 1.); a = mix(a, b * b, uHard); return a * a * (1.6 - .6 * a); }
      vec3 shade(vec3 P, float s, float t){
        float in_ = max(s, 0.), cr = crz, open = smoothstep(.22, .80, cr);
        // the slope of the cloud toward a light is as good as a surface normal, and gives every billow a lit face and a dark one
        float h = 1.1 + 3.9 * smoothstep(6., 70., t) + t * .028, a1 = cloudS(P + uKeyD * h, t, ${T.near}), lam = edge_((s - a1) / h), sh = lam;${T.sun > 2 ? ' sh *= exp(-max(cloudS(P + uKeyD * 30., t + 200., 0) - 2., 0.) * .06);' : ''}
        float ao = mix(.22, 1., open) * exp(-in_ * .06);
        vec3 c = uAmbLo * ao * (.35 + .65 * smoothstep(-1., 1.3, (s - a1) / h)) + uKey * (sh * 1.6 * mix(.35, 1., open) + .03) * mix(.22, 1.25, smoothstep(270., 640., P.y));
        // light from bolts in the open air falls on the near side; light inside a cell glows out through it, brightest where the cloud is thin
        vec3 dom = vec3(0.), ext = vec3(0.); vec3 L; float d, a;
        for (int k = 0; k < 3; k++) if (uFlC[k].w > .002) { L = uFl[k].xyz - P; d = length(L);
          if (uFl[k].w > .5) { c += uFlC[k].rgb * uFlC[k].w * .70 * exp(-d * d / (uFl[k].w * uFl[k].w)) * mix(1.25, .40, open); a = uFlC[k].w * .15 * exp(-d / (uFl[k].w * 1.7)); ext += uFlC[k].rgb * a; dom += L / d * a; } // the cell itself glows through its thin places; its neighbours only catch it on the side that faces it
          else { vec3 D = uFlD[k].xyz; vec3 e = L - D; c += uFlC[k].rgb * uFlC[k].w * .34 * exp(-dot(e, e) * uFlD[k].w) * mix(1.2, .4, open); L += D * clamp(-dot(L, D) / max(dot(D, D), 1.), -1., 1.); d = max(length(L), .1); a = uFlC[k].w * .70 * exp(-d * .009) / (1. + d * d * .0007); a /= 1. + a * 1.1; ext += uFlC[k].rgb * a; dom += L / d * a; } }
        L = uWh.xyz - P; d = length(L); float wa = uWhC.w * exp(-d * .030) * 4.6 / (1. + d * d * .040); wa = max(wa - .018, 0.); dom += L / d * wa; ext += mix(vec3(1., .42, .12), vec3(1., .68, .32), smoothstep(.02, .8, wa)) * wa;
        float m = max(ext.r, max(ext.g, ext.b)); if (m > .004) c += ext * (.05 + 1.35 * facing((s - cloudS(P + normalize(dom) * h, t, ${T.near})) / h)) * mix(.35, 1., open);
        if (uLeak > .001) { L = uLeakP - P; d = length(L); float ck = ${T.steps < 46 ? "smoothstep(.60, .30, dot(textureLod(uCN, P / 164. + vec3(0., -uTime * .006, 0.), 0.).bg, vec2(.6, .4)))" : "1. - open"}; ck = pow(ck, ${T.steps < 46 ? "2.6" : "9."}); c += LEAK * uLeak * (.05 * exp(-d * .012) + 1.6 / (1. + d * d * .0022)) * mix(ck * ${T.steps < 46 ? "1.7" : "3.4"} + .006, .5 + open, uTear); } // the sky beyond shows only through the creases, until the whole of it gives way
        return c;
      }
      void main(){
        vec2 uv = vUv + (vec2(fract(uFrame * .7548777), fract(uFrame * .5698403)) - .5) * uPxM; vec3 v = viewRay(uv), rd = normalize(mat3(uCamW) * v); float zS = distAt(vUv, v);
        float jit = fract(ign(gl_FragCoord.xy) + uFrame * .61803), tMax = min(1500., uReach / max(uFog, 1e-4)); /* past this the air has swallowed it */ if (zS > uSplit) tMax = min(tMax, zS);
        float t0 = 0., t1 = tMax; if (abs(rd.y) > 1e-4) { float a = (184. - uCam.y) / rd.y, b = (1500. - uCam.y) / rd.y; t0 = max(0., min(a, b)); t1 = min(t1, max(a, b)); } else if (uCam.y < 184.) t1 = 0.;
        vec3 C = vec3(0.), nC = vec3(0.); float T = 1., nT = 1., dSum = 0., wSum = 0.; bool nd = false;
        float t = t0 + jit * (1. + t0 * .008); vec3 air = airLow(rd); if (t >= uSplit) nd = true;
        for (int i = 0; i < ${T.steps}; i++) {
          if (!nd && t >= uSplit) { nC = C; nT = T; C = vec3(0.); T = 1.; nd = true; }
          if (t >= t1 || T < .015) break;
          vec3 P = uCam + rd * t; float s = cloudS(P, t, ${T.near}), dt, dm = .30 + .25 * smoothstep(10., 60., t) + t * ${(.75 / T.steps).toFixed(5)};
          if (s <= 0.) dt = max(-s * mix(.36, .74, smoothstep(6., 44., -s)), dm * 1.1); else {
            dt = dm * (1. + .7 * jit) + min(s * .12, 5.); float den = clamp(s / (.8 + t * .018), 0., 1.) * mix(.72, SIG, smoothstep(8., 130., t)) * smoothstep(1.5, 8., t), a = 1. - exp(-den * dt);
            vec3 c = mix(air, shade(P, s, t), exp(-uFog * t)); C += T * a * c; dSum += T * a * t; wSum += T * a; T *= 1. - a;
          }
          if (!nd) dt = min(dt, max(uSplit - t, .02)); t += dt;
        }
        if (!nd) { nC = C; nT = T; C = vec3(0.); T = nT < .02 ? 0. : 1.; }
        if (T < .02) T = 0.; else if (t < t1 && nd) { C += T * air; T = 0.; } // out of steps deep in a grazing view: the air has it
        oFar = vec4(C, T); oNear = vec4(nC, nT); oD = vec4(wSum > .001 ? dSum / wSum : min(t1, 4000.), 1. - T * nT, 0., 1.);
        if (!(C.r + C.g + C.b + nC.r + nC.g + nC.b >= 0.)) { oFar = vec4(0., 0., 0., 1.); oNear = oFar; }
      }`, { uPxM: { value: new THREE.Vector2() } });
    this.mAcc = mk(/* glsl */`precision highp float; in vec2 vUv; layout(location = 0) out vec4 oFar; layout(location = 1) out vec4 oNear; layout(location = 2) out vec4 oD;
      uniform sampler2D tF, tN, tD, hF, hN, hD; uniform mat4 uPrevVP; uniform float uKeep; uniform vec2 uPx; ${DEPTHS} uniform vec3 uCam; uniform float uSplit;
      vec4 clampN(sampler2D t, vec4 c, vec4 h, float w){ vec4 lo = c, hi = c, m = c, m2 = c * c; for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1. : 1., (i & 1) == 0 ? -1. : 1.) * uPx; vec4 s = textureLod(t, vUv + o, 0.); lo = min(lo, s); hi = max(hi, s); } for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? float(i * 2 - 1) : 0., i > 1 ? float(i * 2 - 5) : 0.) * uPx; vec4 s = textureLod(t, vUv + o, 0.); lo = min(lo, s); hi = max(hi, s); } vec4 p = (hi - lo) * w + .002; return clamp(h, lo - p, hi + p); }
      void main(){ vec3 v = viewRay(vUv), rd = normalize(mat3(uCamW) * v); vec4 f = textureLod(tF, vUv, 0.), n = textureLod(tN, vUv, 0.), d = textureLod(tD, vUv, 0.);
        vec4 p = uPrevVP * vec4(uCam + rd * d.x, 1.); vec2 uv = p.xy / p.w * .5 + .5; float k = uKeep * float(p.w > 0. && all(lessThan(abs(uv - .5), vec2(.5))));
        oFar = mix(f, clampN(tF, f, textureLod(hF, uv, 0.), .25), k); oD = mix(d, textureLod(hD, uv, 0.), k * .8);
        p = uPrevVP * vec4(uCam + rd * (n.a < .5 && d.x < uSplit ? d.x : uSplit * .6), 1.); uv = p.xy / p.w * .5 + .5; k = uKeep * float(p.w > 0. && all(lessThan(abs(uv - .5), vec2(.5))));
        oNear = mix(n, clampN(tN, n, textureLod(hN, uv, 0.), .25), k); }`,
      { tF: { value: null }, tN: { value: null }, tD: { value: null }, hF: { value: null }, hN: { value: null }, hD: { value: null }, uPrevVP: { value: new THREE.Matrix4() }, uKeep: { value: 0 }, uPx: { value: new THREE.Vector2() } });
    // full resolution: background, fog on the scene, clouds, sun shafts
    this.mComp = mk(/* glsl */`precision highp float; precision highp sampler3D; in vec2 vUv; out vec4 o; uniform sampler2D tF, tN, tD; uniform vec2 uPx, uSunS; uniform vec4 uFoot; uniform float uMist, uSplit, uWhite, uZap, uSunVis, uSeaOn, uSeaY, uFrame; ${HASH}${DEPTHS}
      uniform vec3 uCam; uniform float uTime; uniform sampler2D uNoise; uniform vec4 uHole, uFlash; uniform vec2 uHoleC; uniform float uHaloK; ${LIGHT}
      const float TOP = ${TOP}., BASE = ${BASE}.;
      vec3 sea(vec3 rd, float t){ vec2 p = uCam.xz + rd.xz * t; float f = exp(-t * .0012);
        // a heavy swell under the chop: three long waves with the wind, and the eye sees their near faces before their backs
        vec2 hs2 = vec2(0.); float cr = 0.; for (int j = 0; j < 2; j++) { vec2 q = p + (textureLod(uNoise, p / 210., 0.).rg - .5) * 34.; hs2 = vec2(0.); cr = 0.; vec2 d = vec2(.80, .60); float k = .115, a = 1.; for (int i = 0; i < 3; i++) { float ph = dot(q, d) * k - uTime * sqrt(9.8 * k) , s = sin(ph) * .5 + .5; cr += s * s * a; hs2 += d * k * cos(ph) * (s * 2.) * a * 2.1 * exp(-t * k * .012); d = mat2(.82, .57, -.57, .82) * d; k *= 1.63; a *= .56; } cr /= 1.87; if (j < 1) p -= rd.xz / max(-rd.y, .10) * (cr - .5) * 3.2 * f; }
        vec2 n = textureLod(uNoise, p / 61. + uTime * .012, 0.).rg + textureLod(uNoise, p / 23. - uTime * .02, 0.).gr * .7 * f + textureLod(uNoise, p.yx / 240. + uTime * .004, 0.).rg - 1.35; vec3 N = normalize(vec3(n.x * .55 - hs2.x * .9, 1., n.y * .55 - hs2.y * .9));
        vec3 R = reflect(rd, N); R.y = abs(R.y); float fr = .03 + .97 * pow(1. - max(dot(-rd, N), 0.), 5.); vec3 c = vec3(.0022, .0055, .008) + airLow(R) * fr * 1.6;
        float storm = 1. - uCamAbove; c += storm * uAirLo * (vec3(1.1, 1.5, 1.7) * fr * exp(-R.y * 4.) + vec3(.10, .22, .24) * cr * cr); // the last grey light along the horizon, and a little of it through the crests
        vec2 ws = vec2(dot(p, vec2(.8, .6)) / 34., dot(p, vec2(-.6, .8)) / 8.); float fn = textureLod(uNoise, p / 13. + uTime * .01, 0.).b * f + .5 * (1. - f), foam = smoothstep(.70, .95, textureLod(uNoise, p / 95. + uTime * .006, 0.).b * .6 + fn * .4);
        foam = max(foam, storm * f * max(smoothstep(.62, 1.05, cr * .72 + fn * .55), .55 * smoothstep(.66, .92, textureLod(uNoise, ws * .13 + uTime * .003, 0.).r * .6 + fn * .4))); // white tops torn off, and streaks of old foam lying along the wind
        vec2 wq = p - uWh.xz; float al = dot(wq, -uWk.xy), ac = abs(wq.x * uWk.y - wq.y * uWk.x), arm = .5 + max(al, 0.) * .20; foam = max(foam, uWk.z * smoothstep(-3., 1., al) * exp(-max(al, 0.) / 42.) * (exp(-pow((ac - arm) / (.7 + al * .045), 2.)) + .55 * smoothstep(arm + .5, arm - .8, ac)) * (.35 + 1.1 * fn)); // where she has passed
        if (storm > .5 && t < 420.) { float sf = 0.; for (int i = 0; i < 4; i++) { vec2 o = vec2(i == 0 ? 0. : i == 1 ? 1. : i == 2 ? -1. : 0., i == 3 ? -.6 : i == 0 ? 1.2 : .35) * (1.2 + 2.6 * fn) / t; o.x *= .5625; vec2 uv = vUv + o * .62; vec3 v2 = viewRay(uv); float z2 = distAt(uv, v2); if (z2 < 9000.) { vec3 q = uCam + normalize(mat3(uCamW) * v2) * z2; sf = max(sf, smoothstep(5., .3, length(vec3(q.x - p.x, (q.y - uSeaY) * .7, q.z - p.y)))); } } foam = max(foam, sf * smoothstep(.22, .72, fn + .22 * sin(uTime * 1.7 + p.x * .21 + p.y * .13))); } // surf on the rocks
        c += foam * uAirLo * mix(1.6, 5.2, storm); { vec3 L = uWh.xyz - vec3(p.x, uSeaY, p.y); float D = length(L); L /= D; c += uWhC.rgb * uWhC.w * storm * (pow(max(dot(R, L), 0.), 12.) * 9. + (.16 + 3.4 * foam) * max(L.y, 0.)) / (1. + D * D * .007); vec3 ct = normalize(vec3(-215., 46., 720.) - vec3(p.x, 0., p.y)); c += vec3(1., .52, .20) * storm * .055 * pow(max(dot(R, ct), 0.), 60.); } // her own light on the water
        for (int k = 0; k < 3; k++) if (uFlC[k].w > .001) { vec3 L = uFl[k].xyz - vec3(p.x, uSeaY, p.y); float D = length(L); L /= D; vec2 ft = p - uFl[k].xz - uFlD[k].xz; c += uFlC[k].rgb * uFlC[k].w * ((pow(max(dot(R, L), 0.), 60.) * .5 + .010 * foam) / (1. + D * D * .00005) + step(1e-6, uFlD[k].w) * (.03 + .25 * foam + .5 * pow(max(N.x * .6 + .4 + N.z * .3, 0.), 6.)) * exp(-dot(ft, ft) / 2600.)); }
        return c; }
      vec3 glitter(vec3 P, vec3 rd){ // the beam in the water: a road of broken light toward the eye, and a glow round the rock
        vec2 p = P.xz, a1 = vec2(p.x * .83 + p.y * .56, p.y * .83 - p.x * .56), a2 = vec2(p.x * .31 - p.y * .95, p.y * .31 + p.x * .95); float px = length(P - uCam) * .0016; vec2 n = textureLod(uNoise, a1 / 83. + uTime * .008, max(log2(px * 3.), 0.)).rg * .7 + textureLod(uNoise, a2 / 31. - uTime * .014, max(log2(px * 8.), 0.)).gr * .7 + textureLod(uNoise, p / 11.7 + uTime * .02, max(log2(px * 22.), 0.)).rg * .6 - 1.; vec3 R = reflect(rd, normalize(vec3(n.x * .42, 1., n.y * .42))); R.y = abs(R.y); vec2 d = normalize(R.xz + 1e-4), f = uFoot.xy - p; float al = dot(f, d), h = abs(f.x * d.y - f.y * d.x), top = al * R.y / max(length(R.xz), .05), rr = length(f);
        float g = exp(-h * h / (9. + rr * .16)) * step(0., al) * smoothstep(uFoot.w, uFoot.w + 24., top) * smoothstep(260., 160., top); return vec3(1., .60, .27) * uBeam.x * (g * 4.5 / (1. + rr * .006) + .20 * exp(-rr * .012) * pow(max(.30 + n.x * 1.3 + n.y * .5, 0.), 2.)); }
      vec3 seaClouds(vec3 rd, float t){ // the cloud sea past the end of the march
        vec2 p = uCam.xz + rd.xz * t; vec2 L = normalize(uSun.xz) * 210.; float foot = log2(max(t * .0012 / max(-rd.y, .002), 1.)), la = clamp(foot - 3.3, 0., 8.), lb = clamp(foot - 1.5, 0., 8.); // blur by how much sea one pixel covers, or the horizon turns to stripes
        float a = textureLod(uNoise, p / 5200. + .17, la).r * .5 + textureLod(uNoise, p / 1500. + .43, lb).b * .5, b = textureLod(uNoise, (p + L) / 5200. + .17, la).r * .5 + textureLod(uNoise, (p + L) / 1500. + .43, lb).b * .5;
        float rel = mix(clamp((a - b) * 2.6 + .42, 0., 1.), .42, smoothstep(1200., 5000., t) * .85); float cs = max(dot(rd, uSun), 0.); return uAmbHi * mix(.55, .95, a) + uSunCol * rel * (.07 + .22 * pow(cs, 6.)); }
${T.ridges ? `uniform sampler3D uCN; // the low tier's march gives out before the horizon, so ridges of cloud stand in for it, one behind another
      vec3 ridges(vec3 rd, vec3 back){ float hl = length(rd.xz); vec2 hd = rd.xz / hl; float sl = rd.y / hl, D = 760., cs = max(dot(rd, uSun), 0.), T = 1.; vec3 C = vec3(0.);
        for (int i = 0; i < ${T.ridges}; i++) { vec3 p = vec3(uCam.xz + hd * D, uCam.y + sl * D).xzy; float n = textureLod(uNoise, p.xz / 1500. + .43, 0.).r + textureLod(uNoise, p.xz / 5200. + .17, 0.).r - 1., y = TOP - 14. + n * 90. * clamp(D / 2600., .5, 1.6);
          if (p.y < y + 40.) { float k = 230. + D * .30, a = textureLod(uCN, p / k, 0.).b, d = y + (a - .5) * (54. + D * .010) - p.y;
            if (d > 0.) { float b = textureLod(uCN, (p + uSun * k * .05 + vec3(0., k * .02, 0.)) / k, 0.).b, rel = clamp((a - b) * 2.4 + .40, 0., 1.), top = exp(-d / 60.);
              vec3 c = uAmbHi * mix(.45, 1., top) + uSunCol * (rel * .11 * mix(.35, 1., top) + .26 * exp(-d / 9.) * pow(cs, 5.)); float al = smoothstep(0., 7. + D * .011, d); C += T * al * mix(airDay(rd), c, exp(-D * .00016)); T *= 1. - al; if (T < .02) return C / (1. - T); } }
          D *= 1.46; }
        return C + T * back; }` : ''}
      vec4 up(sampler2D t, float z0){ vec2 p = vUv / uPx - .5, b = floor(p), f = p - b; vec4 a = vec4(0.); float W = 0.; for (int i = 0; i < 4; i++) { vec2 k = vec2(i & 1, i >> 1), uv = (b + k + .5) * uPx, g = mix(1. - f, f, k); float z = min(distAt(uv, vec3(0.)), 9000.); float w = g.x * g.y * (1. / (.03 + abs(z - z0) / z0)) + 1e-5; a += textureLod(t, uv, 0.) * w; W += w; } return a / W; }
      void main(){ vec3 v = viewRay(vUv), rd = normalize(mat3(uCamW) * v); float z = distAt(vUv, v); bool bg = z > 9e5;
        vec4 F = z > uSplit && !bg ? up(tF, min(z, 9000.)) : textureLod(tF, vUv, 0.), N = textureLod(tN, vUv, 0.); float dC = textureLod(tD, vUv, 0.).x;
        float fog = mix(uFog, uFogDay, uCamAbove); if (!bg) z = min(z, 9000.); vec3 air = mix(airLow(rd), airDay(rd), uCamAbove); vec3 B = vec3(0.); float keep = 1.;
        if (bg) { keep = 0.;
          float tTop = abs(rd.y) > 1e-4 ? (TOP - uCam.y) / rd.y : -1.; float thru = uDay * (1. - smoothstep(uHole.x * 1.3, uHole.x * 2.2, length(uCam.xz + rd.xz * tTop - uHoleC))) * step(0., tTop);
          if (uCamAbove > .5) { vec3 sk = skyDay(rd); float y = max(rd.y, 0.);
            float ci = textureLod(uNoise, rd.xz / (y + .12) * vec2(.11, .34) + vec2(uTime * .0004, 0.), 0.).r * .65 + textureLod(uNoise, rd.xz / (y + .12) * vec2(.5, 1.3), 0.).b * .35; float az = max(dot(rd, uSun), 0.); sk += (vec3(1.5, .72, .42) * (.10 + .75 * pow(az, 5.)) + vec3(.10, .09, .13)) * smoothstep(.50, .82, ci) * smoothstep(.015, .16, y) * .55;
            float st = step(.9965, h21(floor(rd.xz / (1. + y) * 520.))) * smoothstep(.35, .9, y) * .25 * (1. - az); sk += st;
            float sd = dot(rd, uSun); sk += vec3(1., .72, .42) * 60. * smoothstep(.99968, .99980, sd);
            B = sk; if (rd.y < 0.) { float tt = (TOP - 12. - uCam.y) / rd.y; vec3 low = mix(airDay(rd), seaClouds(rd, tt), exp(-tt * uFogDay)); vec3 dn = vec3(.02, .03, .045); if (uSeaOn > .5) { float ts = (uSeaY - uCam.y) / rd.y; dn = mix(uAirLo, sea(rd, ts), exp(-ts * uFog)); } B = tt > 0. ? mix(low, dn, thru) : dn; }${T.ridges ? ' if (rd.y > -.34 && rd.y < .12) B = mix(ridges(rd, B), B, thru * step(rd.y, 0.));' : ''} }
          else { B = air; if (rd.y < -.0005 && uSeaOn > .5) { float ts = (uSeaY - uCam.y) / rd.y; if (ts > 0.) B = mix(air, sea(rd, ts), exp(-ts * fog)); } if (rd.y > 0. && uCam.y < TOP) { vec2 hp = (uCam.xz + rd.xz * tTop - uHoleC) / max(uHole.x, 1.); float g = exp(-dot(hp, hp) * .30); float ci = textureLod(uNoise, hp * .13 + vec2(uTime * .0006, .2), 0.).r * .6 + textureLod(uNoise, hp.yx * vec2(.5, .16) + .6, 0.).b * .4; vec3 sk = mix(vec3(.60, .33, .22), vec3(.10, .20, .40), g) + vec3(.95, .52, .28) * smoothstep(.46, .80, ci) * (.42 - .30 * g); B = mix(B, sk * .68, thru); } }
        } else { keep = exp(-fog * z - uMist * (1. - uCamAbove) * max(z - 190., 0.)); B = air * (1. - keep); vec3 P = uCam + rd * z; if (P.y < 200.) keep *= 1. - .72 * uCamAbove; if (uBeam.x > .001) { if (P.y < 1.2) B += glitter(P, rd) * keep; } }
        if (z < uSplit) { float k = clamp(z / uSplit, 0., 1.); float tn = pow(max(N.a, 1e-4), k); N.rgb *= (1. - tn) / max(1. - N.a, 1e-3); N.a = tn; F = vec4(0., 0., 0., 1.); }
        vec3 c = N.rgb + N.a * (F.rgb + F.a * B); keep *= N.a * F.a;
        // light hanging in the wet air round the whale and the strikes
        float end = min(z, dC); { vec3 q = uWh.xyz - uCam; float b = dot(q, rd), h2 = max(dot(q, q) - b * b, 0.) + 5., h = sqrt(h2); c += uWhC.rgb * uWhC.w * (1. - uCamAbove) * (atan((end - b) / h) + atan(b / h)) / h * .022 * uHaloK; }
        for (int k = 0; k < 3; k++) if (uFlC[k].w > .002) { vec3 q = uFl[k].xyz - uCam, D = uFlD[k].xyz; { float e = dot(D, rd); q += D * clamp((e * dot(q, rd) - dot(D, q)) / max(dot(D, D) - e * e, 1.), -1., 1.); } float b = dot(q, rd), h2 = max(dot(q, q) - b * b, 0.) + 160., h = sqrt(h2); c += uFlC[k].rgb * uFlC[k].w * (atan((end - b) / h) + atan(b / h)) / h * .016 * exp(-length(q) * .004); }
        // shafts: how much open sky lies between here and the sun on screen
        if (uSunVis > .001) { vec2 d = (uSunS - vUv); float L = length(d); d *= min(1., .75 / max(L, .001)); float s = 0., j = fract(ign(gl_FragCoord.xy) + uFrame * .618), W = 0.; for (int i = 0; i < ${T.rays}; i++) { float f = (float(i) + j) / ${T.rays}.; vec2 uv = vUv + d * f; float w = 1. - f * .55; W += w; if (any(greaterThan(abs(uv - .5), vec2(.5)))) continue; s += w * textureLod(tF, uv, 0.).a * textureLod(tN, uv, 0.).a * step(9e5, distAt(uv, vec3(0.))); }
          c += vec3(1.5, .78, .36) * s / W * uSunVis * exp(-L * L * 6.) * .24; }
        c = c * (1. + uZap * 1.6) + vec3(.55, .66, .98) * uZap * (.55 + .45 * keep); // a strike close by
        c = mix(c, vec3(3.2, 2.95, 2.6), uWhite); keep *= 1. - uWhite; o = vec4(min(c, vec3(110.)), 1. - keep); }`,
      { tF: { value: null }, tN: { value: null }, tD: { value: null }, uPx: { value: new THREE.Vector2() }, uSunS: { value: new THREE.Vector2() }, uSunVis: { value: 0 } },
      { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  }

  alloc() {
    const s = this.stage, k = this.climb ? this.T.divC : this.T.div, w = Math.max(16, Math.round(s.w / k)), h = Math.max(9, Math.round(s.h / k)); if (w === this.w && h === this.h) return; this.w = w; this.h = h; this.ok = false;
    for (const t of this.rts || []) t.dispose(); const mk = () => new THREE.WebGLRenderTarget(w, h, { count: 3, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
    this.raw = mk(); this.hs = [mk(), mk()]; this.rts = [this.raw, ...this.hs];
  }

  attach() {
    if (this._pass) return; const s = this.stage; this._pass = s.pass; const self = this, orig = s.pass;
    s.pass = function (m, rt) {
      if (self.on && self.lite) { // nothing in the open sky needs ambient occlusion or the indoor light volumes
        if (m === s.mAO || m === s.mBlurAO || m === s.mBlurV) { if (!self.cleared && m === s.mAO) self.clearHalf(); return; }
        if (m === s.mVol) return;
        if (m === s.mAcc) { const r = s.renderer; r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(true, false, false); return; }
      }
      orig.call(s, m, rt); if (m === s.mComb && self.on) self.render(rt);
    };
  }
  detach() { if (!this._pass) return; delete this.stage.pass; this._pass = null; if (this.stage.pass === undefined) this.stage.pass = Object.getPrototypeOf(this.stage).pass; }
  clearHalf() { const s = this.stage, r = s.renderer; r.setRenderTarget(s.rtA); r.setClearColor(0xffffff, 1); r.clear(true, false, false); r.setClearColor(0, 1); s.histOk = false; }
  cut() { this.ok = false; this.stage.cut(); }

  render(rtC) {
    const s = this.stage, r = this.r, cam = s.camera, u = this.u; this.alloc(); u.uFrame.value = (u.uFrame.value + 1) % 64;
    const P = (m, rt) => { s.quad.material = m; r.setRenderTarget(rt); r.render(s.qs, s.qc); };
    this.mStorm.uniforms.uPxM.value.set(1 / this.w, 1 / this.h); P(this.climb ? this.mStorm : this.mMarch, this.raw);
    const a = this.mAcc.uniforms, cur = this.hs[this.hist], prev = this.hs[1 - this.hist]; [a.tF.value, a.tN.value, a.tD.value] = this.raw.textures; [a.hF.value, a.hN.value, a.hD.value] = prev.textures; const fl = u.uFlC.value.reduce((x, c) => x + c.w, 0), jump = Math.min(1, Math.abs(fl - (this.wasFl || 0)) * 1.4); this.wasFl = fl; a.uKeep.value = this.ok ? (this.climb ? .84 * (1 - jump) : this.T.keep) : 0; /* a flash makes the last picture worthless */ a.uPx.value.set(1 / this.w, 1 / this.h);
    P(this.mAcc, cur); a.uPrevVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.hist = 1 - this.hist; this.ok = true;
    const c = this.mComp.uniforms; [c.tF.value, c.tN.value, c.tD.value] = cur.textures; c.uPx.value.set(1 / this.w, 1 / this.h);
    const q = _v.copy(cam.position).addScaledVector(u.uSun.value, 1000).project(cam), f = _w.set(0, 0, -1).transformDirection(cam.matrixWorld).dot(u.uSun.value); c.uSunS.value.set(q.x * .5 + .5, q.y * .5 + .5); c.uSunVis.value = u.uDay.value * u.uCamAbove.value * clamp((f - .2) * 1.6);
    const ac = r.autoClear; r.autoClear = false; P(this.mComp, rtC);
    if (this.fx.children.length) { r.setRenderTarget(rtC); r.render(this.fx, cam); } r.autoClear = ac;
  }
  dispose() { this.detach(); for (const t of this.rts || []) t.dispose(); this.noise.dispose(); this.fx.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); }
}
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
