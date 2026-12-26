// The title picture, alive. Runs in a worker of its own, so it keeps moving while the game is being loaded on the page's thread;
// js/ui.js runs it on the page where a worker cannot draw. The pictures in ui/ are photographs of the game itself (ui/scratch/plates.cjs takes them):
// the same view with the robot's lamp empty and full, the steps between, and the turns of its head. This mixes them and adds air.
// Messages in: { canvas, base, size, focus, calm } to begin, then any of { size, focus, fill 0..1, look -1..1, at [x, y], out: true, stop: true }. Out: 'shown', 'none'.
(() => {
  const CROP = [667 / 2560, 780 / 1440, 560 / 2560, 567 / 1440], LEVELS = 6, COLS = 5, ROWS = 3, LOOKS = COLS * ROWS;
  const NOISE = `float h1(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + 1.), f.x), f.y); }
    float fb(vec2 p){ return vn(p) * .55 + vn(p * 2.1 + 7.) * .3 + vn(p * 4.3 + 3.) * .15; }`;
  // where the lights stand in the picture, x and y from the top left, and how the picture lies in the window
  const COMMON = `precision highp float; uniform vec4 uView; uniform float uT, uFill, uOut, uFlick; uniform vec2 uAt; const vec2 LAMP = vec2(.114, .51), BOT = vec2(.360, .725); const float ASP = 16. / 9.;`;
  const VS = `#version 300 es\nout vec2 v; void main(){ vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1); v = vec2(p.x * 2., 1. - p.y * 2.); gl_Position = vec4(p * 4. - 1., 0., 1.); }`;
  const FS = `#version 300 es\n${COMMON}\nin vec2 v; out vec4 o; uniform sampler2D tA, tB, tF, tL, tD; uniform vec4 uCrop; uniform float uLook, uTurn, uHasF; ${NOISE}
    vec3 cell(sampler2D t, vec2 q, float i, vec2 n){ vec2 px = .75 / vec2(textureSize(t, 0)); vec2 a = vec2(mod(i, n.x), floor(i / n.x)); return texture(t, clamp((q + a) / n, a / n + px, (a + 1.) / n - px)).rgb; }
    void main(){
      vec2 uv = uView.xy + v * uView.zw; uv = .5 + (uv - .5) * .984; vec3 c;
      {
        float d = texture(tD, uv).r; uv += (d - .22) * uAt * .008; float k = smoothstep(0., .9, uFill), br = uFlick; vec3 A = texture(tA, uv).rgb, B = texture(tB, uv).rgb; c = mix(A, B, k);
        vec2 q = (uv - uCrop.xy) / uCrop.zw, e = smoothstep(vec2(0.), vec2(.07), q) * smoothstep(vec2(1.), vec2(.93), q); float m = e.x * e.y * uHasF;
        if (m > 0.) { float f = clamp(uFill, 0., 1.) * ${LEVELS - 1}., i = min(floor(f), ${LEVELS - 2}.); vec3 F = mix(cell(tF, q, i, vec2(${LEVELS}., 1.)), cell(tF, q, i + 1., vec2(${LEVELS}., 1.)), f - i);
          if (uTurn > 0.) { float g = clamp(uLook * .5 + .5, 0., 1.) * ${LOOKS - 1}., j = min(floor(g), ${LOOKS - 2}.); F = mix(F, mix(cell(tL, q, j, vec2(${COLS}., ${ROWS}.)), cell(tL, q, j + 1., vec2(${COLS}., ${ROWS}.)), smoothstep(.2, .8, g - j)), uTurn); } c = mix(c, F, m); }
        c += max(vec3(0.), B - A) * k * br * .9; vec2 s = vec2(ASP, 1.); float l0 = length((uv - LAMP) * s), l1 = length((uv - BOT) * s);
        c *= 1. + .05 * br * exp(-l0 * 5.); float far = smoothstep(.40, .10, d), air = fb(vec2(uv.x * 5. - uT * .035, uv.y * 7. + uT * .02)); // the air near a light has something in it
        c += vec3(1., .62, .30) * (air - .32) * (.10 * exp(-l0 * 3.4) + .13 * k * exp(-l1 * 3.6)) * (.45 + .55 * far);
      }
      c = mix(c, vec3(dot(c, vec3(.3, .5, .2))) * vec3(.5, .6, .9), .4 * (1. - uOut)) * uOut; o = vec4(c + (h1(gl_FragCoord.xy + fract(uT) * 61.) - .5) / 255., 1.); }`;
  // motes. In the hall they drift through the light and go behind things
  const PV = `#version 300 es\n${COMMON}\nuniform sampler2D tD; uniform vec2 uRes; out float vA; out float vS; ${NOISE}
    float hu(uint x){ x = x * 747796405u + 2891336453u; x = ((x >> ((x >> 28u) + 4u)) ^ x) * 277803737u; return float(((x >> 22u) ^ x) & 65535u) / 65535.; }
    void main(){ float i = float(gl_VertexID); uint n = uint(gl_VertexID) * 4u; float a = hu(n), b = hu(n + 1u), c = hu(n + 2u), e = hu(n + 3u); vec2 p; float big;
      { float z = mix(.12, .62, a * a); p = vec2(fract(b + uT * .0035 * (.4 + c) + .012 * sin(uT * .23 + i)), fract(c - uT * .0028 * (.3 + b) + .016 * sin(uT * .31 + i * 2.))); p.x = p.x * 1.1 - .05; if (z < texture(tD, p).g) z = -1.;
        vec2 s = vec2(ASP, 1.); float l0 = length((p - LAMP) * s), l1 = length((p - BOT) * s), k = smoothstep(0., .9, uFill); vA = (.9 * exp(-l0 * 5.5) + 1.1 * k * exp(-l1 * 5.) + .018) * (.55 + .45 * sin(uT * (.5 + a) + i * 3.)) * (z < 0. ? 0. : 1.); big = .5 + z * 3.; vA /= max(1., big * .75); p += (z - .22) * uAt * .008; }
      vec2 q = (.5 + (p - .5) / .984 - uView.xy) / uView.zw; gl_Position = vec4(q.x * 2. - 1., 1. - q.y * 2., 0., 1.); gl_PointSize = max(1.5, big * uRes.y / 380.); vS = gl_PointSize; vA *= uOut; }`;
  const PF = `#version 300 es\nprecision mediump float; in float vA; in float vS; out vec4 o; void main(){ vec2 p = gl_PointCoord * 2. - 1.; float r = dot(p, p); if (r > 1. || vA < .004) discard; o = vec4(vec3(1., .74, .44) * vA * mix(1., 1. - r, .8), 1.); }`;

  function begin(m, say) {
    const cv = m.canvas, gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false }); if (!gl) { say('none'); return null; }
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }, par = gl.getExtension('KHR_parallel_shader_compile');
    const prog = (v, f) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); return { p, u: null }; };
    // Asked for anything before the driver is done, the graphics process stands still, and the game, which is loading at this moment, with it: up to a second. So look first whether it is
    const built = (Q) => { if (Q.u) return true; if (par && !gl.isContextLost() && !gl.getProgramParameter(Q.p, par.COMPLETION_STATUS_KHR)) return false; if (!gl.getProgramParameter(Q.p, gl.LINK_STATUS) && !gl.isContextLost()) console.warn('[title]', gl.getProgramInfoLog(Q.p), ...gl.getAttachedShaders(Q.p).map((s) => gl.getShaderInfoLog(s))); Q.u = {}; const n = gl.getProgramParameter(Q.p, gl.ACTIVE_UNIFORMS) || 0; for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(Q.p, i); Q.u[a.name] = gl.getUniformLocation(Q.p, a.name); } return true; };
    const P = prog(VS, FS), D = prog(PV, PF), tex = {}; gl.bindVertexArray(gl.createVertexArray()); let dead = false;
    const blank = (n) => { const t = tex[n] = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255])); }; for (const n of ['A', 'B', 'F', 'L', 'D']) blank(n);
    const get = async (n, f) => { const r = await fetch(m.base + f); if (!r.ok) throw new Error(f); const b = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); if (dead) return; const t = tex[n]; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, b); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); b.close(); have[n] = true; };
    const have = {}, S = { fill: 0, want: 0, look: 0, lookT: 0, turn: 0, at: [0, 0], atT: [0, 0], out: 1, outT: 1, heard: -9, size: m.size, focus: m.focus || [.08, .8] };
    const title = () => { if (!S.asked) { S.asked = true; Promise.all([get('A', 'title-0.webp'), get('B', 'title-1.webp'), get('D', 'title-depth.png')]).then(() => get('F', 'title-fill.webp')).then(() => get('L', 'title-look.webp')).catch(() => { if (!have.B) say('none'); }); } };
    const fit = () => { const [w, h] = S.size, k = Math.min(1, 2048 / w); cv.width = Math.max(2, Math.round(w * k)); cv.height = Math.max(2, Math.round(h * k)); }; fit(); title();
    const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), next = self.requestAnimationFrame ? (f) => self.requestAnimationFrame(f) : (f) => setTimeout(() => f(performance.now()), 16); let last = 0, T = 0, told = false;
    const draw = (now) => {
      if (dead) return; next(draw); const dt = Math.min(.1, last ? (now - last) / 1000 : .016); last = now; T += dt * (m.calm ? .25 : 1); if (!(have.A && have.B && have.D) || !built(P) || !built(D)) return;
      // light runs in at its own pace: never past what has really been loaded, and never faster than it can be seen
      S.fill = S.fill < S.want ? Math.min(S.want, S.fill + Math.max(.10, (S.want - S.fill) * 1.6) * dt) : damp(S.fill, S.want, 3, dt); if (S.outT < 1) S.want = 0; S.out = S.outT < S.out ? Math.max(S.outT, S.out - dt / 1.2) : damp(S.out, S.outT, 3, dt);
      if (T - S.heard > 6) S.lookT = [-.62, 0, .5, 0, 0][Math.floor(T / 3.3) % 5]; const steps = LOOKS - 1, goal = Math.round((S.lookT * .5 + .5) * steps) / steps * 2 - 1; S.look = damp(S.look, S.turn > .5 ? goal : 0, 5, dt); if (Math.abs(S.look - goal) < .004) S.look = goal; S.turn = damp(S.turn, have.L && S.fill > .985 && S.outT === 1 ? 1 : 0, 4, dt); if (S.turn < .002) S.turn = 0; for (const i of [0, 1]) S.at[i] = damp(S.at[i], m.calm ? 0 : S.atT[i], 1.8, dt);
      const drift = m.calm ? 0 : 1, at = [S.at[0] + Math.sin(T * .17) * .5 * drift, S.at[1] * .6 + Math.sin(T * .13 + 1) * .3 * drift], fl = m.calm ? 0 : .10 * Math.sin(T * 1.25) + .035 * Math.sin(T * 7.3) * Math.sin(T * 2.9) - .02;
      const W = cv.width, H = cv.height, a = 16 / 9, s = W / H, w = Math.min(1, s / a), h = Math.min(1, a / s), view = [(1 - w) * S.focus[0], (1 - h) * S.focus[1], w, h];
      gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); const set = (Q) => { gl.useProgram(Q.p); const u = Q.u; gl.uniform4f(u.uView, ...view); gl.uniform1f(u.uT, T); gl.uniform1f(u.uFill, S.fill); gl.uniform1f(u.uOut, S.out * S.out * (3 - 2 * S.out)); gl.uniform2f(u.uAt, ...at); if (u.uFlick) gl.uniform1f(u.uFlick, fl); if (u.uRes) gl.uniform2f(u.uRes, W, H); }, bind = (u, n, i) => { if (!u) return; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[n]); gl.uniform1i(u, i); };
      set(P); const u = P.u; bind(u.tA, 'A', 0); bind(u.tB, 'B', 1); bind(u.tF, 'F', 2); bind(u.tL, 'L', 3); bind(u.tD, 'D', 4); gl.uniform4f(u.uCrop, ...CROP); gl.uniform1f(u.uLook, S.look); gl.uniform1f(u.uTurn, S.turn); gl.uniform1f(u.uHasF, have.F ? 1 : 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
      set(D); bind(D.u.tD, 'D', 4); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArrays(gl.POINTS, 0, 420); if (!told) { told = true; say('shown'); }
    }; next(draw);
    return (o) => { if (o.stop) { dead = true; const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); return; } if (o.size) { S.size = o.size; fit(); } if (o.focus) S.focus = o.focus; if (o.fill !== undefined) S.want = o.fill; if (o.look !== undefined) S.heard = T, S.lookT = Math.max(-1, Math.min(1, o.look)); if (o.at) S.atT = o.at; if (o.out) S.outT = 0; };
  }
  if (typeof document === 'undefined') { let f = null; self.onmessage = (e) => { if (e.data.canvas) f = begin(e.data, (m) => self.postMessage(m)); else if (f) f(e.data); }; } else self.titlePicture = begin;
})();
