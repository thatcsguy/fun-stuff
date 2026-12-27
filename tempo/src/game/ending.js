// What follows on the boss's death, in place of a victory banner: the drones fall and the music stops with them; some seconds of silence; then the pile stirs, climbs into a column and becomes the snake,
// the second boss. As it is whole its music starts and its name card lands, with "(coming soon)" under it, and there it rests, alive, until a new round. There is no second fight yet: it only idles.
// Everything is timed in real seconds by CFG.fight.ending. From the blow on nobody can be hurt and the controls rest; the restart key works at any moment (main.js), and clear() then takes all of it back.
import * as THREE from 'three';
import { CFG } from '../core/config.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function createEnding(world) {
  const { player, boss, hud, cam, bus } = world, E = CFG.fight.ending, next = CFG.boss.next;
  let step = '', t = 0, wait = 0, morph = null, shot = null, placed = false;      // step: '' | 'fall' | 'rise' | 'rest'; t: s into it

  // The shot. It leaves the fight's view as the pile stirs, low over the floor; cuts to the foot of the column and follows it up; then stands behind the hero, who is small, as the snake comes down out of
  // the column in front of him, and creeps nearer while it takes shape. It stays there.
  const film = () => {
    const T = E.rise, at = (k) => k * T, up = E.shot;
    return cam.director.play({ letterbox: true, in: up.in, duration: Infinity, drift: 0.03, turn: true, keys: [
      { t: 0, fov: 38, pos: V(11, 3.4, 19), look: V(0, 1.2, 0) }, { t: at(up.climb), fov: 38, pos: V(9.5, 2.2, 17), look: V(0, 1.6, 0), ease: 'linear' },
      { t: at(up.climb), cut: true, fov: 52, pos: V(-9, 1.0, 15), look: V(0, 6, 0) }, { t: at(up.wide), fov: 52, pos: V(-7, 1.2, 16.5), look: V(0, 12, 0), ease: 'smooth' },
      { t: at(up.wide), cut: true, fov: 48, pos: V(4.8, 1.8, 30), look: V(-0.4, 6.6, 0) }, { t: T, fov: 47, pos: V(3.8, 2.4, 26.5), look: V(-0.4, 5.7, 0), ease: 'in' }, { t: T + 9, fov: 46, pos: V(3.1, 2.6, 25.8), look: V(-0.4, 5.6, 0), ease: 'out' } ] });
  };
  const shade = (k) => { if (world.arena.setShade) world.arena.setShade(k); };
  // while the picture is somewhere else: the hero to his place in the last view, and whatever still lies about is gone
  const place = () => { placed = true; shade(1); const [x, z] = E.hero; world.hazards.clear(); player.goal = null; player.pos.set(x, 0, z); player.yaw = player.rigYaw = Math.atan2(boss.pos.x - 3 - x, boss.pos.z - z); };

  const rise = () => {
    step = 'rise'; t = 0; const A = world.arena; morph = boss.view.next ? boss.view.next({ seconds: E.rise }) : null; if (!morph) { whole(); return; }
    shot = film(); if (A.setPhase) A.setPhase(E.sky, E.rise);
    const m = morph; bus.emit('ending:rise', { seconds: E.rise, clock: () => (morph === m && step === 'rise' ? m.t * m.seconds : null) });
  };
  const whole = () => {
    step = 'rest'; t = 0; const A = world.arena;
    if (morph) { cam.shake(0.45); if (A.pulse) A.pulse(1.6); if (A.strike) A.strike(0.5, 0.3); if (A.setEye) A.setEye(E.eye.open, E.eye.over); } else { shot = cam.director.play({ letterbox: true, in: 0.8, duration: Infinity, keys: [{ t: 0, fov: 47, pos: V(3.8, 2.4, 26.5), look: V(-0.4, 5.7, 0) }] }); place(); }
    bus.emit('ending:whole', { music: next.music });
  };

  const api = {
    get step() { return step; }, get t() { return t; },
    /** The blow has fallen. wait: s the picture is still needed elsewhere (the giant tower coming apart). */
    begin({ hold = 0 } = {}) {
      if (step) return; step = 'fall'; t = 0; wait = (hold ? hold + E.late : E.fall) + E.hush; morph = shot = null; placed = false; world.ending = api; player.watching = true;
      hud.fightOver(true); if (world.arena.setEye) world.arena.setEye(0, E.eye.shut);
    },
    update(dt) {
      if (!step) return; t += dt; player.watching = true;
      if (step === 'fall') { shade(1 - (1 - E.shade) * Math.min(1, t / E.eye.shut)); if (t >= wait) rise(); }
      else if (step === 'rise') { if (!placed && t >= E.rise * E.shot.climb) place(); if (morph.done) whole(); }
      if (step === 'rest') hud.next(t);
    },
    /** A new round: as if nothing had been. The boss's own reset puts him back into his first form. */
    clear() {
      if (!step) return; step = ''; morph = shot = null; shade(1); world.ending = null; hud.next(-1); hud.fightOver(false);
      const A = world.arena; if (A.setPhase) A.setPhase(1, 0); if (A.setEye) A.setEye(CFG.fight.forming.eye.rest, 0);
    },
  };
  return api;
}
