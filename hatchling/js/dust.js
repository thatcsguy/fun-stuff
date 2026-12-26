// Drifting dust. Each mote is lit in the vertex shader by whatever beam it happens to be floating through.
import * as THREE from 'three';
import { G, REGION, PROJ } from './glsl.js';
import { MAX_GLOW } from './render.js';

export class Dust {
  constructor(stage, n) {
    const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), r = new Float32Array(n * 2); for (let i = 0; i < n * 3; i++) p[i] = Math.random(); for (let i = 0; i < n * 2; i++) r[i] = Math.random();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('r', new THREE.BufferAttribute(r, 2));
    const v = stage.vol; this.u = { uTime: G.uTime, uH: { value: 1000 }, uDome: G.uDome, uOutDir: G.uOutDir, uCorr: G.uCorr, uProjPos: G.uProjPos, uProjOn: G.uProjOn, uStarRot: G.uStarRot, uStarMap: G.uStarMap, uFigMap: G.uFigMap, uBeamMap: G.uBeamMap, uRev: stage.depthU.uRev,
      uLampPos: v.uLampPos, uLampDir: v.uLampDir, uLampCol: v.uLampCol, uLampCos: v.uLampCos, uLampOn: v.uLampOn, uLampMap: v.uLampMap, uLampMat: v.uLampMat, uSunMap: v.uSunMap, uSunMat: v.uSunMat, uSunCol: v.uSunCol, uGlowP: v.uGlowP, uGlowC: v.uGlowC };
    const m = this.m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec2 r; uniform float uTime, uH, uLampOn, uRev; uniform vec2 uLampCos; uniform vec3 uLampPos, uLampDir, uLampCol, uSunCol; uniform mat4 uLampMat, uSunMat; uniform vec4 uGlowP[${MAX_GLOW}]; uniform vec3 uGlowC[${MAX_GLOW}]; uniform samplerCube uBeamMap;\n${REGION}${PROJ}
        varying vec3 c, cL, cS; varying float soft; varying vec4 pL, pS;
        void main(){
          vec3 S = vec3(11., 7., 11.), P = position * S + vec3(sin(uTime * .05 + r.x * 40.), sin(uTime * .037 + r.y * 50.) * .7 - uTime * mix(.004, .016, r.x), cos(uTime * .043 + r.y * 40.)) * .55 + vec3(sin(uTime * .6 + r.x * 90.), cos(uTime * .5 + r.y * 90.), 0.) * .02;
          vec3 cam = cameraPosition, F = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) * -3.6; vec3 o = cam + F; P = mod(P - o + S * .5, S) - S * .5 + o;
          vec4 mv = viewMatrix * vec4(P, 1.); float z = -mv.z; gl_Position = projectionMatrix * mv; c = cL = cS = vec3(0.); pL = uLampMat * vec4(P, 1.); pS = uSunMat * vec4(P, 1.);
          vec3 e = abs(P - o) / (S * .5); float fade = 1. - smoothstep(.75, 1., max(e.x, max(e.y, e.z)));
          float hall = inHall(P);
          if (uLampOn > .01) { vec3 L = P - uLampPos; float d = length(L); L /= d; cL = uLampCol * uLampOn * smoothstep(uLampCos.x, uLampCos.y, dot(L, uLampDir))  / (.4 + d * d) * .50; }
          if (uProjOn.z > .01 && hall > 0.) { vec3 L = P - uProjPos; float d = length(L); vec2 b = textureLod(uBeamMap, uStarRot * L, 0.).rg; c += ((b.x * STAR_WARM + b.y * STAR_COOL) * 1.6 + .035) * uProjOn.z * hall / (1. + d * d * .03) * .55; }
          if (uSunCol.r + uSunCol.b > .001 && hall > 0.) cS = uSunCol * hall * .14;
          for (int i = 0; i < ${MAX_GLOW}; i++) { vec3 k = uGlowC[i]; if (k.r + k.g + k.b < .001) continue; vec3 L = P - uGlowP[i].xyz; float d2 = dot(L, L), w = max(0., 1. - sqrt(d2) / uGlowP[i].w); c += k * w * w / (.08 + d2) * .055; }
          float px = uH * mix(.0020, .0052, r.y * r.y * r.y) / z; soft = smoothstep(1.4, .25, z); px *= 1. + soft * 3.5; float s = clamp(px, 1.6, 34.); float kk = min(1., px * px / (s * s)) * fade * smoothstep(.10, .32, z) * mix(1., .13, soft) * (.35 + 1.3 * r.x) * (.75 + .25 * sin(uTime * (1. + r.x * 2.) + r.y * 60.)); c *= kk; cL *= kk; cS *= kk; gl_PointSize = s;
          vec3 al = c + cL + cS; if (al.r + al.g + al.b < .0008) gl_Position = vec4(2., 2., 2., 1.); }`,
      fragmentShader: `precision highp sampler2DShadow; varying vec3 c, cL, cS; varying float soft; varying vec4 pL, pS; uniform sampler2DShadow uLampMap, uSunMap; uniform float uRev;
        float sh(sampler2DShadow m, vec4 q){ q.xyz /= q.w; if (any(greaterThan(abs(q.xy - .5), vec2(.5))) || q.w < 0.) return 1.; return texture(m, vec3(q.xy, q.z + (uRev > .5 ? .0004 : -.0004))); }
        void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = mix(exp(-d * d * 3.5), smoothstep(1., .75, d) * (.7 + .3 * d), soft); gl_FragColor = vec4((c + cL * sh(uLampMap, pL) + cS * sh(uSunMap, pS)) * a * smoothstep(1., .8, d), 1.); }` }));
    m.frustumCulled = false; m.renderOrder = 15; stage.scene.add(m);
  }
}
