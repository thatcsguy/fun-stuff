// WebGPURenderer, the post chain (distortion, bloom, tone mapping), resize. Falls back to WebGL2 without crashing and reports which backend it got.
import * as THREE from 'three';
import { pass, vec4 } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { DEBUG } from '../core/config.js';
import { createBuilder } from './build.js';

/** onLost({ api, message, reason }): the graphics device is gone, and nothing will be drawn any more. */
export async function createRenderer(canvas, onLost = () => {}) {
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: true, forceWebGL: DEBUG.forceGL });
  await renderer.init();
  const backend = renderer.backend.isWebGPUBackend ? 'webgpu' : 'webgl2';
  // three only writes a line in the console and stops drawing: a grey view under a game that goes on. It says nothing at all of a device that was destroyed, so WebGPU's is asked directly
  const lost = renderer.onDeviceLost; renderer.onDeviceLost = (info) => { lost.call(renderer, info); if (backend === 'webgl2') onLost(info); };
  if (backend === 'webgpu') renderer.backend.device.lost.then((info) => { renderer._isDeviceLost = true; onLost({ api: 'WebGPU', message: info.message, reason: info.reason }); });

  // The VFX library is calibrated for exactly this: ACES, exposure 1, bloom strength 0.3 / radius 0.35 / threshold 1 (docs/notes/vfx.md).
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const state = { renderer, backend, builder: createBuilder(renderer), pipeline: null, post: null, scene: null, camera: null, stage: null, pixelRatio: 1, share: 1 };   // share: of the pixels in either direction that is drawn (core/quality.js); the canvas is stretched to the window
    // stage: the cut-in stage (cutin.js). While it is live its picture is drawn instead of the fight's

  // Called once the scene and camera exist. With the VFX library, its own post stack is used (createPost from src/vfx/post.js):
  // scene -> heat and shockwave distortion -> speed lines / impact frames -> bloom -> vignette -> tone mapping.
  state.setup = (scene, camera, vfx = null, createPost = null, arena = null, createShafts = null) => {
    // Light the boss adds before bloom. createPost has no slot for it, so it goes in through the library's own screen-effects step.
    // The scene texture only exists once createPost has returned, hence the late lookup: nodes are built at the first render.
    let shaft = null; const late = { sample: (uv) => state.post.scenePass.getTextureNode('output').sample(uv) };
    if (vfx && createPost && createShafts) { shaft = createShafts(late); const lib = vfx; vfx = Object.create(lib); vfx.screenFx = (c) => lib.screenFx(c.add(shaft)); }
    const grade = arena && arena.applyGrade ? (node) => vec4(arena.applyGrade(node.rgb), 1) : null;
    state.scene = scene; state.camera = camera;
    if (!DEBUG.post) return;
    if (vfx && createPost) {
      try { state.post = createPost(renderer, scene, camera, vfx, { bloomStrength: 0.3, bloomRadius: 0.35, bloomThreshold: 1.0, vignette: grade ? 0 : 0.45 }); state.pipeline = state.post.pipeline; if (grade) state.pipeline.outputNode = grade(state.pipeline.outputNode); return; }
      catch (e) { console.warn('renderer: the VFX post stack failed, using plain bloom', e); state.post = null; }
    }
    const color = pass(scene, camera).getTextureNode('output');
    state.pipeline = new THREE.RenderPipeline(renderer);
    const lit = color.add(bloom(color, 0.3, 0.35, 1.0)); state.pipeline.outputNode = grade ? grade(lit) : lit; // strength, radius, threshold: only HDR-bright things glow
  };

  state.resize = () => {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    state.pixelRatio = Math.min(window.devicePixelRatio || 1, 2) * state.share;
    renderer.setPixelRatio(state.pixelRatio);
    renderer.setSize(w, h, false);
    if (state.camera) { state.camera.aspect = w / h; state.camera.updateProjectionMatrix(); } if (state.stage) state.stage.resize(w, h);
  };
  window.addEventListener('resize', state.resize);

  state.render = () => {
    if (state.stage && state.stage.live) return state.stage.render();
    // the scene is drawn twice, once for the floor's mirror: its matrices are worked out once, here
    const scene = state.scene, own = scene.matrixWorldAutoUpdate; scene.updateMatrixWorld(); scene.matrixWorldAutoUpdate = false;
    try { if (state.pipeline) state.pipeline.render(); else renderer.render(scene, state.camera); } finally { scene.matrixWorldAutoUpdate = own; }
  };

  return state;
}
