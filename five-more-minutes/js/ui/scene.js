// The two pictures that are played on the game's own stage: before the run (the boy hopping, his parents tapping a watch) and after it (carried off).
// The rules stand still meanwhile. It hangs itself between the game and its camera; nothing here is needed to play.
import { ANIM } from '../cast.js';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, lerp = (a, b, t) => a + (b - a) * t;
const FPS = { front_idle: ['front', 'idle', 14], parents_wait: ['parents', 'wait', 7], front_caught: ['front', 'caught', 11] };

/** Where they stand: metres on from the place where the run begins. */
const HIM = -1.1, THEM = 1.1;

export class Scene {
  constructor(app) {
    this.app = app; this.game = app.game; this.mode = 'play'; this.t = 0; this.puppets = new Map(); const g = this.game, people = g.people.bind(g), camera = g.camera.bind(g);
    g.people = (now, dt) => { this.t += dt; if (this.rug && now.s > 14) this.uncarpet(); if (this.mode === 'title') this.waiting(now); else if (this.mode === 'end' && this.t > 0.24) this.homeward(now, dt); else { people(now, dt); if (this.mode === 'off') this.off(now); } };
    g.camera = (now, dt) => { if (app.calm) g.shake = 0; if (this.mode === 'title') this.wide(now); else if (this.mode === 'end' && this.t > 0.24) this.behind(now); else { camera(now, dt); if (this.mode === 'off') this.follow(g.cam); if (this.mode === 'end') g.iris = 0.14 * (1 - smooth(0, 0.22, this.t)); } if (app.calm) g.slip = 0; this.open(dt); };
  }
  async load() { await this.game.stage.load('cast', './assets/ui/').catch(() => { /* the small ones will do */ }); }
  /** A drawing out of the large set, or else the one that the run uses, or else nothing. */
  puppet(name) {
    let p = this.puppets.get(name); if (p) return p; const S = this.game.stage, big = S.sheets.has('ui_' + name) ? 'ui_' + name : name, g = S.group(), sheet = S.sheets.get(big), [who, clip, fps] = FPS[name] ?? []; p = { g, cels: [], n: sheet?.n ?? 1, fps: ANIM[who]?.[clip]?.fps ?? fps ?? 12 };
    if (sheet) { p.cels.push(g.place(big, 0, 0, 0, { kind: 'cut' })); if (S.sheets.has(big + '_pop')) p.cels.push(g.place(big + '_pop', 0, 0, 0, { kind: 'pop' })); p.shade = S.sheets.has('shadow') ? g.place('shadow', 0, 0.02, 0, { kind: 'soft', tilt: -Math.PI / 2, order: 46 }) : null; }
    this.puppets.set(name, p); return p;
  }
  show(name, now, x, y, z, { k = 1, sx = 1, wide = 1.1, t = now.t } = {}) { const p = this.puppet(name); p.g.on = sx > 0.03; p.g.s = now.s + z; p.g.x = x; p.g.y = 0; for (const c of p.cels) { c.cell = Math.floor(t * p.fps) % p.n; c.y = y; c.sx = k * sx; c.sy = k; } if (p.shade) { const s = p.shade.batch.sheet; p.shade.sx = wide / s.w * k; p.shade.sy = 0.5 / s.h * k; } return p; }
  hide() { for (const p of this.puppets.values()) p.g.on = false; }
  cast(on) { const { boy, mum, dad } = this.game; for (const q of [boy, mum, dad]) q.g.on = on; }
  /** The path begins where the run does; the camera sees a little further back than that. */
  carpet() { const g = this.game, ride = g.rides.get(g.sim.ride.id); this.uncarpet(); if (ride) g.floor(ride, this.rug = g.stage.group(-12), 0, 12, -3.7, 3.7, -12); }
  uncarpet() { if (this.rug) this.game.stage.remove(this.rug); this.rug = null; }
  set(mode) { this.mode = mode; this.t = 0; this.hide(); const g = this.game; g.boy.sx = g.mum.sx = g.dad.sx = 1; }

  // ---- before
  title() { this.set('title'); const g = this.game; g.state = 'title'; g.over = 0; this.carpet(); this.iris(0.55); }
  waiting(now) { this.cast(false); this.game.chase = 1; this.show('parents_wait', now, -0.02, 0, THEM, { wide: 2.6 }); this.show('front_idle', now, 0.04, 0, HIM, {}); }
  wide() {
    const { cam, eye, film, stage, look } = this.game, tall = clamp((0.62 - cam.aspect) / 0.16); eye.x = 0; eye.y = -0.75; eye.z = 5.3; eye.z0 = 1;
    const n = this.app.calm ? 0 : Math.sin(this.t * 0.5) * 0.12; cam.position.set(n, 2.6, 5.3); cam.lookAt(n * 0.3, lerp(0.0, -0.25, tall), -7.5); cam.updateMatrixWorld(); film.u.face.value.set(0.5, 0.36); stage.u.uSpot.value.set(0.5, 0.38, 0.31, look.spot); (this.was ??= { p: cam.position.clone(), q: cam.quaternion.clone() }).p.copy(cam.position); this.was.q.copy(cam.quaternion);
  }
  /** Go: he turns on his heel like the piece of card he is and is through between them before they have looked up. */
  start() { this.set('off'); const g = this.game; g.state = 'run'; g.told = false; g.boy.on = true; g.boy.play('run', true); g.mum.x = 0.75; g.dad.x = -0.55; g.slip = 0.6; for (const d of [-1, 1]) g.bit('puff', d * 0.3, 0, 0.1, { life: 0.4, vx: d * 1.2, vy: 0.4, scale: 0.8 }); }
  /** The camera comes along without a cut. */
  follow(cam) { const k = 1 - smooth(0, 0.5, this.t); cam.position.lerp(this.was.p, k); cam.quaternion.slerp(this.was.q, k); cam.updateMatrixWorld(); }
  off(now) {
    const t = this.t, { boy, mum, dad } = this.game; if (t > 0.5) { this.set('play'); return; }
    this.show('front_idle', now, this.game.sim.x, 0, HIM * (1 - smooth(0, 0.14, t)), { sx: 1 - smooth(0, 0.07, t) }); boy.g.s = now.s + HIM * (1 - smooth(0, 0.14, t)); boy.sx = smooth(0.06, 0.14, t);
    const hop = Math.sin(clamp(t / 0.2) * Math.PI) * 0.16; this.show('parents_wait', now, -0.02, hop, Math.max(-1.75, THEM - now.s), { sx: 1 - smooth(0.2, 0.28, t), wide: 2.6, t: 0 }); mum.sx = dad.sx = smooth(0.26, 0.36, t); mum.g.on = dad.g.on = t > 0.26;
  }

  // ---- after
  end() { this.set('end'); this.swapped = false; }
  homeward(now, dt) {
    const g = this.game, { sim } = g; this.cast(false); if (g.held) g.held.on = false;
    if (!this.swapped) { this.swapped = true; this.from = sim.s; Object.assign(sim.course, { items: [], tickets: [], prizes: [] }); g.wipe(); g.sky(sim.ride.id); this.iris(0.4, 0); }
    if (sim.s - this.from < 26) sim.s += dt * 0.75; // a slow walk to the car
    this.show('front_caught', now, 0.05, 0, 0.4, { wide: 2.2 });
  }
  behind() {
    const { cam, film, stage, look } = this.game; cam.position.set(0, 1.9, 5.0); const up = 0.17; cam.lookAt(0, 1.2 - up * 9, -2.5); cam.updateMatrixWorld();
    const p = cam.position.clone().set(0, 1.08, -0.4).project(cam); film.u.face.value.set(0.5, p.y / 2 + 0.5); stage.u.uSpot.value.set(0.5, p.y / 2 + 0.5, 0.3, look.spot); this.hole = p.y / 2 + 0.5;
    this.game.iris = this.reach / 1.25;
  }
  /** How far down the page the picture in the iris reaches: [middle, radius] in parts of the frame's height. */
  get reach() { return Math.min(0.205, this.game.cam.aspect * 0.45); }

  // ---- the iris opens
  iris(time, from = 0) { this.opening = { t: 0, time, from }; }
  open(dt) { const o = this.opening; if (!o) return; const g = this.game; o.t += dt; const k = smooth(0, 1, o.t / o.time), full = this.mode === 'end' ? g.iris : 0.62; if (k >= 1) { this.opening = null; if (this.mode !== 'end') g.iris = 1; return; } g.iris = lerp(o.from, full, k); }
}
