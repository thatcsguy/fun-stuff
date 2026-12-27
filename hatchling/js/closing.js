// Behind the closing title: the game's own last picture, still running. The camera comes to rest, and over a minute and a half the hole in the storm
// opens, the other whales show through it, and the clouds take the colour of morning. Then it simply stays, clouds, whales and rain of light still moving, until the tab is
// closed. game.toTitle() starts it. It may stand for hours: nothing in it may grow or wander off, and it is drawn 60 times a second at most, 30 once the morning is there.
const V3 = (x, y, z) => ({ x, y, z }), DAWN = { uAmbLo: V3(.225, .135, .115), uAmbHi: V3(.170, .150, .270), uAirLo: V3(.078, .060, .072) }, WIDE = 122, LONG = 90;
export function hold(game) {
  const F = game.flight, U = F && F.phase === 'watch' && F.storm && F.storm.u, T = game.cam.track; let t = 0, next = 16;
  if (T) game.cam.track = (cam, dt, rig) => T(cam, dt * Math.max(0, 1 - t / 30), rig); // it drifts back a little as it goes: it must not go on doing that for an hour
  const from = U && { hole: U.uHole.value.x, ...Object.fromEntries(Object.keys(DAWN).map((k) => [k, U[k].value.clone()])) };
  game.restMs = 1000 / 60;
  game.hooks.add((dt) => {
    t += dt; if (t > LONG + 5) game.restMs = 1000 / 30; if (!U) return; const q = Math.min(1, t / LONG), k = 1 - (1 - q) * (1 - q);
    U.uHole.value.x = from.hole + (WIDE - from.hole) * k; for (const n in DAWN) U[n].value.copy(from[n]).lerp(DAWN[n], k * k);
    if (t > next) { next = t + 17 + (t * 7) % 9; F.ans = .8; } // now and then the whale brightens, as it does when it is answered. No sound: the music has had its last note
  });
}
