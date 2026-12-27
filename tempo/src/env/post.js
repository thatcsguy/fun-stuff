// A small post stack that shows the arena as it is meant to look: scene (HDR) -> bloom -> the phase grade and
// vignette -> tone mapping and sRGB (done by RenderPipeline). Used by lab/arena.html. The game has its own stack:
// it only needs arena.applyGrade(colour) placed after its bloom (see docs/notes/arena.md).
// Calibration is the shared one: ACES, exposure 1, bloom strength 0.3, radius 0.35, threshold 1.0.
import * as THREE from 'three';
import { pass, uniform, vec4 } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';

export function createArenaPost(renderer, scene, camera, arena, o = {}) {
  renderer.toneMapping = o.toneMapping ?? THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = o.exposure ?? 1.0;
  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scene, camera);
  const col = scenePass.getTextureNode('output');
  const U = { bloomStrength: uniform(o.bloomStrength ?? 0.3), bloomRadius: uniform(o.bloomRadius ?? 0.35), bloomThreshold: uniform(o.bloomThreshold ?? 1.0) };
  const bloomPass = bloom(col, U.bloomStrength, U.bloomRadius, U.bloomThreshold);
  pipeline.outputNode = vec4(arena.applyGrade(col.rgb.add(bloomPass.rgb)), 1);
  return { pipeline, scenePass, bloomPass, uniforms: U, render() { pipeline.render(); } };
}
