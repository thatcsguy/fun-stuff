// TSL materials for the mesh-based effect layers (arcs, rings, beams, decals,
// ribbons, distortion). Every material is built once and shared by all meshes
// of its type: per-instance values come from `mesh.userData` through userData()
// uniform nodes, so spawning an effect never compiles a shader.
//
// userData convention:  uA = (t0, duration, intensity, extra)   uB, uD = per-type vec4   uC = colour vec3 (linear HDR)
import * as THREE from 'three';
import {
  Fn, vec2, vec3, vec4, float, sin, cos, mix, exp, normalize, cross, length, max, min, clamp, smoothstep, pow, sqrt, uv, abs, dot, step, saturate, select, atan, fwidth, sign,
  positionGeometry, cameraPosition, cameraWorldMatrix, modelViewMatrix, normalView, positionViewDirection, userData, attribute, vertexStage, If,
  positionView, perspectiveDepthToViewZ, cameraNear, cameraFar, screenUV, texture, mod, floor, fract,
} from 'three/tsl';
import { noise, cellEdge } from './tsl-util.js';

const PI = Math.PI, TAU = Math.PI * 2;

function base(blend = 'add') {
  const m = new THREE.MeshBasicNodeMaterial();
  m.transparent = true; m.depthWrite = false; m.side = THREE.DoubleSide; m.fog = false; m.forceSinglePass = true;      // three would draw the back sides and then the front sides in two passes; what is added up comes out the same in one
  if (blend === 'premult') { m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; } else m.blending = THREE.AdditiveBlending;
  return m;
}
const U = () => ({ uA: userData('uA', 'vec4'), uB: userData('uB', 'vec4'), uC: userData('uC', 'vec3'), uD: userData('uD', 'vec4') });
const easeOut = (k) => k.oneMinus().pow(3).oneMinus();

export function buildMaterials(uTime) {
  const M = {};

  // ---- expanding ring (flat quad, any orientation). uB = (thickness 0..1, start radius 0..1, noise amount, -)
  {
    const { uA, uB, uC } = U(), m = M.ring = base();
    m.colorNode = Fn(() => {
      const k = saturate(uTime.sub(uA.x).div(uA.y)), p = uv().sub(0.5).mul(2), r = length(p);
      const front = mix(uB.y, 0.96, easeOut(k)), w = uB.x.mul(k.mul(0.5).oneMinus());
      const band = smoothstep(front.sub(w), front, r).pow2().mul(smoothstep(front.add(w.mul(0.2)).add(0.012), front, r));
      const n = noise(vec2(atan(p.y, p.x).div(TAU).mul(4), r.mul(0.6).sub(k.mul(0.3)))).r;
      const hot = smoothstep(front.sub(w.mul(0.3)), front, r).mul(band); // leading edge goes white
      const col = uC.mul(band).mul(mix(1, n.mul(1.6), uB.z)).add(vec3(1, 1, 1).mul(hot).mul(length(uC).mul(0.5)));
      return vec4(col.mul(uA.z).mul(k.oneMinus().pow(1.6)), 1);
    })();
  }

  // ---- flare: camera-facing glow with a star and an anamorphic streak. uB = (streak, rays, halo, flicker). duration <= 0: intensity is driven directly
  {
    const { uA, uB, uC } = U(), m = M.flare = base();
    m.positionNode = cameraWorldMatrix.mul(vec4(positionGeometry.xy, 0, 0)).xyz;
    m.depthTest = true;
    m.colorNode = Fn(() => {
      const k = saturate(uTime.sub(uA.x).div(max(uA.y, 1e-4)));
      const env = select(uA.y.greaterThan(0), k.oneMinus().pow(2.2).mul(smoothstep(0, 0.08, k).mul(0.5).add(0.5)), float(1));
      const p = uv().sub(0.5).mul(2), d = length(p), ax = abs(p.x), ay = abs(p.y);
      const edge = saturate(d.oneMinus());
      const core = exp(d.mul(d).mul(-90)).mul(2.4).add(exp(d.mul(d).mul(-14)).mul(0.5));
      const halo = edge.pow(3).mul(0.09).mul(uB.z);
      const streak = exp(ay.mul(-55)).mul(saturate(ax.oneMinus()).pow(2.5)).mul(uB.x).mul(0.9);
      const rays = exp(ax.mul(ay).mul(-260)).mul(edge.pow2()).mul(uB.y).add(exp(abs(p.x.add(p.y)).mul(abs(p.x.sub(p.y))).mul(-260)).mul(edge.pow(3)).mul(uB.y).mul(0.4));
      const fl = sin(uTime.mul(97)).mul(sin(uTime.mul(61))).mul(uB.w).add(1);
      const white = vec3(1, 1, 1).mul(core.mul(0.7));
      return vec4(uC.mul(core.add(halo).add(streak).add(rays)).add(white.mul(length(uC).mul(0.4))).mul(uA.z).mul(env).mul(fl), 1);
    })();
  }

  // ---- slash crescent. Geometry is a (u, v) grid; the vertex shader bends it into an arc.
  //      uA = (t0, sweep duration, intensity, linger factor)  uB = (arc radians, inner radius, outer radius, direction +-1)  uD = (cone slope, -, -, seed)
  {
    const { uA, uB, uC, uD } = U(), m = M.crescent = base();
    m.positionNode = Fn(() => {
      const u = uv().x, v = uv().y, ang = u.sub(0.5).mul(uB.x);
      const taper = pow(max(sin(u.mul(PI)), 0), 0.55);
      const rIn = mix(uB.z.mul(0.985), uB.y, taper), r = mix(rIn, uB.z, v);
      return vec3(sin(ang).mul(r), uB.z.sub(r).mul(uD.x), cos(ang).mul(r).negate());
    })();
    m.colorNode = Fn(() => {
      const k = uTime.sub(uA.x).div(uA.y);                              // 0..1 sweep, then lingers to 1 + linger
      const u0 = uv().x, v = uv().y, u = select(uB.w.greaterThan(0), u0, u0.oneMinus());
      const head = easeOut(saturate(k)).mul(1.08);
      const behind = head.sub(u);
      const trail = saturate(behind.div(0.75).oneMinus()).mul(smoothstep(0, 0.035, behind));
      const n = noise(vec2(u.mul(1.3).sub(k.mul(0.5)).add(uD.w), v.mul(2.2)));
      const streak = noise(vec2(u.mul(0.6).add(uD.w.mul(3)), v.mul(9))).b;
      const erode = saturate(k.sub(0.55).div(uA.w.add(0.45)));          // burns away after the sweep
      const keep = smoothstep(erode, erode.add(0.25), n.r.mul(0.7).add(trail.mul(0.3)).add(0.02));
      const edge = exp(v.sub(0.9).div(0.045).pow2().negate());          // the blade's edge: thin and white hot
      const body = smoothstep(0.0, 0.9, v).pow(2.2).mul(smoothstep(1.0, 0.93, v)).mul(streak.mul(1.5).add(0.25));
      const rim = smoothstep(1.0, 0.9, v).mul(smoothstep(0.75, 0.9, v)).mul(0.6);
      const ends = smoothstep(0, 0.06, u0).mul(smoothstep(1, 0.94, u0));
      const a = trail.mul(keep).mul(ends).mul(uA.z);
      const col = uC.mul(body.mul(1.9).add(rim.mul(1.6))).add(mix(uC, vec3(1, 1, 1), 0.5).mul(edge).mul(4.2));
      return vec4(col.mul(a), 1);
    })();
  }

  // ---- beam card: a quad from uP0 to uP1 that turns about the beam axis to face the camera.
  //      uA = (t0, core half-width m, intensity, scroll speed m/s)  uB = (card half-width m, flicker, -, seed)
  const beamVertex = (uP0, uP1, halfWidth) => Fn(() => {
    const c = mix(uP0, uP1, positionGeometry.y), axis = normalize(uP1.sub(uP0));
    const sideRaw = cross(axis, cameraPosition.sub(c)), sl = length(sideRaw);
    const side = select(sl.greaterThan(1e-4), sideRaw.div(max(sl, 1e-5)), vec3(1, 0, 0));
    return c.add(side.mul(positionGeometry.x.mul(2).mul(halfWidth)));
  })();
  {
    const { uA, uB, uC } = U(), uP0 = userData('uP0', 'vec3'), uP1 = userData('uP1', 'vec3'), m = M.beam = base();
    m.positionNode = beamVertex(uP0, uP1, uB.x);
    const vLen = vertexStage(length(uP1.sub(uP0)));
    m.colorNode = Fn(() => {
      const x = uv().x.sub(0.5).mul(2), ax = abs(x), s = uv().y.mul(vLen), t = uTime;
      const flow = s.sub(t.mul(uA.w));                                   // a coordinate that runs down the beam
      const w = uA.y.div(uB.x);                                          // nominal half-width as a fraction of the card
      const n1 = noise(vec2(flow.mul(0.03), x.mul(0.3).add(uB.w))).r;
      // pulses travelling down the beam: they fatten and brighten it as they pass
      const pulse = pow(sin(flow.mul(0.55)).mul(0.5).add(0.5), 6).add(pow(sin(flow.mul(0.21).add(1.7)).mul(0.5).add(0.5), 12).mul(1.5));
      // thin blinding core
      const core = exp(x.div(w.mul(0.36).mul(pulse.mul(0.3).add(1))).pow2().negate());
      // sheath: long filaments of energy, each layer scrolling at its own rate, dark gaps between them
      const sheathW = w.mul(2.7).mul(n1.mul(0.5).add(0.75)).mul(pulse.mul(0.22).add(1));
      const env = exp(x.div(sheathW).pow2().negate());
      const f1 = noise(vec2(flow.mul(0.012), x.mul(2.3).add(uB.w))).b;
      const f2 = noise(vec2(flow.mul(0.021).add(t.mul(0.9)), x.mul(5.1).add(uB.w.mul(1.7)))).b;
      const f3 = noise(vec2(flow.mul(0.05), x.mul(1.1).add(0.37))).g;
      const fil = pow(f1, 3.5).mul(1.9).add(pow(f2, 5).mul(2.4)).mul(f3.mul(0.9).add(0.3));
      const sheath = env.mul(fil.add(0.1)).mul(pulse.mul(0.9).add(1));
      const outer = saturate(ax.oneMinus()).pow(3).mul(n1.mul(0.6).add(0.5)).mul(0.09);
      const fl = sin(t.mul(83)).mul(sin(t.mul(47))).mul(uB.y).add(1);
      const ends = smoothstep(0, 0.012, uv().y).mul(smoothstep(1, 0.995, uv().y));
      // Close to the camera the beam covers a lot of screen and its layers pile up into flat white, so the sheath (not the core) eases off there.
      const near = smoothstep(6, 24, positionView.z.negate()).mul(0.68).add(0.32);
      const col = vec3(1, 0.97, 0.92).mul(core.mul(7)).add(uC.mul(core.mul(2).add(sheath.mul(0.95).mul(near)).add(outer.mul(near))));
      return vec4(col.mul(uA.z).mul(fl).mul(ends), 1);
    })();
  }

  // ---- beam shell: open cylinder around the beam with helix strands and fast streaks (gives the beam volume from every angle).
  //      uA = (t0, -, intensity, scroll speed)  uB = (length m, helix radians per m, fade-out fraction at the far end, seed)
  {
    const { uA, uB, uC } = U(), m = M.shell = base();
    m.colorNode = Fn(() => {
      const th = uv().x, s = uv().y.mul(uB.x), t = uTime;
      const helix = pow(sin(th.mul(TAU).mul(2).add(s.mul(uB.y)).sub(t.mul(uA.w).mul(uB.y))).mul(0.5).add(0.5), 26)
        .add(pow(sin(th.mul(TAU).mul(3).sub(s.mul(uB.y).mul(0.6)).sub(t.mul(13))).mul(0.5).add(0.5), 22).mul(0.35));
      const st = pow(noise(vec2(th.mul(2), s.mul(0.02).sub(t.mul(uA.w).mul(0.05)).add(uB.w))).b, 3).mul(2.5);
      const ndv = abs(dot(normalView, positionViewDirection));
      const facing = mix(0.45, 1, ndv);
      const ends = smoothstep(0, 0.02, uv().y).mul(smoothstep(1, max(uB.z, 0.01).oneMinus(), uv().y));
      const near = smoothstep(6, 24, positionView.z.negate()).mul(0.65).add(0.35);
      return vec4(uC.mul(helix.mul(5)).add(vec3(1, 1, 1).mul(helix.pow2().mul(1.5))).add(uC.mul(st.mul(0.35))).mul(facing).mul(near).mul(uA.z).mul(ends), 1);
    })();
  }

  // ---- floor telegraph. Quad on the floor, local forward = -Z.
  //      uA = (t0, warn s, shape 0 circle 1 ring 2 cone 3 line, flash s)  uB = (radius or length, inner radius or width, half angle, intensity)
  //      uD = (quad size x, quad size z, forward offset of the shape origin from the quad centre, -)
  {
    const { uA, uB, uC, uD } = U(), m = M.telegraph = base('premult'); m.side = THREE.FrontSide;
    m.colorNode = Fn(() => {
      const q = uv().sub(0.5).mul(uD.xy), p = vec2(q.x, q.y.add(uD.z)).toVar();   // metres, +y forward, origin at the shape's origin
      const R = uB.x, len = length(p), shape = uA.z;
      const d = float(0).toVar(), fc = float(0).toVar();                           // signed distance, fill coordinate 0..1
      If(shape.lessThan(0.5), () => { d.assign(len.sub(R)); fc.assign(len.div(R)); })
        .ElseIf(shape.lessThan(1.5), () => { const mid = R.add(uB.y).mul(0.5), half = R.sub(uB.y).mul(0.5); d.assign(abs(len.sub(mid)).sub(half)); fc.assign(len.sub(uB.y).div(R.sub(uB.y))); })
        .ElseIf(shape.lessThan(2.5), () => {
          const c = vec2(sin(uB.z), cos(uB.z)), pp = vec2(abs(p.x), p.y);
          const l = len.sub(R), mm = length(pp.sub(c.mul(clamp(dot(pp, c), 0, R))));
          d.assign(max(l, mm.mul(sign(c.y.mul(pp.x).sub(c.x.mul(pp.y)))))); fc.assign(len.div(R));
        })
        .Else(() => {
          const b = vec2(uB.y.mul(0.5), R.mul(0.5)), e = abs(p.sub(vec2(0, R.mul(0.5)))).sub(b);
          d.assign(length(max(e, 0)).add(min(max(e.x, e.y), 0))); fc.assign(p.y.div(R));
        });
      const t = uTime.sub(uA.x), prog = saturate(t.div(uA.y)), fl = t.sub(uA.y).div(uA.w);           // fl > 0: it has gone off
      const aa = max(fwidth(d), 0.002);
      const inside = smoothstep(aa, aa.negate(), d);
      const rimW = max(float(0.07), aa.mul(1.6));
      const rim = smoothstep(rimW.add(aa), rimW.sub(aa).max(0), abs(d));
      const rim2 = smoothstep(rimW.mul(0.5).add(aa), 0, abs(d.add(0.32))).mul(0.45);                 // thin inner echo line
      const filled = step(fc, prog).mul(inside);
      const lead = exp(fc.sub(prog).mul(R).div(0.14).pow2().negate()).mul(inside).mul(step(prog, 0.999));
      // What it covers is stained, not painted over: the floor under it goes darker (the alpha) and takes the colour, so its slabs show through and the red stays red on a lit floor. The part
      // already filled is stained more. The light is where it counts: the edge and a band inside it, the lead line and its trail.
      const band = exp(d.mul(1.1)).mul(inside), trail = exp(fc.sub(prog).mul(R).mul(0.55)).mul(filled);
      const pulse = sin(t.mul(mix(6, 26, prog.pow2()))).mul(0.5).add(0.5).mul(prog).mul(0.6).add(1);
      const outer = exp(max(d, 0).mul(-3.2)).mul(inside.oneMinus()).mul(0.3);
      const fadeIn = smoothstep(0, 0.12, t);
      const live = rim.mul(2.6).mul(pulse).add(rim2).add(inside.mul(0.085)).add(filled.mul(0.09)).add(band.mul(0.22)).add(trail.mul(0.3)).add(lead.mul(3)).add(outer);
      // The blow lights the shape's edge, and only a breath of its middle: whoever stands in it has to be seen in that very moment, and so have the cracks.
      const flashK = saturate(fl), flash = inside.mul(exp(d.mul(0.9)).mul(1.5).add(0.1)).add(rim.mul(4)).add(outer.mul(2.5)).mul(exp(flashK.mul(-5))).mul(flashK.oneMinus());
      const hit = step(0, fl);
      const e = mix(live.mul(fadeIn), flash, hit).mul(uB.w);
      const col = mix(uC, mix(uC, vec3(1, 1, 1), 0.55), saturate(lead.add(hit.mul(0.7)).add(rim.mul(0.12))));
      const a = inside.mul(0.3).add(filled.mul(0.16)).mul(mix(float(0.5), float(1), saturate(uB.w))).mul(fadeIn).mul(mix(float(1), flashK.oneMinus(), hit));
      return vec4(col.mul(e), a);
    })();
  }

  // ---- ground crack + scorch (tower impact). uA = (t0, total s, cooling s, intensity)  uB = (seed, crack scale, -, -)
  {
    const { uA, uB, uC } = U(), m = M.crack = base('premult'); m.side = THREE.FrontSide;
    m.colorNode = Fn(() => {
      const t = uTime.sub(uA.x), p = uv().sub(0.5).mul(2), r = length(p), th = atan(p.y, p.x).div(TAU);
      const warp = noise(p.mul(0.3).add(uB.x)).rg.sub(0.5);
      const q = p.add(warp.mul(0.16));
      const big = cellEdge(q.mul(uB.y.mul(0.42)).add(uB.x));                          // slabs
      const fine = cellEdge(q.mul(uB.y.mul(1.25)).add(uB.x.mul(2.3)));                // shattered centre
      const n2 = noise(vec2(th.mul(3).add(warp.x.mul(0.12)), r.mul(0.07).add(uB.x))).g;
      const wBig = mix(float(0.05), float(0.012), smoothstep(0.1, 0.9, r)), aaB = fwidth(big).mul(1.2);
      const cBig = smoothstep(wBig.add(aaB), wBig.mul(0.35), big);
      const aaF = fwidth(fine).mul(1.2), cFine = smoothstep(aaF.add(0.03), 0.008, fine).mul(smoothstep(0.55, 0.12, r));
      const lw2 = fwidth(n2).mul(1.3).add(0.006), rad = smoothstep(lw2, lw2.mul(0.3), abs(n2.sub(0.5))).mul(smoothstep(0.08, 0.25, r));   // long radial cracks
      const reach = smoothstep(1.0, 0.3, r.add(noise(p.mul(0.5).add(uB.x)).r.sub(0.5).mul(0.6)));
      const grow = smoothstep(r.mul(0.12), r.mul(0.12).add(0.05), t);                 // cracks race outward
      const cracks = max(max(cBig, cFine.mul(0.8)), rad).mul(reach).mul(grow);
      const heat = exp(t.div(uA.z).negate()).mul(smoothstep(1.1, 0.0, r).add(0.15));
      const glow = mix(vec3(0.8, 0.05, 0.0), uC, saturate(heat.mul(1.6))).mul(heat.mul(3.2)).add(vec3(1, 0.85, 0.6).mul(heat.pow(3).mul(2.5)));
      const centre = exp(r.mul(r).mul(-10)).mul(exp(t.div(uA.z.mul(0.5)).negate())).mul(0.8);
      const life = smoothstep(uA.y, uA.y.sub(min(float(2), uA.y.mul(0.6))), t);
      const scorch = smoothstep(0.9, 0.05, r.add(noise(p.mul(0.8).add(uB.x)).g.sub(0.5).mul(0.7))).mul(0.55);
      const a = saturate(scorch.add(cracks.mul(0.95))).mul(life).mul(smoothstep(0, 0.1, t));
      return vec4(glow.mul(cracks).add(uC.mul(centre)).mul(uA.w).mul(life), a);
    })();
  }

  // ---- soft round floor glow (a fake light pool that mirrors nicely on a wet floor). duration <= 0: persistent, intensity driven directly
  {
    const { uA, uC } = U(), m = M.glowDecal = base(); m.side = THREE.FrontSide;
    m.colorNode = Fn(() => {
      const k = saturate(uTime.sub(uA.x).div(max(uA.y, 1e-4))), env = select(uA.y.greaterThan(0), k.oneMinus().pow2(), float(1));
      const d = length(uv().sub(0.5).mul(2));
      return vec4(uC.mul(exp(d.mul(d).mul(-5)).mul(saturate(d.oneMinus())).mul(uA.z).mul(env)), 1);
    })();
  }

  // ---- dash after-image: fresnel shell that dissolves upward. Works on any geometry (capsule stand-in or a baked pose).
  //      uA = (t0, duration, intensity, seed)  uD = (height of the geometry in its own units, -, -, -)
  {
    const { uA, uC, uD } = U(), m = M.ghost = base();
    m.colorNode = Fn(() => {
      const k = saturate(uTime.sub(uA.x).div(uA.y)), h = saturate(positionGeometry.y.div(max(uD.x, 1e-3)));
      const ndv = abs(dot(normalView, positionViewDirection));
      const rim = pow(saturate(ndv.oneMinus()), 2.0).mul(1.25).add(0.04);
      const n = noise(vec2(positionGeometry.x.add(positionGeometry.z).mul(0.45).add(uA.w), positionGeometry.y.mul(0.35).sub(uTime.mul(0.3)))).r;
      const dissolve = smoothstep(k.mul(1.15), k.mul(1.15).add(0.18), n.mul(0.6).add(h.oneMinus().mul(0.4)).add(0.1));
      const scan = sin(positionGeometry.y.mul(52).sub(uTime.mul(30))).mul(0.5).add(0.5).pow2().mul(0.5).add(0.6);
      return vec4(uC.mul(rim).mul(scan).mul(dissolve).mul(uA.z).mul(k.oneMinus().pow(1.3)), 1);
    })();
  }

  // ---- scorch ring left on the floor by a shockwave: a charred band with embers that cool.
  //      uA = (t0, life s, intensity, seed)  uB = (band radius 0..1, band half-width, cooling s, -)
  {
    const { uA, uB, uC } = U(), m = M.scorch = base('premult'); m.side = THREE.FrontSide;
    m.colorNode = Fn(() => {
      const t = uTime.sub(uA.x), p = uv().sub(0.5).mul(2), r = length(p), th = atan(p.y, p.x).div(TAU);
      const n = noise(vec2(th.mul(6), r.mul(0.8).add(uA.w))).r, n2 = noise(p.mul(1.4).add(uA.w)).g;
      const streak = pow(noise(vec2(th.mul(14).add(uA.w), r.mul(0.15))).b, 2);
      const band = exp(r.sub(uB.x).add(n.sub(0.5).mul(0.08)).div(uB.y).pow2().negate());
      const inner = smoothstep(uB.x, 0.0, r).mul(n2.mul(0.2).add(0.06)).mul(streak.add(0.4));
      const dark = band.mul(streak.mul(0.55).add(0.35)).add(inner);
      const heat = exp(t.div(max(uB.z, 1e-3)).negate());
      const emb = band.pow2().mul(smoothstep(0.5, 0.85, n2.add(streak.mul(0.35)))).mul(heat).mul(4).add(band.mul(heat.pow(3)).mul(1.2));
      const life = smoothstep(uA.y, uA.y.mul(0.6), t).mul(smoothstep(0, 0.12, t));
      const edge = smoothstep(1.0, 0.94, r);
      return vec4(mix(vec3(1.0, 0.2, 0.02), uC, saturate(heat.mul(1.5))).mul(emb).mul(uA.z).mul(life).mul(edge), saturate(dark).mul(0.82).mul(life).mul(edge));
    })();
  }

  // ---- dome of light (phase burst): a unit sphere that the vertex shader blows up. uA = (t0, duration, intensity, seed)  uB = (final radius m, start radius m, band count, -)
  {
    const { uA, uB, uC } = U(), m = M.dome = base();
    const kOf = () => saturate(uTime.sub(uA.x).div(max(uA.y, 1e-4)));
    m.positionNode = Fn(() => positionGeometry.mul(mix(uB.y, uB.x, easeOut(kOf()))))();
    m.colorNode = Fn(() => {
      const k = kOf(), ndv = abs(dot(normalView, positionViewDirection));
      const rim = pow(saturate(ndv.oneMinus()), 4.5).mul(1.5);
      const n = noise(vec2(uv().x.mul(3).add(uA.w), uv().y.mul(1.5).sub(k.mul(0.6)))).b;
      const bands = pow(sin(uv().y.mul(uB.z).sub(k.mul(9))).mul(0.5).add(0.5), 5).mul(0.35);
      const body = rim.mul(n.mul(1.6).add(0.5)).add(bands.mul(rim));     // a shell, not a filled ball: nothing face-on
      const fade = k.oneMinus().pow(1.7).mul(smoothstep(0, 0.04, k));
      return vec4(uC.mul(body).add(vec3(1, 1, 1).mul(rim.pow(3).mul(0.9))).mul(uA.z).mul(fade), 1);
    })();
  }

  // ---- sigil: a rune circle of layered rings turning at different rates. Flat quad, any orientation.
  //      uA = (t0, draw-in s, intensity, phase)  uB = (spin rad/s, stop time (0 = live), fade-out s, glyph seed)
  const sigilColor = (uA, uB, uC) => Fn(() => {
    const t = uTime.sub(uA.x), p = uv().sub(0.5).mul(2), r = length(p), th = atan(p.y, p.x);
    const aa = max(fwidth(r), 0.0008).mul(1.3);
    const line = (d, w) => smoothstep(float(w).add(aa), float(w).mul(0.3), abs(d));
    const ang = (k) => th.add(uTime.mul(uB.x).mul(k)).add(uA.w).div(TAU);           // turns, rotating
    const grow = (i) => saturate(t.div(max(uA.y, 1e-3)).mul(1.7).sub(i * 0.14));    // layers draw in one after another
    const drawn = (a, g) => step(fract(a), g);                                       // sweeps around the circle as it appears
    const rnd = (x) => fract(sin(x).mul(43758.5453));
    // distance to a random rune made of 4 strokes on a 3 x 3 lattice; q in [-1, 1]
    const glyph = (q, id) => {
      const d = float(9).toVar();
      for (let j = 0; j < 4; j++) {
        const h = (n) => floor(rnd(id.mul(12.9898).add(uB.w).add(j * 78.233 + n * 37.719)).mul(3)).sub(1).mul(0.8);
        const a = vec2(h(1), h(2)), b = vec2(h(3), h(4)), pa = q.sub(a), ba = b.sub(a);
        const hh = saturate(dot(pa, ba).div(max(dot(ba, ba), 1e-4)));
        d.assign(min(d, length(pa.sub(ba.mul(hh)))));
      }
      return d;
    };
    const e = float(0).toVar();
    // outer double ring
    const a0 = ang(0.2), g0 = grow(0);
    e.addAssign(line(r.sub(0.972), 0.007).add(line(r.sub(0.935), 0.003)).mul(drawn(a0, g0)));
    // rune band
    const N1 = 26, a1 = ang(0.2).mul(N1), cell = mod(floor(a1), N1), g1 = grow(1);
    const q1 = vec2(fract(a1).sub(0.5).mul(3.0), r.sub(0.875).div(0.042));
    const gd = glyph(q1, cell), gaa = max(fwidth(gd), 0.02);
    e.addAssign(smoothstep(gaa.add(0.17), 0.07, gd).mul(step(abs(q1.y), 1.15)).mul(step(abs(q1.x), 1.25)).mul(drawn(ang(0.2), g1)).mul(1.1));
    e.addAssign(line(r.sub(0.815), 0.004).mul(drawn(a0, g1)));
    // tick ring, turning the other way
    const a2 = ang(-0.45), g2 = grow(2);
    const minor = smoothstep(0.16, 0.08, abs(fract(a2.mul(72)).sub(0.5))).mul(smoothstep(0.004, 0.0, abs(r.sub(0.765)).sub(0.022)));
    const major = smoothstep(0.035, 0.018, abs(fract(a2.mul(12)).sub(0.5))).mul(smoothstep(0.004, 0.0, abs(r.sub(0.745)).sub(0.045)));
    e.addAssign(minor.mul(0.7).add(major).mul(drawn(a2, g2)));
    e.addAssign(line(r.sub(0.69), 0.004).mul(drawn(a2, g2)));
    // fast dashed ring
    const a3 = ang(1.3), g3 = grow(3);
    e.addAssign(line(r.sub(0.655), 0.009).mul(step(0.45, fract(a3.mul(18)))).mul(g3));
    // hexagram: two triangles, with a small circle on each point
    const thH = ang(-0.25).mul(TAU), g4 = grow(4), third = TAU / 3;
    const tri = (o) => r.mul(cos(mod(thH.add(o), third).sub(third / 2))).sub(0.305);
    e.addAssign(line(tri(0), 0.0045).add(line(tri(Math.PI / 3), 0.0045)).mul(step(r, 0.63)).mul(g4));
    const a6 = mod(thH.add(Math.PI / 6), Math.PI / 3).sub(Math.PI / 6), qv = vec2(r.mul(cos(a6)).sub(0.61), r.mul(sin(a6)));
    e.addAssign(line(length(qv).sub(0.04), 0.004).add(smoothstep(0.016, 0.008, length(qv))).mul(g4));
    // inner rings and the centre rune
    const g5 = grow(5), a5 = ang(0.7);
    e.addAssign(line(r.sub(0.3), 0.004).add(line(r.sub(0.262), 0.006).mul(step(0.3, fract(a5.mul(9))))).mul(g5));
    const thC = a5.mul(TAU), qc = vec2(r.mul(cos(thC)), r.mul(sin(thC))).div(0.15), cd = glyph(qc, float(101));
    e.addAssign(smoothstep(max(fwidth(cd), 0.02).add(0.13), 0.05, cd).mul(step(r, 0.2)).mul(g5).mul(1.2));
    const fill = exp(r.mul(r).mul(-2.5)).mul(0.05).add(smoothstep(1.0, 0.8, r).mul(0.025)).mul(g0);
    const flick = sin(t.mul(7).add(r.mul(18))).mul(0.12).add(0.88);
    const out = select(uB.y.greaterThan(0), saturate(uTime.sub(uB.y).div(max(uB.z, 1e-3))).oneMinus(), float(1));
    const mask = smoothstep(1.0, 0.985, r);
    const lines = e.mul(flick);
    return vec4(uC.mul(lines.mul(2.0).add(fill)).add(vec3(1, 1, 1).mul(lines.mul(0.16))).mul(uA.z).mul(out).mul(mask), 1);
  })();
  { const { uA, uB, uC } = U(), m = M.sigil = base(); m.side = THREE.FrontSide; m.colorNode = sigilColor(uA, uB, uC); }       // floor: one-sided so the mirror does not show it twice
  { const { uA, uB, uC } = U(), m = M.sigilUp = base(); m.colorNode = sigilColor(uA, uB, uC); }                                // upright: both sides

  // ================= ribbons (per-vertex birth time; uv.x across 0..1, uv.y = metres along) =================
  const birth = attribute('birth', 'float');

  // blade trail: uA = (life s, intensity, -, seed). a = hilt side (uv.x 0), b = tip (uv.x 1)
  {
    const { uA, uC } = U(), m = M.bladeTrail = base();
    const vAge = vertexStage(uTime.sub(birth));
    m.colorNode = Fn(() => {
      const k = saturate(vAge.div(uA.x)), u = uv().x, s = uv().y;
      const streak = noise(vec2(s.mul(0.22).add(uA.w), u.mul(2.4))).b;
      const thin = smoothstep(k.mul(0.95).sub(0.05), k.mul(0.95).add(0.25), u);            // old parts shrink towards the tip
      const edge = exp(u.sub(0.94).div(0.05).pow2().negate());
      const body = pow(u, 2.5).mul(streak.mul(1.4).add(0.3));
      const col = uC.mul(body.mul(1.2)).add(mix(uC, vec3(1, 1, 1), 0.6).mul(edge).mul(3).mul(k.oneMinus()));
      return vec4(col.mul(thin).mul(k.oneMinus().pow(1.5)).mul(uA.y), 1);
    })();
  }

  // dash streak: uA = (life s, intensity, -, seed)
  {
    const { uA, uC } = U(), m = M.streak = base();
    const vAge = vertexStage(uTime.sub(birth));
    m.colorNode = Fn(() => {
      const k = saturate(vAge.div(uA.x)), u = uv().x, s = uv().y;
      const lines = pow(noise(vec2(s.mul(0.05).add(uA.w), u.mul(5))).b, 2.5).mul(1.5);
      const lines2 = pow(noise(vec2(s.mul(0.11).add(uA.w.mul(2)), u.mul(13))).g, 4).mul(1.8);
      const env = pow(max(sin(u.mul(PI)), 0), 0.7);
      const squeeze = smoothstep(k.mul(0.5), k.mul(0.5).add(0.2), abs(u.sub(0.5)).mul(2).oneMinus());   // collapses to its centre line as it dies
      const born = smoothstep(0, 0.02, vAge);
      const col = uC.mul(lines.add(lines2).add(0.25)).add(vec3(1, 1, 1).mul(pow(lines, 2).mul(0.25)));
      return vec4(col.mul(env).mul(squeeze).mul(born).mul(k.oneMinus().pow(1.8)).mul(uA.y), 1);
    })();
  }

  // What the laser leaves on the floor: everything it has swept over, white where it is now, orange in streaks along its way for a moment, then dull char. Each cross-section reaches from near its
  // source (uv.x 0) to where it ends (uv.x 1). uA = (life s, how slowly it cools, intensity, seed)  uB = (x, z of the source, m from there within which the beam is too high to burn, m where it burns in full)
  {
    const { uA, uB, uC } = U(), m = M.sear = base('premult');
    const vAge = vertexStage(uTime.sub(birth)), vP = vertexStage(positionGeometry.xz);
    m.colorNode = Fn(() => {
      const age = vAge, p = vP, r = length(p.sub(uB.xy)), near = smoothstep(uB.z, uB.w, r);
      // two scales that never fall together, or the noise would show its tile on so wide a floor
      const groove = noise(vec2(r.mul(0.13).add(uA.w), noise(p.mul(0.017)).r.mul(0.12))).g, scratch = noise(vec2(r.mul(0.83), uA.w)).g, patch = noise(p.mul(0.031)).g, fine = noise(vec2(p.x.mul(0.8).sub(p.y.mul(0.6)), p.x.mul(0.6).add(p.y.mul(0.8))).mul(0.11)).g;
      const q = smoothstep(0.30, 0.78, groove.mul(0.36).add(scratch.mul(0.34)).add(patch.mul(0.30))), rough = fine.mul(0.5).add(patch.mul(0.5));      // q: how long this spot keeps its heat
      const heat = exp(age.div(mix(0.055, uA.y, q.mul(q))).negate()).mul(near).mul(rough.mul(0.5).add(0.75));
      const end = smoothstep(1.0, 0.985, uv().x), life = smoothstep(uA.x, uA.x.mul(0.25), age);
      const lit = vec3(0.34, 0.026, 0.003).mul(smoothstep(0.03, 0.35, heat)).add(uC.mul(smoothstep(0.28, 0.85, heat)).mul(0.75)).add(mix(uC, vec3(1, 0.95, 0.8), 0.6).mul(smoothstep(0.75, 1.0, heat)).mul(1.8));
      const char = rough.mul(0.5).add(q.mul(0.6)).mul(near).mul(0.85).mul(smoothstep(0, 0.12, age));
      return vec4(lit.mul(uA.z).mul(end).mul(life), char.mul(end).mul(life));
    })();
  }

  // The cut it burns into whatever stops it, along a strip on that surface: a white line, then orange, then red, with a dark edge. uv.x runs across the strip. uA = (life s, how slowly it cools, intensity, seed)
  {
    const { uA, uC } = U(), m = M.cut = base('premult');
    const vAge = vertexStage(uTime.sub(birth)), vP = vertexStage(positionGeometry);
    m.colorNode = Fn(() => {
      const age = vAge, n = noise(vec2(vP.x.add(vP.z).mul(0.19), vP.x.sub(vP.z).mul(0.19).add(vP.y.mul(0.3)))), n2 = noise(vec2(vP.x.sub(vP.z).mul(0.7), vP.x.add(vP.z).mul(0.7).add(vP.y))).g;
      const c = abs(uv().x.sub(0.5)).mul(2).add(n.g.sub(0.5).mul(0.7)), heat = exp(age.div(uA.y.mul(n2.mul(1.1).add(0.45))).negate()), half = heat.mul(0.6).add(0.12);
      const x = heat.mul(smoothstep(half, half.mul(0.25), c)), life = smoothstep(uA.x, uA.x.mul(0.4), age), mask = smoothstep(1.0, 0.6, c).mul(smoothstep(0, 0.12, uv().x)).mul(smoothstep(1, 0.88, uv().x));
      const lit = vec3(0.55, 0.045, 0.004).mul(smoothstep(0.02, 0.25, x)).mul(1.4).add(uC.mul(smoothstep(0.15, 0.6, x)).mul(1.8)).add(mix(uC, vec3(1, 0.95, 0.8), 0.6).mul(smoothstep(0.5, 0.95, x)).mul(4));
      return vec4(lit.mul(mask).mul(uA.z).mul(life), mask.mul(0.7).mul(life));
    })();
  }

  // ================= distortion layer (rendered into its own target; rg = screen UV offset) =================
  // Distortion is drawn into its own target, which has no scene depth. Each material therefore compares its own
  // view depth with the scene's depth texture (given through setSceneDepth) and fades out behind solid things.
  const depthRef = { tex: null };
  // All four channels simply add up.
  const dist = () => { const m = base(); m.depthTest = false; m.blending = THREE.CustomBlending; m.blendSrc = m.blendDst = m.blendSrcAlpha = m.blendDstAlpha = THREE.OneFactor; return m; };
  const sceneFade = () => {
    if (!depthRef.tex) return float(1);
    const sceneZ = perspectiveDepthToViewZ(texture(depthRef.tex, screenUV).r, cameraNear, cameraFar);
    return smoothstep(-0.05, 0.5, positionView.z.sub(sceneZ));        // view z is negative: larger = nearer the camera
  };
  const bend = (v) => { const l = length(v); return vec4(v, l.mul(sceneFade()), l); };      // the offset whole, and its size with and without what hides it: post.js makes one smooth weight of these two
  M.setSceneDepth = (tex) => { depthRef.tex = tex || null; for (const k of ['distRing', 'distBeam', 'distPuff']) if (M[k]) M[k].needsUpdate = true; };

  // expanding ring: pushes the image outward along the ring's radial direction. uA = (t0, duration, strength, -)  uB = (thickness, -, -, -)
  {
    const { uA, uB } = U(), m = M.distRing = dist();
    const vDir = vertexStage(modelViewMatrix.mul(vec4(positionGeometry.xy, 0, 0)).xy);
    m.colorNode = Fn(() => {
      const k = saturate(uTime.sub(uA.x).div(uA.y)), p = uv().sub(0.5).mul(2), r = length(p);
      const front = easeOut(k).mul(0.92), w = uB.x;
      const prof = exp(r.sub(front).div(w).pow2().negate()).mul(r.sub(front).div(w)).mul(-2.3);   // push ahead of the front, pull behind it
      const dir = normalize(vDir.add(vec2(1e-5, 0)));
      return bend(dir.mul(prof).mul(uA.z).mul(k.oneMinus().pow(1.5)).mul(0.013));
    })();
  }

  // heat haze along a beam. uA = (t0, -, strength, speed)  uB = (card half-width m, -, -, seed)
  {
    const { uA, uB } = U(), uP0 = userData('uP0', 'vec3'), uP1 = userData('uP1', 'vec3'), m = M.distBeam = dist();
    m.positionNode = beamVertex(uP0, uP1, uB.x);
    const vLen = vertexStage(length(uP1.sub(uP0)));
    m.colorNode = Fn(() => {
      const x = uv().x.sub(0.5).mul(2), s = uv().y.mul(vLen);
      const n = noise(vec2(s.mul(0.09).sub(uTime.mul(uA.w).mul(0.02)), x.mul(0.5).add(uTime.mul(0.7)).add(uB.w))).rg.sub(0.5);
      const mask = saturate(abs(x).oneMinus()).pow(1.5).mul(smoothstep(0, 0.03, uv().y)).mul(smoothstep(1, 0.97, uv().y));
      return bend(n.mul(mask).mul(uA.z).mul(0.02));
    })();
  }

  // heat puff: camera-facing blob of haze. uA = (t0, duration (<=0 persistent), strength, seed)
  {
    const { uA } = U(), m = M.distPuff = dist();
    m.positionNode = cameraWorldMatrix.mul(vec4(positionGeometry.xy, 0, 0)).xyz;
    m.colorNode = Fn(() => {
      const k = saturate(uTime.sub(uA.x).div(max(uA.y, 1e-4))), env = select(uA.y.greaterThan(0), k.oneMinus().pow(1.5), float(1));
      const p = uv().sub(0.5).mul(2), d = length(p);
      const n = noise(uv().mul(0.6).add(vec2(uA.w, uTime.mul(-0.9)))).rg.sub(0.5);
      return bend(n.mul(saturate(d.oneMinus()).pow2()).mul(uA.z).mul(env).mul(0.03));
    })();
  }

  return M;
}
