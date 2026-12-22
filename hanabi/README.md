# Hanabi with H-Group teammates

You plus three AI teammates (Bob, Cathy, Donald), 4 players, five suits.
The AIs follow the H-Group conventions (https://hanabi.github.io/learning-path,
CC BY-SA 4.0) up to the chosen **table level** and nothing beyond it. Level 1 is
the beginner's guide. Levels are built in stages (plan:
`/mnt/project-files/hanabi/levels-plan.md`); `H.LEVELS.MAX` in `src/25_levels.js`
is the highest selectable level. Rules the guide leaves open are labelled
house rules (H1 to H6) in the code and in the game log.

- Edit `src/`, then run `./build.sh` to rebuild `index.html`. Never hand-edit `index.html`.
- The game ends at once when the score reaches the most still possible (`H.maxScore` in `src/10_rules.js`: a suit stops below the first
  unplayed card whose copies are all discarded), with `endReason` `'max'`. `H.endText` words every ending for the end screen, export and
  tools. Games saved before this rule (2026-12-22) may hold moves past that point: loading, review, export and the tools drop them.
- `src/25_levels.js` is the convention registry: every convention has a level and
  a guide link, and engine code asks `H.on(st, id)`, never the level number.
- `src/10`–`60` are pure logic and run in Node unchanged (`tools/load.js`).
  One shared `interpretClue` writes every note: the AIs pick clues by simulating it,
  and the coach and review explain with it.
- Look (`src/00_head.html`): flat neutral panels, so the five suits are the only strong colours; gold = whose turn, the primary
  button and the clued marker, cyan = Finesse and focus. Cards size themselves to their seat (`--cmax` is the cap, set per screen
  height). `openModal` takes `.mh` (header), `.mb` (the only part that scrolls) and optionally `.mf` (footer). On desktop the page
  itself should not scroll during play. The clued marker (dark, gold, dark band plus corner badge) must stay readable on yellow.

Tests (run from `hanabi/`):

**`node tools/check.js` runs every check below and prints one line each** (about 3 minutes; `--quick` for a fast loop while fixing).

### Definition of done (every Hanabi engine change, before merging)

1. `node tools/check.js` passes (full run, not `--quick`).
2. A new convention has two-sided scenarios for EVERY example diagram on its guide page (not only the challenge
   questions): real cards for every card the clue touches, and `giver: 'bad'` where the guide calls the clue a mistake.
   It also gets a usage floor in `src/25_levels.js` (`use` + `floor`), or `noFloor` / `gap` with the reason.
3. A new group in the refused-clue audit is fixed, or justified in `tools/audit_allow.js` with a reason and a ceiling.
4. A bug fix adds the failing position as a scenario and says (in the scenario comment and the PR) which check
   should have caught it. If none could have, the fix extends a check.
5. The thread's final reply lists anything it added to Known gaps.
6. A game Patrick pastes and discusses is saved in `tools/exports/` with the agreed grade (see below).

### Known gaps (the engine knowingly differs from the guide)

- **Chop Moves only for cards that need saving** (level 4). The guide also allows a Trash Chop Move to keep a
  one-away-from-playable card "if the game is going well"; the bots and the giver check do not. Audit group allowlisted.
- **After an Urgency re-read** (level 5), other cards the first reading touched keep exclusions it made (e.g. "not r2"
  on the second 2 of an Ambiguous Self-Finesse). Scenario `l5-bob-is-lazy` uses a blue 2 there for that reason.
- **House rule H4 edge** (no chop, no clue tokens, a prompted clued card discarded): the rerouted reading can leave one
  wrong note (self-play level 5 seed 2349, 1 game in 3000, no misplay).
- Open debatable items from the 2026-12-19 audit still await Patrick's picks (see project memory).

### The checks

- Review: every turn lists all valid moves in the engine's order (`H.rankedMoves`), marking its pick and the move made.
  A required move (Finesse, Prompt, a chop that must be saved now) leaves only itself on the list (`list.must`), so no listed move is ever graded a slip.
  During play, "Show valid moves" (V, at any coach setting, Off included) shows the same list for your seat and counts as a hint.
- Complex clues in the review (`H.complexClue` in `src/50_explain.js`): a clue that was more than a plain Play Clue (Delayed included),
  Save Clue or 5 Stall gets a small ◆ and its name in the turn list, and one line plus a guide link in the turn detail. Shown at every coach
  setting, review only (not in Looking back). Any new clue name is marked by default; `node tools/test_complex.js` checks the marks.
- Looking back: in a live game, clicking a game log entry (or the arrow keys once open) shows the table just before that move,
  with only what you knew then (your cards face down with that moment's notes, coach aids as set), whose turn it was and the move marked.
  The AIs wait while it is open; Esc, the background or "Back to live game" returns.
- Spoken clues (`src/81_voice.js`, Web Speech API): each clue says only its number or colour, at every coach setting. Silent while
  looking back or reviewing and when moves are replayed; a new clue cuts off the last. Settings `vol` and `mute` in localStorage.
- Last level played: every game you start (New game, replay, a resumed game, `?level=N`) saves its level in `settings.level`, and the
  New game picker opens on it. Coach, speed, volume and mute are kept the same way.
- Sound effects (`src/82_sounds.js`, Web Audio): discard, correct play, strike and end of game, for every seat. Same volume, mute and
  silences as the spoken clues; the end sound waits for the last card's sound. The mp3s are in `sounds/` (sources in `sounds/SOURCES.md`)
  and `build.sh` embeds them, so the page stays one file.
- `node tools/golden.js` — level 1 lock: the move lists of 500 seeded level-1 games must never change.
  Re-recorded 2026-12-22 for the maximum-score ending: every game was checked to be the old one with only its tail cut, same score.
- `node tools/test_end.js` — how games end: the maximum-score rule in set positions and bot games, and that review, export and replay line agree.
- `node tools/test_scenarios.js` — guide scenarios: `scenarios/guide.js` (beginner, level 1) and
  `scenarios/level-N.js`. Each runs at its level and every higher built level; also checks every
  built convention has a scenario. Positions can set `draws` (the next cards drawn), and checks
  include notes, known trash, 1s play order, Sarcastic Discard marks and Chop Moved cards
  (`chopMoved` / `notChopMoved`; card tokens `tok^` = Chop Moved, `tok+` = drawn during the game).
- Level 4 adds the Chop Moved state (`note.cm`): chop and Finesse Position skip those cards.
  Level 5 adds hidden, layered and queued finesses and the Urgency re-read (`H.revealLines` explains them in the log).
- `node tools/selfplay.js 2000 1 --level N` — four AIs; checks soundness (no unexplained strikes, no lost saves, no early-game discards) and counts convention use.
- `node tools/test_human.js 200` — AIs with a random / sloppy human; no crashes or stalls, and (level 3 up) no AI writes off
  as trash a card it can prove is good. A Fix Clue never means such a card (`surelyGood` in `src/30_conventions.js`); the check
  is `provenGood` in `tools/selfplay.js`, which self-play runs too.
- Giver side of every scenario clue (in `test_scenarios.js`): the clue a scenario gives is checked from the giver's
  side too: legal, on the giver's valid moves list, and not graded a slip; or refused if `giver: 'bad'`
  (`giver: {skip: 'reason'}` to opt out). The builder makes touched and clued filler cards real, useful,
  unduplicated cards and pins them to the expected notes; write the real card where that is not enough.
- `node tools/audit_rejects.js [--games N] [--levels 1-5] [--human] [-v]` — the refused-clue audit: every clue the
  engine refuses that touches only good cards is played forward two rounds; the ones that play out cleanly are grouped
  by refusal reason. Each group must be in `tools/audit_allow.js` (verdict + ceiling). `-v` prints an example and a
  `replay_export.js` command for each group. `--human` audits games with a sloppy human at seat 0.
- Usage floors: `node tools/selfplay.js 300 1 --level N --floors` fails when a convention is used less than its
  `floor` per 1000 games (`use` = label pattern: `clue:<name>`, `rule:<decision rule>`, `info:<reading flag>`).
- `node tools/test_exports.js` — Patrick's saved game exports in `tools/exports/*.txt` (replay line + note +
  `GRADE turn N: <grades>` lines for the turns discussed) must replay without errors and keep the agreed grades.
  `REASON turn N: <text>` / `NOREASON turn N: <text>` also pin what a slip's explanation must or must not say.
  When Patrick pastes a game and a thread settles a question about it, save the note, the `Alice is the human.` line
  if the human is not Alice, the agreed `GRADE` lines and the replay line there.
- Review grade **engine unsure** (`H.playsOutCleanly` in `src/60_review.js`): a human clue graded a slip only because
  the engine refuses it, which plays out cleanly two rounds forward (no misplay, no touched card lost, a touched card
  played, score at least the engine pick's), is shown as "Engine unsure" and not counted as a slip. Refusals that are
  right by principle (own clued card might be it, Minimum Clue Value, stomps, missed saves) never become unsure.
- Level 5 Ambiguous Finesse: `evalClue` plays a clue forward one round when it is refused only for who-plays-what
  reasons; the clue is legal when the Urgency Principle sorts it out (`ev.ambiguous`).
- `replay_export.js --seed S --level L --selfplay` replays the bots' own game for a seed (what self-play and the audit play).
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
