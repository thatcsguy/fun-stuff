# Hanabi with H-Group teammates

You plus three AI teammates (Bob, Cathy, Donald), 4 players, five suits.
The AIs follow the H-Group conventions (https://hanabi.github.io/learning-path,
CC BY-SA 4.0) up to the chosen **table level** and nothing beyond it. Level 1 is
the beginner's guide. Levels are built in stages (plan:
`/mnt/project-files/hanabi/levels-plan.md`); `H.LEVELS.MAX` in `src/25_levels.js`
is the highest selectable level. Rules the guide leaves open are labelled
house rules (H1 to H6) in the code and in the game log.

- Edit `src/`, then run `./build.sh` to rebuild `index.html`. Never hand-edit `index.html`.
- `src/25_levels.js` is the convention registry: every convention has a level and
  a guide link, and engine code asks `H.on(st, id)`, never the level number.
- `src/10`–`60` are pure logic and run in Node unchanged (`tools/load.js`).
  One shared `interpretClue` writes every note: the AIs pick clues by simulating it,
  and the coach and review explain with it.

Tests (run from `hanabi/`):

- Review: every turn lists all valid moves in the engine's order (`H.rankedMoves`), marking its pick and the move made.
  A required move (Finesse, Prompt, a chop that must be saved now) leaves only itself on the list (`list.must`), so no listed move is ever graded a slip.
  During play, "Show valid moves" (V, at any coach setting, Off included) shows the same list for your seat and counts as a hint.
- Looking back: in a live game, clicking a game log entry (or the arrow keys once open) shows the table just before that move,
  with only what you knew then (your cards face down with that moment's notes, coach aids as set), whose turn it was and the move marked.
  The AIs wait while it is open; Esc, the background or "Back to live game" returns.
- `node tools/golden.js` — level 1 lock: the move lists of 500 seeded level-1 games must never change.
- `node tools/test_scenarios.js` — guide scenarios: `scenarios/guide.js` (beginner, level 1) and
  `scenarios/level-N.js`. Each runs at its level and every higher built level; also checks every
  built convention has a scenario. Positions can set `draws` (the next cards drawn), and checks
  include notes, known trash, 1s play order, Sarcastic Discard marks and Chop Moved cards
  (`chopMoved` / `notChopMoved`; card tokens `tok^` = Chop Moved, `tok+` = drawn during the game).
- Level 4 adds the Chop Moved state (`note.cm`): chop and Finesse Position skip those cards.
  Level 5 adds hidden, layered and queued finesses and the Urgency re-read (`H.revealLines` explains them in the log).
- `node tools/selfplay.js 2000 1 --level N` — four AIs; checks soundness (no unexplained strikes, no lost saves, no early-game discards) and counts convention use.
- `node tools/test_human.js 200` — AIs with a random / sloppy human; no crashes or stalls.
- `node tools/test_ui.js 3 --shots` — Playwright: whole games by clicks, end screen, review, history, phone width.

**When Patrick pastes a game export, always run the engine on it** with `tools/replay_export.js`
(plain Node, no install). Save the pasted text to a file (or pipe it on stdin with `-`); it reads the
replay line at the end. Seats 0 Alice, 1 Bob, 2 Cathy, 3 Donald.

- `node tools/replay_export.js game.txt` — one line per turn; `!` marks a move the engine (as it is now) would not pick.
- `node tools/replay_export.js game.txt --turn 54` — the position before turn 54 with notes, the engine's pick and every valid move with its reason.
- `node tools/replay_export.js game.txt --turn 54 --probe c35 --playout` — the engine's verdict on a move
  (`c<seat><rank|colour>` = clue, `p<slot>` / `d<slot>` = play / discard a slot of the player to move),
  then the engine plays every seat to the end and compares the score.
- `--clues N` lists every clue at turn N with its verdict and problems; `--export` rebuilds the full export
  with the current engine; `--level L` overrides the level; `--seed S --start P --level L --moves "..."` instead of a file.
- A LIVE export hides Patrick's own cards, but the tool deals from the seed and sees them: never reveal them unless he asks.

`src/65_export.js` (`H.exportGame`) writes a whole game as text for the "Copy game for Claude" buttons (More menu, end screen, review). In a live game the human's unseen cards are `#n` and named only in the SPOILERS block.

URL flags: `?level=N`, `?seed=N`, `?coach=0|1|2`, `?auto=1` (a bot plays your seat), `?fast=1`.
