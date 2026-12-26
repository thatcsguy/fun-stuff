// Lit lamp glass: a hot heart fading to deep amber at the rim, never a flat white shape. Unlit, it is smoked glass, so that the light being
// poured in can be seen to rise. Runs last in the shader, on whatever brightness the zone (or js/chainfuse.js, lamp by lamp) has set.
// glaze(zone) is called by js/ambient.js once the zone's materials are final and before they are compiled.
const LAMP = /^(snack|keylamp|biglamp|greatlamp|feeder|heart|chain|gatelamps?|conduit)_?[^|]*_glow/i, NOT = /add_glow|bones|projector|egg|vista/i;
const HAZE = 'outgoingLight = mix(outgoingLight, hazeColor'; // the air in front of the lamp comes after
const BODY = `{
  float e_ = max(totalEmissiveRadiance.r, max(totalEmissiveRadiance.g, totalEmissiveRadiance.b)), s_ = 1. - exp(-e_ * e_ * .06 - e_ * .10); vec3 hue_ = totalEmissiveRadiance / max(e_, 1e-4);
  float f_ = clamp(abs(dot(normal, normalize(vViewPosition))), 0., 1.), far_ = length(vViewPosition), bend_ = length(fwidth(normal)) / max(length(fwidth(vWP)), 1e-5); bend_ = mix(smoothstep(.3, 2.6, bend_), 1., smoothstep(8., 30., far_)); // a flat pane has no middle: no white heart there
  hue_ = mix(hue_, vec3(1., .52, .17), .45); vec3 rim_ = hue_ * hue_ * vec3(1.05, .80, .55), mid_ = hue_ * vec3(1.9, 1.45, 1.0), hot_ = mix(hue_, vec3(1., .88, .66), .62) * 10.; float f2_ = f_ * f_;
  vec3 lit_ = mix(rim_, mid_, f2_) + hot_ * pow(f_, 9.) * bend_; lit_ *= 1. + 1.6 * smoothstep(10., 60., far_);     // small and far away it still has to sparkle
  outgoingLight = (outgoingLight - totalEmissiveRadiance) * mix(vec3(.32, .20, .11), vec3(.20, .12, .06), s_) + lit_ * s_; }`;
export function glaze(z) {
  const seen = new Set(); z.scene.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m && m.isMeshStandardMaterial && !seen.has(m) && LAMP.test(m.name) && !NOT.test(m.name) && m.emissive.r >= m.emissive.b) seen.add(m); });
  for (const m of seen) { if (m.userData.glazed) continue; m.userData.glazed = true; const was = m.onBeforeCompile, key = m.customProgramCacheKey.call(m);
    m.onBeforeCompile = (s, r) => { was.call(m, s, r); const at = s.fragmentShader.includes(HAZE) ? HAZE : '#include <opaque_fragment>'; s.fragmentShader = s.fragmentShader.replace(at, BODY + '\n' + at); }; m.customProgramCacheKey = () => key + '|glaze'; m.needsUpdate = true; }
  return seen.size;
}
