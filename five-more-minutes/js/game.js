// The run on the screen: builds the park around the rules, moves the camera, and says what happened. Menus are ui.js; this knows nothing of them.
import { PerspectiveCamera, Vector3, WebGLRenderer, Color } from '../lib/three.module.js';
import { Stage } from './stage.js';
import { Film } from './film.js';
import { Figure } from './actors.js';
import { Sim, placeOf, TIMES } from './sim.js';
import { RIDES } from './course.js';
import { pilot } from './pilot.js';
import { SEG, PATH, LANE, lay } from './kit.js';

const V3 = (a) => new Vector3(...a), lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const VIEW = 132;
const LOOK = { inkA: [0.05, 0.615, 0.73], inkB: [0.93, 0.18, 0.07], gloom: [0.62, 0.74, 0.74], key: [1, 1, 1], haze: [0.16, 0.33, 0.34], far: [38, 125], bend: [0, -0.0009], spot: 1 };

/** What an obstacle sounds like as he comes up to it: [effect, seconds ahead, loudness]. */
const VOICE = { mover: { '': ['rush', 0.6, 0.5] }, slam: { midway: ['hammer', 0.2, 0.35], funhouse: ['glove', 0.2, 0.5], bigtop: ['cannon', 0.25, 0.35], ghost: ['ghost', 0.5, 0.45], coaster: ['clack', 0.2, 0.7], love: ['hoop', 0.4, 0.4] }, sweep: { love: ['splash', 0.4, 0.4], ghost: ['ghost', 0.6, 0.45], bigtop: ['whistle', 0.5, 0.45], funhouse: ['hoop', 0.4, 0.35] } };
export class Game {
  constructor(canvas, { audio = null, quality = 'auto' } = {}) {
    this.canvas = canvas; this.audio = audio; this.r = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' }); this.r.autoClear = false;
    this.stage = new Stage(); this.film = new Film(this.r, this.stage.noise); this.cam = new PerspectiveCamera(66, 0.5625, 0.3, 400);
    this.rides = new Map(); this.loading = new Map(); this.t = 0; this.scale = quality === 'low' ? 0.6 : 1; this.auto = quality === 'auto'; this.slow = 0; this.on = {}; this.look = structuredClone(LOOK); this.shake = 0; this.slip = 0; this.iris = 1; this.eye = { x: 0, y: 0, z: 0, tilt: 0 };
    this.clear = new Color(); this.segs = new Map(); this.things = new Map(); this.bits = []; this.state = 'idle'; this.film.show.samples = 4;
  }
  emit(type, o) { this.on[type]?.(o); this.on['*']?.(type, o); }
  // ------------------------------------------------ pictures
  async boot() { this.stage.tiles = new Set(await fetch('./assets/art/tiles.json').then((r) => r.json()).catch(() => [])); await this.stage.load('cast'); this.stage.first(this.r); this.boy = new Figure(this.stage, 'boy'); this.boy.pickCell = (n, i, count) => { const s = this.sim; if (n === 'jump' && s?.air) return s.vy > 5 ? Math.min(3, Math.floor(this.boy.t * 14)) : s.vy > -4 ? 4 : s.vy > -9 ? 5 : s.vy > -13 ? 6 : 7; if (n === 'roll' && s?.roll > 0) return Math.min(count - 1, Math.floor((1 - s.roll / 0.62) * count)); return i; }; this.mum = new Figure(this.stage, 'mum'); this.dad = new Figure(this.stage, 'dad'); this.boy.on = this.mum.on = this.dad.on = false; }
  /** Fetches a ride: its module and its pictures. Safe to call often. */
  need(id) {
    if (!id) return Promise.resolve(); if (this.loading.has(id)) return this.loading.get(id);
    const p = (async () => { const m = await import(`./biomes/${id}.js`); await this.stage.load(id); this.rides.set(id, m.default); if (this.state !== 'run') this.stage.first(this.r); this.warm = 2; })().catch((e) => { console.error('ride', id, e); this.loading.delete(id); });
    this.loading.set(id, p); return p;
  }
  forget(keep) { for (const id of [...this.rides.keys()]) if (!keep.includes(id)) { this.rides.delete(id); this.loading.delete(id); this.stage.drop(id); } }
  fit(w, h, dpr = 1) { this.size = [w, h, dpr]; const q = Math.min(dpr, 2) * this.scale, W = Math.max(2, Math.round(w * q)), H = Math.max(2, Math.round(h * q)); this.r.setPixelRatio(1); this.r.setSize(W, H, false); this.film.fit(W, H); this.cam.aspect = W / H; this.cam.fov = 66 + 10 * clamp((0.5625 - W / H) / 0.12); this.cam.updateProjectionMatrix(); this.stage.u.uAspect.value = W / H; this.stage.u.uTexel.value.set(1 / W, 1 / H); }

  // ------------------------------------------------ a run
  start({ seed = (Math.random() * 1e9) | 0, ride = 'midway', bot = false, from = 0 } = {}) {
    this.wipe(); this.sim = new Sim(seed, ride, from); this.fly = bot ? pilot(this.sim) : null; this.state = 'run'; this.over = 0; this.iris = 1; this.shake = 0; this.slip = 0; this.want = null; this.swell = 0; this.fell = false;
    this.boy.on = true; this.boy.play('run', true); this.mum.on = this.dad.on = true; this.chase = 1; this.eye = { x: 0, y: 0, z: 0, tilt: 0 }; this.setLook(ride, 1); this.sky(ride); this.audio?.music(ride); this.need(this.sim.course.upNext());
    this.emit('start', { ride });
  }
  wipe() { for (const g of this.segs.values()) this.stage.remove(g); this.segs.clear(); for (const o of this.things.values()) this.stage.remove(o.g); this.things.clear(); for (const b of this.bits) this.stage.remove(b.g); this.bits.length = 0; if (this.skyG) this.stage.remove(this.skyG); this.skyG = null; if (this.oldSky) this.stage.remove(this.oldSky); this.oldSky = null; }
  setLook(id, k) { const w = { ...LOOK, ...this.rides.get(id)?.look }; for (const n in w) { const a = this.look[n], b = w[n]; if (Array.isArray(b)) this.look[n] = b.map((x, i) => lerp(a[i], x, k)); else this.look[n] = lerp(a, b, k); } }
  sky(id) { if (this.skyG) this.stage.remove(this.skyG); const g = this.skyG = this.stage.group(); g.ride = id; this.rides.get(id)?.sky?.(g.place, g); g.follow = true; }

  build() {
    const { sim, stage } = this, c = sim.course;
    // stretches of path and scenery
    for (const r of c.rides) {
      const ride = this.rides.get(r.id); if (!ride) { this.need(r.id); continue; }
      for (let k = Math.max(0, Math.floor((sim.s - 12 - r.from) / SEG)); r.from + k * SEG < Math.min(r.to, sim.s + VIEW); k++) {
        const key = r.n + ':' + k; if (this.segs.has(key)) continue; const s = r.from + k * SEG, g = stage.group(s); g.ride = r.id; g.to = s + SEG; this.segs.set(key, g);
        let q = (r.n + 1) * 7919 + k * 104729; const rnd = () => { q = (q + 0x6d2b79f5) | 0; let t = Math.imul(q ^ (q >>> 15), 1 | q); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
        const info = { k, n: r.n, last: s + SEG >= r.to - 1, count: Math.round((r.to - r.from) / SEG), t: (s - r.from) / (r.to - r.from) };
        if (k === 0) ride.gate?.(g.place, info, g);
        ride.segment(g.place, k, rnd, info, g);
        // the floor, cut away over the pits
        const pits = c.items.filter((i) => i.kind === 'pit' && i.s + 1.75 > s && i.s - 1.75 < s + SEG).map((i) => [Math.max(0, i.s - 1.75 - s), Math.min(SEG, i.s + 1.75 - s), i]).sort((a, b) => a[0] - b[0]);
        const cuts = [...new Set([0, SEG, ...pits.flatMap((p) => [p[0], p[1]])])].sort((a, b) => a - b);
        for (let i = 0; i + 1 < cuts.length; i++) { const a = cuts[i], b = cuts[i + 1]; if (b - a < 0.01) continue; const here = pits.filter((p) => p[0] < b - 0.005 && p[1] > a + 0.005).map((p) => p[2]);
          if (here.some((p) => p.wide === 3)) continue; if (!here.length) { this.floor(ride, g, a, b - a, -PATH / 2, PATH / 2, s); continue; }
          let x = -PATH / 2; for (const p of here.sort((u, v) => u.x - v.x)) { if (p.x - LANE / 2 > x + 0.02) this.floor(ride, g, a, b - a, x, p.x - LANE / 2, s); x = p.x + LANE / 2; } if (x < PATH / 2 - 0.02) this.floor(ride, g, a, b - a, x, PATH / 2, s); }
      }
    }
    for (const [k, g] of this.segs) if (g.to < sim.s - 10) { stage.remove(g); this.segs.delete(k); }
    // what stands on it
    for (const it of c.items) if (!this.things.has(it.id) && it.s < sim.s + VIEW) { const ride = this.rides.get(it.ride); if (!ride) continue; const g = stage.group(it.s, it.x); ride.item(it, g.place, g); this.things.set(it.id, { g, it }); }
    for (const q of c.tickets) if (!this.things.has(q.id) && q.s < sim.s + 90) { const g = stage.group(q.s, q.x, q.y); g.place('ticket', 0, 0, 0, { fps: 12, phase: -q.s * 0.05, scale: 1 }); this.things.set(q.id, { g, q }); }
    for (const q of c.prizes) if (!this.things.has(q.id) && q.s < sim.s + VIEW) { const g = stage.group(q.s, q.x, q.y); g.place(q.kind + '_pop', 0, 0.25, 0, { kind: 'pop', fps: 10, act: (c, n) => { c.y = 0.3 + 0.12 * Math.sin(n.t * 5); } }); g.place('shadow', 0, 0.02, 0, { kind: 'soft', tilt: -Math.PI / 2, sx: 0.8, sy: 0.4 }); this.things.set(q.id, { g, q }); }
  }
  floor(ride, g, z, len, x0, x1, s) { if (ride.floor) ride.floor(g.place, z, len, x0, x1, s, g); else lay(g.place, '?', (x0 + x1) / 2, 0, z, x1 - x0, len); }
  /** Little one-off pictures: dust, stars. */
  bit(name, x, y, s, o = {}) { if (!this.stage.sheets.has(name)) return; const g = this.stage.group(s, x, y), c = g.place(name, 0, 0, 0, { kind: name.endsWith('_pop') ? 'pop' : 'cut', ...o }); this.bits.push({ g, c, t: 0, life: o.life ?? 0.4, vx: o.vx ?? 0, vy: o.vy ?? 0, vs: o.vs ?? 0, spin: o.spin ?? 0, g0: o.fall ?? 0, n: c.batch.sheet.n }); }

  // ------------------------------------------------ playing
  press(what) {
    if (this.state !== 'run' || !this.sim || this.fly) return; const s = this.sim;
    if (what === 'left') s.side(-1); else if (what === 'right') s.side(1); else if (what === 'up') s.jump(); else if (what === 'down') s.duck(); else if (what === 'car') s.bumper();
  }
  buzz(p) { if (!this.calm) navigator.vibrate?.(p); }
  heard(list) {
    const A = this.audio, { sim } = this;
    for (const e of list) {
      if (e.type === 'jump') { A?.sfx('jump'); this.boy.play('jump', true); this.bit('puff', sim.x, sim.y, sim.s, { life: 0.35 }); }
      else if (e.type === 'land') { A?.sfx('land', { gain: e.hard ? 1.2 : 0.7 }); this.slip = Math.max(this.slip, e.hard ? 0.5 : 0.22); this.bit('puff', sim.x, sim.y, sim.s, { life: 0.35, scale: 1.2 }); if (!e.hard) { this.landed = 0.12; this.boy.play('land', true); } }
      else if (e.type === 'roll') { A?.sfx('roll'); this.boy.play('roll', true); }
      else if (e.type === 'lane') { A?.sfx('lane', { pan: e.d * 0.25, gain: 0.6 }); if (!sim.air && !(sim.roll > 0)) { this.boy.play(e.d < 0 ? 'leanL' : 'leanR', true); this.leaning = 0.2; } }
      else if (e.type === 'ticket') { A?.sfx('ticket', { rate: 2 ** (Math.min(12, e.streak) / 12), gain: 0.55 }); this.bit('star', e.x, e.y + 0.2, e.s + 0.3, { life: 0.22, scale: 0.7 }); }
      else if (e.type === 'prize') { A?.sfx(e.kind); this.slip = 0.5; for (let i = 0; i < 6; i++) this.bit('star', sim.x, sim.y + 0.7, sim.s + 0.2, { life: 0.5, vx: Math.cos(i * 1.05) * 3, vy: Math.sin(i * 1.05) * 3 + 1, vs: sim.v }); }
      else if (e.type === 'stumble') { A?.sfx('stumble'); A?.sfx(Math.random() < 0.5 ? 'mum' : 'dad', { gain: 0.8 }); this.shake = 0.5; this.slip = 1; this.boy.play('stumble', true); this.buzz(35); }
      else if (e.type === 'smash') { A?.sfx('crash', { gain: 0.6 }); this.scatterThing(e.it); this.shake = Math.max(this.shake, 0.35); this.slip = 0.8; }
      else if (e.type === 'bumper') A?.sfx('bumper'); else if (e.type === 'bumperhit') { A?.sfx('bumperhit'); this.shake = 0.8; this.slip = 1.4; this.buzz(60); }
      else if (e.type === 'powerdown') A?.sfx('powerdown', { gain: 0.6 });
      else if (e.type === 'crash') { A?.sfx('crash'); this.shake = 1; this.slip = 1.8; this.buzz([50, 40, 80]); }
      else if (e.type === 'caught') { A?.stopMusic(0.25); A?.sfx('scoop'); A?.music('caught', { fade: 0.1, atBar: false }); this.state = 'caught'; this.over = 0; this.fell = e.it.kind === 'pit'; this.boy.play(this.fell ? 'jump' : 'crash', true); }
      else if (e.type === 'ride') { A?.music(e.ride.id); A?.rate?.(1 + Math.min(0.12, 0.03 * e.ride.lap)); this.sky(e.ride.id); const next = sim.course.upNext(); setTimeout(() => { this.forget([sim.ride.id, next, ...sim.course.rides.map((r) => r.id)]); this.need(next); A?.load?.([sim.ride.id, next].filter(Boolean)); }, 2500); this.slip = 1; }
      this.emit(e.type, e);
    }
  }
  /** Card flies apart. */
  scatterThing(it) { const o = this.things.get(it.id); if (!o || o.burst != null) return; o.burst = 0; o.fling = o.g.cels.map(() => [(Math.random() - 0.5) * 9, 4 + Math.random() * 8, 6 + Math.random() * 10, (Math.random() - 0.5) * 12]); }

  frame(dt) {
    dt = Math.min(dt, 0.05); this.t += dt; const { sim, stage, film } = this; if (!sim) return;
    if (this.state === 'run') { for (let left = dt; left > 1e-5; left -= 1 / 120) { this.fly?.(); sim.step(Math.min(left, 1 / 120)); if (sim.over) break; } this.heard(sim.take()); }
    else if (this.state === 'caught') { this.over += dt; if (this.over > 2.1 && !this.told) { this.told = true; this.emit('over', { stolen: sim.stolen, tickets: sim.tickets, ride: sim.ride.id }); } }
    if (this.state === 'run') this.told = false;
    if (this.state === 'run') stage.ahead(this.r); this.build(); const beat = this.audio?.beat?.(), hit = beat ? Math.exp(-beat.phase * 5) : Math.exp(-((this.t * 2.2) % 1) * 5);
    const now = this.now = { t: this.t, dt, s: sim.s, v: sim.v, x: sim.x, y: sim.y, beat: beat ? beat.beat + beat.phase : this.t * 2.2, hit, f24: Math.floor(this.t * 24), hero: sim, game: this };
    // things move, are taken, fly to pieces
    for (const [id, o] of this.things) {
      const g = o.g;
      if (o.q) { if (o.q.gone || o.q.s < sim.s - 8) { stage.remove(g); this.things.delete(id); continue; } g.s = o.q.s; g.x = o.q.x; g.y = o.q.y; continue; }
      const it = o.it, p = placeOf(it, sim.s, sim.v); now.it = it; if (!o.heard && this.state === 'run') { const q = VOICE[it.kind]?.[it.ride] ?? VOICE[it.kind]?.['']; if (!q) o.heard = true; else if (p.s - sim.s < q[1] * (sim.v + (it.v ?? 0))) { o.heard = true; if (p.s > sim.s - 1) this.audio?.sfx(q[0], { gain: q[2], pan: clamp((it.x - sim.x) * 0.2, -0.6, 0.6) }); } }
      if (o.burst != null) { o.burst += dt; const t = o.burst; g.cels.forEach((c, i) => { const f = o.fling[i]; c.act = null; c.x += f[0] * dt; c.y += (f[1] - 22 * t) * dt; c.z += f[2] * dt; c.roll += f[3] * dt; c.tilt += f[3] * 0.4 * dt; }); if (t > 1.1) { stage.remove(g); this.things.delete(id); } continue; }
      g.s = p.s; g.x = p.x; g.lift = p.y; if (it.kind === 'duck' || it.kind === 'slam') g.y = 2.6 * Math.max(0, sim.s - p.s - 0.35) ** 1.35; // whisked up on its ropes, so that it never hides him
      g.d = it.s - sim.s; if (it.gone || p.s + (it.len ?? 1) < sim.s - 9) { stage.remove(g); this.things.delete(id); }
    }
    for (let i = this.bits.length - 1; i >= 0; i--) { const b = this.bits[i]; b.t += dt; if (b.t > b.life) { stage.remove(b.g); this.bits.splice(i, 1); continue; } b.c.cell = Math.min(b.n - 1, Math.floor(b.t / b.life * b.n)); b.g.x += b.vx * dt; b.g.y += b.vy * dt; b.g.s += b.vs * dt; b.vy -= b.g0 * dt; b.c.roll += b.spin * dt; }
    if (this.state === 'run') this.ambient(now);
    this.people(now, dt); this.camera(now, dt);
    // the look of where we are, changing over as he comes through the gate
    this.setLook(sim.ride.id, 1 - Math.exp(-dt * 3.2)); const L = this.look, u = stage.u, f = film.u; u.uTime.value = this.t; u.uGloom.value.set(...L.gloom); u.uKey.value.set(...L.key); u.uHaze.value.set(...L.haze); u.uFar.value.set(...L.far); f.inkA.value.set(...L.inkA); f.inkB.value.set(...L.inkB);
    const ride = this.rides.get(sim.ride.id); this.turn = { bend: [...L.bend], roll: 0 }; ride?.update?.(now, this.turn); u.uBend.value.set(this.turn.bend[0], this.turn.bend[1]); u.uRoll.value += (this.turn.roll - u.uRoll.value) * Math.min(1, dt * 4);
    if (this.skyG) this.skyG.s = sim.s;
    this.slip = Math.max(0, this.slip - dt * 3.5); f.slip.value.set(this.slip * 0.006, this.slip * 0.002); f.frame.value = now.f24 % 4096; f.iris.value = this.iris; f.wear.value = 1;
    stage.pose(now); this.clear.setRGB(...L.haze); this.cam.updateMatrixWorld(); film.render(stage.scene, this.cam, this.clear); this.governor(dt);
  }
  /** The cymbal swells before the gate; rockets go up at the end of the coaster. */
  ambient(now) {
    const { sim, audio } = this, r = sim.course.rides.find((q) => q.from > sim.s); if (r && r.n !== this.swell && r.from - sim.s < sim.v * 0.95) { this.swell = r.n; audio?.sfx('gate', { gain: 0.8 }); }
    const b = Math.floor(now.beat), at = sim.ride; if (b !== this.lastBeat) { this.lastBeat = b; if (at.id === 'coaster' && (sim.s - at.from) / (at.to - at.from) > 0.78 && b % 3 === 0) audio?.sfx('firework', { gain: 0.3, pan: b % 2 ? 0.5 : -0.5 }); }
  }
  people(now, dt) {
    const { sim, boy, mum, dad } = this, run = this.state === 'run'; this.leaning = Math.max(0, (this.leaning ?? 0) - dt); this.landed = Math.max(0, (this.landed ?? 0) - dt);
    if (run) { const m = sim.mode; if (m === 'float' || m === 'drive' || m === 'stumble') boy.play(m); else if (m === 'roll' || m === 'jump') boy.play(m); else if (!this.leaning && !this.landed) boy.play(m); }
    boy.x = sim.x; boy.y = this.fell && !run ? Math.max(-4, sim.y - 11 * this.over * this.over) : sim.y; boy.z = 0; boy.roll = run && sim.move < 1 && sim.air ? -(sim.lane - sim.was) * 0.2 * Math.sin(sim.move * Math.PI) : 0;
    boy.pose(now, dt, sim.ground(sim.x, sim.s, sim.y + 0.3), run ? clamp(sim.v / 14, 0.85, 1.5) : 1);
    // how close they are: 0 out of the picture, 1 at his heels
    const want = run ? clamp(sim.near / 0.8) * (sim.power.balloons > 0 ? 0 : 1) : 1; this.chase += (want - this.chase) * Math.min(1, dt * (want > this.chase ? 5 : 1.6));
    const back = lerp(-6.4, -1.75, this.chase), got = !run ? smooth(0.15, 0.6, this.over) : 0;
    for (const [q, side, name] of [[mum, -1, 'mum'], [dad, 1, 'dad']]) { q.on = this.chase > 0.05; q.play(!run && this.over > 0.2 ? 'grab' : 'run'); const z = lerp(back - (side > 0 ? 0.35 : 0), -0.35, got); q.z = z; q.x += (sim.x * 0.9 + side * lerp(0.95, 0.62, got) - q.x) * Math.min(1, dt * 7); q.y = Math.max(0, sim.floor ?? 0) * (z > -2.4 ? 1 : 0); q.pose(now, dt, q.y, clamp(sim.v / 15, 0.9, 1.4)); void name; }
  }
  camera(now, dt) {
    const { sim, eye, cam } = this, k = (r) => 1 - Math.exp(-dt * r), fast = clamp((sim.v - 12) / 14);
    eye.x += (sim.x * 0.84 - eye.x) * k(12); const lift = sim.power.balloons > 0 ? sim.y : Math.max(0, sim.floor ?? 0) + Math.max(0, sim.y - (sim.floor ?? 0)) * 0.28; eye.y += (lift - eye.y) * k(6);
    const back = 5.7 + fast * 0.5 + this.chase * 0.75 - (this.state === 'caught' ? 1.4 * smooth(0, 1.2, this.over) : 0); eye.z += (back - eye.z) * k(4); if (!eye.z0) { eye.z = back; eye.z0 = 1; }
    this.shake = Math.max(0, this.shake - dt * 2.4); const sh = this.shake ** 2 * 0.22, n = Math.floor(now.t * 24), j = (a) => (Math.sin(n * a) * 43758.5) % 1;
    cam.position.set(eye.x + j(12.9) * sh, 3.35 + eye.y + j(78.2) * sh + 0.02 * Math.sin(now.t * 9), eye.z); cam.lookAt(eye.x * 0.93, 1.35 + eye.y * 0.92, -7.5); cam.rotation.z += -(sim.x - eye.x) * 0.012; cam.updateMatrixWorld();
    const p = this.tmp ??= new Vector3(); p.set(sim.x, sim.y + 0.65, 0).project(cam); const u = p.x * 0.5 + 0.5, v = p.y * 0.5 + 0.5; this.film.u.face.value.set(u, v); this.stage.u.uSpot.value.set(u * 0.6 + 0.2, v + 0.05, 0.27, this.look.spot);
    if (this.state === 'caught') this.iris = 1 - smooth(1.0, 1.9, this.over) * 0.86;
  }
  /** Keeps up with the screen by giving away sharpness, a step at a time. */
  governor(dt) { if (!this.auto || !this.size || document.hidden) return; if (this.warm > 0) { this.warm -= dt; this.slow = 0; return; } this.slow = this.slow * 0.97 + (dt > 1 / 50 ? 0.03 : 0); if (this.slow > 0.45 && this.scale > 0.5) { this.scale = Math.max(0.5, this.scale - 0.12); this.slow = 0; this.warm = 1; if (this.scale < 0.75) this.film.bloom = false; this.fit(...this.size); } }
}
export { RIDES, TIMES, V3 };
