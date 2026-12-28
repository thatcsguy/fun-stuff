// Light shafts from the core, for the game's post stack: a radial blur of the bright picture right around the core,
// so the light that gets out between the shards is drawn into rays. Two small passes at a third of the resolution. Add `node` to the scene colour before bloom.
//   const shafts = createShafts(quorum, scenePass.getTextureNode('output'), camera);
//   colour = colour.add(shafts.node);
import * as THREE from 'three';
import { Fn, Loop, uniform, vec2, vec3, vec4, screenUV, screenSize, max, length, smoothstep, exp, rtt } from 'three/tsl';

export function createShafts(quorum, tex, camera, o = {}) {
  const U = { centre: uniform(new THREE.Vector2(0.5, 0.5)), k: uniform(1), aspect: uniform(1.78), source: uniform(0.2), size: uniform(0.4), tint: quorum.L.coreCol }, N = o.samples ?? 48, v = new THREE.Vector3(), w3 = new THREE.Vector3(), at = new THREE.Vector3();
  const reach = o.reach ?? 0.94, opts = { type: THREE.HalfFloatType, resolutionScale: o.scale ?? 1 / 3, depthBuffer: false }, px = vec2(1, 1).div(screenSize);
  const src = rtt(Fn(() => {        // what is bright and close to the core, shrunk with a small box filter
    const p = screenUV, sum = vec3(0).toVar(), near = smoothstep(U.source, U.source.mul(0.3), length(p.sub(U.centre).mul(vec2(U.aspect, 1))));
    for (const [x, y] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) { const c = tex.sample(p.add(px.mul(vec2(x, y)))).rgb.min(vec3(4)).toVar(); sum.addAssign(c.mul(smoothstep(0.7, 2.4, max(c.r, max(c.g, c.b))))); }
    return vec4(sum.mul(near).mul(0.25), 1);
  })(), null, null, opts);
  const rays = rtt(Fn(() => {
    const p = screenUV.toVar(), d = U.centre.sub(p).mul(reach / N).toVar(), sum = vec3(0).toVar();
    Loop(N, () => { sum.addAssign(src.sample(p).rgb); p.addAssign(d); });
    return vec4(sum.div(N), 1);
  })(), null, null, opts), r = length(screenUV.sub(U.centre).mul(vec2(U.aspect, 1))).div(U.size);
  const node = rays.rgb.mul(vec3(U.tint).mul(0.75).add(0.25)).mul(exp(r.mul(r).mul(-2.2))).mul(U.k);
  const prev = quorum.update.bind(quorum); let shown = 0;
  quorum.update = (dt) => {
    prev(dt); const S = quorum.scale; at.copy(quorum.coreWorld).multiplyScalar(S); v.copy(at).project(camera); const away = Math.max(Math.abs(v.x), Math.abs(v.y)), on = v.z < 1 ? Math.min(1, Math.max(0, 1.5 - away) * 2.5) : 0;
    U.centre.value.set(v.x * 0.5 + 0.5, 0.5 - v.y * 0.5); U.aspect.value = camera.aspect; src.autoUpdate = rays.autoUpdate = on > 0 || shown < 3; if (shown < 3) shown++; /* the core is out of the picture: nothing to add, so nothing to draw */ U.k.value = on * (o.strength ?? 0.6) * (0.4 + 0.6 * quorum.core.U.halo.value) * (1 - 0.6 * quorum._calm);
    const h = Math.max(1, camera.getWorldPosition(w3).distanceTo(at)) * Math.tan((camera.fov * Math.PI) / 360) * 2, s = quorum._size * S; U.source.value = Math.min(0.4, (s * 4.2) / h); U.size.value = Math.min(1.1, (s * (o.radius ?? 13)) / h);
  };
  return { node, uniforms: U };
}
