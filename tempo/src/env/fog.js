// Height fog shared by everything the arena draws, and offered to the rest of the scene as scene.fogNode.
// Thin across the fighting floor, thick in the distance and in the drop below the platform. Its colour is the
// sky's horizon colour in the same direction, with the sun's forward scatter, so far silhouettes melt into the sky.
import { Fn, vec3, float, uniform, positionWorld, cameraPosition, normalize, length, dot, exp, abs, max, select, mix, fog as fogNodeFn } from 'three/tsl';
import { skyCoord } from './palette.js';

export function createFog(pal) {
  const U = {
    start: uniform(34),        // metres of clear air round the camera
    sigma: uniform(0.0030),    // extinction per metre at y = 0, times pal fogDensity
    falloff: uniform(1 / 70),  // density halves every ~48 m of height, and doubles going down
    max: uniform(0.985),
  };

  // horizon colour seen along a direction
  const hazeColor = (d) => {
    const base = pal.mix('haze', skyCoord(d.y));
    const s = dot(d, pal.U.sunDir).max(0);
    return base.add(pal.U.sunColor.mul(s.pow(8).mul(0.62).add(s.pow(40).mul(0.9))).mul(pal.U.sunGlow).mul(base.g.add(0.25)));
  };

  // 0..1 fog between the camera and a world position
  const amount = Fn(([wp]) => {
    const v = wp.sub(cameraPosition), dist = length(v);
    const t0 = v.y.mul(U.falloff), t = select(abs(t0).lessThan(1e-3), float(1e-3), t0).clamp(-12, 12);
    const heightAvg = exp(cameraPosition.y.mul(U.falloff).negate().clamp(-6, 6)).mul(exp(t.negate()).oneMinus().div(t)); // mean of exp(-falloff * y) along the ray
    const optical = max(dist.sub(U.start), 0).mul(U.sigma).mul(pal.U.fogDensity).mul(heightAvg.min(40));
    return exp(optical.negate()).oneMinus().min(U.max);
  });

  // lay the fog over a colour computed by an unlit (basic) env material
  const apply = (col, wp = positionWorld, k = 1) => {      // k: how much of it
    const d = normalize(wp.sub(cameraPosition));
    return mix(col, hazeColor(d), amount(wp).mul(k));
  };

  // for scene.fogNode: fogs every material that has fog enabled (lit ones included)
  const sceneFog = () => fogNodeFn(hazeColor(normalize(positionWorld.sub(cameraPosition))), amount(positionWorld));

  return { U, hazeColor, amount, apply, sceneFog };
}
