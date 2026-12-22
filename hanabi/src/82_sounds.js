// ---------------------------------------------------------------------------
// 82_sounds.js: the four sound effects (Web Audio): discard, correct play,
// strike, end of game. The mp3s in sounds/ are put into H.SOUND_DATA by build.sh,
// so the page needs no other files. Volume and mute are shared with the voice.
// Web Audio, not <audio>, because iOS ignores the volume of an <audio> element.
// ---------------------------------------------------------------------------
(function (H) {
  'use strict';
  var AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  var DATA = H.SOUND_DATA || {};
  var S = H.Store.settings(); // vol 0..100, mute
  var ctx = null, out = null, bufs = {}, playing = [], lastEnd = 0, gen = 0;
  var LATE = 700; // ms: a sound the browser could not start by then is dropped, not played late

  function silent() { return !AC || S.mute || !(S.vol > 0); }

  function open() {
    if (ctx || !AC) return;
    ctx = new AC();
    out = ctx.createGain();
    out.connect(ctx.destination);
    Object.keys(DATA).forEach(function (name) {
      var bin = atob(DATA[name]), a = new Uint8Array(bin.length);
      for (var i = 0; i < a.length; i++) a[i] = bin.charCodeAt(i);
      ctx.decodeAudioData(a.buffer, function (b) { bufs[name] = b; }, function (e) { console.warn('sound ' + name, e); });
    });
  }
  function level() { if (out) out.gain.value = silent() ? 0 : S.vol / 100; }

  function start(name, after) {
    var src = ctx.createBufferSource(), t = ctx.currentTime;
    // the end sound waits for the sound of the last card
    var at = after ? Math.max(t + after, lastEnd) : t;
    src.buffer = bufs[name];
    src.connect(out);
    src.onended = function () { playing = playing.filter(function (x) { return x !== src; }); };
    playing.push(src);
    lastEnd = at + src.buffer.duration;
    src.start(at);
  }
  // after: wait at least this many seconds, and for the sound before it to finish.
  function play(name, after) {
    if (silent() || !DATA[name]) return;
    open(); level();
    if (ctx.state === 'running' && bufs[name]) { start(name, after); return; }
    // not unlocked or not decoded yet (the first move of a visit): try for a moment
    var t0 = Date.now(), g = gen;
    ctx.resume();
    (function wait() {
      if (g !== gen || silent() || Date.now() - t0 > LATE) return;
      if (ctx.state === 'running' && bufs[name]) start(name, after); else setTimeout(wait, 20);
    })();
  }
  function stop() {
    gen++; lastEnd = 0;
    playing.forEach(function (s) { try { s.stop(); } catch (e) { /* not started */ } });
    playing = [];
  }
  // Browsers only allow sound after a tap or key; iOS also pauses it when the page was in the background.
  function prime() {
    if (silent()) return;
    open();
    if (ctx.state !== 'running') ctx.resume();
  }

  H.Sounds = { ok: !!AC, play: play, stop: stop, prime: prime, level: level, get bufs() { return bufs; } };
})(globalThis.H);
