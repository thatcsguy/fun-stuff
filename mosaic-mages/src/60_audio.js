/* ==========================================================================
 * Mosaic Mages - 60_audio.js : synthesised sound (WebAudio) and haptics.
 * Nothing is created until the first tap (MM.Sfx.unlock), as iOS requires.
 * Quiet by default; every sound goes through one master gain.
 * ========================================================================== */
(function (MM) {
  'use strict';
  var A = MM.Sfx = {};
  var ac = null, master = null, noise = null, lastPew = 0;
  A.enabled = true;
  A.haptics = true;
  A.volume = 0.2;

  A.unlock = function () {
    if (ac) { if (ac.state === 'suspended' && ac.resume) ac.resume().catch(function () {}); return; }
    var C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    try {
      ac = new C();
      master = ac.createGain();
      master.gain.value = A.enabled ? A.volume : 0;
      var comp = ac.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 6;
      master.connect(comp); comp.connect(ac.destination);
      // a silent blip wakes iOS audio
      var b = ac.createBuffer(1, 1, 22050), s = ac.createBufferSource();
      s.buffer = b; s.connect(ac.destination); s.start(0);
      var len = Math.floor(ac.sampleRate * 0.5);
      noise = ac.createBuffer(1, len, ac.sampleRate);
      var d = noise.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ac = null; }
  };
  A.setEnabled = function (on) {
    A.enabled = !!on;
    if (master) master.gain.value = A.enabled ? A.volume : 0;
  };
  function ok() { return ac && A.enabled && ac.state !== 'closed'; }

  function tone(type, f0, f1, t0, dur, peak, attack) {
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    attack = attack || 0.005;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  var PENTA = [0, 2, 4, 7, 9];
  function note(k) { return PENTA[k % 5] + 12 * Math.floor(k / 5); }

  /* missile: soft pew, pitch climbs through a lap (k = shot number in this lap) */
  A.pew = function (k) {
    if (!ok()) return;
    var t = ac.currentTime;
    if (t - lastPew < 0.022) return;
    lastPew = t;
    var f = 440 * Math.pow(2, note(Math.min(k || 0, 11)) / 12);
    tone('triangle', f * 1.5, f, t, 0.09, 0.22, 0.004);
    tone('sine', f * 3, f * 2, t, 0.05, 0.05, 0.003);
  };
  A.chime = function () {
    if (!ok()) return;
    var t = ac.currentTime;
    tone('sine', 1318.5, 1318.5, t, 0.5, 0.16, 0.004);
    tone('sine', 1975.5, 1975.5, t + 0.06, 0.45, 0.09, 0.004);
    tone('triangle', 659.3, 659.3, t, 0.25, 0.08, 0.004);
  };
  A.thud = function () {
    if (!ok()) return;
    var t = ac.currentTime;
    tone('sine', 150, 55, t, 0.18, 0.4, 0.004);
  };
  A.whoosh = function () {
    if (!ok() || !noise) return;
    var t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(500, t); f.frequency.exponentialRampToValueAtTime(2200, t + 0.22);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.14, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + 0.3);
  };
  A.sweep = function () {
    if (!ok()) return;
    var t = ac.currentTime;
    for (var i = 0; i < 8; i++) tone('sine', 880 * Math.pow(2, note(i) / 12), 0, t + i * 0.12, 0.3, 0.06, 0.004);
  };
  A.fanfare = function () {
    if (!ok()) return;
    var t = ac.currentTime, n = [523.25, 659.25, 783.99, 1046.5];
    for (var i = 0; i < n.length; i++) tone('triangle', n[i], n[i], t + i * 0.11, i === 3 ? 0.7 : 0.2, 0.22, 0.008);
    tone('sine', 1567.98, 1567.98, t + 0.33, 0.8, 0.07, 0.01);
    tone('sine', 1318.5, 1318.5, t + 0.33, 0.8, 0.07, 0.01);
  };
  A.uhoh = function () {
    if (!ok()) return;
    var t = ac.currentTime;
    tone('triangle', 392, 370, t, 0.2, 0.22, 0.01);
    tone('triangle', 311, 262, t + 0.22, 0.35, 0.22, 0.01);
  };
  A.tick = function () {
    if (!ok()) return;
    tone('sine', 1200, 900, ac.currentTime, 0.04, 0.06, 0.002);
  };
  A.nope = function () {
    if (!ok()) return;
    tone('square', 180, 150, ac.currentTime, 0.08, 0.05, 0.004);
  };
  A.buzz = function (p) {
    if (!A.haptics || !navigator.vibrate) return;
    try { navigator.vibrate(p); } catch (e) { /* ignore */ }
  };
})(typeof globalThis !== 'undefined' ? globalThis.MM : window.MM);
