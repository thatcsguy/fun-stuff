// The adults above the clouds: seventy metres of blown glass with the sun coming through. Used only in the open sky,
// so the glass is faked against the analytic sunrise (what is behind, what is reflected, the lit thread inside).
import * as THREE from 'three';
import { G, HASH, lerp, smooth } from './glsl.js';
import { whaleGeometry, WHALE_DEFORM } from './whale.js';
import { LIGHT } from './clouds.js';

// geometry needs `position` one unit long, nose at +Z, plus `fin` and `glow` when it comes from whale.js
export function podMaterial(storm, { code = true } = {}) {
  const u = storm.u, own = { uPhase: { value: 0 }, uPulse: { value: -1 }, uInner: { value: 1 }, uSeed: { value: Math.random() * 9 }, uTime: G.uTime, uNoise: G.uNoise, uTopY: { value: 420 } };
  const m = new THREE.ShaderMaterial({ uniforms: { ...Object.fromEntries(['uSun', 'uSunCol', 'uAmbLo', 'uAmbHi', 'uAirLo', 'uAirSun', 'uDay', 'uFog', 'uFogDay', 'uLeak', 'uCamAbove', 'uFl', 'uFlC', 'uWh', 'uWhC', 'uBeam', 'uCam'].map((k) => [k, u[k]])), ...own },
    vertexShader: /* glsl */`${code ? 'attribute float glow; attribute vec2 fin;' : ''} varying vec3 vO, vN, vW, vEo; varying float vGl, vFin; uniform float uPhase; ${WHALE_DEFORM}
      void main(){ vec3 p = position; ${code ? 'p = whaleDeform(p, fin, uPhase, 1.); vGl = glow; vFin = max(abs(fin.x), abs(fin.y));' : 'vGl = 0.; vFin = smoothstep(.14, .2, abs(position.x));'} vO = position; mat3 M = mat3(modelMatrix); vN = M * normal; vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz; vEo = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`varying vec3 vO, vN, vW, vEo; varying float vGl, vFin; uniform float uPulse, uInner, uTime, uSeed; uniform vec3 uCam; uniform sampler2D uNoise; ${HASH}${LIGHT}
      vec3 world(vec3 d){ vec3 c = skyDay(d); float dn = smoothstep(.02, -.12, d.y); return mix(c, uAmbHi * 1.15 + uSunCol * .045 * (1. + 2. * max(dot(d, uSun), 0.)), dn); }
      void main(){
        vec3 V = normalize(vW - cameraPosition), N = normalize(vN); if (!gl_FrontFacing) N = -N; float nv = clamp(dot(N, -V), 0., 1.);
        float rip = textureLod(uNoise, vec2(vO.z * 2.2 + uSeed, atan(vO.x, vO.y) * .32), 0.).r - .5, fine = textureLod(uNoise, vec2(vO.z * 9., atan(vO.x, vO.y) * 1.3 + uSeed), 0.).b - .5; N = normalize(N + (rip * .22 + fine * .06) * normalize(cross(N, vec3(.2, 1., .1)))); nv = clamp(dot(N, -V), 0., 1.);
        float F = .035 + .965 * pow(1. - nv, 4.2), up = N.y * .5 + .5, sd = max(dot(V, uSun), 0.), back = smoothstep(-.05, .10, vO.y);
        vec3 tint = mix(vec3(.93, .80, .62), vec3(.36, .66, .74), back * (1. - vFin * .5)), rf = refract(V, N, .80);
        vec3 through = world(normalize(rf + V * .4)) * tint * mix(.62, .92, vFin); float thin = pow(1. - nv, 1.6);
        vec3 c = through * mix(.20, .80, max(thin, vFin * .8));
        // light carried through the glass from the far side
        c += uSunCol * tint * (.008 + .09 * pow(sd, 4.) + .020 * max(dot(-N, uSun) * .5 + .5, 0.)) * mix(1., 1.8, thin);
        c += uSunCol * max(dot(N, uSun), 0.) * tint * .045;
        // the thread of light inside, by nearest distance between the view ray and the spine
        vec3 ro = vEo, rd = normalize(vO - vEo); vec2 a = ro.xy - vec2(0., -.012), b = rd.xy; float t = -dot(a, b) / max(dot(b, b), 1e-4); float z = clamp(ro.z + rd.z * t, -.47, .26); t = (z - ro.z) / (abs(rd.z) > 1e-3 ? rd.z : 1e-3); vec2 o = a + b * (-dot(a, b) / max(dot(b, b), 1e-4)); float dd = length(o), wob = textureLod(uNoise, vec2(z * 1.3 - uTime * .015, uSeed), 0.).r, w = mix(.012, .044, smoothstep(-.45, .1, z)) * (.7 + .6 * wob);
        float core = (exp(-dd * dd / (w * w)) + .30 * exp(-dd / (w * 2.4))) * smoothstep(-.47, -.38, vO.z) * smoothstep(.36, .16, vO.z) * (1. - vFin);
        float band = uPulse < 0. ? 0. : exp(-pow((vO.z - .55 + uPulse * 1.3) * 6., 2.)); vec3 warm = vec3(1.5, .92, .40);
        c += warm * core * (1.1 * uInner + 5. * band) * mix(.55, 1., nv); c += warm * band * .55 * (.4 + vGl);
        // veins in the fins, sparks along the flank
        float vein = pow(max(.5 + .5 * sin(vO.z * 150. + abs(vO.x) * 60. + rip * 5.), 0.), 14.) * vFin; c += warm * vein * (.12 * uInner + band);
        vec3 cell = floor(vO * vec3(90., 90., 64.)), h = h33(cell + floor(uSeed)); vec3 q = fract(vO * vec3(90., 90., 64.)) - .5 - (h - .5) * .5; float dotk = step(.93, h.x) * smoothstep(.30, .05, length(q)) * smoothstep(.10, -.02, abs(vO.y - .005) - .03) * (1. - vFin); c += warm * dotk * (1.6 * uInner + 5. * band) * (.6 + .4 * sin(uTime * 1.3 + h.y * 60.));
        // surface
        vec3 R = reflect(V, N); c = mix(c, world(R), F * .85); c += uSunCol * (pow(max(dot(R, uSun), 0.), 240.) * 5. + pow(max(dot(R, uSun), 0.), 18.) * .16) * (.25 + F);
        c += vec3(.30, .62, .70) * pow(1. - nv, 3.) * .28;
        vec3 ep = vec3(abs(vO.x) - .100, vO.y + .022, vO.z - .312); ${code ? 'float ey = smoothstep(.0165, .0145, length(ep * vec3(.6, 1., 1.))), lid = smoothstep(.024, .016, length(ep * vec3(.6, 1., 1.))); c *= 1. - .55 * lid; c = mix(c, vec3(.012, .014, .02) + world(R) * .22 + uSunCol * pow(max(dot(R, uSun), 0.), 90.) * 2., ey);' : ''}
        gl_FragColor = vec4(c, 1.);
      }`, side: THREE.DoubleSide });
  m.userData.u = own; return m;
}

const fr = new THREE.Frustum(), m4 = new THREE.Matrix4(), ball = new THREE.Sphere();
export class Pod {
  // kit: the dressed glass whale (its pod() makes cheap adults), or null to use the stand-in shape and the glass above.
  // where: [{ f, s, y, L, v, ph }]  metres ahead toward the sun, to the side, height, length, speed
  constructor(scene, storm, kit, n, where) {
    this.storm = storm; this.g = new THREE.Group(); this.g.visible = false; scene.add(this.g); this.t = 0; let proto = null; if (kit) try { proto = kit.pod(); } catch (e) { console.warn('[pod] using plain adults:', e.message); kit = null; }
    if (!proto) this.geo = whaleGeometry({ adult: true });
    this.list = where.slice(0, n).map((o, i) => { const h = new THREE.Group(), it = { ...o, i, g: h, p: new THREE.Vector3(), ph: o.ph ?? i * 1.7, pulse: -1, wait: 0 }; h.rotation.order = 'YXZ'; h.scale.setScalar(o.L); this.g.add(h);
      if (proto) { const w = it.w = i ? kit.pod() : proto; h.add(w.group); w.play('swim', 0, (o.rate || .5) * .75); w.mixer.setTime(it.ph); w.update(0); } else { const mat = podMaterial(storm), m = new THREE.Mesh(this.geo, mat); m.frustumCulled = false; h.add(m); it.u = mat.userData.u; } return it; });
  }
  // Before the meeting they are already here, above the clouds, each crossing the way ahead (come: how far it is turned; high: how much higher it is, so that none of them lies in the cloud) and swimming at a few metres a second to the place it
  // has from `by` on. Worked out backwards from that place, so that every later picture finds them where it was drawn for. `t` in update is the scene's time, or undefined: in place
  route(w, by, v) { const h = .25, n = Math.ceil((by + 1) / h), P = w.way = new Float32Array(2 * n + 2); w.line = (t) => 1 - smooth(by - 9, by, t); for (let i = n - 1; i >= 0; i--) { const t = (i + .5) * h, a = (w.come || 0) * w.line(t), d = v * (1 - smooth(by - 5, by, t)) * h; P[2 * i] = P[2 * i + 2] - Math.cos(a) * d; P[2 * i + 1] = P[2 * i + 3] + Math.sin(a) * d; /* turning left is towards -N */ } }
  sing(delay = .5) { this.list.forEach((w, i) => { w.wait = .01 + i * delay; }); }
  update(dt, t, S, N, origin, scene) { const yaw = Math.atan2(S.x, S.z); let lit = 0; const cam = this.storm.stage.camera; cam.updateMatrixWorld(); fr.setFromProjectionMatrix(m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem, cam.reversedDepth); for (const w of this.list) { const bob = Math.sin(t * .23 + w.i * 2.1); let f0 = 0, s0 = 0; if (w.way && scene !== undefined) { const P = w.way, x = Math.min(P.length / 2 - 1.001, Math.max(0, scene) / .25), i = x | 0, k = x - i; f0 = lerp(P[2 * i], P[2 * i + 2], k); s0 = lerp(P[2 * i + 1], P[2 * i + 3], k); } const far = t < 140 ? t : 140 + 60 * (1 - Math.exp((140 - t) / 60)); /* the last picture may stand for hours: it must not swim out of it */ w.p.copy(origin).addScaledVector(S, (w.at ? w.at.f : w.f + w.v * far + f0)).addScaledVector(N, (w.at ? w.at.s : w.s + s0) + Math.sin(t * .07 + w.i) * 4); w.p.y = (w.at ? w.at.y : w.y + (w.way && scene !== undefined ? (w.high || 0) * w.line(scene) : 0)) + bob * 3.5; w.g.position.copy(w.p); w.g.rotation.set(-Math.cos(t * .23 + w.i * 2.1) * .055 + (w.pitch || 0), yaw + (w.yaw || 0) + (w.turn || 0) + Math.sin(t * .09 + w.i) * .05, Math.sin(t * .17 + w.i * 1.3) * .06 + (w.roll || 0));
      if (w.wait > 0) { w.wait -= dt; if (w.wait <= 0) w.pulse = 0; } if (w.pulse >= 0) { w.pulse += dt * .55; if (w.pulse > 1.2) w.pulse = -1; } if (w.pulse > 0) lit = Math.max(lit, w.pulse);
      const seen = (w.g.visible = fr.intersectsSphere(ball.set(w.p, w.L * .8))); if (w.w) { if (seen) w.w.update(dt); } else { w.ph += dt * (w.rate || .6); w.u.uPhase.value = w.ph; w.u.uPulse.value = w.pulse; } }
    const k = this.list[0]?.w; if (k) { k.setFlow(lit > 0 && lit < 1.2 ? Math.max(.002, lit / 1.2) : 0); k.setLight((this.lamp ?? .8) + .3 * Math.sin(Math.min(1, lit) * Math.PI)); } }
}
