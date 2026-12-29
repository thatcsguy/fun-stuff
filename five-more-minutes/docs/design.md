# Five More Minutes: design and contract

An endless runner in portrait. A small boy at a theme park has been told it is time to go home. He wants five more minutes, so he runs, and his mum and dad run after him. Nobody is a villain; it is warm and funny. Look: hand-inked rubber-hose cartoon on early two-colour film, cut from painted card and stood up in real depth (from Theo's story in the scrapped `just-a-moment`).

All designs are our own: nothing may resemble an existing cartoon, film, mascot or game.

## The one idea
The film can only print two dyes, a different pair in each ride. **The boy's big rainbow lollipop is the one thing in the park in full colour**, and so is whatever he wants most: the power-ups. Everything else, tickets included, is two-colour.

## Cast
- **The boy.** About 7, round and solid, short legs, chubby cheeks, cowlick, striped T-shirt stretched over his belly, shorts, one sock down, a balloon-animal tied round his wrist or similar small touches. He carries a rainbow lollipop as big as his head, held up like a torch, so it reads from behind. Not a scout, no sash, no cap, no badges.
- **Mum and Dad.** Out of breath, loaded with the day: bags, a folding stroller, a giant stuffed prize, a camera, a jacket he refused to wear. Loving and exasperated, never angry.
- **Peas.** Theo's round green stagehands are the park's staff: caps, moustaches, bow ties, arms that hold everything up.

## Play
Three lanes. Swipe or arrows/WASD: left, right, jump, roll. Double tap or Space: bumper car (takes one crash).
- Clip something sideways: stumble, and the parents are right behind for 6 s. Stumble again in that time, or run straight into something: scooped up, over Dad's shoulder, still reaching. "Okay. NOW it's time to go."
- **Score is time stolen**, shown as `+12:34`. It ticks with distance; each ticket adds a second; it is never decreased.
- Power-ups: **magnet** (tickets fly to you), **cotton candy** (sugar rush: fast, plough through anything), **balloons** (float above it all along a trail of tickets), **bumper car** (one more in the pocket), **double** (score x2).
- About 60 s in each ride, then through a gate into the next. First lap in this order: midway, tunnel of love, funhouse, big top, ghost ride, roller coaster. Then shuffled, faster, for ever.
- Best score and settings live in localStorage. No unlocks, no shop, no network.

## Space
Metres. `x` right, `y` up, `s` forward along the run. Lanes are at x = -2.2, 0, 2.2 (`LANE` 2.2). The path is 7.4 wide (x -3.7..3.7). The boy is 1.25 m tall. The camera is about 5.5 m behind and 3.6 m up, looking forward and a little down, in a 9:16 frame: things beside the path are seen at a glancing angle, so what matters is what stands at x -4..-9 and 4..9 facing the camera, arches over the path, and the sky. Cels face the camera (back toward -s) unless turned. The world bends (hills, curves) in the vertex shader only; the rules are flat.

## Obstacles: the engine owns the collision, a ride owns the look
| kind | shape (metres) | how you pass |
|---|---|---|
| `hop` | 1 lane wide (2.0), 0 to 0.8 high, 0.5 deep | jump, or another lane |
| `duck` | 1 lane, solid from 1.0 to 3.4, 0.5 deep | roll, or another lane |
| `bar` | 1 lane, solid from 0.8 to 1.2 only | jump or roll |
| `wall` | 1 lane, 0 to 3.4, 0.6 deep | another lane |
| `block` | 1 lane, 0 to 2.4 high, `len` 8 to 24 long, `ramp` true or false (4 m ramp in front) | run up the ramp and along the top, or another lane |
| `mover` | like block, no ramp, len 6 to 10, rolls toward you at `v` m/s | another lane, or be on top of a block |
| `sweep` | 1.0 wide, 0 to 0.8 high, crosses all lanes and back | time it, or jump |
| `slam` | 1 lane, comes down on a marked spot, on the beat | another lane, or time it |
| `pit` | missing floor, 1 or 3 lanes wide, 3.5 long | jump |
A shape must read at a glance at 20 m/s: silhouettes say what to do. Low things are striped at the top, high things hang from above, walls are tall and solid.

## Files
No build step: ES modules, Three.js r188 in `lib/`. Art is drawn by code (`js/ink.js`, `js/letters.js`, from Theo) and baked to WebP by `tools/bake.mjs`.
Baked size: at most 10 million pixels for each ride, 14 million for the cast. Phones have to hold two rides at once.
