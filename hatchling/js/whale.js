// Stand-in whale: one generated mesh that blends from hatchling to grown whale. Replaced by assets/characters/whale.glb with js/whale-glass.js.
// How it behaves, grows (setGrowth, swell) and carries (carry) is in js/hatchling.js.
import * as THREE from 'three';
import { patch, smooth, clamp, G } from './glsl.js';

export const WHALE_DEFORM = /* glsl */`
vec3 whaleDeform(vec3 p, vec2 fin, float ph, float amp){
  float w = smoothstep(.18, -.55, p.z); w *= w;
  p.y += amp * .115 * w * sin(ph * 2. + p.z * 3.2);
  p.y += amp * .010 * smoothstep(.1, .5, p.z) * sin(ph * 2. + 2.6);
  float s = abs(fin.x), f = sin(ph + .5 - s * 1.1);
  p.y += amp * s * s * (.150 * f + .035); p.x -= sign(fin.x) * s * s * .05 * f * f * amp; p.z -= s * s * .03 * amp * cos(ph + .5 - s);
  p.y += amp * fin.y * fin.y * .07 * sin(ph * 2. - 2.6);
  return p;
}`;

const curve = (t, k) => { // monotone-ish smooth interpolation through [x, y] keys
  let i = 0; while (i < k.length - 2 && t > k[i + 1][0]) i++;
  const p0 = k[Math.max(0, i - 1)], p1 = k[i], p2 = k[i + 1], p3 = k[Math.min(k.length - 1, i + 2)];
  const h = p2[0] - p1[0], u = clamp((t - p1[0]) / h), m1 = (p2[1] - p0[1]) / Math.max(1e-6, p2[0] - p0[0]) * h, m2 = (p3[1] - p1[1]) / Math.max(1e-6, p3[0] - p1[0]) * h, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * p1[1] + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2[1] + (u3 - u2) * m2;
};

export function whaleGeometry({ adult = false } = {}) {
  const pos = [], col = [], glow = [], fin = [], idx = [];
  const H = adult ? [[0, .013], [.1, .02], [.3, .052], [.5, .092], [.68, .112], [.82, .108], [.92, .08], [.975, .045], [1, 0]]
    : [[0, .016], [.1, .026], [.26, .062], [.44, .128], [.62, .184], [.78, .202], [.9, .168], [.965, .10], [1, 0]];
  const W = adult ? [[0, .014], [.1, .019], [.3, .055], [.5, .1], [.68, .125], [.82, .118], [.92, .088], [.975, .05], [1, 0]]
    : [[0, .02], [.1, .027], [.26, .066], [.44, .137], [.62, .196], [.78, .213], [.9, .18], [.965, .112], [1, 0]];
  const R = 56, S = 72, back = [.024, .078, .150], belly = [.62, .66, .68];
  const quad = (o, nu, nv, wrap) => { for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = o + i * (nv + 1) + j, b = a + 1, c = a + nv + 1, d = c + 1; idx.push(a, b, c, b, d, c); } };
  let o = 0;
  for (let i = 0; i <= R; i++) {
    const u = 1 - Math.pow(1 - i / R, 1.25), z = u - .5, h = Math.max(0, curve(u, H)), w = Math.max(0, curve(u, W));
    const cy = (adult ? .0 : .05) * Math.pow(1 - u, 2) - (adult ? .01 : .012) * smooth(.6, 1, u);
    for (let j = 0; j <= S; j++) {
      const a = j / S * Math.PI * 2, x = Math.sin(a), y = -Math.cos(a);                       // starts at the belly
      const low = smooth(.25, -.45, y), gz = smooth(.40, .56, u) * smooth(.985, .93, u);
      const gr = low * gz * (.5 + .5 * Math.cos(Math.atan2(x, -y) * (adult ? 15 : 13)));
      const k = 1 - gr * (adult ? .035 : .045);
      const mouth = Math.exp(-Math.pow((y + .18 + .16 * smooth(.7, 1, u)) / .045, 2)) * smooth(.74, .84, u);
      pos.push(x * w * k * (1 - mouth * .025), cy + y * h * k * (y < 0 ? 1.0 : .93), z);
      const sp = .82 + .36 * Math.sin(z * 61 + a * 5) * Math.sin(a * 11 - z * 37) * .5, m = smooth(.18, -.38, y + (u < .4 ? -.25 : 0));
      col.push(...[0, 1, 2].map((c) => (back[c] * sp * (1 - m) + belly[c] * m) * (1 - mouth * .8)));
      glow.push(gr * gr * 1.0 + m * .10 * gz); fin.push(0, 0);
    }
  }
  quad(o, R, S); o = pos.length / 3;
  // a flat blade with a teardrop section
  const blade = (sx, root, span, chord, sweep, thick, kind, droop) => {
    const U = 18, V = 14;
    for (let i = 0; i <= U; i++) {
      const t = i / U, c = chord(t), k = Math.sqrt(Math.max(0, 1 - Math.pow(t, 7)));
      for (let j = 0; j <= V; j++) {
        const a = j / V * Math.PI * 2, e = Math.cos(a), th = Math.sin(a) * thick * (1 - .75 * t) * (.55 + .45 * e) * k;
        const scallop = kind === 0 ? .06 * Math.sin(t * 26) * (1 - t) * Math.max(0, e) : 0;
        const x = root[0] + span * t, z = root[2] + sweep(t) + c * k * (e * .5 + scallop), y = root[1] + th - droop * t * t;
        pos.push(sx * x, y, z);
        const tip = smooth(.35, 1, t), under = Math.sin(a) < 0 ? 1 : .0;
        const m = Math.max(under * .8, tip * .45);
        col.push(...[0, 1, 2].map((q) => back[q] * 1.15 * (1 - m) + belly[q] * m));
        glow.push((kind ? .22 : .16) * tip + under * .05 + .22 * Math.max(0, -e - .6) * 2.5 * tip); fin.push(kind === 0 ? sx * t : 0, kind === 1 ? t : 0);
      }
    }
    for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) { const a = o + i * (V + 1) + j, b = a + 1, c = a + V + 1, d = c + 1; sx > 0 ? idx.push(a, b, c, b, d, c) : idx.push(a, c, b, b, c, d); }
    o = pos.length / 3;
  };
  for (const s of [1, -1]) {
    adult ? blade(s, [.075, -.045, .16], .33, (t) => .105 * (1 - .55 * t), (t) => -.17 * t * t - .02 * t, .017, 0, .02)
      : blade(s, [.13, -.055, .13], .40, (t) => .15 * (1 - .5 * t), (t) => -.19 * t * t - .02 * t, .024, 0, .02);
    adult ? blade(s, [.0, .0, -.475], .17, (t) => .10 * (1 - .75 * t), (t) => -.085 * t * t + .012 * t, .011, 1, 0)
      : blade(s, [.0, .05, -.47], .2, (t) => .125 * (1 - .7 * t), (t) => -.09 * t * t + .012 * t, .015, 1, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('glow', new THREE.Float32BufferAttribute(glow, 1)); g.setAttribute('fin', new THREE.Float32BufferAttribute(fin, 2));
  g.setIndex(idx); g.computeVertexNormals();
  // weld the seam where the body ring closes
  const n = g.attributes.normal; for (let i = 0; i <= R; i++) { const a = i * (S + 1), b = a + S, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); }
  return g;
}

export function makeWhaleModel() {
  const u = { uPhase: { value: 0 }, uGlowK: { value: 1 }, uGlowCol: { value: new THREE.Color(1, .50, .20) }, uFlow: { value: 0 } };
  const m = patch(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .52, clearcoat: .22, clearcoatRoughness: .4, envMapIntensity: 1 }), {
    key: 'whale', ambSelf: .30, uniforms: u,
    vertPars: `attribute float glow; attribute vec2 fin; varying float vGl; varying vec3 vOb; uniform float uPhase;\n${WHALE_DEFORM}`,
    vertMain: 'transformed = whaleDeform(transformed, fin, uPhase, 1.); vGl = glow; vOb = position;',
    fragPars: 'varying float vGl; varying vec3 vOb; uniform float uGlowK, uFlow; uniform vec3 uGlowCol;',
    fragOut: 'outgoingLight -= totalDiffuse; totalDiffuse = totalDiffuse / (1. + dot(totalDiffuse, vec3(.5))); outgoingLight += totalDiffuse;',
    fragEmissive: `{ float nv = abs(dot(normalize(normal), normalize(vViewPosition))); float pulse = .8 + .2 * sin(uTime * 1.7 + vOb.z * 9.);
      float fl = exp(-pow((fract(uFlow) * 1.6 - .8 - (.5 - vOb.z) + .5) * 5., 2.)) * step(.001, uFlow);
      totalEmissiveRadiance += uGlowCol * uGlowK * (vGl * 2.1 * pulse + .035 * nv * nv + fl * .8); }`,
  });
  const g = new THREE.Group(), geo = whaleGeometry(), grown = whaleGeometry({ adult: true }), body = new THREE.Mesh(geo, m); { const d = (n) => { const a = geo.attributes[n].array, b = grown.attributes[n].array, o = new Float32Array(a.length); for (let i = 0; i < o.length; i++) o[i] = b[i] - a[i]; return new THREE.BufferAttribute(o, 3); }; geo.morphAttributes.position = [d('position')]; geo.morphAttributes.normal = [d('normal')]; geo.morphTargetsRelative = true; body.updateMorphTargets(); }
  body.castShadow = true; body.frustumCulled = false; g.add(body);
  const eyes = [], eyeM = patch(new THREE.MeshPhysicalMaterial({ color: 0x050403, roughness: .06, clearcoat: 1, clearcoatRoughness: .02 }), { ambSelf: .6 });
  const irisM = patch(new THREE.MeshStandardMaterial({ color: 0x9a5a18, roughness: .4, emissive: 0x6a3408, emissiveIntensity: .35 }), { ambSelf: .3 }), hiM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.0, 1.8) });
  for (const s of [1, -1]) {
    const e = new THREE.Group(); e.position.set(s * .189, -.006, .300); e.rotation.y = s * 1.16; e.rotation.x = -.05; e.scale.setScalar(1.12);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(.043, 24, 18), eyeM); ball.scale.z = .62;
    const iris = new THREE.Mesh(new THREE.TorusGeometry(.040, .0058, 10, 32), irisM); iris.position.z = .008;
    const hi = new THREE.Mesh(new THREE.SphereGeometry(.0085, 10, 8), hiM); hi.position.set(-s * .010, .016, .0245);
    e.add(ball, iris, hi); g.add(e); eyes.push(e);
  }
  const setGrown = (k) => { body.morphTargetInfluences[0] = k; for (const e of eyes) { const s = Math.sign(e.position.x), q = 1.12 * (1 - .62 * k); e.position.set(s * (.189 - .078 * k), -.006 - .018 * k, .300 + .01 * k); e.scale.setScalar(q); e.userData.s = q; } };
  return { group: g, u, eyes, setGrown, setPhase: (p) => { u.uPhase.value = p; }, length: 1 };
}
