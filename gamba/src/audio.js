// All sound is synthesised here: no audio files.
import { st } from './state.js';
let ac, sfx, mus, verb, noiseBuf, room = 'hall', nextBar = 0, bar = 0, duck;
const mtof = m => 440 * 2 ** ((m - 69) / 12);
// The iPhone's silent mode mutes Web Audio, though not a song. So the game counts as a song: it asks for a playback session, and keeps a silent <audio> going for versions that do not know the question.
// With music and sounds both off the session is given back.
const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || /Mac/.test(navigator.platform || '') && navigator.maxTouchPoints > 1;
let hush = null;
function session() {
  const loud = st.sound + st.music > 0; try { if (navigator.audioSession) navigator.audioSession.type = loud ? 'playback' : 'ambient'; } catch { /* not everywhere */ }
  if (!ios) return; if (!loud || document.hidden) { hush?.pause(); return; }
  if (!hush) {          // half a second of nothing, 44.1 kHz stereo: a poorer file would lower the quality of everything else
    const n = 22050 * 4, d = new DataView(new ArrayBuffer(44 + n)), text = (at, s) => [...s].forEach((c, i) => d.setUint8(at + i, c.charCodeAt(0)));
    text(0, 'RIFF'); d.setUint32(4, 36 + n, true); text(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 2, true); d.setUint32(24, 44100, true); d.setUint32(28, 176400, true); d.setUint16(32, 4, true); d.setUint16(34, 16, true); text(36, 'data'); d.setUint32(40, n, true);
    hush = document.createElement('audio'); hush.loop = true; hush.preload = 'auto'; hush.disableRemotePlayback = true; hush.setAttribute('playsinline', ''); hush.src = URL.createObjectURL(new Blob([d.buffer], { type: 'audio/wav' }));
  }
  if (hush.paused) hush.play()?.catch(() => {});
}
const wake = () => { if (!ac || document.hidden) return; session(); if (ac.state !== 'running' && ac.state !== 'closed') ac.resume()?.catch(() => {}); };
for (const e of ['pointerup', 'touchend', 'keydown']) addEventListener(e, wake, { passive: true, capture: true });
export const soundState = () => ({ ios, ctx: ac?.state, type: navigator.audioSession?.type, beside: hush ? (hush.paused ? 'stopped' : 'playing') : 'none' });
export function start() {
  session();          // before the context: it is made for the session of the moment
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  ac = new (window.AudioContext || window.webkitAudioContext)();
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(ac.destination);
  sfx = ac.createGain(); mus = ac.createGain(); duck = ac.createGain();
  sfx.connect(comp); mus.connect(duck).connect(comp);
  noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const ir = ac.createBuffer(2, ac.sampleRate * 2.2, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const b = ir.getChannelData(c); for (let i = 0; i < b.length; i++) b[i] = (Math.random() * 2 - 1) * (1 - i / b.length) ** 3; }
  verb = ac.createConvolver(); verb.buffer = ir;
  const vg = ac.createGain(); vg.gain.value = .22; verb.connect(vg).connect(comp);
  volumes(); nextBar = ac.currentTime + .1; setInterval(schedule, 120);
}
export function volumes() { if (!ac) return; session(); sfx.gain.setTargetAtTime(st.sound * .9, ac.currentTime, .05); mus.gain.setTargetAtTime(st.music * .42, ac.currentTime, .1); }
document.addEventListener('visibilitychange', () => { if (!ac) return; session(); document.hidden ? ac.suspend() : wake(); });
export function setRoom(r) { room = r; }
export function duckMusic(sec = 2, to = .15) { if (!ac) return; const t = ac.currentTime; duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(to, t, .08); duck.gain.setTargetAtTime(1, t + sec, .6); }

function tone(f, t, len, { type = 'sine', v = .2, a = .004, to, out = sfx, wet = 0, det = 0, lp, pan = 0 } = {}) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = det;
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0004, t + Math.max(a + .01, len));
  let n = o;
  if (lp) { const q = ac.createBiquadFilter(); q.type = 'lowpass'; q.frequency.setValueAtTime(lp, t); q.frequency.exponentialRampToValueAtTime(Math.max(200, lp * .3), t + len); n = n.connect(q); }
  if (pan) { const p = ac.createStereoPanner(); p.pan.value = pan; n = n.connect(p); }
  n.connect(g).connect(out); if (wet) { const w = ac.createGain(); w.gain.value = wet; g.connect(w).connect(verb); }
  o.start(t); o.stop(t + len + .05);
}
function noise(t, len, { f = 2000, to, q = 1, type = 'bandpass', v = .2, a = .003, out = sfx, wet = 0, pan = 0 } = {}) {
  const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0004, t + len);
  const p = ac.createStereoPanner(); p.pan.value = pan;
  s.connect(b).connect(g).connect(p).connect(out); if (wet) { const w = ac.createGain(); w.gain.value = wet; g.connect(w).connect(verb); }
  s.start(t, Math.random()); s.stop(t + len + .05);
}
const bell = (m, t, v = .12, len = .9, pan = 0) => { const f = mtof(m); tone(f, t, len, { v, wet: .5, pan }); tone(f * 2.76, t, len * .4, { v: v * .35, pan }); tone(f * 5.4, t, len * .16, { v: v * .2, pan }); };
const brass = (m, t, len, v = .07) => { for (const d of [-7, 6]) tone(mtof(m), t, len, { type: 'sawtooth', v, a: .02, det: d, lp: 3600, wet: .3 }); };
let lastTick = 0, lastPin = 0, lastWood = 0, lastMill = 0, streak = 0, streakT = 0;
const S = {
  click: t => { tone(1500, t, .04, { v: .07, to: 900 }); },
  back: t => { tone(700, t, .06, { v: .07, to: 420 }); },
  deny: t => { tone(170, t, .16, { type: 'square', v: .05, lp: 900 }); tone(140, t + .1, .18, { type: 'square', v: .05, lp: 800 }); },
  lever: t => { noise(t, .09, { f: 900, v: .22 }); tone(110, t + .02, .2, { v: .25, to: 60 }); noise(t + .16, .05, { f: 2600, v: .16 }); for (let i = 0; i < 7; i++) noise(t + .02 + i * .022, .015, { f: 3200, v: .08, q: 4 }); },
  offer: t => { [67, 72, 76, 79, 84].forEach((m, i) => bell(m, t + i * .07, .11, .8)); tone(90, t, .3, { v: .25, to: 60 }); },
  hold: (t, on) => { tone(on ? 520 : 360, t, .08, { type: 'square', v: .06, lp: 2400, to: on ? 700 : 260 }); noise(t, .03, { f: 2200, v: .16 }); },
  nudge: (t, d = 1) => { tone(d > 0 ? 240 : 300, t, .12, { v: .28, to: d > 0 ? 160 : 210 }); noise(t, .06, { f: 1500, v: .2 }); },
  bouncer: t => { duckMusic(2.5, .1); tone(98, t, .5, { type: 'sawtooth', v: .16, lp: 900, to: 92 }); tone(73, t + .32, .9, { type: 'sawtooth', v: .2, lp: 700, to: 62 }); noise(t, .12, { f: 300, v: .4 }); },
  whirr: t => { noise(t, .5, { f: 500, to: 1500, v: .06, a: .1, q: 2 }); },
  tick: (t, p = 0) => { noise(t, .012, { f: 3000 + p * 800, q: 5, v: .035 }); },
  reel: (t, i) => { tone(160 - i * 6, t, .12, { v: .3, to: 70 }); noise(t, .05, { f: 1800, v: .2 }); bell(72 + [0, 2, 4, 7, 9][i], t, .035, .3); },
  special: (t, i) => { bell(79 + i * 3, t, .16, 1.1); bell(86 + i * 3, t + .06, .1, 1.1); },
  tease: t => { for (let i = 0; i < 16; i++) tone(mtof(64 + (i % 2) * 3 + i * .5), t + i * .11, .1, { type: 'triangle', v: .05 + i * .004 }); },
  win: (t, n = 0) => { const r = [[72, 76, 79], [72, 76, 79, 84], [72, 76, 79, 84, 88], [74, 78, 81, 86, 90, 93]][Math.min(3, n)]; r.forEach((m, i) => bell(m, t + i * .075, .13, .8, (i % 2 - .5) * .5)); if (n > 1) r.slice(0, 3).forEach(m => brass(m - 12, t + .05, .5, .035)); },
  big: t => { duckMusic(3.2); [[60, 64, 67], [62, 65, 69], [64, 67, 72], [67, 72, 76, 79]].forEach((c, i) => c.forEach(m => brass(m, t + i * .17, i === 3 ? 1.4 : .16, .05))); for (let i = 0; i < 26; i++) bell(84 + [0, 4, 7, 12][i % 4], t + .55 + i * .055, .05, .4, Math.sin(i)); tone(65, t, .5, { v: .35, to: 40 }); noise(t + .5, 1.4, { type: 'highpass', f: 6000, v: .07, wet: .4 }); },
  jackpot: t => { duckMusic(7); for (let k = 0; k < 3; k++) S.big(t + k * 1.7); for (let i = 0; i < 60; i++) bell(76 + (i * 5) % 17, t + i * .09, .05, .5, Math.sin(i * 2)); },
  coin: t => { if (t - lastTick < .028) return; lastTick = t; bell(91 + Math.random() * 6, t, .045, .22, Math.random() - .5); },
  count: (t, p) => { if (t - lastTick < .04) return; lastTick = t; tone(mtof(76 + p * 14), t, .05, { type: 'triangle', v: .05 }); },
  pearl: t => { tone(1050, t, .12, { v: .12, to: 1500, wet: .4 }); tone(2100, t + .05, .2, { v: .06, wet: .4 }); },
  favour: t => { for (let i = 0; i < 10; i++) bell(74 + i * 2, t + i * .045, .06, .6); noise(t, .6, { f: 800, to: 7000, v: .08, a: .3, wet: .4 }); },
  wild: t => { tone(300, t, .25, { type: 'sawtooth', v: .08, to: 1200, lp: 5000 }); bell(88, t + .1, .12, .9); noise(t + .1, .2, { f: 5000, v: .12, wet: .5 }); },
  after: t => { duckMusic(3); [57, 60, 64, 67, 71, 74, 79].forEach((m, i) => { bell(m + 12, t + i * .11, .11, 1.6); }); brass(45, t, 1.8, .06); brass(52, t + .1, 1.7, .05); },
  // pachinko
  shoot: (t, p = .6) => { noise(t, .035, { f: 2400, v: .16, q: .8 }); tone(150 + p * 90, t, .09, { v: .3, to: 70 }); tone(420, t, .16, { type: 'triangle', v: .05 + p * .05, to: 760 + p * 500 }); noise(t + .03, .3 + p * .45, { f: 2600 + p * 1400, to: 900, v: .025 + p * .03, a: .04, q: 1.6, pan: -.5 }); },
  // every pin a ball meets rings one step higher than the last, on a scale that fits the music, so a long fall is a tune
  pin: (t, v = 1, x = 5, n = 1) => { if (t - lastPin < .016) return; lastPin = t; const k = Math.min(14, n - 1), m = 72 + [0, 2, 4, 7, 9][k % 5] + Math.floor(k / 5) * 12, l = Math.min(1, v / 8), pan = (x - 5) / 6, f = mtof(m); tone(f, t, .07 + l * .16, { v: .012 + l * .045, a: .001, pan, wet: .12 }); tone(f * 2.76, t, .05, { v: .005 + l * .018, a: .001, pan }); tone(5200 + Math.random() * 1500, t, .018, { v: .008 + l * .028, a: .001, pan }); },
  wood: (t, v) => { if (t - lastWood < .03) return; lastWood = t; const l = Math.min(1, v / 9); noise(t, .035, { f: 800 + l * 500, v: .03 + l * .1 }); tone(190 + l * 60, t, .05, { v: .03 + l * .09, to: 110 }); },
  clack: (t, v = 3) => { if (t - lastPin < .016) return; lastPin = t; const l = Math.min(1, v / 9); tone(3100, t, .03, { v: .02 + l * .05, a: .001 }); tone(4700, t, .02, { v: .01 + l * .03, a: .001 }); },
  rim: (t, v = 2) => { if (t - lastWood < .03) return; lastWood = t; const l = Math.min(1, v / 7); tone(1180, t, .1, { type: 'triangle', v: .02 + l * .05, wet: .2 }); tone(1770, t, .06, { v: .01 + l * .03 }); },
  stop: (t, v = 5) => { const l = Math.min(1, v / 12); tone(130, t, .16, { v: .14 + l * .2, to: 58 }); noise(t, .05, { f: 500, v: .08 + l * .14 }); tone(300, t + .01, .12, { type: 'triangle', v: .03 + l * .05, to: 180 }); },
  home: t => { tone(210, t, .08, { v: .12, to: 120 }); noise(t, .03, { f: 1500, v: .08 }); },
  mill: (t, v = 2) => { if (t - lastMill < .035) return; lastMill = t; const l = Math.min(1, v / 9); tone(980 + Math.random() * 120, t, .07, { type: 'triangle', v: .025 + l * .05 }); noise(t, .025, { f: 3400, q: 3, v: .03 + l * .06 }); },
  // time slows down around a ball that is about to matter
  hush: t => { duckMusic(.7, .25); noise(t, .5, { f: 1800, to: 260, v: .09, a: .02, q: 1.2, wet: .3 }); tone(62, t + .03, .16, { v: .4, to: 42 }); tone(56, t + .27, .2, { v: .32, to: 36 }); },
  miss: t => { tone(330, t, .2, { type: 'triangle', v: .06, to: 208, wet: .2 }); },
  pocket: t => { if (t - streakT > 3) streak = 0; streakT = t; streak = Math.min(streak + 1, 7); [0, 4, 7].forEach((m, i) => bell(76 + m + streak, t + i * .05, .07, .35)); },
  start: t => { [79, 83, 86, 91].forEach((m, i) => bell(m, t + i * .055, .1, .5)); },
  drain: t => tone(240, t, .1, { v: .035, to: 120 }),
  lantern: (t, n = 1) => { [0, 7, 12].forEach((m, i) => bell(70 + n * 4 + m, t + i * .06, .13, 1.1)); noise(t, .35, { f: 700, to: 3500, v: .12, wet: .4 }); },
  split: t => { tone(700, t, .12, { type: 'triangle', v: .12, to: 1500 }); tone(900, t + .06, .14, { type: 'triangle', v: .1, to: 1900 }); noise(t, .06, { f: 3000, v: .14 }); },
  glug: (t, lv = 0) => { for (let i = 0; i < 3; i++) tone(170 + lv * 260 + i * 40, t + i * .075, .09, { v: .2, to: 330 + lv * 420 + i * 60 }); },
  wtick: (t, gold, n = 1) => { noise(t, .018, { f: gold ? 2600 : 3400, q: 4, v: gold ? .2 : .09 }); tone(gold ? 560 + n * 80 : 900, t, .03, { type: 'triangle', v: gold ? .09 : .04 }); },
  // what one spin of the gold wheel lands on, a step higher each time
  goldstop: (t, n = 1, key = false) => { tone(82, t, .2, { v: .32, to: 48 }); const m = 69 + [0, 3, 5, 7, 10][(n - 1) % 5]; (key ? [0, 4, 7, 12, 16] : [0, 7]).forEach((k, i) => bell(m + k, t + i * .05, key ? .14 : .1, key ? 1 : .6)); if (key) brass(m - 12, t + .05, .5, .05); },
  goldwheel: t => { duckMusic(6, .25); for (let i = 0; i < 12; i++) bell(72 + [0, 4, 7, 12][i % 4] + Math.floor(i / 4) * 3, t + i * .05, .08, .7); noise(t, .7, { f: 400, to: 5000, v: .14, a: .4, wet: .4 }); for (let i = 0; i < 30; i++) tone(95, t + .6 + i * .14, .1, { v: .1 + i * .003, to: 60 }); },
  heart: t => { tone(62, t, .16, { v: .4, to: 40 }); tone(55, t + .2, .2, { v: .3, to: 36 }); },
  fever: t => { duckMusic(4); for (let i = 0; i < 24; i++) tone(mtof(72 + [0, 4, 7, 12, 16, 12, 7, 4][i % 8] + Math.floor(i / 8) * 2), t + i * .07, .12, { type: 'square', v: .08, lp: 5000 }); [60, 64, 67, 72].forEach(m => brass(m, t + 1.7, 1.3, .05)); noise(t + 1.7, 1.2, { type: 'highpass', f: 5000, v: .08, wet: .5 }); },
  gate: (t, n = 0) => { [0, 4, 7, 12].forEach((m, i) => bell(72 + n * 2 + m, t + i * .04, .13, .7)); tone(90, t, .25, { v: .3, to: 50 }); },
  // velvet floor
  keyIn: t => { noise(t, .05, { f: 3500, v: .2, q: 4 }); tone(900, t + .02, .1, { v: .1 }); },
  keyTurn: t => { for (let i = 0; i < 4; i++) noise(t + i * .07, .02, { f: 2200 + i * 200, v: .16, q: 4 }); tone(120, t + .32, .25, { v: .4, to: 55 }); noise(t + .32, .08, { f: 700, v: .3 }); },
  lamp: (t, stars) => { if (stars === 5) { [81, 85, 88, 93].forEach((m, i) => bell(m, t + i * .03, .15, 1.6)); tone(55, t, .7, { v: .4 }); } else if (stars === 4) { bell(76, t, .14, 1); bell(83, t + .03, .1, 1); } else tone(420, t, .1, { type: 'triangle', v: .09 }); },
  riser: (t, len = 2) => { noise(t, len, { f: 300, to: 6000, v: .12, a: len * .9, wet: .3 }); tone(80, t, len, { type: 'sawtooth', v: .06, a: len * .8, to: 320, lp: 2400 }); },
  doors: t => { tone(48, t, 1.4, { v: .45, to: 34 }); noise(t, 1.2, { f: 260, to: 120, v: .25, a: .2, q: 2 }); },
  flash: t => { noise(t, 1.6, { type: 'highpass', f: 3000, v: .18, wet: .8 }); tone(60, t, 1.2, { v: .5, to: 30 }); },
  item: t => { bell(74 + Math.floor(Math.random() * 3) * 2, t, .07, .4); },
  four: t => { duckMusic(3, .3); [64, 68, 71, 75].forEach((m, i) => { bell(m + 12, t + i * .06, .11, 1.6); brass(m, t + .02, .9, .028); }); },
  slash: t => { noise(t, .28, { f: 7000, to: 900, v: .3, wet: .5 }); tone(2400, t, .2, { type: 'sawtooth', v: .05, to: 200 }); tone(70, t + .03, .4, { v: .45, to: 38 }); },
  five: t => { duckMusic(8, .06); const C = [[50, 57, 62, 66, 69, 73], [55, 62, 66, 69, 74, 78], [57, 64, 67, 73, 76, 81], [62, 66, 69, 74, 78, 86]]; C.forEach((c, k) => c.forEach((m, i) => { brass(m, t + k * .42, k === 3 ? 3.2 : .5, .03); bell(m + 12, t + k * .42 + i * .03, .06, 2.4, (i - 2.5) / 4); })); tone(37, t + 1.26, 2.4, { v: .5 }); noise(t + 1.26, 2.8, { type: 'highpass', f: 5000, v: .11, wet: .8 }); for (let i = 0; i < 30; i++) bell(86 + [0, 4, 7, 11, 12, 16][i % 6], t + 1.6 + i * .08, .035, .8, Math.sin(i * 1.7)); },
  star: (t, i = 0) => { bell(81 + i * 2, t, .13, 1.1); noise(t, .08, { f: 6000, v: .07 }); },
  pop: t => { noise(t, .06, { f: 700, v: .45 }); tone(320, t, .1, { v: .35, to: 900 }); noise(t + .06, .9, { type: 'highpass', f: 5000, v: .07 }); },
  murmur: (t, f) => { tone(f, t, .05, { type: 'triangle', v: .05, lp: 1400, to: f * .93 }); },
  poke: t => { tone(560, t, .06, { type: 'triangle', v: .1, to: 900 }); bell(88, t + .04, .05, .4); },
  flirt: t => { tone(420, t, .1, { type: 'triangle', v: .13, to: 980 }); [76, 81, 88].forEach((m, i) => bell(m, t + .07 + i * .06, .08, .7)); },
  // missions
  crew: t => { [43, 46, 48, 49, 50].forEach((m, i) => { tone(mtof(m), t + i * .17, .2, { type: 'triangle', v: .3, lp: 900 }); if (i % 2) noise(t + i * .17, .03, { f: 2300, q: 3, v: .2, wet: .3 }); }); brass(62, t + .9, .3); brass(65, t + .9, .3); brass(69, t + .9, .3); },
  stamp: t => { noise(t, .07, { f: 260, q: .8, v: .5 }); tone(90, t, .16, { v: .4, to: 48 }); noise(t + .01, .02, { f: 2800, v: .12 }); },
  caught: t => { duckMusic(2.4, .15); for (let i = 0; i < 3; i++) { tone(620, t + i * .44, .22, { type: 'square', v: .05, to: 920, lp: 2400 }); tone(920, t + .22 + i * .44, .22, { type: 'square', v: .05, to: 620, lp: 2400 }); } noise(t + 1.35, .25, { f: 1900, q: 9, v: .3, wet: .5 }); tone(170, t + 1.35, .5, { type: 'triangle', v: .25, to: 120, wet: .4 }); },
  gift: t => { noise(t, .22, { f: 3200, to: 6400, q: 1.5, v: .09 }); [76, 81, 85, 88].forEach((m, i) => bell(m, t + .12 + i * .07, .07, .7)); },
  hello: t => { tone(620, t, .07, { type: 'triangle', v: .08, to: 820 }); tone(820, t + .08, .1, { type: 'triangle', v: .07, to: 700 }); },
};
export function play(name, ...a) { if (!ac || ac.state !== 'running' || !st.sound) return; try { S[name](ac.currentTime + .005, ...a); } catch (e) { console.warn('sound', name, e.message); } }

// --- music: a small lounge trio that changes style with the room ---------
// chords as [root, shape]; each room has its own loop, tempo and groove
const Q = { maj9: [4, 7, 11, 14], m9: [3, 7, 10, 14], d13: [4, 10, 14, 21], dalt: [4, 10, 13, 20], six: [4, 7, 9, 14], hd: [3, 6, 10, 15], m6: [3, 7, 9, 14] };
const SONG = {
  hall: { bpm: 92, swing: .64, c: [[53, 'maj9'], [50, 'dalt'], [55, 'm9'], [48, 'd13'], [57, 'm9'], [50, 'dalt'], [55, 'm9'], [48, 'd13'], [58, 'maj9'], [51, 'd13'], [57, 'm9'], [50, 'dalt'], [55, 'm9'], [48, 'd13'], [53, 'six'], [48, 'dalt']] },
  slot: { bpm: 126, swing: .62, c: [[48, 'six'], [57, 'm9'], [50, 'm9'], [55, 'd13'], [52, 'm9'], [57, 'dalt'], [50, 'm9'], [55, 'd13'], [53, 'maj9'], [54, 'hd'], [48, 'six'], [57, 'dalt'], [50, 'd13'], [55, 'd13'], [48, 'six'], [55, 'dalt']] },
  pachi: { bpm: 118, swing: .5, c: [[53, 'maj9'], [55, 'd13'], [52, 'm9'], [57, 'm9'], [50, 'm9'], [55, 'd13'], [48, 'maj9'], [49, 'd13']] },
  velvet: { bpm: 68, swing: .6, c: [[49, 'm9'], [54, 'm9'], [56, 'dalt'], [49, 'm6'], [57, 'maj9'], [50, 'maj9'], [51, 'hd'], [56, 'dalt']] },
};
let motif = [];
function schedule() {
  if (ac.state !== 'running') { nextBar = Math.max(nextBar, ac.currentTime + .1); return; }
  if (nextBar < ac.currentTime - .3) nextBar = ac.currentTime + .05;
  while (nextBar < ac.currentTime + .35) nextBar += playBar(nextBar);
}
function playBar(t0) {
  const s = SONG[room] || SONG.hall, beat = 60 / s.bpm, [root, q] = s.c[bar % s.c.length], next = s.c[(bar + 1) % s.c.length][0], sh = Q[q], o = mus;
  const at = e => t0 + (Math.floor(e / 2) + (e % 2 ? s.swing : 0)) * beat;    // e counts eighths
  const ep = (m, t, len, v) => { tone(mtof(m), t, len, { v, a: .006, out: o, wet: .25 }); tone(mtof(m) * 2, t, len * .5, { v: v * .22, out: o }); tone(mtof(m) * 7, t, .08, { v: v * .08, out: o }); };
  const kick = (t, v = .35) => tone(120, t, .16, { v, to: 44, out: o }), hat = (t, v = .05, l = .05) => noise(t, l, { type: 'highpass', f: 8000, v, out: o }), snare = (t, v = .12) => { noise(t, .16, { f: 2200, q: .6, v, out: o }); tone(190, t, .08, { v: v * .7, out: o }); };
  const bass = (m, t, len, v = .26) => { while (m > 47) m -= 12; tone(mtof(m), t, len, { type: 'triangle', v, out: o, lp: 900 }); tone(mtof(m), t, len, { v: v * .6, out: o }); };
  const r = Math.random;
  if (room === 'pachi') {
    for (const e of [0, 2, 4, 6]) kick(at(e), .3); for (const e of [2, 6]) snare(at(e), .1); for (let e = 0; e < 8; e++) hat(at(e), e % 2 ? .06 : .025, .04);
    for (const e of [0, 1, 3, 4, 6, 7]) bass(root + (e % 3 === 1 ? 12 : 0) + (e === 7 ? 7 : 0), at(e), beat * .42, .24);
    for (const e of [1, 4, 7]) sh.forEach(n => tone(mtof(root + 12 + n), at(e), .22, { type: 'sawtooth', v: .017, out: o, lp: 3000 }));
  } else if (room === 'velvet') {
    kick(at(0), .22); hat(at(4), .03, .2); noise(at(2), .3, { f: 4500, q: .5, v: .02, a: .08, out: o }); noise(at(6), .3, { f: 4500, q: .5, v: .02, a: .08, out: o });
    bass(root, at(0), beat * 2.4, .28); bass(root + 7, at(5), beat * 1.2, .2);
    sh.forEach((n, i) => { ep(root + n + 7 - 7 + 0, at(0) + i * .03, beat * 3.6, .05); for (const d of [-9, 9]) tone(mtof(root + n), at(0), beat * 4.2, { type: 'sawtooth', v: .006, a: beat, det: d, out: o, lp: 900 }); });
  } else {
    const walk = [root, root + sh[0], root + 7, next + (r() < .5 ? 1 : -1)];
    walk.forEach((m, i) => bass(m, at(i * 2), beat * .85));
    for (let e = 0; e < 8; e++) if (e % 2 === 0 || e % 4 === 3) hat(at(e), e % 4 === 2 ? .055 : .035, .07);
    if (room === 'slot') { for (const e of [0, 4]) kick(at(e), .2); for (const e of [2, 6]) snare(at(e), .07); } else { noise(at(2), .2, { f: 3500, q: .5, v: .025, a: .05, out: o }); noise(at(6), .2, { f: 3500, q: .5, v: .025, a: .05, out: o }); }
    for (const e of [[0, 3], [1, 4], [3, 6], [1]][Math.floor(r() * 4)]) sh.forEach(n => ep(root + n + (root > 55 ? 0 : 12) - 0, at(e), beat * 1.1, .035));
  }
  // a melody made of chord tones; the shape returns every fourth bar so it can be recognised
  const every = room === 'velvet' ? 2 : 1;
  if (bar % (4 * every) === 0 || !motif.length) motif = [0, 1, 2, 3].map(() => { const n = 2 + Math.floor(r() * 3), a = []; let e = Math.floor(r() * 3); while (a.length < n && e < 8) { a.push([e, Math.floor(r() * 5)]); e += 1 + Math.floor(r() * 3); } return a; });
  if (Math.floor(bar / 8) % 2 === 0 || room !== 'hall') for (const [e, k] of motif[bar % 4]) {
    const m = root + [0, ...sh][k] + (root > 53 ? 12 : 24);
    if (room === 'pachi') { tone(mtof(m), at(e), .2, { type: 'square', v: .022, out: o, lp: 4500, wet: .3 }); } else { tone(mtof(m), at(e), beat * .8, { v: .05, out: o, wet: .4 }); tone(mtof(m) * 4, at(e), .15, { v: .014, out: o, wet: .4 }); }
  }
  bar++;
  return beat * 4;
}
