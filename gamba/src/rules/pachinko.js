// Pachinko physics and rules. Units: the board is 10 wide and 13 tall, y up.
// Balls really fall through the pins; nothing about where they land is decided in advance.
export const W = 10, R = .15, PIN = .055, G = 26;
export const ARC = { x: 5, y: 8, r: 5 };
export const LANE = { x: .52, top: 7.4 };        // the ball climbs between the left wall and this rail
// Three lanterns, far apart. With all of them lit the next spin uses the gold wheel, and then they go out.
export const LANTERNS = [
  { id: 'll', x: 2.03, y: 6.4, w: .56, lantern: true },
  { id: 'lc', x: 4.94, y: 8.53, w: .56, lantern: true },
  { id: 'lr', x: 8.71, y: 8.02, w: .66, lantern: true },
];
export const WHEEL = { x: 5, y: 2.62, r: 1.5 };  // the prize wheel stands on the board and balls bounce off it
export const WCUP = { x: 5, y: 5.0, w: .64 };
// The wheel cup sits on its own sign: sloped shoulders under the rim, then straight down to the wheel.
export const SIGN = { w: 1.5, top: 4.74, foot: 4.0 };
export const GATE = { x: 8.1, y: 3.2, w: 2.16, deep: 1.1 };
// Balls are free. One row of cups along the bottom, side by side, so every ball lands in one. Most pay nothing, some a little gold (see src/state.js).
export const SLOT_TOP = .74, SLOT_IN = .46;
export const POCKETS = (() => {
  const no = null, heat = { heat: 1 }, c = n => ({ dust: n }), row = [no, heat, no, c(1), no, c(50), no, heat, no, c(5), no], w = (W - LANE.x) / row.length;   // the middle cup sits under the wheel, so it is the hard one
  return row.map((pay, i) => ({ id: `b${i}`, x: LANE.x + (i + .5) * w, y: SLOT_IN, w, pay }));
})();
// What a shot of each strength mostly reaches, for the strength meter and the slider.
export const ZONES = [{ id: 'll', from: .3, to: .56, name: 'Left lantern' }, { id: 'lc', from: .56, to: .72, name: 'Middle lantern' }, { id: 'wheel', from: .72, to: .8, name: 'Wheel cup' }, { id: 'lr', from: .82, to: .94, name: 'Right lantern' }];
export const zoneAt = p => ZONES.find(z => p >= z.from && p < z.to);
// Holding the button fills the meter from LOW to 1 and back down again, this many seconds each way.
export const LOW = .15, FILL = 1.5;
export const meterAt = t => { const k = (t / FILL) % 2; return LOW + (1 - LOW) * (k < 1 ? k : 2 - k); };
export const MILLS = [{ x: 3.55, y: 6.86, r: .5 }, { x: 6.55, y: 7.7, r: .5 }];
export const GATE_KEYS = 1, GATE_TIME = 10, GATE_GRACE = 4, GATE_POWER = .95, FEVER_RATE = .17;
export const AUTO_RATE = 1.2, HAND_RATE = .4;     // seconds between balls: auto keeps the pace of a hand on the meter, and no key can be hammered faster than this
export const HEAT_FULL = 360;                    // the red tube: full means fever
export const LANTERN_HEAT = 3;                   // lighting a lantern warms the tube
// What a lantern that is already lit does with a ball: 'split' throws two back into play, anything else just takes it.
export const LIT_LANTERN = 'split';

// Cups are solid: a ball goes in over the rim or bounces off the outside. The view draws them from these same numbers.
export const RIM = .05, CUP_DEEP = .42, BIG_DEEP = .58;
export const LID = .3;                         // the shut fever gate has a peaked lid this high, so balls roll off it

// Pin field: staggered rows, thinned where something else stands.
export const PINS = [];
{
  const clear = (x, y) => {
    if (x < 1.0 && y > 5.2) return false;
    if (Math.hypot(x - ARC.x, y - ARC.y) > ARC.r - .75 && y > ARC.y) return false;
    if (Math.hypot(x - WHEEL.x, y - WHEEL.y) < WHEEL.r + .42) return false;
    for (const m of MILLS) if (Math.hypot(x - m.x, y - m.y) < m.r + .4) return false;
    for (const p of LANTERNS) if (Math.abs(x - p.x) < p.w / 2 + .24 && y > p.y - .75 && y < p.y + .42) return false;
    if (Math.abs(x - WCUP.x) < WCUP.w / 2 + .35 && y > WCUP.y - .3 && y < WCUP.y + .7) return false;
    if (Math.abs(x - WCUP.x) < SIGN.w / 2 + .33 && y > SIGN.foot - .3 && y < SIGN.top + .2) return false;
    if (Math.abs(x - GATE.x) < GATE.w / 2 + .55 && y > GATE.y - GATE.deep - .32 && y < GATE.y + .75) return false;
    return true;
  };
  for (let j = 0, y = 1.45; y < 12.6; y += .62, j++)
    for (let x = .75 + (j % 2) * .36; x < 9.7; x += .72) {
      const px = x + Math.sin(j * 7.3 + x * 5.1) * .035;
      if (clear(px, y)) PINS.push([px, y]);
    }
    for (const p of LANTERNS) for (const s of [-1, 1]) PINS.push([p.x + s * (p.w / 2 + .1), p.y + .32]);
}
const GRID = new Map(), CELL = .5;
PINS.forEach((p, i) => {
  for (let a = Math.floor((p[0] - .3) / CELL); a <= Math.floor((p[0] + .3) / CELL); a++)
    for (let b = Math.floor((p[1] - .3) / CELL); b <= Math.floor((p[1] + .3) / CELL); b++) {
      const k = a * 100 + b; GRID.has(k) ? GRID.get(k).push(i) : GRID.set(k, [i]);
    }
});
// Solid walls as segments: the launch rail, then the dividers between the bottom cups.
export const SEGS = [[LANE.x, 0, LANE.x, LANE.top], ...POCKETS.slice(1).map(p => [p.x - p.w / 2, 0, p.x - p.w / 2, SLOT_TOP])];

const cupSegs = (c, deep) => [-1, 1].map(s => [c.x + s * (c.w / 2 + RIM), c.y, c.x + s * (c.w * .4 + RIM), c.y - deep]);
const CUPS = [
  { c: WCUP, deep: WCUP.y - SIGN.foot, wide: SIGN.w / 2, segs: [-1, 1].flatMap(s => { const a = WCUP.x + s * (WCUP.w / 2 + RIM), b = WCUP.x + s * SIGN.w / 2; return [[a, WCUP.y, b, SIGN.top], [b, SIGN.top, b, SIGN.foot]]; }) },
  { c: GATE, deep: GATE.deep, segs: [...[-1, 1].map(s => [GATE.x + s * (GATE.w / 2 + RIM), GATE.y, GATE.x + s * (GATE.w / 2 + RIM), GATE.y - GATE.deep]), [GATE.x - GATE.w / 2, GATE.y - GATE.deep, GATE.x + GATE.w / 2, GATE.y - GATE.deep]], lid: [-1, 1].map(s => [GATE.x, GATE.y + LID, GATE.x + s * (GATE.w / 2 + RIM), GATE.y]) },
  ...LANTERNS.map(p => ({ c: p, deep: CUP_DEEP, segs: cupSegs(p, CUP_DEEP) })),
];
for (const q of CUPS) q.reach = Math.max(q.c.w / 2, q.wide || 0) + RIM * 2 + R;

export class Board {
  constructor(rnd = Math.random, on = () => {}) {
    this.rnd = rnd; this.on = on; this.balls = []; this.t = 0;
    this.gate = null;                           // during a fever: { time, run, caught }
    this.lit = { ll: false, lc: false, lr: false };
    this.mills = MILLS.map(() => ({ a: rnd() * 6, w: 0 }));
    this.acc = 0; this.nextId = 1;
  }
  get allLit() { return this.lit.ll && this.lit.lc && this.lit.lr; }
  // power 0..1: low drops on the left, high goes all the way right.
  launch(power) {
    const v = 19.2 + power * 9.5 + (this.rnd() - .5) * .55;
    const b = { id: this.nextId++, x: .26, y: .6, vx: 0, vy: v, lane: true, age: 0, spin: 0 };
    if (this.gate) this.gate.run = true;
    this.balls.push(b);
    return b;
  }
  // the clock waits for the first shot, and balls still falling at the end get a moment to land
  openGate(time = GATE_TIME) { this.gate = { time, run: false, caught: 0 }; this.on('gateOpen', this.gate); }
  step(dt) {
    this.acc = Math.min(this.acc + dt, .1);
    const h = 1 / 300;
    while (this.acc >= h) { this.acc -= h; this.tick(h); }
  }
  tick(h) {
    this.t += h;
    if (this.gate?.run && (this.gate.time -= h) < -GATE_GRACE) { const g = this.gate; this.gate = null; this.on('gateClose', g); }
    for (const m of this.mills) { m.a += m.w * h; m.w *= 1 - .9 * h; }
    const B = this.balls;
    for (let i = B.length - 1; i >= 0; i--) {
      const b = B[i];
      b.age += h;
      // a ball balanced on a pin gets a tap, the way a player would knock on the glass
      b.still = b.vx * b.vx + b.vy * b.vy < 1.2 ? (b.still || 0) + h : Math.max(0, (b.still || 0) - h * 2);
      if (b.still > .3 && !b.lane) { b.still = 0; b.vx += (this.rnd() < .5 ? -1 : 1) * (1.5 + this.rnd() * 1.5); b.vy += 2.5; }
      b.vy -= G * h;
      const py = b.y;
      b.x += b.vx * h; b.y += b.vy * h;
      if (this.collide(b, py, h)) { B.splice(i, 1); continue; }
      if (b.age > 25) { B.splice(i, 1); this.on('drain', b); }
    }
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
      const a = B[i], b = B[j], dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
      if (a.lane !== b.lane || d2 > 4 * R * R || d2 < 1e-9) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, o = (2 * R - d) / 2;
      a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o;
      const v = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (v < 0) { const k = v * .8; a.vx += nx * k; a.vy += ny * k; b.vx -= nx * k; b.vy -= ny * k; }
    }
  }
  bounce(b, nx, ny, depth, e, fr = 0) {
    b.x += nx * depth; b.y += ny * depth;
    const v = b.vx * nx + b.vy * ny;
    if (v < 0) {
      b.vx -= (1 + e) * v * nx; b.vy -= (1 + e) * v * ny;
      if (fr) { const t = -b.vx * ny + b.vy * nx; b.vx += t * fr * ny; b.vy -= t * fr * nx; }
    }
    return -v;
  }
  seg(b, s) {
    const ex = s[2] - s[0], ey = s[3] - s[1], t = Math.max(0, Math.min(1, ((b.x - s[0]) * ex + (b.y - s[1]) * ey) / (ex * ex + ey * ey)));
    const dx = b.x - s[0] - ex * t, dy = b.y - s[1] - ey * t, d = Math.hypot(dx, dy), m = R + RIM;
    return d < m && d > 0 ? this.bounce(b, dx / d, dy / d, m - d, .3) : 0;
  }
  collide(b, py, h) {
    // still climbing the launch lane: fell back down means the ball comes home
    if (b.lane) {
      if (b.y < .3 && b.vy < 0) { this.on('return', b); return true; }
      if (b.x < R + .02) { b.x = R + .02; if (b.vx < 0) b.vx = 0; }
      if (b.y > LANE.top + .25 && b.x > LANE.x - .05) b.lane = false;
    } else if (b.y < LANE.top + .55 && b.x < LANE.x + R + .02) {    // the flap over the lane is shut behind it
      this.bounce(b, 1, .15, LANE.x + R + .02 - b.x, .35);
    }
    // outer wall
    if (b.y > ARC.y) {
      const dx = b.x - ARC.x, dy = b.y - ARC.y, d = Math.hypot(dx, dy), lim = ARC.r - R;
      if (d > lim) {
        const hit = this.bounce(b, -dx / d, -dy / d, d - lim, b.lane || b.vx > 6 ? 0 : .3);
        // rubber stop at the top right
        if (dx > 3.4 && b.vx > 0 && dy > 0) { b.vx *= -.18; b.vy *= .3; if (hit > 0) this.on('wall', b, 8); }
      }
    } else if (b.x > W - R) { if (this.bounce(b, -1, 0, b.x - W + R, .45) > 2) this.on('wall', b, 3); }
    // pins
    const list = GRID.get(Math.floor(b.x / CELL) * 100 + Math.floor(b.y / CELL));
    if (list && !(b.lane && b.x < LANE.x)) for (const i of list) {
      const p = PINS[i], dx = b.x - p[0], dy = b.y - p[1], d2 = dx * dx + dy * dy, m = R + PIN;
      if (d2 < m * m) {
        const d = Math.sqrt(d2) || .001;
        const v = this.bounce(b, dx / d, dy / d, m - d, .52);
        b.vx += (this.rnd() - .5) * .5;
        if (v > .9) this.on('pin', b, v, i);
      }
    }
    for (let i = 0; i < (b.y < SLOT_TOP + R ? SEGS.length : 1); i++) {
      const s = SEGS[i];
      if (i === 0 && b.lane && b.x < LANE.x) { if (b.y < LANE.top && b.x > LANE.x - R) { b.x = LANE.x - R; if (b.vx > 0) b.vx = 0; } continue; }
      const ex = s[2] - s[0], ey = s[3] - s[1];
      const t = Math.max(0, Math.min(1, ((b.x - s[0]) * ex + (b.y - s[1]) * ey) / (ex * ex + ey * ey)));
      const dx = b.x - s[0] - ex * t, dy = b.y - s[1] - ey * t, d = Math.hypot(dx, dy);
      if (d < R && d > 0) { if (this.bounce(b, dx / d, dy / d, R - d, .35) > 1.5) this.on('wall', b, 2); }
    }
    { const dx = b.x - WHEEL.x, dy = b.y - WHEEL.y, d = Math.hypot(dx, dy); if (d < WHEEL.r + R && this.bounce(b, dx / d, dy / d, WHEEL.r + R - d, .45) > 1.5) this.on('wall', b, 3); }
    MILLS.forEach((m, i) => {
      const dx = b.x - m.x, dy = b.y - m.y, d = Math.hypot(dx, dy);
      if (d > m.r + R) return;
      const s = this.mills[i];
      for (let k = 0; k < 4; k++) {               // four paddles
        const a = s.a + k * Math.PI / 2, ux = Math.cos(a), uy = Math.sin(a);
        const t = Math.max(0, Math.min(m.r, dx * ux + dy * uy)), qx = dx - ux * t, qy = dy - uy * t, q = Math.hypot(qx, qy);
        if (q < R + .03 && q > 0) {
          const nx = qx / q, ny = qy / q, sv = s.w * t;
          b.vx += uy * sv * .3; b.vy -= ux * sv * .3;
          const v = this.bounce(b, nx, ny, R + .03 - q, .3);
          if (v > 0) { s.w -= (ux * ny - uy * nx) * v * t * 1.6; s.w = Math.max(-9, Math.min(9, s.w)); this.on('mill', b, v); }
        }
      }
    });
    // cup walls and the gate's lid
    for (const q of CUPS) {
      if (b.lane || Math.abs(b.x - q.c.x) > q.reach || b.y > q.c.y + .8 || b.y < q.c.y - q.deep - .25) continue;
      for (const s of q.segs) this.seg(b, s);
      if (q.lid && !this.gate && this.seg(b, q.lid[b.x < q.c.x ? 0 : 1]) > 1.5) this.on('lid', b);
    }
    // a cup catches a ball that drops below its rim; compare with where the ball last stood, so a shove from another ball counts too
    const was = b.py ?? py; b.py = b.y;
    const cross = (x, y, w) => was >= y && b.y < y && Math.abs(b.x - x) < w / 2 + RIM;
    if (cross(WCUP.x, WCUP.y, WCUP.w)) { const gold = this.allLit; if (gold) this.lit = { ll: false, lc: false, lr: false }; this.on('wheel', b, gold); return true; }
    if (this.gate && cross(GATE.x, GATE.y, GATE.w)) { this.gate.caught++; this.on('gate', b, this.gate); return true; }
    for (const p of LANTERNS) if (cross(p.x, p.y, p.w)) {
      const was = this.lit[p.id]; this.lit[p.id] = true;
      const split = was && LIT_LANTERN === 'split' && !b.kid; this.on('lantern', b, p, was ? (split ? 'split' : 'pay') : 'lit');
      if (split) for (const s of [-1, 1]) this.balls.push({ id: this.nextId++, x: p.x + s * (p.w / 2 + RIM * 2 + R + .06), y: p.y + .12, vx: s * (1 + this.rnd() * 1.6), vy: 5 + this.rnd() * 2, age: 0, kid: true });
      return true;
    }
    // the bottom row; an empty cup is a lost ball
    if (b.y < SLOT_IN && !b.lane) { const p = POCKETS[Math.max(0, Math.min(POCKETS.length - 1, Math.floor((b.x - LANE.x) / POCKETS[0].w)))]; this.on(p.pay ? 'pocket' : 'drain', b, p); return true; }
    return false;
  }
}

// The prize wheels. Each wedge is drawn exactly as wide as its chance, in percent.
export const WHEELS = {
  plain: [
    { w: 1.5, kind: 'keys', n: 1 },
    { w: 20, kind: 'dust', n: 2 },
    { w: 9, kind: 'dust', n: 5 },
    { w: 10, kind: 'heat', n: 2 },
    { w: 15, kind: 'dust', n: 3 },
    { w: 9, kind: 'dust', n: 5 },
    { w: 10, kind: 'heat', n: 2 },
    { w: 20, kind: 'dust', n: 2 },
    { w: 5.5, kind: 'dust', n: 10 },
  ],
  gold: [
    { w: 1.5, kind: 'fever', n: 0 },
    { w: 7, kind: 'keys', n: 1 },
    { w: 12, kind: 'heat', n: 15 },
    { w: 12, kind: 'dust', n: 10 },
    { w: 8, kind: 'keys', n: 1 },
    { w: 11, kind: 'dust', n: 20 },
    { w: 1, kind: 'keys', n: 10 },
    { w: 12, kind: 'dust', n: 10 },
    { w: 8, kind: 'keys', n: 1 },
    { w: 11, kind: 'heat', n: 15 },
    { w: 2, kind: 'keys', n: 3 },
    { w: 7, kind: 'keys', n: 1 },
    { w: 7.5, kind: 'dust', n: 20 },
  ],
};;
// A newcomer's first spin always lands on a key, so everyone gets to see behind a door early on.
export function spinWheel(rnd, gold, first = false) {
  const WEDGES = WHEELS[gold ? 'gold' : 'plain'];
  if (first) return WEDGES.findIndex(d => d.kind === 'keys');
  let r = rnd() * WEDGES.reduce((a, d) => a + d.w, 0);
  return Math.max(0, WEDGES.findIndex(d => (r -= d.w) < 0));
}
