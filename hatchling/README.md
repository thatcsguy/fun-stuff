# Hatchling

A third-person walk through a dead, dark world. You are a small robot with a lamp in its chest. You pour light into things, and a newly hatched sky whale grows on it. Three zones, one after another: the Observatory, the drowned city, the storm tower, then the flight and the ending.

Static files, ES modules, a vendored copy of three.js r188 (WebGL2). No build step.

This repository holds only what the game needs to run. The Blender sources (`art/`), the score and sound tools (`music/`), the tests and capture tools (`tools/`, `ui/scratch/`) are kept outside it, so commands below that name those folders need a working copy that has them.

## Run it

    node hatchling/lib/serve.mjs 8137

Then open http://localhost:8137/. Any static server rooted at `hatchling/` works; opening `index.html` straight from disk does not, because browsers block modules on `file://`.

The robot's lamp fills while the game loads. Then click anywhere, press Enter, or press A on a gamepad.

## Hosting it

File names carry no version, so a host must let the browser keep files but ask before using them. `lib/serve.mjs` does this; on a static host set:

- **Every file:** `Cache-Control: no-cache` together with an `ETag` (or `Last-Modified`), and answer `304` when it matches. `no-cache` means "ask first", not "do not keep". Do not use `no-store`: each visit would fetch everything again (89 MB for the whole game). Do not use a long `max-age` either: players would get old and new modules mixed after an update.
- **Compression:** brotli or gzip for `html js css json svg` (three.js goes from 2.2 to about 0.4 MB). It also takes 40 % off the zone `glb` files, which many hosts leave out unless `model/gltf-binary` is added to their list. Not for `ogg webp png woff2`.
- **Types:** `js` as `text/javascript`, or the browser refuses the modules. `glb` as `model/gltf-binary`. A missing file must answer 404, not a page.
- **Parts of files:** allow `Range` requests for `ogg`, in case music is ever streamed.

nginx: `etag on; add_header Cache-Control no-cache; gzip on; gzip_types text/javascript application/javascript text/css application/json image/svg+xml model/gltf-binary;`. Hosts that read a `_headers` file: `/*` with `Cache-Control: no-cache`; the ETag is usually automatic.

GitHub Pages cannot be set this way: it lets browsers keep every file for ten minutes and does not compress `glb`. The game runs there (checked against a copy of its headers), but for ten minutes after an update a returning player can get old and new scripts mixed.

## Controls

| | Keyboard and mouse | Gamepad |
|---|---|---|
| Walk | W A S D, or up and down arrows | left stick |
| Look | mouse, or left and right arrows | right stick |
| Run | Shift | LT, LB or left stick click |
| Hop | Space | A |
| Pour light | hold left mouse, or E | RT or X |
| Call | Q or right mouse | Y or RB |
| Pause | P or Esc | Start |

The pause sheet shows these as pictures and has the settings. In the menus: mouse, arrow keys and Enter, or the gamepad's cross, A and B.

## Menus

`js/ui.js` (a plain script, before the modules) and `css/ui.css` do everything round the game; `body[data-at]` says which screen it is: `title`, `between`, `play`, `paused`, `end`, `trouble`. They watch `#load`, `#start`, `#pause` and `#again`, which the game switches with the class `off`, and need nothing else from it except these events on `window`: `hatchling:bytes` and `hatchling:load` (how far loading has come), `hatchling:end`, `hatchling:trouble`.

- **Title picture:** `js/title.js`, in a worker, so it moves while the page is busy loading. `ui/title-*` are photographs of the game. After changing the robot or the hall, take them again: `node hatchling/ui/scratch/plates.cjs`, then `depth.cjs`, and `lamp.cjs -3.6 1.4` for the loading lamp.
- **The end** has no picture of its own: `game.toTitle()` leaves the last shot running, `js/closing.js` settles the camera and brings the morning over a minute and a half, and the name comes up over it. Then it stays until the tab is closed: no key, click or button leads on, the mouse is free and is never taken again, and Esc does nothing (in full screen it leaves that). The clouds, the whales and the light keep moving. It is drawn at most 60 times a second, 30 once the morning is there. If the graphics card is lost here, a still picture stands in and the page does not load again. To see it: `?zone=tower&beat=sun`, about 85 seconds.
- **Progress:** the zone reached is kept in `localStorage` (`hatchling.place`) and offered as Continue. Any of `zone= beat= grey= room= nomenu=` leaves it alone.
- **Settings:** `hatchling.music`, `effects`, `sens`, `invert`, `q` in `localStorage`.
- **Losing focus** pauses the game and silences it, except with `beat=` or `nomenu=1`.
- Typeface: Bellota, SIL Open Font License, `ui/bellota-LICENSE.txt`.

**Try by hand.** Automated tests use a stand-in for mouse capture, so these need a person, in Chrome and once in Firefox:

1. Press Esc in play. The pointer should come back and the pause sheet open. Resume with the button, then again with Esc, then with P. Chrome refuses the mouse for about a second after Esc; the view should follow the mouse again within two seconds, or at the next key or click.
2. Pause, Full screen, Resume. In Chrome, Esc should pause and leave the game full screen; holding Esc leaves full screen. In Firefox, one Esc leaves full screen and pauses.
3. Alt-Tab away during play and during the end. In play it should pause and go quiet. At the end nothing should open.
4. With a real gamepad: begin, pause, change a slider, resume. On the last picture no button may do anything.

## Debug URL parameters

| Parameter | Effect |
|---|---|
| `zone=` | Start in `observatory`, `city` or `tower` |
| `beat=` | Start at a story beat, with everything before it already done. Observatory: `wake corridor call hall feeder1 feeder2 feeder3 heart projector stars egg hatch hatched reveal door balcony exit`. City: `arrival gatehouse gardens lamphall feed1 avenue beacon reveal pier`. Tower: `arrival base spiral gap lens lift gallery dead give dark flight sun`. Beats called `arrival` exist in two zones, so add `zone=` |
| `grey=1` | Use the plain-block version of every zone (`js/greybox.js`; for the Observatory, the test room) instead of the glb. This also happens by itself when a zone's glb is missing |
| `room=test` | Use the test room built in code (`js/testroom.js`) for the Observatory |
| `speed=4` | Game ticks per drawn frame, 1 to 12. For tests |
| `stats=1` | Frame rate, slowest frame, CPU and GPU ms, resolution, draws, triangles |
| `q=low`, `q=med`, `q=high` | Graphics quality. Without it: the player's choice in the pause sheet, or what the start-up measurement picks |
| `trace=1` | Record what every frame over 100 ms was busy with (shaders, uploads, resizes, memory clean-up, or the whole machine). `game.traceSay()` lists them. `game.traceWorst()` gives the slowest frame of every beat, of the 10 s after every cue and of the whale's meals, without the test player's own thinking. Read its "NOT THE GAME" only on frames over 100 ms: it is printed on every shorter one |
| `nomenu=1` | No title picture, no pause on losing focus, no notices. `beat=` does the same |
| `nomerge=1` | Leave the scenery as separate meshes instead of joining it at load |
| `fixed=1` | Turn off automatic resolution and quality changes |
| `dpr=1` | Force the pixel ratio |

`window.game` is the running game; `game.state` says where it stands (zone, beat, next required step, lamp level, whale growth and length, music playing, stall icon showing). `game.zone.warned` lists everything the loader found wrong with the glb.

## Files

- `js/main.js` boot, zone changes, main loop, beats, pause, end
- `js/zone.js` reads a glb by object name and runs the zone script; nothing in it is specific to one zone
- `js/zones/observatory.js`, `city.js`, `tower.js` what can be lit, in what order, and what happens. The tower also holds the ending
- `js/zones/kinds.js` lightables every zone shares; `js/zones/common.js` feeding the whale, riding, the bridge on its back, outdoor mood
- `js/greybox.js` plain-block city and tower; `js/standins.js` plain water, shadow-play, flight and sunbeam, used only when the real module is missing or throws
- `js/music.js` plays `assets/music/cues.json`; `js/hint.js` the wordless button pictures
- `js/water.js`, `js/shadowplay.js`, `js/flight.js`, `js/clouds.js`, `js/pod.js`, `js/stormfx.js`, `js/whale-glass.js`, `js/robot-lamp.js` optional modules, each described at the top of its own file
- `js/render.js`, `js/glsl.js` renderer, volumetric light, ambient occlusion, bloom, grade, shared shader code
- `js/ui.js`, `js/title.js`, `js/closing.js`, `css/ui.css`, `ui/` the title, loading lamp, pause, progress and end: see Menus
- `js/load.js` files and modules over a bad connection, and the round arrow that asks for another try
- `js/pace.js` start-up measurement, resolution and quality changes while playing, and picking up again after the graphics card drops out
- `js/merge.js` joins scenery and the robot's rigid parts into few draws; `js/warm.js` builds every shader, sends every picture and draws everything once behind the loading lamp, and makes the Observatory's reflections
- `js/slice.js` keeps the page alive while loading: long work as generators that give the browser its turn every 7 ms, waiting for the graphics card without blocking, and the progress of the loading lamp
- `js/prepare.js` shaders, pictures and shapes onto the graphics card in small pieces; `js/bench.js` the start-up measurement, in a worker
- `js/projection.js` stars, beams and constellation whales thrown on the dome
- `js/sky.js`, `js/dust.js`, `js/pour.js` storm sky and lightning, motes, the stream of light
- `js/physics.js`, `js/camera.js`, `js/input.js`, `js/audio.js`
- `js/robot.js`, `js/whale.js`, `js/hatchling.js` the characters
- `js/testroom.js` the test room
- `lib/` three.js r188 and the static server

A new zone is a new file like `js/zones/city.js`, added to `ZONES` in `js/main.js`. `path` lists the required steps in order (lamps, call gates, lifts, bridges, triggers): hints, debug jumps and tests all follow it. `hold(z, trigger)` keeps an exit shut until the zone allows it. `enter` is the opening scene. `prelude` holds what to show between a lamp being lit and its shadow-play and gate. In the same file: `kinds` says which names are lightable, how long they take and what they need first; `on` holds the handlers (`lit:<kind>`, `locked`, `trigger_*`), written as generators that `yield` seconds or a condition; `beats` lists the debug starting points; `update` sets the mood each frame.

## Running on slow machines

- **Start:** `choose()` in `js/pace.js` times a heavy shader and 1500 small draws for about a tenth of a second and picks high, medium or low. No graphics card at all gives a special smallest low.
- **While playing:** if the middle frame of 0.6 s windows is over 18.8 ms twice running, the resolution drops: in one big step in the first seconds of a place or under real stutter, otherwise by 6 percent, which cannot be seen. It climbs back 6 percent at a time when there is room, and for a minute not to where it was too much. If that does not help, the quality drops a step and stays down for two days on that machine. A quality the player chose is never changed, only the resolution.
- **Pictures:** low halves every texture. A zone's decoded textures are dropped from main memory once they are on the graphics card, so nothing may set `needsUpdate` on one of them later.
- **Never hold the page up.** Chrome offers to close a tab whose page does not answer. Loading work that takes more than a few milliseconds is a generator with `yield` in its loops, run by `await run(gen)` from `js/slice.js` (`yield GPU` also waits for the card). Never ask the card anything that has to be answered at once (`readPixels`, `getProgramParameter`, the first `getUniforms`) without `await idle(gl)` first: the page then waits for everything the card still has to do. Things that draw into pictures of their own while loading go through `replay(r, record(r, () => ...))`.
- **Progress:** `hatchling:load` goes from 0 to 1 over the whole load. `PARTS` in `js/main.js` says how much each part counts, by how long it usually takes; `bar.at(name, 0..1)` moves it.
- **Loading:** the page names every script it needs in `index.html` (`modulepreload`, after the import map: before it, nothing starts), files are fetched while the graphics card is set up, and shaders are built side by side. `performance.getEntriesByType('measure')` lists how long each step took. A new script that `js/main.js` imports should be added to that list.
- **Sound:** two minutes of music is 49 MB once decoded, so `js/music.js` holds only what plays, what follows it and what can come next (`NEXT`; add a new cue there), and `js/audio.js` drops looping beds half a minute after they were last heard.
- **The graphics card crashing:** once, and the page reloads into the same place. Twice in a short time, and Chrome refuses 3D to the page for about two minutes: the game says so, tries every 5 s and goes on by itself. The saved place is only given up once the player is back in it. `node tools/test/lockout.cjs` checks it (three minutes).
- **What medium keeps:** colours up to 1024, and relief and roughness at half size, except for the characters and what the player stands in front of (`HERO` in `js/main.js`). With 8 GB of memory and built-in graphics automatic quality is always low.
- **Automatic quality** also times a piece of script, steps down within about 2 s when the processor cannot keep up (in the flight too), and steps up again between places after a good minute.
- **Never run a test under Git Bash's `timeout`:** it kills the browser from outside, which looks like a page crash with code -1073741819.
- **Getting stuck:** `help()` in `js/physics.js` slides the robot round posts and sitting robots, lets it climb a lip of up to 0.37 m after half a second of pushing, and after six seconds of pushing in four directions without getting a metre away puts it back on the last good floor. `node tools/test/walk.cjs` checks all of it.
- **Shadows:** `js/warm.js` gives every caster one of a few shared shadow materials. In the Observatory the projector's six-sided shadow is drawn from the `shadowproxy_*` shapes, and the sun's and the lamp's shadows take turns.
- **Lost graphics card:** the place is kept in `sessionStorage`, the page loads again, and the start lamp goes on from there. Not on the last picture: see The end.
- **The flight runs by the music.** Climb, break and everything up to the beam are one length, whatever the player does: `js/flight.js` asks `game.music.pos('flight')` where the music is and places the whale, the cuts and the cues by that. The times are the `markers` of `flight` in `assets/music/cues.json` (`hit` is the break). Steering only moves and tilts her: nothing in `simClimb` may change `now`, `s` or `T`. Without sound the game's own clock counts and it takes just as long. `flight.progress` is 0 to 1 over the climb. A pause stops the sound clock too (`mute` in `js/audio.js`), so nothing that must be heard in the pause menu can go through `game.audio`.
- **What the whale eats:** only lamps the robot lit itself, in the order they were lit (`note` in `js/companion.js`). A light that comes on as a consequence is never food. A lamp waits in the queue until she has had it, and each meal has its own stream of motes. `eatsFirst` in a zone file names the lamps whose scene waits until she has drunk (at most 8 s).
- **The last scene on the tower** is in `js/zones/vigil.js`: `Limp` is the robot with no light, `vigil` keeps the whale's skin clear of the rail, the floor and the robot's hat every frame.
- **Hidden things must exist at load.** Anything a zone shows later has to be in the scene (hidden) when `warm()` runs, or be listed by the zone's `warm`. Otherwise its first appearance freezes the game. `userData.never` marks what is never drawn.

### Last measurements

24 December 2026, RTX 3080 Ti, Chrome, nothing else running, files from the local server. The frame rate is capped by the screen at about 160 Hz, so it does not show how much room is left. "Card ms" is not reliable here: several values are longer than a whole frame at the measured rate, which cannot be right. No slower machine has been measured. The table comes from `perf.cjs`.

| Place | Quality | Window | Drawn at | Load s | Frames/s | Slowest ms | Card ms | Draws | Thousand triangles | Card MB |
|---|---|---|---|---|---|---|---|---|---|---|
| observatory | low | 1920x1080 | 1286x724 | 2.5 | 161 | 32 | 4.5 | 210 | 602 | 206 |
| observatory | low | 1280x720 | 858x482 | 1.7 | 161 | 11 | 4.3 | 208 | 602 | 190 |
| observatory | med | 1920x1080 | 1632x918 | 4.3 | 161 | 12 | 5.3 | 226 | 755 | 484 |
| observatory | med | 1280x720 | 1088x612 | 2.2 | 161 | 11 | 5.2 | 226 | 755 | 439 |
| observatory | high | 1920x1080 | 1920x1080 | 3.3 | 161 | 10 | 8.4 | 226 | 755 | 746 |
| observatory | high | 1280x720 | 1280x720 | 2.0 | 161 | 9 | 5.2 | 226 | 755 | 658 |
| city | low | 1920x1080 | 1286x724 | 3.6 | 161 | 15 | 4.1 | 144 | 427 | 207 |
| city | low | 1280x720 | 858x482 | 1.6 | 161 | 10 | 4.0 | 142 | 425 | 185 |
| city | med | 1920x1080 | 1632x918 | 4.2 | 161 | 11 | 5.2 | 198 | 780 | 426 |
| city | med | 1280x720 | 1088x612 | 1.6 | 161 | 11 | 4.9 | 198 | 780 | 369 |
| city | high | 1920x1080 | 1920x1080 | 2.4 | 161 | 12 | 5.3 | 198 | 781 | 622 |
| city | high | 1280x720 | 1280x720 | 1.6 | 161 | 12 | 4.9 | 198 | 781 | 517 |
| tower | low | 1920x1080 | 1286x724 | 6.1 | 161 | 11 | 4.1 | 172 | 443 | 185 |
| tower | low | 1280x720 | 858x482 | 1.7 | 161 | 14 | 3.8 | 170 | 443 | 158 |
| tower | med | 1920x1080 | 1632x918 | 8.6 | 161 | 25 | 6.5 | 189 | 1057 | 413 |
| tower | med | 1280x720 | 1088x612 | 1.8 | 161 | 12 | 4.8 | 189 | 1042 | 348 |
| tower | high | 1920x1080 | 1920x1080 | 4.5 | 161 | 12 | 5.4 | 189 | 1075 | 631 |
| tower | high | 1280x720 | 1280x720 | 1.8 | 161 | 11 | 9.3 | 189 | 1076 | 502 |

**Loading**, same machine, 1920x1080, a new browser profile each time. Tasks over 50 ms on the page's own thread / the longest in ms / seconds until the place appears. "First visit" means every shader is new to the driver. "Before" is one run of the loading code as it was until the evening of 24 December, "now" the worse of two runs; "high, first visit" was measured again on 25 December, after the flight's music and clouds changed (7.7, 5.7 and 9.5 s the evening before). The picture can still stand still for up to a second while the tower is set up. From `loading.cjs`.

| | First load before | now | To the city before | now | To the tower before | now |
|---|---|---|---|---|---|---|
| high | 10 / 1168 / 5.9 | 1 / 52 / 6.3 | 4 / 623 / 3.5 | 1 / 213 / 7.1 | 6 / 2555 / 7.0 | 0 / - / 8.6 |
| high, first visit | 7 / 1308 / 6.6 | 0 / - / 9.1 | 5 / 1282 / 4.3 | 0 / - / 6.1 | 7 / 2652 / 7.5 | 0 / - / 10.2 |
| low | 7 / 1149 / 4.9 | 0 / - / 5.8 | 4 / 606 / 3.1 | 0 / - / 4.1 | 7 / 1598 / 4.8 | 0 / - / 6.6 |
| low, first visit | 7 / 1429 / 5.7 | 1 / 57 / 6.3 | 4 / 613 / 3.5 | 0 / - / 4.4 | 5 / 2031 / 5.9 | 0 / - / 7.1 |

The pieces that are left: opening the sound output (52 and 57 ms, one call into Chrome), and once 213 ms in which the page's script did not run at all. Loading in pieces takes 1 to 2 s longer than in one go.

- **Whole game** at real speed on high, 1920x1080: 15.9 minutes with a test player that knows the way (25 December, after the flight was tied to its music). None of the 21 frames over 100 ms was the game's own: all were the test player planning its route. From the tower going dark to the last call no frame took more than 13 ms, a whale's meal at most 8 ms. The slowest of the game's own was 56 ms, twice: at the third lamp of the Observatory and as the end screen appears.
- **Music that started late:** `obs_room` 0.14 s, `city_hold_a` 0.26 s, `tower_hold` 0.25 s, each at the start of a place. No cue of the flight or the ending waited. At six times speed `city_bones` waited 1.1 s, because decoding has less time there.
- **Files:** 89 MB before compression: zones 14.1, 14.7 and 17.1, characters 9.2, music 21.8, effects 7.4, code and menus 4.6. About 72 MB if the server compresses the zones and the code. The tower alone: 17.1 of zone and 11.1 of music.

## Zone glb contract, as implemented

Files: `assets/zone1/observatory.glb`, `assets/zone2/city.glb`, `assets/zone3/tower.glb`. Fetched fresh on every load. Metres, Y up, all transforms read in world space. A missing name logs a `[zone]` console warning and that part of the zone is skipped.

| Name | Meaning |
|---|---|
| `spawn_player` | Start position. Faces custom property `forward` `[x, y, z]` (glTF axes) if present, otherwise its -Z |
| `col_*` | Invisible collision. The name counts for the mesh itself and for everything parented under it. `rail` in the name: blocks the robot, not the camera |
| `col_*` with `door` or `shutter`, or under a node that `dome_open` moves | Solid until the dome has opened, then removed |
| `snack_NN` | Optional small lamp |
| `egg` | The egg. Its meshes get the crack and glow shader |
| `feeder_NN` | Main lamp. All must be lit before the heart accepts light |
| `conduit_NN` | Lights up from `feeder_NN` along its own length. One mesh, exactly this name; brackets are `mount_*` and are treated as scenery. If its UV u runs 0 to 1 along its length, that drives the glow; otherwise the distance is worked out from the shape |
| `projector_heart` | The last thing to light |
| `projector_origin` | Where the star light comes from |
| `dome_center` | Centre of the dome. Custom property `radius` in metres (12 if absent) |
| `cam_hatch`, `cam_reveal` | Fixed shots, a camera or an empty looking along -Z. Custom property `target` `[x, y, z]` corrects the aim |
| `trigger_exit` | Its bounding box ends the zone |
| `shadowproxy_*` | Plain shapes that stand in for the hall in the projector's shadow and are never seen |
| property `lod` = `high` | Left out on low quality |
| `vista_*` | Distant scenery: no shadows, no collision, fades into haze. The tallest one with `tower` or `storm` in its name attracts the lightning |

Materials whose names end in `_glow` take their brightness from the nearest lightable or conduit above them, so export them at full brightness. Other `_glow` materials come on with the projector. Under `vista_*` they are always on.

Animations: `projector_start` plays once when the heart is lit, then `projector_idle` loops if it exists; `dome_open` plays once and holds its last frame.

Zone materials keep their own single- or double-sided setting, so a face that points the wrong way shows as a hole. Only the egg is forced two-sided, because its inside shows once it opens.

A zone can give a cramped starting spot its own camera with `nook` in its definition (see `js/zones/observatory.js`); it eases into the normal shoulder view as the robot walks away. `warm` in the same file lists things that only appear later, so they are drawn once while loading and do not cause a hitch.

### Used by every zone

Properties are glTF extras (Blender custom properties), in glTF axes and metres.

| Name | Meaning |
|---|---|
| `keylamp_NN` | Required lamp that opens something |
| `biglamp_NN` | Required lamp the whale feeds at and grows |
| `gate_NN` | Moves out of the way once and stays. `key`: the lamp that opens it, or `call` to open on the robot's Call from within 7 m. `slide` `[x, y, z]`: how far it moves, world axes. `time`: seconds. Children move with it, and any `col_*` under it moves too, so a bridge can slide out and be walked on |
| `lift_NN` + `trigger_lift_NN` | A gate that carries the robot: once `key` is lit it leaves when the robot stands in the trigger box, and holds the robot on board until it arrives |
| `trigger_*` | The box fires once when the robot walks in, as an event of that name in the zone script |
| `chain_<lamp>_NNN` | Lights in number order when `<lamp>` is lit. Objects with the same number light together |
| `keeper_NN` | A stopped robot stands here. `pose`: `stand`, `kneel` or `reach` |
| `shadowplay_NN` | Flat wall mesh, or an empty with one under it. `key`: the lamp that starts it. `reel`: `lights` or `egg`. The camera holds on the wall and the lamp's gates stay shut until the reel ends; Hop or Call skips it after 3 seconds |
| `water_*` | Flat water surface. Falling in puts the robot back on its last safe spot |
| `globe_NN` | Dark glass globe that catches starlight (Observatory) |
| `whale_perch_NN` | A spot where the whale likes to wait |
| `whale_bridge_NN` | Marks a gap. On the Call the whale hovers in it and its back becomes walkable. Direction, width and height of the gap are worked out from the collision, up to 5 m to each side |
| `greatlamp`, `robot_rest`, `flight_start` | Tower only: the lamp that dies, where the robot goes dark, where the flight begins (`forward` gives its direction) |
| `bones_*`, `cam_reveal` | City only: what the camera glances at after `keylamp_03`, and the shot down the avenue |

Collision must stay within 1024 m of the origin sideways and between y -128 and 127. Outdoors (city and tower) the camera collides with `col_*` only.

If a required Observatory object is missing (`keylamp_01`, `gate_01`, `gate_02`, `globe_NN`, `trigger_hall`), a stand-in is built for that object alone.

## Hooks for other modules

- `game.hooks`: a Set of functions `(dt, t)` called every tick. One that throws is removed.
- `game.cue(name, { then, fade })`: plays a cue from the score; `then` names the cue to hold afterwards. False if the score does not have it.
- `game.takeover = true`: the camera is somebody else's. `game.pet.set('free')`: somebody else writes the whale's `p`, `yaw`, `pitch` and `roll`.
- `game.robot.setLampLevel(0..1)`, `goDark()`, `relight()`; `game.pet.setGrowth(0..1)`, `swell(to, seconds)`, `carry(robot)`. Growth 0 is 0.4 m and 1 is 12 m; length is `0.4 * 30 ** growth`.

## Tests

    node hatchling/tools/test/playthrough.cjs          the whole game from the start screen to the last picture, with real key events, and then every key and button to see that it holds. Fails on any missing file, on a script error, and if the music is silent before the break or (at speed=1) more than 60 ms off the picture
    node hatchling/tools/test/playthrough.cjs grey=1   the same on plain blocks
    node hatchling/tools/test/playthrough.cjs "speed=1&q=high" --size 1920x1080   at real speed and full quality (17 minutes); its first line says what it really ran at
    node hatchling/tools/test/gates.cjs                tries to get past every required step of every zone without doing it
    node hatchling/tools/test/robust.cjs               dropped connection, lost graphics card, slow machines, memory from zone to zone
    node hatchling/tools/test/loading.cjs q=high --cold   every main-thread task over 50 ms while loading and what it was; --cold as on a first visit, with no shader known to the driver
    node hatchling/tools/test/late.cjs                 is any shader built after the loading screen? Plays the whole game
    node hatchling/tools/test/projector.cjs            the projector scene as on a first visit: every gap between pictures
    node hatchling/tools/test/hiss.cjs                 records the sound during loading: level and hiss over time (add nomusic=1 to hear the rest)
    node hatchling/tools/test/flight.cjs none,left,random,pause,hidden,slow,mute,nofile,lost   records the flight and compares the blow in the sound with the picture; about 100 s each
    node hatchling/tools/test/flightend.cjs            do the scenes above the storm and the beam come at the score's times?
    node hatchling/tools/test/quiet.cjs                waits until nothing else is testing and the processor is free; run it before measuring
    node hatchling/tools/test/links.cjs                does every script find what it imports? No browser, two seconds: run it after every edit of an import or export
    node hatchling/tools/test/perf.cjs                 frame rate, draws, triangles, memory and load time per zone, quality and window size

All exit 0 only on a pass and close their browser and server themselves. `playthrough.cjs --prof` also says which functions each frame over 100 ms spent its time in. They start the server on port 8141 (`PORT` changes it), need Chrome and `playwright-core` (`PLAYWRIGHT_CORE` can point to it), and replace the Pointer Lock API before the page loads through `tools/guarded-playwright.js`. Options are at the top of each file; `--shots name` saves pictures in `tools/test/scratch/shots`.

## Characters

Each has a stand-in made in code, used when the file is missing. `js/robot-lamp.js` and `js/whale-glass.js` dress the real files.

- `assets/characters/robot.glb`: origin between the feet, faces +Z, scaled to 1 m tall. A node with `lamp`, `bulb` or `chest` in its name marks where the light comes from. Clips `idle`, `walk` and `run` are used if present.
- `assets/characters/whale.glb`: nose toward +Z, scaled by length.
