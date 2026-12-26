// Storm rain: streaks, splashes, spray blown off ledges, water dripping from edges, and wet surfaces.
//
//   const rain = makeRain(ctx, opts)          ctx = { renderer, scene, camera, quality [, stage] }
//   rain.update(dt, t)                        every frame, before the scene is rendered
//   rain.set({ amount, wind, flash, cover })  amount 0..1; wind [x, z] in m/s; flash 0..1 (left alone it follows G.uFlash);
//                                             wet 0..1 how wet the stone is (left alone it follows amount, slowly)
//   wetten(material, o)                       makes a standard material look wet wherever this rain reaches it; before first render
//   rain.wetAll(root, filter)                 the same for every opaque standard material under root
//   rain.refresh()                            redo the rain map now (after something large has moved)
//
//   opts: amount (1), wind ([5, 2]), cover, floor (height of open water, for splashes where there is no ground),
//         reach (how far above the camera the map looks for a roof, 10: higher roofs must be given as cover, and
//         the rain swirls round tall walls instead of leaving their whole lee side dry), exclude (objects the map should not see)
//   cover: a list of shelters, { min: [x,y,z], max: [x,y,z] } or a Box3 or { c: [x, z], r, y0, y1 } (a round room),
//          or a function (x, z) => height of the roof there. No rain and no wetness inside a shelter.
//
// How it works. The scene is drawn once in a while, depth only, looking down along the falling rain: the "rain map". Whatever
// that view cannot see is dry. The same map tells the splashes where the ground is and the spray where the edges are, so
// ledges, steps and railings need no marking up. Everything moves on the graphics card; the script only turns the wind.
//
// A splash, a puff of spray and a drip are each BORN once: a small pass writes the place into the texture uBorn in the frame their
// life begins, and until that life ends nothing looks for it again. So neither the camera nor the wind nor a new rain map can move
// one that is alive. The camera only decides which part of the world new ones are born in: all round it, whichever way it looks.
import * as THREE from 'three';
import { G, patch, mulberry, clamp, damp } from './glsl.js';

const MAX_COVER = 8, MAX_GLOW = 10, FALL = 11;
const TIERS = {
  low: { streaks: 9000, sheets: 1, splashes: 520, mist: 34, drips: 260, map: 256, span: 40, every: 9 },
  med: { streaks: 20000, sheets: 2, splashes: 1200, mist: 74, drips: 480, map: 384, span: 46, every: 5 },
  high: { streaks: 34000, sheets: 2, splashes: 2600, mist: 140, drips: 840, map: 512, span: 52, every: 4 },
};
const BOX = [[8, 6, 8], [24, 14, 24], [70, 34, 70]];
const v4s = (n) => Array.from({ length: n }, () => new THREE.Vector4());

// One storm at a time: these are shared by the rain and by every wet material.
const U = {
  uRain: { value: 0 }, uWet: { value: 0 }, uRT: { value: 0 }, uGust: { value: 0 }, uVel: { value: new THREE.Vector3(0, -FALL, 0) }, uCamV: { value: new THREE.Vector3() }, uFwd: { value: new THREE.Vector3(0, 0, -1) }, uPx: { value: 500 }, uShut: { value: .04 },
  uOff: { value: BOX.map(() => new THREE.Vector3()) }, uRnNoise: { value: null }, uFl: { value: new THREE.Vector4(1, .1, 0, 0) },
  uRnMap: { value: null }, uMapC: { value: new THREE.Vector3() }, uMapX: { value: new THREE.Vector3(1, 0, 0) }, uMapY: { value: new THREE.Vector3(0, 0, -1) }, uMapD: { value: new THREE.Vector3(0, -1, 0) }, uMapS: { value: new THREE.Vector4(1 / 40, 1 / 256, 0, -1e4) },
  uBorn: { value: null }, uEye: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() }, uRTp: { value: 0 }, uAll: { value: 1 }, uDw: { value: new THREE.Vector2(0, 1) },
  uCovA: { value: v4s(MAX_COVER) }, uCovB: { value: v4s(MAX_COVER) }, uCovN: { value: 0 },
  uRnGlowP: { value: v4s(MAX_GLOW) }, uRnGlowC: { value: Array.from({ length: MAX_GLOW }, () => new THREE.Vector3()) }, uRnSky: { value: new THREE.Vector3(.04, .055, .075) },
};

const LIB = /* glsl */`
uniform sampler2D uRnMap, uRnNoise; uniform vec3 uMapC, uMapX, uMapY, uMapD; uniform vec4 uMapS, uCovA[${MAX_COVER}], uCovB[${MAX_COVER}]; uniform int uCovN; uniform float uRT; uniform vec4 uFl;
float rnH(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 rnH3(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float coverAt(vec3 P){ float d = 1e3; for (int i = 0; i < ${MAX_COVER}; i++) { if (i >= uCovN) break; vec4 A = uCovA[i], B = uCovB[i]; vec3 q = P - A.xyz, a = abs(q) - B.xyz; d = min(d, A.w > 0. ? max(length(q.xz) - A.w, a.y) : max(a.x, max(a.y, a.z))); } return d; }
vec3 toMap(vec3 P){ vec3 q = P - uMapC; return vec3(dot(q, uMapX) * uMapS.x + .5, dot(q, uMapY) * uMapS.x + .5, dot(q, uMapD)); }
vec3 fromMap(vec2 uv, float d){ return uMapC + uMapX * ((uv.x - .5) / uMapS.x) + uMapY * ((uv.y - .5) / uMapS.x) + uMapD * d; }
float mapD(vec2 uv){ return textureLod(uRnMap, uv, 0.).r; }
bool dry(vec3 P){ if (coverAt(P) < 0.) return true; if (uMapS.z < .5) return false; vec3 m = toMap(P); if (any(greaterThan(abs(m.xy - .5), vec2(.49)))) return false; return m.z > mapD(m.xy) + .10; }
`;
// light on water in the air: the sky, the lamps close by, and lightning, which all of it throws back
const LIT = /* glsl */`
uniform vec4 uRnGlowP[${MAX_GLOW}]; uniform vec3 uRnGlowC[${MAX_GLOW}], uRnSky;
vec3 litAir(vec3 P, float fwd){ vec3 V = normalize(P - cameraPosition), c = uRnSky; for (int i = 0; i < ${MAX_GLOW}; i++) { vec3 k = uRnGlowC[i]; if (k.r + k.g + k.b < .001) continue; vec3 o = uRnGlowP[i].xyz - P; float d2 = dot(o, o), s = max(dot(o, V), 0.) / sqrt(d2 + .01); c += k * (.30 + fwd * s * s * s) / (.10 + d2) * max(0., 1. - d2 / 80.); }
  float f = max(dot(V, normalize(uFl.xyz)), 0.); return c + vec3(.62, .75, 1.) * uFl.w * (.55 + 1.6 * f * f * f); }
const vec4 GONE = vec4(2., 2., 2., 1.);
`;

// where a new one is born. seed: its own four numbers; n: which of its lives this is. The answer: the place, and one more number (less than 0: nowhere)
const BORN = /* glsl */`
uniform vec3 uEye; uniform vec2 uDw; uniform highp sampler2D uBorn;
vec3 rnNear(vec2 h, float B){ vec2 p = h * B; p = mod(p - uEye.xz + B * .5, B) - B * .5 + uEye.xz; return vec3(p.x, uMapC.y + uMapD.y * 11., p.y); } // a place in the world, of all that repeat every B metres the one near the camera
float lifeSplash(vec4 s){ return .26 + .16 * s.z; } float lifeMist(vec4 s){ return 1.5 + 1.3 * s.z; } float lifeDrip(vec4 s){ return .55 + .75 * s.z; }
float ageSplash(vec4 s, float t){ return t / lifeSplash(s) + s.w * 13.; } float ageMist(vec4 s, float t){ return t / lifeMist(s) + s.w * 7.; } float ageDrip(vec4 s, float t){ return t / lifeDrip(s) + s.w * 11.; }
float boxSplash(vec4 s){ float k = fract(s.w * 53.7); return k < .40 ? 8. : k < .74 ? 16. : 24.; }
vec4 bornSplash(vec4 s, float n){ vec3 h = rnH3(vec3(s.xy * 211., n)), g = rnNear(h.xy, boxSplash(s)); float d = 0., t = uMapS.y; vec2 uv; // on the ground, straight under a place chosen in the world
  for (int i = 0; i < 3; i++) { uv = toMap(g).xy; if (any(greaterThan(abs(uv - .5), vec2(.48)))) return vec4(0., 0., 0., -1.); uv = (floor(uv / t) + .5) * t; d = mapD(uv); if (d > 500.) return vec4(0., 0., 0., -1.); g.y = max(fromMap(uv, d).y, uMapS.w); }
  vec3 P = fromMap(uv, d), nn = vec3(0., 1., 0.); if (P.y > uMapS.w) { vec2 e = vec2(2. * t, 0.); float a = mapD(uv + e), b = mapD(uv - e), c = mapD(uv + e.yx), k = mapD(uv - e.yx); if (abs(a + b - 2. * d) + abs(c + k - 2. * d) > .14) return vec4(0., 0., 0., -1.); // the edge of a step
    nn = normalize(cross(uMapX / uMapS.x * e.x * 2. + uMapD * (a - b), uMapY / uMapS.x * e.x * 2. + uMapD * (c - k))); nn *= sign(nn.y); if (nn.y < .8) return vec4(0., 0., 0., -1.); g.y = P.y - (nn.x * (g.x - P.x) + nn.z * (g.z - P.z)) / nn.y; }
  if (coverAt(g + vec3(0., .1, 0.)) < 0.) return vec4(0., 0., 0., -1.); return vec4(g, floor((nn.x * .5 + .5) * 1000.) * 1024. + floor((nn.z * .5 + .5) * 1000.)); }
vec4 bornEdge(vec2 h, float B){ vec2 uv = toMap(rnNear(h, B)).xy, st = uDw * .55 * uMapS.x; float d = mapD(uv); // walks downwind from a place until the ground drops away
  for (int i = 0; i < 16; i++) { vec2 u2 = uv + st; if (any(greaterThan(abs(u2 - .5), vec2(.49)))) break; float d2 = mapD(u2); if (d2 - d > 1.1 && d < 400.) { vec3 E = fromMap(uv, d); return vec4(E, coverAt(E) < .1 ? -1. : min(d2 - d, 40.)); } uv = u2; d = d2; } return vec4(0., 0., 0., -1.); }
vec4 bornMist(vec4 s, float n){ return bornEdge(rnH3(vec3(s.xy * 97., n)).xy, 34.); }
vec4 bornDrip(vec4 s, float n){ return bornEdge(s.xy, fract(s.w * 53.7) < .5 ? 14. : 28.); } // always the same place: water runs together there
`;

const tierOf = (q) => { const n = typeof q === 'string' ? q : q && (q.name || q.id); if (TIERS[n]) return n; if (q && q.msaa !== undefined) return q.msaa >= 4 ? 'high' : q.msaa > 0 ? 'med' : 'low'; return 'med'; };
const strips = (n, seg, seed) => { const g = new THREE.InstancedBufferGeometry(), p = [], ix = [], r = mulberry(seed), s = new Float32Array(n * 4); for (let i = 0; i <= seg; i++) { p.push(-1, i / seg, 0, 1, i / seg, 0); if (i) ix.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); } for (let i = 0; i < s.length; i++) s[i] = r(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 4)); g.setIndex(ix); g.instanceCount = n; return g; };

// ---- wet surfaces ----------------------------------------------------------------------------------------------------
const wetDone = new WeakSet();
// o: { dark (.52) how much wet darkens, puddles (1), streaks (1) }. Call before the material is first drawn.
export function wetten(mat, o = {}) {
  if (!mat || wetDone.has(mat) || !mat.isMeshStandardMaterial) return mat; wetDone.add(mat); if (!mat.userData.patched) patch(mat, o.patch || {});
  const base = mat.onBeforeCompile, key = mat.customProgramCacheKey, own = { uWetO: { value: new THREE.Vector3(o.dark ?? .42, o.puddles ?? 1, o.streaks ?? 1) } };
  mat.onBeforeCompile = (s, r) => {
    base.call(mat, s, r); for (const k of ['uWet', 'uRain', 'uRT', 'uFl', 'uRnNoise', 'uRnMap', 'uMapC', 'uMapX', 'uMapY', 'uMapD', 'uMapS', 'uCovA', 'uCovB', 'uCovN']) s.uniforms[k] = U[k]; Object.assign(s.uniforms, own);
    s.fragmentShader = s.fragmentShader.replace('radiance *= ak_;\n', 'radiance *= ak_ * mix(1., mix(.5, 1., uProbeP.w), rnK);\n') // wet stone mirrors a storm sky, which is darker than the stand-in reflections
      .replace('void main() {', `uniform float uWet, uRain; uniform vec3 uWetO;\n${LIB}
        // rings where drops land: slope of the surface
        vec2 rnRings(vec2 p, float cell, float k){ vec2 q = p / cell + k * 17.31, c = floor(q); float T = uRT * (1.5 + .7 * rnH(c.yx + k)) + rnH(c + k * 7.7) * 9., n = floor(T), f = T - n; vec3 h = rnH3(vec3(c, n + k * 3.)); if (h.z > uRain * .9) return vec2(0.); vec2 d = q - c - .34 - .32 * h.xy; float r = length(d) + 1e-4, x = (r - f * .33) * 24.; return d / r * -sin(x * 1.7) * exp(-x * x * .5) * (1. - f) * (1. - f); }
        float rnOpen(vec3 P){ float c = smoothstep(-.35, .05, coverAt(P)); if (uMapS.z < .5) return c; vec3 m = toMap(P); vec2 e = abs(m.xy - .5); if (max(e.x, e.y) > .49) return c; vec2 q = m.xy / uMapS.y - .5, b = floor(q), f = q - b; float s = 0.; for (int i = 0; i < 4; i++) { vec2 g = vec2(i & 1, i >> 1); float w = mix(1. - f.x, f.x, g.x) * mix(1. - f.y, f.y, g.y); s += w * step(m.z - .16, mapD((b + g + .5) * uMapS.y)); } return c * mix(s, 1., smoothstep(.42, .49, max(e.x, e.y))); }
        void main() {`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float rnK = 0., rnPud = 0., rnRun = 0.; vec3 rnG = vec3(0., 1., 0.), rnD = vec3(0.);
        if (uWet > .002) {
          #ifdef FLAT_SHADED
            rnG = normalize(cross(dFdx(vWP), dFdy(vWP)));
          #else
            rnG = normalize((vec4(vNormal, 0.) * viewMatrix).xyz);
            #ifdef DOUBLE_SIDED
              rnG *= gl_FrontFacing ? 1. : -1.;
            #endif
          #endif
          float in_ = smoothstep(-.5, .02, coverAt(vWP + rnG * .12)), op = in_ > 0. ? rnOpen(vWP + rnG * .16) : 0., foot = max(length(dFdx(vWP)), length(dFdy(vWP))), fine = smoothstep(.10, .012, foot);
          rnK = uWet * in_ * mix(.42, 1., op); float flat_ = smoothstep(.86, .97, rnG.y), wall = 1. - smoothstep(.25, .75, abs(rnG.y));
          vec2 pz = vWP.xz; float n = texture2D(uRnNoise, pz * .13).r * .62 + texture2D(uRnNoise, pz * .57).b * .38;
          rnPud = smoothstep(.47, .66, n) * flat_ * uWet * op * uWetO.y;
          if (rnPud > .01 && fine > .01) { vec2 g = rnRings(pz, .46, 1.) + rnRings(pz * mat2(.8, .6, -.6, .8), .31, 2.); rnD += vec3(-g.x, 0., -g.y) * .22 * rnPud * fine; }
          else if (flat_ > .1 && fine > .01) { vec2 g = rnRings(pz, .27, 3.); rnD += vec3(-g.x, 0., -g.y) * .10 * flat_ * op * uWet * fine; }
          if (wall > .02) { // water running down: narrow threads, each with its own pace, that wander and swell
            vec3 tx = normalize(vec3(-rnG.z, 0., rnG.x) + 1e-5); float u = dot(vWP, tx), y = vWP.y, e = .02; float wob = (texture2D(uRnNoise, vec2(u * .4, y * .21)).r - .5) * .22; float t = uRT;
            #define RNT(U_) (texture2D(uRnNoise, vec2((U_) * .83, y * .055 + t * .11)).b * .55 + texture2D(uRnNoise, vec2((U_) * 2.3 + .37, y * .10 + t * .29)).r * .45)
            float a = RNT(u + wob), b = RNT(u + wob + e); rnRun = smoothstep(.50, .70, a) * wall * rnK * uWetO.z * mix(.35, 1., op) * (1. - .55 * metalness); rnD += tx * clamp((a - b) / e, -6., 6.) * .075 * rnRun * mix(.3, 1., fine); }
          float dull = smoothstep(.12, .7, roughnessFactor) * (1. - metalness);
          diffuseColor.rgb *= mix(1., uWetO.x * (1. - .55 * min(uFl.w, 1.) * op), rnK * dull) * (1. - .28 * rnRun * dull) * (1. - .45 * rnPud);
          roughnessFactor = mix(roughnessFactor, min(roughnessFactor, .30 + .22 * n), rnK * .85); roughnessFactor = mix(roughnessFactor, .11, rnRun * .9); roughnessFactor = mix(roughnessFactor, .045, rnPud);
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (rnK > .001) { normal = normalize(mix(normal, normalize((viewMatrix * vec4(rnG, 0.)).xyz), max(rnPud * .92, rnRun * .5))); normal = normalize(normal + (viewMatrix * vec4(rnD, 0.)).xyz); }`)
      .replace('#include <opaque_fragment>', `if (rnK > .001 && uFl.w > .002) { // lightning caught in the wet; what faces away from it goes black
          vec3 wn = normalize((vec4(normal, 0.) * viewMatrix).xyz), vd = normalize(vWP - cameraPosition), r = reflect(vd, wn), fd = normalize(uFl.xyz + vec3(0., .25, 0.)); outgoingLight *= mix(1., mix(.14, .62, smoothstep(.05, .85, dot(wn, fd))), min(uFl.w, 1.) * rnK); float s = max(dot(r, fd), 0.), fr = .04 + .96 * pow(1. - max(dot(-vd, wn), 0.), 5.);
          outgoingLight += vec3(.62, .75, 1.) * uFl.w * rnK * (fr * (.5 + .5 * smoothstep(-.1, .5, r.y)) * (.28 + .5 * rnPud + .8 * rnRun) + (pow(s, 24.) * 1.5 + pow(s, 5.) * .10) * (.35 + rnRun + rnPud)); float mx = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)); outgoingLight /= 1. + min(uFl.w, 1.) * rnK * (mx < .9 ? 3.4 * mx : 3.06 + .4 * (mx - .9)) * (1. - .6 * smoothstep(.55, .95, s)); }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => key.call(mat) + '-wet'; mat.needsUpdate = true; return mat;
}

// ---- the rain itself -------------------------------------------------------------------------------------------------
export function makeRain(ctx, opts = {}) {
  const T = TIERS[tierOf(opts.quality || ctx.quality)], { renderer, scene, camera } = ctx, o = { amount: 1, wind: [5, 2], reach: 10, floor: null, exclude: [], ...opts }, stage = ctx.stage || (ctx.game && ctx.game.stage);
  U.uRnNoise.value = G.uNoise.value; if (stage && stage.glow) { U.uRnGlowP.value = stage.glow.pos.value; U.uRnGlowC.value = stage.glow.col.value; }
  const wind = new THREE.Vector2(), windT = new THREE.Vector2(), grp = new THREE.Group(); grp.name = 'rain'; let amount = o.amount, wetT = null, flash = null, coverOwn = null, fake = null, time = 0, since = 1e9, amtNow = 0;
  const ADD = { uniforms: U, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
  const add = (name, g, order, vs, fs) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, name: 'rain-' + name, vertexShader: vs, fragmentShader: fs })); m.frustumCulled = false; m.renderOrder = order; m.userData.noReflect = m.userData.noRain = true; m.castShadow = m.receiveShadow = false; grp.add(m); return m; };

  const streaks = add('streaks', strips(T.streaks, 1, 5), 20, /* glsl */`attribute vec4 seed; uniform vec3 uVel, uCamV, uFwd, uOff[3]; uniform float uRain, uShut, uPx; varying vec3 vC; varying vec2 vQ;\n${LIB}${LIT}
    void main(){ int L = seed.w < .30 ? 0 : seed.w < .74 ? 1 : 2; vec3 B = L == 0 ? vec3(${BOX[0].join('., ')}.) : L == 1 ? vec3(${BOX[1].join('., ')}.) : vec3(${BOX[2].join('., ')}.); float r = fract(seed.w * 91.7), sf = .8 + .2 * floor(fract(seed.w * 37.3) * 3.); vQ = position.xy; vC = vec3(0.); gl_Position = GONE; if (r > uRain) return;
      vec3 c = cameraPosition + vec3(uFwd.x, 0., uFwd.z) * B.x * .32, p = seed.xyz * B + uOff[L] * sf; p = mod(p - c + B * .5, B) - B * .5 + c; if (dry(p)) return;
      vec3 v = uVel * sf; v.xz += (vec2(fract(seed.w * 53.1), fract(seed.w * 71.9)) - .5) * 1.6; vec3 b = p - (v - uCamV) * uShut * (.75 + .6 * fract(seed.w * 17.7)) * (L == 2 ? 1.7 : 1.); vec4 A = projectionMatrix * viewMatrix * vec4(p, 1.), Z = projectionMatrix * viewMatrix * vec4(b, 1.); if (A.w < .25 || Z.w < .25) return;
      float w = (L == 0 ? .0022 : L == 1 ? .0042 : .013) * (.7 + .7 * r / max(uRain, .01)), px = w * uPx / A.w, wide = clamp(px, 1.7, 3.4); float d = length(p - cameraPosition);
      vec2 asp = vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.), dir = (Z.xy / Z.w - A.xy / A.w) * asp, nrm = normalize(vec2(-dir.y, dir.x) + 1e-6) / asp; vec4 q = mix(A, Z, position.y); q.xy += nrm * position.x * wide / uPx * projectionMatrix[1][1] * q.w * .5; gl_Position = q;
      float al = min(px / wide, 1.) * (L == 0 ? smoothstep(.8, 2.6, d) : L == 1 ? smoothstep(3., 7., d) : smoothstep(11., 20., d)) * smoothstep(B.x * .5, B.x * .30, length((p - c).xz)) * (L == 0 ? .34 : L == 1 ? .46 : .50) * (1. + 1.1 * min(uFl.w, 1.)); vC = litAir(p, 3.) * al; }`,
    /* glsl */`varying vec3 vC; varying vec2 vQ; void main(){ float x = 1. - vQ.x * vQ.x, a = x * x * smoothstep(1., .45, vQ.y) * smoothstep(0., .30, vQ.y); gl_FragColor = vec4(vC * a, 0.); }`);

  // rain too far off to be drops: thin grey veils round the robot, streaming down with the wind
  if (T.sheets) { const g = new THREE.InstancedBufferGeometry(), c = new THREE.CylinderGeometry(1, 1, 1, 40, 1, true); g.setAttribute('position', c.attributes.position); g.setIndex(c.index); g.setAttribute('shell', new THREE.InstancedBufferAttribute(new Float32Array(T.sheets === 1 ? [30, 0] : [21, 0, 44, 1]), 2)); g.instanceCount = T.sheets; c.dispose();
    add('sheets', g, 17, /* glsl */`attribute vec2 shell; uniform vec3 uMid; varying vec3 vW; varying vec2 vS; void main(){ vS = shell; vW = vec3(uMid.x, 0., uMid.z) + vec3(position.x, 0., position.z) * shell.x; vW.y = uMid.y + position.y * shell.x * 2.6; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
    /* glsl */`varying vec3 vW; varying vec2 vS; uniform vec3 uVel, uMid; uniform float uRain, uGust;\n${LIB}${LIT}
      void main(){ if (coverAt(vW) < 0. || vW.y < uMapS.w) discard; vec3 q = vW - uMid; float az = atan(q.z, q.x), R = vS.x, n = floor(6.2832 * R / 13. + .5) / 6.2832; vec2 tan_ = vec2(-q.z, q.x) / R; float s = q.y / uVel.y * dot(uVel.xz, tan_) / R, v = vW.y + 11. * uRT;
        vec2 p = vec2((az - s) * n, v * .0030 + vS.y * .37); float a = textureLod(uRnNoise, p, 0.).a * .6 + textureLod(uRnNoise, p * vec2(1.7, 1.31) + .21, 0.).a * .4, big = textureLod(uRnNoise, vec2((az - s) * .4775 + uRT * .05, vW.y * .012 + uRT * .11), 2.).r; float up = abs(q.y) / R;
        vec3 c = uRnSky + vec3(.62, .75, 1.) * uFl.w * .10; gl_FragColor = vec4(c * smoothstep(.52, .95, a) * smoothstep(.25, .75, big) * uRain * (.6 + .7 * uGust) * smoothstep(1.25, .5, up) * .42, 0.); }`) }

  // the texture of births: a dot for each splash, puff and drip, drawn only in the frame it is born
  const total = T.splashes + T.mist + T.drips, WB = 64, held = renderer.extensions.has('EXT_color_buffer_float'), rtB = held ? new THREE.WebGLRenderTarget(WB, Math.ceil(total / WB), { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: false }) : null;
  const STORED = (kind, base) => held ? `\n#define BIRTH(s, n) texelFetch(uBorn, ivec2((gl_InstanceID + ${base}) % ${WB}, (gl_InstanceID + ${base}) / ${WB}), 0)\n` : `\n#define BIRTH(s, n) born${kind}(s, n)\n`; // a card that cannot keep them works the place out again every frame: the same place, as long as the map is the same

  // a drop bursts: a ring that lies on the ground and a few beads thrown up. Two squares each: position.z 0 is the ring, 1 the beads
  const gs = strips(T.splashes, 1, 9); gs.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0, -1, -.1, 1, 1, -.1, 1, -1, 1.1, 1, 1, 1.1, 1], 3)); gs.setIndex([0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7]);
  const splashes = add('splashes', gs, 18, /* glsl */`attribute vec4 seed; uniform float uRain, uPx; varying vec3 vC; varying vec4 vQ; varying float vK;\n${LIB}${LIT}${BORN}${STORED('Splash', 0)}
    void main(){ gl_Position = GONE; vC = vec3(0.); vQ = vec4(0.); vK = position.z; if (uMapS.z < .5 || seed.w > uRain) return; float T = ageSplash(seed, uRT), n = floor(T), f = T - n; vec3 h = rnH3(vec3(seed.xy * 211., n)); vec4 b = BIRTH(seed, n); if (b.w < 0.) return;
      vec3 P = b.xyz, to = P - cameraPosition; float dist = length(to), far = boxSplash(seed) * .5; if (dist > 12.) return; vec3 nn = vec3(floor(b.w / 1024.) * .002 - 1., 0., mod(b.w, 1024.) * .002 - 1.); nn.y = sqrt(max(.05, 1. - dot(nn.xz, nn.xz))); float s = .030 + .058 * h.z * h.z + .0006 * far;
      vec3 A = normalize(vec3(nn.y, -nn.x, 0.)), B = cross(A, nn), X = normalize(vec3(-to.z, 0., to.x) + 1e-5); /* the beads stand up and are turned about the upright only, to where the camera is and not to where it looks */ vec2 p = position.xy * vec2(1.5, position.z < .5 ? 1.5 : 1.);
      gl_Position = projectionMatrix * viewMatrix * vec4(position.z < .5 ? P + nn * .012 + (A * p.x + B * p.y) * s : P + (X * p.x + vec3(0., p.y, 0.)) * s, 1.); vQ = vec4(p, f, h.z); vC = litAir(P + vec3(0., .08, 0.), 2.5) * smoothstep(12., 6., dist) * smoothstep(far * 1.1, far * .72, length(to.xz)) * 1.2 / (1. + 2.8 * uFl.w) * clamp(s * uPx / dist / 5., .25, 1.); }`,
    /* glsl */`varying vec3 vC; varying vec4 vQ; varying float vK; void main(){ float f = vQ.z, k = 0.; vec2 p = vQ.xy; if (vK < .5) { k = smoothstep(.22, .0, abs(length(p) - .25 - 1.02 * f)) * (1. - f) * (1. - f) * .36; gl_FragColor = vec4(vC * k, 0.); return; }
      for (int i = 0; i < 5; i++) { vec2 g = fract(vQ.w * vec2(37.1, 91.7) * (float(i) + 1.3)); float a = (g.x - .5) * 2.6, v = .45 + .75 * g.y; vec2 q = vec2(a * f * 1.1, v * f * 3.6 * (1. - f * (1.25 - .3 * v))); vec2 e = p - q; e.x += a * .22 * e.y; k += smoothstep(.055 + .075 * g.x * g.x, .0, length(e * vec2(1., .34 + .4 * f))) * (1. - f * f) * 1.3; } vec2 m = p - vec2(0., .28 + .3 * f); k += exp(-dot(m, m) * mix(9., 3.5, f)) * (1. - f) * (1. - f) * .22;
      k += smoothstep(.12, .0, abs(p.x)) * smoothstep(.65 * (1. - f), 0., p.y) * step(0., p.y) * smoothstep(.45, .0, f); gl_FragColor = vec4(vC * min(k, 1.4), 0.); }`);

  const mist = add('mist', strips(T.mist, 1, 13), 16, /* glsl */`attribute vec4 seed; uniform vec3 uVel; uniform float uRain, uGust; varying vec3 vC, vW; varying vec4 vQ;\n${LIB}${LIT}${BORN}${STORED('Mist', T.splashes)}
    void main(){ gl_Position = GONE; vC = vW = vec3(0.); vQ = vec4(0.); if (uMapS.z < .5) return; float life = lifeMist(seed), T = ageMist(seed, uRT), n = floor(T), f = T - n; vec3 h = rnH3(vec3(seed.xy * 97., n)); vec4 b = BIRTH(seed, n); if (b.w < 0.) return; vec3 E = b.xyz;
      vec3 w = vec3(uVel.x, 0., uVel.z); float s = mix(.35, 1.9 + h.z, sqrt(f)); vec3 P = E + w * f * life * .55 + vec3(0., .25 - 1.3 * f * f, 0.); float dist = length(P - cameraPosition); vec3 F = (P - cameraPosition) / max(dist, .01), X = normalize(vec3(-F.z, 0., F.x) + 1e-5), Y = cross(X, F); /* turned to where the camera is, not to where it looks */ float ang = (h.z - .5) * .8, c = cos(ang), z = sin(ang); vec2 q = vec2(position.x, position.y * 2. - 1.); vec2 k = vec2(q.x * c - q.y * z, q.x * z + q.y * c); vW = P + X * k.x * s * 1.5 + Y * k.y * s; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); vQ = vec4(q, f, h.z);
      vC = litAir(P, 2.) / (1. + 6. * uFl.w) * uRain * (.45 + .9 * uGust) * smoothstep(0., .12, f) * (1. - f) * smoothstep(.8, 3.2, dist) * smoothstep(34., 12., dist) * 1.5; }`,
    /* glsl */`varying vec3 vC, vW; varying vec4 vQ;\n${LIB}
    void main(){ float r = dot(vQ.xy, vQ.xy); if (r > 1. || coverAt(vW) < 0.) discard; vec2 p = vQ.xy * .20 + vQ.w * 7.; float n = texture2D(uRnNoise, p + vec2(-uRT * .05, 0.)).r * .6 + texture2D(uRnNoise, p * vec2(2.2, 3.4) + vec2(-uRT * .17, .3)).b * .4; float a = (1. - r) * (1. - r) * smoothstep(.34, .85, n); vec3 m = toMap(vW); a *= smoothstep(-.02, .9, mapD(m.xy) - m.z); gl_FragColor = vec4(vC * a, 0.); }`);

  // water let go by the same edges, falling straight in long threads that break into beads
  const drips = add('drips', strips(T.drips, 1, 17), 19, /* glsl */`attribute vec4 seed; uniform vec3 uVel; uniform float uRain, uPx, uShut; varying vec3 vC; varying vec2 vQ;\n${LIB}${LIT}${BORN}${STORED('Drip', T.splashes + T.mist)}
    void main(){ gl_Position = GONE; vC = vec3(0.); vQ = position.xy; if (uMapS.z < .5) return; float T = ageDrip(seed, uRT), f = fract(T), t = f * lifeDrip(seed); if (rnH(vec2(floor(T), seed.w * 77.)) > .35 + .6 * uRain) return; vec4 b = BIRTH(seed, floor(T)); if (b.w < 0. || 4.9 * t * t > b.w) return; vec3 E = b.xyz;
      vec3 w = vec3(uVel.x, 0., uVel.z), v = w * t * .35 + vec3(0., -9.8 * t, 0.), P = E + normalize(w + 1e-4) * .22 + w * t * t * .17 - vec3(0., 4.9 * t * t, 0.), Q = P - v * uShut * 1.3 - vec3(0., .03, 0.); vec4 A = projectionMatrix * viewMatrix * vec4(P, 1.), Z = projectionMatrix * viewMatrix * vec4(Q, 1.); if (A.w < .3 || Z.w < .3) return;
      float px = .009 * uPx / A.w, wide = clamp(px, 1.2, 6.); vec2 asp = vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.), dir = (Z.xy / Z.w - A.xy / A.w) * asp, nrm = normalize(vec2(-dir.y, dir.x) + 1e-6) / asp; vec4 q = mix(A, Z, position.y); q.xy += nrm * position.x * wide / uPx * projectionMatrix[1][1] * q.w * .5; gl_Position = q; vC = litAir(P, 5.) * min(px / wide, 1.) * 2.4 * smoothstep(1., .85, f) * smoothstep(.9, 2.8, A.w) * smoothstep(24., 11., A.w); }`,
    /* glsl */`varying vec3 vC; varying vec2 vQ; void main(){ gl_FragColor = vec4(vC * (1. - vQ.x * vQ.x) * smoothstep(1., .2, vQ.y) * smoothstep(0., .06, vQ.y), 0.); }`);
  scene.add(grp);

  // ---- births
  const nursery = new THREE.Scene(), dots = held ? new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ name: 'rain-born', uniforms: U, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, vertexShader: /* glsl */`attribute vec4 seed; uniform float uRTp, uAll; flat varying vec4 vB;\n${LIB}${BORN}
    void main(){ gl_PointSize = 1.; vB = vec4(0., 0., 0., -1.); int i = gl_VertexID, k = i < ${T.splashes} ? 0 : i < ${T.splashes + T.mist} ? 1 : 2; float a = k == 0 ? ageSplash(seed, uRT) : k == 1 ? ageMist(seed, uRT) : ageDrip(seed, uRT), b = k == 0 ? ageSplash(seed, uRTp) : k == 1 ? ageMist(seed, uRTp) : ageDrip(seed, uRTp), n = floor(a);
      if (uAll < .5 && n == floor(b)) { gl_Position = vec4(2., 2., 2., 1.); return; } gl_Position = vec4((vec2(i % ${WB}, i / ${WB}) + .5) / vec2(${WB}., ${Math.ceil(total / WB)}.) * 2. - 1., .5, 1.); vB = k == 0 ? bornSplash(seed, n) : k == 1 ? bornMist(seed, n) : bornDrip(seed, n); }`, fragmentShader: 'flat varying vec4 vB; void main(){ gl_FragColor = vB; }' })) : null;
  if (dots) { const s = new Float32Array(total * 4); let k = 0; for (const m of [splashes, mist, drips]) { const a = m.geometry.attributes.seed.array; s.set(a, k); k += a.length; } dots.geometry.setAttribute('seed', new THREE.BufferAttribute(s, 4)); dots.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(total * 3), 3)); dots.frustumCulled = false; nursery.add(dots); nursery.matrixWorldAutoUpdate = false; }
  function births() {
    if (!held || U.uMapS.value.z < .5) return; const r = renderer, old = r.getRenderTarget(), ac = r.autoClear, sm = r.shadowMap, au = sm.autoUpdate, nu = sm.needsUpdate; U.uBorn.value = null; /* it is written now, so it must not be read */
    try { sm.autoUpdate = sm.needsUpdate = false; r.autoClear = false; r.setRenderTarget(rtB); r.render(nursery, eye); } finally { sm.autoUpdate = au; sm.needsUpdate = nu; r.setRenderTarget(old); r.autoClear = ac; U.uBorn.value = rtB.texture; } U.uAll.value = 0;
  }

  // ---- the rain map
  const rt = new THREE.WebGLRenderTarget(T.map, T.map, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: true });
  const eye = new THREE.OrthographicCamera(-T.span / 2, T.span / 2, T.span / 2, -T.span / 2, 0, o.reach + 70); eye.matrixAutoUpdate = false; const hw = new THREE.Vector2(1, 0), at = new THREE.Vector3(1e9, 0, 0), dirAt = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), D = new THREE.Vector3(), C = new THREE.Vector3(), P = new THREE.Vector3(), prev = new THREE.Vector3(), cc = new THREE.Color();
  const mMap = new THREE.ShaderMaterial({ name: 'rain-map', side: THREE.DoubleSide, toneMapped: false, vertexShader: '#include <common>\n#include <batching_pars_vertex>\nvarying float vD; void main(){\n#include <batching_vertex>\n#include <begin_vertex>\n#include <project_vertex>\nvD = -mvPosition.z; }', fragmentShader: 'varying float vD; void main(){ gl_FragColor = vec4(vD, 0., 0., 1.); }' });
  const skip = () => { const g = ctx.game, ex = new Set([grp, ...o.exclude]); if (g) for (const q of [g.robot && g.robot.g, g.pet && g.pet.g, g.dust && g.dust.m]) if (q) ex.add(q); const out = []; scene.traverseVisible((q) => { if (ex.has(q) || q.isPoints || q.isLine || q.isSprite || q.isSkinnedMesh) { out.push(q); return; } if (!q.isMesh) return; const m = Array.isArray(q.material) ? q.material[0] : q.material; if (!m || q.userData.noRain || m.transparent || m.depthWrite === false || m.visible === false) out.push(q); }); return out; };
  function basis() { D.set(wind.x * .25, -FALL, wind.y * .25).normalize(); let h = Math.hypot(wind.x, wind.y); const hx = h > .05 ? wind.x / h : 1, hz = h > .05 ? wind.y / h : 0; X.set(-hz, 0, hx); Z.copy(D).negate(); Y.crossVectors(Z, X).normalize(); hw.set(hx, hz); }
  // Without float pictures the map cannot be drawn. Then the heights are felt out with rays on the zone's own collision, a few hundred at a time, and remembered.
  const plain = !(renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float')); let felt = null, more = false;
  const ray = (F, i, k) => { const key = i * 65536 + k; let h = F.m.get(key); if (h === undefined) { const c = F.c, top = c.max.y + 1, q = c.ray(i * F.s, top, k * F.s, 0, -1, 0, top - c.min.y + 1); h = q ? top - q.d : null; F.m.set(key, h); F.left--; } return h; };
  function feel() {
    const col = ctx.game && ctx.game.zone && ctx.game.zone.col; if (!col || !col.tris || !col.tris.length) return null; if (!felt || felt.c !== col) felt = { c: col, m: new Map(), s: T.span / 96, left: 0 }; const F = felt; F.left = 500; more = false; if (F.m.size > 6e4) F.m.clear();
    return (x, z) => { const i = Math.round(x / F.s), k = Math.round(z / F.s), h = F.m.get(i * 65536 + k); if (h !== undefined) return h; if (F.left > 0) return ray(F, i, k); more = true; return ray(F, Math.round(i / 8) * 8, Math.round(k / 8) * 8); }; // not reached yet: a coarse answer for now
  }
  function refresh() {
    const coverFn = coverOwn || (plain ? feel() : null); if (plain && !coverFn) { since = 0; return; }
    since = 0; basis(); P.setFromMatrixPosition(camera.matrixWorld); if (coverFn) { D.set(0, -1, 0); X.set(1, 0, 0); Z.set(0, 1, 0); Y.set(0, 0, -1); }
    const tx = T.span / T.map, a = Math.round(P.dot(X) / tx) * tx, b = Math.round(P.dot(Y) / tx) * tx, d = P.dot(D) - o.reach; C.set(0, 0, 0).addScaledVector(X, a).addScaledVector(Y, b).addScaledVector(D, d); at.copy(P); dirAt.copy(D);
    if (coverFn) { const n = 96, A = fake ? fake.image.data : new Float32Array(n * n * 4); for (let j = 0, i = 0; j < n; j++) for (let q = 0; q < n; q++, i += 4) { const u = ((q + .5) / n - .5) * T.span, v = ((j + .5) / n - .5) * T.span, h = coverFn(C.x + X.x * u + Y.x * v, C.z + X.z * u + Y.z * v); A[i] = h === undefined || h === null || h === -Infinity ? 999 : C.y - h; } if (!fake) { fake = new THREE.DataTexture(A, n, n, THREE.RGBAFormat, THREE.FloatType); } fake.needsUpdate = true; U.uRnMap.value = fake; U.uMapS.value.set(1 / T.span, 1 / n, 1, o.floor ?? -1e4); } else {
      eye.matrix.makeBasis(X, Y, Z).setPosition(C); eye.matrixWorldNeedsUpdate = true; eye.updateMatrixWorld(true); const hid = skip(), r = renderer, old = r.getRenderTarget(), ac = r.autoClear, sm = r.shadowMap, au = sm.autoUpdate, nu = sm.needsUpdate, bg = scene.background, om = scene.overrideMaterial, al = r.getClearAlpha(); r.getClearColor(cc);
      hid.forEach((q) => { q.visible = false; }); try { sm.autoUpdate = false; sm.needsUpdate = false; scene.background = null; scene.overrideMaterial = mMap; r.autoClear = false; r.setRenderTarget(rt); r.setClearColor(FAR, 1); r.clear(true, true, false); r.render(scene, eye); } finally { hid.forEach((q) => { q.visible = true; }); scene.overrideMaterial = om; scene.background = bg; sm.autoUpdate = au; sm.needsUpdate = nu; r.setRenderTarget(old); r.setClearColor(cc, al); r.autoClear = ac; }
      U.uRnMap.value = rt.texture; U.uMapS.value.set(1 / T.span, 1 / T.map, 1, o.floor ?? -1e4); }
    U.uMapC.value.copy(C); U.uMapX.value.copy(X); U.uMapY.value.copy(Y); U.uMapD.value.copy(D); U.uDw.value.set(hw.x * X.x + hw.y * X.z, hw.x * Y.x + hw.y * Y.z).normalize(); // downwind, as the map lies
  }
  const FAR = new THREE.Color(999, 999, 999);
  function setCover(c) {
    coverOwn = typeof c === 'function' ? c : null; const L = Array.isArray(c) ? c : c && !coverOwn ? [c] : []; U.uCovN.value = Math.min(MAX_COVER, L.length); if (L.length > MAX_COVER) console.warn(`[rain] ${L.length} shelters given, the first ${MAX_COVER} are used`);
    L.slice(0, MAX_COVER).forEach((q, i) => { const A = U.uCovA.value[i], B = U.uCovB.value[i], g = (v) => (Array.isArray(v) ? v : [v.x, v.y, v.z]); if (q.r) { const y0 = q.y0 ?? -1e3, y1 = q.y1 ?? 1e3, k = Array.isArray(q.c) ? q.c : [q.c ? q.c.x : 0, q.c ? q.c.z : 0]; A.set(k[0], (y0 + y1) / 2, k[k.length - 1], q.r); B.set(0, (y1 - y0) / 2, 0, 0); } else { const a = g(q.min), b = g(q.max); A.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, -1); B.set((b[0] - a[0]) / 2, (b[1] - a[1]) / 2, (b[2] - a[2]) / 2, 0); } });
  }
  const setWind = (w, now) => { if (typeof w === 'number') windT.set(w, 0); else if (Array.isArray(w)) windT.set(w[0], w[w.length - 1]); else windT.set(w.x, w.z !== undefined ? w.z : w.y); if (now) wind.copy(windT); };
  setWind(o.wind, true); setCover(o.cover);

  const S = {
    group: grp, streaks, splashes, mist, drips, uniforms: U, refresh,
    get amount() { return amount; },
    set(q) { if (q.amount !== undefined) amount = clamp(q.amount); if (q.wind !== undefined) setWind(q.wind); if (q.flash !== undefined) flash = q.flash; if (q.wet !== undefined) wetT = q.wet; if (q.cover !== undefined) { setCover(q.cover); since = 1e9; } if (q.floor !== undefined) { o.floor = q.floor; since = 1e9; } },
    update(dt, t, fl) {
      time += dt; since += dt; if (fl !== undefined) flash = fl; amtNow = damp(amtNow, amount, 1.6, dt); U.uRain.value = amtNow; U.uWet.value = U.uWet.value < .001 && time < .2 ? wetT ?? Math.min(1, amount * 1.35) : damp(U.uWet.value, wetT ?? Math.min(1, amount * 1.35), .5, dt); grp.visible = amtNow > .004; U.uRnNoise.value = G.uNoise.value;
      // gusts: slow swells with quick flutter on top
      const g = clamp(.5 + .5 * Math.sin(time * .43 + 1.7 * Math.sin(time * .17)) * .9 + .22 * Math.sin(time * 1.9) * Math.sin(time * .71), 0, 1.25), k = .55 + .85 * g * g; wind.x = damp(wind.x, windT.x, 1.2, dt); wind.y = damp(wind.y, windT.y, 1.2, dt); U.uGust.value = g; U.uVel.value.set(wind.x * k + .5 * Math.sin(time * 2.3), -FALL * (1 - .08 * g), wind.y * k + .5 * Math.sin(time * 1.9 + 2));
      U.uOff.value.forEach((q, i) => { q.addScaledVector(U.uVel.value, dt); const B = BOX[i]; q.x %= B[0] * 5; q.y %= B[1] * 5; q.z %= B[2] * 5; }); U.uRTp.value = U.uRT.value; U.uRT.value = time % 3600;
      const e = camera.matrixWorld.elements; if (!Number.isFinite(e[0] + e[5] + e[10] + e[12] + e[13] + e[14])) return; /* no such place: keep the last picture */ const f = Math.min(9, Math.max(0, +(flash ?? G.uFlash.value.w) || 0)); P.set(e[12], e[13], e[14]); const q = ctx.game, foot = q && q.control && q.player && !q.cam.track && !q.cam.shot; /* on foot the camera swings about the robot: what leans the rain then is the walk, and the veils hang round the robot */
      const cut = prev.lengthSq() > 0 && prev.distanceTo(P) > 5; if (dt > 0) { U.uCamV.value.lerp(foot ? X.set(q.player.v.x, 0, q.player.v.z) : prev.lengthSq() && !cut ? X.copy(P).sub(prev).divideScalar(dt).clampLength(0, 12) : X.set(0, 0, 0), .35); } prev.copy(P); U.uEye.value.copy(P); if (foot) X.copy(q.player.p).setY(q.player.p.y + 1.6); else X.copy(P); if (cut || U.uMid.value.distanceTo(X) > 12) U.uMid.value.copy(X); else U.uMid.value.lerp(X, 1 - Math.exp(-dt * 6)); if (cut) { U.uAll.value = 1; since = Math.max(since, 1e9); } U.uFwd.value.set(-e[8], -e[9], -e[10]); U.uFl.value.set(G.uFlash.value.x, G.uFlash.value.y, G.uFlash.value.z, f); U.uShut.value = .058 * (1 - .72 * clamp(f * 1.4)); U.uPx.value = (stage ? stage.h : renderer.domElement.height) * .5 * camera.projectionMatrix.elements[5]; U.uRnSky.value.set(G.uHazeCol.value.r, G.uHazeCol.value.g, G.uHazeCol.value.b).multiplyScalar(1.15 * (o.sky ?? 1));
      if (amtNow > .004 || U.uWet.value > .004) { const mv = Math.hypot(P.x - at.x, P.z - at.z); basis(); if (since > 1e8 || since > .35 && (mv > T.span * .13 || Math.abs(P.y - at.y) > 4 || !coverOwn && !plain && D.dot(dirAt) < .995) || more && since > .03 || since > T.every) refresh(); if (grp.visible) births(); else U.uAll.value = 1; }
    },
    wetAll(root, filter) { const seen = new Set(); root.traverse((q) => { if (!q.isMesh || filter && !filter(q)) return; for (const m of [].concat(q.material)) if (m && m.isMeshStandardMaterial && !m.transparent && !(m.emissive && m.emissiveIntensity > 0 && m.emissive.r + m.emissive.g + m.emissive.b > .02)) seen.add(m); }); seen.forEach((m) => wetten(m)); return seen.size; },
    dispose() { scene.remove(grp); for (const m of grp.children) { m.geometry.dispose(); m.material.dispose(); } rt.dispose(); mMap.dispose(); if (held) { rtB.dispose(); dots.geometry.dispose(); dots.material.dispose(); U.uBorn.value = null; } U.uAll.value = 1; if (fake) fake.dispose(); U.uRain.value = U.uWet.value = 0; U.uMapS.value.z = 0; U.uCovN.value = 0; U.uRnMap.value = null; },
  };
  return S;
}
