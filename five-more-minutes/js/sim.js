// The rules of the run: the boy, what he hits, what he picks up, how close his parents are. No drawing, no clock of its own.
import { Course, LANE, RAMP, TOP, jumpOf, speedAt } from './course.js';

export const TIMES = { magnet: 10, candy: 5, balloons: 7, double: 14, bumper: 25 };
export const NEAR = 6, SWITCH = 0.17, ROLL = 0.62, FLOAT = 5.2;
const HALF = 0.36; // half of the boy's width

/** Where a thing that moves is when the boy is `d` metres short of its place. Everything meets him exactly where the course says. */
export function placeOf(it, hero, v) {
  const d = it.s - hero;
  if (it.kind === 'mover') return { s: it.s + Math.min(it.room ?? 20, Math.max(-60, d) * (it.v / Math.max(10, v))), x: it.x, y: 0 };
  if (it.kind === 'sweep') { const w = d / 5.5 * -it.dir; return { s: it.s, x: tri(it.x + w * LANE), y: 0 }; }
  if (it.kind === 'slam') { const k = d / 7, up = it.down ? Math.max(0, Math.min(1, k * 1.6 - 0.15)) : Math.min(1, 0.72 + 0.28 * Math.cos(k * 5)); return { s: it.s, x: it.x, y: d > 12 ? 3 * Math.abs(Math.cos(d * 0.11)) : 3 * up }; }
  return { s: it.s, x: it.x, y: 0 };
}
const tri = (x) => { const w = LANE * 1.15; let q = ((x + w) % (4 * w) + 4 * w) % (4 * w); return q < 2 * w ? q - w : 3 * w - q; };
/** What of it is solid: [low, high, half width, length]. */
const SOLID = { hop: [0, 0.8, 1, 0.5], duck: [1.0, 3.4, 1, 0.5], bar: [0.8, 1.2, 1, 0.4], wall: [0, 3.4, 1, 0.6], block: [0, TOP, 1, 0], mover: [0, TOP, 1, 0], sweep: [0, 0.8, 0.5, 0.9], slam: [0, 1.4, 1, 0.9] };

export class Sim {
  /** from: as if he had been running that many seconds already. */
  constructor(seed = 1, first = 'midway', from = 0) {
    this.from = from;
    this.course = new Course(seed, first, from); this.events = [];
    this.s = 0; this.t = 0; this.x = 0; this.y = 0; this.vy = 0; this.lane = 1; this.fromX = 0; this.move = 1; this.was = 1;
    this.air = false; this.roll = 0; this.dive = false; this.near = 3.5; this.safe = true; this.over = false; this.hurt = 0; this.grace = 0; this.floor = 0;
    this.power = { magnet: 0, candy: 0, balloons: 0, double: 0, bumper: 0 }; this.cars = 1; this.tickets = 0; this.stolen = 0; this.streak = 0; this.lastTicket = -9; this.said = 0; this.revives = 0;
    this.v = speedAt(from); this.course.lay(170); this.ride = this.course.rides[0];
  }
  say(type, o = {}) { this.events.push({ type, ...o }); }
  get mode() { return this.over ? 'caught' : this.power.balloons > 0 ? 'float' : this.hurt > 0 ? 'stumble' : this.power.bumper > 0 ? 'drive' : this.roll > 0 ? 'roll' : this.air ? 'jump' : this.power.candy > 0 ? 'sugar' : 'run'; }

  // ------------------------------------------------ what the player can do
  side(d) {
    if (this.over) return; const to = Math.max(0, Math.min(2, this.lane + d));
    if (to === this.lane) { this.say('edge', { d }); return; }
    this.was = this.lane; this.lane = to; this.fromX = this.x; this.move = 0; this.say('lane', { d });
  }
  jump() {
    if (this.over || this.power.balloons > 0) return;
    if (this.air) { this.wantJump = this.t + 0.16; return; }
    this.roll = 0; this.air = true; const j = jumpOf(this.v); this.g = j.g; this.vy = j.g * j.time / 2; this.wantJump = 0; this.say('jump');
  }
  duck() {
    if (this.over || this.power.balloons > 0) return;
    if (this.air) { this.vy = -26; this.dive = true; return; }
    this.roll = ROLL; this.say('roll');
  }
  bumper() {
    if (this.over || this.cars < 1 || this.power.bumper > 0 || this.power.balloons > 0) return false;
    this.cars--; this.power.bumper = TIMES.bumper; this.say('bumper'); return true;
  }

  // ------------------------------------------------ a moment of it
  /** The path under a point: 0, the top of a block, a ramp, or -9 over a pit. */
  ground(x, s, y) {
    let g = 0;
    for (const it of this.course.items) {
      if (it.broken || it.s > s + 40) continue;
      if (it.kind === 'pit') { if (!(this.power.candy > 0) && !(this.grace > 0) && Math.abs(s - it.s) < 1.5 && (it.wide === 3 || Math.abs(x - it.x) < 1.0)) g = Math.min(g, -9); continue; }
      if (it.kind !== 'block' && it.kind !== 'mover') continue;
      if (Math.abs(x - it.x) > 1 + HALF * 0.5) continue;
      const q = it.kind === 'mover' ? placeOf(it, this.s, this.v) : it, d = s - q.s;
      if (it.ramp && d > -RAMP && d <= 0) { const r = TOP * (1 + d / RAMP); if (y > r - 0.7) g = Math.max(g, r); }
      if (d > 0 && d < it.len && y > TOP - 0.55) g = Math.max(g, TOP);
    }
    return g;
  }
  step(dt) {
    if (this.over) return;
    const P = this.power, was = this.s; this.t += dt;
    const want = speedAt(this.from + this.t) * (P.candy > 0 ? 1.45 : P.balloons > 0 ? 1.3 : 1) * (this.hurt > 0 ? 0.78 : 1);
    this.v += (want - this.v) * Math.min(1, dt * 5); this.s += this.v * dt;
    // sideways
    if (this.move < 1) { this.move = Math.min(1, this.move + dt / SWITCH); const k = this.move, e = k * (2 - k); this.x = this.fromX + ((this.lane - 1) * LANE - this.fromX) * e; }
    // up and down
    if (P.balloons > 0) { this.y += (FLOAT - this.y) * Math.min(1, dt * 4); this.vy = 0; this.air = true; this.roll = 0; }
    else {
      const g = this.ground(this.x, this.s, this.y);
      if (this.air) {
        this.vy -= (this.g ?? 30) * dt; this.y += this.vy * dt;
        if (g > -5 && this.y <= g && this.vy <= 0) {
          this.y = g; this.air = false; this.vy = 0; this.say('land', { hard: this.dive });
          if (this.dive) { this.dive = false; this.roll = ROLL; this.say('roll'); } else if (this.wantJump > this.t) this.jump();
        }
      } else if (g < this.y - 0.25) { this.air = true; this.vy = 0; this.g = jumpOf(this.v).g; } else this.y = g;
      if (this.y < -0.2) { if (g > -5) { this.y = 0; this.air = false; this.vy = 0; } else return this.crash({ kind: 'pit' }); }
      this.floor = Math.max(0, g);
    }
    for (const k of ['roll', 'hurt', 'grace', 'near']) if (this[k] > 0) this[k] = Math.max(0, this[k] - dt);
    if (this.near === 0) this.safe = false;
    for (const k in P) if (P[k] > 0) { P[k] = Math.max(0, P[k] - dt); if (!P[k]) { this.say('powerdown', { kind: k }); if (k === 'balloons') { this.air = true; this.vy = 0; this.g = 16; this.grace = 1.6; } if (k === 'candy') this.grace = 0.8; } }
    this.hits(was); if (this.over) return;
    this.collect(dt);
    // the clock
    const k = P.double > 0 ? 2 : 1; this.stolen += (this.s - was) / 3 * k;
    const five = Math.floor(this.stolen / 300); if (five > this.said) { this.said = five; this.say('five', { minutes: five * 5 }); }
    this.course.lay(this.s + 170); this.course.drop(this.s - 14);
    const ride = this.course.rideAt(this.s); if (ride !== this.ride) { this.ride = ride; this.say('ride', { ride }); }
  }
  hits(was) {
    if (this.power.balloons > 0) return;
    const lo = this.y, hi = this.y + (this.roll > 0 ? 0.6 : 1.12), wasX = this.lastX ?? this.x;
    for (const it of this.course.items) {
      if (it.broken || it.kind === 'pit' || it.passed) continue;
      const q = placeOf(it, this.s, this.v), S = SOLID[it.kind], len = S[3] || it.len;
      if (q.s - 0.25 > this.s || q.s + len < was) continue;
      const base = it.kind === 'slam' ? q.y : 0, top = base + S[1], low = base + S[0];
      if (Math.abs(this.x - q.x) > S[2] + HALF - 0.14 || hi <= low || lo >= top - 0.02) continue;
      if ((it.kind === 'block' || it.kind === 'mover') && lo > TOP - 0.56) continue; // on top of it
      if (it.ramp && this.s < q.s + 0.4 && lo > TOP * 0.7) continue;
      if (this.power.candy > 0 || this.grace > 0) { this.smash(it); continue; }
      const beside = was > q.s + 0.05 && Math.abs(wasX - q.x) > S[2] + HALF - 0.16;
      if (beside || (this.move < 0.75 && Math.abs(this.x - q.x) > S[2] * 0.72)) { this.bounce(it, len); break; }
      if (it.kind === 'hop' || it.kind === 'sweep') { it.passed = true; this.trip(it); break; } // over he goes, but up again
      if (it.kind === 'duck' || it.kind === 'bar') if (lo > low - 0.3 && lo < top && it.kind === 'bar') { it.passed = true; this.trip(it); break; }
      this.crash(it); break;
    }
    this.lastX = this.x;
  }
  /** Ran sideways into something: thrown back into the lane he came from. */
  bounce(it, len) { if (this.lane === this.was) { it.passed = len < 2; } else { const l = this.was; this.was = this.lane; this.lane = l; } this.fromX = this.x; this.move = 0; this.trip(it); }
  trip(it) {
    if (this.power.bumper > 0) { this.smash(it); this.power.bumper = 0; this.grace = 1; this.say('bumperhit', { it }); return; }
    if (this.near > 0 && !this.safe) return this.catch(it);
    this.near = NEAR; this.safe = false; this.hurt = 0.55; this.streak = 0; this.say('stumble', { it });
  }
  crash(it) {
    if (this.power.bumper > 0) {
      this.power.bumper = 0; this.grace = 1.4; if (it.id) this.smash(it); if (it.kind === 'pit') { this.y = 0.2; this.air = true; this.vy = 11; this.g = 30; }
      for (const q of this.course.items) if (q.s > this.s - 2 && q.s < this.s + 16 && q.kind !== 'pit' && !(q.kind === 'block' && this.y > TOP - 0.6)) this.smash(q);
      this.say('bumperhit', { it }); return;
    }
    this.say('crash', { it }); this.catch(it);
  }
  smash(it) { if (it.broken) return; it.broken = true; it.brokenAt = this.t; this.say('smash', { it }); }
  catch(it) { this.over = true; this.say('caught', { it }); }
  collect(dt) {
    const P = this.power, mag = P.magnet > 0;
    for (const q of this.course.tickets) {
      const d = q.s - this.s; if (d > 16 || q.gone) continue;
      if (mag && d < 13 && Math.abs(q.y - this.y) < 6) { q.pull = Math.min(1, (q.pull ?? 0) + dt * 3.2); const k = Math.min(1, dt * (5 + 22 * q.pull)); q.x += (this.x - q.x) * k; q.y += (this.y + 0.5 - q.y) * k; q.s += (this.s + 0.6 - q.s) * k; }
      if (Math.abs(q.s - this.s) < 0.75 && Math.abs(q.x - this.x) < 1.0 && q.y > this.y - 0.75 && q.y < this.y + 1.5) {
        q.gone = true; this.tickets++; this.stolen += P.double > 0 ? 2 : 1; this.streak = this.t - this.lastTicket < 0.9 ? this.streak + 1 : 0; this.lastTicket = this.t; this.say('ticket', { streak: this.streak, x: q.x, y: q.y, s: q.s });
      }
    }
    for (const q of this.course.prizes) if (!q.gone && Math.abs(q.s - this.s) < 0.9 && Math.abs(q.x - this.x) < 1.1 && Math.abs(q.y - this.y) < 1.7) { q.gone = true; this.give(q.kind); }
  }
  give(kind) {
    if (kind === 'bumper') this.cars = Math.min(3, this.cars + 1); else this.power[kind] = TIMES[kind];
    if (kind === 'balloons') { // a trail in the air, and a clear place to come down
      const v = speedAt(this.from + this.t) * 1.3, end = this.s + v * TIMES.balloons; this.course.lay(end + 60); let lane = this.lane;
      for (let s = this.s + v * 0.9, i = 0; s < end - v * 0.4; s += v * 0.11, i++) { if (i % 9 === 8) { const d = this.course.rnd() < 0.5 ? -1 : 1; lane = lane + d < 0 || lane + d > 2 ? lane - d : lane + d; } this.course.tickets.push({ id: ++this.course.id, x: (lane - 1) * LANE, s, y: FLOAT + 0.4 }); }
      for (const q of this.course.items) { const len = q.len ?? 0; if (q.s + len > end - 2 && q.s < end + v * 1.1) q.gone = true; }
      this.power.candy = 0; this.roll = 0;
    }
    this.say('prize', { kind });
  }
  /** Things to hear and see since last asked. */
  take() { const e = this.events; this.events = []; return e; }
}
