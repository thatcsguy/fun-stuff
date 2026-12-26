// Renderer and the hand-written post chain: MSAA HDR scene -> AO + volumetric light (half res) -> bloom -> filmic grade.
import * as THREE from 'three';
import { G, REGION, PROJ, HAZE, HASH, clamp, damp } from './glsl.js';

const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
export const MAX_GLOW = 10;

const DEPTH = /* glsl */`
uniform sampler2D tDepth; uniform mat4 uInvProj, uCamW; uniform vec3 uCam; uniform float uRev, uFar;
float rawDepth(vec2 uv){ return textureLod(tDepth, uv, 0.).r; }
vec3 viewPos(vec2 uv){ float z = rawDepth(uv); vec4 p = uInvProj * vec4(uv * 2. - 1., uRev > .5 ? max(z, 1e-9) : z * 2. - 1., 1.); return p.xyz / p.w; }
float linZ(vec2 uv){ float z = rawDepth(uv); vec4 p = uInvProj * vec4(0., 0., uRev > .5 ? max(z, 1e-9) : z * 2. - 1., 1.); return min(-p.z / p.w, uFar); }
`;

// One bad number (NaN or infinity) from any shader would be spread by the blurs into a black square. The bits are tested, because compilers may drop x != x.
const SAFE = /* glsl */`
bool bad(vec3 c){ return any(equal(floatBitsToUint(c) & uvec3(0x7f800000u), uvec3(0x7f800000u))); }
vec3 ok(vec3 c){ return bad(c) ? vec3(0.) : clamp(c, 0., 3e4); }
`;

export class Stage {
  constructor(canvas, quality) {
    this.q = quality;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', reversedDepthBuffer: true, stencil: false, alpha: false });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false; r.debug.checkShaderErrors = /[?&]check/.test(location.search); // asking for each shader's log makes the loading wait. ?check=1 asks
    this.rev = r.capabilities.reversedDepthBuffer;
    { const E = r.extensions; this.hdr = E.has('EXT_color_buffer_float') || E.has('EXT_color_buffer_half_float'); if (!this.hdr) console.info('[graphics] no bright-light buffers: plain ones instead'); }
    // the same for every other module's pictures (reflections, clouds, water): half-float ones cannot be drawn into here and would stay black. Maps of distances (nearest filter) are left alone: 8 bits would make nonsense of them
    if (!this.hdr) for (const k of ['setRenderTarget', 'initRenderTarget']) { const f = r[k]; r[k] = function (t, ...a) { if (t && t.textures && !r.properties.get(t).__webglFramebuffer) for (const x of t.textures) if (x.type === THREE.HalfFloatType && x.minFilter !== THREE.NearestFilter) x.type = THREE.UnsignedByteType; return f.call(this, t, ...a); }; }
    { const g = r.getContext(); this.maxSide = Math.min(r.capabilities.maxTextureSize || 4096, g.getParameter(g.MAX_RENDERBUFFER_SIZE) || 4096); }
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, 1, 0.06, 9000);
    this.exposure = 1; this.fade = 1; this.bloom = 1; this.vig = 1; this.scale = quality.scale; this.shake = 0;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false;
    this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.depthU = { tDepth: { value: null }, uInvProj: { value: new THREE.Matrix4() }, uCamW: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uRev: { value: this.rev ? 1 : 0 }, uFar: { value: 9000 } };
    this.glow = { pos: { value: Array.from({ length: MAX_GLOW }, () => new THREE.Vector4(0, 0, 0, 1)) }, col: { value: Array.from({ length: MAX_GLOW }, () => new THREE.Vector3()) } };
    this.makeMaterials();
    this.w = this.h = 0;
  }

  mat(fs, u, extra = {}) {
    return new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
  }

  makeMaterials() {
    const D = this.depthU, q = this.q;
    this.mAO = this.mat(`varying vec2 vUv; uniform vec2 uRes; uniform float uPx;\n${DEPTH}${HASH}
      void main(){
        vec2 px = 1. / uRes; vec3 P = viewPos(vUv); float z = -P.z;
        if (z > 60.) { gl_FragColor = vec4(1.); return; }
        vec3 r = viewPos(vUv + vec2(px.x, 0.)) - P, l = P - viewPos(vUv - vec2(px.x, 0.)), u = viewPos(vUv + vec2(0., px.y)) - P, d = P - viewPos(vUv - vec2(0., px.y));
        vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
        float R = mix(.35, .8, smoothstep(2., 14., z)), rp = clamp(R * uPx / z, 3., .22 * uRes.y), a0 = ign(gl_FragCoord.xy) * 6.2832, occ = 0.;
        for (int i = 0; i < AO_N; i++) {
          float f = (float(i) + .5) / float(AO_N), a = a0 + f * 6.2832 * 5.;
          vec2 uv = vUv + vec2(cos(a), sin(a)) * rp * f * px;
          vec3 v = viewPos(uv) - P; float vv = dot(v, v), vn = dot(v, N) - .012 * z * .25 - .006;
          float k = max(0., 1. - vv / (R * R));
          occ += k * k * max(0., vn / sqrt(vv + 1e-4));
        }
        gl_FragColor = vec4(clamp(1. - occ * 3.0 / float(AO_N), 0., 1.));
      }`, { ...D, uRes: { value: new THREE.Vector2() }, uPx: { value: 1 } }, { defines: { AO_N: q.ao } });

    // Everything that floats in air: robot lamp cone, projector beams, storm light through the opening, halos round lamps.
    this.vol = {
      uRes: { value: new THREE.Vector2() }, uFrame: { value: 0 },
      uLampPos: { value: new THREE.Vector3() }, uLampDir: { value: new THREE.Vector3(0, 0, 1) }, uLampCol: { value: new THREE.Vector3() }, uLampCos: { value: new THREE.Vector2(.6, .8) },
      uLampMap: { value: null }, uLampMat: { value: new THREE.Matrix4() }, uLampOn: { value: 0 },
      uSunMap: { value: null }, uSunMat: { value: new THREE.Matrix4() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Vector3() },
      uGlowP: this.glow.pos, uGlowC: this.glow.col, uDust: { value: 1 }, uAir: { value: new THREE.Vector3() }, uMist: { value: new THREE.Vector4(0, 1, 0, 0) /* off: a plain Vector4 has w = 1, which is on */ }, uMistCol: { value: new THREE.Vector3() }, // mist on water: its level, how high it lies, how much it catches the lamps, on
    };
    this.mVol = this.mat(`precision highp sampler3D; precision highp sampler2DShadow; varying vec2 vUv;\n${DEPTH}${SAFE}${HASH}${REGION}${PROJ}
      uniform float uTime, uFrame, uLampOn, uDust; uniform vec2 uRes, uLampCos; uniform vec3 uLampPos, uLampDir, uLampCol, uSunDir, uSunCol, uAir;
      uniform sampler2DShadow uLampMap, uSunMap; uniform mat4 uLampMat, uSunMat; uniform vec4 uGlowP[${MAX_GLOW}]; uniform vec3 uGlowC[${MAX_GLOW}];
      uniform samplerCube uBeamMap; uniform sampler3D uNoise3; uniform vec4 uMist; uniform vec3 uMistCol;
      float mistAt(vec3 P){ float h = max(P.y - uMist.x, 0.); float n = texture(uNoise3, vec3(P.x * .038 + uTime * .010, h * .12 - uTime * .013, P.z * .038 + uTime * .005)).r; return exp(-h / (max(uMist.y, .01) * mix(.5, 1.7, n))) * (.12 + smoothstep(.28, .68, n)); }
      float hg(float c, float g){ return (1. - g * g) / pow(1. + g * g - 2. * g * c, 1.5) * .0796; }
      float shadowAt(sampler2DShadow m, mat4 M, vec3 P){ vec4 c = M * vec4(P, 1.); c.xyz /= c.w; if (any(greaterThan(abs(c.xy - .5), vec2(.5))) || c.w < 0.) return 1.; return texture(m, vec3(c.xy, c.z + (uRev > .5 ? .0004 : -.0004))); }
      void main(){
        vec3 V = viewPos(vUv); float len = length(V); vec3 rd = normalize(mat3(uCamW) * V);
        vec3 acc = vec3(0.); float jit = fract(ign(gl_FragCoord.xy) + uFrame * .61803);
        // halos: closed form of light scattered along the ray by a point source
        for (int i = 0; i < ${MAX_GLOW}; i++) {
          vec3 c = uGlowC[i]; if (c.r + c.g + c.b < .001) continue;
          vec3 o = uGlowP[i].xyz - uCam; float b = dot(o, rd), T = min(len, 40.), h2 = max(dot(o, o) - b * b, 0.) + .004, h = sqrt(h2);
          float w = max(0., 1. - h / uGlowP[i].w); w *= w;
          if (uMist.w > 0.) w *= 1. + uMist.z * mistAt(uCam + rd * clamp(b, 0., T));
          acc += c * w * (atan((T - b) / h) + atan(b / h)) / h * .0042;
        }
        // marched light
        float T = min(len, 34.);
        const int N = STEPS;
        float beams = uProjOn.z, sun = uSunCol.r + uSunCol.g + uSunCol.b, prev = 0.;
        for (int i = 0; i < N; i++) {
          float f = (float(i) + jit) / float(N), t = T * f * mix(f, 1., .25), dt = t - prev; prev = t;
          vec3 P = uCam + rd * t;
          float n = texture(uNoise3, P * .11 + vec3(uTime * .006, -uTime * .004, uTime * .003)).r * .6 + texture(uNoise3, P * .43 - vec3(0., uTime * .012, uTime * .007)).r * .4;
          float dens = mix(.35, 1.75, smoothstep(.25, .8, n)) * uDust;
          float hall = inHall(P);
          if (uLampOn > .01) {
            vec3 L = P - uLampPos; float d = length(L); L /= max(d, .01);
            float cone = smoothstep(uLampCos.x, uLampCos.y, dot(L, uLampDir));
            if (cone > 0. && d < 14.) acc += uLampCol * uLampOn * cone * shadowAt(uLampMap, uLampMat, P) * dens * dt * .0125 * (.55 + 2. * hg(dot(L, -rd), .45)) / (.35 + d * d * .55);
          }
          if (beams > .002 && hall > 0.) {
            vec3 L = P - uProjPos; float d = length(L); L /= max(d, .01);
            vec2 b = texture(uBeamMap, uStarRot * L).rg;
            float up = smoothstep(-.55, .05, L.y) * smoothstep(.7, 1.5, d);
            acc += (b.x * STAR_WARM + b.y * STAR_COOL * .8) * beams * up * hall * dens * dt * 1.15 / (1. + d * d * .11);
            acc += vec3(1.,.8,.55) * beams * hall * dens * dt * .006 / (1. + d * d * .12);
          }
          acc += uAir * hall * dens * dt;
          if (uMist.w > 0. && P.y < uMist.x + uMist.y * 4.) acc += uMistCol * mistAt(P) * (.5 + n) * dt * smoothstep(1., 5., t) * smoothstep(34., 24., t);
          if (sun > .001) {
            float in_ = max(hall, 0.);
            if (in_ > 0.) acc += uSunCol * in_ * shadowAt(uSunMap, uSunMat, P) * dens * dt * .034 * (.5 + 3. * hg(dot(uSunDir, rd), .55));
          }
        }
        gl_FragColor = vec4(ok(acc), linZ(vUv));
      }`, { ...D, ...this.vol, uTime: G.uTime, uDome: G.uDome, uOutDir: G.uOutDir, uCorr: G.uCorr, uProjPos: G.uProjPos, uProjOn: G.uProjOn, uStarRot: G.uStarRot, uStarMap: G.uStarMap, uBeamMap: G.uBeamMap, uFigMap: G.uFigMap, uNoise3: G.uNoise3 }, { defines: { STEPS: q.steps } });

    // depth-aware separable blur shared by AO and volumetrics
    const blurFS = (tap, w) => `varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uDir;\n${DEPTH}
      void main(){ float z0 = linZ(vUv); vec4 s = texture2D(tIn, vUv); float W = 1.; vec4 a = s;
        for (int i = 1; i <= ${tap}; i++) for (int k = -1; k <= 1; k += 2) { vec2 uv = vUv + uDir * float(i * k); float w = exp(-float(i * i) / ${w}) * max(0., 1. - abs(linZ(uv) - z0) / (.06 * z0 + .05)); a += texture2D(tIn, uv) * w; W += w; }
        gl_FragColor = a / W; }`;
    this.mBlurAO = this.mat(blurFS(3, '6.'), { ...D, tIn: { value: null }, uDir: { value: new THREE.Vector2() } });
    this.mBlurV = this.mat(blurFS(5, '14.'), { ...D, tIn: { value: null }, uDir: { value: new THREE.Vector2() } });
    // accumulate volumetrics over a few frames, following the camera
    this.mAcc = this.mat(`varying vec2 vUv; uniform sampler2D tIn, tPrev; uniform mat4 uPrevVP; uniform float uKeep; uniform vec2 uRes;\n${DEPTH}${SAFE}
      void main(){ vec4 c = texture2D(tIn, vUv); vec3 lo = c.rgb, hi = c.rgb;
        for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1. : 1., (i & 1) == 0 ? -1. : 1.) * 1.5 / uRes; vec3 s = texture2D(tIn, vUv + o).rgb; lo = min(lo, s); hi = max(hi, s); }
        vec3 V = viewPos(vUv); V *= min(1., 9. / length(V)); vec4 p = uPrevVP * vec4((uCamW * vec4(V, 1.)).xyz, 1.); vec2 uv = p.xy / p.w * .5 + .5;
        float k = uKeep * float(all(lessThan(abs(uv - .5), vec2(.5)))); vec3 h = ok(texture2D(tPrev, uv).rgb); vec3 pad = (hi - lo) * .75 + .002;
        gl_FragColor = vec4(mix(c.rgb, clamp(h, lo - pad, hi + pad), k), c.a); }`, { ...D, tIn: { value: null }, tPrev: { value: null }, uPrevVP: { value: new THREE.Matrix4() }, uKeep: { value: 0 }, uRes: this.vol.uRes });

    this.mComb = this.mat(`varying vec2 vUv; uniform sampler2D tCol, tAO, tVol; uniform vec2 uHalf;\n${DEPTH}${SAFE}
      vec4 up(sampler2D t, float z0){ // nearest-depth aware upsample
        vec2 p = vUv / uHalf - .5, b = floor(p), f = p - b; vec4 a = vec4(0.); float W = 0.;
        for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) { vec2 uv = (b + vec2(x, y) + .5) * uHalf; vec2 g = mix(1. - f, f, vec2(x, y)); float w = g.x * g.y / (.02 + abs(linZ(uv) - z0) / z0 * 8.) + 1e-5; a += textureLod(t, uv, 0.) * w; W += w; }
        return a / W; }
      void main(){ float z0 = linZ(vUv); vec3 c = min(ok(texture2D(tCol, vUv).rgb), vec3(120.));
        float ao = up(tAO, z0).r; float l = dot(c, vec3(.2126,.7152,.0722)); ao = mix(ao, 1., smoothstep(.25, 2.5, l) * .8 + smoothstep(25., 55., z0));
        c *= mix(vec3(ao), vec3(1.) - (1. - ao) * vec3(.92, .97, 1.), .5); c = ok(c + up(tVol, z0).rgb); gl_FragColor = vec4(c, 1.); }`, { ...D, tCol: { value: null }, tAO: { value: null }, tVol: { value: null }, uHalf: { value: new THREE.Vector2() } });

    this.mDown = this.mat(`varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uPx; uniform float uFirst;
      ${SAFE} vec3 s(vec2 o){ return ok(texture2D(tIn, vUv + o * uPx).rgb); } float kw(vec3 c){ return 1. / (1. + max(c.r, max(c.g, c.b))); }
      void main(){ vec3 a=s(vec2(-2,2)),b=s(vec2(0,2)),c=s(vec2(2,2)),d=s(vec2(-2,0)),e=s(vec2(0)),f=s(vec2(2,0)),g=s(vec2(-2,-2)),h=s(vec2(0,-2)),i=s(vec2(2,-2)),j=s(vec2(-1,1)),k=s(vec2(1,1)),l=s(vec2(-1,-1)),m=s(vec2(1,-1));
        vec3 q0=(j+k+l+m)*.25,q1=(a+b+d+e)*.25,q2=(b+c+e+f)*.25,q3=(d+e+g+h)*.25,q4=(e+f+h+i)*.25;
        if (uFirst > .5) { float w0=kw(q0)*.5,w1=kw(q1)*.125,w2=kw(q2)*.125,w3=kw(q3)*.125,w4=kw(q4)*.125; gl_FragColor=vec4((q0*w0+q1*w1+q2*w2+q3*w3+q4*w4)/(w0+w1+w2+w3+w4),1.); }
        else gl_FragColor=vec4(q0*.5+(q1+q2+q3+q4)*.125,1.); }`, { tIn: { value: null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
    this.mUp = this.mat(`varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uPx; uniform float uAmt; vec3 s(float x,float y){ return texture2D(tIn, vUv + vec2(x,y) * uPx).rgb; }
      void main(){ gl_FragColor = vec4((s(-1.,1.)+s(1.,1.)+s(-1.,-1.)+s(1.,-1.)+2.*(s(0.,1.)+s(0.,-1.)+s(1.,0.)+s(-1.,0.))+4.*s(0.,0.))/16. * uAmt, 1.); }`, { tIn: { value: null }, uPx: { value: new THREE.Vector2() }, uAmt: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });

    this.mFinal = this.mat(`varying vec2 vUv; uniform sampler2D tCol, tBloom; uniform float uExp, uFade, uBloom, uTime, uVig; uniform vec2 uRes;\n${HASH}${SAFE}
      float cv(float x){ return clamp(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14), 0., 1.); }
      vec3 tone(vec3 c){ vec3 a = vec3(cv(c.r), cv(c.g), cv(c.b)); float m = max(max(c.r, max(c.g, c.b)), 1e-5), t = cv(m); vec3 b = c / m * t; b = mix(b, vec3(t), smoothstep(1.2, 14., m) * .75); return mix(a, b, .55); }
      #if AA > 0
      // along an edge, take the average of the two sides (after Lottes' FXAA). For the qualities that draw without multisampling
      float lu(vec3 c){ float l = dot(c, vec3(.3, .59, .11)) * uExp; return sqrt(l / (1. + l)); }
      vec3 smoothEdge(vec3 m){ vec2 px = 1. / vec2(textureSize(tCol, 0)); float a = lu(texture2D(tCol, vUv + vec2(-.5, -.5) * px).rgb), b = lu(texture2D(tCol, vUv + vec2(.5, -.5) * px).rgb), c = lu(texture2D(tCol, vUv + vec2(-.5, .5) * px).rgb), d = lu(texture2D(tCol, vUv + vec2(.5, .5) * px).rgb), e = lu(m), lo = min(e, min(min(a, b), min(c, d))), hi = max(e, max(max(a, b), max(c, d)));
        if (hi - lo < max(.04, hi * .1)) return m; vec2 g = vec2(-((a + b) - (c + d)), (a + c) - (b + d)); g = clamp(g / (min(abs(g.x), abs(g.y)) + max((a + b + c + d) * .03, .008)), -6., 6.) * px;
        vec3 A = .5 * (texture2D(tCol, vUv - g / 6.).rgb + texture2D(tCol, vUv + g / 6.).rgb), B = A * .5 + .25 * (texture2D(tCol, vUv - g * .5).rgb + texture2D(tCol, vUv + g * .5).rgb); float k = lu(B); return k < lo || k > hi ? A : B; }
      #endif
      void main(){ vec2 q = vUv - .5; float r2 = dot(q, q); vec2 ca = q * r2 * .0035;
        vec3 c = vec3(texture2D(tCol, vUv + ca).r, texture2D(tCol, vUv).g, texture2D(tCol, vUv - ca).b);
        #if AA > 0
        c = smoothEdge(c);
        #endif
        if (bad(c)) { c = vec3(0.); for (int i = 0; i < 4; i++) c += .25 * ok(texture2D(tCol, vUv + vec2(i < 2 ? -3. : 3., (i & 1) == 0 ? -3. : 3.) / uRes).rgb); } // patch the hole from round about
        c += texture2D(tBloom, vUv).rgb * uBloom;
        c *= uExp * mix(1., 1. - smoothstep(.12, .62, r2) * .62, uVig);
        c = tone(c * .82);
        float l = dot(c, vec3(.2126,.7152,.0722));
        c = mix(vec3(l), c, 1.07); c += vec3(-.004, .000, .010) * (1. - l) * (1. - l);          // a breath of blue in the shadows
        c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
        c += (h21(gl_FragCoord.xy + fract(uTime) * 91.7) - .5) * (.012 + .012 * (1. - l));
        gl_FragColor = vec4(c * uFade, 1.); }`, { tCol: { value: null }, tBloom: { value: null }, uExp: { value: 1 }, uFade: { value: 1 }, uBloom: { value: .06 }, uTime: G.uTime, uVig: { value: 1 }, uRes: { value: new THREE.Vector2() } }, { defines: { AA: q.msaa ? 0 : 1 } });
  }

  resize(W, H, dpr) {
    dpr = Math.min(dpr, this.maxSide / Math.max(W, H, 1)); // an old card cannot hold a picture this large: smaller and stretched, not black
    this.renderer.setPixelRatio(1); this.renderer.setSize(Math.round(W * dpr), Math.round(H * dpr), false);
    this.camera.aspect = W / H; this.camera.updateProjectionMatrix();
    this.outW = Math.round(W * dpr); this.outH = Math.round(H * dpr); this.alloc();
  }
  alloc() {
    const w = Math.max(2, Math.round(this.outW * this.scale)), h = Math.max(2, Math.round(this.outH * this.scale));
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    for (const t of this.rts || []) t.dispose();
    const HF = { type: this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false };
    const depth = new THREE.DepthTexture(w, h, THREE.FloatType); depth.minFilter = depth.magFilter = THREE.NearestFilter;
    this.rtS = new THREE.WebGLRenderTarget(w, h, { ...HF, depthBuffer: true, samples: this.q.msaa, depthTexture: depth });
    const hw = w >> 1, hh = h >> 1, mk = (o) => new THREE.WebGLRenderTarget(hw, hh, { ...HF, ...o });
    this.rtA = mk({ type: THREE.UnsignedByteType }); this.rtA2 = mk({ type: THREE.UnsignedByteType });
    this.rtV = mk(); this.rtV2 = mk(); this.rtH = [mk(), mk()]; this.hist = 0; this.histOk = false;
    this.rtC = new THREE.WebGLRenderTarget(w, h, HF);
    this.bl = []; for (let i = 0, a = hw, b = hh; i < 7 && Math.min(a, b) > 8; i++, a >>= 1, b >>= 1) this.bl.push(new THREE.WebGLRenderTarget(a, b, HF));
    this.rts = [this.rtS, this.rtA, this.rtA2, this.rtV, this.rtV2, ...this.rtH, this.rtC, ...this.bl];
    this.vol.uRes.value.set(hw, hh); this.mAO.uniforms.uRes.value.set(hw, hh);
    this.mComb.uniforms.uHalf.value.set(1 / hw, 1 / hh);
  }

  // start building the picture's own shaders, side by side, long before the first picture
  prepare() {
    const r = this.renderer, was = r.getRenderTarget(), jobs = []; for (const [m, rt] of [[this.mAO, this.rtA], [this.mBlurAO, this.rtA], [this.mVol, this.rtV], [this.mBlurV, this.rtV], [this.mAcc, this.rtV], [this.mComb, this.rtC], [this.mDown, this.rtC], [this.mUp, this.rtC], [this.mFinal, null]]) if (m && (rt || m === this.mFinal)) { this.quad.material = m; r.setRenderTarget(rt); jobs.push(r.compileAsync(this.qs, this.qc)); } r.setRenderTarget(was); return Promise.all(jobs).catch((e) => console.warn('[render]', e));
  }

  // another quality while running: the new shaders are built aside first, so nothing waits for them
  async setQuality(q) {
    this.q = q; this.scale = Math.min(this.scale, q.scale); this.alloc(); const jobs = [[this.mAO, { AO_N: q.ao }], [this.mVol, { STEPS: q.steps }], [this.mFinal, { AA: q.msaa ? 0 : 1 }]], T = new THREE.Scene(), made = jobs.map(([m, d]) => { const c = this.mat(m.fragmentShader, m.uniforms, { defines: d }); const o = new THREE.Mesh(this.quad.geometry, c); o.frustumCulled = false; T.add(o); return c; });
    const r = this.renderer, was = r.getRenderTarget(); const last = T.children.pop(); /* the last pass draws to the screen, which is another shader */ r.setRenderTarget(this.rtV); const p = [r.compileAsync(T, this.qc)]; r.setRenderTarget(null); p.push(r.compileAsync(last, this.qc)); r.setRenderTarget(was); await Promise.all(p); for (const [m, d] of jobs) { m.defines = d; m.needsUpdate = true; } this.spare = made; // kept, so their programs are
  }
  pass(m, rt) { this.quad.material = m; this.renderer.setRenderTarget(rt); this.renderer.render(this.qs, this.qc); }

  render(time) {
    const r = this.renderer, cam = this.camera; r.info.reset();
    cam.updateMatrixWorld(); r.autoClear = true; r.setClearColor(0x000000, 1);
    r.setRenderTarget(this.rtS); r.render(this.scene, cam);
    r.shadowMap.enabled = true;
    const D = this.depthU; D.tDepth.value = this.rtS.depthTexture; D.uInvProj.value.copy(cam.projectionMatrixInverse); D.uCamW.value.copy(cam.matrixWorld); D.uCam.value.setFromMatrixPosition(cam.matrixWorld); D.uFar.value = cam.far;
    r.autoClear = false;
    const hw = this.rtA.width, hh = this.rtA.height;
    this.mAO.uniforms.uPx.value = hh * .5 / Math.tan(cam.fov * Math.PI / 360);
    this.pass(this.mAO, this.rtA);
    const bA = this.mBlurAO.uniforms; bA.tIn.value = this.rtA.texture; bA.uDir.value.set(1 / hw, 0); this.pass(this.mBlurAO, this.rtA2); bA.tIn.value = this.rtA2.texture; bA.uDir.value.set(0, 1 / hh); this.pass(this.mBlurAO, this.rtA);
    this.vol.uFrame.value = (this.vol.uFrame.value + 1) % 64;
    this.pass(this.mVol, this.rtV);
    const bV = this.mBlurV.uniforms; bV.tIn.value = this.rtV.texture; bV.uDir.value.set(1 / hw, 0); this.pass(this.mBlurV, this.rtV2); bV.tIn.value = this.rtV2.texture; bV.uDir.value.set(0, 1 / hh); this.pass(this.mBlurV, this.rtV);
    const a = this.mAcc.uniforms, cur = this.rtH[this.hist], prev = this.rtH[1 - this.hist];
    a.tIn.value = this.rtV.texture; a.tPrev.value = prev.texture; a.uKeep.value = this.histOk ? .82 : 0; this.pass(this.mAcc, cur);
    a.uPrevVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.hist = 1 - this.hist; this.histOk = true;
    const c = this.mComb.uniforms; c.tCol.value = this.rtS.texture; c.tAO.value = this.rtA.texture; c.tVol.value = cur.texture; this.pass(this.mComb, this.rtC);
    let src = this.rtC; const d = this.mDown.uniforms;
    this.bl.forEach((t, i) => { d.tIn.value = src.texture; d.uPx.value.set(1 / src.width, 1 / src.height); d.uFirst.value = i ? 0 : 1; this.pass(this.mDown, t); src = t; });
    const u = this.mUp.uniforms;
    for (let i = this.bl.length - 1; i > 0; i--) { const s = this.bl[i]; u.tIn.value = s.texture; u.uPx.value.set(1 / s.width, 1 / s.height); u.uAmt.value = .92; this.pass(this.mUp, this.bl[i - 1]); }
    const f = this.mFinal.uniforms; f.tCol.value = this.rtC.texture; f.tBloom.value = this.bl[0].texture; f.uExp.value = this.exposure; f.uFade.value = this.fade; f.uBloom.value = .034 * this.bloom; f.uVig.value = this.vig; f.uRes.value.set(this.outW, this.outH);
    this.pass(this.mFinal, null);
  }
  cut() { this.histOk = false; }
  setGlows(list) {
    for (let i = 0; i < MAX_GLOW; i++) { const g = list[i], p = this.glow.pos.value[i], c = this.glow.col.value[i]; if (g && g.k > .001) { p.set(g.p.x, g.p.y, g.p.z, g.r); c.set(g.c.r * g.k, g.c.g * g.k, g.c.b * g.k); } else c.set(0, 0, 0); }
  }
}

export const QUALITY = {
  low: { scale: .67, dpr: 1, msaa: 0, ao: 6, steps: 10, dust: 1500, lights: 3, lamp: 1024, proj: 256, fig: 256, star: 1024, whale: 1024 },
  med: { scale: .85, dpr: 1.5, lights: 6, msaa: 2, ao: 10, steps: 20, dust: 6000, lamp: 2048, proj: 1024, fig: 512, star: 1536, whale: 1024 },
  high: { scale: 1, dpr: 2, lights: 6, msaa: 4, ao: 18, steps: 40, dust: 14000, lamp: 2048, proj: 1024, fig: 512, star: 2048, whale: 2048 },
};
