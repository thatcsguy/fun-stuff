# Tempo

A single-player raid-boss fight. One melee duelist with a lot of mobility, one very large boss made of 65,536 drones (QUORUM, Vortex-9), one arena. The fight is about five minutes: an intro, a loop of seven attacks, a counter, a stagger check, an enrage, and an ending that shows what comes next.

Static files, ES modules, a vendored copy of three.js r188 (WebGPU, with a plainer WebGL2 fallback). No build step. Made for a desktop browser with a mouse and keyboard; Chrome or Edge with WebGPU gives the game as it is meant to look.

This repository holds only what the game needs to run. The Blender sources and concept art (`art/`, `concepts/`), the score and sound tools (`music/`, `tools/audio/`), the tests and capture tools (`tools/test/`), the lab pages (`lab/`) and the working notes (`docs/`) are kept outside it.

## Run it

    node tempo/tools/serve.mjs 8140

Then open http://localhost:8140/. Any static server rooted at `tempo/` works; opening `index.html` straight from disk does not, because browsers block modules on `file://`.

## Controls

Every key can be changed on the Esc page.

| | Default |
|---|---|
| Move | left mouse button on the floor (right button if you prefer, on the Esc page) |
| Flurry | Q |
| Rend | W |
| Skyline | E |
| Zenith | R |
| Counter | A, when he glows blue |
| Recoil, then Engage | F, with the cursor on him |
| Potion | G |
| Dodge | Space |
| Skip the intro, fight again | Enter |
| Key bindings, pause | Esc |

Abilities aim at the cursor.

## Address switches

- `?intro=0` skips the intro.
- `?stage=0` turns the overhead fight light off (the look before 2026-12-27).
- `?pattern=ending` goes straight to the ending.

## What is not ours

- **Animation:** the hero is our own model; his 72 animation clips are from Adobe Mixamo, which allows their use in games.
- **Sounds:** recordings from Freesound and Kenney, all CC0, listed in `assets/audio/CREDITS.md`. The rest are generated in `src/audio/recipes.js`.
- **Music:** written for the game and rendered with VSCO 2 Community Edition samples (CC0); see `assets/audio/music/CREDITS.md`. The one exception is the ending's stand-in for the second boss: "Thrash Metal" by Alex Morgan, from Pixabay under the Pixabay Content License (royalty free, used unaltered; not to be redistributed by itself).
- **three.js:** MIT, in `lib/three/`.
