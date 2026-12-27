// The camera. It looks along one fixed direction and the player has no control over it: the hero stands at one spot of the screen, a
// little below the middle, and the camera goes where he goes. Every number is in CFG.camera. (CFG.camera.frameBoss brings back the
// earlier framing, which leaned towards the boss and stepped back to keep both in the picture.)
// For authored shots the game takes it away and hands it back through rig.director (see createDirector below and docs/notes/foundation.md).
// Runs on real time, never on slowed game time, so it stays smooth during hit-stop and slow motion.
import * as THREE from 'three';
import { CFG } from '../core/config.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180;
export const wrapAngle = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const damp = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const V = () => new THREE.Vector3();

/**
 * Authored shots. One runs at a time; a new one replaces the old one.
 *   const h = cam.director.play({
 *     keys: [{ t, pos, look, fov, roll, cut, ease }],   // roll: degrees of tilt. t in real seconds. pos and look: a Vector3 (read live every frame) or (out, t) => out.set(...)
 *                                                 // between two keys the shot glides; `cut: true` on a key jumps to it instead. ease: 'smooth' (default) | 'linear' | 'in' | 'out'
 *     in: 0.3, out: 0.8,                          // seconds to blend from and back to the fight camera; 0 is a hard cut
 *     duration,                                   // default: the last key's t. Infinity holds the last key until h.stop()
 *     letterbox: true, timeScale: 0.4,            // optional: black bars and no HUD; the speed of the whole fight while the shot runs (a number or (t) => number)
 *     pictures: 0.5,                              // optional: the speed of the effects and the boss's figure meanwhile, where that should differ (same)
 *     late: 0.35,                                 // optional: the bars stay, and the HUD stays away, until the way back is this near its end (1 = at its beginning)
 *     turn: true,                                 // optional: blend the way it looks as an angle, not the spot it looks at. For a shot that may look the other way than the fight does
 *     ramp: 0.25,                                 // optional: seconds for the fight to come back up to speed when the shot ends
 *     shake: [{ t, amount }], drift: 0.05,        // optional: knocks at given times; metres of slow handheld drift
 *     onEnd(h) {},                                // when the shot is over and the blend back begins (also when it is replaced or stopped)
 *   });
 *   h.t, h.done, h.stop(outSeconds)
 */
function createDirector(rig) {
  const pa = V(), pb = V(), la = V(), lb = V();
  const put = (v, out, t) => { if (typeof v === 'function') { const r = v(out, t); if (r && r.isVector3 && r !== out) out.copy(r); } else out.copy(v); return out; };
  const EASE = { smooth, linear: clamp01, in: (x) => clamp01(x) ** 2, out: (x) => 1 - (1 - clamp01(x)) ** 2 };
  const d = {
    shot: null, weight: 0, letterbox: false, timeScale: 1, pictures: null, ramp: null, pos: V(), look: V(), fov: 40, roll: 0,
    _rate: Infinity, _late: 0, turn: false, onLetterbox: null,
    play(shot) {
      if (d.shot) end(d.shot, 0.0001);
      const last = shot.keys[shot.keys.length - 1].t || 0;
      const h = { shot, t: 0, done: false, duration: shot.duration ?? last, shakes: (shot.shake || []).map((s) => ({ ...s })), stop: (out) => { if (!h.done) end(h, out ?? shot.out ?? 0.8); } };
      d.shot = h; d.ramp = null; d._late = 0; d.turn = !!shot.turn; d._rate = shot.in > 0 ? 1 / shot.in : Infinity; if (!(shot.in > 0)) d.weight = 1;
      speeds(h); bars(!!shot.letterbox); aim(h); return h;
    },
    /** Drop whatever is running, at once (a new round). */
    clear() { if (d.shot) end(d.shot, 0); d.weight = 0; d._late = 0; d.ramp = null; d.timeScale = 1; d.pictures = null; bars(false); },
    update(dt) {
      const h = d.shot, r = d.ramp; if (r) { r.t += dt; d.timeScale = r.from + (1 - r.from) * smooth(r.t / r.len); if (r.t >= r.len) { d.ramp = null; d.timeScale = 1; } }
      if (h) {
        h.t += dt; speeds(h); aim(h); d.weight = Math.min(1, d.weight + dt * d._rate);
        for (const s of h.shakes) if (!s.done && h.t >= s.t) { s.done = true; rig.shake(s.amount); }
        if (h.t >= h.duration) h.stop();
      } else { d.weight = d._rate === Infinity ? 0 : Math.max(0, d.weight - dt * d._rate); if (d._late && d.weight <= d._late) { d._late = 0; bars(false); } }
    },
  };
  const at = (x, t) => (typeof x === 'function' ? x(t) : x), speeds = (h) => { d.timeScale = at(h.shot.timeScale, h.t) ?? 1; d.pictures = at(h.shot.pictures, h.t) ?? null; };
  const bars = (on) => { if (on !== d.letterbox) { d.letterbox = on; if (d.onLetterbox) d.onLetterbox(on); } };
  function end(h, out) {
    h.done = true; d.shot = null; d.ramp = h.shot.ramp > 0 && out > 0 ? { from: d.timeScale, t: 0, len: h.shot.ramp } : null; if (!d.ramp) d.timeScale = 1; d.pictures = null; d._rate = out > 0 ? 1 / out : Infinity; if (h.shot.late && out > 0.01) d._late = h.shot.late; else bars(false);
    if (h.shot.onEnd) h.shot.onEnd(h);
  }
  function aim(h) {
    const K = h.shot.keys, t = h.t; let i = 0; while (i < K.length - 1 && t >= K[i + 1].t) i++;
    const a = K[i], b = K[i + 1]; put(a.pos, d.pos, t); put(a.look, d.look, t); d.fov = a.fov ?? 40; d.roll = a.roll ?? 0;
    if (b && !b.cut) { const u = (EASE[b.ease] || smooth)((t - a.t) / Math.max(1e-4, b.t - a.t)); d.pos.lerp(put(b.pos, pb, t), u); d.look.lerp(put(b.look, lb, t), u); d.fov += ((b.fov ?? 40) - d.fov) * u; d.roll += ((b.roll ?? 0) - d.roll) * u; }
    if (h.shot.drift) { const k = h.shot.drift; d.pos.x += Math.sin(t * 1.3) * k; d.pos.y += Math.sin(t * 1.7 + 1) * k * 0.7; d.pos.z += Math.cos(t * 1.1) * k; }
  }
  return d;
}

export function createCamera() {
  const C = CFG.camera;
  const camera = new THREE.PerspectiveCamera(C.fov, 16 / 9, 0.3, 1200);
  const rig = {
    camera, yaw: C.yaw, dist: C.dist,
    hero: V(), vel: V(),     // the hero's place and speed as the camera has them: his own, a change of speed softened
    off: V(),                // (frameBoss) from there to the point the camera looks at, smoothed more slowly
    focus: V(), trauma: 0, shakeT: 0, accents: [],
    _pos: V(), _look: V(),
  };
  const director = rig.director = createDirector(rig);
  const wide = { points: null, k: 0, to: 0, over: 1, after: 0, dist: 0, a: 0, b: 0, fresh: true, view: CFG.counter.charge.camera };      // rig.include

  // ---- the fixed axes: g = up the screen along the floor, r = to the right, up = the camera's own up, v = the way it looks
  const g = V(), r = V(), up = V(), v = V(), rel = V();
  const axes = () => {
    const p = C.pitch * RAD, sp = Math.sin(p), cp = Math.cos(p);
    g.set(Math.sin(C.yaw), 0, Math.cos(C.yaw)); r.set(-g.z, 0, g.x); v.set(g.x * cp, -sp, g.z * cp); up.set(g.x * sp, cp, g.z * sp);
  };
  // Slide `focus` along the floor until the point p sits at or inside a line of the screen. n is the line's height (or side), -1 to 1;
  // over: push when p is beyond it upwards (rightwards), else when it is below (left of) it. Exact: with a fixed direction it is one division.
  const slide = (focus, dist, p, axis, n, over, k = 1) => {
    const t = Math.tan(C.fov * RAD / 2) * (axis === r ? camera.aspect : 1) * n, s = axis === r ? r : g;
    rel.copy(p).sub(focus); const y = rel.dot(axis), z = dist + rel.dot(v), miss = y - t * z; if (over ? miss <= 0 : miss >= 0) return;
    focus.addScaledVector(s, k * miss / (s.dot(axis) - t * s.dot(v)));
  };
  let bottom = C.safe.bottom;   // near the boss he may stand lower, which leaves the room above him to it
  const keep = (focus, dist, p, m) => { const S = C.safe; slide(focus, dist, p, up, -bottom - m, false); slide(focus, dist, p, up, S.top + m, true); slide(focus, dist, p, r, S.side + m, true); slide(focus, dist, p, r, -S.side - m, false); };

  // How the view has to move to hold every point of `list` and p: further back, and by (a, b) to the right and up. The direction never changes, so every
  // point sets plain limits on a and b at a given distance; the least distance at which they agree is the answer.
  const fit = (list, p, focus, dist) => {
    const S = wide.view, t = Math.tan(C.fov * RAD / 2), tx = t * camera.aspect * S.fit, q = rel, all = [[p.x, 0, p.z], [p.x, 1.9, p.z], ...list]; let D = dist, a = 0, b = 0;
    for (let i = 0; i < 24; i++) {
      let x0 = -1e9, x1 = 1e9, y0 = -1e9, y1 = 1e9, own = 1e9;      // own: as far up as it may go and still have the hero
      for (const w of all) { q.set(w[0], w[1], w[2]).sub(focus); const z = q.dot(v) + D, x = q.dot(r), y = q.dot(up); x0 = Math.max(x0, x - tx * z); x1 = Math.min(x1, x + tx * z); y0 = Math.max(y0, y - t * S.top * z); y1 = Math.min(y1, y + t * S.bottom * z); if (w === all[0]) own = y1; }
      const ok = x0 <= x1 && y0 <= y1; a = ok ? Math.min(x1, Math.max(x0, 0)) : (x0 + x1) / 2; b = ok ? Math.min(y1, Math.max(y0, 0)) : Math.min((y0 + y1) / 2, own); if (ok || D >= dist * S.most) break; D = Math.min(dist * S.most, D * 1.03);
    }
    return { D, a, b };
  };
  /** Open the fight's view so that these points [x, y, z] are in it as well as the hero, over so many seconds; include(null) goes back, `after` seconds from now. He keeps
   *  control: this is not a shot of the director's, and the cursor means what it is on. */
  rig.include = (points, { over = 0.6, after = 0, view = CFG.counter.charge.camera } = {}) => { if (points) { wide.points = points; wide.view = view; wide.fresh = wide.k <= 0; wide.to = 1; } else { if (!wide.to) return; wide.to = 0; } wide.over = over; wide.after = after; };

  // look, seen from pos, turned by the share w towards the way from p2 to l2; then set out again from where the camera will be (pos on its way to p2)
  const turned = (pos, look, p2, l2, w) => {
    const ax = look.x - pos.x, ay = look.y - pos.y, az = look.z - pos.z, bx = l2.x - p2.x, by = l2.y - p2.y, bz = l2.z - p2.z, ya = Math.atan2(ax, az), pa = Math.atan2(ay, Math.hypot(ax, az)), pb = Math.atan2(by, Math.hypot(bx, bz));
    const yaw = ya + wrapAngle(Math.atan2(bx, bz) - ya) * w, p = pa + (pb - pa) * w; look.copy(pos).lerp(p2, w); look.x += Math.sin(yaw) * Math.cos(p) * 10; look.y += Math.sin(p) * 10; look.z += Math.cos(yaw) * Math.cos(p) * 10;
  };
  const want = V(), top = V(), h = V(), was = V(), feet = V();
  // Look so that the feet of a hero at p stand at CFG.camera.heroAt, in the middle from side to side.
  const place = (focus, dist, p) => { feet.copy(p).setY(0); focus.copy(p); const n = 1 - 2 * C.heroAt; slide(focus, dist, feet, up, n, true); slide(focus, dist, feet, up, n, false); };
  // frameBoss: where the camera would like to look, and from how far, for a hero standing at h
  const frame = (world) => {
    const F = C.boss, b = world && world.boss; let dist = F.dist; bottom = C.safe.bottom; want.copy(h).addScaledVector(g, F.lead);
    if (b) {
      const dx = b.pos.x - h.x, dz = b.pos.z - h.z, d = Math.hypot(dx, dz), near = 1 - smooth((d - F.near) / (F.far - F.near)), k = Math.min(F.share, F.maxShift / Math.max(1, d));
      want.x += dx * k; want.z += dz * k; bottom += (C.safe.bottomNear - bottom) * near;
      dist += F.pullNear * near + F.pullFar * smooth((d - F.near) / (F.far - F.near));
      if (near > 0) slide(want, dist, top.set(b.pos.x, b.height * F.height, b.pos.z), up, F.top, true, near);   // bring the boss's upper body under the top bar
    }
    keep(want, dist, h, 0); return dist;
  };

  rig.snap = (target, world = rig.world) => { if (!wide.to) wide.k = 0; axes(); h.set(target.x, 0.9, target.z); was.copy(h); rig.hero.copy(h); rig.vel.set(0, 0, 0); if (C.frameBoss) { rig.dist = frame(world); rig.off.copy(want).sub(h); } else rig.dist = C.dist; };
  /** A new round: no shot, no opened view, no shake. */
  rig.reset = () => { director.clear(); rig.accents.length = 0; rig.trauma = 0; wide.to = wide.k = wide.after = 0; wide.points = null; };
  rig.shake = (amount) => { rig.trauma = Math.min(1, rig.trauma + amount); };
  /** A small knock of the fight camera for a game moment: a name from CFG.camera.accents. dir ({x, z}): which way its `push` goes. `scale` weakens or strengthens it. */
  rig.accent = (name, { dir = null, scale = 1 } = {}) => {
    const A = C.accents[name]; if (!A || scale <= 0) return; if (A.shake) rig.shake(A.shake * scale);
    if (A.dolly || A.push) { rig.accents = rig.accents.filter((a) => a.name !== name); rig.accents.push({ name, A, t: 0, x: dir ? dir.x : 0, z: dir ? dir.z : 0, scale }); }
  };

  /** Where a world point lands on screen: x, y in -1..1 (y up), and whether it is in front of the camera. */
  const _pv = V();
  rig.project = (x, y, z) => { camera.updateMatrixWorld(); _pv.set(x, y, z).project(camera); return { x: +_pv.x.toFixed(4), y: +_pv.y.toFixed(4), front: _pv.z < 1 }; };
  /** The ray through a point of the screen (x, y in -1..1), as { o, d }. During an authored shot it is the one from the fight's own view: the player
   *  aims at what was under the cursor there, and what he buffered must not go astray while the camera is still on its way back. */
  const ray = { o: V(), d: V() }, eye = new THREE.PerspectiveCamera();
  rig.ray = (x, y) => { const c = director.weight > 0 ? eye : camera; c.updateMatrixWorld(); ray.o.setFromMatrixPosition(c.matrixWorld); ray.d.set(x, y, 0.5).unproject(c).sub(ray.o).normalize(); return ray; };
  /** The floor under a point of the screen. Never fails: a ray that misses the floor is taken 200 m out. */
  rig.floorAt = (x, y, out) => { const q = rig.ray(x, y), t = q.d.y < -0.02 ? Math.min(200, -q.o.y / q.d.y) : 200; return out.copy(q.o).addScaledVector(q.d, t).setY(0); };

  rig.update = (dt, target, world = null) => {
    rig.world = world; axes(); rig.yaw = C.yaw;
    h.set(target.x, 0.9, target.z);
    const focus = rig.focus;
    if (C.frameBoss) {
      const F = C.boss, dist = frame(world); rig.hero.x = damp(rig.hero.x, h.x, F.follow, dt); rig.hero.z = damp(rig.hero.z, h.z, F.follow, dt); rig.hero.y = h.y;
      want.sub(h); rig.off.x = damp(rig.off.x, want.x, F.rate, dt); rig.off.z = damp(rig.off.z, want.z, F.rate, dt); rig.off.y = 0; rig.dist = damp(rig.dist, dist, F.rate, dt);
      focus.copy(rig.hero).add(rig.off);
    } else {                       // go at his speed, plus a share of whatever is left between: at a steady run nothing is left, so he does not drift on the screen
      for (const k of ['x', 'z']) { rig.vel[k] = damp(rig.vel[k], (h[k] - was[k]) / dt, C.pickup, dt); rig.hero[k] = damp(rig.hero[k] + rig.vel[k] * dt, h[k], C.settle, dt); }
      rig.dist = C.dist;
    }
    was.copy(h);

    // accents: dolly is a share of the distance (negative = closer), push metres along the floor
    let dolly = 0; const push = want.set(0, 0, 0);
    for (let i = rig.accents.length - 1; i >= 0; i--) {
      const a = rig.accents[i], A = a.A; a.t += dt; const e = a.t < A.in ? smooth(a.t / A.in) : 1 - smooth((a.t - A.in - (A.hold || 0)) / A.out);
      if (a.t > A.in + (A.hold || 0) + A.out) { rig.accents.splice(i, 1); continue; }
      dolly += (A.dolly || 0) * e * a.scale; push.x += a.x * (A.push || 0) * e * a.scale; push.z += a.z * (A.push || 0) * e * a.scale;
    }
    const far = rig.dist * (1 + dolly);
    if (C.frameBoss) { focus.add(push); keep(focus, far, h, 0.12); }          // last word: no smoothing, lean or knock may push the hero under the HUD
    else { place(focus, far, rig.hero); focus.add(push); }                   // closer or further, his feet stay where they are on the screen
    let back = far; if (wide.after > 0) wide.after -= dt; else wide.k += Math.max(-dt / wide.over, Math.min(dt / wide.over, wide.to - wide.k));
    if (wide.k > 0 && wide.points && !C.frameBoss) {
      const f = fit(wide.points, rig.hero, focus, far); if (wide.fresh) { wide.fresh = false; wide.dist = f.D; wide.a = f.a; wide.b = f.b; } else { wide.dist = damp(wide.dist, f.D, 9, dt); wide.a = damp(wide.a, f.a, 9, dt); wide.b = damp(wide.b, f.b, 9, dt); }
      const k = smooth(wide.k); back = far + (wide.dist - far) * k; focus.addScaledVector(r, wide.a * k).addScaledVector(up, wide.b * k);
    }
    const pos = rig._pos.copy(focus).addScaledVector(v, -back), look = rig._look.copy(focus); let fov = C.fov, roll = 0;

    director.update(dt); const w = smooth(director.weight);
    if (director.weight > 0) { eye.position.copy(pos); eye.up.copy(camera.up); eye.lookAt(look); eye.fov = fov; eye.aspect = camera.aspect; eye.updateProjectionMatrix(); }
    if (w > 0) { if (director.turn) turned(pos, look, director.pos, director.look, w); else look.lerp(director.look, w); pos.lerp(director.pos, w); fov += (director.fov - fov) * w; roll = director.roll * w; }

    // shake: trauma squared, a few incommensurate sines, as angles so that it looks the same through any lens
    rig.trauma = Math.max(0, rig.trauma - dt * 2.2); rig.shakeT += dt;
    const s = rig.trauma * rig.trauma * C.shake, t = rig.shakeT;
    if (pos.y < 0.25) pos.y = 0.25;
    camera.position.copy(pos); camera.up.set(0, 1, 0); camera.lookAt(look); if (roll) camera.rotateZ(roll * RAD);
    if (s > 1e-5) { const k = fov * RAD * 0.012 * s; camera.rotateX((Math.sin(t * 71.3) + Math.sin(t * 113.7)) * k); camera.rotateY((Math.sin(t * 87.1) + Math.sin(t * 131.9)) * k); camera.rotateZ(Math.sin(t * 97.3) * 0.012 * s); }
    if (Math.abs(camera.fov - fov) > 0.005) { camera.fov = fov; camera.updateProjectionMatrix(); }
  };

  axes();
  return rig;
}
