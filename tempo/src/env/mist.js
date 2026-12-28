// Fog with shape: a sea of cloud the platform stands in, and drifting banks of mist between the ring of ribs and the city.
// Six soft transparent surfaces. They give the far field its depth layers; the height fog alone is too even.
import * as THREE from 'three';
import { vec2, vec3, float, uniform, mix, smoothstep, saturate, normalize, length, dot, exp, atan, positionWorld, cameraPosition, uv, abs, max } from 'three/tsl';
import { TAU } from './geo.js';
import { noise } from './noise.js';
import { worldCoord } from './palette.js';

export function createMist(pal, fog, uTime, opts = {}) {
  const q = opts.quality ?? 1, root = new THREE.Group(); root.name = 'env-mist';
  const U = { amount: uniform(1) };
  const d = normalize(positionWorld.sub(cameraPosition)), haze = fog.hazeColor(d), rW = length(positionWorld.xz);
  const mk = (geo, color, alpha, order, name) => {
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true }); m.name = name; m.colorNode = color; m.opacityNode = alpha;
    const o = new THREE.Mesh(geo, m); o.name = name; o.renderOrder = order; o.frustumCulled = false; root.add(o); return o;
  };
  // the sea: two decks, the upper one torn
  const under = pal.mix('lamp', worldCoord(rW)).mul(0.05);          // the dead city still glows underneath
  const sea = (y, s, lo, hi, a, order) => {
    const p = positionWorld.xz.mul(s), t = uTime.mul(0.0011), n = noise(p.add(vec2(t, t.mul(0.4)))).r.mul(0.62).add(noise(p.mul(2.7).sub(vec2(t.mul(1.7), 0))).b.mul(0.38));
    const n2 = noise(p.add(vec2(t, t.mul(0.4))).sub(pal.U.sunDir.xz.mul(0.02))).r;
    const relief = saturate(n.sub(n2.mul(0.7)).mul(1.8).add(0.35));                       // lit on the side of the sun
    const col = haze.mul(relief.mul(0.75).add(0.35)).add(under.mul(n.oneMinus()));
    mk(new THREE.RingGeometry(20, 900, 72, 6).rotateX(-Math.PI / 2).translate(0, y, 0), col, smoothstep(lo, hi, n).mul(a).mul(smoothstep(900, 520, rW)).mul(U.amount), order, 'env-cloud-sea');
  };
  sea(-86, 0.0021, 0.15, 0.5, 0.97, -60); if (q >= 0.5) sea(-52, 0.0034, 0.42, 0.72, 0.8, -50);
  // the banks: upright cylinders of drifting mist, thick at the foot
  const bank = (R, h, y, cells, speed, a, order) => {
    const turn = atan(positionWorld.x, positionWorld.z).div(TAU), v = positionWorld.y.sub(y).div(h);
    const n = noise(vec2(turn.mul(cells).add(uTime.mul(speed)), v.mul(cells * h / (TAU * R)))).r.mul(0.65).add(noise(vec2(turn.mul(cells * 3).sub(uTime.mul(speed * 1.6)), v.mul(3 * cells * h / (TAU * R)))).b.mul(0.35));
    const al = smoothstep(v.mul(0.75).add(0.22), v.mul(0.75).add(0.62), n).mul(smoothstep(1, 0.6, v)).mul(smoothstep(0, 0.15, v));
    mk(new THREE.CylinderGeometry(R, R, h, 96, 1, true).translate(0, y + h / 2, 0), haze.mul(1.12), al.mul(a).mul(U.amount), order, 'env-mist-bank');
  };
  bank(420, 190, -80, 9, 0.0010, 0.75, -40); if (q >= 0.5) bank(240, 120, -70, 7, -0.0014, 0.55, -30); if (q >= 1) bank(135, 62, -45, 5, 0.0022, 0.34, -10);
  return { root, U };
}
