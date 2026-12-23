# Verdigris

A steampunk barista game in the browser: six nights behind the counter of a café in a clockwork city. Three.js, plain ES modules, no build step.

## Run it

It needs a web server (opening `index.html` straight from disk won't work, because browsers block modules on `file://`).

    python3 -m http.server 8000

Then open http://localhost:8000

## What's where

| Path | What it is |
| --- | --- |
| `index.html`, `css/` | Page and interface |
| `js/main.js` | Game flow, shifts, endings |
| `js/bar.js` | Making coffee |
| `js/story.js` | All dialogue, nights, upgrades |
| `js/memory.js` | The six acted-out memories |
| `js/puzzles.js` | Mechanical puzzles |
| `js/cast.js` | Patrons, arms and hands |
| `js/world.js`, `js/core.js` | Café, renderer, materials |
| `js/ui.js`, `js/art.js`, `js/audio.js` | Interface, icons, sound |
| `assets/` | Models, baked light, textures, music |
| `lib/` | Three.js 0.180 |
| `source/` | Scripts that generated the models, textures and music |

The game never loads `source/`. It's kept for changing the models or music later. Those scripts still have paths from the machine they were written on (`/root/game`), so they need adjusting before they run.

## Credits

Three.js (MIT, licence in `lib/`). Fonts: IM Fell by Igino Marini and La Belle Aurore by Kimberly Geswein, both under the SIL Open Font License. Instrument samples in the music: FluidR3 GM soundfont, via [midi-js-soundfonts](https://github.com/gleitz/midi-js-soundfonts), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/us/).
