// Screen-space effects: speed lines, the anime "impact frame", and a dimmer.
// They cannot be meshes in the scene, so they are one TSL function that the
// post stack applies to the scene colour (before bloom):
//
//   let col = scenePass.getTextureNode('output').rgb;
//   col = vfx.screenFx(col);            // <- the one line the game's post chain needs
//
// The vfx object drives the uniforms; idle cost is one branch per pixel.
import * as THREE from 'three';
import { Fn, If, vec2, vec3, float, uniform, screenUV, screenSize, length, atan, dot, mix, smoothstep, saturate, normalize, abs, floor, fract, hash, step } from 'three/tsl';

const TAU = Math.PI * 2;

export function createScreenFx(uTime) {
  const U = {
    lines: uniform(0),                                   // speed line strength 0..1+
    linesDir: uniform(new THREE.Vector2(0, 0)),          // screen direction (x right, y up); zero = radial from the centre
    linesCenter: uniform(new THREE.Vector2(0.5, 0.5)),   // uv
    linesColor: uniform(new THREE.Vector3(1, 1, 1)),
    linesDensity: uniform(1), linesSpeed: uniform(1), linesClear: uniform(0.32),   // clear: radius of the untouched middle
    impact: uniform(0), invert: uniform(0), threshold: uniform(0.12),
    paper: uniform(new THREE.Vector3(1, 1, 1)), ink: uniform(new THREE.Vector3(0.0, 0.0, 0.0)),
    dim: uniform(0),
  };

  /** col: vec3 node (linear HDR scene colour). Returns a vec3 node. */
  const apply = (col) => Fn(() => {
    const out = vec3(col).toVar();
    If(U.lines.greaterThan(0.001), () => {
      const asp = screenSize.x.div(screenSize.y);
      const p = screenUV.sub(U.linesCenter).mul(vec2(asp, -1)).toVar();     // y up
      const r = length(p), t = uTime.mul(U.linesSpeed);
      const streak = float(0).toVar();
      // The lines are drawn like ink: hard-edged wedges in hashed cells, redrawn on a 14 Hz clock (drawn "on twos").
      const tick = floor(t.mul(14));
      If(dot(U.linesDir, U.linesDir).greaterThan(1e-4), () => {
        // directional: thin dashes streaming along the direction
        const d = normalize(U.linesDir), along = dot(p, d), across = dot(p, vec2(d.y.negate(), d.x));
        const lane = (n, off, speed) => {
          const x = across.mul(n).mul(U.linesDensity).add(off), cell = floor(x), f = fract(x).sub(0.5);
          const h1 = hash(cell.add(4000)), h2 = hash(cell.add(9000)), h3 = hash(cell.add(13000));
          const s = fract(along.mul(h2.mul(0.25).add(0.22)).sub(t.mul(speed).mul(h3.mul(0.8).add(0.6))).add(h1.mul(7)));     // 0 at the head of a dash, 1 at its tail
          const len = h1.mul(0.4).add(0.3), body = step(s, len).mul(s.div(len));                                           // tapers to a point at the tail
          return smoothstep(0.5, 0.3, abs(f).div(body.mul(h3.mul(0.34).add(0.1)).add(1e-4))).mul(step(0.45, h2));
        };
        const mask = smoothstep(U.linesClear.mul(0.4), U.linesClear.mul(1.6), abs(across).add(r.mul(0.35))).mul(0.8).add(0.2);
        streak.assign(saturate(lane(34, 0.0, 2.6).add(lane(71, 0.37, 3.7).mul(0.7))).mul(mask));
      }).Else(() => {
        // radial: wedges that point at the centre and leave it clear
        const a = atan(p.y, p.x).div(TAU).add(0.5);
        const ring = (n, off) => {
          const x = a.mul(n).mul(U.linesDensity).add(off), cell = floor(x), f = fract(x).sub(0.5);
          const h1 = hash(cell.add(tick.mul(131)).add(2000)), h2 = hash(cell.add(tick.mul(57)).add(7000)), h3 = hash(cell.add(tick.mul(89)).add(11000));
          const r0 = U.linesClear.add(h1.mul(0.42)), grow = saturate(r.sub(r0).div(0.55));                                   // the tip, and how the wedge opens outwards
          return smoothstep(0.5, 0.36, abs(f).div(grow.mul(h3.mul(0.36).add(0.08)).add(1e-4))).mul(step(r0, r)).mul(step(0.5, h2));
        };
        streak.assign(saturate(ring(96, 0.0).add(ring(173, 0.4).mul(0.75))));
      });
      out.assign(mix(out, U.linesColor.mul(1.15), saturate(streak.mul(U.lines))));       // drawn over the picture, not added: lines stay crisp over bright effects
    });
    out.mulAssign(U.dim.oneMinus());
    If(U.impact.greaterThan(0.001), () => {
      // two-tone: everything brighter than the threshold becomes paper, the rest ink (or the other way round)
      const luma = dot(out, vec3(0.2126, 0.7152, 0.0722));
      const tone = smoothstep(U.threshold.mul(0.7), U.threshold.mul(1.5), luma);
      const two = mix(U.ink, U.paper, mix(tone, tone.oneMinus(), U.invert));
      out.assign(mix(out, two, U.impact));
    });
    return out;
  })();

  return { uniforms: U, apply };
}
