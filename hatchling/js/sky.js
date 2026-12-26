// Permanent storm ceiling: a cloud sheet seen from below, a slow vortex over the storm tower, and distant lightning.
import * as THREE from 'three';
import { G, HAZE, HASH, clamp, smooth } from './glsl.js';

export class Sky {
  constructor(scene) {
    this.u = { uTime: G.uTime, uNoise: G.uNoise, uHaze: G.uHaze, uHazeCol: G.uHazeCol, uZenCol: G.uZenCol, uStorm: G.uStorm, uFlash: G.uFlash, uSeed: { value: 0 } };
    const m = this.m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: this.u,
      vertexShader: `varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        #ifdef USE_REVERSED_DEPTH_BUFFER
          p.z = 0.;
        #else
          p.z = p.w * .9999999;
        #endif
        gl_Position = p; }`,
      fragmentShader: `varying vec3 d; uniform float uTime, uSeed; uniform sampler2D uNoise;\n${HASH}${HAZE}
        vec2 rot(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
        float cloud(vec2 p, float l){ vec2 w = texture2D(uNoise, p * .31 + uTime * .0006).rg - .5; p += w * .42;
          float n = texture2D(uNoise, p * .22 + vec2(uTime * .0011, 0.)).r * .52 + texture2D(uNoise, p * .55 - vec2(0., uTime * .0017)).b * .27 + texture2D(uNoise, p * 1.5 + w * .5 + uTime * .0021).r * .14 + texture2D(uNoise, p * 4.1 + w).r * .07 * l; return n; }
        void main(){
          vec3 r = normalize(d); vec3 hz = hazeColor(r); if (r.y < -.02) { gl_FragColor = vec4(hz, 1.); return; }
          float k = 1. / (max(r.y, 0.) + .085); vec2 p = r.xz * k; vec2 s = normalize(uStorm.xz) / (max(uStorm.y, 0.) + .085) * .985;
          // vortex around the storm
          vec2 q = p - s; float D = length(q); float tw = 2.6 * exp(-D * .42); p = s + rot(q, tw + uTime * .006 * exp(-D * .5)); float well = exp(-D * D * .10);
          float lod = clamp(1.3 - k * .09, 0., 1.);
          float n = cloud(p * .55, lod); vec2 L = normalize(s - p + 1e-3) * .16; float n2 = cloud((p + L) * .55, lod);
          float relief = clamp((n - n2) * 3.2 + .5, 0., 1.), thick = smoothstep(.30, .78, n);
          vec3 c = mix(uZenCol * 1.0, uHazeCol * 1.35, thick * .75) * (.42 + 1.15 * relief); c += uHazeCol * vec3(.75, 1., 1.15) * well * (.35 + 1.1 * relief) * .9;
          // low scud, quicker and darker
          float sc = texture2D(uNoise, p * .19 + vec2(uTime * .0045, uTime * .002)).r * .6 + texture2D(uNoise, p * .62 + vec2(uTime * .008, 0.)).b * .4; c *= mix(1., .55, smoothstep(.52, .74, sc) * lod);
          // lightning inside the cloud
          vec3 fd = normalize(uFlash.xyz); float a = max(0., dot(r, fd)); float in_ = pow(a, 90.) * 2.4 + pow(a, 18.) * .55 + pow(a, 4.) * .05; c += vec3(.52, .64, 1.) * uFlash.w * in_ * (.15 + 1.5 * thick * thick + .5 * relief);
          float f = exp(-max(r.y, 0.) * 9.5); gl_FragColor = vec4(mix(c, hz, clamp(f * 1.05, 0., 1.)), 1.); }` }));
    m.frustumCulled = false; m.renderOrder = 5; scene.add(m);
    // bolts
    this.bolt = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)) /* something to draw while loading, or the first strike has to wait for its shader */, new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 11, 17), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); this.bolt.frustumCulled = false; this.bolt.visible = false; this.bolt.renderOrder = 6; scene.add(this.bolt);
    this.tower = new THREE.Vector3(3000, 300, 0); this.scaleR = 3000; this.next = 2.5; this.strikes = []; this.level = 0; this.boltLife = 0; this.onStrike = null; this.active = true;
  }
  // n bolts at once: a big strike throws three, spread out above and all of them finding the tower
  makeBolt(eye, n = 1) {
    const T = this.tower, R = this.scaleR, side = new THREE.Vector3().subVectors(T, eye).setY(0).normalize(); const rt = new THREE.Vector3(-side.z, 0, side.x), pos = [], idx = []; for (let b = 0; b < n; b++) { const top = new THREE.Vector3().copy(T).addScaledVector(rt, n > 1 ? ((b - (n - 1) / 2) * .17 + (Math.random() - .5) * .13) * R : (Math.random() - .5) * R * .16); top.y += R * (n > 1 ? .17 + Math.random() * .13 : .13 + Math.random() * .06); const hit = n > 1 || Math.random() < .6; const end = hit ? T.clone() : T.clone().addScaledVector(rt, (Math.random() - .5) * R * .3).setY(T.y - R * .06);
    const seg = (a, b, w, dep) => { const n = 22; let p = a.clone(), off = 0; for (let i = 0; i < n; i++) { const t = (i + 1) / n; off = off * .82 + (Math.random() - .5) * R * (n > 1 ? .021 : .012) * (dep ? .7 : 1); const q = a.clone().lerp(b, t).addScaledVector(rt, off * (1 - t * (dep ? 0 : 1))); const ww = w * (1 - t * (dep ? .9 : .35)) * (dep ? 1 : Math.min(1, .08 + t * 2.6)); /* thin where it comes out of the cloud */ const o = pos.length / 3; pos.push(...p.clone().addScaledVector(rt, -ww).toArray(), ...p.clone().addScaledVector(rt, ww).toArray(), ...q.clone().addScaledVector(rt, -ww).toArray(), ...q.clone().addScaledVector(rt, ww).toArray()); idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); if (dep < 2 && idx.length < 12000 && Math.random() < .13) seg(q, q.clone().addScaledVector(rt, (Math.random() - .5) * R * .13).add(new THREE.Vector3(0, -R * (.03 + Math.random() * .05), 0)), w * .45, dep + 1); p = q; } };
    seg(top, end, R * .0017, 0); } this.bolt.geometry.dispose(); const g = this.bolt.geometry = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); this.boltLife = n > 1 ? .5 : .34;
  }
  strike(eye, k = 1) {
    if (!Number.isFinite(eye.x + eye.y + eye.z + k)) return; const T = this.tower, d = new THREE.Vector3().subVectors(T, eye), az = Math.atan2(d.z, d.x) + (Math.random() - .5) * .5, el = .06 + Math.random() * .16; const f = G.uFlash.value; f.x = Math.cos(az) * Math.cos(el); f.y = Math.sin(el); f.z = Math.sin(az) * Math.cos(el);
    const n = 2 + (Math.random() * 3 | 0); let t = 0; this.strikes = Array.from({ length: n }, () => { const s = { t, a: (.45 + Math.random() * .8) * k }; t += .05 + Math.random() * .13; return s; }); this.st = 0; if (Math.random() < .62 || k > 1.2) { this.makeBolt(eye, k > 1.2 ? 3 : 1); f.x = d.x; f.y = d.y + this.scaleR * .06; f.z = d.z; const l = Math.hypot(f.x, f.y, f.z) || 1; f.x /= l; f.y /= l; f.z /= l; } if (this.onStrike) this.onStrike(k);
  }
  update(dt, eye) {
    G.uStorm.value.subVectors(this.tower, eye).normalize(); if (this.active) { this.next -= dt; if (this.next <= 0) { this.strike(eye); this.next = 3 + Math.random() * 7; } }
    let v = 0; if (this.strikes.length) { this.st += dt; for (const s of this.strikes) if (this.st > s.t) v += s.a * Math.exp(-(this.st - s.t) * 9); if (this.st > 2) this.strikes = []; } G.uFlash.value.w = v; this.boltLife -= dt; this.bolt.visible = this.boltLife > 0; if (this.bolt.visible) { const q = Math.min(1, Math.max(0, this.boltLife / .34)); this.bolt.material.opacity = q * (.55 + .45 * Math.sin(this.boltLife * 90)); }
  }
}
