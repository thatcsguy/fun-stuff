// Pachinko physics and rules. Units: the board is 10 wide and 13 tall, y up.
// Balls really fall through the pins; nothing about where they land is decided in advance.
// A ball is a solid steel sphere with spin: every touch is one impulse along the contact (bounce) and one across it (grip, never more than friction allows).
export const W = 10, R = .18, PIN = .055, G = 32, H = 1 / 300;
export const ARC = { x: 5, y: 8, r: 5 };
export const LANE = { x: .52, top: 7.4, foot: .6, pull: .36, flap: .55 };        // the ball climbs between the left wall and this rail. It starts on the plunger at the foot, which comes down by as much as pull; the flap above the rail only lets balls out
// Bounciness and grip of what a ball can touch.
export const STUFF = { pin: [.54, .22], rail: [.3, .05], wood: [.45, .25], cup: [.42, .22], drum: [.5, .3], rubber: [.34, .5], mill: [.4, .2], ball: [.86, .08] };
export const STOP = { a: .5, r: .2 };           // the rubber stop on the rail at the top right: its angle on the arc, and its size
// Three lanterns, far apart. With all of them lit the next spin uses the gold wheel, and then they go out.
export const LANTERNS = [
  { id: 'll', x: 2.03, y: 6.4, w: .6, lantern: true },
  { id: 'lc', x: 4.94, y: 8.53, w: .58, lantern: true },
  { id: 'lr', x: 8.71, y: 8.02, w: .66, lantern: true },
];
export const WHEEL = { x: 5, y: 2.62, r: 1.5 };  // the prize wheel stands on the board and balls bounce off it
export const WCUP = { x: 5, y: 5.0, w: .56 };
// The wheel cup sits on its own sign: sloped shoulders under the rim, then straight down to the wheel.
export const SIGN = { w: 1.5, top: 4.74, foot: 4.0 };
export const GATE = { x: 8.1, y: 3.2, w: 1.6, deep: 1.1 };
// Balls are free. One row of cups along the bottom, side by side, so every ball lands in one. Most pay nothing, some a little gold (see src/state.js).
export const SLOT_TOP = .74, SLOT_IN = .46;
export const POCKETS = (() => {
  const no = null, heat = { heat: 1 }, c = n => ({ dust: n }), row = [no, heat, no, c(1), no, c(20), no, heat, no, c(5), no], w = (W - LANE.x) / row.length;   // the middle cup sits under the wheel, so it is the hard one
  return row.map((pay, i) => ({ id: `b${i}`, x: LANE.x + (i + .5) * w, y: SLOT_IN, w, pay }));
})();
// What a shot of each strength mostly reaches, for the strength meter and the slider.
export const ZONES = [{ id: 'll', from: .34, to: .62, name: 'Left lantern' }, { id: 'lc', from: .64, to: .74, name: 'Middle lantern' }, { id: 'wheel', from: .74, to: .84, name: 'Wheel cup' }, { id: 'lr', from: .87, to: .98, name: 'Right lantern' }];
export const zoneAt = p => ZONES.find(z => p >= z.from && p < z.to);
// Holding the button fills the meter from LOW to 1 and back down again, this many seconds each way.
export const LOW = .15, FILL = 1.5;
export const meterAt = t => { const k = (t / FILL) % 2; return LOW + (1 - LOW) * (k < 1 ? k : 2 - k); };
export const MILLS = [{ x: 3.55, y: 6.86, r: .5 }, { x: 6.55, y: 7.7, r: .5 }];
export const GATE_KEYS = 1, GATE_TIME = 10, GATE_GRACE = 4, GATE_POWER = .95, FEVER_RATE = .21;
export const AUTO_RATE = 1.2, HAND_RATE = .4;     // seconds between balls: auto keeps the pace of a hand on the meter, and no key can be hammered faster than this
export const HEAT_FULL = 340;                    // the red tube: full means fever
export const LANTERN_HEAT = 1;                   // lighting a lantern warms the tube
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
    if (Math.hypot(x - WHEEL.x, y - WHEEL.y) < WHEEL.r + .52) return false;
    for (const m of MILLS) if (Math.hypot(x - m.x, y - m.y) < m.r + .44) return false;
    for (const p of LANTERNS) if (Math.abs(x - p.x) < p.w / 2 + .24 && y > p.y - .75 && y < p.y + .42) return false;
    if (Math.abs(x - WCUP.x) < WCUP.w / 2 + .35 && y > WCUP.y - .3 && y < WCUP.y + .7) return false;
    if (Math.abs(x - WCUP.x) < SIGN.w / 2 + .46 && y > SIGN.foot - .3 && y < SIGN.top + .2) return false;
    if (Math.abs(x - GATE.x) < GATE.w / 2 + .55 && y > GATE.y - GATE.deep - .32 && y < GATE.y + .75) return false;
    return true;
  };
  for (let j = 0, y = 1.45; y < 12.6; y += .62, j++)
    for (let x = .75 + (j % 2) * .36; x < 9.7; x += .72) {
      const px = x + Math.sin(j * 7.3 + x * 5.1) * .035;
      if (clear(px, y)) PINS.push([px, y]);
    }
    // two guards over every lantern, and no other pin so near one that a ball could sit between them
    for (const p of LANTERNS) for (const s of [-1, 1]) { const x = p.x + s * (p.w / 2 + .1), y = p.y + .32, near = PINS.findIndex(q => Math.hypot(q[0] - x, q[1] - y) < 2 * (R + PIN) + .08); if (near >= 0) PINS.splice(near, 1); PINS.push([x, y]); }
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
const ROUGH = .16;                               // how much a pin may turn a bounce, in radians either way, doubled
// How fast the plunger throws: the softest shot, what full power adds, and how much no two shots are alike.
export const SHOT = { from: 21.2, more: 10.6, shake: .5 };
const CUPS = [
  { c: WCUP, deep: WCUP.y - SIGN.foot, wide: SIGN.w / 2, segs: [-1, 1].flatMap(s => { const a = WCUP.x + s * (WCUP.w / 2 + RIM), b = WCUP.x + s * SIGN.w / 2; return [[a, WCUP.y, b, SIGN.top], [b, SIGN.top, b, SIGN.foot]]; }) },
  { c: GATE, deep: GATE.deep, segs: [...[-1, 1].map(s => [GATE.x + s * (GATE.w / 2 + RIM), GATE.y, GATE.x + s * (GATE.w / 2 + RIM), GATE.y - GATE.deep]), [GATE.x - GATE.w / 2, GATE.y - GATE.deep, GATE.x + GATE.w / 2, GATE.y - GATE.deep]], lid: [-1, 1].map(s => [GATE.x, GATE.y + LID, GATE.x + s * (GATE.w / 2 + RIM), GATE.y]) },
  ...LANTERNS.map(p => ({ c: p, deep: CUP_DEEP, segs: cupSegs(p, CUP_DEEP) })),
];
for (const q of CUPS) q.reach = Math.max(q.c.w / 2, q.wide || 0) + RIM * 2 + R;

STOP.x = ARC.x + Math.cos(STOP.a) * (ARC.r - R); STOP.y = ARC.y + Math.sin(STOP.a) * (ARC.r - R);
const MILL_I = .16, SPIN = 2.5;                  // how heavy a windmill is to turn, and 1 / (2/5) for a solid sphere

export class Board {
  constructor(rnd = Math.random, on = () => {}) {
    this.rnd = rnd; this.on = on; this.balls = []; this.t = 0;
    this.gate = null;                           // during a fever: { time, run, caught }
    this.lit = { ll: false, lc: false, lr: false };
    this.mills = MILLS.map(() => ({ a: rnd() * 6, w: 0 }));
    this.acc = 0; this.nextId = 1;
  }
  get allLit() { return this.lit.ll && this.lit.lc && this.lit.lr; }
  // how far the clock is into the next tick, 0 to 1: the view draws balls between their last two places
  get between() { return this.acc / H; }
  // power 0..1: low drops on the left, high goes all the way right.
  launch(power) {
    const v = SHOT.from + power * SHOT.more + (this.rnd() - .5) * SHOT.shake;
    const b = { id: this.nextId++, x: LANE.x / 2, y: LANE.foot - LANE.pull * power, vx: 0, vy: v, w: 0, a: 0, lane: true, age: 0, hits: 0 }; b.ox = b.x; b.oy = b.y;
    if (this.gate) this.gate.run = true;
    this.balls.push(b);
    return b;
  }
  // the clock waits for the first shot, and balls still falling at the end get a moment to land
  openGate(time = GATE_TIME) { this.gate = { time, run: false, caught: 0 }; this.on('gateOpen', this.gate); }
  step(dt) {
    this.acc = Math.min(this.acc + dt, .1);
    while (this.acc >= H) { this.acc -= H; this.tick(H); }
  }
  tick(h) {
    this.t += h;
    if (this.gate?.run && (this.gate.time -= h) < -GATE_GRACE) { const g = this.gate; this.gate = null; this.on('gateClose', g); }
    for (const m of this.mills) { m.a += m.w * h; m.w *= 1 - .7 * h; }
    const B = this.balls;
    for (let i = B.length - 1; i >= 0; i--) {
      const b = B[i];
      b.age += h; b.ox = b.x; b.oy = b.y;
      // a ball balanced on a pin gets a tap, the way a player would knock on the glass
      b.still = b.vx * b.vx + b.vy * b.vy < .8 ? (b.still || 0) + h : Math.max(0, (b.still || 0) - h * 2);
      if (b.still > .3 && !b.lane) { b.still = 0; b.vx += (this.rnd() < .5 ? -1 : 1) * (1.5 + this.rnd() * 1.5); b.vy += 2.5; }
      b.vy -= G * h; b.a += b.w * h;
      const py = b.y;
      b.x += b.vx * h; b.y += b.vy * h;
      if (this.collide(b, py)) { B.splice(i, 1); continue; }
      if (b.age > 25) { B.splice(i, 1); this.on('drain', b); }
    }
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
      const a = B[i], b = B[j], dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
      if (a.lane !== b.lane || d2 > 4 * R * R || d2 < 1e-9) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, o = (2 * R - d) / 2;
      a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o;
      const v = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (v >= 0) continue;
      const jn = -(1 + STUFF.ball[0]) * v / 2, slip = -(b.vx - a.vx) * ny + (b.vy - a.vy) * nx - (a.w + b.w) * R, max = STUFF.ball[1] * jn, jt = Math.max(-max, Math.min(max, -slip / 7));
      b.vx += nx * jn - ny * jt; b.vy += ny * jn + nx * jt; a.vx -= nx * jn - ny * jt; a.vy -= ny * jn + nx * jt; a.w -= SPIN * jt / R; b.w -= SPIN * jt / R;
      if (-v > 2) this.on('clack', b, -v);
    }
  }
  // One contact. The normal points at the ball; returns how hard it hit, or 0 when it was already leaving.
  hit(b, nx, ny, depth, [bounce, grip]) {
    b.x += nx * depth; b.y += ny * depth;
    const v = -(b.vx * nx + b.vy * ny); if (v <= 0) return 0;
    // steel rings off a hard knock and settles after a soft one
    const jn = (1 + bounce * Math.min(1, v / 1.5)) * v, slip = b.vy * nx - b.vx * ny - b.w * R, max = grip * jn, jt = Math.max(-max, Math.min(max, -slip * 2 / 7));
    b.vx += nx * jn - ny * jt; b.vy += ny * jn + nx * jt; b.w -= SPIN * jt / R;
    return v;
  }
  // a wall from one point to another, r thick on both sides
  wall(b, x0, y0, x1, y1, r, stuff) {
    const ex = x1 - x0, ey = y1 - y0, t = Math.max(0, Math.min(1, ((b.x - x0) * ex + (b.y - y0) * ey) / (ex * ex + ey * ey)));
    const dx = b.x - x0 - ex * t, dy = b.y - y0 - ey * t, d2 = dx * dx + dy * dy, m = R + r; if (d2 >= m * m || !d2) return 0;
    const d = Math.sqrt(d2); return this.hit(b, dx / d, dy / d, m - d, stuff);
  }
  collide(b, py) {
    if (b.lane) {
      // a shot too soft to leave the lane comes home to the plunger
      if (b.y < LANE.foot && b.vy < 0) { this.on('return', b, -b.vy); return true; }
      if (b.y > LANE.top + .25 && b.x > LANE.x - .05) { b.lane = false; this.on('flap', b); }
      else if (b.y < LANE.top && b.x > LANE.x - R) this.hit(b, -1, 0, b.x - LANE.x + R, STUFF.rail);
    } else if (b.y < LANE.top + LANE.flap && b.x < LANE.x + R) {    // the flap over the lane is shut behind it
      const v = this.hit(b, 1, 0, LANE.x + R - b.x, STUFF.rail); if (v > 1.5) this.on('wall', b, v);
    }
    // outer wall: a polished rail the shot rolls along
    if (b.y > ARC.y) {
      const dx = b.x - ARC.x, dy = b.y - ARC.y, d2 = dx * dx + dy * dy, lim = ARC.r - R;
      if (d2 > lim * lim) { const d = Math.sqrt(d2), v = this.hit(b, -dx / d, -dy / d, d - lim, STUFF.rail); if (v > 2.5) this.on('wall', b, v); }
      const sx = b.x - STOP.x, sy = b.y - STOP.y, s2 = sx * sx + sy * sy, m = R + STOP.r;
      if (s2 < m * m) { const s = Math.sqrt(s2) || .001, v = this.hit(b, sx / s, sy / s, m - s, STUFF.rubber); if (v > 1.5) this.on('stop', b, v); }
    } else if (b.x > W - R) { const v = this.hit(b, -1, 0, b.x - W + R, STUFF.wood); if (v > 2) this.on('wall', b, v); }
    else if (b.x < R) this.hit(b, 1, 0, R - b.x, STUFF.rail);
    // pins: brass nails that give a little, and no two of them are quite round
    const list = GRID.get(Math.floor(b.x / CELL) * 100 + Math.floor(b.y / CELL));
    if (list && !b.lane) for (const i of list) {
      const p = PINS[i], dx = b.x - p[0], dy = b.y - p[1], d2 = dx * dx + dy * dy, m = R + PIN;
      if (d2 >= m * m) continue;
      const d = Math.sqrt(d2) || .001, k = (this.rnd() - .5) * ROUGH, nx = (dx - dy * k) / d, ny = (dy + dx * k) / d, n = Math.hypot(nx, ny), v = this.hit(b, nx / n, ny / n, m - d, STUFF.pin);
      if (v > .7) { b.hits++; this.on('pin', b, v, i, nx, ny); }
    }
    if (!b.lane) for (let i = 0; i < (b.y < SLOT_TOP + R ? SEGS.length : 1); i++) { const s = SEGS[i], v = this.wall(b, s[0], s[1], s[2], s[3], 0, STUFF.wood); if (v > 1.5) this.on('wall', b, v); }
    { const dx = b.x - WHEEL.x, dy = b.y - WHEEL.y, d2 = dx * dx + dy * dy, m = WHEEL.r + R; if (d2 < m * m) { const d = Math.sqrt(d2), was = b.w, v = this.hit(b, dx / d, dy / d, m - d, STUFF.drum); if (v) this.on('drum', b, v, (b.w - was) * .02); } }
    for (let i = 0; i < MILLS.length; i++) this.mill(b, MILLS[i], this.mills[i]);
    // cup walls and the gate's lid
    for (const q of CUPS) {
      if (b.lane || Math.abs(b.x - q.c.x) > q.reach || b.y > q.c.y + .8 || b.y < q.c.y - q.deep - .25) continue;
      for (const s of q.segs) { const v = this.wall(b, s[0], s[1], s[2], s[3], RIM, STUFF.cup); if (v > 1) this.on('rim', b, q.c, v); }
      if (q.lid && !this.gate) { const s = q.lid[b.x < q.c.x ? 0 : 1]; if (this.wall(b, s[0], s[1], s[2], s[3], RIM, STUFF.cup) > 1.5) this.on('lid', b); }
    }
    // a cup catches a ball that drops below its rim; compare with where the ball last stood, so a shove from another ball counts too
    const was = b.py ?? py; b.py = b.y;
    const cross = (x, y, w) => was >= y && b.y < y && Math.abs(b.x - x) < w / 2 + RIM;
    if (cross(WCUP.x, WCUP.y, WCUP.w)) { const gold = this.allLit; if (gold) this.lit = { ll: false, lc: false, lr: false }; this.on('wheel', b, gold); return true; }
    if (this.gate && cross(GATE.x, GATE.y, GATE.w)) { this.gate.caught++; this.on('gate', b, this.gate); return true; }
    for (const p of LANTERNS) if (cross(p.x, p.y, p.w)) {
      const was = this.lit[p.id]; this.lit[p.id] = true;
      const split = was && LIT_LANTERN === 'split' && !b.kid; this.on('lantern', b, p, was ? (split ? 'split' : 'pay') : 'lit');
      if (split) for (const s of [-1, 1]) { const x = p.x + s * (p.w / 2 + RIM * 2 + R + .06), y = p.y + .12; this.balls.push({ id: this.nextId++, x, y, ox: x, oy: y, vx: s * (1 + this.rnd() * 1.6), vy: 5.4 + this.rnd() * 2.2, w: -s * 12, a: 0, age: 0, hits: b.hits, kid: true }); }
      return true;
    }
    // the bottom row; an empty cup is a lost ball
    if (b.y < SLOT_IN && !b.lane) { const p = POCKETS[Math.max(0, Math.min(POCKETS.length - 1, Math.floor((b.x - LANE.x) / POCKETS[0].w)))]; this.on(p.pay ? 'pocket' : 'drain', b, p); return true; }
    return false;
  }
  // A windmill turns freely on its axle: what the ball loses the paddle gains, and a fast paddle throws the ball.
  mill(b, m, s) {
    const dx = b.x - m.x, dy = b.y - m.y, far = m.r + R + .03; if (dx * dx + dy * dy > far * far) return;
    for (let k = 0; k < 4; k++) {
      const a = s.a + k * Math.PI / 2, ux = Math.cos(a), uy = Math.sin(a), t = Math.max(0, Math.min(m.r, dx * ux + dy * uy)), qx = dx - ux * t, qy = dy - uy * t, q = Math.hypot(qx, qy), o = R + .03 - q;
      if (o <= 0 || !q) continue;
      const nx = qx / q, ny = qy / q, arm = t * (ux * ny - uy * nx); b.x += nx * o; b.y += ny * o;
      const v = -(b.vx * nx + b.vy * ny) + s.w * arm; if (v <= 0) continue;       // the paddle's own speed counts too
      const j = (1 + STUFF.mill[0] * Math.min(1, v / 1.5)) * v / (1 + arm * arm / MILL_I); b.vx += nx * j; b.vy += ny * j; s.w = Math.max(-22, Math.min(22, s.w - j * arm / MILL_I));
      if (v > .8) this.on('mill', b, v);
    }
  }
}

// Gold pays this many spins in a row, and every one of them counts.
export const GOLD_SPINS = 5;
// The prize wheels. Each wedge is drawn exactly as wide as its chance, in percent.
export const WHEELS = {
  plain: [
    { w: 1.5, kind: 'keys', n: 1 },
    { w: 20, kind: 'dust', n: 1 },
    { w: 9, kind: 'dust', n: 3 },
    { w: 10, kind: 'heat', n: 2 },
    { w: 15, kind: 'dust', n: 2 },
    { w: 9, kind: 'dust', n: 3 },
    { w: 10, kind: 'heat', n: 2 },
    { w: 20, kind: 'dust', n: 1 },
    { w: 5.5, kind: 'dust', n: 10 },
  ],
  gold: [
    { w: .4, kind: 'fever', n: 0 },
    { w: 10, kind: 'dust', n: 5 },
    { w: 4, kind: 'keys', n: 1 },
    { w: 9, kind: 'heat', n: 2 },
    { w: 11, kind: 'dust', n: 3 },
    { w: 2, kind: 'dust', n: 20 },
    { w: 10, kind: 'dust', n: 5 },
    { w: 11, kind: 'dust', n: 3 },
    { w: .4, kind: 'keys', n: 10 },
    { w: 11, kind: 'dust', n: 3 },
    { w: 4, kind: 'keys', n: 1 },
    { w: 9, kind: 'heat', n: 2 },
    { w: 10, kind: 'dust', n: 5 },
    { w: 2, kind: 'dust', n: 20 },
    { w: 6.2, kind: 'dust', n: 10 },
  ],
};
// A newcomer's first spin always lands on a key, so everyone gets to see behind a door early on.
// What a ball in the wheel cup has won: the wedges still to be shown, and how many spins that was to begin with.
export function winSpins(rnd, gold, first) { const of = gold ? GOLD_SPINS : 1; return { gold, of, list: Array.from({ length: of }, (_, i) => spinWheel(rnd, gold, first && !i)) }; }
export function spinWheel(rnd, gold, first = false) {
  const WEDGES = WHEELS[gold ? 'gold' : 'plain'];
  if (first) return WEDGES.findIndex(d => d.kind === 'keys');
  let r = rnd() * WEDGES.reduce((a, d) => a + d.w, 0);
  return Math.max(0, WEDGES.findIndex(d => (r -= d.w) < 0));
}
