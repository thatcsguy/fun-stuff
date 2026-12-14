# Mosaic Mages: build plan

> **Changes made during the build (these override the plan below):**
> - **No photo levels and no in-browser generator.** All 60 pictures are hand-drawn, in six chapters (Study, Garden, Feast, Menagerie = Calm 1-40; Night Sky, Castle = Tricky 1-20). Each level carries `track`, `number`, `name`, `chapter` and an optional one-line `tip` (shown on Calm 1-3).
> - **Backdrops and frames.** From Calm 4 on each picture sits on a filled backdrop colour, and from Calm 21 on also inside a one-cell frame, so grids are full rectangles up to 26x26 with up to 9 colours (nine rune shapes).
> - **Brooms, no walkway.** Wizards fly the lap on little brooms along a faint dotted flight path one cell outside the mosaic. A lap takes about 1.0 s at 1x and 0.45 s at 2x regardless of grid size; shots are fired in passing and never pause the flight.
> - The page is built (see README.md); sections 5-8 below describe the intent, README.md describes what shipped.

Written 2026-12-13 (Pacific) for Patrick. Status: plan only, nothing built.
Background research and the concept comparison: https://claude.ai/artifact/92wBTL4tpGoT17RLSuhcMF

Goal: a phone-first, offline puzzle game in `fun-stuff/mosaic-mages/` for Patrick's wife, in the style of Pixel Flow and Ants Flow. You tap little coloured wizards, they fly a lap around an enchanted pixel mosaic on little brooms and shoot missiles of their own colour at it, and the puzzle is the order you send them in. No ads, lives, timers or boosters. "Mosaic Mages" is a working title.

Priorities, in order: (1) it feels lovely to tap (missiles, sparkles, sound), (2) every level is provably solvable and fairly graded, (3) plenty of levels with charming wizard-world pictures.

---

## 1. Rules

### 1.1 The board
- **Mosaic**: a grid of cells, 10x10 up to 24x24. Each cell holds one colour or is empty. A level uses 3 to 7 colours.
- **Flight path**: a rectangular loop one cell outside the mosaic on all four sides, drawn as a faint dotted trail. Wizards fly it on brooms.
- **Wizard columns**: 2 to 5 queues of wizards below the mosaic. Only the front wizard of each column can be tapped.
- **Alcoves**: a row of 5 resting places between the mosaic and the columns (4 on the hardest levels).
- Each wizard has one colour and a **mana** number shown above the hat. Total mana of a colour across all wizards equals the number of cells of that colour, exactly.

### 1.2 A turn
1. Tap a front-of-column wizard or a resting wizard. They hop on their broom and join the flight path at the bottom-left corner. The column behind them shuffles forward.
2. They fly one full clockwise lap. At each position on the path they look straight inward along that row or column. The first non-empty cell in that line is the **exposed** cell.
3. If the exposed cell is their colour and they have mana, they fire a missile: the cell is removed and mana drops by 1. They keep firing along the same line while the newly exposed cell is also their colour (a burst), then fly on.
4. At the end of the lap: mana 0 means the wizard vanishes in a puff. Mana left means they land in a free alcove and rest, broom propped beside them. They can be tapped again later.

### 1.3 Winning and losing
- **Win**: the mosaic is empty. Because mana is exact, the last wizard always vanishes on the winning shot.
- **Jam (loss)**: a wizard finishes a lap with mana left and every alcove is taken. A wizard sent from an alcove always has their own alcove to return to, so only column wizards can jam.
- A jam is never final. The screen shows "Jammed" with Undo and Restart. Undo is unlimited and free.
- Sending a resting wizard who cannot hit anything is allowed and wastes nothing but a few seconds.

### 1.4 Things that are deliberately absent
No timer, no move limit, no lives, no reflex mechanics, no randomness during play. The same taps always give the same result.

### 1.5 Tuning switch
The burst rule in 1.2 step 3 is a single constant in the rules module (`BURST = true`). With it off, a wizard fires at most once per path position. Build with it on; the generator and solver work either way, so it can be flipped after playtesting.

---

## 2. Difficulty and level tracks

| Lever | Calm track | Tricky track |
| --- | --- | --- |
| Mosaic size | 10x10 to 18x18 | 16x16 to 24x24 |
| Colours | 3 to 5 | 5 to 7 |
| Columns | 3 to 5 | 2 to 4 |
| Alcoves | 5 | 5, and 4 on the last few |
| Wizard size | Mostly small (mana 3 to 10) | Mixed, some large (up to 30) |
| Cloaked wizards (colour hidden until at the front) | None | From level 6 |
| Random-play win rate (section 4.3) | Above 25% | 1% to 15% |

- First version: **40 Calm levels and 20 Tricky levels**. Tricky unlocks after Calm level 10. Chapters (section 3.1) run in order inside each track. Every level is replayable.
- Calm levels 1 to 3 are the tutorial, taught by constraint and one line of text each: level 1 has one column and two colours, level 2 forces one rest in an alcove, level 3 has two columns.
- Stretch levers, not in the first version: twin wizards who leave together, frozen wizards who thaw when a colour is cleared.

---

## 3. Pictures

### 3.1 Themed chapters
All pictures are our own, drawn to fit the wizard world. Sixty pictures in six chapters of ten. Each chapter has its own background tint and a one-line title card.

| Chapter | Track | Pictures |
| --- | --- | --- |
| The Study | Calm 1 to 10 | potion bottle, candle, spellbook, quill and ink, key, hourglass, scroll, crystal ball, wizard hat, cauldron |
| The Garden | Calm 11 to 20 | toadstool, tulip, frog, snail, butterfly, bee, apple, pumpkin, sunflower, watering can |
| The Feast | Calm 21 to 30 | cupcake, cherry pair, cheese wedge, teapot, honey pot, pie, candy, grapes, bread loaf, layer cake |
| The Menagerie | Calm 31 to 40 | black cat, owl, bat, fox, raven, turtle, snake, spider, unicorn, baby dragon |
| The Night Sky | Tricky 1 to 10 | crescent moon, star, comet, ringed planet, storm cloud, sun, rainbow, shooting stars, aurora, constellation |
| The Castle | Tricky 11 to 20 | tower, banner, shield, crown, gem, sword, treasure chest, great door, stained-glass window, phoenix |

### 3.2 How the pictures are made
- Each picture is a hand-authored pixel grid stored as text rows with a small palette, sized to its level (10x10 early, up to 24x24 late), using 3 to 7 flat colours with a dark outline colour where it helps the shape read.
- Shapes must work for the puzzle as well as the eye: colours should sit in layers from the outside in (outline, body, details), since buried colours are what make a level interesting. Avoid single stray cells of a colour.
- Google's Noto Emoji PNGs (github.com/googlefonts/noto-emoji, Apache 2.0, reachable from a cloud thread) may be downsampled as a starting silhouette for a subject, then redrawn by hand. Credit them in the README if any are used.
- The build thread renders a contact sheet of all pictures at phone size, looks at it, and redraws anything that is not recognisable at a glance. A picture that still does not read is replaced by another subject from the same theme, not shipped.

### 3.3 Colours
Wizards take the exact colour of the cells they clear. Each colour index also gets a rune (circle, triangle, square, star, diamond, moon, drop) shown faintly on the cells and on the wizard's hat, so colour is never the only cue. Runes can be turned off in settings.

---

## 4. Level generator and solver

One rules module (`sim.js`) is shared by the game, the solver, and the Node tools. The generator runs only at build time. It has no drawing code.

### 4.1 Rules simulation
- State: mosaic cells, per-column index, alcove contents (colour, mana), move list.
- `send(state, source)` returns the new state plus an event list (flight steps, shots, rest or vanish, jam). The renderer animates the event list; the logic is already finished.
- One wizard flies at a time. Taps made during a flight are queued (up to 3). This keeps what is shown identical to what was computed.

### 4.2 Generator (solvable by construction)
1. Start from the full mosaic. Repeatedly pick a colour that has exposed cells, simulate a lap with unlimited mana to count the hits, and create a wizard for it. Most wizards get exactly that mana and vanish. Some get extra mana and a planned later re-send, with alcove use tracked so the intended line never needs more than `alcoves - 1`.
2. This yields an ordered list of wizards and a known winning line.
3. Deal the wizards into K columns, keeping solution order inside each column. The level is now solvable with the intended line.
4. Add difficulty by swapping neighbours within columns and merging small same-colour wizards into large ones, re-checking with the solver after each change, until the level lands in the target band.

### 4.3 Solver and grading
- Depth-first search with memoised states and a node budget, trying alcove sends that hit something first. A level ships only if the solver finds a win within budget.
- Grade = win rate of 2,000 random playouts (random legal sends, never an idle alcove send), plus minimum peak alcove use on the solver's line. Levels inside a track are ordered by grade, easiest first.
- The stored level includes one winning move list, used by tests and by the hint.

### 4.4 Hint and jam detection in the game
- **Hint** runs the solver from the current position in small time slices and pulses a wizard that is on a winning line. If there is no win from here, it says so and offers to undo back to the last position that can still be won.
- **Soft jam**: if no resting wizard can hit anything and every front wizard would jam, show the Jammed panel straight away instead of letting her find out by tapping.

---

## 5. Look, feel and sound

- **Layout** (portrait): mosaic and flight path in the top 55%, alcove row under it, wizard columns in the bottom third within thumb reach. Top bar has level name, Undo, Hint, 2x speed, menu. Landscape and desktop simply centre the same layout.
- **Rendering**: one Canvas 2D, sized for the device pixel ratio. No image files; everything is drawn in code.
- **Wizards**: pointed hat, robe, tiny face, staff with a glowing tip, all tinted to their colour. Idle bob in the column holding their broom, a hop onto it when tapped, then a smooth flight with robe and hat tip streaming back, a lean into each corner, and a sparkle trail in their colour. A yawn and "z" when resting.
- **Missiles**: a glowing orb with a short trail, about 120 ms of flight, slight arc. The cell cracks, flashes white, and bursts into 4 to 6 sparkles of its colour.
- **Numbers**: mana ticks down with a small pop. Reaching 0 gives a puff of smoke and a spinning hat that fades.
- **Tension**: the alcove row glows amber at one free place and red at none.
- **Win**: the cleared mosaic re-forms as a restored picture with a sparkle sweep, then drops into the Gallery.
- **Sound** (WebAudio, synthesised, no files): soft "pew" per missile with pitch stepping up through a burst and through a lap, a chime on vanish, a low thud on rest, a short fanfare on win. Mute toggle. Sound starts on the first tap, as iOS requires.
- **Haptics**: `navigator.vibrate` ticks where supported (not on iPhone).
- **Speed**: a lap takes about 1.2 seconds at 1x. The 2x toggle is remembered.

---

## 6. Screens and saving

- **Home**: Calm track, Tricky track, Gallery, Settings. Each track is a scrolling path of level tiles grouped by chapter, showing the picture once solved.
- **Level**, **Win panel** (Next, Replay, Gallery), **Jammed panel** (Undo, Restart).
- **Gallery**: every solved picture at full size, grouped by chapter.
- **Settings**: sound, haptics, runes, speed, reset progress (with a confirm).
- Save in localStorage under `mosaicmages_v1`: solved levels, the current level's move list (so a reload resumes mid-level), settings.

---

## 7. Files and build

Follow the pattern used by the other fun-stuff games: modular sources, a build script, one generated `index.html` that is never hand-edited.

```
mosaic-mages/
  index.html            generated, self-contained, no network requests
  build.sh              concatenates src/ into index.html
  README.md             rules, build, tools, credits
  src/
    00_head.html        markup and CSS
    10_sim.js           rules (shared with Node)
    20_solver.js        solver and grading (shared)
    50_render.js        canvas drawing and animation
    60_audio.js
    70_ui.js            screens, saving, input
    80_levels.js        generated level data
    99_tail.js
  tools/
    pictures/           one text file per picture (rows plus palette)
    contact-sheet.js    renders every picture for review
    gen.js              generator
    gen-levels.js       pictures to graded levels, writes 80_levels.js
    test-sim.js         headless rules and level tests
    test-page.js        Playwright checks
```

- Offline: the page makes no requests after it loads. Check how `tray-table/` stays available offline and do the same; if it has nothing, add a small service worker that caches `index.html`.
- Add a card for the game to the root `index.html`.
- One PR to fun-stuff, merged immediately, as the project rule says.

---

## 8. Tests

- **Rules**: line of sight from all four sides of the flight path, bursts, exact mana, rest and vanish, jam, undo restoring every field.
- **Levels**: every shipped level is won by replaying its stored move list; the solver independently finds a win; total mana matches cell counts; grades rise along each track.
- **Page** (Playwright, 390x844 phone viewport): load, play Calm level 1 through real taps using the stored move list, check the win panel; undo and restart; reload mid-level and resume; no console errors; no network requests beyond the page itself.
- Look at screenshots of a level in play, a jam, the win, and the gallery before opening the PR. Patrick's phone uses WebKit, which the cloud container cannot run, so list "not checked on a real iPhone" in the PR.

---

## 9. Build order

1. `sim.js` and its tests.
2. Solver, generator and grading, proven on a few hand-typed mosaics.
3. Draw the 60 pictures; review the contact sheet and redraw until they read.
4. Generate and order both tracks.
5. Renderer and level screen with full animation and sound, playing real levels.
6. Undo, hint, jam handling, saving.
7. Home, tracks, gallery, settings.
8. Page tests, screenshots, root index card, PR, merge.

Steps 1 to 4 need no browser and should be finished and passing before any drawing code is written.

---

## 10. Left for later

- Daily picture: one level from the date, the same for everyone, scored on fewest undos.
- "Paint it in" mode: the same levels played in reverse, filling a blank canvas.
- Twin and frozen wizards.
- Staggered flights, so two wizards can be in the air at once.
