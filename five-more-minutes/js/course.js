// What is laid on the path ahead: obstacles in rows, and tickets along a way through that is known to exist.
// Pure rules, no drawing. Everything is measured in metres along the run.
//
// A pattern is a list of rows, each three characters: left, middle, right lane.
//   .  nothing          h  hop: jump it        d  duck: roll under it     b  bar: jump or roll
//   w  wall             R  block with a ramp   B  block without a ramp    =  the block goes on
//   M  mover, meets you here                   s  sweep, is in this lane as you arrive
//   m  slam, down as you arrive                u  slam, up as you arrive (a bluff)
//   p  pit
export const LANE = 2.2, RAMP = 4, TOP = 2.4;
export const RIDES = ['midway', 'love', 'funhouse', 'bigtop', 'ghost', 'coaster'];

const P = (tier, ...rows) => ({ tier, rows });
/** For any ride. */
const COMMON = [
  P(0, 'h..', '..h'), P(0, '.h.', '...', 'h.h'), P(0, 'w..', '..w'), P(0, '.w.', '...', 'w.w'), P(0, 'hhh'), P(0, 'ddd'), P(0, 'bbb'), P(0, '.d.', 'h..'), P(0, 'w.h', '...', 'h.w'),
  P(0, 'R..', '=..', '=.h'), P(0, '..R', 'h.=', '..='), P(0, 'M..', '...', '..M'), P(0, '.M.', '...', 'M..'),
  P(1, 'wh.', '...', '.hw'), P(1, 'whw'), P(1, 'wdw', '...', 'h.h'), P(1, 'hhh', '...', 'ddd'), P(1, 'ddd', '...', 'hhh'), P(1, 'wbw', '...', '.w.'), P(1, 'R.w', '=..', '=w.', '=..'),
  P(1, 'R.R', '=.=', '=h=', '=.='), P(1, 'BRB', '===', '==='), P(1, 'w.w', '.w.', 'w.w'), P(1, 'M.w', '...', 'w.M'), P(1, '.s.', '...', 's.s'), P(1, 'm.m', '...', '.m.'), P(1, 'ppp'), P(1, 'p.p', '...', '.p.'),
  P(2, 'wwh', '...', 'hww'), P(2, 'wwd', '...', 'dww', '...', 'whw'), P(2, 'R.B', '=h=', '=.=', '=d='), P(2, 'RB.', '==.', '==w', '==.'), P(2, 'MhM', '...', 'dwd'), P(2, 'M.M', '.M.', 'M.M'), P(2, 'hhh', 'ddd', 'hhh'),
  P(2, 'mum', '...', 'umm'), P(2, 'ppp', '...', 'whw'), P(2, 's.w', '...', 'w.s', '...', 'hdh'), P(2, 'wbw', 'bwb', 'wbw'),
  P(3, 'whw', 'ddd', 'wwh'), P(3, 'MhM', '...', 'hMM', 'ddd'), P(3, 'RBB', '===', '===', '...', 'hhh'), P(3, 'ppp', 'ddd', 'ppp'), P(3, 'wdw', 'whw', 'wdw'), P(3, 'mhm', 'hmm', 'mdm'), P(3, 'w.w', 'M.M', 'wdw', 'h.M'),
];
/** What each ride does more of. `like` weighs patterns by the obstacle kinds in them. */
export const FLAVOUR = {
  midway: { like: { h: 1.4, m: 2, s: 1.5, R: 1.3 }, own: [P(0, 'm..', '...', '..m'), P(0, '.s.', '...', 's..'), P(1, 'mhm', '...', 'h.h'), P(1, 'R.m', '=..', '=m.')] },
  love: { like: { p: 3, d: 1.5, M: 1.4, w: 0.7 }, own: [P(0, 'ppp', '...', 'ddd'), P(0, 'p..', '..p'), P(0, 'pp.', '...', '.pp'), P(1, 'p.M', '...', 'M.p'), P(2, 'ppp', '...', 'ppp', '...', 'ddd')] },
  funhouse: { like: { b: 2, s: 2.2, m: 1.6, w: 1.2 }, own: [P(0, 'b.b', '...', '.b.'), P(1, 'bwb', '...', 'wbw'), P(1, 'sbs', '...', 'bsb'), P(2, 'bbb', '...', 'mbm')] },
  bigtop: { like: { h: 1.6, M: 1.6, s: 1.6, d: 1.2 }, own: [P(0, 'hhh', '...', 'hhh'), P(1, 'MhM', '...', '.h.'), P(1, 's.h', '...', 'h.s'), P(2, 'hhh', '...', 'whw', '...', 'hhh')] },
  ghost: { like: { m: 2, d: 1.8, w: 1.3, M: 1.2 }, own: [P(0, 'd.d', '...', '.d.'), P(1, 'wdw', '...', 'dwd'), P(1, 'mdm', '...', 'dmd'), P(2, 'ddd', '...', 'mum', '...', 'ddd')] },
  coaster: { like: { M: 2.4, R: 2, B: 1.6, p: 1.8, m: 0.5, s: 0.5 }, own: [P(0, 'M.M', '...', '.M.'), P(0, 'ppp', '...', 'M..'), P(1, 'R.M', '=..', '=.M', '=..'), P(2, 'RBB', '===', '===', '...', 'ppp'), P(2, 'MpM', '...', 'pMp')] },
};
const KIND = { h: 'hop', d: 'duck', b: 'bar', w: 'wall', M: 'mover', s: 'sweep', m: 'slam', u: 'slam', p: 'pit' };
const BLOCK = 'RB=';

/** The way through: the least fussy sequence of lanes and moves. Returns [{ lane, up, act }] a row, or null. `up`: on top of a block. */
export function solve(rows, from = null) {
  const cost = { '.': 0, h: 1, d: 1, b: 1, u: 2, p: 1 }, at = (i, l) => rows[i]?.[l] ?? '.';
  let front = new Map();
  for (let l = 0; l < 3; l++) front.set(l * 2, { c: from == null ? 0 : Math.abs(l - from) * 0.5, way: [], lane: l, up: 0 });
  for (let i = 0; i < rows.length; i++) {
    const next = new Map(), offer = (lane, up, c, act, was) => { const k = lane * 2 + up, o = next.get(k); if (!o || c < o.c) next.set(k, { c, way: [...was.way, { lane, up, act }], lane, up }); };
    for (const w of front.values()) for (let d = -1; d <= 1; d++) {
      const l = w.lane + d; if (l < 0 || l > 2) continue;
      const q = at(i, l), c = w.c + (d ? 0.6 : 0);
      if (d && i && BLOCK.includes(at(i - 1, l)) && !w.up && at(i, l) === '=') continue; // the side of a block
      if (w.up) {
        if (q === '=') offer(l, 1, c - 0.3, '', w);
        else if (q === '.') offer(l, 0, c + 0.2, '', w);
      } else if (q === 'R') offer(l, 1, c - 0.4, '', w);
      else if (q === '=' || q === 'B' || q === 'w' || q === 'M' || q === 's' || q === 'm') continue;
      else offer(l, 0, c + (cost[q] ?? 0) * 0.35, q === 'h' || q === 'p' ? 'jump' : q === 'd' ? 'roll' : q === 'b' ? (l + i) % 2 ? 'jump' : 'roll' : '', w);
    }
    if (!next.size) return null;
    front = next;
  }
  return [...front.values()].sort((a, b) => a.c - b.c)[0].way;
}
export const allPatterns = () => [...COMMON.map((p) => ['common', p]), ...Object.entries(FLAVOUR).flatMap(([k, f]) => f.own.map((p) => [k, p]))];

export function random(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const mirror = (rows) => rows.map((r) => r[2] + r[1] + r[0]);

/** Running speed after `t` seconds. */
export const speedAt = (t) => 12 + 13 * (1 - Math.exp(-t / 190));
/** Seconds between rows: time to read, then move. */
const beatAt = (t) => 0.60 + 0.34 * Math.exp(-t / 130);
export const RIDE_TIME = 60;

export class Course {
  constructor(seed, first = 'midway', from = 0) {
    this.rnd = random(seed); this.items = []; this.tickets = []; this.prizes = []; this.rides = []; this.route = [];
    this.end = 0; this.t = from; this.id = 0; this.lane = 1; this.lap = 0; this.queue = []; this.recent = []; this.nextPrize = 260; this.first = first;
    this.nextRide(0);
  }
  /** The first lap goes round in order from wherever it starts; after that, shuffled, never the same ride twice running. */
  nextRide(at) {
    const last = this.rides[this.rides.length - 1];
    if (!this.queue.length) {
      if (!last) { const k = RIDES.indexOf(this.first); this.queue = [...RIDES.slice(k), ...RIDES.slice(0, k)]; }
      else { this.lap++; const q = [...RIDES]; do { for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; } } while (q[0] === last.id); this.queue = q; }
    }
    let len = 0; for (let i = 0; i < RIDE_TIME; i++) len += speedAt(this.t + i); len = Math.ceil(len / 12) * 12; // whole stretches of scenery
    const ride = { id: this.queue.shift(), from: at, to: at + len, lap: this.lap, n: this.rides.length }; this.rides.push(ride); this.ride = ride;
    this.end = at + (last ? speedAt(this.t) * 1.5 : Math.max(46, speedAt(this.t) * 3)); // room to look around
    return ride;
  }
  /** What comes after the one being laid, so its pictures can be fetched. */
  upNext() { return this.queue[0] ?? null; }
  pick() {
    const f = FLAVOUR[this.ride.id], top = Math.min(3, this.t / 55), r = this.rnd;
    const all = [...f.own.map((p) => [p, 2.4]), ...COMMON.map((p) => [p, 1])].map(([p, k]) => {
      if (p.tier > top + 0.2 || this.recent.includes(p)) return [p, 0];
      let w = k * (p.tier < top - 1.6 ? 0.35 : 1); const seen = new Set(p.rows.join('')); for (const c of seen) w *= f.like[c] ?? 1;
      return [p, Math.min(6, w)];
    });
    let sum = 0; for (const a of all) sum += a[1]; let x = r() * sum; for (const [p, w] of all) if ((x -= w) < 0) { this.recent.push(p); if (this.recent.length > 5) this.recent.shift(); return p; }
    return COMMON[0];
  }
  /** Lay the path out to distance `to`. `t` is how long the run has gone on, so that what is laid fits the speed it will be met at. */
  lay(to) {
    while (this.end < to) {
      const v = speedAt(this.t), gap = v * beatAt(this.t);
      if (this.end > this.ride.to - v * 2.2) { const at = this.ride.to; this.t += (at - this.end) / v; this.end = at; this.nextRide(at); continue; }
      const p = this.pick(), rows = this.rnd() < 0.5 ? p.rows : mirror(p.rows), way = solve(rows, this.lane) ?? rows.map(() => ({ lane: this.lane, up: 0, act: '' })), s0 = this.end;
      const say = (kind, lane, s, o = {}) => { const it = { id: ++this.id, kind, lane, x: (lane - 1) * LANE, s, ride: this.ride.id, rnd: this.rnd(), ...o }; this.items.push(it); return it; };
      rows.forEach((row, i) => {
        const s = s0 + i * gap;
        if (row === 'ppp') { say('pit', 1, s, { wide: 3 }); return; }
        for (let l = 0; l < 3; l++) {
          const c = row[l];
          if (c === 'R' || c === 'B') { let n = 1; while (rows[i + n]?.[l] === '=') n++; say('block', l, s, { ramp: c === 'R', len: Math.max(7, n * gap - gap * 0.45) }); }
          else if (c === 'M') { let n = i + 1; while (n < rows.length && rows[n][l] === '.') n++; say('mover', l, s, { len: 7, v: 6 + 5 * this.rnd(), room: Math.max(0, (n - i) * gap - 8.5) }); } // it may not come through what stands behind it
          else if (c === 's') say('sweep', l, s, { dir: l === 0 ? -1 : l === 2 ? 1 : this.rnd() < 0.5 ? -1 : 1 });
          else if (c === 'm' || c === 'u') say('slam', l, s, { down: c === 'm' });
          else if (c === 'p') say('pit', l, s, { wide: 1 });
          else if (KIND[c]) say(KIND[c], l, s);
        }
      });
      way.forEach((w, i) => this.route.push({ s: s0 + i * gap, ...w }));
      this.scatter(way, s0, gap, v);
      this.lane = way[way.length - 1].lane;
      const rest = gap * (1.15 + 0.5 * this.rnd() * Math.exp(-this.t / 200)) + (way[way.length - 1].up ? gap * 0.5 : 0), len = (rows.length - 1) * gap + rest;
      this.end += len; this.t += len / v;
    }
  }
  /** Tickets along the way through, arcing over what has to be jumped; now and then a prize. */
  scatter(way, s0, gap, v) {
    const step = Math.max(1.5, v * 0.105), put = (lane, s, y) => this.tickets.push({ id: ++this.id, x: (lane - 1) * LANE, s, y });
    if (s0 > this.nextPrize) {
      const kinds = ['magnet', 'candy', 'balloons', 'double', 'bumper'], w = [1, 0.9, 0.9, 1, 0.6]; let x = this.rnd() * 4.4, k = 0; while ((x -= w[k]) > 0 && k < 4) k++;
      if (kinds[k] === this.lastPrize) k = (k + 1) % 5; this.lastPrize = kinds[k];
      const w0 = way[0]; this.prizes.push({ id: ++this.id, kind: kinds[k], x: (w0.lane - 1) * LANE, s: s0 - gap * 0.5, y: 0.15 }); this.nextPrize = s0 + v * (17 + 9 * this.rnd());
    }
    if (this.rnd() < 0.3) return;
    way.forEach((w, i) => {
      const s = s0 + i * gap, y = w.up ? TOP : 0;
      if (w.act === 'jump') { const half = jumpOf(v).time * v * 0.42; for (let d = -half; d <= half + 0.01; d += half / 2) put(w.lane, s + d, 0.35 + 1.45 * (1 - (d / half) ** 2)); }
      else if (w.act === 'roll') for (let k = -1; k <= 1; k++) put(w.lane, s + k * step, 0.12);
      else { const n = Math.min(4, Math.floor(gap * 0.7 / step)); for (let k = 0; k < n; k++) put(w.lane, s + (k - 1) * step + (w.up && !way[i - 1]?.up ? RAMP + 1 : 0), y + 0.3); }
    });
  }
  /** Throws away what is behind. */
  drop(s) {
    const keep = (a, len = 0) => { let n = 0; for (const q of a) if (q.s + (q.len ?? len) > s && !q.gone) a[n++] = q; a.length = n; };
    keep(this.items, 1); keep(this.tickets); keep(this.prizes); keep(this.route);
    while (this.rides.length > 1 && this.rides[0].to < s - 20) this.rides.shift();
  }
  rideAt(s) { for (const r of this.rides) if (s < r.to) return r; return this.ride; }
}
/** A jump keeps its height and gets a little quicker with the running. */
export const jumpOf = (v) => { const time = 0.70 - 0.13 * Math.min(1, Math.max(0, (v - 12) / 12)); return { time, high: 1.75, g: 8 * 1.75 / (time * time) }; };
