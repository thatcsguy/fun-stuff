// The first visit's shaders, built without holding up the page. A pipeline three asks for the usual way is compiled by Chrome's GPU process while everything
// else waits for it: the page stood still for 6 s at a time (5 s inside one writeBuffer), and with a slow enough machine Chrome offers to close it or resets the GPU process.
// So until finish() every pipeline of this renderer is asked for the asynchronous way, which compiles on other threads. What is not built yet is simply not drawn, or
// not computed, and three's own part of the work (turning node materials into shaders) stops for a frame once it has had FRAME ms of it.
//
// Nothing drawn or computed meanwhile can be relied on, so main.js plays the whole warm-up again until a round of it asks for nothing new, and then
// makes afresh what is only made once (the clouds, the reflections, the boss's first step). After finish() three is as it was.
//
// This reaches into three r188's Renderer (_renderObjectDirect, _pipelines, backend.compute): look here first when lib/three is replaced.
const FRAME = 60;      // ms of new work a frame may start

export function createBuilder(renderer) {
  const P = renderer._pipelines, B = renderer.backend, draw = renderer._renderObjectDirect, render = P.getForRender, kernel = P.getForCompute, dispatch = B.compute, compute = renderer.compute;
  const waiting = new Set(); let on = true, began = 0, mine = 0;
  const api = {
    asked: 0, built: 0,        // pipelines
    news: 0,                   // asked for or put off, since the counter was last set to 0
    get busy() { return waiting.size > 0; }, get left() { return waiting.size; },
    /** At the start of every frame. */
    frame() { began = performance.now(); mine = 0; },
    finish() {
      if (!on) return; on = false;
      delete renderer._renderObjectDirect; delete P.getForRender; delete P.getForCompute; delete P._releasePipeline; delete P._releaseProgram; delete renderer.compute;
      if (!waiting.size) delete B.compute;      // given up waiting: a kernel that is still not there must go on being left out
    },
  };
  const track = (list) => { for (const p of list) { api.asked++; api.news++; waiting.add(p); p.then(() => { waiting.delete(p); api.built++; }); } };
  // is there time left in this frame for something new? The first new thing of a frame always gets it, so there is always progress
  const late = () => { if (mine++ === 0 || performance.now() - began < FRAME) return false; api.news++; return true; };
  const isNew = (o) => !P.has(o) || P.get(o).pipeline === undefined;      // has first: three takes a kernel that is in its map for one it has seen

  P._releasePipeline = P._releaseProgram = () => {};      // one that is let go of before it is built (a material that changed) would, in WebGL, never report that it is
  P.getForRender = (o, promises = null) => { if (promises) return render.call(P, o, promises); const list = [], r = render.call(P, o, list); track(list); return r; };
  P.getForCompute = (node, bindings, promises = null) => { if (promises) return kernel.call(P, node, bindings, promises); const list = [], r = kernel.call(P, node, bindings, list); track(list); return r; };
  renderer._renderObjectDirect = (object, material, scene, camera, lights, group, clipping, pass) => {
    if (isNew(renderer._objects.get(object, material, scene, camera, lights, renderer._currentRenderContext, clipping, pass)) && late()) return;
    draw.call(renderer, object, material, scene, camera, lights, group, clipping, pass);
  };
  renderer.compute = (nodes, size) => { if ((Array.isArray(nodes) ? nodes : [nodes]).some(isNew) && late()) return; return compute.call(renderer, nodes, size); };
  B.compute = (list, node, bindings, pipeline, size) => { const d = B.get(pipeline); if (d.pipeline || d.transformBuffers) dispatch.call(B, list, node, bindings, pipeline, size); };
  return api;
}
