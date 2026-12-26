// The great lens and the drums in the light shaft: thick prisms that bend the storm into bright, slightly coloured bands.
// No transmission pass. What is behind the glass is read from the room's own reflection map along three bent rays (red, green, blue).
import * as THREE from 'three';
export const isLens = (n) => /^lens_glass/i.test(n || '');
export const LENS = {
  key: 'lens',
  uniforms: { uLensGain: { value: 1 }, uLensA: { value: new THREE.Vector4(0, 0, 0, 0) }, uLensB: { value: new THREE.Vector4(0, 0, 0, 0) } },   // two warm lights: xyz where, w how strong
  fragPars: `uniform float uLensGain; uniform vec4 uLensA, uLensB;
    vec3 lensWarm(vec4 L, vec3 r0, vec3 r1, vec3 r2, vec3 m){
      vec3 v = L.xyz - vWP; float d = length(v); v /= max(d, .01); float w = L.w / (1. + .035 * d * d); if (w < .002) return vec3(0.);
      vec3 g = vec3(pow(max(0., dot(r0, v)), 22.), pow(max(0., dot(r1, v)), 22.), pow(max(0., dot(r2, v)), 22.));
      return (g * 2.4 + pow(max(0., dot(m, v)), 14.) * .9 + .10 * max(0., dot(r1, v)) + .03) * w * vec3(1., .56, .22);
    }
    `,
  fragOut: `{
      #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_PMREM) // the room as js/envmap.js last saw it; where it has not looked yet, the storm's haze
        #define lensEnv(d_, l_) (hazeColor(d_) + uProbeP.w * .5 * clamp(textureLod(envMap, envMapRotation * probeDir(d_), l_).rgb - textureLod(envMap, envMapRotation * probeDir(d_), 4.).rgb * .92, vec3(0.), vec3(6.)))
      #else
        #define lensEnv(d_, l_) hazeColor(d_)
      #endif
      vec3 lv_ = normalize(vWP - cameraPosition), ln_ = normalize((vec4(normal, 0.) * viewMatrix).xyz); if (dot(ln_, lv_) > 0.) ln_ = -ln_;
      float fr_ = pow(1. - max(0., -dot(ln_, lv_)), 4.);
      vec3 r0_ = refract(lv_, ln_, 1. / 1.44), r1_ = refract(lv_, ln_, 1. / 1.52), r2_ = refract(lv_, ln_, 1. / 1.62);
      vec3 through_ = vec3(lensEnv(r0_, 1.).r, lensEnv(r1_, 1.).g, lensEnv(r2_, 1.).b) * (max(dot(rg_, uAmb), .4) * 1.5 + .25);
      vec3 fd_ = normalize(uFlash.xyz); // lightning, wherever a face happens to throw it at the eye
      vec3 sp_ = vec3(pow(max(0., dot(r0_, fd_)), 26.), pow(max(0., dot(r1_, fd_)), 26.), pow(max(0., dot(r2_, fd_)), 26.)) + .7 * pow(max(0., dot(reflect(lv_, ln_), fd_)), 18.);
      vec3 wm_ = lensWarm(uLensA, r0_, r1_, r2_, reflect(lv_, ln_)) + lensWarm(uLensB, r0_, r1_, r2_, reflect(lv_, ln_));
      outgoingLight = outgoingLight * (.55 + .9 * fr_) + (through_ * vec3(.78, .97, 1.) + vec3(.55, .68, 1.) * uFlash.w * (sp_ * 2.6 + .05) + wm_) * uLensGain;
      diffuseColor.a = mix(.62, .97, clamp(fr_ + dot(outgoingLight, vec3(.4)), 0., 1.));
    }`,
};
export function lensLook(m) { m.transparent = true; m.depthWrite = true; m.roughness = .06; m.metalness = 0; m.side = THREE.FrontSide; m.envMapIntensity = 1.3; return m; }
