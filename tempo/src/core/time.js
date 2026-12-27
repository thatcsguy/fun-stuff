// Game time: hit-stop, slow motion, cinematic freeze. The camera and the HUD always run on real time.
export function createTime() {
  const time = {
    now: 0,            // seconds of game (world) time
    real: 0,           // seconds of real time
    stop: 0,           // hit-stop remaining, real seconds
    slow: null,        // { scale, hold, ease, t }
    shot: 1,           // scale on everything asked for by an authored camera shot (cam.director)
    cine: null,        // world scale forced by a cinematic (the player then runs on real time)
    worldScale: 1, playerScale: 1,
    hitStop(seconds) { time.stop = Math.max(time.stop, seconds); },
    slowmo(scale, hold, ease) { time.slow = { scale, hold, ease, t: 0 }; },
    // Advance by a real frame time; returns how much the world and the player move.
    step(realDt) {
      time.real += realDt;
      let world = 1, player = 1;
      if (time.slow) {
        const s = time.slow; s.t += realDt;
        const k = s.t < s.hold ? 0 : Math.min(1, (s.t - s.hold) / s.ease);
        world = s.scale + (1 - s.scale) * k; player = world + (1 - world) * 0.7; // the player keeps most of their speed: the world slows around them
        if (k >= 1) time.slow = null;
      }
      if (time.cine != null) { world = time.cine; player = 1; }
      if (time.stop > 0) { time.stop -= realDt; world = Math.min(world, 0.03); player = 0.03; }
      world *= time.shot; player *= time.shot; time.worldScale = world; time.playerScale = player;
      const dt = realDt * world; time.now += dt;
      return { world: dt, player: realDt * player };
    },
    reset() { time.stop = 0; time.slow = null; time.cine = null; time.shot = 1; },
  };
  return time;
}
