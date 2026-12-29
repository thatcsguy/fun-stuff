# Building a ride

A ride is one file, `js/biomes/<id>.js`. Read `design.md` first (the one idea, the obstacle table), then `js/kit.js`, `js/biomes/blank.js` (the smallest working ride), and skim `js/stage.js` and `js/game.js`. Those are shared: do not edit them, `ink.js`, `letters.js`, `cast.js`, `sim.js` or `course.js`. If you need something from them, work round it in your own file and say so in your report.

```js
export const ART = { mw_stall: () => sheet(w, h, ax, ay, ppm, n, (ctx, i) => { ... }, { seed, boil }) };  // names begin with your ride's two letters and _
export default {
  id, 
  look: { inkA, inkB, gloom, key, haze, far: [near, far], bend: [x, y], spot },   // anything left out has the default in game.js
  sky(place, g) {},                       // once; the group stays with the boy: backdrops at z 90 to 130, moon, far skyline, clouds
  gate(place, info, g) {},                // the way in, at z 0 of the first stretch: the reveal of the ride, seen from far off
  floor(place, z, len, x0, x1, s, g) {},  // one solid piece of path. Cut round pits by the engine. Keep planks in step with s: lay(..., { oy: (s + z) / per })
  segment(place, k, rnd, info, g) {},     // 12 m of everything beside, above and below the path. info: { k, t: 0..1 through the ride, last, count, n }
  item(it, place, g) {},                  // one obstacle, at its own origin. it: { kind, len, ramp, down, wide, lane, rnd }
  update(now, turn) {},                   // every frame: turn.bend = [x, y], turn.roll = radians: hills, corners, tilting. Keep it slow and small enough to read the path
};
```
`place(name, x, y, z, opts)` stands a cel in the group; z is metres forward. Options: `kind` cut | tile | soft | glow | pop, `yaw`, `tilt`, `roll`, `sx`, `sy`, `scale`, `cell`, `fps` (plays all cells), `gain` (brightness), `paint` (0 = front of stage, always fully lit; 0.3 to 1 = painted scenery, sits back in the gloom), `haze`, `bend` (cloth and leaves sway), `order`, `long: true` for any cel that runs more than about 6 m along the path (so that it follows the bending ground), `act: (cel, now) => {}`. `now`: `{ t, dt, s, v, x, y, beat, hit, f24, hero }`; `hit` jumps to 1 on every beat of the music and fades: let things bounce to it. In `item`, `g.lift` is the height of a `slam` this frame and `g.d` the metres still to go: use them in `act`; the engine moves `mover` and `sweep` for you. Use `shade()` under whatever stands on the floor. `shadow`, `puff`, `star`, the peas and `crowd` come from the cast (see `js/cast.js`, `ANIM`; still being drawn, so names may be missing at first: check `assets/art/cast.json`).

Cels face the camera, which is behind the boy. The two-colour print keeps only warm (0.86 R + 0.14 G) and cool (0.58 G + 0.42 B): paint with the pots `C` from `ink.js`. `inkA` is what cool darks print as, `inkB` what warm darks print as; make them near-complementary so that both together give a rich dark. Nothing of yours is in full colour: that belongs to the lollipop and the power-ups.

## What good looks like
The bar is Theo's world, which the owner loves. LOOK at `just-a-moment/shots/theo/wide.png`, `wide-s0820.png`, `sh1-sheets.png`, `sh2-sheets.png`, and read how such things are drawn in `just-a-moment/src/worlds/theo/sets.ts`, `props.ts`, `boards.ts` (read only; TypeScript of the same kit; you may port pieces). Inked line with weight, flat cel paint slightly out of register, watercolour on what is far, everything plainly a painted flat propped up with battens, funny ideas in the details, a few faces.
- **Portrait, from behind the runner.** The horizon is about 47% up a 9:16 picture. The path fills the bottom; walls beside it are seen at a glancing angle. So: stand things FACING the camera (or turned 15 to 35 degrees toward the path) at x 4.2 to 9, overlapping like stage wings, tall ones behind; span the path with an arch, sign, banner, string of bulbs or bridge every 25 to 45 m (clear below 5.6 m, as the boy floats at 5.2 with balloons: keep the middle 7 m open up to 8.5 m); and give the upper half a composed sky or ceiling, because it is on screen all the time.
- **Depth**: dark warm frame near, lit path, pale far layers. The path and what is on it must be the brightest, clearest thing.
- **Obstacles read in a quarter of a second** at 20 m/s on a phone held at arm's length, and by silhouette: low = jump, hanging = roll, tall = go round, box with a ramp = run up. Fill the collision size from the table in design.md, no more and no less; keep the tops of blocks plain enough to run on. Two or three different looks for the common kinds (hop, duck, wall, block), chosen with `it.rnd`, all of them things that belong in this ride. A pit shows what is below.
- **Variety over a minute**: about 1000 m, 80 to 90 stretches. Give the ride three or four acts (`info.t`) with a set piece in each, and one thing people will talk about.
- **Alive**: drawn in 2 to 4 boiling versions, moving on twos, bouncing on the beat. Not everything: the path should be calm.
- **The family story**: a sign or a pea now and then that is in on it ("TIME TO GO HOME" with an arrow back; "LAST RIDE"; "ONE MORE? ONE MORE."). Lettering with `card` from `letters.js`; check the glyphs you use exist, add missing ones in your own file.

## Budget
At most 10 million baked pixels for the ride (aim for 7), at most 45 sheets, at most about 700 cels and 45 draws on screen, no more than 3 large see-through (`soft`, `glow`) cels over one another. Pick ppm by how big a thing gets on screen: 1 m at the boy is about 170 px on a phone; things at x beyond 6 never come nearer than that. Reuse a sheet by flipping (`sx: -1`), scaling, yaw.

## Tools
- `node tools/bake.mjs <id>` paints your sheets, prints the budget, writes `tools/out/<id>.png` (contact sheet: look at it).
- `node tools/shot.mjs tools/out/<id>-a.png "ride=<id>&bot&seed=3" 2,7,15,24,33 540x960` renders the real game being played, side by side. `&at=30` starts 30 s in. Put `gate` in view by starting in the ride before yours with `at=57`. Look at the pictures, at phone size and enlarged. `--print "<js>"` prints an expression with `game`, `sim`, `app` in scope.
- Any browser you drive yourself must follow the pointer lock rule in the repo's CLAUDE.md (`shot.mjs` and `bake.mjs` already do) and be closed in a `finally`.
Judge with your eyes, several rounds: is the path clear, does each obstacle say what to do, would you want this frame as a poster? Check every obstacle kind in your ride, near and far, including `block` with and without ramp, `mover`, `slam` up and down, `sweep`, one-lane and three-lane `pit`.
Write only your ride files, `assets/art/<id>*` and pictures named after your ride in `tools/out/`. Do not commit.
