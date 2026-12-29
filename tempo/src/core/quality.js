// How much picture this machine can afford. Five steps, chosen from how long its frames really take, never from its name: `full` is the game as it is meant to look, and a machine that holds
// 60 frames a second never leaves it. The others show the same things, only softer and with fewer drones in the floor's mirror. Everything a step changes can change in the middle of a
// fight, without a shader being built.
//   ?quality=full | high | medium | low | lowest   stay on that one     ?quality=auto   choose by itself, and forget what was found last time
// The Escape menu has the same choice (ui/bindsPage.js): a step to stay on (hold), or this file's own judgement (auto), which is the default. That choice is kept for the next visit, apart from
// what auto has found. What the address asks for comes before it, for as long as the address does, and is not kept.
//
// First on the title, where the opening's first view stands still behind the black (settle), then all through the fight (frame). What was found is kept for the next visit.
import { params } from './config.js';

// pixels: share of the window's width and height that is drawn, and stretched over it (the HUD is not part of that). mirror: the same for the floor's mirror. drones: the share of the boss's that are in the mirror.
// sparks: how many of every hundred, in the hundredths. echo: do sparks, smoke and glow show in the mirror. shadows: draw them again every so many frames. cost: the time a frame takes the graphics chip, against full (measured)
export const STEPS = [
  { name: 'full', pixels: 1, mirror: 0.5, drones: 1, sparks: 1, echo: true, shadows: 1, cost: 1 },
  { name: 'high', pixels: 0.85, mirror: 0.45, drones: 0.6, sparks: 0.85, echo: true, shadows: 1, cost: 0.81 },
  { name: 'medium', pixels: 0.7, mirror: 0.4, drones: 0.45, sparks: 0.7, echo: false, shadows: 1, cost: 0.64 },
  { name: 'low', pixels: 0.58, mirror: 0.36, drones: 0.35, sparks: 0.55, echo: false, shadows: 2, cost: 0.54 },
  { name: 'lowest', pixels: 0.46, mirror: 0.33, drones: 0.25, sparks: 0.4, echo: false, shadows: 2, cost: 0.48 },
];
const LINES = 600;                          // however low the step, never fewer lines than this
const STORE = 'tempo.quality', VERSION = 1;          // what auto has found
const CHOICE = 'tempo.quality.choice';               // the step picked in the menu, by name. Nothing there, or a name there is no step for: auto
const SLOW = 18.5;                          // ms: a frame longer than this, on average, is a machine that does not hold 60
const ROOM = 11.5;                          // ms: what a frame may take on the next step up, by estimate, for that step to be tried
const WINDOW = 0.8, PATIENCE = 10;          // s of frames that are judged together; s of room to spare before a step up

export function createQuality({ R, apply }) {
  const gpu = R.renderer.backend.device || null, info = gpu && gpu.adapterInfo, who = [R.backend, info && info.vendor, info && info.architecture].join(' '), asked = (params.get('quality') || '').toLowerCase();
  const area = () => { const d = Math.min(devicePixelRatio || 1, 2); return innerWidth * innerHeight * d * d; };
  let at = 0, dirty = false, n = 0, sum = 0, work = 0, over = 0, room = 0, tried = 0, wait = 6, chip = 0, asking = false, before = null, rest = 0; const shut = new Set();
  const named = (name) => STEPS.findIndex((s) => s.name === name), read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } }, keep = (key, v) => { try { if (v) localStorage.setItem(key, JSON.stringify(v)); else localStorage.removeItem(key); } catch { /* chosen or found again next time */ } };
  const byAddress = asked === 'auto' || named(asked) >= 0, saved = byAddress ? null : read(CHOICE);
  let held = byAddress ? named(asked) : saved && typeof saved === 'object' ? named(saved.step) : -1, address = byAddress; const told = new Set(), tell = () => { for (const f of told) f(); };      // held: the step to stay on, or -1: auto
  if (asked === 'auto') keep(STORE, null);
  if (held >= 0) at = held;
  else try { const s = JSON.parse(localStorage.getItem(STORE)); if (s && s.version === VERSION && s.who === who && STEPS[s.step] && Math.abs(Math.log(s.area / area())) < 0.3) at = s.step; } catch { /* unreadable: from the top */ }

  const api = {
    steps: STEPS, log: [],
    /** 'auto', or the name of the step it is held on. address: that came from ?quality= and not from the menu */
    get choice() { return held < 0 ? 'auto' : STEPS[held].name; }, get address() { return address; }, get forced() { return held >= 0; },
    onChange(f) { told.add(f); return () => told.delete(f); },
    /** Stay on a step, by name, now and on the next visits. */
    hold(name) { const k = named(name); if (k < 0) return; held = k; address = false; keep(CHOICE, { step: name }); rest = 0; before = null; api.set(k, 'picked'); tell(); },
    /** Back to judging by the frames, now and on the next visits. From the top, with all it had found forgotten: it goes down within seconds, and up only after a long while (on WebGL2 never) */
    auto() { held = -1; address = false; keep(CHOICE, null); keep(STORE, null); shut.clear(); rest = chip = over = room = n = sum = work = 0; tried = 99; wait = 6; before = null; api.set(0, 'auto'); tell(); },
    get step() { return at; }, get name() { return STEPS[at].name; }, get chip() { return chip; },
    /** share of the window's lines that is drawn */
    get pixels() { return api.share(at); },
    share(k) { return Math.min(1, Math.max(STEPS[k].pixels, LINES / Math.max(1, innerHeight * Math.min(devicePixelRatio || 1, 2)))); },
    set(k, why = 'asked') {
      k = Math.max(0, Math.min(STEPS.length - 1, k)); if (k === at) return; api.log.push({ at: Math.round(performance.now()), from: STEPS[at].name, to: STEPS[k].name, why }); at = k; n = sum = work = over = room = 0; wait = 6; before = null; apply(STEPS[at], api.pixels);
      if (held < 0) keep(STORE, { version: VERSION, who, area: area(), step: at }); tell();
    },
    /** After every frame of the game. dt: s since the one before; js: ms this one took the processor. Returns true when a step was taken. */
    frame(dt, js) {
      if (api.forced) return false;
      if (gpu && !asking && n % 8 === 0) { asking = true; const t = performance.now(); gpu.queue.onSubmittedWorkDone().then(() => { const ms = performance.now() - t; chip += (ms - chip) * (chip ? 0.25 : 1); asking = false; }, () => {}); }
      if (dt > 0.3) { n = sum = work = 0; wait = 6; return false; }      // the page was hidden, or something held it up once: no measure of anything
      if (wait > 0) { wait--; return false; }                             // the first frames on a new step make its pictures
      n++; sum += dt; work += js; tried += dt; if (sum < WINDOW || n < 8) return false;
      const ms = sum / n * 1000, own = work / n, busy = Math.max(own, gpu ? chip : ms), s = sum; n = sum = work = 0;
      // Did the last step down help? If not, something else is the brake (the processor, another program), and the better picture costs nothing: back to it, and no more tries for a while
      if (before) { const b = before; before = null; if (ms > b.ms * 0.94 && ms > SLOW) { rest = 45; api.set(b.step, `no use: ${b.ms.toFixed(1)} ms, then ${ms.toFixed(1)}`); return true; } }
      rest = Math.max(0, rest - s);
      // Slow, and it is the chip that is slow. Not when a browser held at 30 frames by a power setting, or a 50 Hz screen, leaves time to spare, and not when our own script fills the frame: no step makes that shorter
      if (ms > SLOW && busy > ms * 0.55) {
        if (rest > 0 || own > ms * 0.7) { over = 0; return false; }
        room = 0; if (++over < 2 && ms < 30) return false; if (at === STEPS.length - 1) return false;
        if (tried < 20) shut.add(at); let k = at + 1; while (k < STEPS.length - 1 && k < at + 2 && ms * STEPS[k].cost / STEPS[at].cost > 16) k++;      // straight to the step that should do, but no more than two at once. One that was tried for less than 20 s and did not hold is not tried again
        const was = at; api.set(k, `${ms.toFixed(1)} ms a frame`); before = { ms, step: was }; return true;
      }
      over = 0; if (at === 0 || shut.has(at - 1) || !gpu) return false;
      if (Math.max(own, Math.min(chip, ms) /* it counts the frames that queue up as well, and none takes longer than the time between two */ * STEPS[at - 1].cost / STEPS[at].cost) < ROOM && ms < SLOW) { room += s; if (room > PATIENCE) { tried = 0; api.set(at - 1, `${chip.toFixed(1)} ms of the chip`); return true; } } else room = 0;
      return false;
    },
  };
  tried = 99; apply(STEPS[at], api.pixels); addEventListener('resize', () => { apply(STEPS[at], api.pixels); tell(); });      // the fewest lines are a larger share of a smaller window
  return api;
}
