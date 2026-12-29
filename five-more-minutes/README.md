# Five More Minutes

The park is closing. A small boy with a large lollipop has other plans, and his parents are right behind him. An endless runner for a phone held upright, drawn entirely in code in the two-dye cartoon print of *Theo's story*.

**Play:** `node five-more-minutes/tools/serve.mjs`, then http://localhost:8150. Add `--lan` to reach it from a phone on the same Wi-Fi (the address is printed).

| | phone | keyboard |
|---|---|---|
| change lane | swipe left / right | ← → or A D |
| jump | swipe up | ↑ or W |
| roll (in the air: drop) | swipe down | ↓ or S |
| bumper car (one crash is free) | double tap | Space |
| pause, sound | buttons | P or Esc, M |

Six rides of about a minute each: the midway, the tunnel of love, the funhouse, the big top, the ghost ride, the roller coaster. Then all of them again, faster and shuffled. The score is the time stolen. Best scores stay in the browser.

No build step, no network, no trackers. `js/sim.js` and `js/course.js` are the rules and know nothing of pictures; `js/stage.js` and `js/film.js` draw; `js/biomes/` holds a file per ride (`docs/rides.md`); `docs/design.md` is the plan; `music/README.md` is the score.

After changing art: `node tools/bake.mjs <ride|cast>`, `node tools/tiles.mjs`, and for the cast also `node tools/ui-bake.mjs`. Checks: `tools/rules.mjs`, `tools/soak.mjs` (every pattern has a way through), `tools/play.mjs` (plays the real game with keys), `tools/perf.mjs`, `tools/spikes.mjs`.

For looking around: `?ride=ghost`, `?bot` (plays itself), `?at=40` (seconds in), `?seed=4`, `?teach` (hints again), `?mute`, `?low`.
