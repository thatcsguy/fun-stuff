// The 40 m fighting floor.
// Dark wet stone slabs laid in rings, with brass bands and a gear track let into it. It is read mostly through its reflection: every slab has its own polish and tilt, the brass mirrors the
// sky, puddles lie in the low slabs. Its own lights are thin and dim so floor telegraphs stay the brightest thing.
import * as THREE from 'three';
import { Fn, If, vec2, vec3, vec4, float, uniform, mix, smoothstep, saturate, normalize, length, dot, exp, max, min, abs, sin, cos, fract, floor, atan, dFdx, dFdy, select, step, pow, positionWorld, cameraPosition, cameraViewMatrix, reflector, transformNormalToView } from 'three/tsl';
import { noise, detail } from './noise.js';
import { worldCoord } from './palette.js';

const TAU = Math.PI * 2;
export const RADIUS = 40;
// ring boundaries (m) and how many slabs each ring is cut into
const BOUNDS = [3.6, 8, 12.6, 18, 25, 29, 33, 38.5];
const COUNTS = [1, 6, 12, 12, 24, 24, 36, 12, 60];

const hash1 = (n) => fract(sin(n.mul(12.9898).add(78.233)).mul(43758.5453));

export function createFloor(renderer, pal, fog, sky, uTime, opts = {}) {
  const q = opts.quality ?? 1;
  const U = {
    beat: uniform(0),          // beats: the whole ones counted, and how far into the next. A wave of light starts out on each
    pulse: uniform(0),         // 1 on a beat, decays
    wet: uniform(1),           // 0 dry stone .. 1 as wet as it gets
    reflect: uniform(1),       // overall reflection strength
    glow: uniform(1),          // overall inlay light
    wind: uniform(1),
  };

  // ---- pattern -------------------------------------------------------------------------------------------------
  const P = positionWorld.xz;
  const r = length(P).max(1e-4), rhat = P.div(r), that = vec2(rhat.y.negate(), rhat.x);    // radial and tangent unit vectors
  const turn = atan(P.x, P.y.negate()).div(TAU);                                            // -0.5..0.5, 0 at -Z, growing clockwise seen from above
  const dpx = dFdx(P), dpy = dFdy(P);
  const fwR = abs(dot(rhat, dpx)).add(abs(dot(rhat, dpy))).max(1e-5);                       // metres of radius per pixel
  const fwT = abs(dot(that, dpx)).add(abs(dot(that, dpy))).max(1e-5);                       // metres along the tangent per pixel
  const fwAny = max(fwR, fwT);
  // anti-aliased shapes from a distance in metres and that distance's width per pixel
  const line = (d, half, fw) => saturate(float(half).sub(abs(d)).div(fw).add(0.5));
  const band = (x, lo, hi, fw) => saturate(x.sub(lo).div(fw).add(0.5)).mul(saturate(float(hi).sub(x).div(fw).add(0.5)));
  // a light line that keeps its energy when it gets thinner than a pixel instead of shimmering
  const glowLine = (d, half, fw) => { const w = max(float(half), fw.mul(0.8)); return smoothstep(w.mul(2.2), 0, abs(d)).mul(float(half).div(w)); };

  // ring index and slab count
  let idx = float(0), nSeg = float(COUNTS[0]), dRing = float(99);
  BOUNDS.forEach((b, i) => { const s = step(b, r); idx = idx.add(s); nSeg = nSeg.add(s.mul(COUNTS[i + 1] - COUNTS[i])); });

  for (const b of [...BOUNDS, RADIUS]) { const d = r.sub(b); dRing = select(abs(d).lessThan(abs(dRing)), d, dRing); }
  const off = fract(idx.mul(0.5));                                                          // every other ring is laid half a slab round
  const cellF = turn.mul(nSeg).add(off);
  const arc = r.mul(TAU).div(nSeg);                                                         // slab length along the tangent
  const dSeam = fract(cellF.add(0.5)).sub(0.5).mul(arc).add(step(idx, 0.5).mul(99));        // signed metres to the nearest radial seam (none in the hub)
  const ringNearer = abs(dRing).lessThan(abs(dSeam));
  const seamD = min(abs(dRing), abs(dSeam));
  const seamDir = select(ringNearer, rhat.mul(dRing.sign()), that.mul(dSeam.sign()));       // points away from the seam
  const seamFw = select(ringNearer, fwR, fwT);
  const groove = line(seamD, 0.011, seamFw);
  const bevel = smoothstep(0.085, 0.0, seamD);

  const cellN = floor(cellF), sid = idx.mul(37).add(cellN.sub(step(nSeg.mul(0.5), cellN).mul(nSeg)).mul(step(0.5, idx))).add(11);      // the slab that lies across the join of the angle is one slab
  const h1 = hash1(sid), h2 = hash1(sid.add(0.37)), h3 = hash1(sid.add(0.71));

  // brass let into the stone
  const tooth = band(fract(turn.mul(72)), 0.25, 0.75, fwT.div(r.mul(TAU / 72)));
  const cell12 = fract(turn.mul(12).add(0.5)).sub(0.5);
  const starR = float(2.95).mul(abs(cell12).mul(1.05).oneMinus());                              // twelve-pointed rosette in the hub
  const hubLines = max(line(r.sub(starR), 0.028, fwAny), line(r.sub(1.15), 0.035, fwR)).mul(step(r, 3.2));
  const brass = saturate(band(r, 3.24, 3.6, fwR).add(band(r, 12.12, 12.48, fwR)).add(band(r, 24.0, tooth.mul(0.38).add(24.62), fwAny)).add(band(r, 38.0, 38.5, fwR)).add(hubLines));
  // fine engraved lines in the stone
  const engrave = saturate(line(r.sub(7.7), 0.012, fwR).add(line(r.sub(8.3), 0.012, fwR)).add(line(r.sub(17.72), 0.012, fwR)).add(line(r.sub(18.28), 0.012, fwR)).add(line(r.sub(28.7), 0.014, fwR)).add(line(r.sub(29.3), 0.014, fwR)).add(line(r.sub(33.45), 0.014, fwR)));

  // ---- water and stone -----------------------------------------------------------------------------------------
  const nLow = noise(P.mul(0.019)), nMid = noise(P.mul(0.071).add(0.37));
  const level = nLow.r.mul(0.62).add(nMid.g.mul(0.22)).add(h3.sub(0.5).mul(0.30)).add(U.wet.sub(1).mul(0.5));
  const puddle = smoothstep(0.50, 0.57, level).mul(brass.oneMinus());
  const damp = smoothstep(0.36, 0.56, level);                                            // the dark wet margin round a puddle
  const d1 = detail(P.mul(0.5)), d2 = detail(P.mul(0.117).add(vec2(0.21, 0.63)));
  const polished = smoothstep(0.72, 0.9, h1);                                              // a few slabs are worn smooth

  let nxz = d1.rg.sub(0.5).mul(0.36).add(d2.rg.sub(0.5).mul(0.22)).mul(polished.mul(0.6).oneMinus());
  nxz = nxz.add(seamDir.mul(bevel.mul(bevel.oneMinus()).mul(-1.5)));                       // slab edges roll down into the seam
  nxz = nxz.add(vec2(h2, h3).sub(0.5).mul(0.024).mul(step(0.5, idx)));                     // every slab sits a hair off level
  nxz = nxz.mul(brass.mul(0.75).oneMinus()).mul(puddle.oneMinus());
  const ripple = noise(P.mul(0.21).add(vec2(0.017, 0.009).mul(uTime))).ar.sub(noise(P.mul(0.17).sub(vec2(0.012, 0.015).mul(uTime))).ra).mul(0.030).mul(U.wind);
  nxz = nxz.add(ripple.mul(puddle));                                                       // wind on the water
  const nW = normalize(vec3(nxz.x, 1, nxz.y));

  const tone = mix(float(0.72), float(1.25), h1).mul(d1.b.mul(0.5).add(0.72)).mul(nLow.a.mul(0.5).add(0.75));
  const stone = mix(vec3(0.058, 0.062, 0.074), vec3(0.078, 0.073, 0.070), h2).mul(tone);
  const tarnish = smoothstep(0.35, 0.75, nMid.r.mul(0.6).add(d2.a.mul(0.4)));
  const brassCol = mix(vec3(0.44, 0.30, 0.18), vec3(0.12, 0.105, 0.10), tarnish.mul(0.8).add(0.1));
  let albedo = stone.mul(mix(float(1), float(0.55), damp)).mul(groove.mul(0.7).oneMinus()).mul(engrave.mul(0.6).oneMinus());
  albedo = mix(albedo, brassCol.mul(0.6), brass);
  albedo = mix(albedo, albedo.mul(0.45), puddle);

  const roughStone = float(0.36).add(d1.a.mul(0.26)).add(h2.sub(0.5).mul(0.2)).sub(polished.mul(0.2)).sub(damp.mul(0.12)).add(engrave.mul(0.25)).add(groove.mul(0.3));
  const roughBrass = float(0.20).add(tarnish.mul(0.26)).add(d1.a.mul(0.10));
  const rough = mix(mix(roughStone, roughBrass, brass), float(0.035), puddle).clamp(0.03, 1);

  // ---- light let into the floor --------------------------------------------------------------------------------
  const wc = worldCoord(r);
  const f = fract(U.beat), wave = exp(r.sub(f.mul(62)).div(7).pow2().negate()).mul(f.mul(0.6).oneMinus());      // from the middle to the rim in two thirds of a beat; the bands light up as it passes
  const cool = glowLine(r.sub(3.42), 0.022, fwR).add(glowLine(r.sub(12.3), 0.022, fwR).mul(0.8)).add(glowLine(r.sub(24.2), 0.022, fwR).mul(0.7)).mul(0.55).mul(wave.mul(1.1).add(1));   // inside the fighting disc the light is cool and thin, so amber and gold always mean danger
  let g = glowLine(r.sub(38.25), 0.035, fwR).mul(0.85).mul(wave.mul(1.1).add(1));
  g = g.mul(U.pulse.mul(0.7).add(1));
  const front = pal.edge(wc, 0.03);                                                        // the edge of a phase change crossing the floor
  g = g.mul(front.mul(5).add(1)).add(front.mul(0.045)).add(brass.mul(front).mul(0.3));
  const glow = pal.mix('inlay', wc).mul(g).add(pal.mix('trace', wc).mul(cool).mul(U.pulse.mul(1.2).add(1))).mul(pal.U.inlayGain).mul(U.glow);

  // ---- reflection ----------------------------------------------------------------------------------------------
  const V = normalize(cameraPosition.sub(positionWorld));
  const fres = pow(saturate(V.y).oneMinus(), 3.0);
  const gloss = rough.oneMinus();
  const kStone = fres.mul(0.80).add(0.045).mul(gloss.mul(gloss).mul(1.5).min(1)).mul(mix(float(0.55), float(1), damp));
  const kWater = fres.mul(0.82).add(0.17);
  const kBrass = fres.mul(0.42).add(0.09);
  const tintRefl = mix(vec3(1, 1, 1), brassCol.mul(1.25), brass);
  const k = mix(mix(kStone, kBrass, brass), kWater, puddle).mul(groove.mul(0.8).oneMinus()).mul(U.reflect);
  let mirror = null, reflected;
  if (q >= 0.5) {
    mirror = reflector({ resolutionScale: opts.reflectionScale ?? (q >= 1 ? 0.5 : 0.35), bounces: false, generateMipmaps: true, samples: opts.reflectionSamples ?? renderer.samples });
    mirror.target.rotateX(-Math.PI / 2); mirror.target.name = 'env-mirror';
    const nV = cameraViewMatrix.mul(vec4(nxz.x, 0, nxz.y, 0)).xyz;                         // the tilt, as the camera sees it
    mirror.uvNode = mirror.uvNode.add(vec2(nV.x.mul(-0.10), nV.z.mul(-0.30).add(nV.y.mul(0.12))));
    reflected = mirror.blur(rough.mul(0.62).add(0.035).min(0.55)).rgb;
  } else {
    const R = normalize(vec3(V.x.negate().add(nxz.x.mul(2)), V.y, V.z.negate().add(nxz.y.mul(2))));
    reflected = sky.lift(R, sky.color(R, false));                                                           // no planar pass: the floor mirrors the sky only
  }
  const emissive = reflected.mul(tintRefl).mul(k).add(glow);

  const mat = new THREE.MeshPhysicalNodeMaterial();
  mat.name = 'env-floor';
  mat.setupEnvironment = () => null;                                                       // the mirror is its environment: scene.environment must not light it twice
  mat.colorNode = albedo; mat.roughnessNode = rough.max(0.46);   // the lamps' own highlights stay broad and soft; the sharp glints come from the mirror
   mat.metalnessNode = brass.mul(0.08); mat.specularIntensityNode = float(0.16).sub(puddle.mul(0.10));
  mat.normalNode = transformNormalToView(nW); mat.emissiveNode = emissive;
  // Most of the lamps in the scene are flashes that are dark nearly all the time, and all of them are worked out for every pixel of the floor. A dark one is passed over
  // (never the first: what they all share is worked out with it, and would be missing after a branch not taken)
  const model = mat.setupLightingModel;
  mat.setupLightingModel = function (...a) { const m = model.apply(this, a), direct = m.direct; let first = true; m.direct = function (input, ...rest) { if (first) { first = false; direct.call(this, input, ...rest); return; } const c = vec3(input.lightColor).toVar(); If(c.x.add(c.y).add(c.z).greaterThan(1e-5), () => { direct.call(this, { ...input, lightColor: c }, ...rest); }); }; return m; };
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(RADIUS, 192).rotateX(-Math.PI / 2), mat);
  mesh.name = 'floor'; mesh.receiveShadow = true;

  return { mesh, material: mat, mirror, U, masks: { brass, puddle } };
}
