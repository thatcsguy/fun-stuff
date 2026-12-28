// Post stack for judging the effects (used by lab/vfx.html; the game can use it
// or copy the parts it needs):
//   scene (HDR) -> heat/shockwave distortion with a little chromatic split ->
//   bloom -> vignette -> tone mapping + sRGB (done by RenderPipeline).
// The distortion layer is vfx.distortScene rendered into its own half-res
// target: rg = screen UV offset, b / a = how much of it is not hidden. vfx.screenFx adds the screen-space effects.
import * as THREE from 'three';
import { pass, screenUV, vec2, vec3, vec4, uniform, length, max, min, saturate, smoothstep, screenSize } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { gaussianBlur } from 'three/addons/tsl/display/GaussianBlurNode.js';

export function createPost(renderer, scene, camera, vfx, o = {}) {
  renderer.toneMapping = o.toneMapping ?? THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = o.exposure ?? 1.0;
  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scene, camera);
  const distPass = pass(vfx.distortScene, camera); distPass.setResolutionScale(o.distortionScale ?? 0.5);
  const sceneTex = scenePass.getTextureNode('output');
  const U = { distortion: uniform(o.distortion ?? 1), chroma: uniform(o.chroma ?? 0.12), chromaMax: uniform(o.chromaMax ?? 0.7), bloomStrength: uniform(o.bloomStrength ?? 0.3), bloomRadius: uniform(o.bloomRadius ?? 0.35), bloomThreshold: uniform(o.bloomThreshold ?? 1.0), vignette: uniform(o.vignette ?? 0.5) };
  if (o.depthTest !== false) vfx.setSceneDepth(scenePass.getTexture('depth')); else vfx.setSceneDepth(null);      // distortion meshes hide behind solid things
  // That hiding is decided pixel by pixel, and a swarm of thin shards is nothing but edges: a bend that is there on one side of each and gone on the other tears the picture along all of
  // them. So the layer holds the bend as if nothing were in the way (rg), and how much of it is in the open (b out of a); the second is blurred, much wider than a shard, before it weakens the
  // first. The bend is then smooth everywhere: a picture moved by a smooth field stretches, and has no outlines. (Nothing here may look at the depth of one pixel again, or the edges are back.)
  const layer = distPass.getTextureNode('output'), open = gaussianBlur(layer, null, o.distortionBlur ?? 6, { resolutionScale: 0.5 });
  // Most of the time nothing bends the air. Then the layer is drawn once more, empty, and after that left as it is until something does.
  let calm = 0; { const live = () => { for (const o of vfx.distortScene.children) if (o.visible) return true; return false; }, draw = distPass.updateBefore, blur = open.updateBefore, last = new THREE.Vector2(), now = new THREE.Vector2();
    distPass.updateBefore = function (frame) { renderer.getDrawingBufferSize(now); if (live() || !now.equals(last)) { calm = 0; last.copy(now); } else calm++; if (calm < 3) return draw.call(this, frame); };
    open.updateBefore = function (frame) { if (calm < 3) return blur.call(this, frame); }; }
  const rim = min(screenUV, screenUV.oneMinus()), edge = smoothstep(0, 0.06, min(rim.x, rim.y));      // and nothing is fetched from beyond the picture's border, where there are only streaks
  const d = layer.rg.mul(saturate(open.b.div(max(open.a, 1e-5)))).mul(edge).mul(U.distortion);
  const px = d.mul(U.chroma).mul(screenSize), ca = px.div(max(length(px).div(U.chromaMax), 1)).div(screenSize);      // the colour split grows with the bend, up to chromaMax pixels
  const bent = vec3(sceneTex.sample(screenUV.add(d).add(ca)).r, sceneTex.sample(screenUV.add(d)).g, sceneTex.sample(screenUV.add(d).sub(ca)).b);
  const col = vfx.screenFx(bent);                                   // speed lines, impact frame, dimmer
  const bloomPass = bloom(col, U.bloomStrength, U.bloomRadius, U.bloomThreshold);
  const vig = smoothstep(0.45, 1.25, length(screenUV.sub(0.5).mul(vec2(1.15, 1.0))).mul(1.5)).mul(U.vignette).oneMinus();
  pipeline.outputNode = vec4(col.add(bloomPass.rgb).mul(vig), 1);
  return { pipeline, scenePass, distPass, bloomPass, uniforms: U, render() { pipeline.render(); } };
}
