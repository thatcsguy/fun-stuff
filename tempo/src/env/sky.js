// The storm over the arena, coloured. The shapes and the light inside the cloud come from clouds.js (a raymarched dome map);
// this file adds the colours of the current phase, the sun, lightning, the glow in the opening and the horizon haze.
// One mesh pinned to the far plane, drawn after the solid things. Works in the planar reflection as well.
import * as THREE from 'three';
import { Fn, vec2, vec3, vec4, uniform, mix, smoothstep, normalize, length, dot, exp, max, saturate, positionLocal, modelViewMatrix, cameraProjectionMatrix, varying } from 'three/tsl';
import { noise } from './noise.js';
import { skyCoord } from './palette.js';

export function createSky(pal, fog, clouds, uTime) {
  const U = {
    bolt: uniform(new THREE.Vector4(0, 1, 0, 0)),   // xyz: direction of the flash, w: brightness now
    over: uniform(0),                                 // the fight's view only (arena.setStage): how much brighter the storm overhead is, for the wet floor to have something to show from above
    crisp: uniform(0.0022),                           // small warp that gives the map's soft edges some grain
  };

  // colour of the sky along direction d (normalised). detail: false for blurry reflections
  const color = (d, detail = true) => {
    const h = d.y, hp = max(h, 0), cw = skyCoord(h), haze = fog.hazeColor(d);
    const sd = dot(d, pal.U.sunDir).max(0), up = pal.U.oculus.mul(1.9);
    const rho = length(d.xz).div(hp.add(0.12));                                       // 0 overhead, grows to the horizon
    // behind the cloud
    let back = mix(pal.mix('skyMid', cw), pal.mix('skyZenith', cw), smoothstep(0.08, 0.75, hp));
    back = back.add(pal.U.oculusColor.mul(exp(rho.div(up).pow2().negate())).mul(1.4));
    back = back.add(pal.U.sunColor.mul(pal.U.sunGlow).mul(sd.pow(1400).mul(26).add(sd.pow(180).mul(1.6)).add(sd.pow(14).mul(0.30))));
    // the cloud
    const q = d.xz.div(hp.add(0.25));
    const dir = detail ? normalize(d.add(vec3(noise(q.mul(1.9)).r.sub(0.5), noise(q.mul(1.7).add(0.4)).g.sub(0.5), noise(q.mul(1.9).add(0.7)).g.sub(0.5)).mul(U.crisp).mul(2).mul(smoothstep(0.12, 0.6, hp)))) : d;
    const m = clouds.sample(dir), solid = m.r.oneMinus();
    const phase = sd.pow(5).mul(0.75).add(sd.pow(26).mul(2.4)).add(0.045);              // forward scattering: silver linings towards the sun
    let col = back.mul(m.r)
      .add(pal.U.sunColor.mul(pal.U.sunGlow).mul(m.g).mul(phase).mul(1.5))
      .add(mix(pal.mix('cloudDark', cw), pal.mix('cloudLit', cw), saturate(m.b.mul(1.5))).mul(m.b.mul(0.9).add(solid.mul(0.12))))
      .add(pal.U.oculusColor.mul(m.a).mul(1.7));
    const bolt = dot(d, U.bolt.xyz).max(0);
    col = col.add(pal.U.lightning.mul(U.bolt.w).mul(bolt.pow(9).mul(0.7).add(bolt.pow(60).mul(1.6))).mul(m.b.mul(2.2).add(0.1)));
    // horizon haze, then the drop below the horizon
    col = mix(col, haze, exp(hp.mul(9).negate()).mul(0.92));
    col = mix(col, haze.mul(0.42), smoothstep(0.0, -0.3, h));
    return col.add(pal.U.lightning.mul(pal.edge(cw, 0.035)).mul(solid.mul(0.32).add(0.06)));   // the front of a phase change, coming down the sky
  };

  // the sky as the wet floor sees it in the fight's view: the storm's own shapes, brighter overhead, but never more than a dull sheen, also when lightning strikes
  const lift = (d, col) => { const up = smoothstep(0.22, 0.62, d.y).mul(U.over), more = col.mul(3).add(pal.U.stageColor.mul(0.012)).toVar(); return col.add(more.div(dot(more, vec3(0.2126, 0.7152, 0.0722)).mul(3.5).add(1)).mul(up)); };

  const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false, depthWrite: false });
  mat.name = 'env-sky';
  const vDir = varying(positionLocal, 'vSkyDir');
  mat.vertexNode = Fn(() => { const p = cameraProjectionMatrix.mul(vec4(modelViewMatrix.mul(vec4(positionLocal, 0)).xyz, 1)); return vec4(p.xy, p.w, p.w); })();
  { const d = normalize(vDir).toVar(); mat.colorNode = lift(d, color(d, true)); }
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat);
  mesh.name = 'env-sky'; mesh.frustumCulled = false; mesh.renderOrder = 900; mesh.castShadow = false;   // opaque list, last: the depth test skips what is covered

  return { mesh, color, lift, U, material: mat };
}
