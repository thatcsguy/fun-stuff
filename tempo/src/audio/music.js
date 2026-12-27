// The music under the fight: one long loop at a time, on the engine's music bus, so the master volume, mute and Last Light's hush hold for it too. It plays on through a counter's cut-in.
// The pieces and their loop points are in assets/audio/music/music.json, written by tempo/music/tools/render.py. Like the engine it never throws.
const FOLDER = new URL('../../assets/audio/music/', import.meta.url).href, STORE = 'tempo.music';
export const DEFAULT = 'charge';       // the piece the fight plays, unless the sound board has chosen another in this browser
const TOP = -3;                        // dB, the music slider all the way up. The files are at -16 LUFS; the slider's 80 % is 4 dB further down
const db = (v) => 10 ** (v / 20), clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export function createMusic(audio) {
  let volume = 0.8, dipped = 1, chosen = null, list = {}, out = null, now = null, turn = 0, held = null, peek = 0, peeking = false; const buffers = new Map(), listeners = new Set();
  try { const s = JSON.parse(localStorage.getItem(STORE)); if (s && isFinite(s.volume)) volume = clamp(+s.volume, 0, 1); if (s && typeof s.use === 'string') chosen = s.use; } catch { /* unreadable: defaults */ }
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify({ volume, ...(chosen ? { use: chosen } : {}) })); } catch { /* lasts until reload */ } for (const f of listeners) f(); };
  const level = () => volume * volume * db(TOP) * dipped;
  const known = fetch(FOLDER + 'music.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then((l) => (list = l));
  const load = (id) => { if (!buffers.has(id)) buffers.set(id, known.then(async () => { const r = await fetch(FOLDER + list[id].file); return new OfflineAudioContext(2, 1, 48000).decodeAudioData(await r.arrayBuffer()); }).catch((e) => { console.warn(`No music: "${id}" did not load.`, e); buffers.delete(id); return null; })); return buffers.get(id); };
  const end = (v, fade) => { if (!v) return; try { const t = audio.ctx.currentTime; v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, fade / 4); v.src.stop(t + fade * 1.4 + 0.02); } catch { /* it had ended */ } };

  const api = {
    known, load, get list() { return list; }, get playing() { return now ? now.id : null; }, get volume() { return volume; }, get using() { return chosen && (list[chosen] || !Object.keys(list).length) ? chosen : DEFAULT; },
    /** Seconds into the piece as it is written; it goes round with the loop. */
    get pos() { if (!now) return held ? held.at : 0; const m = list[now.id], p = now.at + Math.max(0, audio.ctx.currentTime - now.t); return now.src.loop && p > m.loopEnd ? m.loopStart + (p - m.loopStart) % (m.loopEnd - m.loopStart) : p; },
    /** Play a piece (the chosen one) from `at` seconds. Resolves to false when it did not come to that: no output yet, no file, or something else was asked for meanwhile. */
    async play(id = null, { at = 0, fade = 0.02, loop = true } = {}) {
      const mine = ++turn; held = null; peeking = false; clearTimeout(peek); await known; id = id || api.using; let buffer = await load(id); if (!buffer && list[id] && list[id].else) { id = list[id].else; buffer = await load(id); }   /* else: the piece to play where this one's file is not there (a stand-in that is not in the repository) */ if (!buffer || mine !== turn || !audio.ctx || !audio.ready) return false;
      try {
        const ctx = audio.ctx, m = list[id]; if (!out) { out = ctx.createGain(); out.gain.value = level(); out.connect(audio.bus.music); }
        end(now, 0.15); const src = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime + 0.03; src.buffer = buffer; src.loop = loop; src.loopStart = m.loopStart; src.loopEnd = m.loopEnd; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(isFinite(m.gain) ? db(m.gain) : 1, t + fade);   /* gain: dB, for a piece that was not mastered with ours (music.json) */ src.connect(g).connect(out);
        const v = now = { id, src, g, t, at }; src.onended = () => { src.disconnect(); g.disconnect(); if (now === v) { now = null; for (const f of listeners) f(); } }; src.start(t, at); for (const f of listeners) f(); return true;
      } catch (e) { console.warn('The music did not start.', e); return false; }
    },
    stop(fade = 0.3) { turn++; held = null; peeking = false; clearTimeout(peek); if (now) { const v = now; now = null; end(v, fade); } for (const f of listeners) f(); },
    /** The fight stands still: the music waits where it is, and goes on from there. */
    pause(yes) { if (yes) { if (!now) return; const h = { id: now.id, at: api.pos }; api.stop(0.2); held = h; } else if (peeking) { peeking = false; clearTimeout(peek); } else if (held) { const h = held; api.play(h.id, { at: h.at, fade: 0.35 }); } },
    /** While it waits: a few seconds of it, to set the volume by. */
    async preview() {
      const back = () => { clearTimeout(peek); peek = setTimeout(() => { const h = { id: now ? now.id : api.using, at: api.pos }; api.stop(0.5); held = h; }, 2600); };
      if (peeking) { back(); return; } const h = held; if (h && await api.play(h.id, { at: h.at, fade: 0.1 })) { peeking = true; back(); }
    },
    /** It plays on, quieter: 0 to 1, reached in so many seconds. 1 = as it was. */
    dip(k, seconds = 0.8) { dipped = k; if (out) out.gain.setTargetAtTime(level(), audio.ctx.currentTime, seconds / 3); },
    setLoop(on) { if (now) { const p = api.pos; now.at = p; now.t = audio.ctx.currentTime; now.src.loop = on; } },
    setVolume(v) { volume = clamp(v, 0, 1); if (out) out.gain.setTargetAtTime(level(), audio.ctx.currentTime, 0.02); save(); },
    /** Use this piece from now on, in this browser: the sound board. */
    choose(id) { chosen = id === DEFAULT ? null : id; save(); }, onChange(f) { listeners.add(f); return () => listeners.delete(f); },
  };
  return api;
}
