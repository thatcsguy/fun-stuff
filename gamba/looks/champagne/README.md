# Champagne: the new look for every menu

The look of every menu. `champagne.css` loads after `style.css` and restyles the same markup; the menu icons come from `icons.js`. Keep the Google Fonts link in `index.html`: the machines draw Limelight and Josefin Sans on their canvases.

New layout rules go in `style.css`. Anything about color, type, borders or buttons goes in `champagne.css`. If a new rule in `style.css` uses an id or `!important`, check it here as well.

## Files

| File | What |
|---|---|
| `champagne.css` | The whole look. Values at the top, then parts, then one section per area |
| `icons.js` | Menu icons, Phosphor fill (MIT, `ICONS-LICENSE.txt`). Icons used inside buttons are `--i-*` values in the CSS |
| `fonts/` | Marcellus, Alegreya Sans, Gilda Display for digits only (all SIL Open Font License, `OFL.txt`) |

## Rules for anything new

1. The picture leads. Panels sit beside a character or machine, never over a face.
2. One ivory button per screen, on the main action. Everything else is dark glass.
3. No boxes around single things. Group with space and 1px champagne lines.
4. Marcellus (`--deco`) for names, titles, main buttons and big numbers. Alegreya Sans (`--b`) for the rest.
5. Selected means filled ivory with dark text.
6. The red dot only means something is waiting.
7. Square panels and tiles (2 to 3px corners), fully round buttons, nothing in between.
8. Motion: `var(--ease)`, .5s for panels, .2s for hover, .1s for press. Reduced motion is handled at the end of the file.

## Which class gives which part

| Part | Use |
|---|---|
| Large ivory button with socket | `.go.rose`; set its picture with `--sock:var(--i-...)`. Without `.rose` it is the glass version |
| Ivory button / glass button | `.btn` or `.btn.rose` / `.btn.quiet` or `.ghost` |
| A choice beside a main one on the claim screen | `.acts .btn.rose` comes out as glass |
| Tabs, switches | `.tabs`, `.tog`, `.tog.on`, `.dot` |
| Thin bar with diamond | `.lb` (love, pink), `.pg`, `.bar.wide` (gold) |
| Guest card, portrait, suit | `.card` (`.s5 .no .max .gilt .in .busy`), `.face`, `.su` |
| Reward | `.lot`, `.item`, `.loot > div` |
| Strip under a machine | `.plate`, `.step`, `.dial`, `.itm` |
| Page / dialog | `ui.sheet(..., { page: true })` / plain `ui.sheet(...)` |
| Note, trait | `.note` (`.hot`), `.trait` |
| Dangerous confirm | `.confirm` followed by `.row`: the safe answer is ivory, the other one red outline |

## Screen by screen

| Screen | What changed |
|---|---|
| Title | Neon stays, ivory "Come in" |
| Floor | Names with a diamond instead of plaques; money as icon and number; tower as a small flute with its percent |
| Menu | Panel from the right (from the bottom on phones), guest on top, Missions large, tiles fill ivory on hover |
| Slots, pachinko | Glass strips, ivory Spin and Shoot, hold and nudge keys as glass, ivory when held |
| Velvet Floor, results | "Open ten" is the ivory one, keys sit in the sockets; cards dealt upward |
| Velvet doors | Same doors, quieter frame and type |
| Reveal, guest page | No box behind the text; the date is the ivory button, the double date glass |
| Guest book | No frame; cards have a name over a fade, five stars a double hairline |
| Achievements | Rows: step diamonds, goal, bar, rewards, glass Claim. "Claim all" is ivory |
| Your Pockets | Stamp card as one ivory strip, groups under hairlines, chosen look filled ivory |
| Missions | Posters as dark picture cards, big gold chance, claim screen without a box |
| Dates | Words on a fade with the name above a line, choices as glass pills |
| Settings, odds, help | Page or plum dialog with a double hairline |

## What was checked

In a copy of the game in test mode, in Chrome: all screens above at 1440 x 810 and 390 x 844, several also at 1280 x 720, 1024 x 768 and 1920 x 1080. Only 30 guests' small pictures and 8 large ones were in that copy, so some faces in the pictures repeat. 3D ran without a graphics card, so frame rate was not measured.

Still to check on the real machine: frame rate with the blur behind the menu and dialogs (`backdrop-filter`, two rules; remove them if it stutters), Firefox and Safari, a fever, After Hours, a real reveal from the door, and a double date.

## In the game since 2026-12-31

Changes made after seeing every screen are at the end of `champagne.css`. Three things live in the code:

- `src/stage.js`: while the menu or a dialog is open, the 3D picture holds after .6 seconds, so the blur is not redrawn every frame.
- `src/topbar.js`: on touch screens the `:hover` rules are removed at start, because phones leave the last tapped button lit.
- `src/topbar.js`: the closing menu stays in the page for .48 seconds, long enough to slide out.

Checked in Chrome (1440x810 and 390x664) and in Firefox on desktop (six screens). Not checked in Safari or on a real phone.
