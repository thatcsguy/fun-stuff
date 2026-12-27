// The shot for a missed counter: one move of the camera without a cut. It lifts off from the fight's own view as the boss pours to the tower and comes down
// beside it: tower on one side, the arena's middle on the other, so that the pillar is seen to tip over, away from the middle, and to become the hammer behind its back. It drifts there
// while that happens, rises and backs off with the swing, and stands wide for the blow, with the hero in the picture. boss.js then ends it, and the director glides back to the fight's view.
// It is two moving poses, `low` (the side view) and `wide`, and two soft blends (view -> low -> wide). Both ends of a blend stand still, so nothing in it can jerk. The time is the
// attack's own clock, so the picture and the blow cannot drift apart. Which low and which wide, and by which way round:
// the likely ones are flown once in thought, and the one that goes clear of the towers, turns gently and keeps the boss in the picture is taken.
// That is 5 to 20 ms of work, so it is done in small pieces: the way down while the boss still glows (think), the wide view while the camera is low.
import * as THREE from 'three';
import { CFG } from '../core/config.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), RAD = Math.PI / 180;
const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), soft = (x) => { x = clamp(x); return x * x * x * (x * (6 * x - 15) + 10); }, mix = (a, b, k) => a + (b - a) * k, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// arcs: degrees off its front, which is towards the middle (minus: its right hand), from the seizing to the hammer drawn back. Each with what it costs to be taken: from its right it is seen from the front as the hammer forms, from its left from the back
const LOW = { arcs: [[-104, -88], [-76, -90], [-120, -104], [-64, -76], [104, 88], [76, 90], [120, 104], [64, 76]], worse: [0, 0.05, 0.1, 0.1, 0.8, 0.85, 0.9, 0.9], dist: [22, 20.5], y: [4.2, 5.4], fov: [40, 42], out: [3.4, 2.2], at: [5.2, 5.0] };      // m from it, m up, lens; what it looks at: m from it on the tower's side, m up
const WIDE = { fov: 40, fit: 0.84, top: 0.76, bottom: 0.7, creep: 0.9, tries: 14 };      // shares of the half screen everything stays in (the bars take the rest); m/s it goes on backing off
const BODY = 2.6;                                                                        // m a tower takes up, as seen by the camera

/** o: to, impact { x, z }: where the boss will stand, where the hammer lands; tower: the one it takes; towers: the others that stand; times: { travel, take, wind, back }; 
 *  Returns { think(): a small piece of the choice, once a frame before it starts; play(clock): start it. clock(): seconds since it set off; finish(): all of the choice at once }. */
export function createChargeShot(world, { to, impact, tower, towers, times }) {
  const { cam, boss, player } = world, H = player.pos, T = boss.height, l = Math.hypot(to.x, to.z) || 1, ux = to.x / l, uz = to.z / l, aspect = cam.camera.aspect, set = { x: boss.pos.x, z: boss.pos.z };
  const start = { pos: V(), fov: 0 }, ahead = V(), a0 = { yaw: 0, pitch: 0 }, leave = () => { start.pos.copy(cam.camera.position); start.fov = cam.camera.fov; ahead.set(0, 0, -1).applyQuaternion(cam.camera.quaternion); a0.yaw = Math.atan2(ahead.x, ahead.z); a0.pitch = Math.asin(ahead.y); }; leave();
  const formed = times.travel + times.take, away = times.wind * 0.68;
  const between = (ax, az, bx, bz, q, r) => { const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, k = ((q.x - ax) * dx + (q.z - az) * dz) / L; return k > 0 && k < 1 && Math.hypot(ax + dx * k - q.x, az + dz * k - q.z) < r; };

  // ---- low: on an arc round it
  const spot = (deg, dist, out) => { const a = deg * RAD, c = Math.cos(a), s = Math.sin(a); return out.set(to.x + (-ux * c - uz * s) * dist, 0, to.z + (-uz * c + ux * s) * dist); };
  const low = (arc, t, pos, look) => {      // always at where it will stand: it pours past the camera on the way there
    const k = Math.min(1.15, t / formed), h = soft((t - times.travel * 0.6) / times.take);
    spot(mix(arc[0], arc[1], k), mix(...LOW.dist, k), pos).y = mix(...LOW.y, k); const o = mix(...LOW.out, h);
    look.set(to.x + ux * o, mix(...LOW.at, h), to.z + uz * o); return mix(...LOW.fov, Math.min(1, k));
  };

  // ---- wide: the directions from which the boss with the hammer up, the floor under it and the hero are all in the picture, him in front and nothing hidden
  const all = [V(to.x, 0, to.z), V(to.x + ux * 5, 17.4, to.z + uz * 5), V(to.x + ux * 8.5, 0, to.z + uz * 8.5), V(impact.x, 0, impact.z), V(), V()], wides = [], v = V(), r = V(), up = V(), q = V(), mid = V(), c = V(); let from = 0;      // which way it looks before it backs off
  const ty = Math.tan(WIDE.fov * RAD / 2), tx = ty * aspect * WIDE.fit;
  const hero = () => { all[4].set(H.x, 0, H.z); all[5].set(H.x, 2, H.z); mid.set(0, 0, 0); for (const a of all) mid.addScaledVector(a, 1 / all.length); };
  const tryWide = (i, pitch) => {
    const yaw = i * 10 * RAD, cp = Math.cos(pitch * RAD), sp = Math.sin(pitch * RAD); v.set(Math.sin(yaw) * cp, -sp, Math.cos(yaw) * cp); r.set(-Math.cos(yaw), 0, Math.sin(yaw)); up.set(Math.sin(yaw) * sp, cp, Math.cos(yaw) * sp);
    let D = 24, a = 0, b = 0; for (; D < 110; D *= 1.04) { let x0 = -1e9, x1 = 1e9, y0 = -1e9, y1 = 1e9; for (const w of all) { q.copy(w).sub(mid); const z = q.dot(v) + D, x = q.dot(r), y = q.dot(up); x0 = Math.max(x0, x - tx * z); x1 = Math.min(x1, x + tx * z); y0 = Math.max(y0, y - ty * WIDE.top * z); y1 = Math.min(y1, y + ty * WIDE.bottom * z); if (z < 8) x0 = 1e9; } a = (x0 + x1) / 2; b = (y0 + y1) / 2; if (x0 <= x1 && y0 <= y1) break; }
    c.copy(mid).addScaledVector(r, a).addScaledVector(up, b).addScaledVector(v, -D); const toHero = Math.hypot(c.x - H.x, c.z - H.z), toBoss = Math.hypot(c.x - to.x, c.z - to.z); let cost = toHero / 45 + toBoss / 90;
    if (between(c.x, c.z, H.x, H.z, to, boss.bodyRadius + 1)) cost += 1.2; if (toHero > toBoss) cost += 0.4; for (const w of towers) cost += (between(c.x, c.z, H.x, H.z, w, 1.8) ? 0.4 : 0) + (between(c.x, c.z, to.x, to.z, w, 2.8) ? 0.9 : 0) + (between(c.x, c.z, impact.x, impact.z, w, 2) ? 0.2 : 0);
    if (Math.hypot(c.x, c.z) > CFG.arena.edge && c.y < 16) cost += 1; if (c.y < 5) cost += 0.6;
    const across = Math.abs(Math.sin(yaw) * uz - Math.cos(yaw) * ux); cost += (1 - Math.min(1, across / 0.8)) * 0.8;      // from the side the raised hammer and its way down are clear of the body
    cost += Math.abs(wrap(yaw - from)) * 0.45; wides.push({ cost, pos: c.clone(), v: v.clone(), look: c.clone().addScaledVector(v, D) });
  };

  // ---- the move, at t. Until it is down it turns from the fight's view to the boss, by angle, so that a turn right round is as even as a small one, and has a little
  // longer. Backing off, it is the spot it looks at that moves, or again the angle: whichever flies better.
  // A way may swing out (m to the side, or up), to pass a tower.
  const NOWHERE = { pos: V(), v: V(), look: V() }, lp = V(), ll = V(), wp = V(), aim = V(), out = { pos: V(), yaw: 0, pitch: 0, fov: 0 };
  const face = (from, at) => { const x = at.x - from.x, y = at.y - from.y, z = at.z - from.z; out.yaw = Math.atan2(x, z); out.pitch = Math.atan2(y, Math.hypot(x, z)); };
  const plan = (arc, swing, lead) => { low(arc, times.travel, lp, ll); face(lp, ll); const turn = wrap(out.yaw - a0.yaw); return { arc, swing, lead, wide: null, spin: false, over: [0, 0], turn, landing: times.travel * (1.4 + 0.45 * Math.max(0, Math.abs(turn) / Math.PI - 0.4)) }; };
  const at = (P, t) => {
    const in1 = soft(t / P.landing), W = P.wide || NOWHERE, in2 = P.wide ? soft((t - formed + 0.1) / away) : 0, f = low(P.arc, t, lp, ll); out.fov = mix(mix(start.fov, f, in1), WIDE.fov, in2);
    wp.copy(W.pos).addScaledVector(W.v, -WIDE.creep * Math.max(0, t - formed)); out.pos.lerpVectors(start.pos, lp, in1);
    const hump = (x) => 16 * x * x * (1 - x) * (1 - x), side = P.swing * hump(in1), s2 = P.over[0] * hump(in2), n1 = Math.hypot(lp.x - start.pos.x, lp.z - start.pos.z) || 1, n2 = Math.hypot(wp.x - lp.x, wp.z - lp.z) || 1;
    out.pos.x += (lp.z - start.pos.z) / n1 * side; out.pos.z -= (lp.x - start.pos.x) / n1 * side; const sx = (wp.z - lp.z) / n2 * s2, sz = -(wp.x - lp.x) / n2 * s2;
    out.pos.lerp(wp, in2); out.pos.x += sx; out.pos.z += sz; out.pos.y += P.over[1] * hump(in2); out.pos.y = Math.max(0.6, out.pos.y);
    if (in2 > 0) {
      if (!P.spin) { face(out.pos, aim.lerpVectors(ll, W.look, in2)); return out; }
      face(W.pos, W.look); const y = out.yaw, p = out.pitch; face(lp, ll); out.yaw += wrap(y - out.yaw) * in2; out.pitch = mix(out.pitch, p, in2); return out;
    }
    face(lp, ll); const d = P.turn + wrap(out.yaw - a0.yaw - P.turn);      // it keeps turning the way it began
    const ina = soft(t / (P.landing * P.lead)); out.yaw = a0.yaw + d * ina; out.pitch = mix(a0.pitch, out.pitch, ina); return out;
  };

  // ---- fly each pair in thought
  const STEP = 0.07, off = (x, y, z) => { const dx = x - out.pos.x, dy = y - out.pos.y, dz = z - out.pos.z, cy = Math.cos(out.yaw), sy = Math.sin(out.yaw), cp = Math.cos(out.pitch), sp = Math.sin(out.pitch), f = dx * sy + dz * cy, deep = f * cp + dy * sp, h = Math.tan(out.fov * RAD / 2); return deep < 1 ? 2 : Math.max(Math.abs(dx * cy - dz * sy) / (deep * h * aspect), Math.abs(dy * cp - f * sp) / (deep * h)); };
  const fly = (P, from, end) => {
    at(P, from); let cost = 0, yaw = out.yaw, pitch = out.pitch;
    for (let t = from + STEP; t < end; t += STEP) {
      const u = clamp(t / times.travel), k = u * u * (3 - 2 * u), bx = mix(set.x, to.x, k), bz = mix(set.z, to.z, k); at(P, t);
      const rate = Math.hypot(wrap(out.yaw - yaw) * Math.cos(out.pitch), out.pitch - pitch) / STEP / RAD; yaw = out.yaw; pitch = out.pitch; if (rate > 140) cost += ((rate - 140) / 100) ** 2 * 0.15;
      if (t > 0.45) cost += Math.min(1, Math.max(0, off(bx, 5, bz) - 0.85)) * 0.16;
      if (out.pos.y < 15) { for (const w of towers) { const n = Math.hypot(out.pos.x - w.x, out.pos.z - w.z); if (n < BODY + 1.6) cost += (BODY + 1.6 - n) * 1.2; } if (tower && t < formed) { const n = Math.hypot(out.pos.x - tower.x, out.pos.z - tower.z); if (n < BODY + 2) cost += (BODY + 2 - n) * 1.2; } }
      if (t > formed + 0.1 && t < formed + away) for (const w of towers) if (between(out.pos.x, out.pos.z, to.x, to.z, w, 2.6)) cost += 0.05;
      if (t > times.travel && t < formed + 0.1) for (const w of towers) { if (between(out.pos.x, out.pos.z, to.x, to.z, w, 3)) cost += 0.12; if (tower && t < formed && between(out.pos.x, out.pos.z, tower.x, tower.z, w, 3)) cost += 0.08; }
    }
    return cost;
  };
  // ---- the choice, piece by piece
  const turnAt = formed - 0.1, best = { P: null, least: Infinity }, keep = (P, cost) => { if (cost < best.least) { best.least = cost; best.P = P; } };
  const downs = LOW.arcs.flatMap((arc, i) => [0, 7, -7].flatMap((swing) => [1, 0.8].map((lead) => () => { const P = plan(arc, swing, lead); keep(P, fly(P, 0, turnAt) + Math.abs(swing) * 0.02 + LOW.worse[i]); })));
  let todo = downs, chosen = null;
  const think = (n = 1) => { while (n-- > 0 && todo.length) todo.shift()(); };
  const outs = () => {          // once the camera is on its way: the hero stands still now
    const P = chosen, list = []; hero(); low(P.arc, formed, lp, ll); face(lp, ll); from = out.yaw; best.least = Infinity; for (let i = 0; i < 36; i++) list.push(() => { for (const pitch of [20, 27, 35]) tryWide(i, pitch); });
    list.push(() => { wides.sort((a, b) => a.cost - b.cost); wides.length = WIDE.tries; });
    for (let i = 0; i < WIDE.tries; i++) for (const spin of [false, true]) for (const overs of [[[0, 0], [0, 8], [0, 14]], [[7, 2], [-7, 2]], [[13, 3], [-13, 3]]]) list.push(() => { for (const over of overs) { const Q = { ...P, wide: wides[i], spin, over }; keep(Q, wides[i].cost + Math.hypot(...over) * 0.013 + fly(Q, turnAt, formed + away)); } });
    list.push(() => { chosen = best.P; }); return list;
  };
  const go = () => { think(Infinity); leave(); const { arc, swing, lead } = best.P; chosen = plan(arc, swing, lead); todo = outs(); };

  const play = (clock) => {
    go(); const place = (pos, look) => {
      const t = clock(); think(t > turnAt - 0.2 ? Infinity : 2); at(chosen, t);      // about 120 pieces, and two seconds for them
      pos.copy(out.pos); look.set(pos.x + Math.sin(out.yaw) * Math.cos(out.pitch) * 10, pos.y + Math.sin(out.pitch) * 10, pos.z + Math.cos(out.yaw) * Math.cos(out.pitch) * 10);
    };
    const look = V(), key = { t: 0, pos: (p) => place(p, look), look: (p) => p.copy(look), get fov() { return out.fov; } };
    return cam.director.play({ letterbox: true, late: 0.35, in: 0.3, turn: true, duration: Infinity, keys: [key] });
  };
  return { think, play, finish: () => { go(); think(Infinity); } };
}
