// Plays the score as cues the game triggers. assets/music/cues.json: { name: { file, bpm, beatsPerBar, loop, loopStart, loopEnd, gain, quantize } }.
// A looping cue holds while the player walks. A stinger starts on the event, at the next bar or beat of whatever is playing, and the old cue fades under it.
// `flight` is one piece from the climb through the break: it never loops, its `markers` are the times the picture follows, and pos() is the clock.
// Voices (call, song_*) sound on top of everything and never change what is playing. A missing file or cue is silence, never an error.
const DIR = 'assets/music/', VOICE = /^(call.*|song_.*)$/;
// Two minutes of music is 49 MB once decoded, so only what plays now and what can come next is held. All of a place's files wait undecoded (10 MB at most).
const NEXT = {
  obs_room: ['obs_stars'], obs_stars: ['obs_hatch'], obs_hatch: ['obs_dome'],
  city_hold_a: ['city_reveal_1'], city_reveal_1: ['city_bones'], city_hold_b: ['city_bones', 'city_reveal_2'], city_bones: ['city_reveal_2'], city_reveal_2: ['ride'],
  tower_hold: ['tower_lift', 'tower_dead'], tower_lift: ['tower_dead'], tower_dead: ['tower_give'], tower_give: ['flight'], flight: ['breakthrough', 'song_rise', 'song_pod_far', 'song_pod'], breakthrough: ['song_pod', 'above'], above: ['relight', 'song_pod', 'song_pod_2'], relight: ['answer', 'song_pod'], answer: ['song_pod'],
};

// How loud the score sits in the game: -4 dB on every cue, whatever the player's own music slider says. `gain` in cues.json is the level of one cue against the others.
const LEVEL = .631;

export class Music {
  constructor(audio) { this.a = audio; this.defs = {}; this.files = new Map(); this.bufs = new Map(); this.on = []; this.clock = null; this.log = []; this.want = this.here = this.done = null; this.list = this.soon = []; this.size = new Map(); this.duckK = 1; }
  async load() { try { const r = await fetch(DIR + 'cues.json', { cache: 'no-cache' }); if (r.ok) { const j = await r.json(); this.defs = j.cues || j; } } catch { /* no score yet */ } return this; }
  has(n) { const d = this.defs[n]; return !!(d && d.file && !d.bad); }
  get c() { return this.a.ok ? this.a.c : null; }
  bus() { if (!this.g) { this.g = this.c.createGain(); this.g.connect(this.a.out); } return this.g; }
  // bytes first (no sound allowed yet), decoded once the player has clicked
  fetch(n) { if (!this.has(n)) return Promise.resolve(null); const d = this.defs[n]; if (!this.files.has(n)) this.files.set(n, fetch(DIR + d.file).then((r) => (r.ok && !/text\/html/.test(r.headers.get('content-type') || '') ? r.arrayBuffer() : null)).catch(() => null).then((b) => { if (!b) { d.bad = true; console.warn(`[music] "${n}": no file ${d.file}`); } return b; })); return this.files.get(n); }
  async buffer(n) { if (this.bufs.has(n)) return this.bufs.get(n); const p = this.fetch(n).then(async (b) => { if (!b || !this.c) return null; try { const a = await this.c.decodeAudioData(b.slice(0)); this.size.set(n, a.length * a.numberOfChannels * 4 / 1e6); return a; } catch (e) { this.defs[n].bad = true; console.warn(`[music] "${n}" would not decode:`, e.message); return null; } }); if (this.c) this.bufs.set(n, p); return p; }
  // files of the place that comes next
  preload(list) { this.soon = list; for (const n of list) this.fetch(n); }
  // the place we are in now
  enter(list) { this.run = null; if (list !== this.list) this.here = null; this.list = list; this.preload(list); this.plan(); }
  // decode what plays, what follows it and what can come next; let go of everything else
  plan() {
    if (!this.c) return; const L = this.list, h = this.here || L[0], keep = new Set(NEXT[h] || []); if (h === 'flight' && this.pos(h, 1) > (this.marks(h).hit ?? 0) + 4) keep.add('above'); /* 49 MB: not before the break is over */ for (const t of this.on) { keep.add(t.name); if (t.then && this.c.currentTime > t.end - 12) keep.add(t.then); } if (h && this.done !== h) keep.add(h); for (const n of (this.defs[h] || {}).holds || []) keep.delete(n); for (const n of L) if (VOICE.test(n) && !/^song_pod/.test(n)) keep.add(n);
    for (const n of keep) if (this.has(n) && !this.bufs.has(n)) this.buffer(n); for (const n of [...this.bufs.keys()]) if (!keep.has(n)) { this.bufs.delete(n); this.size.delete(n); } for (const n of [...this.files.keys()]) if (!keep.has(n) && !L.includes(n) && !this.soon.includes(n)) this.files.delete(n);
  }
  get mb() { let s = 0; for (const n of this.bufs.keys()) s += this.size.get(n) || 0; return s; }
  at(q) { const c = this.c, now = c.currentTime + .03, k = this.clock; if (!k || !k.bpm || q === 'now' || !q) return now; const b = 60 / k.bpm, s = q === 'bar' ? b * (k.beats || 4) : b, n = Math.ceil((now - k.t0) / s - 1e-3); return k.t0 + n * s; }
  // Where a cue is, in seconds from its start, by the clock the sound card runs on: what is heard now, so the picture can be drawn to it. null: no sound device, or no such cue asked for.
  // It counts from the moment of the cue, also while the file is still being decoded; the sound then comes in at the right place. The audio clock ticks unevenly, so between ticks the frame clock carries it.
  pos(n, raw) {
    const c = this.c, k = this.run; if (!c || !k || k.name !== n) return null; const a = c.currentTime - k.T - k.lat; if (raw) return a; const w = performance.now() / 1000, d = k.w === undefined ? 9 : w - k.w; k.w = w;
    if (c.currentTime !== k.c) { k.c = c.currentTime; k.cw = w; } if (c.state !== 'running' || w - k.cw > .1) return k.p = k.p ?? Math.max(0, a); /* the sound has stopped: so does the clock */ const p = (k.p ?? 0) + d, e = a - p; return k.p = Math.max(0, d > .5 || Math.abs(e) > .12 ? a : Math.max(k.p, p + e * Math.min(1, d * 3)));
  }
  // Jump to a place in a cue that has a clock, with a 60 ms cross-fade: for when the sound had stopped and the picture went on without it. true if the cue is running.
  seek(n, sec) {
    const c = this.c, k = this.run; if (!c || !k || k.name !== n) return false; k.T = c.currentTime + .03 - sec; k.p = sec; k.w = performance.now() / 1000; k.c = undefined; const old = this.on.find((t) => t.name === n && !t.dying), b = old && old.s.buffer; if (!old) return true; /* over, or not decoded yet: it will come in at the new place */
    if (sec < b.duration - .1) this.start(n, b, {}, false, k); else this.fade(old, c.currentTime, .06); return true;
  }
  marks(n) { const d = this.defs[n]; return d && d.markers ? { ...d.markers, length: d.length } : {}; }
  // cue(name, { then: name of the cue to hold afterwards, fade: seconds, late: still start if it loaded this late, from: seconds into the piece })
  // Returns true if the score has it, so a caller can fall back to an in-code sound.
  cue(n, o = {}) {
    if (this.on.some((t) => !t.dying && (t.d.holds || []).includes(n))) return true; // it is written into what is playing
    const known = this.has(n); const note = { cue: n, t: performance.now() / 1000, known }; this.log.push(note); if (this.log.length > 200) this.log.shift(); if (!known) { if (!VOICE.test(n)) { this.want = n; if (o.then) this.cue(o.then, { late: 99 }); else if (this.on.some((t) => t.d.loop)) this.silence(2.5, true); } return false; } if (!this.c) return true;
    if ((this.run && this.run.name === n && this.c.currentTime - this.run.t0 < 10)) return true; // the same cue asked for twice
    const voice = VOICE.test(n), t0 = this.c.currentTime, tied = !!this.defs[n].markers; if (tied) this.run = { name: n, t0, T: t0 + .06 - (o.from || 0), lat: Math.min(.3, this.c.outputLatency || 0) }; /* it runs on after the file is over: the picture still has beats to keep */ const run = this.run; if (!voice) { this.want = this.here = n; this.done = null; this.plan(); }
    this.buffer(n).then((b) => { note.wait = Math.round((performance.now() / 1000 - note.t) * 1000); if (!b || !this.c || (!voice && this.want !== n) || (!this.defs[n].loop && !tied && this.c.currentTime - t0 > (o.late ?? 3))) return; this.start(n, b, o, voice, tied ? run : null); }); return true;
  }
  start(n, b, o, voice, run) {
    const c = this.c, d = this.defs[n], T = run ? Math.max(run.T, c.currentTime + .03) : voice && !d.quantize ? c.currentTime + .02 : this.at(o.quantize || d.quantize), s = c.createBufferSource(), g = c.createGain(), v = LEVEL * (d.gain ?? 1) * (o.gain ?? 1), loop = !!d.loop, first = !this.on.some((t) => !t.voice);
    if (!voice && loop && this.on.some((t) => t.name === n && !t.dying)) return; s.buffer = b; if (loop) { s.loop = true; s.loopStart = d.loopStart || 0; s.loopEnd = d.loopEnd || b.duration; }
    const off0 = run ? T - run.T : 0, rise = voice ? .01 : loop && !d.attack ? (o.fade ?? (first ? 1.5 : 1.2)) : .012; g.gain.setValueAtTime(.0001, T); g.gain.linearRampToValueAtTime(v, T + (off0 > .1 ? .06 : rise)); s.connect(g).connect(this.bus()); const off = Math.max(0, off0); s.start(T, off);
    const tr = { name: n, d, s, g, v, voice, T, end: loop ? Infinity : T + b.duration - off, then: o.then }; s.onended = () => { this.on = this.on.filter((t) => t !== tr); if (!voice && this.here === n && !this.on.some((t) => t.name === n)) this.done = n; s.disconnect(); g.disconnect(); this.plan(); };
    if (!voice) { for (const t of this.on) if (!t.voice) this.fade(t, T, t.name === n && run ? .06 : loop ? o.fade ?? 2.4 : .5); this.clock = d.bpm ? { t0: T - off, bpm: d.bpm, beats: d.beatsPerBar || 4 } : null; } tr.off = off; this.on.push(tr);
  }
  fade(t, at, len) { if (t.dying) return; t.dying = true; t.then = null; const g = t.g.gain; g.cancelScheduledValues(at); g.setValueAtTime(t.v, at); g.linearRampToValueAtTime(.0001, at + len); try { t.s.stop(at + len + .05); } catch { /* already over */ } }
  // stop everything that is not a voice. len 0 is a hard cut.
  silence(len = 2, keepWant) { if (!keepWant) { this.want = this.run = null; this.log.push({ cue: '(silence)', t: performance.now() / 1000, known: true }); } if (!this.c) return; for (const t of this.on) if (!t.voice) this.fade(t, this.c.currentTime, Math.max(.03, len)); this.clock = null; }
  update() { if (!this.c) return; const now = this.c.currentTime; if (now > (this.look || 0)) { this.look = now + 1; this.plan(); } for (const t of this.on) if (t.then && now > t.end - 1.6) { const n = t.then; t.then = null; if (this.want === t.name) this.cue(n, { late: 99, fade: 1.6 }); } }
  get playing() { return this.on.filter((t) => !t.dying).map((t) => t.name); }
}
