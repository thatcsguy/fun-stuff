// Air: shafts of light coming through the arches, and weather near the camera (rain in phase 1, embers in phase 2,
// pale motes rising towards the Eye in phase 3). Both are instanced quads moved entirely in the vertex shader.
import * as THREE from 'three';
import { vec2, vec3, vec4, float, uniform, mix, smoothstep, saturate, normalize, length, dot, cross, exp, max, min, abs, sin, cos, fract, floor, pow, mod, step, uv, attribute, positionWorld, cameraPosition, varying, select } from 'three/tsl';
import { TAU, onDial } from './geo.js';
import { noise } from './noise.js';
import { NO_MIRROR_LAYER } from './structures.js';

export function createAtmos(pal, fog, uTime, opts = {}) {
  const q = opts.quality ?? 1;
  const root = new THREE.Group(); root.name = 'env-atmos';
  const rng = (() => { let s = 0x1234abcd >>> 0; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; })();
  const U = { shafts: uniform(1), weather: uniform(1) };

  // ---- light shafts ------------------------------------------------------------------------------------------------
  // Each is a long quad that contains the sun's direction and turns round that axis to face the camera.
  let shafts = null;
  if (q >= 0.5) {
    const n = q >= 1 ? 30 : 14, anchor = new Float32Array(n * 3), shape = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const k = i % 12, p = onDial(k / 12 + (rng() - 0.5) * 0.045, 100 + rng() * 22, 18 + rng() * 70);
      anchor.set([p.x, p.y, p.z], i * 3); shape.set([300 + rng() * 120, 7 + rng() * 15, rng(), 0.55 + rng() * 0.6], i * 4);
    }
    const g = new THREE.InstancedBufferGeometry(); const quad = new THREE.PlaneGeometry(1, 1, 1, 6);
    g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv);
    g.setAttribute('aAnchor', new THREE.InstancedBufferAttribute(anchor, 3)); g.setAttribute('aShape', new THREE.InstancedBufferAttribute(shape, 4)); g.instanceCount = n;
    const aAnchor = attribute('aAnchor', 'vec3'), aShape = attribute('aShape', 'vec4');
    const axis = pal.U.sunDir, along = uv().y.sub(0.78).mul(aShape.x);               // most of the shaft lies down-light of its arch
    const centre = aAnchor.add(axis.mul(along));
    const side = normalize(cross(axis, cameraPosition.sub(centre)));
    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending });
    mat.name = 'env-shafts';
    mat.positionNode = centre.add(side.mul(uv().x.sub(0.5).mul(aShape.y)));
    const facing = smoothstep(0.15, 0.75, dot(normalize(aAnchor.xz), normalize(axis.xz.add(vec2(1e-4, 0))))).mul(smoothstep(0.95, 0.6, axis.y)).add(smoothstep(0.6, 0.95, axis.y).mul(0.6));   // arches towards the sun carry the light; when the light is overhead, all do
    const x = uv().x, prof = sin(x.mul(Math.PI)).pow(2);
    const streak = noise(vec2(x.mul(1.7).add(aShape.z.mul(9)), uTime.mul(0.006).add(aShape.z))).r.mul(0.9).add(0.35);
    const ends = smoothstep(0.0, 0.22, uv().y).mul(smoothstep(1.0, 0.8, uv().y));
    const vdir = normalize(positionWorld.sub(cameraPosition)), toSun = dot(vdir, axis).max(0);
    const phase = toSun.pow(3).mul(1.6).add(0.22);                                    // brighter looking up-light
    const near = smoothstep(6, 45, length(positionWorld.sub(cameraPosition)));
    const fall = fog.amount(positionWorld).oneMinus();
    mat.colorNode = pal.U.shaft.mul(prof).mul(streak).mul(ends).mul(phase).mul(near).mul(fall).mul(facing).mul(aShape.w).mul(U.shafts);
    shafts = new THREE.Mesh(g, mat); shafts.name = 'env-shafts'; shafts.frustumCulled = false; shafts.renderOrder = 5; shafts.layers.set(NO_MIRROR_LAYER);
    root.add(shafts);
  }

  // ---- weather -----------------------------------------------------------------------------------------------------
  let weather = null;
  if (q >= 0.5) {
    const n = q >= 1 ? 2600 : 1200, seed = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) seed.set([rng(), rng(), rng(), rng()], i * 4);
    const g = new THREE.InstancedBufferGeometry(); const quad = new THREE.PlaneGeometry(1, 1);
    g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv);
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = n;
    const s = attribute('aSeed', 'vec4');
    // which kind this quad is: half are rain, a quarter embers, a quarter motes; the palette says how much of each shows
    const isRain = step(s.w, 0.5), isEmber = step(0.5, s.w).mul(step(s.w, 0.75)), isMote = step(0.75, s.w);
    const show = isRain.mul(pal.U.weather.x).add(isEmber.mul(pal.U.weather.y)).add(isMote.mul(pal.U.weather.z));
    const box = vec3(46, 26, 46);
    const wob = vec3(sin(uTime.mul(0.7).add(s.x.mul(40))), 0, cos(uTime.mul(0.6).add(s.y.mul(40)))).mul(0.5);
    const vel = vec3(2.2, -21, 1.0).mul(isRain).add(vec3(0.5, 1.5, 0.2).mul(isEmber)).add(vec3(0.0, 0.7, 0.0).mul(isMote));
    const drift = wob.mul(isRain.oneMinus());
    const home = s.xyz.mul(box).add(vel.mul(uTime.mul(s.w.mul(0.3).add(0.85)))).add(drift);
    const c = cameraPosition.add(vec3(0, 4, 0));
    const centre = mod(home.sub(c), box).sub(box.mul(0.5)).add(c);                    // the cloud of quads wraps round the camera
    const toCam = normalize(cameraPosition.sub(centre));
    const upAxis = normalize(mix(vec3(0, 1, 0), vel, isRain));
    const right = normalize(cross(upAxis, toCam)), upv = mix(normalize(cross(toCam, right)), upAxis, isRain);
    const size = vec2(0.014, 0.85).mul(isRain).add(vec2(0.045, 0.045).mul(isEmber)).add(vec2(0.03, 0.03).mul(isMote)).mul(s.z.mul(0.8).add(0.6));
    const dist = length(cameraPosition.sub(centre));
    const wide = max(size.x, dist.mul(0.0009));                                       // never thinner than about a pixel
    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending });
    mat.name = 'env-weather';
    mat.positionNode = centre.add(right.mul(uv().x.sub(0.5).mul(wide))).add(upv.mul(uv().y.sub(0.5).mul(max(size.y, wide)))).mul(step(0.001, show)).add(vec3(0, -1000, 0).mul(step(show, 0.001)));
    const d = uv().sub(0.5).length().mul(2);
    const soft = mix(smoothstep(1, 0.2, d), smoothstep(0.5, 0.0, abs(uv().x.sub(0.5))).mul(sin(uv().y.mul(Math.PI))), isRain);
    const tw = sin(uTime.mul(s.x.mul(5).add(2)).add(s.y.mul(50))).mul(0.4).add(0.6);
    const edge = smoothstep(0.5, 0.35, abs(fract(home.sub(c).div(box)).sub(0.5)).x.max(abs(fract(home.sub(c).div(box)).sub(0.5)).z));   // fade at the sides of the wrap box
    const below = smoothstep(-0.1, 0.4, varying(centre.y));
    mat.colorNode = pal.U.weatherColor.mul(soft).mul(mix(tw, float(1), isRain)).mul(show).mul(size.x.div(wide)).mul(edge).mul(below).mul(smoothstep(1.2, 4, dist)).mul(U.weather);
    weather = new THREE.Mesh(g, mat); weather.name = 'env-weather'; weather.frustumCulled = false; weather.renderOrder = 6; weather.layers.set(NO_MIRROR_LAYER);
    root.add(weather);
  }

  return { root, U, shafts, weather };
}
