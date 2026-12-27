// Keeps the game running well on whatever it finds: picks the quality at the start, then trades resolution, then quality, for frame rate,
// and picks up where it was if the graphics card drops out.
import { QUALITY } from './render.js';
import { trouble } from './load.js';
import { ask } from './bench.js';
const TIERS = ['low', 'med', 'high'], $ = (s) => document.querySelector(s);

const SLOW = 5.2; // ms for js/bench.js's piece of script. An RTX 3080 Ti's companion, a Ryzen 5800X, takes 1.6 to 2.6 even when busy. A script frame of 7 ms there is 16 at this speed
// built-in graphics take their memory from the computer's own. With 8 GB of that, or less, only low fits
const roomy = (gpu) => { const m = navigator.deviceMemory || 16; return m > 4 && !(m <= 8 && /intel(?!.*arc.*\b[ab]\d{3})|radeon(\(tm\))? (vega \d+ )?graphics|adreno/i.test(gpu)); };

// measured on an RTX 3080 Ti: see README. A GTX 1060 has about a seventh of its speed, a laptop's built-in graphics a twentieth or less.
export async function bench() {
  const r = await ask(); if (r.gpu === 'none') return { ...r, name: 'low' }; if (r.soft) return { ...r, name: 'low' }; const { fill: g, draws: d, script: s, gpu } = r;
  const cpu = s < SLOW ? 2 : 0 /* medium sends nearly as many draws as high, so it would not help */, card = g < 1.6 && d < 9 ? 2 : g < 5 && d < 24 ? 1 : 0; return { ...r, name: TIERS[Math.min(cpu, card, roomy(gpu) ? 2 : 0)] };
}

export class Pace {
  // auto: the player has not chosen a quality, so it may be changed for them
  constructor(game, auto, store, gpu) { this.g = game; this.auto = auto; this.store = store; this.gpu = gpu; this.long = this.easy = this.card = 0; this.F = []; this.S = []; this.sum = 0; this.bad = this.good = this.floor = 0; this.wait = 5; this.trial = null; this.cuts = []; this.log = []; this.max = game.stage.q.scale; this.n = 0; this.lid = 9; this.lidN = 0; }
  reset() { this.n = 0; this.lid = 9; this.F.length = this.S.length = 0; this.sum = this.bad = this.good = 0; this.trial = null; }
  to(s, why) { const st = this.g.stage; s = Math.min(this.max, Math.max(this.min, s)); if (Math.abs(s - st.scale) < .01) return false; this.log.push([+this.g.time.toFixed(1), why, +st.scale.toFixed(2), +s.toFixed(2)]); st.scale = s; st.alloc(); return true; }
  get min() { return Math.min(this.max, Math.max(.42, this.max * .55)); }
  // one frame took `ms`, of which the script `cpu`; gpu is the graphics card's own time or 0 if it cannot be asked
  frame(ms, cpu, gpu) {
    if (ms > 250) { if (++this.long < 3) return; ms = Math.min(ms, 600); } else this.long = 0; this.F.push(ms); this.S.push(cpu); this.sum += ms; if (this.sum < 600 || this.F.length < 6) return;
    const mid = (a) => { a.sort((x, y) => x - y); return a[a.length >> 1]; }, m = mid(this.F), s = mid(this.S); this.F.length = this.S.length = 0; this.sum = 0; this.n++; const st = this.g.stage;
    this.card = gpu; if (m > 18.8) { this.easy = Math.max(0, this.easy - 10);
      this.good = 0; this.bad++; if (this.trial) { this.to(this.trial.from, 'too much'); this.trial = null; this.wait = Math.min(100, this.wait * 2); this.bad = 0; return; }
      if (this.bad < 2) return; this.bad = 1;
      if (gpu && gpu < 11 && s < 11) { this.floor = 0; return; } // a slow screen, or a machine busy with something else: nothing here to save
      const heavy = s > m * .75; if (!heavy) { const c = this.cuts; if (c.length > 1 && m > c[0].m * .93) { this.to(c[0].s, 'no use'); this.cuts = []; this.stuck = 6; this.floor += 2; } else if (!(this.stuck-- > 0) && st.scale > this.min + .01) { c.push({ m, s: st.scale }); this.lid = st.scale; this.lidN = this.n; const big = this.n < 20 || m > 33; /* a big step only at the start of a place or when it really stutters: small ones cannot be seen */ this.to(st.scale * (big ? Math.min(.92, Math.max(.72, Math.sqrt(15 / m))) : .94), 'slow'); this.wait = Math.max(this.wait, 8); return; } }
      if (m > 21 && ++this.floor > (m > 45 ? 1 : 4)) { this.floor = 0; this.down(m); }
    } else {
      if (this.auto && s < 6 && st.scale > this.max - .01 && ++this.easy === 300) this.store.set('cap', null); /* three good minutes: whatever slowed it down before was passing */
      this.bad = 0; this.cuts = []; this.floor = Math.max(0, this.floor - 1); if (this.trial) { if (++this.trial.n > 4) { this.trial = null; this.wait = 6; } return; }
      if (++this.good >= this.wait && st.scale < this.max - .01 && !this.g.cam.shot && !(gpu > 14)) { this.good = 0; const from = st.scale, k = Math.min(this.max / from, 1.06); if (from * k > this.lid * .97 && this.n - this.lidN < 100) { this.good = this.wait; return; } /* that much was too much within the last minute */ if (this.to(from * k, 'better')) this.trial = { from, n: 0 }; }
    }
  }
  // a step up, only between places: a good minute with room to spare, on a machine that has the memory
  rise() { const n = TIERS[TIERS.indexOf(this.g.qName) + 1]; if (!this.auto || !n || this.easy < 100 || !(this.card > 0 && this.card < 6) || !roomy(this.gpu)) return; this.easy = 0; this.log.push([+this.g.time.toFixed(1), 'quality', this.g.qName, n, 0]); this.g.setQuality(n); this.max = QUALITY[n].scale; this.g.stage.scale = Math.min(this.max, Math.max(this.g.stage.scale, this.max)); this.g.stage.alloc(); this.reset(); this.cuts = []; }
  // a step down in quality, while playing. What can only be built with a zone changes at the next one.
  down(m) { const i = TIERS.indexOf(this.g.qName); if (!this.auto || i < 1 || (this.g.takeover && m < 34) /* in the flight only when it must: the change itself can be seen */) return; const n = TIERS[m > 60 ? 0 : i - 1]; this.easy = 0; this.log.push([+this.g.time.toFixed(1), 'quality', this.g.qName, n, Math.round(m)]); this.store.set('cap', { name: n, gpu: this.gpu, at: Date.now() }); this.g.setQuality(n); this.max = QUALITY[n].scale; this.reset(); this.cuts = []; }
}

export const tiers = TIERS;
// what to start with: the address, then the player's own choice, then the measurement, held down for two days if it proved too much last time
export async function choose(Q, store) {
  if (QUALITY[Q.get('q')]) return { name: Q.get('q'), auto: false }; const own = store.get('q', 'auto'); if (QUALITY[own]) return { name: own, auto: false };
  let b; try { b = await bench(); if (b.name !== 'high' && !b.soft && b.gpu !== 'none') { const c = await bench(); if (TIERS.indexOf(c.name) > TIERS.indexOf(b.name)) b = c; } /* another program may have been in the way */ } catch (e) { b = { name: 'med', gpu: '', err: e.message }; } const c = store.get('cap', null); let name = b.name; if (c && c.gpu === b.gpu && Date.now() - c.at < 2 * 864e5 && TIERS.indexOf(c.name) < TIERS.indexOf(name)) name = c.name; return { ...b, name, auto: true };
}

// ---- the graphics card dropping out: keep the place, load the page again, go on from there
const KEY = 'hatchling.resume';
export const resume = () => { try { const r = JSON.parse(sessionStorage.getItem(KEY)); return r && r.zone && Date.now() - r.at < 9e5 ? r : null; } catch { return null; } };
export const resumed = () => { try { const r = JSON.parse(sessionStorage.getItem(KEY)); sessionStorage.setItem(KEY, JSON.stringify({ falls: r.falls })); } catch { /* nothing kept */ } };
// Chrome refuses 3D to a page whose graphics process has died twice in a short time, for about two minutes. Nothing can be done but wait, so wait, and go on by itself
export function sitOut(say) { trouble('wait', say); const free = () => { const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return false; const l = gl.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); return true; }; const go = () => { if (free()) location.reload(); }; setInterval(go, 5000); addEventListener('focus', go); }
export const fellLately = () => { try { return ((JSON.parse(sessionStorage.getItem(KEY)) || {}).falls || []).some((t) => Date.now() - t < 18e4); } catch { return false; } };
export function guard(game, cv, store) {
  cv.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); if (game.dead) return; game.dead = true; console.info('[graphics] lost'); if (game.ended) { document.querySelector('.still').src = 'ui/title-1.webp'; document.body.classList.add('dark'); return; } /* the story is over: a still picture under the name, and nothing begins again */ const p = game.player && game.player.p, now = Date.now(); let falls = []; try { falls = (JSON.parse(sessionStorage.getItem(KEY)) || {}).falls || []; } catch { /* none */ } falls = [...falls.filter((t) => now - t < 18e4), now];
    const at = !game.started ? game.back || null : game.loading ? { zone: game.going, beat: null } : { zone: game.zone.def.id, beat: game.beat, pos: game.control && p ? p.toArray() : null, yaw: game.robot.yaw, level: game.robot.levelT };
    try { sessionStorage.setItem(KEY, JSON.stringify({ ...at, growth: !game.started && game.back ? game.back.growth : game.pet && game.pet.growth, used: game.hint && game.hint.used, at: now, falls })); } catch { /* starts over */ }
    if (falls.length > 1 && game.pace && game.pace.auto) { const i = TIERS.indexOf(game.qName); if (i > 0) store.set('cap', { name: TIERS[i - 1], gpu: game.pace.gpu, at: now }); }
    try { game.audio.mute(true); } catch { /* no sound */ } $('#pause').classList.add('off'); $('#start').classList.add('off'); $('#load').classList.remove('off');
    const again = () => location.reload(); if (falls.length > 3) trouble('lost').then(again); else { trouble('lost', '', true); // coming back by itself, nothing to press
      cv.addEventListener('webglcontextrestored', () => setTimeout(again, 300)); setTimeout(again, 6000); }
  });
}
