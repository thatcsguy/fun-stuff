// Weather and glass of the storm tower: puts js/rain.js and js/lensglass.js into the zone and keeps them in step with the story.
// Called once from setup in js/zones/tower.js. Anything that goes wrong in here is reported and switched off; the zone plays on without it.
import { G, clamp } from './glsl.js';
import { makeRain, wetten } from './rain.js';
import { makeLensGlass } from './lensglass.js';

// inside the walls: [centre], radius, from, to. No rain, no wet stone.
export const COVER = [{ c: [0, 0], r: 8.5, y0: 5, y1: 34.6 }, { c: [0, 0], r: 9.7, y0: 34.4, y1: 46.6 }, { c: [0, 0], r: 8.6, y0: 46.4, y1: 47.2 }, { c: [0, 0], r: 6.8, y0: 47, y1: 47.8 }, { c: [0, 0], r: 5.16, y0: 46, y1: 58 }, { c: [0, 0], r: 8.75, y0: 57.5, y1: 63.7 }];

const guard = (name, m) => { let on = true; return { update(dt, t) { if (on) try { m.update(dt, t); } catch (e) { on = false; console.warn(`[${name}] switched off:`, e); } }, dispose() { m.dispose(); } }; };

export function dressTower(z) {
  const g = z.game, st = g.stage, ctx = { renderer: st.renderer, scene: st.scene, camera: st.camera, quality: st.q, stage: st, game: g }, out = {};
  try {
    const wet = new Set(); z.root.traverse((o) => { if (!o.isMesh || !o.visible || o.userData.vista) return; for (const m of [].concat(o.material)) if (m.isMeshStandardMaterial && !m.transparent && m.userData.patched && !/_glow/.test(m.name)) wet.add(m); }); wet.forEach((m) => wetten(m));
    const rain = out.rain = makeRain(ctx, { amount: 1, wind: [6, 2.5], cover: COVER, floor: z.waterY ?? 0 });
    // the story decides how hard it rains: it holds its breath with the robot, and stops when the sun is through. The stone stays wet.
    const up = rain.update; rain.update = (dt, t) => { rain.set({ amount: z.dawn || g.takeover ? 0 : clamp(.22 + .78 * (z.hush ?? 1)), wet: 1 }); up(dt, t); }; z.live.push(guard('rain', rain));
  } catch (e) { console.warn('[rain]', e); }
  try {
    const L = []; z.root.traverse((o) => { if (o.isMesh && o.visible && /^lens_glass/.test([].concat(o.material)[0].name)) L.push(o); }); out.lenses = L.map((o) => makeLensGlass(o, ctx)); for (const l of out.lenses) z.live.push(guard('lens', l));
  } catch (e) { console.warn('[lens]', e); }
  // the glowing sea moss is a flat patch of one bright colour: down to a glimmer, broken up, brightest in the middle of each tuft
  try {
    const seen = new Set(); z.root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m.name === 'moss_light' && !seen.has(m)) { seen.add(m); m.emissiveIntensity = .34; const b = m.onBeforeCompile, k = m.customProgramCacheKey; m.onBeforeCompile = (s, r) => { b.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { vec3 q = floor(vWP * 42.), e = fract(vWP * 42.) - .5; float h = fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453), n = sin(vWP.x * 9. + vWP.z * 4.) * sin(vWP.z * 11. - vWP.y * 7.) * .5 + .5; totalEmissiveRadiance *= .22 + .5 * n + 2.6 * step(.72, h) * smoothstep(.5, .1, length(e)); }'); }; m.customProgramCacheKey = () => k.call(m) + '-moss'; m.needsUpdate = true; } });
  } catch (e) { console.warn('[moss]', e); }
  // lightning is a light of its own: for as long as a flash lasts, the shadows fall away from the bolt, long and hard
  try {
    const sun = z.sunDir.clone(); let was = 0; z.live.push(guard('flash', { update() { const f = G.uFlash.value, on = f.w > (was ? .05 : .22) && Number.isFinite(f.x + f.y + f.z) && !z.dawn && !g.takeover ? 1 : 0; /* a direction that is not a number would stay in the shadow's matrix */ if (on !== was) { was = on; if (on) { const h = Math.hypot(f.x, f.z) || 1, y = clamp(f.y, .42, .72), k = Math.sqrt(1 - y * y) / h; z.sunDir.set(f.x * k, y, f.z * k); } else z.sunDir.copy(sun); if (z.sunAt) z.sunAt.set(1e9, 0, 0); } }, dispose() {} }));
  } catch (e) { console.warn('[flash]', e); }
  return out;
}
