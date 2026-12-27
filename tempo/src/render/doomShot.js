// The shot for the enrage's giant tower coming down: it is 40 m tall and hangs 10 m up, which the fight's own steep view can never show. As it hangs, the camera glides down behind the hero to
// just over the floor and looks up the whole length of it, follows it down, and stays for what is left. He keeps control all the while (the cursor means what it is on in the fight's own view):
// killing the boss before it strikes still wins.
import * as THREE from 'three';
import { CFG } from '../core/config.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), soft = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };

/** seconds: from now until it strikes. Returns the director's handle; boss.js stops it. */
export function playDoomShot({ cam, boss, player }, seconds) {
  const S = CFG.enrage.shot, P = player.pos, B = boss.pos, x = P.x - B.x, z = P.z - B.z, far = Math.hypot(x, z), c = cam.camera.position;
  // behind him and a little to one side, the one the camera is on already, so that he does not stand before it
  const at = far > 0.5 ? Math.atan2(x, z) : 0, side = Math.sin(Math.atan2(c.x - B.x, c.z - B.z) - at) < 0 ? -1 : 1, a = at + side * S.aside, r = clamp(far + S.behind, S.near, S.far), sn = Math.sin(a), cs = Math.cos(a), fall = CFG.enrage.tower.slam * 0.5;
  return cam.director.play({ letterbox: true, late: 0.35, in: S.in, turn: true, duration: Infinity, keys: [{ t: 0, fov: S.fov,
    pos: (o, t) => o.set(B.x + sn * (r + t * S.creep), S.y, B.z + cs * (r + t * S.creep)),
    look: (o, t) => o.set(B.x, S.look[0] + (S.look[1] - S.look[0]) * soft((t - seconds + fall) / (fall + 0.15)), B.z) }] });
}
