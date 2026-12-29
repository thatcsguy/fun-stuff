// Puts the pieces together: the frame, the game, the sound, the menus.
//   ?ride=ghost  begin there (or a number, 1 to 6), at the pace it has when one gets there on foot    &pace=0  gently; seconds already run, so 400 is the second time round
//   ?go  skip the title    ?bot  it plays itself    ?seed=4    ?mute    ?low  soft picture    ?at=40  forty seconds in    ?teach  show the hints again    ?sound  a line about the sound, for a phone that stays silent
import { Game, RIDES, TIMES } from './game.js';
import { listen } from './input.js';
import { createUI } from './ui.js';
import { Scene } from './ui/scene.js';
import { surround, turnMe } from './ui/front.js';

const q = new URLSearchParams(location.search), $ = (id) => document.getElementById(id), frame = $('frame'), WIDEST = 0.62;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('fmm.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('fmm.' + k, JSON.stringify(v)); } catch { /* private window */ } } };
if (q.has('teach')) store.set('learned', {});
const sound = q.has('mute') ? null : import('./audio.js').then((m) => m.createAudio({ base: './assets/', silentSwitch: 'ignore' })).catch((e) => { console.warn('no sound', e); return null; });
const game = new Game($('film'), { quality: q.has('low') ? 'low' : q.has('hold') ? 'high' : 'auto' }), seed = () => q.has('seed') ? +q.get('seed') : undefined;
let ui = null, scene = null, unlocked = false;
const app = { game, audio: null, store, state: 'load', paused: false, times: TIMES, look0: structuredClone(game.look), first: 'midway', touch: matchMedia('(pointer: coarse)').matches, calm: store.get('calm', matchMedia('(prefers-reduced-motion: reduce)').matches),
  /** From the title he simply sets off; from anywhere else the iris opens on a new run. */
  async play(ride) {
    app.unlock(); const id = ride ?? app.first, bot = q.has('bot') && !q.has('title'); app.paused = false; app.audio?.resume?.();
    if (scene.mode === 'title' && id === 'midway' && !app.from) { app.state = 'run'; ui.show('run'); scene.start(); app.audio?.music?.('start', { fade: .3, atBar: false, then: 'midway' }); ui.event('start', { ride: id }); return; }
    if (app.busy) return; if (!game.rides.has(id)) { app.busy = true; ui.show('load'); await game.need(id); app.busy = false; }
    app.state = 'run'; scene.set('play'); scene.iris(0.3, 0.02); ui.show('run'); game.start({ ride: id, seed: seed(), bot, from: id === app.first ? app.from : 0 }); scene.carpet(); app.audio?.music?.('start', { fade: .2, atBar: false, then: id }); tidy();
  },
  /** on: stop. off: three, two, one. */
  pause(on = !app.paused) {
    if (app.state !== 'run' || game.state !== 'run') return; if (on) { if (app.paused && ui.now !== 'count') return; app.paused = true; app.audio?.pause?.(); ui.show('pause'); } else if (app.paused) ui.show('count');
  },
  go() { app.paused = false; app.audio?.resume?.(); ui.show('run'); },
  async title() {
    app.paused = false; app.audio?.resume?.(); if (!game.rides.has('midway')) { ui.show('load'); await game.need('midway'); } app.state = 'title'; game.start({ ride: 'midway', seed: seed() }); scene.title(); app.audio?.music?.('title'); ui.show('title'); tidy();
  },
  setSound(on) { store.set('sound', on); app.audio?.setSfx?.(on ? .9 : 0); }, setMusic(on) { store.set('music', on); app.audio?.setMusic?.(on ? .8 : 0); }, setCalm(on) { app.calm = on; store.set('calm', on); app.still(); }, still() { game.calm = app.calm; game.film.u.calm.value = app.calm ? 0 : 1; document.documentElement.classList.toggle('calm', app.calm); },
  /** Browsers keep quiet until they are touched. */
  unlock() { if (unlocked || !app.audio) return; unlocked = true; app.setSound(store.get('sound', true)); app.setMusic(store.get('music', true)); Promise.resolve(app.audio.unlock?.()).then(() => { if (app.state === 'title') app.audio.music?.('title'); }); },
};
/** Two rides at most stay in memory. */
function tidy() { const s = game.sim; setTimeout(() => { if (game.sim === s && game.state !== 'caught') game.forget([...new Set([app.first, s.ride.id, s.course.upNext(), ...s.course.rides.map((r) => r.id)])]); }, 1500); }
function fit() {
  const W = innerWidth, H = innerHeight, w = Math.min(W, Math.round(H * WIDEST)), h = Math.min(H, Math.round(w * 2.4)); app.turned = app.touch && W > H && H < 500; document.body.classList.toggle('turned', app.turned);
  frame.style.width = w + 'px'; frame.style.height = h + 'px'; frame.classList.toggle('boxed', w < W); game.fit(w, h, devicePixelRatio || 1); ui?.fit?.(w, h); surround($('front'), W, H, w, h, app); if (app.turned) { turnMe($('turn')); app.pause(true); } if (app.paused && game.sim) game.frame(0);
}
ui = createUI(app, $('ui')); scene = new Scene(app); app.scene = scene; app.still(); addEventListener('resize', fit); fit(); ui.show('load');
listen(document.body, (k, from) => { app.unlock(); if (from) app.touch = from === 'touch'; if (app.turned || ui.press?.(k, from)) return; if (k === 'pause') app.pause(); else if (k === 'mute') { const on = !(store.get('sound', true) || store.get('music', true)); app.setSound(on); app.setMusic(on); } else if (app.state === 'run' && !app.paused) game.press(k); });
addEventListener('keydown', (e) => { if (e.code === 'Tab') document.documentElement.classList.add('keys'); }, true); addEventListener('pointerdown', () => document.documentElement.classList.remove('keys'), true);
for (const n of ['pointerup', 'touchend', 'keydown']) addEventListener(n, () => app.unlock(), { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (document.hidden) { app.pause(true); app.audio?.pause?.(); } else { if (!app.paused) app.audio?.resume?.(); else if (game.sim) game.frame(0); } }); addEventListener('blur', () => { if (!q.has('hold') && app.state === 'run') app.pause(true); });
game.on['*'] = (type, e) => { if (app.state === 'title') return; if (type === 'over') { app.state = 'over'; scene.end(); } else if (type === 'caught') game.need(app.first); ui.event?.(type, e); };

// a phone may take the graphics away while the page is hidden: begin again at the gate
$('film').addEventListener('webglcontextlost', (e) => { e.preventDefault(); app.pause(true); }); $('film').addEventListener('webglcontextrestored', () => location.reload());

// what there is to fetch, for the lollipop
const NAMES = { midway: 'fair', love: 'tunnel tunneloflove', funhouse: 'fun house', bigtop: 'circus top', ghost: 'ghosts ghostride haunted', coaster: 'rollercoaster' }, asked = (q.get('ride') ?? q.get('area') ?? '1').toLowerCase().replace(/[^a-z0-9]/g, '');
const first = RIDES[+asked - 1] ?? RIDES.find((r) => r === asked || NAMES[r].split(' ').includes(asked)) ?? (console.warn('no ride called', asked, '- there are', RIDES.join(', ')), 'midway');
app.first = first; app.from = q.has('pace') ? Math.max(0, +q.get('pace') || 0) : RIDES.indexOf(first) * 60; app.practice = first !== 'midway' || app.from > 0 || q.has('at'); { let all = 0, have = 0; const put = game.stage.sheet; game.stage.sheet = function (...a) { have++; if (all) ui.progress(Math.min(1, have / all)); return put.apply(this, a); }; const list = await Promise.all(['./assets/art/cast.json', `./assets/art/${first}.json`, './assets/ui/cast.json'].map((f) => fetch(f).then((r) => r.json()).then((j) => Object.keys(j).length).catch(() => 0))); all = list.reduce((a, b) => a + b, 0) || 1; app.loaded = () => { game.stage.sheet = put; ui.progress(1); }; }
await Promise.all([game.boot(), scene.load(), game.need(first), sound?.then((a) => { app.audio = game.audio = a; })]); if (game.rides.size === 0) throw new Error('no ride'); app.loaded(); app.audio?.load?.(['title', 'start', first]);
if (q.has('go') || q.has('at') || (q.has('bot') && !q.has('title')) || (q.has('hold') && !q.has('title'))) await app.play(first); else await app.title();
if (q.has('at')) { const { pilot } = await import('./pilot.js'), fly = pilot(game.sim), to = +q.get('at'); while (game.sim.t < to && !game.sim.over) { fly(); game.sim.step(1 / 60); } game.sim.take(); for (const r of game.sim.course.rides) await game.need(r.id); game.sky(game.sim.ride.id); game.setLook(game.sim.ride.id, 1); ui.reink(game.sim.ride.id, true); if (!q.has('bot') && !q.has('hold')) { game.sim.grace = 2; game.frame(0); app.pause(true); } } // a look at where he is, then three, two, one
window.__fmm = { game, app, ui, scene, ready: true };
if (q.has('sound')) { const el = document.createElement('pre'); el.id = 'soundline'; el.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99;margin:0;padding:8px 10px 22px;font:12px/1.5 monospace;color:#fff;background:#000c;pointer-events:none;white-space:pre-wrap'; document.body.append(el); setInterval(() => { const a = app.audio, s = a?.state(), p = a?.session(); el.textContent = !a ? 'no sound engine' : `engine ${s.ctx}   level ${a.level().toFixed(2)}   cue ${s.cue ?? '-'}\nsession ${p.type}   beside ${p.beside}   ios ${p.ios}\nformat ${s.format || '-'}   effects ${s.sfx}   music ${store.get('music', true)}   sound ${store.get('sound', true)}`; }, 250); }
let was = performance.now(); if (!q.has('hold')) requestAnimationFrame(function tick(t) { requestAnimationFrame(tick); const dt = Math.min(0.1, (t - was) / 1000); was = t; if (app.turned) return; if (!app.paused) game.frame(dt); ui.frame?.(dt); });
