// The real arena, "the Dial" (src/env, docs/notes/arena.md), behind the interface described in arena.js.
import { createArena as createEnv } from '../env/index.js';

export function createDial(world) {
  const { renderer, scene, camera } = world;
  const webgpu = !!(renderer.backend && renderer.backend.isWebGPUBackend);
  const env = createEnv(renderer, scene, camera, { quality: webgpu ? 1 : 0 });
  return {
    name: 'dial', env, radius: env.radius, lights: env.lights,
    update: (dt) => env.update(dt),
    applyGrade: env.applyGrade,
    setBeat: (n) => env.setBeat(n), pulse: (k) => env.pulse(k), strike: (az, el) => env.strike(az, el), setEye: (open, seconds) => env.setEye(open, seconds), get eyeOpen() { return env.eyeOpen; }, setPhase: (n, seconds) => env.setPhase(n, seconds), setStage: env.setStage, setShade: env.setShade,
  };
}
