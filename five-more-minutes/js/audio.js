// Music and sound effects on Web Audio. No dependencies. Nothing in here ever throws into the game: without sound, or without the files, every call is simply silent.
//
//   const audio = createAudio({ base: './assets/' });
//   await audio.unlock();                       from a tap or a key press; harmless to call again
//   audio.load(['midway', 'love']);             ahead of time; music() loads by itself what is missing
//   audio.music('start', { then: 'midway' });   the pickup, and the ride exactly on its first beat
//   audio.music('love');                        old cue out, new cue in, its first downbeat on the old cue's next bar line
//   audio.sfx('ticket', { rate: 1 + streak * .02, pan: -.3, gain: 1 });
//   audio.beat()                                { beat, bar, phase, bpm, inBar, toNext } of what is heard now, or null
//
// The iPhone's silent mode mutes Web Audio, though not a video or a song. createAudio({ silentSwitch: 'ignore' }) makes the game count as a song: it asks for a playback session, and keeps a silent <audio> going
// beside it for the versions that do not know the question. That stops other apps' sound, so with music and effects both off the session is given back. 'respect': silent mode mutes the game, and a podcast goes on.

const LOOPS_HELD = 2;          // decoded music takes about 28 MB a cue
const VOICES = 16;             // sound effects at once

export function createAudio({ base = './assets/', silentSwitch = 'respect', music: mv = .8, sfx: sv = .9 } = {}) {
  let ctx = null, out, musicBus, duckBus, sfxBus, listo = false, paused = false, hidden = false, unlocked = false, wantRate = 1;
  let man = null, fx = null, fxBuf = null, fxShift = 0, fxExt = '', manP = null, fxP = null;
  const bytes = new Map(), bufs = new Map(), jobs = new Map(), voices = [], last = {}, waiters = [], failed = new Map();
  let cur = null, token = 0;                       // cur: the cue that is playing (or held by pause)
  const fading = new Set(), decoding = new Set(); let want = null;
  const quiet = f => (...a) => { try { const r = f(...a); return r && r.catch ? r.catch(() => {}) : r; } catch (e) { return undefined; } };
  const ios = (() => { try { const n = navigator; return /iP(hone|ad|od)/.test(n.userAgent) || (/Mac/.test(n.platform || '') && n.maxTouchPoints > 1); } catch (e) { return false; } })();
  let hush = null, meter = null;
  /** From a touch, and whenever the volume or the page's visibility changes. */
  const session = quiet(() => {
    const loud = silentSwitch === 'ignore' && mv + sv > 0; try { if (navigator.audioSession) navigator.audioSession.type = loud ? 'playback' : 'ambient'; } catch (e) { /* not everywhere */ }
    if (!ios || !unlocked) return; if (!loud || hidden) { if (hush) hush.pause(); return; }
    if (!hush) {          // half a second of nothing, 44.1 kHz stereo: a poorer file would lower the quality of everything else
      const n = 22050 * 4, d = new DataView(new ArrayBuffer(44 + n)), text = (at, s) => [...s].forEach((c, i) => d.setUint8(at + i, c.charCodeAt(0)));
      text(0, 'RIFF'); d.setUint32(4, 36 + n, true); text(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 2, true); d.setUint32(24, 44100, true); d.setUint32(28, 176400, true); d.setUint16(32, 4, true); d.setUint16(34, 16, true); text(36, 'data'); d.setUint32(40, n, true);
      hush = document.createElement('audio'); hush.loop = true; hush.preload = 'auto'; hush.disableRemotePlayback = true; hush.setAttribute('playsinline', ''); hush.src = URL.createObjectURL(new Blob([d.buffer], { type: 'audio/wav' }));
    }
    if (hush.paused) return hush.play();
  });
  const url = p => base.replace(/\/?$/, '/') + p;

  // ---- the graph
  function ensure() {
    if (ctx) return ctx;
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return null;
    session();          // before the context: it is made for the session of the moment
    ctx = new AC({ latencyHint: 'interactive' });
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -5; lim.knee.value = 4; lim.ratio.value = 12; lim.attack.value = .003; lim.release.value = .14;          // music and effects together may pass full scale
    out = ctx.createGain(); out.connect(lim); lim.connect(ctx.destination);
    duckBus = ctx.createGain(); duckBus.connect(out); musicBus = ctx.createGain(); musicBus.gain.value = mv * mv; musicBus.connect(duckBus); sfxBus = ctx.createGain(); sfxBus.gain.value = sv * sv; sfxBus.connect(out);
    return ctx;
  }
  // iOS stops the context for a phone call, for Siri, and in the background ("interrupted"); it may only come back on a touch
  const wake = quiet(() => { if (ctx && unlocked && !hidden && ctx.state !== 'running' && ctx.state !== 'closed') return ctx.resume(); });
  function listen() {
    if (listo || typeof document === 'undefined') return; listo = true;
    const vis = quiet(() => { hidden = document.visibilityState === 'hidden'; if (!ctx) return; session(); if (hidden) return ctx.suspend(); return wake(); });
    document.addEventListener('visibilitychange', vis); addEventListener('pageshow', vis); addEventListener('focus', wake);
    for (const e of ['pointerdown', 'pointerup', 'touchend', 'keydown']) addEventListener(e, () => { session(); wake(); }, { passive: true, capture: true });
    ctx.addEventListener && ctx.addEventListener('statechange', () => { if (ctx.state !== 'running') setTimeout(wake, 250); });
  }

  // ---- files
  const ext = (() => { if (ios) /* Safari has claimed Opus before it could decode it */ return ['file', 'opus']; try { const a = document.createElement('audio'); return a.canPlayType('audio/ogg; codecs="opus"') ? ['opus', 'file'] : ['file', 'opus']; } catch (e) { return ['file', 'opus']; } })();
  const json = async p => { const r = await fetch(url(p)); if (!r.ok) throw new Error(p); return r.json(); };
  const manifest = () => manP || (manP = json('music/music.json').then(m => (man = m), e => { manP = null; throw e; }));
  async function decode(dir, o) {          // -> { buf, kind }; the second format if the first cannot be had or read
    let err;
    for (const k of ext) {
      if (!o[k] || failed.get(dir + o[k]) > 2) continue;
      const key = dir + o[k];
      try {
        let b = bytes.get(key); if (!b) { const r = await fetch(url(key)); if (!r.ok) throw new Error(key); b = await r.arrayBuffer(); bytes.set(key, b); }
        const buf = await new Promise((ok, no) => { const p = ctx.decodeAudioData(b.slice(0), ok, no); if (p && p.then) p.then(ok, no); }); return { buf, kind: k };
      } catch (e) { err = e; bytes.delete(key); failed.set(key, (failed.get(key) || 0) + 1); }
    }
    throw err || new Error('no file');
  }
  const loadFx = () => fxP || (fxP = (async () => {
    if (!ensure()) return; const j = await json('sfx/sfx.json'); const { buf, kind } = await decode('sfx/', j);
    const d = buf.getChannelData(0), n = Math.min(d.length, Math.round(.22 * buf.sampleRate)); let top = 0, at = 0; for (let i = 0; i < n; i++) if (Math.abs(d[i]) > top) { top = Math.abs(d[i]); at = i; } let i0 = at; while (i0 > 0 && Math.abs(d[i0 - 1]) > top * .5) i0--;
    fxShift = top > .2 ? Math.max(0, i0 / buf.sampleRate - j.sync) : 0; if (fxShift > .12) fxShift = 0; fxExt = kind; fx = j; fxBuf = buf;          // the click at the front of the file shows how much silence this browser's decoder adds
  })().catch(e => { fxP = null; }));

  const isLoop = n => !!(man && man[n] && man[n].loop);
  const pinned = n => (cur && cur.name === n) || (cur && cur.next === n) || [...fading].some(v => v.name === n) || (want && want.name === n);
  function free() {          // forget decoded loops nobody needs, the one unused for longest first
    const held = [...bufs.keys()].filter(isLoop); let n = held.length + decoding.size;
    for (const k of held) { if (n < LOOPS_HELD) break; if (!pinned(k)) { bufs.delete(k); n--; } }
    return n < LOOPS_HELD;
  }
  const poke = () => { const w = waiters.splice(0); w.forEach(f => f()); };
  function one(name) {
    if (bufs.has(name)) { const b = bufs.get(name); bufs.delete(name); bufs.set(name, b); return Promise.resolve(b); }
    if (jobs.has(name)) return jobs.get(name);
    const p = (async () => {
      await manifest(); if (!ensure() || !man[name]) return null;
      if (isLoop(name)) { while (!free()) await new Promise(ok => waiters.push(ok)); decoding.add(name); }
      const { buf, kind } = await decode('music/', man[name]);
      const o = man[name], over = buf.duration - o.length; let shift = 0;
      if (kind === fxExt && fxBuf) shift = fxShift; else if (kind === 'file' && over > .002 && over < .15) shift = 1105 / 48000;          // MP3 whose padding was not taken off: LAME's 576 samples and the decoder's 529
      const b = { buf, shift }; bufs.set(name, b); return b;
    })().catch(() => null).finally(() => { jobs.delete(name); decoding.delete(name); poke(); });
    jobs.set(name, p); return p;
  }

  // ---- where a cue is. Position in seconds of the file, exact through changes of speed
  function posAt(v, t) { const s = v.seg, d = Math.max(0, t - s.t), e = Math.min(d, s.D); return s.pos + (s.D ? s.r0 * e + (s.r1 - s.r0) * e * e / (2 * s.D) : 0) + (d - e) * s.r1; }
  function heard() { return ctx.currentTime - Math.min(.35, ctx.outputLatency || ctx.baseLatency || 0); }
  const songTime = (v, t) => posAt(v, t) - v.o.offset;          // seconds of music since the first downbeat; runs on through the loops
  function voice(name, b, when, song, fadeIn) {
    const o = man[name], src = ctx.createBufferSource(), g = ctx.createGain(), L = o.loopEnd - o.loopStart; src.buffer = b.buf; const r = o.loop && name !== 'title' ? wantRate : 1; src.playbackRate.value = r;
    if (o.loop) { src.loop = true; src.loopStart = o.loopStart + b.shift; src.loopEnd = o.loopEnd + b.shift; }
    const at = o.loop ? o.offset + ((song % L) + L) % L : o.offset + song, lvl = o.gain ?? 1; if (!o.loop && at >= b.buf.duration - .01) return null;
    g.gain.setValueAtTime(fadeIn > 0 ? lvl * .25 : lvl, when); if (fadeIn > 0) g.gain.linearRampToValueAtTime(lvl, when + fadeIn);
    src.connect(g); g.connect(musicBus); src.start(when, at + b.shift);
    const v = { name, o, src, g, lvl, seg: { t: when, pos: o.offset + song, r0: r, r1: r, D: 0 }, r };
    src.onended = () => { try { src.disconnect(); g.disconnect(); } catch (e) { /* gone */ } fading.delete(v); if (cur === v && !o.loop && !v.held) cur = null; poke(); }; return v;
  }
  function fadeOut(v, when, sec) {
    if (!v || v.held !== undefined) { poke(); return; } if (v.pend && !v.gone) { try { v.pend.src.stop(); } catch (e) { /* ended */ } } v.gone = true; fading.add(v); const g = v.g.gain, n = 24, c = new Float32Array(n); for (let i = 0; i < n; i++) c[i] = v.lvl * Math.cos(i / (n - 1) * Math.PI / 2);
    try { g.cancelScheduledValues(when); g.setValueCurveAtTime(c, when, Math.max(.02, sec)); } catch (e) { try { g.setTargetAtTime(0, when, sec / 4); } catch (e2) { /* ended */ } }
    try { v.src.stop(when + Math.max(.02, sec) + .03); } catch (e) { fading.delete(v); }
  }
  /** seconds from now to the next bar line of what plays; if that is far away, to the next beat */
  function toBar(v) { const now = ctx.currentTime + .03, b = 60 / v.o.bpm, s = songTime(v, now), r = v.seg.r1 || 1, bar = b * v.o.beatsPerBar; let w = (bar - (s % bar + bar) % bar) / r; if (w > 1.5) w = (b - (s % b + b) % b) / r; return w + .03; }

  const api = {
    /** call from a user gesture. Resolves when sound runs (or cannot), never later than after a second */
    unlock: quiet(async () => {
      if (!ensure()) return false; unlocked = true; session(); listen(); const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0);          // older iPhones want a sound inside the gesture itself
      const p = ctx.state === 'running' ? null : ctx.resume(); loadFx(); manifest().catch(() => {}); await Promise.race([p, new Promise(ok => setTimeout(ok, 1000))]); return ctx.state === 'running';
    }),
    /** fetch and decode cues ahead of time ('sfx' for the effects). At most two loops are kept decoded: a third waits until one is no longer needed */
    load: quiet(async names => { if (!ensure()) return; await Promise.all([].concat(names || []).map(n => n === 'sfx' ? loadFx() : loadFx().then(() => one(n)))); }),
    music: quiet(async (name, { fade = 1.2, atBar = true, then = null } = {}) => {
      if (!name) return api.stopMusic(fade); if (!ensure()) return; if (cur && cur.name === name && !want && (cur.o.loop || !cur.held)) return;
      const id = ++token; want = { name }; await loadFx(); const b = await one(name); if (id !== token) return; want = null; if (!b) return;
      const o = man[name];
      if (paused) { if (cur) fadeOut(cur, ctx.currentTime, .1); cur = { name, o, held: 0, then }; poke(); return; }
      const old = cur, when = old && atBar && ctx.state === 'running' ? ctx.currentTime + toBar(old) : ctx.currentTime + .05;
      const v = voice(name, b, when, 0, old ? Math.min(.3, fade * .3) : 0); if (!v) return; if (old) { v.prev = old; old.prev = null; fadeOut(old, Math.max(ctx.currentTime, when - fade * .15), fade); } cur = v; poke();
      if (then && !o.loop) follow(v, then, id);
    }),
    stopMusic: quiet((fade = 1) => { token++; want = null; const v = cur; cur = null; if (v && ctx) fadeOut(v, ctx.currentTime, fade); poke(); }),
    /** take `amount` (0 to 1) of the music away for `seconds`, then let it come back */
    duck: quiet((amount = .5, seconds = .6) => { if (!ctx) return; const g = duckBus.gain, t = ctx.currentTime, v = g.value; g.cancelScheduledValues(t); g.setValueAtTime(v, t); g.linearRampToValueAtTime(Math.max(0, 1 - amount), t + .05); g.setTargetAtTime(1, t + .05 + seconds * .5, Math.max(.03, seconds * .2)); }),
    /** the film runs faster: tempo and pitch together, 1 to 1.12. Holds for the rides that follow, too */
    rate: quiet((x = 1) => { wantRate = Math.min(1.12, Math.max(.85, x)); if (!ctx || !cur || cur.held !== undefined || !cur.o.loop || cur.name === 'title') return; const t = ctx.currentTime, p = posAt(cur, t), s = cur.seg; if (t < s.t) { cur.src.playbackRate.value = wantRate; s.r0 = s.r1 = wantRate; return; } const e = Math.min(1, s.D ? Math.max(0, t - s.t) / s.D : 1), r = s.r0 + (s.r1 - s.r0) * e, q = cur.src.playbackRate; q.cancelScheduledValues(t); q.setValueAtTime(r, t); q.linearRampToValueAtTime(wantRate, t + .8); cur.seg = { t, pos: p, r0: r, r1: wantRate, D: .8 }; }),
    sfx: quiet((name, { gain = 1, rate = 1, pan = 0, delay = 0 } = {}) => {
      if (!ctx || ctx.state !== 'running') return; if (!fxBuf) { loadFx(); return; } const o = fx.sounds[name]; if (!o) return;
      const n = o.slices.length; let k = Math.floor(Math.random() * n); if (n > 1 && k === last[name]) k = (k + 1) % n; last[name] = k;
      const t = ctx.currentTime + delay, same = voices.filter(v => v.name === name); if (same.length >= o.max) drop(same[0]); if (voices.length >= VOICES) drop(voices[0]);
      const [a, d] = o.slices[k], s = ctx.createBufferSource(), g = ctx.createGain(), r = Math.max(.25, Math.min(4, rate)) * (1 + (Math.random() * 2 - 1) * o.vary); s.buffer = fxBuf; s.playbackRate.value = r; g.gain.value = o.gain * gain; s.connect(g);
      if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(sfxBus); } else g.connect(sfxBus);
      const v = { name, s, g }; voices.push(v); s.onended = () => { const i = voices.indexOf(v); if (i >= 0) voices.splice(i, 1); g.disconnect(); }; s.start(t, a + fxShift, d);
    }),
    /** beat and bar count on from the first downbeat of the cue, through its loops; phase is 0 to 1 inside the beat; toNext is in seconds. In time with the loudspeaker, not with the program */
    beat() {
      try {
        if (!ctx || !cur || cur.held !== undefined || ctx.state !== 'running') return null; const t = heard(), v = t < cur.seg.t ? cur.prev : cur; if (!v) return null;          // until the bar line it is still the old cue
        const x = songTime(v, t) * v.o.bpm / 60, beat = Math.floor(x), n = v.o.beatsPerBar, r = v.seg.r1; if (x < 0) return null;
        return { beat, bar: Math.floor(beat / n), inBar: beat % n, phase: x - beat, bpm: v.o.bpm * r, toNext: (1 - (x - beat)) * 60 / (v.o.bpm * r), cue: v.name };
      } catch (e) { return null; }
    },
    setMusic: quiet(v => { mv = Math.min(1, Math.max(0, +v || 0)); session(); if (ctx) musicBus.gain.setTargetAtTime(mv * mv, ctx.currentTime, .04); }),
    setSfx: quiet(v => { sv = Math.min(1, Math.max(0, +v || 0)); session(); if (ctx) sfxBus.gain.setTargetAtTime(sv * sv, ctx.currentTime, .02); }),
    /** the music stops where it is and goes on from there; effects still sound, so that a pause menu can tick */
    pause: quiet(() => { if (paused) return; paused = true; if (!ctx || !cur || cur.held !== undefined) return; const v = cur, t = ctx.currentTime; cur = { name: v.name, o: v.o, held: Math.max(0, songTime(v, t)), then: v.next || null }; fadeOut(v, t, .09); }),
    resume: quiet(async () => {
      if (!paused) return; paused = false; wake(); if (!ctx || !cur || cur.held === undefined) return; const h = cur, id = token, b = await one(h.name); if (paused || cur !== h || id !== token) return;
      cur = b ? voice(h.name, b, ctx.currentTime + .04, h.held, .1) : null; if (cur && h.then) follow(cur, h.then, id);
    }),
    /** for tests and for a debug line */
    state: () => ({ ctx: ctx ? ctx.state : 'none', cue: cur && cur.name, held: !!(cur && cur.held !== undefined), wanted: want && want.name, decoded: [...bufs.keys()], loading: [...jobs.keys()], voices: voices.length, sfx: !!fxBuf, shift: fxShift, format: fxExt }),
    /** how loud the game is at this moment before the phone has its say, 0 to 1 */
    level: () => { if (!ctx) return 0; if (!meter) { meter = ctx.createAnalyser(); meter.fftSize = 2048; out.connect(meter); } const d = new Float32Array(2048); meter.getFloatTimeDomainData(d); return d.reduce((a, x) => Math.max(a, Math.abs(x)), 0); },
    session: () => ({ ios, type: (globalThis.navigator && navigator.audioSession && navigator.audioSession.type) || 'unknown to this browser', beside: hush ? (hush.paused ? 'stopped' : 'playing') : 'none' }),
    get context() { return ctx; },
  };
  function drop(v) { try { const t = ctx.currentTime; v.g.gain.setTargetAtTime(0, t, .008); v.s.stop(t + .04); } catch (e) { /* ended */ } const i = voices.indexOf(v); if (i >= 0) voices.splice(i, 1); }
  /** a ride that begins exactly where the short cue says (music.json: marks.next) */
  async function follow(v, name, id) {
    v.next = name; const b = await one(name); if (!b || id !== token || cur !== v && cur !== null) return; if (paused) { cur = { name, o: man[name], held: 0, then: null }; return; }
    const due = v.seg.t + ((v.o.marks && v.o.marks.next || v.o.length) - v.o.offset), late = due < ctx.currentTime + .02, t = late ? ctx.currentTime + .03 : due;
    const n = voice(name, b, t, 0, late ? .15 : 0); if (!n) return; v.pend = n; const ms = (t - ctx.currentTime) * 1000; n.prev = v; setTimeout(() => { if (v.gone) return; if (id !== token) { fadeOut(n, ctx.currentTime, .1); return; } cur = n; poke(); }, Math.max(0, ms - 5));
  }
  return api;
}
