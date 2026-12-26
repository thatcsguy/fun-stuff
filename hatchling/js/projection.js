// The star projector: a star cube map, a map of the beams that show in dusty air, a slow cloud map, and the constellation whales that swim up the dome.
import * as THREE from 'three';
import { G, HASH, MAX_WHALE, mulberry, smooth } from './glsl.js';

const FACE = [[[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[-1, 0, 0], [0, 0, 1], [0, -1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, 1]], [[0, -1, 0], [1, 0, 0], [0, 0, -1]], [[0, 0, 1], [1, 0, 0], [0, -1, 0]], [[0, 0, -1], [-1, 0, 0], [0, -1, 0]]];

function bakeCube(renderer, size, body, mip) {
  const rt = new THREE.WebGLCubeRenderTarget(size, { format: THREE.RGFormat, type: THREE.UnsignedByteType, generateMipmaps: mip, minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  rt.texture.isRenderTargetTexture = true;
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { F: { value: new THREE.Vector3() }, R: { value: new THREE.Vector3() }, U: { value: new THREE.Vector3() } },
    vertexShader: 'varying vec2 v; void main(){ v = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 v; uniform vec3 F, R, U;\n${HASH}\n${body}\nvoid main(){ vec3 d = normalize(F + R * v.x + U * v.y); gl_FragColor = vec4(field(d), 0., 1.); }` });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), s = new THREE.Scene(); q.frustumCulled = false; s.add(q); const c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const old = renderer.getRenderTarget();
  FACE.forEach((f, i) => { m.uniforms.F.value.set(...f[0]); m.uniforms.R.value.set(...f[1]); m.uniforms.U.value.set(...f[2]); renderer.setRenderTarget(rt, i); renderer.clear(); renderer.render(s, c); });
  renderer.setRenderTarget(old); m.dispose(); return rt.texture;
}

// One whale as a star chart draws it: a thin bright outline, a faint body with throat pleats, and star points on the joints.
// Same proportions as the figures in art/zone1/starmap.py. x runs nose to tail 0..1.13, y is up. R line and body, G stars.
function bakeWhale(renderer, w) {
  const P = [], seg = (l) => { for (let i = 0; i + 1 < l.length; i++) P.push([l[i], l[i + 1]]); }, dots = [];
  const ax = [[-.02, 0, .050], [.12, .035, .098], [.28, .045, .118], [.45, .03, .112], [.62, 0, .082], [.78, -.02, .046], [.92, .01, .021], [1, .05, .010]];
  const limbs = [[[.30, -.05, .042], [.36, -.16, .036], [.45, -.27, .020], [.52, -.34, .006]], [[.985, .04, .016], [1.03, .12, .026], [1.02, .20, .008]], [[.985, .04, .016], [1.08, .02, .024], [1.13, -.04, .008]], [[.66, .07, .016], [.71, .098, .006]]];
  const cr = (l, n) => { const o = [], g = (i) => l[Math.max(0, Math.min(l.length - 1, i))]; for (let i = 0; i + 1 < l.length; i++) for (let k = 0; k < n; k++) { const t = k / n; o.push([0, 1, 2].map((c) => { const [a, b, d, e] = [g(i - 1)[c], g(i)[c], g(i + 1)[c], g(i + 2)[c]]; return .5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t); })); } o.push(l[l.length - 1]); return o; };
  seg(cr(ax, 3)); for (const l of limbs) seg(cr(l, 3));
  for (const [x, y, r] of ax) dots.push([x, y + r * .98, .0085], [x, y - r * .98, .0085]); for (const l of limbs) dots.push([...l[l.length - 1].slice(0, 2), .012], [l[1][0], l[1][1] - l[1][2] * .9, .007]); dots.push([.10, .012, .010]);
  const n = P.length, rt = new THREE.WebGLRenderTarget(w, w >> 1, { format: THREE.RGFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }); rt.texture.anisotropy = 8;
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { A: { value: P.map((p) => new THREE.Vector3(...p[0])) }, B: { value: P.map((p) => new THREE.Vector3(...p[1])) }, S: { value: dots.map((p) => new THREE.Vector3(...p)) } },
    vertexShader: 'varying vec2 v; void main(){ v = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 v; uniform vec3 A[${n}], B[${n}], S[${dots.length}];
      void main(){ vec2 p = v * vec2(1.4, .7) - vec2(.13, .42); float D = 9.;
        for (int i = 0; i < ${n}; i++) { vec2 a = A[i].xy, d = B[i].xy - a; float t = clamp(dot(p - a, d) / dot(d, d), 0., 1.); D = min(D, length(p - a - t * d) - mix(A[i].z, B[i].z, t)); }
        float body = smoothstep(.002, -.004, D), rim = exp(-pow(D / .0042, 2.)) + .22 * exp(-pow(D / .013, 2.));
        float pleat = pow(.5 + .5 * sin((p.y - .20 * p.x * p.x) * 330.), 3.) * smoothstep(-.005, -.05, p.y - p.x * .05) * smoothstep(.42, .30, p.x) * smoothstep(-.02, .06, p.x);
        float ribs = pow(.5 + .5 * sin((p.x * .55 + p.y) * 330.), 4.) * smoothstep(-.10, -.14, p.y);
        float g = body * (.21 + .17 * smoothstep(-.12, .12, p.y) + .20 * pleat + .20 * ribs) + rim * .75, st = 0.;
        for (int i = 0; i < ${dots.length}; i++) { float q = length(p - S[i].xy) / S[i].z; st += smoothstep(1.1, .55, q) + .16 * exp(-q * q * .22); }
        gl_FragColor = vec4(min(g, 1.), min(st, 1.), 0., 1.); }` });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), sc = new THREE.Scene(), old = renderer.getRenderTarget(); q.frustumCulled = false; sc.add(q); renderer.setRenderTarget(rt); renderer.render(sc, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); renderer.setRenderTarget(old); m.dispose(); return rt.texture;
}

export class Projection {
  constructor(renderer, q) {
    this.r = renderer; this.on = 0; this.spin = 0; this.speed = 0;
    G.uStarMap.value = bakeCube(renderer, q.star, `
      vec2 layer(vec3 d, float s, float keep, float size){ vec2 o = vec2(0.); vec3 p = d * s, c = floor(p);
        for (int x=-1;x<=1;x++) for (int y=-1;y<=1;y++) for (int z=-1;z<=1;z++) { vec3 g = c + vec3(x,y,z), h = h33(g + s); if (h.x > keep) continue;
          vec3 sp = normalize(g + h33(g * 1.7 + 3.1)); float a = length(d - sp), b = .25 + .75 * pow(h.y, 3.), r = size * (.6 + .8 * b);
          float v = b * (smoothstep(r, r * .6, a) + .14 * exp(-a * a / (r * r * 7.))); if (h.z < .16) o.x += v; else o.y += v; } return o; }
      float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); float r = 0.; for (int k=0;k<8;k++){ vec3 o = vec3(k&1,(k>>1)&1,(k>>2)&1); vec3 w = mix(1.-f, f, o); r += w.x*w.y*w.z*h33(i+o).x; } return r; }
      vec2 field(vec3 d){
        float band = exp(-pow(dot(d, normalize(vec3(.35,.55,-.75))) * 3.2, 2.)); float cl = vn(d*3.)*.5+vn(d*7.)*.3+vn(d*16.)*.2;
        vec2 s = layer(d, 7., .15, .0062) * 2.2 + layer(d, 16., .15, .0036) * 1.4 + layer(d, 38., .10 + .34 * band * cl, .0020) * .8;
        s += vec2(.25,.75) * band * smoothstep(.42,.8,cl) * .055; return s; }`, true);
    G.uBeamMap.value = bakeCube(renderer, 512, `
      vec2 field(vec3 d){ vec2 o = vec2(0.); for (int i=0;i<48;i++){ vec3 h = h33(vec3(float(i)*1.31, 4.7, 9.1)), k = h33(vec3(3.3, float(i)*2.17, 1.9)); bool big = i < 5; float z = big ? mix(.45, .92, h.x) : mix(-.05, 1., h.x), a = big ? float(i) * 1.2566 + h.y * .7 : h.y * 6.2832; vec3 p = vec3(sqrt(1.-z*z)*vec2(cos(a),sin(a)), z).xzy;
        float w = big ? mix(.034, .060, k.x) : mix(.012, .045, k.x * k.x), q = length(d - p), v = smoothstep(w, w * .72, q) * (.55 + .45 * smoothstep(w * .2, w, q)) * (big ? 1. : mix(.14, .55, k.y)); if (!big && k.z < .14) o.x += v; else o.y += v; } return min(o, 1.); }`, false);
    // cloud
    this.rt = new THREE.WebGLRenderTarget(q.fig, q.fig, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    G.uFigMap.value = this.rt.texture;
    this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.cloud = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { uTime: G.uTime, uNoise: G.uNoise, uAmt: { value: 0 } },
      vertexShader: 'varying vec2 v; void main(){ v = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `varying vec2 v; uniform float uTime, uAmt; uniform sampler2D uNoise;
        void main(){ float r = length(v); vec2 a = normalize(v + 1e-5); float e = 1.5708 - r * 2.1; // elevation above the horizon
          vec2 w = texture2D(uNoise, v * .7 + uTime * .004).rg - .5;
          float n = texture2D(uNoise, v * .9 + w * .35 + a * uTime * -.006).b * .6 + texture2D(uNoise, v * 2.3 + w * .5 - a * uTime * .01).r * .4;
          float edge = .30 + .30 * (texture2D(uNoise, a * .22 + uTime * .003).r - .5);
          float c = smoothstep(edge + .28, edge - .25, e) * smoothstep(.25, .85, n + .25 * smoothstep(edge, edge - .4, e));
          float rim = smoothstep(.06, .0, abs(e - edge - (n - .5) * .35)) * .5;
          gl_FragColor = vec4(rim * .18, (c * .42 + rim * .4), 0., 1.) * uAmt * step(r, 1.); }` })); this.cloud.frustumCulled = false; this.cloud.renderOrder = -1;
    this.scene.add(this.cloud);
    // whales
    G.uWhaleMap.value = bakeWhale(renderer, q.whale); const rnd = mulberry(5);
    this.whales = Array.from({ length: MAX_WHALE }, (_, i) => ({ az: i / MAX_WHALE * 6.2832 + rnd() * .12, p: (i * .382 + rnd() * .05) % 1, sp: .017 + rnd() * .010, size: [.70, .44, .54, .40, .62, .38, .50, .46, .58][i % 9], tw: i % 3 === 2 ? -1 : 1, lean: .45 + rnd() * .55, ph: rnd() * 9 }));
    this.rot = new THREE.Matrix4(); this.e = new THREE.Euler();
    this._a = new THREE.Vector3(); this._b = new THREE.Vector3(); this._f = new THREE.Vector3(); this._u = new THREE.Vector3();
  }
  dir(az, el, o) { const c = Math.cos(el); return o.set(Math.cos(az) * c, Math.sin(el), Math.sin(az) * c); }
  update(dt) {
    const k = this.on;
    this.speed += ((k > 0 ? 1 : 0) - this.speed) * (1 - Math.exp(-dt * .5));
    this.spin += dt * this.speed * (.035 + .5 * Math.exp(-k * 6));     // a fast sweep as it spins up, then a slow turn
    this.e.set(.35, this.spin, .12); this.rot.makeRotationFromEuler(this.e); G.uStarRot.value.setFromMatrix4(this.rot);
    if (k <= 0) return;
    this.cloud.material.uniforms.uAmt.value = smooth(.25, .7, k);
    const vis = smooth(.40, 1, k), C = G.uWhaleC.value, F = G.uWhaleF.value, D = G.uWhaleD.value;
    this.whales.forEach((w, i) => {
      w.p = (w.p + dt * w.sp) % 1; const at = (p, o) => this.dir(w.az + (p - .4) * w.tw * .8 * w.lean, -.10 + p * 1.30 + .03 * Math.sin(p * 19 + w.ph), o);
      const a = at(w.p, this._a), f = this._f.subVectors(at(w.p + .015, this._b), a).normalize(); f.addScaledVector(a, -f.dot(a)).normalize();
      const u = this._u.crossVectors(a, f).multiplyScalar(w.tw);           // the back of the whale, always the upper side
      C[i].set(a.x, a.y, a.z, w.size); F[i].set(f.x, f.y, f.z, G.uTime.value * (2.0 - w.size) + w.ph); D[i].set(u.x, u.y, u.z, vis * smooth(.02, .16, w.p) * (1 - smooth(.86, .98, w.p)));
    });
    const r = this.r, old = r.getRenderTarget(), ac = r.autoClear; r.autoClear = true; r.setClearColor(0, 1); r.setRenderTarget(this.rt); r.render(this.scene, this.cam); r.setRenderTarget(old); r.autoClear = ac;
  }
}
