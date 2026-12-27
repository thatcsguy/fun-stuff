// The arena's interface (main.js is the only caller):
//   createArena(world) -> {
//     radius            metres. The rules use CFG.arena; this must match it (40)
//     update(dt, realDt) optional, every frame before rendering. dt is world time
//     applyGrade(node)  optional, TSL: scene colour after bloom, before tone mapping -> graded colour. Replaces the built-in vignette
//     setBeat(n), pulse(strength), setPhase(n, seconds)   optional: the fight's beat (CFG.beat), a flash, and the look of phase 1 | 2 | 3
//   }
// world has renderer, scene, camera, time, bus. The arena adds its own floor (top at y = 0), sky, fog and lights to world.scene. A floor
// mirror must be made with samples: world.renderer.samples. Nothing in the game reads the floor or the lights.
//
// The real arena is arenaDial.js. This is the greybox, shown with ?arena=grey or when the real one fails to load: a 40 m disc, dark and slightly reflective, with a measured floor pattern so speed and distance can be judged.
// Stand-in only. The real look comes from the environment and VFX work.
import * as THREE from 'three';
import { positionWorld, positionLocal, length, fract, abs, smoothstep, min, max, mix, float, vec3, fwidth, reflector, cameraPosition, normalize, dot, pow, oneMinus, saturate } from 'three/tsl';
import { CFG, DEBUG } from '../core/config.js';

export function createArena({ scene, renderer }) {
  const R = CFG.arena.radius;
  scene.background = new THREE.Color(0x05070d);
  scene.fog = new THREE.Fog(0x070a14, 70, 260);

  // --- sky dome: a plain gradient with a low warm glow on the horizon
  const skyMat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false, depthWrite: false });
  {
    const h = normalize(positionLocal).y;
    const base = mix(vec3(0.035, 0.05, 0.095), vec3(0.004, 0.006, 0.016), smoothstep(0.0, 0.6, h));
    const glow = vec3(0.32, 0.13, 0.07).mul(pow(saturate(oneMinus(abs(h).mul(5.0))), 3.0)).mul(0.5);
    skyMat.colorNode = base.add(glow);
  }
  const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), skyMat);
  sky.frustumCulled = false; scene.add(sky);

  // --- floor
  const floorMat = new THREE.MeshStandardNodeMaterial({ color: 0x0c0e14, roughness: 0.72, metalness: 0.2 });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(R, 128), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  {
    const p = positionWorld.xz, r = length(p);
    const lineAt = (v, every, width) => { // 1 on a line every `every` metres, anti-aliased
      const d = abs(fract(v.div(every).sub(0.5)).sub(0.5)).mul(every), w = fwidth(v).mul(1.2);
      return oneMinus(smoothstep(float(width), float(width).add(w), d));
    };
    const rings = lineAt(r, 5, 0.035);                                   // a ring every 5 m
    const majorRings = lineAt(r, 20, 0.07);                              // brighter at 20 m and 40 m
    const grid = max(lineAt(p.x, 2.5, 0.012), lineAt(p.y, 2.5, 0.012));  // faint 2.5 m grid
    const fadeFar = oneMinus(smoothstep(60, 110, length(positionWorld.sub(cameraPosition))));
    const lines = vec3(0.9, 0.62, 0.28).mul(rings.mul(0.22).add(majorRings.mul(0.5))).add(vec3(0.25, 0.4, 0.6).mul(grid).mul(0.09)).mul(fadeFar);
    let emissive = lines;
    if (DEBUG.mirror) {
      // Half resolution and sampled blurred: a polished floor, not a mirror (a sharp one turns every bright effect into a second copy).
      // samples must match the main pass, or the VFX library's soft smoke fails to build its pipeline (docs/notes/vfx.md, traps).
      const mirror = reflector({ resolutionScale: 0.5, bounces: false, generateMipmaps: true, samples: renderer ? renderer.samples : 0 });
      floor.add(mirror.target);
      const view = normalize(cameraPosition.sub(positionWorld));
      const fresnel = pow(oneMinus(saturate(dot(view, vec3(0, 1, 0)))), 3.0).mul(0.5).add(0.05);
      emissive = emissive.add(mirror.blur(0.1).rgb.mul(fresnel));
    }
    floorMat.emissiveNode = emissive;
  }

  // --- the edge: a glowing rim so the boundary reads from anywhere, and a dark skirt below it
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.09, 8, 200), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.3, 0.5) }));
  rim.rotation.x = Math.PI / 2; rim.position.y = 0.05; scene.add(rim);
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 0.86, 14, 128, 1, true), new THREE.MeshStandardMaterial({ color: 0x07080c, roughness: 0.9 }));
  skirt.position.y = -7; scene.add(skirt);

  // distant pylons, only to give the horizon some scale
  const pylonMat = new THREE.MeshStandardMaterial({ color: 0x0b0d13, roughness: 0.8, metalness: 0.3 });
  const tipMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.5, 0.2) });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.2, d = 95 + (i % 3) * 22, h = 40 + ((i * 37) % 5) * 14;
    const m = new THREE.Mesh(new THREE.BoxGeometry(7, h, 7), pylonMat);
    m.position.set(Math.sin(a) * d, h / 2 - 20, Math.cos(a) * d); m.rotation.y = a; scene.add(m);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.5, 7.2), tipMat); tip.position.set(m.position.x, h - 20 - 3, m.position.z); tip.rotation.y = a; scene.add(tip);
  }

  // --- lights
  const hemi = new THREE.HemisphereLight(0x8fa6d8, 0x1a1410, 0.7); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffe2bd, 2.6);
  key.position.set(-30, 55, 24); key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096);
  const sc = key.shadow.camera; sc.left = -46; sc.right = 46; sc.top = 46; sc.bottom = -46; sc.near = 5; sc.far = 140;
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;
  scene.add(key, key.target);
  const rimLight = new THREE.DirectionalLight(0x4f7dff, 0.7); rimLight.position.set(28, 22, -34); scene.add(rimLight);

  return { name: 'grey', radius: R };
}
