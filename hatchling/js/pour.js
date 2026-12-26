// The pour of light: the one thing the player does, dozens of times. Liquid light leaves the robot's scoops, bows out round its body
// (so it can be seen from behind), and drops into the lamp, whose glass fills from the bottom until it catches.
// Three sizes: a snack takes one strand from one hand, a key lamp both hands, a big lamp both hands and the robot's own lamp.
// While it pours the robot's light sinks; a little of that comes back afterwards. Also here: the light the whale drinks.
//   pts, rib  groups that hold everything drawn (main.js hides them while it takes pictures of a room)
//   update(dt, on, a, c, h)  once a tick, after the robot and the zone. a: the robot's lamp, c: what is being lit, h: picture height
import * as THREE from 'three';
import { G, damp, clamp, lerp, smooth } from './glsl.js';

const V3 = THREE.Vector3, NS = 3, UP = new V3(0, 1, 0), v0 = new V3(), v1 = new V3(), v2 = new V3(), fw = new V3(), sd = new V3();
// n strands, w half width, speed m/s, dip: how far the robot's light sinks while pouring, pop: size of the moment it catches (m)
const SIZE = { snack: { n: 1, w: .021, speed: 5.2, dip: .07, pop: .8, bow: .8 }, key: { n: 2, w: .029, speed: 4.2, dip: .20, pop: 1.7, bow: 1 }, big: { n: 3, w: .038, speed: 3.6, dip: .36, pop: 3, bow: 1.15 }, gift: { n: 3, w: .046, speed: 2.6, dip: 0, pop: 0, bow: 1.3 }, miss: { n: 1, w: .027, speed: 4.6, dip: 0, pop: 0, bow: 1.5, up: .5 } };
const KIND = { snack: 'snack', feeder: 'key', keylamp: 'key', biglamp: 'big', greatlamp: 'big', heart: 'big', egg: 'big', whale: 'gift' };

// ---- the one rule for what can be lit from where. zone.js asks it for the pour (target) and main.js for the button picture (pours), so they always agree.
// Within reach nothing else is asked of the player: which way the robot faces does not matter (it turns), nor does the lamp's own dish or foot.
// Only a real wall, floor or closed gate stops it.
const ln = new V3(), top = new V3();
const open = (z, a, b, end) => { ln.subVectors(b, a); const d = ln.length(); return d - end < .02 || !z.col.ray(a.x, a.y, a.z, ln.x / d, ln.y / d, ln.z / d, d - end, (t) => t.g === 1); };
export function canPour(z, L, chest) {
  if (!L || L.lit || L.off || (L.def.hush && z.isLocked(L))) return false; const p = L.p, dy = p.y - chest.y, d = p.distanceTo(chest); if (d > (L.def.reach || 3.4) || dy > (L.def.rise ?? 9)) return false; if (d < .9) return true;
  const own = Math.abs(dy) > 2.2 ? .5 : (L.def.reach || 0) > 7 ? 99 : (L.def.reach || 0) > 6 ? 2 : 1.1; // how far from the flame the lamp itself may stand in the way. Not so from another floor
  if (open(z, chest, p, own)) return true; top.addVectors(chest, p).multiplyScalar(.5); top.y = Math.max(chest.y, p.y) + .55; if (open(z, chest, top, 0) && open(z, top, p, own)) return true; // straight, or over the top as the light goes
  for (const s of [.7, -.7]) { top.addVectors(chest, p).multiplyScalar(.5); top.x += (p.z - chest.z) / d * s; top.z -= (p.x - chest.x) / d * s; top.y += .2; if (open(z, chest, top, 0) && open(z, top, p, own)) return true; } return false; // or round either side of a post, as it does from the hands
}
export function pourTarget(z, chest, fwd, yaw) { // which of them: the near, the faced, the needed, and the one already begun
  let best = null, bs = 1e9; const next = z.next && z.next(), held = z.game && z.game.pourL, l = Math.hypot(fwd.x, fwd.z) || 1;
  for (const k in z.light) { const L = z.light[k]; if (L.lit || L.off) continue; const dx = L.p.x - chest.x, dz = L.p.z - chest.z, h = Math.hypot(dx, dz) || .01, f = Math.max((dx * Math.sin(yaw) + dz * Math.cos(yaw)) / h, (dx * fwd.x + dz * fwd.z) / (h * l)), must = !L.def.optional && !z.isLocked(L), s = L.p.distanceTo(chest) * (1.6 - f * .6) * (L.id === next ? .6 : 1) * (L === held ? .4 : 1) - (must ? 1e3 : 0); /* a needed lamp in reach wins over any small one, near or faced */ if (L.def.optional && L !== held && f < .75 && h > 1.8) continue; /* never swings round to a small lamp the player is not looking at */ if (s < bs && canPour(z, L, chest)) { bs = s; best = L; } }
  return best;
}

const CURVE = `uniform vec3 P0[${NS}], P1[${NS}], P2[${NS}], P3[${NS}]; uniform float uLen[${NS}], uTime, uHead, uTail, uN;
  vec3 bez(int i, float t){ float u = 1. - t; vec3 p = u*u*u*P0[i] + 3.*u*u*t*P1[i] + 3.*u*t*t*P2[i] + t*t*t*P3[i]; float e = sin(t * 3.1416), a = uTime * 2.3 + float(i) * 2.1 - t * 5.; return p + vec3(sin(a), cos(a * 1.31) * .6, cos(a * .87)) * (.022 + .012 * float(i)) * e; }`;
const mat = (o) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, toneMapped: false, ...o }); // colour adds, alpha covers: bright without washing out to white

export class Pour {
  constructor(scene, n = 420) {
    const arr = () => Array.from({ length: NS }, () => new V3());
    this.u = { P0: { value: arr() }, P1: { value: arr() }, P2: { value: arr() }, P3: { value: arr() }, uLen: { value: [1, 1, 1] }, uN: { value: 1 }, uTime: G.uTime, uNoise: G.uNoise, uH: { value: 1000 }, uHead: { value: 0 }, uTail: { value: 0 }, uW: { value: .03 }, uFlow: { value: 0 }, uFloor: { value: 0 }, uK: { value: 0 }, uOn: { value: new THREE.Vector2(-9, -9) } };
    this.pts = new THREE.Group(); this.rib = new THREE.Group(); const add = (g, o, r = 20) => { o.frustumCulled = false; o.renderOrder = r; g.add(o); return o; };
    this.strand = add(this.rib, this.ribbon()); this.drops = add(this.pts, this.droplets(n)); this.sparks = add(this.pts, this.lights(), 21); this.fill = add(this.rib, this.glass(), 19); this.floor = add(this.rib, this.ring(), 18); this.sip = add(this.pts, this.motes(), 21);
    for (const o of [this.fill, this.floor, this.sip]) o.visible = false;
    scene.add(this.pts, this.rib); this.k = 0; this.dip = 0; this.L = null; this.size = SIZE.key; this.hand = 0; this.box = new WeakMap(); this.pop = null; this.drink = null; this.fed = null; this.heat = [0, 0, 0]; this.t = 0;
  }

  // ---- what is drawn
  ribbon() {
    const m = 56, pos = new Float32Array(m * 2 * NS * 3), id = []; for (let s = 0, j = 0; s < NS; s++) for (let i = 0; i < m; i++) { const b = (s * m + i) * 2; for (const y of [-1, 1]) { pos[j++] = i / (m - 1); pos[j++] = y; pos[j++] = s; } if (i) id.push(b - 2, b - 1, b, b, b - 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(id);
    return new THREE.Mesh(g, mat({ uniforms: this.u, side: THREE.DoubleSide,
      vertexShader: `${CURVE} uniform float uW, uFlow; uniform sampler2D uNoise; varying vec3 q; varying float vW;
        void main(){ int i = int(position.z + .5); float t = position.x, L = uLen[i]; vec3 p = bez(i, t), d = bez(i, min(1., t + .015)) - bez(i, max(0., t - .015)); vec3 s = normalize(cross(d, cameraPosition - p) + 1e-6);
          float bead = texture2D(uNoise, vec2((t * L - uFlow) * .30 + float(i) * .37, .31)).r, lead = exp(-pow((t - uHead + .03) * L * 7., 2.)), last = exp(-pow((t - uTail - .03) * L * 9., 2.)) * step(.001, uTail);
          float w = uW * (i == 1 ? .74 : 1.) * mix(1.2, .55, smoothstep(0., .75, t)) * mix(.42, 1.75, smoothstep(.25, .75, bead)) * (1. + lead * .9 + last * .5) * smoothstep(-.01, .05, t - uTail) * smoothstep(.0, .035, uHead - t);
          vW = float(i) < uN ? w : 0.; p += s * position.y * (vW * 3.6 + .004); q = vec3(t, position.y, t * L - uFlow); gl_Position = float(i) < uN ? projectionMatrix * viewMatrix * vec4(p, 1.) : vec4(2., 2., 2., 1.); }`,
      fragmentShader: `varying vec3 q; varying float vW; uniform float uTime, uK, uHead, uTail; uniform sampler2D uNoise;
        void main(){ if (q.x > uHead || q.x < uTail) discard; float n = texture2D(uNoise, vec2(q.z * .28, q.y * .05 + uTime * .04)).r, m = texture2D(uNoise, vec2(q.z * 1.3, q.y * .22 + .5)).b;
          float y = abs(q.y + (n - .5) * .08) * 3.6, body = smoothstep(1.06, .80, y), z = sqrt(max(0., 1. - y * y)), near = mix(1.25, .58, smoothstep(0., .7, q.x));
          vec3 c = mix(vec3(1., .27, .035) * .95, vec3(1., .50, .13) * 2.1, z * z); c = mix(c, vec3(1., .74, .38) * 4.6, smoothstep(.62, 1.02, z * (.45 + .85 * m)));   // amber skin, hot heart, and brighter gouts running through it
          float sk = 1. - abs(q.y), glow = sk * sk * sk * .34; gl_FragColor = vec4((c * body + vec3(1., .46, .14) * glow * (1. - body)) * near * uK, body * .72 * uK); }` }));
  }
  droplets(n) {
    const g = new THREE.BufferGeometry(), r = new Float32Array(n * 4); for (let i = 0; i < r.length; i++) r[i] = Math.random(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('r', new THREE.BufferAttribute(r, 4)); this.nDrops = n;
    return new THREE.Points(g, mat({ uniforms: this.u, blendDst: THREE.OneFactor,
      vertexShader: `attribute vec4 r; ${CURVE} uniform float uH, uFlow, uFloor, uK, uW; uniform vec2 uOn; varying vec3 c;
        void main(){ int i = int(r.w * uN * .999); float L = uLen[i], a, size; vec3 p;
          if (r.y < .55) { // carried along the skin of the stream
            float t = fract(uFlow / L * mix(.7, 1.1, r.z) + r.x); vec3 d = normalize(bez(i, min(1., t + .02)) - bez(i, max(0., t - .02)) + 1e-5), s = normalize(cross(d, vec3(.13, 1., .07))), u = cross(s, d); float an = r.z * 6.2832 + t * 9.;
            p = bez(i, t) + (s * cos(an) + u * sin(an)) * uW * (1.1 + 2.6 * r.z * r.z) * (.4 + sin(t * 3.1416)); a = step(uTail, t) * step(t, uHead) * smoothstep(0., .06, t) * smoothstep(1., .9, t) * (.25 + r.z); size = mix(.006, .013, r.x * r.x);
          } else { // shaken off: it flies, falls, and goes out on the floor
            float T = mix(.55, 1.05, r.z), cyc = uTime / T + r.x, age = fract(cyc) * T, born = uTime - age, s0 = fract(r.x * 7.3 + floor(cyc) * .618) * .8; vec3 d = bez(i, min(1., s0 + .03)) - bez(i, s0); d /= max(length(d), 1e-4); vec3 o = vec3(fract(r.x * 31.) - .5, fract(r.z * 17.) * .7, fract(r.y * 23.) - .5);
            p = bez(i, s0) + (d * 1.1 + o * .8) * age; p.y -= 3.4 * age * age; float under = uFloor + .012 - p.y; p.y = max(p.y, uFloor + .012); a = step(uOn.x + .12 + s0 * .3, born) * step(born, uOn.y) * smoothstep(1., .35, age / T) * smoothstep(.35, .0, under) * smoothstep(0., .04, age) * .9; size = mix(.007, .017, r.z * r.x); }
          c = mix(vec3(1., .42, .10), vec3(1., .74, .36), r.z) * a * 6.; vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = a > .002 ? projectionMatrix * mv : vec4(2., 2., 2., 1.); gl_PointSize = clamp(uH * size / -mv.z, 1.6, 34.); }`,
      fragmentShader: `varying vec3 c; void main(){ float v = max(0., 1. - length(gl_PointCoord - .5) * 2.); gl_FragColor = vec4(c * (v * v + step(.62, v) * .6), 0.); }` }));
  }
  lights() { // soft lights: a brimming scoop on either side, the lamp's mouth, the place the stream lands
    const g = new THREE.BufferGeometry(); this.sp = new Float32Array(12); this.sc = new Float32Array(16); g.setAttribute('position', new THREE.BufferAttribute(this.sp, 3)); g.setAttribute('q', new THREE.BufferAttribute(this.sc, 4)); // q: size, bright, pull toward the eye, star
    return new THREE.Points(g, mat({ uniforms: { uH: this.u.uH }, blendDst: THREE.OneFactor,
      vertexShader: `attribute vec4 q; uniform float uH; varying vec2 v; void main(){ vec4 mv = viewMatrix * vec4(position, 1.); mv.xyz *= 1. - min(.5, q.z / max(.1, -mv.z)); v = q.yw; gl_Position = q.y > .002 ? projectionMatrix * mv : vec4(2., 2., 2., 1.); gl_PointSize = min(uH * q.x / -mv.z, 900.); }`,
      fragmentShader: `varying vec2 v; void main(){ vec2 p = gl_PointCoord * 2. - 1.; float d = length(p), e = max(0., 1. - d); float a = e * e * e * .5 + exp(-d * d * 22.) * .8 + v.y * e * e * exp(-abs(p.y) * 16.) * .5; gl_FragColor = vec4(mix(vec3(1., .42, .11), vec3(1., .78, .46), exp(-d * d * 14.)) * a * v.x, 0.); }` }));
  }
  glass() { // the light standing in the lamp's glass
    this.f = { uFill: { value: 0 }, uK: { value: 0 }, uTime: G.uTime, uNoise: G.uNoise, uSlosh: { value: 0 } };
    return new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), mat({ uniforms: this.f,
      vertexShader: `varying vec3 l, n, e; void main(){ l = position; vec4 w = modelMatrix * vec4(position, 1.); n = normalize(mat3(modelMatrix) * (normal / vec3(dot(modelMatrix[0].xyz, modelMatrix[0].xyz), dot(modelMatrix[1].xyz, modelMatrix[1].xyz), dot(modelMatrix[2].xyz, modelMatrix[2].xyz)))); e = cameraPosition - w.xyz; vec4 mv = viewMatrix * w; mv.xyz *= .985; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 l, n, e; uniform float uFill, uK, uTime, uSlosh; uniform sampler2D uNoise;
        void main(){ float top = uFill * 2. - 1. + sin(l.x * 4. + uTime * 7.) * .05 * uSlosh + sin(l.z * 5. - uTime * 5.3) * .04 * uSlosh, d = top - l.y; if (d < 0.) discard;
          float f = max(0., dot(normalize(n), normalize(e))), w = texture2D(uNoise, vec2(l.x * .3 + l.z * .2, l.y * .3 - uTime * .12)).r, skin = exp(-d * 13.);
          vec3 c = mix(vec3(1., .30, .05) * .9, vec3(1., .56, .19) * 2.6, f * f * (.5 + w)); c += vec3(1., .78, .46) * skin * 3.2; float a = (.55 + .3 * f) * uK; gl_FragColor = vec4(c * uK, a); }` }));
  }
  ring() { // the moment it catches, on the floor: a ring that runs out, a pool of light that stays a little longer
    this.r = { uA: { value: 1 }, uS: { value: 1 } }; const g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2);
    return new THREE.Mesh(g, mat({ uniforms: { ...this.r, uNoise: G.uNoise }, blendDst: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: `varying vec2 q; varying vec3 w; void main(){ q = position.xz; vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
      fragmentShader: `varying vec2 q; varying vec3 w; uniform float uA, uS; uniform sampler2D uNoise;
        void main(){ float d = length(q); if (d > 1.) discard; float n = texture2D(uNoise, w.xz * .35).r, k = clamp(uA / .5, 0., 1.), r = 1. - pow(1. - k, 2.2), x = (d - r * .9 + (n - .5) * .07) * uS;
          float ring = exp(-x * x * mix(420., 26., sqrt(k))) * pow(1. - k, 2.6) * .85 * smoothstep(.22, .60, n) + exp(-max(0., -x) * 1.4) * smoothstep(.35, -.5, x) * (1. - k) * .12, pool = pow(1. - d, 2.4) * smoothstep(0., .12, uA) * pow(1. - uA, 2.) * .26;
          gl_FragColor = vec4(mix(vec3(1., .42, .12), vec3(1., .70, .36), ring) * (ring + pool) * (.55 + .9 * n), 0.); }` }));
  }
  motes() { // light drunk by the whale: drawn off the lamp in a widening swirl, in at the mouth, down to the heart
    const n = 420, g = new THREE.BufferGeometry(), r = new Float32Array(n * 4); for (let i = 0; i < r.length; i++) r[i] = Math.random(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('r', new THREE.BufferAttribute(r, 4));
    this.s = { A: { value: new V3() }, M: { value: new V3() }, H: { value: new V3() }, uT: { value: 0 }, uEnd: { value: 1 }, uSz: { value: 1 }, uH: this.u.uH };
    return new THREE.Points(g, mat({ uniforms: this.s, blendDst: THREE.OneFactor,
      vertexShader: `attribute vec4 r; uniform vec3 A, M, H; uniform float uT, uEnd, uSz, uH; varying vec3 c;
        void main(){ float T = mix(.8, 1.25, r.y), x = uT / T + r.x - 1., age = fract(x), born = uT - age * T; float t = age * 1.28, D = distance(A, M); vec3 d = normalize(M - A + 1e-4), s = normalize(cross(d, vec3(.1, 1., .05))), u = cross(s, d); float k = min(t, 1.), e = k * k * (1.6 - .6 * k);
          vec3 p = mix(A, M, e); p.y += sin(e * 3.1416) * D * .13; float an = r.z * 6.2832 + k * k * 7., rad = (.05 + .16 * r.w * r.w) * min(1.2, D * .55 + .15) * sin(min(1., k * 1.02) * 3.1416) * (1. - k * .55) + .05 * (1. - k) * r.w; p += (s * cos(an) + u * sin(an)) * rad; if (t > 1.) p = mix(M, H, (t - 1.) / .28);
          float a = step(0., x) * step(born, uEnd) * step(0., born) * smoothstep(0., .10, age) * smoothstep(1., .92, age); c = mix(vec3(1., .36, .08), vec3(1., .62, .26), k * .5 + r.y * .5) * a * (3. + 2.4 * k); vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = a > .002 ? projectionMatrix * mv : vec4(2., 2., 2., 1.); gl_PointSize = clamp(uH * mix(.008, .022, r.w * r.z) * uSz / -mv.z, 1.6, 40.); }`,
      fragmentShader: `varying vec3 c; void main(){ float v = max(0., 1. - length(gl_PointCoord - .5) * 2.); gl_FragColor = vec4(c * (v * .5 + v * v * v * 1.3), 0.); }` }));
  }

  // ---- where the glass is: the points of the lamp's glowing part that lie round the place it is fed
  glassOf(L) {
    let b = this.box.get(L); if (b) return b; b = { c: L.p.clone(), s: new V3(.12, .15, .12) }; const X = new THREE.Box3(), ms = [], names = L.mats ? L.mats.map((m) => m.name) : [];
    if (L.node) L.node.traverse((o) => { if (o.isMesh && /_glow/.test([].concat(o.material)[0].name) && !/add_glow/.test([].concat(o.material)[0].name)) ms.push(o); });
    if (!ms.length && G_()) G_().zone.root.traverse((o) => { if (o.isMesh && names.includes([].concat(o.material)[0].name) && !/add_glow/.test([].concat(o.material)[0].name)) ms.push(o); });
    let best = null, bd = 1e9; const pts = []; for (const o of ms) { o.updateWorldMatrix(true, false); const P = o.geometry.attributes.position, st = Math.max(1, Math.floor(P.count / 1500)); for (let i = 0; i < P.count; i += st) { const p = new V3().fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld), d = p.distanceToSquared(L.p); pts.push(p); if (d < bd) { bd = d; best = p; } } }
    if (best && bd < 1) { for (const p of pts) if (p.distanceToSquared(L.p) < Math.max(.09, bd * 2.2)) X.expandByPoint(p); X.getCenter(b.c); X.getSize(b.s).multiplyScalar(.5); b.s.set(clamp(b.s.x, .05, .34), clamp(b.s.y, .06, .4), clamp(b.s.z, .05, .34)); }
    this.box.set(L, b); return b;
  }
  scoop(D, side) { // the bowl of a hand, in the world
    const H = (this.hands || (this.hands = {}))[side] || (this.hands[side] = {}); if (H.D !== D) { H.D = D; H.o = D.group.getObjectByName('hand_' + side + '_1') || D.group.getObjectByName('hand_' + side); if (H.o) { H.o.updateWorldMatrix(true, true); H.c = new V3(); if (H.o.geometry) { H.o.geometry.computeBoundingBox(); H.o.geometry.boundingBox.getCenter(H.c); } } }
    if (!H.o) return null; H.o.updateWorldMatrix(true, false); return (H.w || (H.w = new V3())).copy(H.c).applyMatrix4(H.o.matrixWorld);
  }

  aim(a, c, L) {
    const u = this.u, S = this.size, g = G_(), R = g && g.robot, D = R && R.m && R.m.D, C = v2.copy(c); if (L && L.kind === 'whale' && g.pet.lips) g.pet.lips(C); else if (L && L.mats && L.mats.length) { const b = this.glassOf(L); C.copy(b.c); C.y += b.s.y * .25; }
    fw.subVectors(C, a); const dist = fw.length(); fw.y = 0; const flat = fw.length(); fw.multiplyScalar(1 / Math.max(flat, .001)); sd.crossVectors(UP, fw); u.uN.value = S.n;
    for (let i = 0; i < S.n; i++) {
      const side = i === 2 ? 0 : S.n === 1 ? this.hand : i ? 1 : -1, P0 = u.P0.value[i], P1 = u.P1.value[i], P2 = u.P2.value[i], P3 = u.P3.value[i]; let h = null;
      if (side && D) { const l = this.scoop(D, 'L'), r = this.scoop(D, 'R'); if (l && r) h = v0.subVectors(l, r).dot(sd) * side > 0 ? l : r; } if (h) P0.copy(h).addScaledVector(UP, .02); else P0.copy(a).addScaledVector(fw, .12).addScaledVector(UP, .10); P3.copy(C);
      const lop = side * this.hand > 0 ? 1.12 : .58, bow = S.bow * side * lop, rise = side && S.n > 1 ? (lop > 1 ? -.05 : .20) : 0; P1.copy(P0).addScaledVector(sd, bow * (.30 + .06 * dist)).addScaledVector(UP, .24 + .14 * dist + rise + (side ? 0 : .22) + (S.up || 0)).addScaledVector(fw, .02 + .16 * flat);
      P2.copy(C).addScaledVector(sd, bow * (.16 + .05 * dist)).addScaledVector(UP, .20 + .10 * dist + rise * .8 + (S.up || 0) * 1.5).addScaledVector(fw, -.26 * flat - .06);
      u.uLen.value[i] = (P0.distanceTo(P1) + P1.distanceTo(P2) + P2.distanceTo(P3) + P0.distanceTo(P3)) / 2;
    }
  }

  catches(L) { // it lights
    const S = this.size, g = G_(), z = g && g.zone; if (!S.pop || !z) return; { const o = this.pop; if (o && o.light && o.light.own === o.L) o.light.l.position.copy(o.base); } const b = this.glassOf(L), P = this.pop = { L, t: 0, S, c: b.c, light: null, base: new V3() };
    const q = z.col && z.col.ground(b.c.x, b.c.y, b.c.z, 5.5) || (z.col && z.col.ground(L.p.x + fw.x * -.5, L.p.y, L.p.z - fw.z * .5, 5.5)); P.floor = !!q; if (q) { this.floor.position.set(b.c.x, Math.max(q.y > g.player.p.y + .35 && q.y < b.c.y - .5 ? g.player.p.y : q.y, -1e6) + .025, b.c.z); this.floor.scale.setScalar(S.pop * 1.7); this.r.uS.value = S.pop * 1.7; }
    const A = z.ambient; if (A && A.dust) A.dust(b.c, .16, S.n * 5, .25); // what had settled on it jumps. Its moths find a lit lamp by themselves
  }

  // the button is pressed with nothing in reach: a little light leaps toward the nearest lamp, falls short and is gone. It costs nothing
  short(dt, on, a, g, z) {
    const I = g && g.lastInput, want = !!(I && I.light && g.control && !g.riding && !g.held && !g.takeover && z); if (!want) { this.try = 0; return this.sh = null; }
    if (on) { this.try = -1; return this.sh = null; } if (this.try < 0) return this.sh = null; /* it has just lit something: not a miss */ this.try = (this.try || 0) + dt; if (this.try < .08) return null; const t = (this.try - .08) % 1.9, X = this.sh || (this.sh = { p: new V3(), n: -1 }), n = Math.floor((this.try - .08) / 1.9);
    if (X.n !== n) { X.n = n; let L = null, bd = 18; const nx = z.next && z.next(), yw = g.cam ? g.cam.yaw : g.robot.yaw; for (const k in z.light) { const q = z.light[k]; if (q.lit || q.off || (q.def.hush && z.isLocked(q))) continue; const f = Math.cos(Math.atan2(q.p.x - a.x, q.p.z - a.z) - yw); if (q.def.optional && f < .75) continue; const d = q.p.distanceTo(a) * (1.6 - .6 * f) * (q.id === nx ? .5 : q.def.optional ? 1.5 : 1); if (d < bd) { bd = d; L = q; } } const P = g.player.p; if (L) v1.subVectors(L.p, a).setY(0).normalize(); else v1.set(Math.sin(R_(g)), 0, Math.cos(R_(g))); X.yaw = Math.atan2(v1.x, v1.z); const D = L ? Math.min(3.2, Math.hypot(L.p.x - a.x, L.p.z - a.z) * .58) : 1.2, h = z.col.ray(a.x, a.y, a.z, v1.x, 0, v1.z, D + .2), l = h ? Math.max(.3, h.d - .15) : D; X.p.set(P.x + v1.x * l, a.y, P.z + v1.z * l); const q = z.col.ground(X.p.x, a.y, X.p.z, 3); X.p.y = q ? q.y + .02 : Math.max(P.y - 1.2, z.waterY ?? -1e9); }
    const w = g.player.v; if (Math.hypot(w.x, w.z) < .4) { let d = X.yaw - g.robot.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); g.robot.yaw += d * (1 - Math.exp(-dt * 8)); } return t < 1 ? X.p : null;
  }

  update(dt, on, a, c, h) {
    const u = this.u, g = G_(), R = g && g.robot, z = g && g.zone; this.t += dt; u.uH.value = h; let S_ = null; try { S_ = this.short(dt, on, a, g, z); } catch (e) { if (!this.shE) { this.shE = true; console.warn('[pour]', e); } } if (S_) { on = true; c = S_; } const L = S_ ? null : on ? (g && g.pourL) || this.L : null, now = G.uTime.value;
    if (this.zone !== z) { this.zone = z; this.pop = this.drink = this.fed = this.armed = null; }
    // the last one has caught (it may go straight on to the next with the button still held)
    if (this.armed && this.armed.lit) { const l = this.armed; this.armed = null; if (l.kind !== 'whale') { this.fed = l; this.catches(l); } }
    // a new target
    if (on && (L !== this.L || !this.on)) { this.size = SIZE[S_ ? 'miss' : (L && KIND[L.kind]) || 'key']; if (L !== this.L || u.uTail.value > .5) { u.uHead.value = u.uTail.value = 0; this.hand = this.hand > 0 ? -1 : 1; } u.uTail.value = 0; u.uOn.value.set(now, 1e9); if (L && !L.lit) this.armed = L; }
    if (!on && this.on) u.uOn.value.y = now;
    this.on = on; if (on) { this.L = L; this.aim(a, c, L); } const S = this.size, len = Math.max(.4, u.uLen.value[0]);
    // it runs out along its curve, and when let go the end of it runs after
    u.uHead.value = Math.min(1.02, u.uHead.value + (on || u.uHead.value > .02 ? dt * S.speed / len : 0)); if (!on) u.uTail.value = Math.min(1.02, u.uTail.value + dt * S.speed * 1.5 / len); u.uFlow.value += dt * S.speed * .62; if (u.uFlow.value > 1e4) u.uFlow.value = 0;
    const run = on || u.uTail.value < 1.01 && this.k > .01, level = R ? R.level : 1, gift = S === SIZE.gift, q = this.L ? this.L.charge : 0; this.k = run ? damp(this.k, 1, 14, dt) : 0; if (!run) u.uHead.value = 0;
    // what the light goes to should be seen: the view comes round to it by itself, unless the player is steering it
    { const C = g && g.cam, to = S_ ? this.sh && this.sh.yaw : on && L && L.kind !== 'whale' ? Math.atan2(L.p.x - a.x, L.p.z - a.z) : null; if (C && to != null && !C.shot && !C.track && !g.takeover && C.idle > .3) { let d = to - C.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); const over = Math.abs(d) - .42; if (over > 0) C.yaw += Math.sign(d) * Math.min(over * (1 - Math.exp(-dt * 2.6)), dt * 2.4); } }
    const last = gift ? smooth(1, .72, q) : 1, str = lerp(.6, 1, smooth(.02, .45, level)) * (gift ? lerp(.22, 1, last) * (1 + .10 * Math.sin(now * 3.1)) : lerp(1, 1.12, q)); u.uW.value = S.w * str; u.uK.value = this.k * (gift ? lerp(.55, 1, last) : 1); u.uFloor.value = g ? g.player.p.y : a.y - .6;
    this.strand.visible = run; this.drops.visible = run || now - u.uOn.value.y < 1.1; const low = g && g.qName === 'low'; this.drops.geometry.setDrawRange(0, Math.round(this.nDrops * (low ? .4 : 1) * clamp(S.n * .36, .3, 1)));
    // soft lights: hands brim, the landing place burns
    const sp = this.sp, sc = this.sc, B = this.L && this.L.mats && this.L.mats.length ? this.glassOf(this.L) : null, put = (i, p, size, k, pull, star = 0) => { if (p) { sp[i * 3] = p.x; sp[i * 3 + 1] = p.y; sp[i * 3 + 2] = p.z; } sc[i * 4] = size; sc[i * 4 + 1] = p ? k : 0; sc[i * 4 + 2] = pull; sc[i * 4 + 3] = star; }, D = R && R.m && R.m.D;
    const fl = .9 + .1 * Math.sin(now * 23) * Math.sin(now * 13); for (let i = 0; i < 2; i++) { const side = i ? 1 : -1, want = on && (S.n > 1 || side === this.hand) ? 1 : 0, H = this.heat[i] = damp(this.heat[i], want, want ? 9 : 2.4, dt); let p = null; if (H > .01 && D) { const l = this.scoop(D, 'L'), r = this.scoop(D, 'R'); if (l && r) p = v0.subVectors(l, r).dot(sd) * side > 0 ? l : r; } put(i, p, .34 * (S.n > 2 ? 1.3 : 1), H * .85 * fl * last, .05); }
    const land = this.k * smooth(.9, 1, u.uHead.value) * (1 - smooth(.6, 1, u.uTail.value)); put(2, land > .01 ? u.P3.value[0] : null, .5 + S.w * 9, land * .8 * fl * last, .12);
    // the catch: a flash, a ring, then the after-glow; the light in the room swings and comes to rest
    const P = this.pop; let sw = 0; if (P) { P.t += dt; const k = P.t, f = smooth(0, .05, k) * Math.exp(-k * 5.2) * 2.6 + Math.exp(-k * 1.4) * .22 * smooth(0, .1, k); put(3, P.c, P.S.pop * (1.1 + .7 * (1 - Math.exp(-k * 6))), f, .15, .9); this.r.uA.value = clamp(k / 1.9); this.floor.visible = P.floor && k < 1.9; sw = Math.exp(-k * 2.6) * smooth(0, .06, k);
      if (z) { if (!P.light) { const o = z.pool.find((p) => p.own === P.L); if (o) { P.light = o; P.base.copy(o.l.position); } } const o = P.light; if (o && o.own === P.L) { const U = P.L.lp && P.L.node ? P.L.lp : P.base, A = .30 * Math.min(1.4, P.S.pop / 1.7) * sw; o.l.position.set(U.x + Math.sin(k * 11) * A, U.y + Math.abs(Math.cos(k * 8)) * A * .4, U.z + Math.cos(k * 11 + .6) * A); if (k > 2.6) o.l.position.copy(U); } } if (k > 2.6) { this.pop = null; } } else { put(3, null, 1, 0, 0); this.floor.visible = false; }
    this.sparks.geometry.attributes.position.needsUpdate = this.sparks.geometry.attributes.q.needsUpdate = true; this.sparks.visible = sc[1] + sc[5] + sc[9] + sc[13] > .004;
    // the glass fills
    const f = this.f; if (B && this.L.kind !== 'whale') { const lit = this.L.lit, want = lit ? 1.1 : clamp(q * 1.04); f.uFill.value = lit ? damp(f.uFill.value, 1.1, 14, dt) : want; f.uK.value = lit ? damp(f.uK.value, 0, 3.2, dt) : smooth(0, .03, q); f.uSlosh.value = damp(f.uSlosh.value, on ? 1 : .25, 5, dt); this.fill.visible = f.uK.value > .01; if (this.fill.visible) { this.fill.position.copy(B.c); this.fill.scale.copy(B.s).multiplyScalar(1.16); } if (!on && q <= 0 && !lit) this.fill.visible = false; } else this.fill.visible = false;
    // the robot gives of its own: its light sinks as it pours. A little comes back
    this.dip = on && !(L && z && z.isLocked && z.isLocked(L)) ? damp(this.dip, S.dip * smooth(0, 1, q), 9, dt) : damp(this.dip, 0, 1.5, dt); if (D && D.setLevel && R.level > 0 && this.dip > .001) D.setLevel(Math.max(Math.min(R.level, .04), R.level - this.dip) * (1 - R.dark));
    if (R && R.omni && run) { const m = v1.addVectors(u.P1.value[0], u.P2.value[0]).multiplyScalar(.5); if (S.n > 1) m.lerp(v0.addVectors(u.P1.value[1], u.P2.value[1]).multiplyScalar(.5), .5); const k = this.k * (1 - u.uTail.value * .9); R.omni.position.lerp(m, .55 * k); R.omni.intensity *= 1 + .8 * k * str; if (z && z.glows && z.glows.length < 9) z.glows.push({ p: m.clone(), r: .9 + S.w * 14, c: WARM, k: .16 * k * str }); }
    if (R && R.spot && sw > .01) { R.spot.position.x += Math.sin(P.t * 11) * .07 * sw; R.spot.position.z += Math.cos(P.t * 9) * .07 * sw; }
    this.drinks(dt, g, z);
  }

  // the whale drinks: a snack lamp it has gone to, or the big light it was just given
  drinks(dt, g, z) {
    const pet = g && g.pet; if (!pet || !z || !pet.g.visible || !pet.lips) { this.sip.visible = false; return; } let X = this.drink;
    if (!X) { let from = null, T = 1.15; if (pet.mode === 'follow' && !pet.clipT) { for (const k in z.light) { const L = z.light[k]; if (L.eaten && !L.drunk) { if (L.p.distanceTo(pet.p) < .42 + pet.len * .85 && Math.hypot(pet.v.x, pet.v.y, pet.v.z) < 1.2) { L.drunk = true; from = L; } break; } } } else if ((pet.mode === 'feed' || pet.clipT === 'eat') && this.fed && this.fed.lit && this.fed !== this.had) { from = this.had = this.fed; T = 5; } if (!from) { this.sip.visible = false; return; } X = this.drink = { t: 0, T, L: from, c: this.glassOf(from).c }; this.s.uEnd.value = 1e9; }
    X.t += dt; const s = this.s, big = X.T > 2; if (s.uEnd.value > 1e8 && (X.t > X.T || (big && X.t > .5 && pet.mode !== 'feed' && pet.clipT !== 'eat'))) s.uEnd.value = X.t; s.uT.value = X.t; s.A.value.copy(X.c); pet.lips(s.M.value); pet.heart(s.H.value); s.uSz.value = big ? 1.5 + Math.min(2.4, pet.len * .3) + Math.min(1.6, X.c.distanceTo(s.M.value) * .12) : .95; this.sip.geometry.setDrawRange(0, g.qName === 'low' ? (big ? 200 : 110) : big ? 420 : 170); this.sip.visible = true; if (X.t > s.uEnd.value + 1.4) { this.drink = null; this.sip.visible = false; }
  }
}
const WARM = new THREE.Color(1, .58, .24), G_ = () => globalThis.game, R_ = (g) => g.robot.yaw;
