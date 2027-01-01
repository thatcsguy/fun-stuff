# Pleasure Casino

A browser casino in three.js. The slots and pachinko are free to play and both pay keys, and keys open doors on the Velvet Floor, where one of 100 guests might be waiting. Everyone you meet moves into the casino hall.

Play it: `node gamba/tools/serve.mjs`, then open http://localhost:8137. There is no build step, but run `node gamba/tools/stamp.mjs` before publishing: it puts a version in the address of every script and style sheet, so browsers never mix old files with new ones. Progress is saved in the browser (`localStorage`, key `pleasure-casino-v1`).

## Economy

Keys are the only thing worth having. Both machines are free, with no coins, pearls, bets or refills, and everything they pay is a key or gold on its way to one: every 100 gold is cast into a key (`DUST` in `src/state.js`; the code calls gold `dust`, because `st.gold` has always been the diamond keys).

The aim: every guest in about 13 to 19 hours of play, quickly at first, at 15 to 20% more keys an hour than when the machines cost coins and pearls:

| Pace (`PACE` in the simulation) | Keys an hour before | Now | Hours to 100 guests before | Now |
|---|---|---|---|---|
| `calm` | 59 | 75 | 23 | 18 |
| `brisk` | 87 | 102 | 15.5 | 13 |
| `fast` (Fast on, by hand) | 107 | 127 | 13 | 10.5 |
| `auto` | 67 | 87 | 20 | 15.5 |
| `autofast` | 74 | 104 | 18 | 13 |

Nothing but time limits the machines now, so a change that makes spins or shots quicker raises the key rate by as much. That is why Auto waits between spins even on Fast, and why Auto at pachinko shoots at the pace of a hand (`AUTO_RATE`).

- Saves from before are converted once, on loading (`trade` in `src/state.js`): pearls at 13 keys a hundred, and up to 10 keys for the coins.
- Five-star guests: base rate rises from pull 36 and is certain by pull 50. Four-star: certain by pull 10. From 95 guests on, half of all repeats are swapped for somebody new (`LATE`, `FRESH`).
- Slots: about one spin in six or seven comes back as a hold (keep any reels, the rest respin free) or as one or two nudges, offered only when a win is there to find. Their wins are paid one and a half times, and three in ten drop a key. Auto passes on both, so playing by hand pays more: about 16 keys in 100 spins against 8.5. Five sevens pay the jackpot in keys. Three door symbols on the middle reels open the velvet doors, nine doors with two bouncers, never behind the first pick. One of them holds a key. After Hours pays a key when the heat reaches 5.
- Pachinko by hand: hold, let go when the strength meter is where you want it (`ZONES`, `FILL`). Auto keeps shooting at the slider. In a fever, holding sprays. The best single strength for Auto is about 0.83.
- Three lanterns in different spots; with all lit, the next ball in the wheel cup wins the gold wheel. It spins five times in a row (`GOLD_SPINS`) and every prize is paid: 8.4% of spins are keys, so about one gold wheel in three brings at least one, and gold or fever comes from the rest. The normal wheel spins once, with keys on 1.5%. The button or a tap hurries the gold wheel along. Prizes are drawn when the ball drops and crossed off in the save one by one, so leaving halfway loses nothing. Red cups, red wedges and lighting lanterns fill the fever tube (`HEAT_FULL`). In a fever holding the button sprays balls for 10 seconds and every ball in the gate is a key, uncapped. On Auto the fever waits for the player, so a machine left alone stops there. `LIT_LANTERN` in `src/rules/pachinko.js` decides what an already lit lantern does (now: splits the ball).
- Pachinko physics (`src/rules/pachinko.js`, 300 steps a second): balls are solid spheres with spin, each contact is one impulse for the bounce and one for the grip (`STUFF` holds both for every material), and windmills have a weight of their own. `SHOT` is how hard the plunger throws. Any change there moves where shots land, so check `ZONES` and the key rate with the simulation afterwards.
- Pachinko feel (`src/pachiview.js`, `pachi` in `src/games.js`): `spark`, `ring`, `jolt`, `swing` and `sink` are the effects, and `pachi.close` slows time when a ball is about to reach the last dark lantern, or the cup with gold waiting.
- Moving the aim from lantern to lantern should beat every fixed power; the simulation prints both.
- A new player's first wheel spin always lands on a key, and someone is always behind the first door. 20 spins and 20 balls earn five diamond keys.
- Repeat visits give hearts and fizz. A full champagne tower becomes a diamond key, which always finds someone new.
- Missions open at three guests: pick a poster, send three guests, wait half an hour of real time. Rules in `missions/README.md`.
- `node gamba/tools/sim.mjs` plays whole guest books with the same rules files and prints the hours to 1, 10, 25, 50, 75, 90 and 100 guests, and keys an hour, for each machine alone and for a mix. Run it after changing anything in `src/rules/`. `PACE` picks how fast and by which buttons (see the table), `MIX` the share of time at the slots, `HOURS` is the length of a sitting, `SLIP` how shaky the aim is, `Q=1` leaves out the table of fixed powers.

## Files

- `src/rules/`: slot, pachinko, gacha and mission rules, no drawing.
- `src/missions.js`: the board, the crew picker, the claim screen and gifts. `missions/`: their texts, one line each.
- `src/clicks.js`, `clicks/`: what happens when the guest at your side is clicked.
- `src/admin.js`: test mode at `?admin`, with a save of its own. Kept out of the repo on purpose (`.gitignore`); the game runs without it.
- `src/`: `main` (camera, rooms, input), `hall`, `slotview`, `pachiview`, `velvet` (doors and reveals), `games` (flow of each machine), `ui`, `audio` (all sound is synthesised), `state` (save).
- `src/sync.js`, `sync/`: optional progress on more than one device. See `sync/README.md`.
- `data/roster.txt`: the guests, one per line. `node tools/build-roster.mjs` turns it into `src/roster.js`.
- `data/picks.json`, `data/ui-picks.json`: which generated image was chosen for what.

## Art pipeline

Images come from Z Image Turbo in a local ComfyUI.

1. `node tools/jobs.mjs jobs.json` writes the prompts (`uiart.mjs` for signs, symbols and icons; `redo.mjs` for more takes of one guest, `missionart.mjs` for posters and gifts).
2. `COMFY=http://127.0.0.1:8190 node tools/gen.mjs jobs.json raw/` generates them, skipping finished ones.
3. Choose takes in the picks files.
4. `python tools/art.py chars raw/` (or `ui raw/`) cuts them out and writes `assets/`. Needs numpy, scipy and Pillow.
