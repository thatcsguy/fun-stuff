// The glass whale: shading, growth and moods for assets/characters/whale.glb.
//
//   const w = dressWhale(gltf, { patch, quality: 'high' });  scene.add(w.group);
//   w.setGrown(k) w.setSwell(k) w.setMouth(k) w.setBlink(k) w.setSad(k) w.setHappy(k) w.setElder(k)   all 0..1
//   w.setLight(k)  how much light it has eaten        w.setHeat(k, reach, cooled)  glass hot from the pipe: reach 0-1 from the mouth to the tail, cooled 0-1 from the thin parts inward
//   w.play('swim', .5)   w.update(dt)                 w.seat(v) w.heart(v) w.lips(v)  world positions
//   const adult = w.pod()                             a cheap 70 m copy: grown + elder baked in, shares everything
//
// The model is 1 unit long, centred, nose toward +Z: scale w.group by the length in metres.
// The light inside is worked out in the shell's own shader: the view ray is bent at the wall and marched
// through the body's profile, so there is no transmission pass and no extra render target.
import * as THREE from 'three';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';

const STEPS = { low: 4, med: 8, high: 16 }, TIER = { low: 0, med: 1, high: 2 };   // low: no normal map, no noise volume, no reflections of the room, no threads inside; med: no second wall
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), turn = (b, x, y, z) => b.quaternion.multiply(_q.setFromEuler(_e.set(x, y, z)));
// what each clip does to the face: corners of the mouth (-1 down, 1 up), pupils (-0.4 pinpricks, 1 wide open)
const FACE = { swim: [.30, .15], hover: [.35, .25], eat: [.55, .75], sing: [.55, .55], nudge: [.80, .70], sad: [-1, .55], joy: [1, .85], carry: [.50, .30], dive: [.15, .10], play: [.95, .80], peek: [.25, 1.0], flinch: [-.70, -.38], bonk: [-.80, -.30], sleep_curl: [.45, 0], look_back: [.70, .80], shelter: [.10, .60], reach: [-.15, 1.05] };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
/** growth 0..1 for a length in metres: 0.4 m is 0, 12 m is 1 */
export const grownAt = (len) => clamp(Math.log(Math.max(.01, len) / .4) / Math.log(30));

const VARY = 'varying vec3 vRP; varying mat3 vRM; varying vec4 vInf;';
const VERT = {
  pars: `attribute vec4 _info; ${VARY}`,
  // keep the unskinned, morphed position and the turn from there to view space
  skin: `vRP = transformed;
    #ifdef CORE_
      vInf = vec4(0.);
    #else
      vInf = _info;
    #endif
    #ifdef USE_SKINNING
      vRM = mat3(modelViewMatrix) * mat3(skinMatrix);
    #else
      vRM = mat3(modelViewMatrix);
    #endif
    #include <skinning_vertex>`,
};
const PARS = /* glsl */`
${VARY}
precision highp sampler3D; uniform sampler3D uNoise3; uniform vec4 uProf[PN]; uniform float uLight, uHeat, uBeat, uFlowW, uWide, uGrown; uniform vec2 uHot; uniform float uDay; uniform vec3 uGold;
vec4 prof(float z){ float x = clamp((.5 - z) * float(PN) - .5, 0., float(PN) - 1.); int i = int(x); return mix(uProf[i], uProf[min(i + 1, PN - 1)], x - float(i)); }   // body half-heights, half-width and light radius along its length
vec3 ember(float k){ return (mix(vec3(1., .20, .025), mix(vec3(1., .46, .10), vec3(1., .74, .38), smoothstep(.45, 1., k)), smoothstep(0., .5, k))); }
float n3(vec3 p){ return texture(uNoise3, p).r; }
// Heat in the glass. It comes in at the mouth and runs down the body to the tail and out along the fins (uHot.x: how far, 0-1); then it leaves again,
// the thin parts first and the thick of the body last (uHot.y). x: how hot here, y: how far this spot has cooled, z: the bright front as it passes
vec3 hotAt(vec3 p, float out_, float thin){ if (uHeat < .001) return vec3(0.); float s = .5 - p.z + out_ * .42 + (n3(p * vec3(3., 3., 1.4)) - .5) * .16, f = uHot.x * 1.85 - s, c = smoothstep(-.02, .42, uHot.y * 1.5 - (1. - thin) * .85 - .12); return vec3(smoothstep(0., .20, f) * (1. - smoothstep(.18, .92, c)) * smoothstep(0., .05, uHeat), c, exp(-pow((f - .13) * 8., 2.)) * step(uHot.x, .985)); }
vec3 blackbody(float T){ vec3 c = mix(vec3(.075, .006, .002), vec3(.50, .050, .006), smoothstep(.0, .26, T)); c = mix(c, vec3(1.05, .24, .018), smoothstep(.22, .50, T)); c = mix(c, vec3(1.7, .78, .13), smoothstep(.46, .74, T)); return mix(c, vec3(2.5, 2.0, 1.25), smoothstep(.72, 1., T)); }
`;
// noise volume and time come from the game's shared uniforms
const SHELL = /* glsl */`
#define ENV_(d_, l_) (textureLod(envMap, envMapRotation * (d_), l_).rgb * envMapIntensity)
{
  vec3 Vv = normalize(vViewPosition), Nn = normalize(normal); float nv = clamp(dot(Nn, Vv), 0., 1.);
  float fin = vInf.y, cloud = texture2D(roughnessMap, vRoughnessMapUv).r, edge = 1. - nv;
  float fr = .04 + .96 * pow(edge, 5.); vec3 tint = diffuseColor.rgb;
  float glowMask = texture2D(roughnessMap, vRoughnessMapUv).b; glowMask *= glowMask;
  float cover = fin < .5 ? 1. : smoothstep(0., max(1e-4, fwidth(vInf.w) * 1.4), vInf.w);   // far fins melt away at the rim instead of crawling
  float dayK = 0.;                                  // only a low warm sun counts, not lamps, moon or lightning
  #if NUM_DIR_LIGHTS > 0
    { float dl = 0.; for (int i = 0; i < NUM_DIR_LIGHTS; i++) dl += max(0., directionalLights[i].color.r - directionalLights[i].color.b); dayK = smoothstep(.20, .65, dl); }
  #endif
  float big_ = smoothstep(.60, 1., uGrown) * (1. - dayK), sky_ = uDay < 0. ? 0. : max(uDay, smoothstep(390., 425., vWP.y)) * (1. - fin * .4); big_ *= 1. - sky_; cloud *= mix(1., mix(.30, .60, fin), big_);   // the bigger it is blown the thinner and clearer its wall
  mat3 toRest = transpose(vRM); vec3 rv = refract(-Vv, Nn, .74);
  vec3 spec = totalSpecular; vec3 lit = totalDiffuse; { vec3 hue = tint / max(dot(tint, vec3(.30, .50, .20)), .03); lit /= 1. + 1.6 * dot(lit, vec3(.30, .50, .20)); lit = mix(lit, dot(lit, vec3(.30, .50, .20)) * mix(vec3(.72, .98, 1.12), min(hue * vec3(.85, 1., 1.15), vec3(2.4)), .75), .60); }   // lamplight on blue glass must not go olive
 
  vec3 inner = vec3(0.), out_; float hotA = 0., a, thick = 0., near_ = 0.;
  float flowK = smoothstep(0., .08, uFlowW) * (1. - smoothstep(.90, 1., uFlowW)), pulse = 1. + uBeat * .10, wall = 0., rr0 = 9.; bool entered = false; vec3 inwall = vec3(0.);
  if (fin < .5) {
    vec3 p = vRP, d = normalize(toRest * rv); vec4 pr = prof(p.z);
    float span = clamp(2.1 * mix(max(pr.y, pr.z), uWide, smoothstep(.1, .45, abs(vRP.z) ) * step(0., vRP.z)) / max(.30, length(d.xy)), .02, .80), dt = span / float(STEPS), j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    float t = dt * (.35 + .3 * j), fillK = uLight * uLight;
    for (int i = 0; i < STEPS; i++) {
      vec3 q = p + d * t; vec4 f = prof(q.z); vec2 e = vec2(q.x, q.y - f.x); e /= max(f.zy, vec2(.004)); float rr = min(dot(e, e), 9.);
      if (rr < .98) entered = true; else if (entered && rr > 1.04) break;
      #if TIER > 1
      if (rr < .70 && wall < .5 && i > 0) { // the inner face of the wall: a second, fainter reflection is what makes glass look thick
        wall = 1.; vec3 w_ = mix(q, q - d * dt, clamp((.70 - rr) / max(.001, rr0 - rr), 0., 1.)); vec3 ni = normalize(vRM * normalize(vec3(w_.x / (f.z * f.z), (w_.y - f.x) / (f.y * f.y), 0.) * .10 + normalize(toRest * Nn) * .8)); vec3 ri = reflect(rv, ni); float fi = .035 + .5 * pow(1. - abs(dot(rv, ni)), 4.);
        #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_PMREM)
          inwall = ENV_(normalize((vec4(ri, 0.) * viewMatrix).xyz), .8) * ak_ * fi;
        #endif
        #if NUM_DIR_LIGHTS > 0
          for (int k = 0; k < NUM_DIR_LIGHTS; k++) inwall += directionalLights[k].color * pow(max(0., dot(ri, directionalLights[k].direction)), 160.) * 1.6;
        #endif
      }
      #endif
      rr0 = rr;
      float ax = q.y - f.x + f.y * .10, rho = length(vec2(q.x, ax)) / max(f.w, .002); vec2 rad = vec2(ax, q.x) / (rho * max(f.w, .002) + .02) * .21;
#if TIER > 1
      float fil = n3(vec3(rad.x + q.z * .55, rad.y, q.z * .75 - uTime * .010)) * .65 + n3(q * vec3(5.5, 5.5, 1.6) + vec3(0., 0., uTime * .045)) * .35;
      #elif TIER > 0
      float fil = n3(vec3(rad.x + q.z * .55, rad.y, q.z * .75 - uTime * .010)) * .85 + .08;
      #else
      float fil = .53 + .17 * sin(rad.x * 34. + q.z * 21.) * sin(rad.y * 34. - q.z * 13. + uTime * .3);
      #endif
      float c1 = exp(-rho * rho * (mix(3.4, 2.0, min(uLight, 1.)) + 3.2 * big_)), c2 = exp(-rho * (mix(2.6, 1.9, min(uLight, 1.)) + 1.5 * big_));
      float den = c1 * (.25 + 2.4 * smoothstep(.44, .72, fil)) + c2 * (.10 + 1.0 * smoothstep(.50, .72, fil));
      den *= smoothstep(.0, .010, f.w);                 // no thread of light where there is no light body
      float haze = max(0., 1. - rr) * min(fillK, 1.) * .05 * (1. - .8 * big_);
      float run = flowK * exp(-pow((q.z - .5 + uFlowW * 1.15) * 7., 2.));
      inner += (ember(clamp(uLight * 1.05 - rho * .20 + .12, 0., 1.)) * den * pulse + ember(uLight * .55) * haze + vec3(1., .72, .38) * run * exp(-rho * .6) * 1.9) * dt / max(.05, f.y);
      t += dt;
    }
    thick = clamp(t / max(.02, 1.9 * max(pr.y, pr.z)), 0., 1.2);
    near_ = clamp(pr.w / max(pr.y, .01), 0., 1.);
  }
  float lv = uLight * (.35 + .65 * uLight);
  inner *= lv * 1.75; inner /= 1. + .34 * dot(inner, vec3(.3, .5, .2));   // bright at the heart, never a flat wash
  // the wall: clear below, milky above. Light from inside is caught and spread by the milk
  float milk = cloud * mix(.95, .60, fin); vec3 absorb = exp(-(1. - tint) * (thick * .85 + milk * .55 + edge * edge * .9) * mix(1., 1.1, fin));
  // the scene behind, bent through the body: an upside-down room, as in any solid glass
  vec3 bent = vec3(0.);
  #if TIER < 1
    { vec3 wd = normalize((vec4(-Vv + (refract(-Vv, Nn, .66) + Vv) * 2.2, 0.) * viewMatrix).xyz); bent = hazeColor(wd) * 1.4 + vec3(.05, .07, .09) * uAmb.z; }
  #elif defined(USE_ENVMAP) && defined(ENVMAP_TYPE_PMREM)
    // a solid ball of glass turns the room over: the ray goes in, crosses, and leaves bent twice, each colour a little differently
    vec3 od = normalize(-Vv + (refract(-Vv, Nn, .66) + Vv) * 2.4), wd = normalize((vec4(od, 0.) * viewMatrix).xyz); float lod = mix(.6, 3.5, cloud);
    bent = ENV_(wd, lod);
    #if TIER > 1
      { vec3 s_ = normalize((vec4(Nn, 0.) * viewMatrix).xyz) * .035 * edge; bent.r = ENV_(normalize(wd + s_), lod).r; bent.b = ENV_(normalize(wd - s_), lod).b; }
    #endif
    bent *= ak_;
    bent = mix(bent, hazeColor(wd) * 1.15, rg_.z * .75);
  #endif
  // daylight or lightning coming through from behind
  vec3 through = vec3(0.);
  #if NUM_DIR_LIGHTS > 0
    for (int i = 0; i < NUM_DIR_LIGHTS; i++) { float b = max(0., dot(directionalLights[i].direction, -Vv)); float w = max(0., dot(directionalLights[i].direction, -Nn)); through += directionalLights[i].color * (pow(b, 5.) * .55 + pow(b, 40.) * 1.2 + w * .14); }
  #endif
  through += vec3(.55, .66, 1.) * uFlash.w * rg_.z * (.05 + .30 * pow(max(0., dot(normalize(vWP - cameraPosition), normalize(uFlash.xyz + vec3(0., 1e-3, 0.)))), 4.));
  vec3 ink = mix(vec3(.030, .115, .150), tint, .55);
  out_ = lit * mix(.08, .34, milk) * mix(1., .55, fin) * (1. - .45 * big_);                                                  // light caught in the wall
  out_ += bent * absorb * mix(.40, .20, milk) * (1. - .62 * big_) * (1. - fr) * mix(1., .6, fin) * vec3(.66, 1.04, 1.16);
  out_ += through * absorb * mix(.75, .45, milk) * mix(1., .8, fin);
  out_ *= vec3(.66, .98, 1.10);                                                       // the batch itself is faintly sea-green
  // warm daylight through green glass turns to mud: hold the batch cool and let the gold sit on the edges instead
  float lum_ = dot(out_, vec3(.30, .50, .20));
  out_ = mix(out_, lum_ * mix(vec3(.50, .98, 1.12), vec3(.16, .74, .98), mix(smoothstep(-.02, .10, vRP.y), .55, fin)), .72 * dayK);
  { float il = dot(inner, vec3(.30, .50, .20)); inner *= mix(vec3(1.), vec3(1.05, .62, .26) * (.12 + 1.15 * smoothstep(.10, 1.1, il)), dayK); }   // by day the light draws in to its core
  float veil = mix(1., .42, milk);
  out_ = mix(out_, (vec3(.30, .52, .74) + bent * .25) * mix(.70, 1.05, edge) * (.62 + .5 * nv), sky_ * .62 * (1. - .5 * dayK));   // above the weather the glass is full of open sky
  out_ += inner * mix(vec3(1.), tint * 1.25, milk * .75) * veil * (1. - .55 * fr);
  // light leaking along the inside of the wall to the rim, the way a lit glass vessel glows at its edges
  out_ += inwall * (1. - fr) * mix(1., .5, milk);
  float rim = pow(edge, 2.6); vec3 rimC = ember(uLight * .62);
  float dark = pow(edge, 1.7); out_ *= mix(vec3(1.), vec3(.22, .50, .60), dark * mix(.80, .55, fin)); if (fin > .5) out_ *= mix(vec3(.62, .92, 1.), vec3(.34, .80, .98), dayK);
  if (fin < .5) out_ += rimC * rim * lv * (.10 + .55 * near_) * mix(1., tint.g, .4) + ink * rim * (.10 + .30 * dot(bent, vec3(.333)));
  #if NUM_DIR_LIGHTS > 0
    for (int i = 0; i < NUM_DIR_LIGHTS; i++) { float b = max(0., dot(directionalLights[i].direction, -Vv)); out_ += directionalLights[i].color * dayK * (pow(edge, 4.) * (.10 + .55 * b * b) + fin * .05 * pow(b, 6.)); }
  #endif
  // light organs and veins
  glowMask *= 1. + 3.5 * flowK * exp(-pow((vRP.z - .5 + uFlowW * 1.15) * 6., 2.));
  float vein = glowMask * lv * (fin > .5 ? smoothstep(uLight * 1.7 + .05, uLight * 1.7 - .45, vInf.z) : 1.);
  out_ += ember(.35 + .6 * uLight) * vein * mix(1.5, 1.15, fin) * pulse + tint * glowMask * .05;
  if (fin > .5) { float rootK = exp(-vInf.z / .16); out_ += rimC * lv * (rootK * .16 + .018 + .07 * rim) + ink * (.02 + rim * .22) * (.4 + dot(bent, vec3(.333)) * 2.); }
  // newly made it is as small as a loaf in a hall full of lamps, so it carries more light of its own, and a cool bright edge that nothing else in there has
  float wee = 1. - smoothstep(.02, .45, uGrown);
  if (wee > 0.) out_ += wee * (1. - dayK) * mix(1., .55, rg_.z) * ((vec3(.34, .92, 1.10) * (.75 * pow(edge, 1.8) + .10) + vec3(.9, .8, .6) * .10 * milk) * mix(1., .6, fin) * (.25 + .75 * lv) + inner * .45);
  // deep in the storm there is nothing left to reflect: blue glass must stay blue, not go brown over its own lamp
  { float g_ = smoothstep(.55, .95, uGrown) * (1. - dayK) * (1. - clamp(sky_, 0., 1.)); if (g_ > 0.) out_ += g_ * vec3(.040, .125, .175) * (.16 + 1.25 * pow(edge, 1.7) + .55 * fin) / (1. + 9. * dot(bent, vec3(.333))); }
  // hot from the pipe
  if (uHeat > .001) {
    // Deep red looking into the thick of it, through orange and yellow, to white along the thin edges and the ends of the fins; a skin of cooler glass
    // slides over it in long folds, the filaments of its light burn through, and whatever is inside shows dark against the glow
    float e1 = pow(edge, 1.5); vec3 H_ = hotAt(vRP, fin * vInf.z, mix(e1, .45 + .55 * vInf.z, fin)); float h = H_.x;
    vec3 fp = vec3(vRP.xy * 3.4 + vRP.yx * .6, vRP.z * .42); float sw = n3(fp + vec3(0., -uTime * .035, uTime * .06)), fine = n3(fp * vec3(2.9, 2.9, 1.7) + sw * .8 + vec3(0., uTime * .05, 0.));
    float fold = smoothstep(.46, .74, sw * .6 + fine * .4), il = dot(inner, vec3(.30, .50, .20));
    float T = mix(.20 + .66 * e1 + (fine - .5) * .55 - .30 * fold * (1. - e1) + .34 * smoothstep(.25, 1.5, il), .36 + .46 * smoothstep(.15, 1., vInf.z) + .40 * rim + (fine - .5) * .5, fin);
    float small_ = 1. - .22 * smoothstep(.38, .85, uGrown), big2 = 1. - small_; T = mix(T, .40 + .50 * smoothstep(.12, 1., nv * (.45 + 1.0 * fine)) - (.34 + .9 * big2) * fold * (1. - nv * .35) + .5 * big2 * smoothstep(.2, 1.3, il) - .55 * big2 * smoothstep(.10, -.10, vRP.y / max(.02, uWide)), small_ * (1. - fin)); T += .16 * small_ * fin;   // a small gather is hot right through: yellow-white at the heart, orange where it thins
    T = clamp(T + .42 * H_.z, 0., 1.) * (1. - .78 * H_.y);
    vec3 hc = blackbody(T) * (1. + .12 * uBeat) * (1. + .22 * small_); hotA = h * mix(mix(.40, .86, max(e1, fold * .55)), .58, fin) * (1. - .35 * H_.y);
    out_ = out_ * (1. - pow(h, .3)) + hc * h; milk = mix(milk, .06, h); spec = mix(spec, spec * 1.7 + vec3(.9, .95, 1.) * fr * .20, h); }
  a = clamp(mix(mix(.16, .07, big_), .72, milk) * mix(1., .85, fin) + thick * .10 * (1. - fin) + pow(edge, 2.4) * mix(.72, .55, fin) + wee * .14 + hotA, 0., 1.);
  outgoingLight = out_ + spec * 1.15; diffuseColor.a = clamp(a + fr * .6 + dot(spec, vec3(.25)), 0., 1.) * cover; outgoingLight *= cover;
}
`;
const CORE = /* glsl */`
{ float nv = abs(dot(normalize(normal), normalize(vViewPosition))), f = nv * nv; float n = n3(vRP * vec3(3.2, 3.2, 1.3) + vec3(0., 0., uTime * .05));
  outgoingLight = (ember(.30 + .70 * uLight) * (.25 + 1.35 * smoothstep(.40, .70, n)) * f * (1. + .10 * uBeat) * uLight * (.45 + .9 * uLight) + blackbody(.30 + .55 * f * n * 1.5) * hotAt(vRP, 0., 0.).x * .8); diffuseColor.a = 1.; }
`;
// kind: 0 spine, 1 rib, 2 strand, 3 vein, 4 bubble
const INNER = /* glsl */`
{ float k = vInf.x, t = vInf.y; vec3 Vv = normalize(vViewPosition); float nv = clamp(dot(normalize(normal), Vv), 0., 1.), rim = 1. - nv * nv; float lv = uLight * (.35 + .65 * uLight);
  float isRib = step(.5, k) * step(k, 1.5), isStrand = step(1.5, k) * step(k, 2.5), isVein = step(2.5, k) * step(k, 3.5), isBub = step(3.5, k), isSpine = step(k, .5);
  float reach = isVein * smoothstep(uLight * 1.8 + .05, uLight * 1.8 - .4, t) + (1. - isVein);
  float g = isSpine * (.22 + .35 * nv) + isRib * .26 * exp(-t * 1.7) + isStrand * (.65 + .6 * sin(t * 24. - uTime * 1.3 + vRP.x * 60.)) + isVein * .75 * (1. - .6 * t) * mix(.30, 1., smoothstep(.15, .35, t)) + isBub * .55;
  outgoingLight = totalSpecular * 1.4 + totalDiffuse * .35 + vec3(.55, .82, .90) * rim * dot(irradiance, vec3(.333)) * .22 * (isSpine + isRib + isBub)
    + ember(.35 + .6 * uLight) * g * lv * reach * 1.25 + vec3(.55, .66, 1.) * uFlash.w * rg_.z * (.05 + .25 * rim) ; float hot = hotAt(vRP, isVein * t, .35).x * (1. - .55 * isBub - .7 * isStrand);
  outgoingLight = mix(outgoingLight, vec3(.30, .022, .004) * (.12 + .88 * rim * rim) + totalSpecular * .6, hot); diffuseColor.a = hot * .95; }
`;
// the collar: a dark line at the lashes that melts out into the skin
const FAR = /* glsl */`
{ float nv = clamp(dot(normalize(normal), normalize(vViewPosition)), 0., 1.), edge = 1. - nv, fin = vInf.y, m = texture2D(roughnessMap, vRoughnessMapUv).b; m *= m; float lv = uLight * (.35 + .65 * uLight), l = dot(totalDiffuse, vec3(.333));
  vec3 c = diffuseColor.rgb * vec3(.55, .85, 1.) * (.10 * l + .05 * dot(irradiance, vec3(.333)) * .3) + totalSpecular * vec3(.75, .95, 1.) * 1.1 + ember(.35 + .6 * uLight) * m * lv * 1.1 + ember(uLight * .5) * lv * (.02 + .05 * nv) * (1. - fin);
  float a = mix(.05 + .55 * pow(edge, 2.2), .28 + .4 * pow(edge, 3.), fin);
  vec3 H_ = hotAt(vRP, fin * vInf.z, .5); float h = H_.x * mix(1., .5, fin); c = mix(c, blackbody((.14 + .40 * edge + .22 * n3(vRP * vec3(3., 3., .9) + vec3(0., 0., uTime * .05))) * (1. - .6 * H_.y)), h); a = mix(a, .72, h);
  outgoingLight = c; diffuseColor.a = a; }
`;
const LID = `diffuseColor.rgb = mix(vec3(.010, .040, .058), vec3(.10, .36, .45), smoothstep(.10, mix(.85, .55, uGrown), vInf.x)); diffuseColor.a = 1. - smoothstep(.70, .97, vInf.x);`;
const LID_OUT = `outgoingLight += ember(.3 + .5 * uLight) * uLight * smoothstep(.2, .8, vInf.x) * .10; vec3 h_ = hotAt(vRP, 0., .3); outgoingLight = mix(outgoingLight, blackbody(mix(.60, .50, smoothstep(.45, .95, uGrown)) * (.80 + .35 * smoothstep(.2, .9, vInf.x)) * (1. - .7 * h_.y)) + totalSpecular * .5, h_.x * .95);`;
// inside the mouth. vInf: depth 0 at the lips to 1 in the throat; 0 lining, 1 comb, 2 tongue; 0-1 along a plate, or height on the tongue; up or down
const MOUTH = /* glsl */`
{ vec3 Vv = normalize(vViewPosition); float nv = clamp(dot(normalize(normal), Vv), 0., 1.), e = 1. - nv, d = vInf.x, isC = step(.5, vInf.y) * step(vInf.y, 1.5), isT = step(1.5, vInf.y), lv = uLight * (.35 + .65 * uLight), l = dot(totalDiffuse, vec3(.333)) * 3.;
  vec3 hot_ = ember(.25 + .75 * smoothstep(.35, 1., d) * uLight) * lv;                                   // the light it carries shines up the throat
  float up = smoothstep(.05, .5, vInf.w), mid_ = exp(-pow(vRP.x / mix(.10, .042, uGrown), 2.)), rib = .5 + .5 * sin(d * 46. + .7 * sin(vRP.x * 60.)), fold = mix(.5 + .5 * sin(vRP.x * mix(70., 260., uGrown)), rib, up), deep = smoothstep(.10, .95, d);
  vec3 c = vec3(.045, .150, .185) * (l * .8 + .12) * (.55 + .45 * fold) * (1. - .75 * deep) + hot_ * (.03 + 1.9 * pow(deep, 3.) * mid_ + .20 * deep * fold * (.3 + .7 * mid_)) + ember(.2) * lv * .05;
  if (isT > 0.) { float h = vInf.z; c = mix(vec3(.05, .10, .12) * (l + .10), hot_ * .55 + ember(.42) * lv * .20, .35 + .5 * h) * (.25 + .75 * h) * (.8 + .5 * nv) + hot_ * pow(e, 2.) * .5; }
  if (isC > 0.) { float t = vInf.z; c = vec3(.10, .40, .50) * (l * 1.1 + .16) * (.30 + .70 * t) + ember(.45 + .3 * t) * lv * .34 * exp(-pow((t - .15) * 3.2, 2.)) + vec3(.50, .92, 1.05) * pow(e, 1.6) * (.10 + .5 * l + .22 * lv * t) + vec3(.6, .95, 1.) * smoothstep(.80, 1., t) * .10; }
  { float sm_ = 1. - smoothstep(.02, .55, uGrown); float in_ = smoothstep(.25, .85, d); c = mix(c, c * vec3(.35, 1.1, 1.3), sm_ * (1. - in_) * (1. - isC)); c += sm_ * mix(ember(.5 + .4 * deep) * in_ * (.30 + .50 * deep) * (.6 + .4 * fold) + vec3(.07, .27, .34) * (1. - .8 * in_) * (.6 + .4 * fold), vec3(.10, .30, .36), isC) * mix(uLight, 1., .35); } // a mouth this small sees little of the throat, so its walls carry the glow
  outgoingLight = c * smoothstep(.02, .25, uOpen) + totalSpecular * mix(.55, 1.3, isC); }
`;

// Texture units are scarce (16 on many GPUs, and the engine's own lighting takes nine): the whale never receives shadows, so
// it does not sample any, the profile travels as plain uniforms, and the light-organ mask rides in the roughness texture.
const KEEP = 'getPointLightInfo( pointLight, geometryPosition, directLight );', SELF = KEEP + ' { float d_ = length(pointLight.position - vMid.xyz) / vMid.w; directLight.color *= smoothstep(.45, .75, d_); }';   // its own lamp (js/zones/common.js hangs one just under it) must not light it from an arm's length: that burned the belly white
const PN = 32, halve = (a, N, out = new Float32Array(PN * 4)) => { const k = N / PN; for (let i = 0; i < PN; i++) for (let c = 0; c < 4; c++) { let v = 0; for (let j = 0; j < k; j++) v += a[(i * k + j) * 4 + c]; out[i * 4 + c] = v / k; } return out; };
function bare(m) {
  const was = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => { was.call(m, s, r); for (const k of ['vertexShader', 'fragmentShader']) s[k] = '#undef USE_SHADOWMAP\nvarying vec4 vMid;\n' + s[k]; s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMid = vec4((modelViewMatrix * vec4(0., 0., 0., 1.)).xyz, length(modelMatrix[2].xyz));'); s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(KEEP, SELF)); s.fragmentShader = s.fragmentShader.replace('material.diffuseColor * .6 + .16', 'material.diffuseColor * .5 + .03'); };   // the star projector must not paint a black pupil blue, nor clear glass solid
  m.customProgramCacheKey = () => key + 'bare'; return m;
}
// widens (k > 0) or narrows the pupil by drawing the painted eye through a curve; the rim of the iris stays where it is
function pupil(m, uPupil) {
  const was = m.onBeforeCompile, key = m.customProgramCacheKey(), C = THREE.ShaderChunk;
  m.onBeforeCompile = (s, r) => { was.call(m, s, r); s.uniforms.uPupil = uPupil; s.fragmentShader = 'uniform float uPupil; vec2 eyeUv(vec2 p){ vec2 d = p - .5; float r = length(d) / .36; return r < 1. ? .5 + d * pow(max(r, .02), uPupil) : p; }\n' + s.fragmentShader.replace('#include <map_fragment>', C.map_fragment.replaceAll('vMapUv', 'eyeUv( vMapUv )')).replace('#include <emissivemap_fragment>', C.emissivemap_fragment.replaceAll('vEmissiveMapUv', 'eyeUv( vEmissiveMapUv )')); };
  m.customProgramCacheKey = () => key + 'pupil'; return m;
}
// Adds the hooks patch() has no slot for.
function deepen(m, defs) {
  const was = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.defines = { ...m.defines, PN, ...defs };
  m.onBeforeCompile = (s, r) => { was.call(m, s, r); s.vertexShader = s.vertexShader.replace('#include <skinning_vertex>', VERT.skin); };
  m.customProgramCacheKey = () => key + JSON.stringify(defs); return bare(m);
}

export function dressWhale(gltf, { patch, quality = 'high', shadow = true } = {}) {
  if (!patch) throw new Error('dressWhale needs { patch } from js/glsl.js');
  let src = gltf.scene; gltf.scene.traverse((o) => { if (o.userData.profile) src = o; });
  const info = src.userData.profile || {}, steps = STEPS[quality] || STEPS.high, tier = TIER[quality] ?? 2;
  const N = info.n || 64, prof = new Float32Array(N * 4), slim = new Float32Array(PN * 4);
  const u = { uProf: { value: slim }, uLight: { value: 1 }, uHeat: { value: 0 }, uHot: { value: new THREE.Vector2(1, 0) }, uDay: { value: 0 }, uBeat: { value: 0 }, uFlowW: { value: 0 }, uWide: { value: .2 }, uGrown: { value: 0 }, uOpen: { value: 0 }, uGold: { value: new THREE.Color(1, .6, .25) } };
  const defs = { STEPS: steps, TIER: tier }, common = { uniforms: u, vertPars: VERT.pars, fragPars: PARS + 'uniform float uOpen;' }, mats = {};
  src.traverse((o) => { if (o.isMesh) mats[o.material.name] = o.material; });
  const M = {};
  { const g = mats.glass, base = { name: 'glass', map: g.map, roughnessMap: g.roughnessMap, emissive: 0x000000, metalness: 0, roughness: 1, envMapIntensity: 1.5 }, m = M.glass = tier ? new THREE.MeshPhysicalMaterial({ ...base, normalMap: g.normalMap, ior: 1.5, clearcoat: tier > 1 ? .6 : 0, clearcoatRoughness: .04 }) : new THREE.MeshStandardMaterial(base);
    m.transparent = true; m.depthWrite = true; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    deepen(patch(m, { ...common, key: 'whale-shell', ambSelf: .30, fragOut: SHELL }), defs); }
  const over = (m) => { m.transparent = true; m.depthWrite = false; m.blending = THREE.CustomBlending; m.blendSrc = m.blendSrcAlpha = THREE.OneFactor; m.blendDst = m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; return m; };
  const add = (m) => { m.transparent = true; m.depthWrite = false; m.blending = THREE.AdditiveBlending; return m; };
  M.core_glow = deepen(patch(add(new THREE.MeshStandardMaterial({ name: 'core_glow', color: 0x000000, roughness: 1 })), { ...common, vertPars: `${VARY}`, key: 'whale-core', fragOut: CORE }), { CORE_: 1 });
  M.inner_glow = deepen(patch(add(new THREE.MeshStandardMaterial({ name: 'inner_glow', color: 0x9cc8d2, roughness: .18, envMapIntensity: 1.6 })), { ...common, key: 'whale-inner', ambSelf: .3, fragOut: INNER }), { INNER_: 1 });
  const uPupil = { value: 0 };
  M.eye = pupil(bare(patch(new (tier ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ name: 'eye', map: mats.eye.map, roughness: .04, ...(tier ? { clearcoat: 1, clearcoatRoughness: .02 } : {}), transparent: true, emissive: 0xffffff, emissiveMap: mats.eye.emissiveMap, emissiveIntensity: .55, envMapIntensity: 1.3 }), { key: 'whale-eye', ambSelf: .45 })), uPupil);
  M.lid = deepen(patch(new (tier ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ name: 'lid', color: 0xffffff, roughness: .22, ...(tier ? { clearcoat: .8, clearcoatRoughness: .08 } : {}), envMapIntensity: 1.3, transparent: true }), { ...common, key: 'whale-lid', ambSelf: .35, fragColor: LID, fragOut: LID_OUT }), { LID_: 1 });
  M.mouth = deepen(patch(new THREE.MeshStandardMaterial({ name: 'mouth', color: mats.mouth.color.clone(), roughness: .4, transparent: true }), { ...common, key: 'whale-mouth', ambSelf: .25, fragOut: MOUTH }), { MOUTH_: 1 });
  const order = { glass_far: .5, core_glow: 1, inner_glow: 2, glass: 3, mouth: 4, eye: 5, lid: 6 };
  over(M.inner_glow);
  // the far side of the vessel, seen through the near one: its lights, its rim, the glint on its inner face. Without it glass reads as painted plastic
  M.glass_far = over(deepen(patch(new THREE.MeshStandardMaterial({ name: 'glass_far', map: mats.glass.map, roughnessMap: mats.glass.roughnessMap, roughness: .9, side: THREE.BackSide, envMapIntensity: 1.2 }), { ...common, key: 'whale-far', ambSelf: .3, fragOut: FAR }), { FAR_: 1 }));
  const put = (o) => { o.material = M[o.material.name] || o.material; o.renderOrder = order[o.material.name] || 0; o.frustumCulled = false; o.castShadow = shadow && o.material.name === 'glass'; o.receiveShadow = false; if (!tier && o.name === 'inner_glow') o.visible = false; };
  src.traverse((o) => { if (o.isMesh) put(o); });
  if (tier) { let g = null; src.traverse((o) => { if (o.isSkinnedMesh && o.name === 'glass') g = o; }); if (g) { const f = new THREE.SkinnedMesh(g.geometry, M.glass_far); f.name = 'glass_far'; f.bind(g.skeleton, g.bindMatrix); f.morphTargetDictionary = g.morphTargetDictionary; f.morphTargetInfluences = g.morphTargetInfluences; g.parent.add(f); put(f); } }

  const make = (root, uni, own) => {
    const group = new THREE.Group(); group.add(root); const meshes = [], node = {}; root.traverse((o) => { if (o.isMesh) meshes.push(o); node[o.name] = o; });
    const mixer = new THREE.AnimationMixer(root), clips = {}; for (const c of gltf.animations) { const a = clips[c.name] = mixer.clipAction(c), loop = info && (src.userData.clips || {})[c.name]; if (loop && !loop.loop) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } }
    const st = { grown: 0, swell: 0, mouth: 0, blink: 0, elder: 0, sad: 0, happy: 0, smile: 0 }; const auto = { blink: own, mood: own, face: own, t: 1.5, b: 0, want: 0 }; let jawM = 0, cur = null, dirty = true, beat = 0; const marks = ['seat', 'heart', 'lips'].map((n) => { const m = node[n]; return m && { m, a: m.position.clone(), b: new THREE.Vector3().fromArray(m.userData.grown || m.position.toArray()) }; }).filter(Boolean);
    const apply = () => {
      dirty = false; const g = st.grown, b = clamp(st.blink), mid = 1 - Math.abs(2 * b - 1), full = Math.max(0, 2 * b - 1), hide = 1 - b;
      const mo = Math.min(1, st.mouth + jawM), W = { grown: g, swell: st.swell, elder: st.elder * g, mouth_open: mo, mouth_open_g: mo * g, blink: full, blink_g: full * g, blink_mid: mid, blink_mid_g: mid * g, sad_eyes: st.sad * hide, sad_eyes_g: st.sad * hide * g, happy_eyes: st.happy * hide, happy_eyes_g: st.happy * hide * g, smile: Math.max(0, st.smile), smile_g: Math.max(0, st.smile) * g, frown: Math.max(0, -st.smile), frown_g: Math.max(0, -st.smile) * g };
      for (const m of meshes) if (m.morphTargetDictionary) for (const n in m.morphTargetDictionary) if (n in W) m.morphTargetInfluences[m.morphTargetDictionary[n]] = W[n];
      for (const k of marks) k.m.position.lerpVectors(k.a, k.b, g);
      if (own && info.hatchling) { const { hatchling: H, grown: B, elder: E, swell: S } = info; for (let i = 0; i < N * 4; i++) prof[i] = H[i] + (B[i] - H[i]) * g + (E[i] - B[i]) * st.elder * g + (S[i] - H[i]) * st.swell; let m = 0; for (let i = 1; i < N * 4; i += 4) m = Math.max(m, prof[i], prof[i + 1]); uni.uWide.value = m; uni.uGrown.value = g; halve(prof, N, slim); }
    };
    const spine = ['sp1', 'sp2', 'sp3', 'sp4', 'sp5', 'sp6'].map((n) => node[n]), wings = Object.keys(node).filter((n) => /^(pec|banner\d|fluke)_[LR]1$/.test(n)).map((n) => ({ b: node[n], k: /_L/.test(n) ? 1 : -1, pec: /^pec/.test(n), fl: /^fluke/.test(n) }));
    // The mixer writes a bone only when its clip moves it. A clip that has ended and holds its last pose moves nothing, so whatever bend() turned would stay and be
    // turned again on the next frame, and the next: she wound herself up like a spring. So the bones go back to the clip's own pose before every step.
    const bent = ['head', 'chest', ...spine.map((b) => b && b.name), ...wings.map((q) => q.b.name)].map((n) => node[n]).filter((b, i, a) => b && a.indexOf(b) === i).map((b) => ({ b, q: b.quaternion.clone() }));
    const straighten = () => { for (const o of bent) o.b.quaternion.copy(o.q); }, remember = () => { for (const o of bent) o.q.copy(o.b.quaternion); };
    const bend = (l, s) => {
      if (node.head && (l.yaw || l.pitch)) { turn(node.head, l.pitch * .7, l.yaw * .62, 0); turn(node.chest, l.pitch * .2, l.yaw * .38, 0); turn(node.sp1, -l.pitch * .2, -l.yaw * .38, 0); }
      if (s.sag || s.wob) spine.forEach((b, i) => b && turn(b, -s.sag * .055 * (i + 1) * .6 + s.wob * .05 * Math.sin(i * 1.3), 0, s.wob * .04 * Math.cos(i * 1.1)));
      for (const q of wings) { const f = Math.max(0, s.fold), z = Math.max(.12, 1 - .86 * s.fold); q.b.scale.setScalar(z); if (f > .001 || s.sag) turn(q.b, 0, q.k * f * (q.pec ? .9 : q.fl ? .2 : .5), -q.k * s.sag * (q.pec ? .5 : .35)); }
    };
    const smile = (k) => { k = clamp(k, -1, 1); if (Math.abs(st.smile - k) > .004) { st.smile = k; dirty = true; } }, at = (n) => (v = new THREE.Vector3()) => (node[n] ? node[n].getWorldPosition(v) : v.setFromMatrixPosition(group.matrixWorld)), set = (k) => (v) => { v = clamp(v, 0, k === 'swell' ? 1.3 : 1); if (Math.abs(st[k] - v) > 1e-5) { st[k] = v; dirty = true; } };
    const w = {
      group, root, mixer, clips, node, materials: M, state: st, uniforms: uni,
      setGrown: set('grown'), setSwell: set('swell'), setMouth: set('mouth'), setBlink(k) { auto.blink = false; auto.want = clamp(k); }, squeeze(k) { auto.shut = k; }, setElder: set('elder'), setSad(k) { auto.mood = false; set('sad')(k); }, setHappy(k) { auto.mood = false; set('happy')(k); }, setSmile(k) { auto.face = false; smile(k); }, setPupil(k) { auto.face = false; uPupil.value = clamp(k, -.5, 1.5); },   // smile -1..1, pupil -0.5 (a pinprick) to 1.5 (all pupil)
      setLight(k) { uni.uLight.value = clamp(k, 0, 1.3); }, setHeat(k, reach = 1, cooled = 1 - clamp(k)) { uni.uHeat.value = clamp(k); uni.uHot.value.set(clamp(reach), clamp(cooled)); }, setFlow(k) { uni.uFlowW.value = k; }, setPulse(rate, depth) { st.rate = rate; st.depth = depth; },
      look: { yaw: 0, pitch: 0 }, soft: { sag: 0, fold: 0, wob: 0 },   // added to the clip: where the head turns (radians), and the glass-blowing   // flow 0..1: a gulp of light running nose to tail
      seat: at('seat'), heart: at('heart'), lips: at('lips'),
      play(name, fade = .5, rate = 1) { const a = clips[name]; if (!a) { console.warn(`whale has no clip "${name}"`); return null; } if (a === cur && a.isRunning()) return a; a.reset().setEffectiveTimeScale(rate).setEffectiveWeight(1).play(); if (cur && cur !== a) cur.crossFadeTo(a, fade, false); cur = a; return a; },
      get playing() { return cur && cur.getClip().name; },
      update(dt) { if (own) straighten(); mixer.update(dt); if (own) remember(); { const F = own && globalThis.game && game.flight; uni.uDay.value = F && F.low && /beam|watch/.test(F.phase) ? 1 : F && F.phase === 'climb' ? -1 : 0; /* -1: high up, but still inside the storm */ } /* the last pictures are staged low, but under an open sky */ if (own) bend(w.look, w.soft); if (own && node.jaw) { const j = node.jaw.quaternion.x, m = clamp(j / .20) * lerp(.75, 1, st.grown); if (Math.abs(m - jawM) > .002) { jawM = m; dirty = true; } } { const n = cur ? cur.getClip().name : ''; auto.hold = n === 'sleep_curl' ? (cur.getEffectiveWeight() > .6 ? 1 : 0) : n === 'flinch' && cur.time > .03 && cur.time < .75 ? 1 : n === 'bonk' && cur.time < .5 ? 1 : 0; auto.hold = Math.max(auto.hold, auto.shut || 0); }
        if ((!auto.blink || auto.hold) && Math.abs(Math.max(auto.want, auto.hold) - st.blink) > .001) { const step = dt * lerp(13, 6, st.grown); set('blink')(st.blink + clamp(Math.max(auto.want, auto.hold) - st.blink, -step * .7, step)); }
        if (auto.blink && !auto.hold) { auto.t -= dt; if (auto.t <= 0) { auto.b = 1; auto.t = (cur && cur.getClip().name === 'sad' ? 3.5 : 2.2) + Math.random() * 3.6; if (Math.random() < .18) auto.t = .28; } if (auto.b > 0) { auto.b = Math.max(0, auto.b - dt / lerp(.20, .55, st.grown)); set('blink')(Math.pow(Math.sin(Math.PI * Math.min(1, auto.b * 1.15)), 1.0)); } }
        if (auto.mood) { const n = cur ? cur.getClip().name : '', k = 1 - Math.exp(-dt * 3.5); set('sad')(st.sad + ((n === 'sad' ? 1 : n === 'bonk' ? .7 : 0) - st.sad) * k); set('happy')(st.happy + ((n === 'joy' || n === 'play' ? 1 : n === 'look_back' ? .6 : n === 'shelter' ? .35 : n === 'nudge' ? .5 : n === 'eat' && cur.time > 1.2 ? .8 : 0) - st.happy) * k); }
        if (auto.face) { const f = FACE[cur ? cur.getClip().name : ''] || FACE.hover, k = 1 - Math.exp(-dt * 4); smile(st.smile + (f[0] - st.smile) * k * (cur && cur.time < .05 ? .2 : 1)); uPupil.value += (f[1] * (1 - .25 * st.grown) - uPupil.value) * (1 - Math.exp(-dt * (f[1] < 0 ? 14 : 3))); }
        if (own) { beat += dt * (st.rate || lerp(5.2, 1.5, st.grown)); uni.uBeat.value = (Math.pow(.5 + .5 * Math.sin(beat), 3) * 2 - .6) * (st.depth || 1); const o = clamp((node.jaw ? 2 * node.jaw.quaternion.x / .16 : 0) + st.mouth); uni.uOpen.value = o; if (node.mouth) node.mouth.visible = o > .03; } if (dirty) apply(); },
      pod: () => podCopy(w),
    };
    apply(); return w;
  };

  // An adult of the pod: growth is baked into shared geometry, the small parts are dropped, all copies share one set of materials.
  let podKit = null;
  function podCopy() {
    if (!podKit) {
            const uni = {}; for (const k in u) uni[k] = { value: u[k].value }; uni.uProf.value = halve(info.elder || prof, N); uni.uWide.value = .13; uni.uGrown.value = 1; uni.uLight.value = .8; uni.uHeat.value = 0; uni.uFlowW.value = 0; const c2 = { ...common, uniforms: uni }, mm = {};
      const g = M.glass.clone(); g.userData = {}; g.onBeforeCompile = () => {}; g.defines = tier ? { STANDARD: '', PHYSICAL: '' } : { STANDARD: '' }; if (tier) g.clearcoat = 0; mm.glass = deepen(patch(g, { ...c2, key: 'whale-shell', ambSelf: .34, fragOut: SHELL }), { STEPS: Math.min(steps, 7), TIER: Math.min(tier, 1) });
      const i = M.inner_glow.clone(); i.userData = {}; i.onBeforeCompile = () => {}; i.defines = { STANDARD: '' }; mm.inner_glow = deepen(patch(i, { ...c2, key: 'whale-inner', ambSelf: .3, fragOut: INNER }), { INNER_: 1 });
      const k = M.core_glow.clone(); k.userData = {}; k.onBeforeCompile = () => {}; k.defines = { STANDARD: '' }; mm.core_glow = deepen(patch(k, { ...c2, vertPars: VARY, key: 'whale-core', fragOut: CORE }), { CORE_: 1 });
      mm.eye = bare(patch(new THREE.MeshStandardMaterial({ name: 'eye', map: mats.eye.map, roughness: .08, emissive: 0xffffff, emissiveMap: mats.eye.emissiveMap, emissiveIntensity: .55, transparent: true }), { key: 'whale-eye-far', ambSelf: .45 })); mm.lid = deepen(patch(new THREE.MeshStandardMaterial({ name: 'lid', roughness: .25, transparent: true }), { ...c2, key: 'whale-lid', ambSelf: .35, fragColor: LID, fragOut: LID_OUT }), { LID_: 1 });
      const geo = {}; src.traverse((o) => { if (o.isMesh) geo[o.name] = bake(o, { grown: 1, elder: 1 }); }); podKit = { uni, mm, geo };
    }
    const root = cloneRig(src), drop = []; root.traverse((o) => { if (!o.isMesh) return; if (o.name === 'mouth' || o.name === 'glass_far' || (!tier && o.name === 'inner_glow')) { drop.push(o); return; } o.geometry = podKit.geo[o.name]; o.material = podKit.mm[o.material.name] || o.material; o.morphTargetInfluences = undefined; o.morphTargetDictionary = undefined; o.castShadow = false; });
    drop.forEach((o) => o.removeFromParent()); for (const n of ['seat', 'heart', 'lips']) { const m = root.getObjectByName(n); if (m && m.userData.grown) m.position.fromArray(m.userData.grown); }
    const w = make(root, podKit.uni, false); w.mixer.setTime(Math.random() * 10); return w;
  }
  return make(src, u, true);
}

// Fold morph targets into a plain geometry.
function bake(o, W) {
  const g = o.geometry, b = new THREE.BufferGeometry(); b.setIndex(g.index); for (const n in g.attributes) b.setAttribute(n, g.attributes[n]);
  for (const n of ['position', 'normal']) { const a = g.attributes[n].array.slice(); for (const k in W) { const i = o.morphTargetDictionary[k]; if (i === undefined) continue; const d = g.morphAttributes[n][i].array; for (let j = 0; j < a.length; j++) a[j] += d[j] * W[k]; } b.setAttribute(n, new THREE.BufferAttribute(a, 3)); }
  b.computeBoundingSphere(); return b;
}
