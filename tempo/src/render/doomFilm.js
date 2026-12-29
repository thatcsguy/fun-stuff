// What follows when nobody kills him before the end of his last cast (CFG.enrage). The fight is lost, and this is how it looks: the camera goes in on him and he comes apart; it follows the drones of his
// body up the side of the tower to the very top, where the core is set in its place as the last piece; and from very far away one sees the whole of it fall on the arena. Then it stays for what is left.
// The tower itself is boss/doom.js (doomFinish), started at the same moment with the same times: doomTimes. Everything here goes by the clock of the cast, so the pictures and the tower cannot drift
// apart. In the arena's metres; angles are atan2(x, z).
import * as THREE from 'three';
import { CFG } from '../core/config.js';
import { DOOM } from '../boss/doom.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), soft = (x) => { x = clamp(x); return x * x * (3 - 2 * x); }, softer = (x) => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };

/** The moments of it in s from the end of the cast. The first five are what doomFinish asks for. */
export function doomTimes(E = CFG.enrage) {
  const F = E.film, seat = F.zoom + F.climb, wide = seat + F.seat, lift = wide + F.wide, blow = lift + E.slam;
  return { leave: [F.apart, seat - 0.4], core: [F.core, seat], lift, blow, after: F.hold, climb: F.zoom, seat, wide, end: blow + F.hold };
}

/**
 * The camera. clock(): s since the end of the cast. at { x, z }: where the tower stands; from: the angle the first shot is taken from. Returns { key, side }: the one key for the director, whose place, aim
 * and lens it works out each frame, and the angle on which the core comes up, for doomFinish.
 */
export function doomCamera({ clock, at, from, times: T = doomTimes() }) {
  const F = CFG.enrage.film, S = CFG.boss.scale, A = F.near, B = F.up, C = F.far, seat = (DOOM.HOVER + DOOM.SEAT) * S, side = from - DOOM.LEAD * 0.75, V = () => new THREE.Vector3(), o = { fov: A.fov };
  const round = (out, angle, r, y) => out.set(at.x + Math.sin(angle) * r, y, at.z + Math.cos(angle) * r), mix = (a, b, k) => a + (b - a) * k;
  const place = (pos, look) => {
    const t = clock();
    if (t < T.wide) {
      const a = soft(t / T.climb), u = clamp((t - T.climb) / F.climb), k = softer(u), out = Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 2, r = mix(mix(A.dist[0], A.dist[1], a), B.dist, soft(u * 1.6)) + out * B.wide, y = mix(mix(A.y[0], A.y[1], a), seat + B.over, k);
      round(pos, from - B.turn * k - 0.1 * clamp((t - T.seat) / F.seat), r, y); look.set(at.x, mix(A.look, seat, soft(u * 1.12)), at.z); o.fov = mix(A.fov, B.fov, soft(u * 2));      // it looks ahead, up at where they are going, and comes level with them at the top
    } else {
      const u = t - T.wide, down = softer((t - T.lift - CFG.enrage.slam * DOOM.hang) / (T.blow - T.lift)); pos.set(...C.pos).multiplyScalar(1 - C.creep * u / (T.end - T.wide)); pos.y = C.pos[1]; look.set(0, mix(C.look[0], C.look[1], down), 0); o.fov = C.fov;
    }
  };
  const look = V(); return { side, key: { t: 0, pos: (p) => place(p, look), look: (p) => p.copy(look), get fov() { return o.fov; } } };
}

/** Plays it. clock as above; skip(): Enter was pressed. Returns { side, stop(s) }: the way back takes s seconds. */
export function playDoomFilm({ cam, boss, hud }, { clock, skip, times }) {
  const c = cam.camera.position, B = boss.pos, F = CFG.enrage.film, off = Math.sin(Math.atan2(c.x - B.x, c.z - B.z) - boss.yaw) < 0 ? -1 : 1;      // from in front of him, on the side the camera is on already
  const { key, side } = doomCamera({ clock, times, at: { x: B.x, z: B.z }, from: boss.yaw + off * F.near.aside }), h = cam.director.play({ letterbox: true, in: F.in, turn: true, drift: 0.03, duration: Infinity, keys: [key], onEnd: () => { window.removeEventListener('keydown', press, true); hud.skip(0); } });
  function press(e) { if ((e.code !== 'Enter' && e.code !== 'NumpadEnter') || e.repeat || clock() >= times.blow) return; e.stopImmediatePropagation(); cam.director.weight = 1; skip(); }      // Enter also is the key for a new round: this press must not be one
  window.addEventListener('keydown', press, true);
  return { side, stop: (s) => h.stop(s), hint: () => { const t = clock(); hud.skip(clamp((t - 0.5) / 0.5) * clamp((times.climb + 0.6 - t) / 0.4)); } };
}
