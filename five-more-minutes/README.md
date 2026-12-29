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

**Starting further in:** `?ride=2` or `?ride=love`. In order: 1 `midway`, 2 `love`, 3 `funhouse`, 4 `bigtop`, 5 `ghost`, 6 `coaster`. The run begins at the speed the ride has when you get there on foot; `&pace=0` makes it gentle, `&pace=400` is the second time round. `&at=30` begins 30 seconds in, paused. These runs do not count for the best score.

**No sound on a phone?** Add `?sound`: a line at the bottom says what the sound engine is doing.

For looking around: `?bot` (plays itself), `?seed=4`, `?teach` (hints again), `?mute`, `?low`.
