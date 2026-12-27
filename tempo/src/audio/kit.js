// The workbench the generated sounds are built on: a handful of layers (tones, filtered noise, struck metal, booms, showers of shards)
// on an OfflineAudioContext. recipes.js puts them together; render() turns one recipe into an AudioBuffer. Everything is seeded, so a
// sound is the same on every load.
export const RATE = 48000;
const FLOOR = 1e-4, TAU = Math.PI * 2;

export function seeded(text, n = 0) { let h = 2166136261 ^ n * 7919; for (const c of text) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } h >>>= 0; return () => { h = (h + 0x6d2b79f5) >>> 0; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// An automation as points [[time, value], ...]. It rises in a straight line and falls exponentially, which is what most things that are
// struck or thrown do; 'x' as a point's third entry makes a rise exponential too (a swell), 'l' makes a fall straight.
function curve(param, pts, min = FLOOR) {
  if (typeof pts === 'number') { param.setValueAtTime(pts, 0); return; }
  let [t0, v0] = pts[0]; t0 = Math.max(0, t0); param.setValueAtTime(Math.max(min, v0), 0); param.setValueAtTime(Math.max(min, v0), t0);
  for (let i = 1; i < pts.length; i++) {
    const [t, v, how] = pts[i], T = Math.max(t0 + 1e-4, t);
    if (how === 'x' || (v < v0 && how !== 'l')) param.exponentialRampToValueAtTime(Math.max(min, v), T); else param.linearRampToValueAtTime(Math.max(min, v), T);
    t0 = T; v0 = v;
  }
}

const noises = new Map();   // seconds of noise, made once: white, and brown for low rumble
function noiseData(brown) {
  if (noises.has(brown)) return noises.get(brown);
  const n = RATE * 4, d = new Float32Array(n), r = seeded('noise', brown ? 2 : 1); let b = 0;
  for (let i = 0; i < n; i++) { const w = r() * 2 - 1; if (brown) { b = (b + 0.02 * w) / 1.02; d[i] = b * 3.5; } else d[i] = w; }
  noises.set(brown, d); return d;
}
const shapes = new Map();
function tanhCurve(drive) { if (!shapes.has(drive)) { const c = new Float32Array(2049), n = Math.tanh(drive); for (let i = 0; i < 2049; i++) c[i] = Math.tanh((i / 1024 - 1) * drive) / n; shapes.set(drive, c); } return shapes.get(drive); }

export function createKit(ctx, out, rand, variant) {
  const buffers = new Map(), r = (a, b) => a + (b - a) * rand();
  const noiseBuffer = (brown) => { if (!buffers.has(brown)) { const d = noiseData(brown), b = ctx.createBuffer(1, d.length, RATE); b.copyToChannel(d, 0); buffers.set(brown, b); } return buffers.get(brown); };
  const amp = (a, to, pan = 0) => { const g = ctx.createGain(); g.gain.value = 0; curve(g.gain, a); if (pan && out.channelCountHint === 2) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p).connect(to); } else g.connect(to); return g; };
  const last = (a) => (typeof a === 'number' ? ctx.length / RATE : a[a.length - 1][0] + 0.02), first = (a) => (typeof a === 'number' ? 0 : Math.max(0, a[0][0]));

  const k = {
    ctx, out, r, v: variant, pick: (list) => list[Math.floor(rand() * list.length)],
    /** A place to send layers to: driven into saturation (drive 1 is nearly clean, 6 is hard), at gain g. */
    drive(drive, g = 1, to = out) { const i = ctx.createGain(), s = ctx.createWaveShaper(), o = ctx.createGain(); s.curve = tanhCurve(drive); s.oversample = '2x'; o.gain.value = g; i.connect(s).connect(o).connect(to); return i; },
    /** A filter to send layers through. f: number or points. */
    filter(type, f, q = 0.7, to = out) { const n = ctx.createBiquadFilter(); n.type = type; n.Q.value = q; curve(n.frequency, f, 10); n.connect(to); return n; },
    /** A room: a send whose tail is dark noise. seconds: its length; tone: Hz above which it is dull. */
    room(seconds = 0.8, wet = 0.25, tone = 3500, to = out) {
      const n = Math.floor(seconds * RATE), ch = out.channelCountHint, b = ctx.createBuffer(ch, n, RATE); const a = 1 - Math.exp(-TAU * tone / RATE);
      for (let c = 0; c < ch; c++) { const d = b.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const u = i / n; y += ((rand() * 2 - 1) - y) * a * (1 - 0.7 * u); d[i] = y * Math.exp(-6.2 * u) * Math.min(1, i / 180); } }
      const s = ctx.createGain(), v = ctx.createConvolver(), g = ctx.createGain(); v.buffer = b; g.gain.value = wet; s.connect(v).connect(g).connect(to); s.connect(to); return s;      // dry and wet
    },
    tone({ type = 'sine', f, a, to = out, detune = 0, pan = 0 }) { const o = ctx.createOscillator(); o.type = type; o.detune.value = detune; curve(o.frequency, f, 1); o.connect(amp(a, to, pan)); o.start(first(a)); o.stop(last(a)); return o; },
    /** Frequency modulation: a voice with a body. ratio: modulator to carrier; index: how rough, number or points. */
    fm({ f, ratio = 1, index = 2, a, to = out, type = 'sine', pan = 0 }) {
      const c = ctx.createOscillator(), m = ctx.createOscillator(), d = ctx.createGain(), pts = typeof f === 'number' ? [[0, f]] : f; c.type = type; curve(c.frequency, pts, 1); curve(m.frequency, pts.map(([t, v, h]) => [t, v * ratio, h]), 1);
      const top = Math.max(...pts.map((p) => p[1])); curve(d.gain, typeof index === 'number' ? index * top * ratio : index.map(([t, v, h]) => [t, v * top * ratio, h])); m.connect(d).connect(c.frequency); c.connect(amp(a, to, pan)); for (const o of [c, m]) { o.start(first(a)); o.stop(last(a)); }
    },
    noise({ type = 'bandpass', f, q = 1, a, to = out, brown = false, pan = 0 }) { const s = ctx.createBufferSource(), n = ctx.createBiquadFilter(); s.buffer = noiseBuffer(brown); s.loop = true; n.type = type; n.Q.value = q; curve(n.frequency, f, 10); s.connect(n).connect(amp(a, to, pan)); s.start(first(a), rand() * 3.5); s.stop(last(a)); return n; },

    // ---- the layers most sounds are made of
    /** The very front of a hit: a few milliseconds of everything. */
    crack({ t = 0, f = 3000, dec = 0.02, g = 1, to = out }) { k.noise({ type: 'highpass', f: f * 0.5, q: 0.5, a: [[t, 0], [t + 0.0008, g], [t + dec, 0]], to }); k.noise({ f, q: 1.2, a: [[t, 0], [t + 0.001, g * 0.8], [t + dec * 2, 0]], to }); },
    /** Weight: a tone that falls as it is struck. */
    boom({ t = 0, f0 = 160, f1 = 48, drop = 0.07, dec = 0.4, g = 1, to = out }) { k.tone({ f: [[t, f0], [t + drop, f1 * 1.15], [t + dec, f1]], a: [[t, 0], [t + 0.003, g], [t + dec, 0]], to }); },
    /** Struck metal or glass: partials that do not line up, the high ones dying first. */
    bell({ t = 0, f = 800, partials = [1, 1.51, 2.21, 2.98, 4.07], dec = 0.6, g = 1, to = out, bright = 0.7, spread = 0 }) { partials.forEach((p, i) => k.tone({ f: f * p * (1 + r(-0.004, 0.004)), a: [[t, 0], [t + 0.0015, g * bright ** i / Math.sqrt(partials.length)], [t + dec / (1 + i * 0.55), 0]], to, pan: spread * r(-1, 1) })); },
    /** Something going past: air whose pitch climbs to the middle and falls away. at: its loudest moment. */
    whoosh({ at = 0.09, up = 0.08, down = 0.14, f = [500, 1900, 600], q = 1.1, g = 1, low = 0.6, edge = 0.35, to = out, pan = [0, 0] }) {
      const a = (s) => [[at - up, 0.002], [at, g * s, 'x'], [at + down, 0]], pts = (m) => [[at - up, f[0] * m], [at, f[1] * m, 'x'], [at + down, f[2] * m]];
      k.noise({ f: pts(1), q, a: a(1), to, pan: pan[0] }); if (edge) k.noise({ f: pts(2.3), q: q * 2.4, a: a(edge), to, pan: pan[1] }); if (low) k.noise({ type: 'lowpass', f: pts(0.42), q: 0.8, a: a(low), to });
    },
    /** A shower of shards: many short ticks and pings. dens(u): how they crowd, 0 to 1 along the way (u ** 0.5 crowds them at the end, u ** 2 at the start). */
    shards({ t0 = 0, t1 = 0.5, n = 24, f = [1800, 6500], dec = [0.02, 0.09], g = 0.3, dens = (u) => u * u, level = () => 1, to = out, wide = 0.7 }) {
      for (let i = 0; i < n; i++) { const u = dens((i + rand()) / n), t = t0 + (t1 - t0) * u, F = f[0] * (f[1] / f[0]) ** rand(), d = r(dec[0], dec[1]), G = g * r(0.35, 1) * level(u), p = r(-wide, wide); k.tone({ type: 'triangle', f: F, a: [[t, 0], [t + 0.0012, G], [t + d, 0]], to, pan: p }); if (i % 2) k.tone({ f: F * r(1.4, 1.75), a: [[t, 0], [t + 0.001, G * 0.6], [t + d * 0.6, 0]], to, pan: p }); }
    },
    /** The boss's voice: a brass machine drawing breath. */
    horn({ t0 = 0, t1 = 1, f0 = 55, f1 = 82, g = 1, rough = 3, cut = [200, 1600], to = out, end = 0.04 }) {
      const lp = k.filter('lowpass', [[t0, cut[0]], [t1, cut[1], 'x']], 1.2, to), a = [[t0, 0.003], [t0 + (t1 - t0) * 0.35, g * 0.3, 'x'], [t1 - end, g, 'x'], [t1, 0]];
      for (const [m, s] of [[1, 1], [1.006, 0.7], [2.01, 0.35]]) k.fm({ f: [[t0, f0 * m], [t1, f1 * m, 'x']], ratio: 1.003, index: [[t0, 0.5], [t1, rough, 'x']], a: a.map(([t, v, h]) => [t, v * s, h]), to: lp });
    },
    rumble({ t0 = 0, a, f = 120, to = out, g = 1 }) { k.noise({ type: 'lowpass', f, q: 0.6, brown: true, a: a.map(([t, v, h]) => [t0 + t, v * g, h]), to }); },
  };
  return k;
}

// The end of a loop is laid over its beginning, so that it goes round without a seam. The buffer comes out `over` seconds shorter.
export function seamless(buffer, over) {
  const n = Math.floor(over * RATE), len = buffer.length - n, out = new AudioBuffer({ numberOfChannels: buffer.numberOfChannels, length: len, sampleRate: buffer.sampleRate });
  for (let c = 0; c < buffer.numberOfChannels; c++) { const s = buffer.getChannelData(c), d = out.getChannelData(c); d.set(s.subarray(0, len)); for (let i = 0; i < n; i++) { const u = i / n * Math.PI / 2; d[i] = s[i] * Math.sin(u) + s[len + i] * Math.cos(u); } }
  return out;
}

/** One recipe { len, ch, loop, make(k) } as an AudioBuffer. */
export async function render(id, recipe, variant = 0) {
  const over = recipe.loop ? 0.5 : 0, ch = recipe.ch || 1, ctx = new OfflineAudioContext(ch, Math.ceil((recipe.len + over) * RATE), RATE);
  const out = ctx.createGain(); out.channelCountHint = ch; out.connect(ctx.destination);
  if (!recipe.loop) { const t = recipe.len; out.gain.setValueAtTime(1, 0); out.gain.setValueAtTime(1, Math.max(0, t - 0.012)); out.gain.linearRampToValueAtTime(0, t - 0.0005); }     // never a click at the end
  recipe.make(createKit(ctx, out, seeded(id, variant), variant));
  const b = await ctx.startRendering(); return recipe.loop ? seamless(b, over) : b;
}

// ---- how loud: the K-weighting of ITU-R BS.1770 at 48 kHz, taken over a window short enough for a blow (0.1 s; the standard's is 0.4 s)
const K1 = [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585], K2 = [1, -2, 1, -1.99004745483398, 0.99007225036621];
/** { peak, loud } in dB. loud: the loudest tenth of a second. low: how much of the energy is under 120 Hz, 0 to 1. */
export function measure(buffer) {
  const N = buffer.length, W = Math.floor(0.1 * buffer.sampleRate), H = W >> 2, blocks = new Float64Array(Math.ceil(N / H) + 1); let peak = 0, low = 0, all = 0; const a = 1 - Math.exp(-TAU * 120 / buffer.sampleRate);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const d = buffer.getChannelData(c); let x1 = 0, x2 = 0, y1 = 0, y2 = 0, u1 = 0, u2 = 0, v1 = 0, v2 = 0, l1 = 0, l2 = 0;
    for (let i = 0; i < N; i++) {
      const x = d[i], m = Math.abs(x); if (m > peak) peak = m; l1 += (x - l1) * a; l2 += (l1 - l2) * a; low += l2 * l2; all += x * x;
      const y = K1[0] * x + K1[1] * x1 + K1[2] * x2 - K1[3] * y1 - K1[4] * y2; x2 = x1; x1 = x; y2 = y1; y1 = y;
      const v = K2[0] * y + K2[1] * u1 + K2[2] * u2 - K2[3] * v1 - K2[4] * v2; u2 = u1; u1 = y; v2 = v1; v1 = v; blocks[(i / H) | 0] += v * v;
    }
  }
  let best = 0; for (let i = 0; i < blocks.length; i++) { const s = blocks[i] + (blocks[i + 1] || 0) + (blocks[i + 2] || 0) + (blocks[i + 3] || 0); if (s > best) best = s; }
  return { peak: 20 * Math.log10(peak || 1e-9), loud: -0.691 + 10 * Math.log10(best / W || 1e-12), low: all ? low / all : 0 };
}
