// Plays the sounds of table.js through Web Audio. It knows nothing about the fight (that is game.js) and never throws: without audio in the
// browser every call does nothing. The browser allows sound only after a click or a key: the output is
// made while the game loads (that takes the page 80 ms once) and set going by the first one. Chrome notes that in the console; it means nothing.
//
//   voice -> [ small | fx | boss | warn ] -> world (muffled in slow motion, silent under a cut-in) \
//   voice -> [ cut | ui | music ] ------------------------------------------------------------------> volume -> limiter -> out
import { SOUNDS, levelOf } from './table.js';
import { RECIPES } from './recipes.js';
import { render, measure } from './kit.js';

const FOLDER = new URL('../../assets/audio/', import.meta.url).href, STORE = 'tempo.sound', CHOSEN = 'tempo.sound.use', MOST = 40;   // MOST: voices at once
const db = (v) => 10 ** (v / 20), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const LIMIT = { threshold: -7, ratio: 20 }, MAKEUP = 0.6 * -(LIMIT.threshold - LIMIT.threshold / LIMIT.ratio);   // the browser's compressor adds gain of its own (dB); it is taken off again

/** The end of the chain: a limiter, then a ceiling that nothing passes. Also used by the tests, on an OfflineAudioContext. */
export function createLimiter(ctx, out) {
  const c = ctx.createDynamicsCompressor(), g = ctx.createGain(), s = ctx.createWaveShaper(), n = 4097, curve = new Float32Array(n);
  c.threshold.value = LIMIT.threshold; c.ratio.value = LIMIT.ratio; c.knee.value = 0; c.attack.value = 0.002; c.release.value = 0.12; g.gain.value = db(-MAKEUP) / 2;
  for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * 2, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27)); }   // straight up to 0.7, then bending to 0.97. Its input is halved: room for +6 dB
  s.curve = curve; c.connect(g).connect(s).connect(out); return c;
}

export function createAudio() {
  let ctx = null, broken = false, hidden = false; const bus = {}, live = [], buffers = new Map(), lastPlay = new Map(), turn = new Map(), listeners = new Set();
  let volume = 0.8, muted = false; try { const s = JSON.parse(localStorage.getItem(STORE)); if (s && isFinite(s.volume)) volume = clamp(+s.volume, 0, 1); if (s) muted = !!s.muted; } catch { /* unreadable: defaults */ }
  let chosen = {}; try { const c = JSON.parse(localStorage.getItem(CHOSEN)); if (c && typeof c === 'object') chosen = c; } catch { /* nothing chosen */ }   // event -> take, chosen on the sound board: goes before `use` in table.js
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify({ volume, muted })); } catch { /* lasts until reload */ } };
  const level = () => (muted ? 0 : volume * volume), to = (param, v, tc = 0.02) => param.setTargetAtTime(v, ctx.currentTime, tc);

  const open = () => {
    if (ctx || broken) return; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) { broken = true; return; }
    try {
      ctx = new AC({ latencyHint: 'interactive' }); const G = (dest) => { const g = ctx.createGain(); g.connect(dest); return g; };
      bus.master = G(createLimiter(ctx, ctx.destination)); bus.master.gain.value = level();
      bus.world = G(bus.master); bus.muffle = ctx.createBiquadFilter(); bus.muffle.type = 'lowpass'; bus.muffle.frequency.value = 20000; bus.muffle.Q.value = 0.5; bus.muffle.connect(bus.world);
      for (const n of ['small', 'fx', 'boss', 'warn']) bus[n] = G(bus.muffle); for (const n of ['cut', 'ui', 'music']) bus[n] = G(bus.master);
    } catch (e) { broken = true; ctx = null; console.warn('No sound: the browser would not open an audio output.', e); }
  };
  const wake = () => { open(); if (ctx && !hidden && ctx.state !== 'running') { const p = ctx.resume(); if (p && p.then) p.then(() => { if (ctx.state === 'running' && !api.ready) { api.ready = true; for (const f of api.onReady) f(); } }, () => {}); } else if (ctx && ctx.state === 'running' && !api.ready) { api.ready = true; for (const f of api.onReady) f(); } };
  for (const e of ['pointerdown', 'mousedown', 'keydown']) window.addEventListener(e, wake, true);
  document.addEventListener('visibilitychange', () => { hidden = document.hidden; if (!ctx || !api.ready) return; const p = hidden ? ctx.suspend() : ctx.resume(); if (p && p.catch) p.catch(() => {}); });

  // ---- the sounds as buffers. Each knows the gain that brings it to its event's loudness
  const fit = (buffer, skip = 0) => { const m = measure(buffer); return { buffer, skip, ...m }; };
  const decode = async (id, files) => {
    const list = await Promise.all(files.map(async (f) => { try { const r = await fetch(FOLDER + (f.includes('/') ? f : `${id}/${f}`)); if (!r.ok) return null; return fit(await new OfflineAudioContext(2, 1, 48000).decodeAudioData(await r.arrayBuffer()), (SOUNDS[id].file || {}).skip || 0); } catch { return null; } }));
    return list.filter(Boolean);
  };
  const generate = async (id) => { const r = RECIPES[id], out = []; if (r) for (let v = 0; v < r.vars; v++) out.push(fit(await render(id, r, v))); return out; };
  const using = (id) => { const S = SOUNDS[id], T = S.takes || {}, ok = (n) => n === 'generated' || (typeof n === 'string' && Object.hasOwn(T, n)); return ok(chosen[id]) ? chosen[id] : S.files && S.files.length ? 'files' : ok(S.use) ? S.use : 'generated'; };
  const load = async (id) => {
    const S = SOUNDS[id]; let list = [], name = using(id), from = 'none';
    try { if (name !== 'generated') { const T = name === 'files' ? { kind: 'recorded', files: S.files } : S.takes[name]; list = await decode(id, T.files); from = T.kind; } if (!list.length) { name = 'generated'; list = await generate(id); from = list.length ? 'generated' : 'none'; } } catch (e) { console.warn(`Sound "${id}" could not be made.`, e); }
    buffers.set(id, { list, from, name }); return buffers.get(id);
  };

  const gainOf = (id, b) => db(Math.min(levelOf(id) - b.loud, -1 - b.peak));      // to its loudness, but never so far that the sound alone would clip

  const api = {
    ready: false,                    // the output is open and running
    onReady: [], buffers, bus, log: [],   // log: what was played last, for the tests
    get ctx() { return ctx; }, get live() { return live; }, get volume() { return volume; }, get muted() { return muted; },
    supported: typeof OfflineAudioContext !== 'undefined',
    /** Make every sound. Takes a second or so, spread over many short pieces. onStep(share done, 0 to 1) */
    async prepare(onStep = null) { if (!api.supported) return; const t0 = performance.now(), all = Object.keys(SOUNDS); let n = 0; for (const id of all) { await load(id); if (onStep) onStep(++n / all.length); } open(); api.prepared = Math.round(performance.now() - t0); },
    load, decode, generate, gainOf, wake, using,
    /** Use this take of an event from now on, in this browser: the sound board. null goes back to what table.js says. */
    choose(id, name) { if (name == null || name === (SOUNDS[id].use || 'generated')) delete chosen[id]; else chosen[id] = name; try { localStorage.setItem(CHOSEN, JSON.stringify(chosen)); } catch { /* lasts until reload */ } return load(id); },
    get chosen() { return { ...chosen }; },
    /** For good: the game has stopped. */
    off() { if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {}); },
    setVolume(v) { volume = clamp(v, 0, 1); if (v > 0) muted = false; api._level(); }, setMuted(on) { muted = !!on; api._level(); },
    _level() { save(); if (ctx) to(bus.master.gain, level(), 0.015); for (const f of listeners) f(); },
    onChange(f) { listeners.add(f); return () => listeners.delete(f); },

    /**
     * Play an event. Returns a voice, or null when it does not sound (no audio yet, too soon after the last one, or no room).
     * o: { pan -1..1, gain dB, rate, when (seconds from now), skip (seconds into it), pick (one buffer: the sound board) }
     */
    play(id, o = {}) {
      const S = SOUNDS[id], B = buffers.get(id); if (!S || (!o.pick && !(B && B.list.length)) || !ctx || !api.ready || ctx.state !== 'running') return null;
      try {
        const now = ctx.currentTime, at = now + (o.when || 0); if (!o.pick && at - (lastPlay.get(id) ?? -9) < S.gap) return null;
        const mine = live.filter((v) => v.id === id); if (mine.length >= S.voices) mine[0].stop(0.03);
        if (live.length >= MOST) { const low = live.reduce((a, b) => (b.pri < a.pri ? b : a)); if (low.pri > S.pri) return null; low.stop(0.02); }
        lastPlay.set(id, at); const n = turn.get(id) || 0; turn.set(id, n + 1);
        const b = o.pick || B.list[n % B.list.length], src = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null, r = () => Math.random() * 2 - 1;
        const rate = (o.rate || 1) * (1 + r() * S.vary[0]), gain = gainOf(id, b) * db((o.gain || 0) + r() * S.vary[1]);
        src.buffer = b.buffer; src.loop = !!S.loop; src.playbackRate.value = rate; if (p) p.pan.value = clamp(o.pan || 0, -1, 1);
        if (S.loop) { g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + 0.06); } else if (o.skip > 0.01) { g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + 0.02); } else g.gain.value = gain;
        src.connect(g); if (p) g.connect(p).connect(bus[S.bus]); else g.connect(bus[S.bus]);
        const v = {
          id, pri: S.pri, bus: S.bus, at, len: b.buffer.duration - b.skip, ended: false, _pos: o.skip || 0, _t: at, _rate: rate, base: rate,
          get pos() { return v._pos + Math.max(0, ctx.currentTime - v._t) * v._rate; },
          setRate(x) { x = clamp(x, 0.05, 4); if (Math.abs(x - v._rate) < 0.004) return; v._pos = v.pos; v._t = Math.max(v._t, ctx.currentTime); v._rate = x; src.playbackRate.setValueAtTime(x, ctx.currentTime); },
          setPan(x) { if (p) to(p.pan, clamp(x, -1, 1), 0.03); },
          stop(fade = 0.04) { if (v.ended) return; v.ended = true; const i = live.indexOf(v); if (i >= 0) live.splice(i, 1); try { const t = ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, fade / 3); src.stop(t + fade + 0.01); } catch { /* it had ended */ } },
        };
        src.onended = () => { v.ended = true; const i = live.indexOf(v); if (i >= 0) live.splice(i, 1); src.disconnect(); g.disconnect(); if (p) p.disconnect(); };
        if (S.loop) src.start(at, (o.skip || 0) % b.buffer.duration); else src.start(at, b.skip + (o.skip || 0)); live.push(v);
        if (S.dip) { const d = bus.small.gain; d.cancelScheduledValues(at); d.setTargetAtTime(db(-S.dip), at, 0.004); d.setTargetAtTime(1, at + 0.16, 0.09); }
        api.log.push({ id, at: performance.now() + (o.when || 0) * 1000, rate }); if (api.log.length > 400) api.log.shift(); return v;
      } catch (e) { console.warn(`Sound "${id}" did not play.`, e); return null; }
    },
    /** End everything on these buses (all of the fight's, by default). */
    stop(fade = 0.05, buses = ['small', 'fx', 'boss', 'warn']) { for (const v of [...live]) if (buses.includes(v.bus)) v.stop(fade); },
    /** How much of the fight is heard, 0 to 1, reached in so many seconds. The music goes down with it, or keeps playing with music = false. */
    duck(amount, seconds = 0.03, music = true) { if (ctx) for (const b of music ? [bus.world, bus.music] : [bus.world]) { b.gain.cancelScheduledValues(ctx.currentTime); to(b.gain, amount, seconds / 3); } api.ducked = amount; }, ducked: 1,
    /** Slow motion: the fight's sounds as if under water. scale 1 = clear. */
    muffle(scale) { const f = scale > 0.95 ? 20000 : 500 + 6000 * scale * scale; if (!ctx || Math.abs(f - (api._f || 0)) < 50) return; api._f = f; to(bus.muffle.frequency, f, 0.04); },
  };
  return api;
}
