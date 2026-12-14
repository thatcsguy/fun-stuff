# Hanabi with beginner's-guide teammates

You plus three AI teammates (Bob, Cathy, Donald), 4 players, five suits.
The AIs follow the H-Group beginner's guide (https://hanabi.github.io/beginner,
CC BY-SA 4.0) and nothing beyond it. Rules the guide leaves open are labelled
house rules (H1 to H6) in the code and in the game log.

- Edit `src/`, then run `./build.sh` to rebuild `index.html`. Never hand-edit `index.html`.
- `src/10`–`60` are pure logic and run in Node unchanged (`tools/load.js`).
  One shared `interpretClue` writes every note: the AIs pick clues by simulating it,
  and the coach and review explain with it.

Tests (run from `hanabi/`):

- `node tools/test_scenarios.js` — the guide's 47 challenge questions plus examples (56 positions).
- `node tools/selfplay.js 2000 1` — four AIs; checks soundness (no unexplained strikes, no lost saves, no early-game discards).
- `node tools/test_human.js 200` — AIs with a random / sloppy human; no crashes or stalls.
- `node tools/test_ui.js 3 --shots` — Playwright: whole games by clicks, end screen, review, history, phone width.

URL flags: `?seed=N`, `?coach=0|1|2`, `?auto=1` (a bot plays your seat), `?fast=1`.
