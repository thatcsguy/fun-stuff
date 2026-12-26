// What makes a place feel alive: light-moths that gather to every lamp the robot lights, mist and leaves and fish in the drowned city,
// dust that falls when a gate moves or the thunder shakes the tower, star-dust under the projector, and the burst when the whale grows.
//   const amb = makeAmbient(zone, ctx)      once, before the zone is warmed. It adds itself to zone.live and is zone.ambient afterwards.
//   amb.burst(p, size)                      a ring of light and cooling sparks. p: world position, size: metres across (the whale's length)
//   burst(game, p, size)                    the same from anywhere; does nothing when there is no zone or no ambient
//   amb.dust(p, spread, n), amb.puff(p, v)  a little falling dust, one breath of mist
// Everything moves on the graphics card; the script only says when something begins. One draw call for each kind of thing.
import * as THREE from 'three';
import { G, HAZE, REGION, PROJ, clamp, damp, mulberry, smooth } from './glsl.js';
import { glaze } from './lampglass.js';
import { MAX_GLOW } from './render.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TIER = { low: { moth: .5, bits: 260, leaf: 26, fish: 6, star: 420, spark: .5, mist: .8 }, med: { moth: .8, bits: 520, leaf: 60, fish: 10, star: 900, spark: .8, mist: 1 }, high: { moth: 1, bits: 900, leaf: 110, fish: 14, star: 1600, spark: 1, mist: 1 } };
const NEVER = 1e9, buf = (a, n, dyn) => { const b = new THREE.InstancedBufferAttribute(a, n); if (dyn) b.setUsage(THREE.DynamicDrawUsage); return b; };
export const burst = (game, p, size = 1) => { const a = game && game.zone && game.zone.ambient; if (a) a.burst(p, size); };

// light from the nearest lamps, as the dust sees it
const LIT = `uniform vec4 uGlowP[${MAX_GLOW}]; uniform vec3 uGlowC[${MAX_GLOW}]; vec3 lampsAt(vec3 P){ vec3 c = vec3(0.); for (int i = 0; i < ${MAX_GLOW}; i++) { vec3 k = uGlowC[i]; if (k.r + k.g + k.b < .001) continue; vec3 L = P - uGlowP[i].xyz; float d2 = dot(L, L), w = max(0., 1. - sqrt(d2) / (uGlowP[i].w * 1.8)); c += k * w * w / (.25 + d2); } return c; }\n`;

export function makeAmbient(z, ctx) {
  const g = z.game, st = ctx.stage, T = TIER[ctx.quality.name] || TIER.high, id = z.def.id, rnd = mulberry(41), R = (a = 0, b = 1) => a + (b - a) * rnd(), self = { z }, parts = [], off = [];
  const shared = { uTime: G.uTime, uNoise: G.uNoise, uH: { value: 1000 }, uGlowP: st.glow.pos, uGlowC: st.glow.col, uAmb: G.uAmb, uFlash: G.uFlash, uHaze: G.uHaze, uHazeCol: G.uHazeCol, uZenCol: G.uZenCol, uStorm: G.uStorm, uWhale: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, uBot: { value: new THREE.Vector4() } };
  const add = (geo, mat, order, cull = false) => { const m = new (mat.points ? THREE.Points : THREE.Mesh)(geo, mat); m.frustumCulled = cull; m.renderOrder = order; m.userData.noReflect = true; m.castShadow = m.receiveShadow = false; (self.meshes || (self.meshes = [])).push(m); return z.own(m); };
  const glowing = (o) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, ...o });
  const part = (name, f) => { try { const u = f(); if (u) parts.push([name, u]); } catch (e) { console.warn(`[ambient] ${name}:`, e); } };
  const now = () => G.uTime.value;

  if (!/[?&]noglaze/.test(location.search)) try { self.glazed = glaze(z); } catch (e) { console.warn('[lampglass]', e); } // the zone's materials are final here and nothing is compiled yet

  // ---- small things that are thrown up and fall: dust (0), sparks (1), breaths of mist (2) ----
  const N = T.bits, aP = new Float32Array(N * 4).fill(0), aV = new Float32Array(N * 4), aK = new Float32Array(N * 4); for (let i = 0; i < N; i++) aP[i * 4 + 3] = NEVER; let head = 0, wet = false, quietAt = 0; let bits;
  const emit = (kind, x, y, w, vx, vy, vz, life, size, delay = 0) => { const i = head, o = i * 4; head = (head + 1) % N; aP[o] = x; aP[o + 1] = y; aP[o + 2] = w; aP[o + 3] = now() + delay; aV[o] = vx; aV[o + 1] = vy; aV[o + 2] = vz; aV[o + 3] = life; aK[o] = kind; aK[o + 1] = size; aK[o + 2] = Math.random(); aK[o + 3] = Math.random(); wet = true; quietAt = Math.max(quietAt, now() + delay + life); };
  part('bits', () => {
    const geo = new THREE.BufferGeometry(), at = (n, a) => { const b = new THREE.BufferAttribute(a, 4); b.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, b); return b; }, B = [at('aP', aP), at('aV', aV), at('aK', aK)]; geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const mat = glowing({ uniforms: shared, vertexShader: `attribute vec4 aP, aV, aK; uniform float uTime, uH; uniform vec3 uAmb; uniform vec4 uFlash; ${LIT} varying vec4 vC; varying vec3 vS;
      void main(){ float age = uTime - aP.w, k = age / max(aV.w, .01); gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; vC = vec4(0.); vS = vec3(aK.x, aK.zw * 7. + age * .05); if (age < 0. || k > 1.) return;
        float spark = step(.5, aK.x) * step(aK.x, 1.5), mist = step(1.5, aK.x), drag = mix(mix(2.2, 1.5, spark), .9, mist); vec3 P = aP.xyz + aV.xyz * (1. - exp(-drag * age)) / drag;
        P.y -= mix(mix(.42 + .5 * aK.z, 0., mist) * (age - (1. - exp(-2.2 * age)) / 2.2), .9 * age * age * .5, spark);
        P += vec3(sin(uTime * 1.1 + aK.z * 40.), sin(uTime * .8 + aK.w * 30.) * .4, cos(uTime * .9 + aK.w * 50.)) * mix(.10, .03, spark) * min(age, 2.);
        vec4 mv = viewMatrix * vec4(P, 1.); float zz = -mv.z; if (zz < .15) return; gl_Position = projectionMatrix * mv;
        float grow = mix(1., 1. + 1.6 * k, mist), px = uH * aK.y * mix(1., 1. - .6 * k, spark) * grow / zz, s = clamp(px, mix(1.6, 2., mist), mix(9., 320., mist)); gl_PointSize = s; float a = mist > .5 ? 1. : min(1., px * px / (s * s) + .25 * spark);
        a *= smoothstep(0., mix(.12, .3, mist), k) * (1. - smoothstep(mix(.6, .35, mist), 1., k)) * smoothstep(mix(.25, .8, mist), mix(.7, 2.4, mist), zz);
        if (spark > .5) { float h = 1. - k; vC = vec4(mix(vec3(.9, .10, .015), mix(vec3(1., .36, .07), vec3(1., .66, .30), smoothstep(.6, 1., h)), smoothstep(.05, .6, h)) * (1.2 + 6. * h * h) * (.6 + .4 * sin(uTime * 23. + aK.z * 60.)), a); }
        else { vec3 L = lampsAt(P) * mix(4., .9, mist) + vec3(.15, .195, .25) * uAmb.z * mix(1., .55, mist) + vec3(.5, .6, .9) * uFlash.w * .12; vC = vec4(L, a * mix(.5 + .5 * aK.w, .20, mist)); } }`,
      fragmentShader: 'varying vec4 vC; varying vec3 vS; uniform sampler2D uNoise; void main(){ float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; float a = vS.x > 1.5 ? pow(1. - d * d, 2.) * smoothstep(.38, .80, texture2D(uNoise, gl_PointCoord * vec2(.30, .55) + vS.yz).r) * 1.3 : exp(-d * d * 3.4) * smoothstep(1., .7, d); gl_FragColor = vec4(vC.rgb * vC.a * a, 1.); }' }); mat.points = true; bits = add(geo, mat, 16);
    return () => { if (wet) { for (const b of B) b.needsUpdate = true; wet = false; } bits.visible = now() < quietAt + .1; };
  });
  self.dust = (p, spread = 1, n = 20, up = 0) => { n = Math.round(n * T.spark); for (let i = 0; i < n; i++) { const a = R(0, 6.28), r = Math.sqrt(R()) * spread; emit(0, p.x + Math.cos(a) * r, p.y + R(-.1, .1), p.z + Math.sin(a) * r, Math.cos(a) * R(0, .25), up * R(.3, 1), Math.sin(a) * R(0, .25), R(2.6, 5), R(.009, .024), R(0, .7)); } };
  self.puff = (p, v, size = .5, life = 2.2) => emit(2, p.x, p.y, p.z, v.x, v.y, v.z, life, size);

  // ---- light-moths ----
  part('moths', () => {
    const Ls = Object.values(z.light).map((L) => L.p), near = (p) => Ls.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 26), homes = [], put = (p, n, r, on, k = 1) => homes.push({ p, n: Math.max(1, Math.round(n * T.moth)), r, on, k }), sheltered = z.def.id !== 'tower' ? () => true : (p) => Math.hypot(p.x, p.z) < 8 && p.y > 7 && p.y < 60, HOW = { snack: [2, .34], keylamp: [9, .66], biglamp: [34, 3.6], feeder: [5, .5] };
    for (const k in z.light) { const L = z.light[k], h = HOW[L.kind]; if (!h || !sheltered(L.p)) continue; put(L.lp || L.p, h[0], h[1], () => L.lit, id === 'tower' ? .6 : L.kind === 'biglamp' ? 1.7 : 1); if (L.kind === 'biglamp' && L.lp) put(L.p, 8, .8, () => L.lit); }
    for (const k in z.chains) for (const c of z.chains[k]) for (const p of bulbs(c.node)) if (p.y > (z.waterY ?? -1e9) + .3 && p.y < 14 && near(p)) put(p, 2.6, .42, () => c.lit);
    // a few of them take to the robot itself, one more for each lamp it has lit
    const nBot = id === 'city' ? Math.round(4 * T.moth) : 0; let n = nBot; for (const h of homes) { h.i = n; n += h.n; } if (!n) return null; const p = new Float32Array(n * 3), s = new Float32Array(n * 4), b = new Float32Array(n * 3); for (let i = 0; i < n * 4; i++) s[i] = rnd(); for (let i = 0; i < n; i++) b[i * 3] = NEVER;
    for (let i = 0; i < nBot; i++) { b[i * 3 + 1] = R(.55, 1); b[i * 3 + 2] = -1; } for (const h of homes) for (let i = h.i; i < h.i + h.n; i++) { p[i * 3] = h.p.x; p[i * 3 + 1] = h.p.y; p[i * 3 + 2] = h.p.z; b[i * 3 + 1] = h.r; b[i * 3 + 2] = h.k; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('aS', new THREE.BufferAttribute(s, 4)); const B = new THREE.BufferAttribute(b, 3); geo.setAttribute('aB', B);
    const mat = glowing({ uniforms: shared, vertexShader: `attribute vec4 aS; attribute vec3 aB; uniform float uTime, uH; uniform vec4 uWhale[3], uBot; varying vec4 vC; varying vec3 vF;
      vec3 orbit(float t, float R){ float w = mix(1.1, 2.3, aS.w) * (aS.x > .5 ? 1. : -1.) / (.6 + R * .5), a = t * w + aS.y * 6.283, r = R * mix(.45, 1., aS.z) * (.8 + .3 * sin(t * .53 + aS.x * 40.));
        vec3 o = vec3(cos(a) * r, (.45 * sin(a * 1.7 + aS.z * 9.) + .25 * sin(t * .7 + aS.w * 20.)) * r, sin(a) * r); return o + vec3(sin(t * 7.1 + aS.x * 50.), sin(t * 9.3 + aS.y * 50.), sin(t * 6.3 + aS.z * 50.)) * .035; }
      void main(){ float age = uTime - aB.x; gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; vC = vec4(0.); vF = vec3(0.); if (age < 0.) return; bool bot = aB.z < 0.;
        float arr = smoothstep(0., 1., (age - aS.x * 2.4) / (2.2 + aS.y * 2.)); vec3 home = bot ? uBot.xyz : position, off = normalize(vec3(cos(aS.w * 40.), .25 + aS.z * .8, sin(aS.w * 40.))) * (4. + 5. * aS.z) * (1. - arr);
        vec3 P = home + off + orbit(uTime, aB.y), P2 = home + off + orbit(uTime + .06, aB.y); float fright = 0.;
        for (int i = 0; i < 3; i++) { vec3 d = P - uWhale[i].xyz; float L = max(length(d), .05), r = uWhale[i].w; if (r <= 0.) continue; float q = 1. - smoothstep(.25 * r, r, L); P += (d / L + vec3(0., .35, 0.)) * r * .75 * q; fright = max(fright, q); }
        vec4 mv = viewMatrix * vec4(P, 1.), m2 = viewMatrix * vec4(P2, 1.); float zz = -mv.z; if (zz < .2) return; gl_Position = projectionMatrix * mv; float px = uH * mix(.070, .105, aS.y) * clamp(aB.z, 1., 1.5) / zz, s = clamp(px, 2.6, 46.); gl_PointSize = s;
        float flap = abs(sin(uTime * mix(17., 26., aS.x) * (1. + fright) + aS.z * 30.)); vF = vec3(atan(m2.x - mv.x, m2.y - mv.y), .3 + .7 * flap, smoothstep(7., 15., s));
        float a = min(1., px / s) * smoothstep(0., .3, arr) * smoothstep(.7 + aS.z * .8, 1.5 + aS.z * 1.4, zz) * /* most keep away from the eye */ (bot ? uBot.w : aB.z) * (1. - smoothstep(60., 130., zz)); vC = vec4(mix(vec3(1., .56, .22), vec3(1., .74, .42), aS.w) * (.22 + .62 * flap), a); }`,
      fragmentShader: `varying vec4 vC; varying vec3 vF; void main(){ vec2 p = (gl_PointCoord - .5) * vec2(2., -2.); float r2 = dot(p, p); if (r2 > 1.) discard; float c = cos(vF.x), s = sin(vF.x); vec2 q = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
        float tail = exp(-pow((q.x + .10 * sin(q.y * 5.)) * 7., 2.)) * smoothstep(.1, -.15, q.y) * smoothstep(-1., -.1, q.y) * .32; q = (q - vec2(0., .30)) * 1.75; vec2 w = vec2(abs(q.x) / vF.y, q.y); float up = 1. - smoothstep(.35, 1., length((w - vec2(.36, .16)) / vec2(.36, .40))), lo = 1. - smoothstep(.35, 1., length((w - vec2(.24, -.26)) / vec2(.24, .26))), body = exp(-dot(q * vec2(9., 3.2), q * vec2(9., 3.2)));
        float dot_ = exp(-dot(q, q) * 5.), moth = max(up * (.35 + .35 * smoothstep(.7, .1, w.x)), lo * .35) * .75 + body * 1.5 + exp(-dot(q, q) * 1.6) * .16 + tail; gl_FragColor = vec4(vC.rgb * vC.a * mix(dot_ * 1.5, moth, vF.z) * smoothstep(1., .8, r2), 1.); }` }); mat.points = true; const m = add(geo, mat, 17);
    self.moths = { n, homes }; let lit = 0, k = 0; const trail = []; return (dt) => {
      let ch = false, c = 0, any = lit > 0; for (const h of homes) { const on = h.on(); if (on) c++; if (on !== !!h.born) { h.born = on; const t = on ? now() : NEVER; for (let i = h.i; i < h.i + h.n; i++) b[i * 3] = t; ch = true; } } if (c !== lit) { lit = c; for (let i = 0; i < nBot; i++) { const w = i < (c + 1) >> 1; if (w !== b[i * 3] < NEVER) { b[i * 3] = w ? now() : NEVER; ch = true; } } } if (ch) B.needsUpdate = true; m.visible = any || c > 0;
      // the whale, now and a little while ago: they stay away for a moment after it has passed
      const w = g.pet, U = shared.uWhale.value, r = w.g.visible && !g.takeover ? .55 + w.len * .5 : 0; if ((k += dt) > .09) { k = 0; trail.unshift(w.p.clone()); if (trail.length > 16) trail.pop(); } [0, 6, 14].forEach((q, i) => { const p = trail[Math.min(q, trail.length - 1)] || w.p; U[i].set(p.x, p.y, p.z, r * [1, .85, .6][i]); });
      const e = shared.uBot.value, L = g.robot.lampPos; const s = 1 - Math.exp(-dt * 2.6); if (Math.abs(e.x - L.x) + Math.abs(e.z - L.z) > 12) e.set(L.x, L.y + .35, L.z, 0); e.x += (L.x - e.x) * s; e.y += (L.y + .35 - e.y) * s; e.z += (L.z - e.z) * s; e.w = clamp(g.robot.shine ?? 1); };
  });

  // ---- a ring of light and a shower of cooling sparks ----
  part('burst', () => {
    const geo = new THREE.PlaneGeometry(2, 2), rings = [0, 1].map(() => { const u = { uP: { value: V() }, uK: { value: 0 }, uS: { value: 1 }, uNoise: G.uNoise }, m = add(geo, glowing({ uniforms: u, side: THREE.DoubleSide, vertexShader: 'uniform vec3 uP; uniform float uS; varying vec2 q; void main(){ q = position.xy; vec4 c = viewMatrix * vec4(uP, 1.); float n_ = min(uS * .9, max(0., -c.z - 1.)); c.xy *= 1. - n_ / max(-c.z, .1); c.z += n_; c.xy += position.xy * uS * (-c.z / (-c.z + n_)); /* a little nearer than the whale, so the ground does not cut it */ gl_Position = projectionMatrix * c; }',
      fragmentShader: /* a hollow, glowing shell of hot air, seen through: thick at the limb, torn into filaments, with heat curling up off it. No drawn edge anywhere */ 'varying vec2 q; uniform float uK, uTime; uniform sampler2D uNoise; void main(){ float e = 1. - pow(1. - uK, 2.4), R = mix(.10, .80, e); vec2 up = vec2(0., uK * .30); vec2 wob = texture2D(uNoise, q * .22 - up * .5 + .37).rb - .5; vec2 p = q + wob * vec2(.16, .22) * (.25 + e); float r = length(p) / R; if (length(q) > 1.) discard; float z = sqrt(max(0., 1. - r * r)), zi = sqrt(max(0., .74 - r * r)), wide = mix(.10, .34, e); vec3 N = vec3(p / R, z); float a = textureLod(uNoise, N.xy * .20 / (.6 + .7 * z * z) - up * .4 + .11, 1.).r, b = textureLod(uNoise, N.yx * .31 / (.6 + .7 * z * z) + up * .6 + .63, 1.).g, fil = pow(1. - abs(a * 1.05 - b), 5.) * smoothstep(.25, .75, a + b * .4); float shell = (z - zi) * smoothstep(0., .36, z) * 1.15 * smoothstep(1.02, 1. - wide, r) * 1.25, haze = exp(-r * r * 1.6) * .16, wisp = smoothstep(1. + wide * 1.6, .9, r) * smoothstep(.40, .90, r) * smoothstep(.42, .80, a) * .30; float f = smoothstep(0., .07, uK) * pow(1. - uK, 1.7); vec3 c = mix(vec3(1., .60, .24), vec3(1., .36, .09), smoothstep(0., .55, uK + r * .15)); gl_FragColor = vec4(c * (shell * (.16 + 1.5 * fil) + haze * (1. - uK) + wisp) * f * 1.5 * smoothstep(1., .85, length(q)), 1.); }' }), 18); return { u, m, t: 9 }; }); let next = 0;
    self.burst = (p, size = 1) => { const q = rings[next = 1 - next]; q.t = 0; q.u.uP.value.copy(p); q.u.uS.value = clamp(size * 1.25, .5, 9); self.lastBurst = now(); const n = Math.round(clamp(70 + size * 50, 90, 260) * T.spark), r = size * .22;
      for (let i = 0; i < n; i++) { const a = R(0, 6.283), y = R(-1, 1), h = Math.sqrt(1 - y * y), s = R(.5, 1.5) * (1.1 + size * .55); const x = Math.cos(a) * h, w = Math.sin(a) * h; emit(1, p.x + x * r * 1.6, p.y + y * r, p.z + w * r * 1.6, x * s, y * s * .8 + .5, w * s, R(.7, 2.9), R(.008, .030) * (1 + size * .14), R(0, .20)); } };
    // the whale's big growths call for one by themselves when nobody has
    let was = 0; return (dt) => { for (const q of rings) { q.t += dt; q.u.uK.value = clamp(q.t / 1.1); q.m.visible = q.t < 1.1; } const S = g.pet.swellS, k = S && S.b - S.a > .1 ? S.t / S.T : 0; if (k > .66 && was <= .66 && !(now() - (self.lastBurst ?? -99) < 3)) self.burst(g.pet.p, g.pet.len); was = k; };
  });

  // ---- gates shed the dust of years as they move ----
  part('gates', () => { const H = {}; return (dt) => { for (const k in z.gates) { const q = z.gates[k], h = H[k] || (H[k] = { k: q.k, a: 0 }), d = Math.abs(q.k - h.k); h.k = q.k; if (d < 1e-5 || d > .3 || q.p.distanceTo(g.player.p) > 26) continue; const b = q.box; h.a += dt * (q.lift ? 16 : 52) * T.spark; while (h.a > 1) { h.a--; const top = !q.lift && R() < .75; emit(0, R(b.min.x, b.max.x), (top ? b.max.y : b.min.y) + R(-.05, .08), R(b.min.z, b.max.z), R(-.18, .18), top ? 0 : R(.05, .4), R(-.18, .18), R(2.2, 4.4), R(.011, .030)); if (R() < .1) emit(2, R(b.min.x, b.max.x), b.min.y + .15, R(b.min.z, b.max.z), R(-.3, .3), .08, R(-.3, .3), R(1.6, 2.8), R(.3, .6)); } } }; });

  if (id === 'city') { part('mist', () => mist(st, z, T, off)); part('walls', () => walls(z, shared)); part('leaves', () => leaves(z, T, shared, add, R)); part('fish', () => fish(z, T, shared, add, R)); part('rings', () => { let t = 1; const p = V(); return (dt) => { if ((t -= dt) > 0 || !z.wet || g.takeover) return; t = R(.7, 2.6); const a = R(0, 6.283), r = R(3, 15), q = g.player.p; p.set(q.x + Math.cos(a) * r, z.waterY, q.z + Math.sin(a) * r); z.wet.touch(p, R(.12, .24), R(.03, .07)); }; }); }
  if (id === 'tower') part('tower', () => tower(z, self, emit, R, off, T));
  if (z.def.dome) part('stars', () => stardust(z, T, shared, add, R, emit));

  let dead = new Set(); self.update = (dt, t) => { shared.uH.value = st.h; for (const [n, f] of parts) if (!dead.has(n)) try { f(dt, t); } catch (e) { dead.add(n); console.warn(`[ambient] ${n} switched off:`, e); } };
  self.dispose = () => { off.forEach((f) => f()); };
  z.live.push(self); return (z.ambient = self);
}

// the lamps inside one link of a chain: each separate piece of glowing glass, joined up when they touch. What is wider than a lamp is a window.
const found = new WeakMap();
// js/main.js looks for them beforehand, a chain link at a time
export function* findBulbs(z) { for (const k in z.chains) for (const c of z.chains[k]) { if (!found.has(c.node)) found.set(c.node, bulbs(c.node)); yield; } }
export function bulbs(node) {
  if (found.has(node)) return found.get(node);
  const v = V(), all = []; node.updateWorldMatrix(true, true); node.traverse((o) => { const n = o.isMesh ? [].concat(o.material)[0].name : ''; if (!/_glow$/.test(n) || /add_glow$/.test(n)) return; const P = o.geometry.attributes.position, I = o.geometry.index, id = new Int32Array(P.count), key = new Map(), up = [], W = [];
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); const k = Math.round(v.x * 100) + ',' + Math.round(v.y * 100) + ',' + Math.round(v.z * 100); let q = key.get(k); if (q === undefined) { q = up.length; key.set(k, q); up.push(q); W.push(v.clone()); } id[i] = q; }
    const root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, N = I ? I.count : P.count, at = (i) => id[I ? I.getX(i) : i]; for (let i = 0; i < N; i += 3) { const a = root(at(i)); up[root(at(i + 1))] = a; up[root(at(i + 2))] = a; }
    const H = new Map(); W.forEach((w, i) => { const r = root(i); if (!H.has(r)) H.set(r, new THREE.Box3()); H.get(r).expandByPoint(w); }); all.push(...H.values()); });
  const out = []; for (const b of all) { const q = out.find((c) => c.clone().expandByScalar(.12).intersectsBox(b)); if (q) q.union(b); else out.push(b); } return out.filter((b) => { const s = b.getSize(v), m = Math.max(s.x, s.y, s.z); return m > .08 && m < 1; }).map((b) => b.getCenter(V()));
}

// Mist lying on the water. It lives in the pass that draws light in the air (js/render.js), so it goes round everything and takes the lamps' colour.
function mist(st, z, T, off) { const M = st.vol.uMist; if (!M) return null; const C = st.vol.uMistCol.value, K = z.def.mist || {}; off.push(() => { M.value.w = 0; M.value.z = 0; }); return () => { const on = !z.game.takeover, f = G.uFlash.value.w; M.value.set(z.waterY ?? 0, K.high ?? .62, (K.lamps ?? 2.6) * T.mist * on, on); const c = G.uHazeCol.value; C.set(c.r, c.g, c.b).multiplyScalar((K.thick ?? .2) * T.mist * (1 + f * .7)); }; }

// At the waterline the moss breathes, brighter where the whale passes, and the light on the walls moves as light off water does.
function walls(z, S) {
  const u = { uWl: { value: new THREE.Vector4(z.waterY ?? 0, 1, 0, 0) }, uWhale0: { value: S.uWhale.value[0] }, uNoise: G.uNoise }, seen = new Set(); z.root.traverse((o) => { if (o.isMesh && !o.userData.vista) for (const m of [].concat(o.material)) if (m.isMeshStandardMaterial && m.userData.patched && !seen.has(m) && (/add_glow$/.test(m.name) || !m.transparent && !/_glow$/.test(m.name) && /^(facade|dressed|flags|brass|copper|copper2|bark|bones|moss_light)/.test(m.name))) seen.add(m); });
  const NET = `float up_ = vWP.y - uWl.x; if (up_ > -.3 && up_ < 5.) { vec3 wn_ = normalize((vec4(normal, 0.) * viewMatrix).xyz); vec2 q = abs(wn_.y) > .6 ? vWP.xz : vec2(dot(vWP.xz, vec2(wn_.z, -wn_.x)), up_ * .8); float t1 = uTime * .035;
        float a = texture2D(uNoise, q * .16 + vec2(t1, -t1 * .6)).r, b = texture2D(uNoise, q * .21 - vec2(t1 * .8, t1 * .5) + .37).r, net = pow(clamp(1. - abs(a - b) * 4.6, 0., 1.), 2.6); float k = exp(-max(up_, 0.) * .5) * smoothstep(-.3, .05, up_) * uWl.y * (abs(wn_.y) > .6 ? .35 : 1.);`;
  for (const m of seen) { const moss = m.name === 'moss_light', add = /add_glow$/.test(m.name), b = m.onBeforeCompile, k = m.customProgramCacheKey; m.onBeforeCompile = (s, r) => { b.call(m, s, r); Object.assign(s.uniforms, u); s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform vec4 uWl, uWhale0; uniform sampler2D uNoise;\nvoid main() {');
    if (moss) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float br = sin(uTime * .55 + dot(vWP.xz, vec2(.21, .13))) * .5 + .5, sp = texture2D(uNoise, vWP.xz * .9).r; vec3 dw = vWP - uWhale0.xyz; float near_ = uWhale0.w > 0. ? exp(-dot(dw, dw) / (2. + uWhale0.w * uWhale0.w * 2.)) : 0.; totalEmissiveRadiance *= (.34 + .5 * br * br) * (.35 + 1.1 * smoothstep(.3, .75, sp)) + near_ * 1.5; }`);
    else if (add) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { ${NET} totalEmissiveRadiance *= 1. + k * (net * 1.7 - .5); } }`);
    else s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { ${NET}
        reflectedLight.directDiffuse *= 1. + k * (net * 1.9 - .45); } }`); }; m.customProgramCacheKey = () => k.call(m) + (moss ? '-breath' : add ? '-lapglow' : '-lap'); m.needsUpdate = true; }
  return () => {};
}

// Leaves come loose from the trees and creepers near the robot, tumble down, and lie on the water or the stones for a while.
function leaves(z, T, S, add, R) {
  const g = z.game, from = [], v = V(); z.root.traverse((o) => { if (!o.isMesh || ![].concat(o.material).some((m) => m.name === 'leaf')) return; const P = o.geometry.attributes.position, step = Math.max(1, P.count / 160 | 0); for (let i = 0; i < P.count; i += step) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); if (v.y > (z.waterY ?? 0) + 2.6) from.push(v.clone()); } }); if (!from.length) return null;
  const n = T.leaf, a0 = new Float32Array(n * 4), a1 = new Float32Array(n * 4), geo = new THREE.InstancedBufferGeometry(); for (let i = 0; i < n; i++) a0[i * 4 + 3] = NEVER; const q = new THREE.PlaneGeometry(1, 1, 2, 1); geo.index = q.index; geo.setAttribute('position', q.attributes.position); const A = buf(a0, 4, 1), B = buf(a1, 4, 1); geo.setAttribute('a0', A); geo.setAttribute('a1', B); geo.instanceCount = n;
  const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, toneMapped: false, uniforms: S, vertexShader: `attribute vec4 a0, a1; uniform float uTime; uniform vec3 uAmb; uniform vec4 uFlash; ${LIT} varying vec2 q; varying vec3 vL, vW; varying float vT;
      void main(){ float age = uTime - a0.w, fall = a1.y, k = clamp(age / fall, 0., 1.), rest = max(0., age - fall), s1 = a1.z * 40., live = step(0., age) * smoothstep(0., .5, age) * (1. - smoothstep(9., 12., rest)); q = position.xy * 2.; vT = a1.z;
        float air = 1. - smoothstep(.94, 1., k), sw = min(age, fall); vec3 c = vec3(a0.x, mix(a0.y, a1.x, k), a0.z) + vec3(sin(sw * 1.3 + s1) * .5 + sw * .10, sin(sw * 2.6 + s1) * .10 * air, cos(sw * 1.1 + s1 * 2.) * .5 + sw * .05); c.xz += a1.w * rest * vec2(.045, .02);
        float p = (sin(sw * 1.3 + s1 + 1.5) * 1.1) * air, y = s1 + sw * .9 + rest * .03 * a1.w, w = sin(sw * 2.1 + s1) * .9 * air; vec3 l = vec3(position.x * .085, abs(position.x) * .045, position.y * .15) * (.8 + .5 * a1.z) * live;
        l.yz = mat2(cos(w), sin(w), -sin(w), cos(w)) * l.yz; l.xy = mat2(cos(p), sin(p), -sin(p), cos(p)) * l.xy; l.xz = mat2(cos(y), sin(y), -sin(y), cos(y)) * l.xz; vec3 P = c + l + vec3(0., .012, 0.); vW = P;
        vL = vec3(.060, .078, .098) * uAmb.z + lampsAt(P) * .9 + vec3(.5, .6, .9) * uFlash.w * .12; gl_Position = live <= 0. ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(P, 1.); }`,
      fragmentShader: `varying vec2 q; varying vec3 vL, vW; varying float vT; ${HAZE} void main(){ float w = .62 * (1. - q.y * q.y) * (1. - .35 * q.y); if (abs(q.x) > w) discard; vec3 c = mix(vec3(.10, .15, .07), vec3(.30, .17, .06), smoothstep(.3, .9, vT)) * (.8 + .4 * smoothstep(.0, .06, abs(q.x))); c *= vL * 3.4; c = mix(c, hazeColor(normalize(vW - cameraPosition)), hazeAmount(cameraPosition, vW)); gl_FragColor = vec4(c, 1.); }` });
  const mesh = add(geo, mat, 0); z.leaves = { from, a0, a1, mesh }; let i = 0, first = true, wait = 0, lx = 1e9, lz = 0; const near = [];
  return (dt) => {
    const t = now0(), p = g.player.p; if ((wait -= dt) < 0) { wait = 1; if (Math.hypot(p.x - lx, p.z - lz) > 14) first = true; lx = p.x; lz = p.z; near.length = 0; for (const f of from) if (Math.hypot(f.x - p.x, f.z - p.z) < 24 && Math.abs(f.y - p.y) < 16) near.push(f); } if (!near.length) return;
    let ch = 0; for (let k = 0; k < (first ? n : 4) && ch < 2 + (first ? n : 0); k++) { i = (i + 1) % n; const o = i * 4, end = a0[o + 3] + a1[o + 1] + 12, far = Math.hypot(a0[o] - p.x, a0[o + 2] - p.z) > 40; if (a0[o + 3] < NEVER && t < end && !far) continue; const f = near[Math.random() * near.length | 0], x = f.x + R(-.4, .4), w = f.z + R(-.4, .4), gd = z.col.ground(x, f.y - .3, w, 30, (q) => q.g === 1), wy = z.waterY ?? -1e9, y1 = gd && gd.y > wy ? gd.y : wy, h = f.y - .2 - y1; if (h < 1.2) continue; a0[o] = x; a0[o + 1] = f.y - .2; a0[o + 2] = w; const fall = h / R(.45, .75); a0[o + 3] = first ? t - R(0, fall + 10) : t + R(0, 6); a1[o] = y1; a1[o + 1] = fall; a1[o + 2] = Math.random(); a1[o + 3] = y1 === wy ? 1 : 0; ch++; }
    first = false; if (ch) A.needsUpdate = B.needsUpdate = true; };
}
const now0 = () => G.uTime.value;

// Small pale fish going round and round where the canals are deep. The water draws what is under it, so they are bent, dimmed and lit like the drowned streets.
function fish(z, T, S, add, R) {
  if (!z.vox) return null; const wy = z.waterY, L = Object.values(z.light).map((l) => l.p), spots = [], free = (x, w) => { for (let y = -1.7; y < -.35; y += .4) if (z.vox.get(x, wy + y, w)) return false; return true; };
  for (let i = 0; i < 1500 && spots.length < T.fish; i++) { const b = L[i % L.length], a = R(0, 6.283), r = R(2.5, 11), x = b.x + Math.cos(a) * r, w = b.z + Math.sin(a) * r; if (spots.some((s) => Math.hypot(s[0] - x, s[1] - w) < 9)) continue; let ok = free(x, w), rad = R(1.2, 2.2); for (let k = 0; k < 10 && ok; k++) ok = free(x + Math.cos(k * .628) * (rad + .4), w + Math.sin(k * .628) * (rad + .4)); if (ok) spots.push([x, w, rad]); }
  if (!spots.length) return null; const per = 9, n = spots.length * per, a0 = new Float32Array(n * 4), a1 = new Float32Array(n * 4); spots.forEach((s, j) => { const dir = R() < .5 ? -1 : 1, th = R(0, 6.28), sp = R(.35, .6), dy = R(-.55, -.28); for (let k = 0; k < per; k++) { const o = (j * per + k) * 4; a0[o] = s[0]; a0[o + 1] = wy + dy + R(-.22, .16); a0[o + 2] = s[1]; a0[o + 3] = s[2] * R(.72, 1.1); a1[o] = th + R(-.55, .55); a1[o + 1] = dir * sp / s[2]; a1[o + 2] = R(); a1[o + 3] = R(.7, 1.25); } });
  const P = [0, 0, .5, 0, .13, .08, .045, 0, .08, 0, -.13, .08, -.045, 0, .08, 0, 0, -.36, 0, .13, -.56, 0, -.12, -.54], geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); geo.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 1, 5, 2, 1, 5, 3, 2, 5, 4, 3, 5, 1, 4, 5, 6, 7]); geo.setAttribute('a0', buf(a0, 4)); geo.setAttribute('a1', buf(a1, 4)); geo.instanceCount = n;
  const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, toneMapped: false, uniforms: S, vertexShader: `attribute vec4 a0, a1; uniform float uTime; uniform vec3 uAmb; ${LIT} varying vec3 vW, vL;
      void main(){ float th = a1.x + a1.y * uTime + .25 * sin(uTime * .21 + a1.z * 20.), s = sign(a1.y), r = a0.w * (1. + .12 * sin(uTime * .37 + a1.z * 30.)); vec3 c = vec3(a0.x + cos(th) * r, a0.y + .07 * sin(uTime * .6 + a1.z * 50.), a0.z + sin(th) * r), f = vec3(-sin(th), 0., cos(th)) * s, rt = vec3(f.z, 0., -f.x);
        float bend = sin(position.z * 7. - uTime * 8. * a1.w + a1.z * 40.) * .05 * (.5 - position.z); vec3 l = position * .26 * a1.w; vec3 P = c + f * l.z + vec3(0., l.y, 0.) + rt * (l.x + bend * .3); vW = P; vL = lampsAt(P) * 1.4 + vec3(.05, .07, .09) * uAmb.z; gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`,
      fragmentShader: 'varying vec3 vW, vL; uniform float uTime; void main(){ vec3 n = normalize(cross(dFdx(vW), dFdy(vW))), v = normalize(cameraPosition - vW); if (dot(n, v) < 0.) n = -n; float up = .5 + .5 * n.y, g = pow(max(0., dot(n, normalize(v + vec3(.15, 1., .1)))), 14.); gl_FragColor = vec4(vL * (vec3(.32, .40, .42) * up + vec3(.9, 1., .95) * g * 9.) * 2.4, 1.); }' });
  const m = add(geo, mat, 0); z.fishAt = spots; return () => { m.visible = !z.game.takeover; };
}

// The tower shakes: grit falls from the ceilings after thunder, rain blows in at the openings, and the working lamps gutter in the draught.
function tower(z, self, emit, R, off, T) {
  const g = z.game, sky = g.sky, was = sky.onStrike, gusts = [], open = []; let shake = 0, k0 = 0, a = 0;
  const strike = (k) => { if (was) was(k); if ((z.dusk || 0) > .5 && !g.takeover) { shake = .35 + Math.random() * .5; k0 = k; } }; sky.onStrike = strike; off.push(() => { if (sky.onStrike === strike) sky.onStrike = was; });
  if (z.vox) for (let y = 7.5; y < 57; y += .6) for (let i = 0; i < 72; i++) { const t = i / 72 * 6.283, x = Math.cos(t), w = Math.sin(t); let hit = false; for (let r = 5.4; r < 12 && !hit; r += .25) hit = z.vox.get(x * r, y, w * r); if (!hit && !z.vox.get(x * 4.8, y, w * 4.8)) open.push({ p: V(x * 7.5, y, w * 7.5), in: V(-x, -.12, -w) }); }
  self.openings = open; const near = []; let wait = 0;
  return (dt) => {
    const p = g.player.p, t = now0(), in_ = z.dusk || 0, live = !g.takeover && !z.dawn;
    if (shake > 0 && (shake -= dt) <= 0) for (let c = 0; c < Math.round(7 * T.spark) + 2; c++) { const x = p.x + R(-4.5, 4.5), w = p.z + R(-4.5, 4.5); if (Math.hypot(x, w) > 8) continue; let y = p.y + 1; for (; y < p.y + 13 && !(z.vox && z.vox.get(x, y, w)); y += .35); if (y >= p.y + 13) continue; const y0 = Math.min(y - .15, p.y + R(2.4, 4.2)); /* a thin trickle; under a high roof it is seen where it comes down into the light */ for (let i = 0; i < 13 * Math.min(1.4, .5 + k0); i++) emit(0, x + R(-.16, .16), y0 + R(-.2, .2), w + R(-.16, .16), R(-.05, .05), R(-1.4, -.5), R(-.05, .05), R(3, 5), R(.010, .028), R(0, 1.3)); }
    if ((wait -= dt) < 0) { wait = .5; near.length = 0; if (in_ > .3 && live) for (const o of open) if (Math.abs(o.p.y - p.y - 1.2) < 4.5 && o.p.distanceTo(p) < 13) near.push(o); near.sort((q, r) => q.p.distanceToSquared(p) - r.p.distanceToSquared(p)); if (near.length > 9) near.length = 9; }
    if (near.length) { a += dt * (6 + 10 * T.spark) * in_; while (a > 1) { a--; const o = near[Math.random() * near.length | 0], s = R(.7, 1.7), q = o.p; emit(2, q.x + R(-.3, .3), q.y + R(-.3, .5), q.z + R(-.3, .3), o.in.x * s, o.in.y * s, o.in.z * s, R(1.8, 3), R(.8, 1.6)); for (let i = 0; i < 2; i++) emit(0, q.x + R(-.4, .4), q.y + R(-.3, .6), q.z + R(-.4, .4), o.in.x * s * 2.4, R(-.6, .2), o.in.z * s * 2.4, R(.8, 1.6), R(.007, .013)); } }
    for (const k in z.light) { const L = z.light[k]; if (!L.lit || L.kind === 'greatlamp' || L.kind === 'whale' || (L.mul !== undefined && !L.gust)) continue; L.gust = true; const s = L.seed * 7, n = Math.sin(t * 1.3 + s) * Math.sin(t * .47 + s * 2), f = smooth(.35, .9, n); L.mul = live ? 1 - f * (.28 + .22 * Math.sin(t * 19 + s) * Math.sin(t * 7.3 + s)) * (z.hush ?? 1) : 1; }
  };
}

// Under the projector the air is full of slow falling light, brightest where a beam passes through.
function stardust(z, T, S, add, R, emit) {
  const n = T.star, p = new Float32Array(n * 3), s = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const a = R(0, 6.283), r = Math.sqrt(R()); p[i * 3] = Math.cos(a) * r; p[i * 3 + 1] = R(); p[i * 3 + 2] = Math.sin(a) * r; s[i * 2] = R(); s[i * 2 + 1] = R(); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('r', new THREE.BufferAttribute(s, 2));
  const u = { uTime: G.uTime, uH: S.uH, uDome: G.uDome, uOutDir: G.uOutDir, uCorr: G.uCorr, uProjPos: G.uProjPos, uProjOn: G.uProjOn, uStarRot: G.uStarRot, uStarMap: G.uStarMap, uFigMap: G.uFigMap, uBeamMap: G.uBeamMap, uLow: { value: z.spawn.y } };
  const mat = glowMat({ uniforms: u, vertexShader: `attribute vec2 r; uniform float uTime, uH, uLow; uniform samplerCube uBeamMap; ${REGION}${PROJ} varying vec3 vC;
      void main(){ float H = uDome.y + uDome.w * .92 - uLow, y = fract(position.y - uTime * mix(.006, .014, r.x)), h = uLow + y * H, R = uDome.w * .9 * sqrt(max(.02, 1. - pow(max(0., h - uDome.y) / uDome.w, 2.))); vec3 P = vec3(uDome.x + position.x * R, h, uDome.z + position.z * R) + vec3(sin(uTime * .13 + r.x * 50.), 0., cos(uTime * .11 + r.y * 50.)) * .35;
        vec4 mv = viewMatrix * vec4(P, 1.); float z = -mv.z; gl_Position = projectionMatrix * mv; gl_PointSize = 1.; vC = vec3(0.); vec3 L = P - uProjPos; float d = length(L); vec2 b = textureLod(uBeamMap, uStarRot * L, 1.).rg; float on = max(uProjOn.x, uProjOn.z);
        vec3 c = (b.x * STAR_WARM + b.y * STAR_COOL) * 3.2 / (1. + d * d * .02) + mix(STAR_COOL, STAR_WARM, step(.7, r.x)) * .10; float tw = pow(.5 + .5 * sin(uTime * mix(.8, 2.6, r.y) + r.x * 70.), 3.); float px = uH * mix(.006, .014, r.y * r.y) / z, s = clamp(px, 1.7, 12.); gl_PointSize = s;
        vC = c * on * (.25 + 1.2 * tw) * min(1., px * px / (s * s) + .1) * smoothstep(0., .06, y) * smoothstep(1., .92, y) * smoothstep(.3, 1.2, z); if (on < .01 || vC.r + vC.g + vC.b < .002) gl_Position = vec4(2., 2., 2., 1.); }`,
    fragmentShader: 'varying vec3 vC; void main(){ vec2 q = abs(gl_PointCoord - .5) * 2.; float d = dot(q, q); float a = exp(-d * 5.) + .35 * max(0., 1. - q.x * 9.) * (1. - q.y) + .35 * max(0., 1. - q.y * 9.) * (1. - q.x); gl_FragColor = vec4(vC * a * step(d, 1.6), 1.); }' });
  mat.points = true; const m = add(geo, mat, 16); let a = 0, was = 0; return (dt) => { const P = G.uProjOn.value; m.visible = Math.max(P.x, P.z) > .01; // and grit from the seam as the dome opens
    const k = z.sunK || 0; if (k > was + 1e-4 && k < .98) { a += dt * 90 * T.spark; while (a > 1) { a--; /* along the two edges of the opening */ const e = R(.25, 1.35), s = (Math.random() < .5 ? -1 : 1) * (.06 + .16 * k) + R(-.02, .02), h = z.domeR * .95 * Math.cos(e), o = z.out, x = o.x * Math.cos(s) - o.z * Math.sin(s), w = o.x * Math.sin(s) + o.z * Math.cos(s); emit(0, z.center.x + x * h, z.center.y + Math.sin(e) * z.domeR * .95, z.center.z + w * h, -x * R(.1, .8), -.6, -w * R(.1, .8), R(4, 7), R(.022, .055)); } } was = k; };
}
const glowMat = (o) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, ...o });
void damp;
