# Pleasure Casino

A browser casino in three.js. Coins play the slots, slots pay pearls, pearls play pachinko, pachinko pays keys, and keys open doors on the Velvet Floor, where one of 100 guests might be waiting. Everyone you meet moves into the casino hall.

Play it: `node gamba/tools/serve.mjs`, then open http://localhost:8137. There is no build step, but run `node gamba/tools/stamp.mjs` before publishing: it puts a version in the address of every script and style sheet, so browsers never mix old files with new ones. Progress is saved in the browser (`localStorage`, key `pleasure-casino-v1`).

## Economy

The aim: every guest in about 24 hours of play, quickly at first.

- Coins refill at a constant rate, a full purse of 10,000 in two hours, and stop at the cap. Winnings can go above it. At the normal bet a player by hand does not run dry.
- Five-star guests: base rate rises from pull 36 and is certain by pull 50. Four-star: certain by pull 10. From 95 guests on, half of all repeats are swapped for somebody new (`LATE`, `FRESH`).
- Slots: about one paid spin in six or seven comes back as a hold (keep any reels, the rest respin free) or as one or two nudges, offered only when a win is there to find. Their wins are paid one and a half times, and one in ten drops a key. Auto passes on both, so playing by hand pays more: about 88% of coins back against 57%. Three door symbols on the middle reels open the velvet doors, nine doors with two bouncers, never behind the first pick. One of them holds a key. After Hours pays a key when the heat reaches 5.
- Pearls grow with the bet, but not in step (`pearlsAt`), so the biggest bet is only somewhat faster.
- Pachinko by hand: hold, let go when the strength meter is where you want it (`ZONES`, `FILL`). Auto keeps shooting at the slider. In a fever, holding sprays.
- Three lanterns in different spots; with all lit, the next spin of the wheel cup uses the gold wheel (keys on 54.5% of spins, against 4% on the normal one). Red cups, red wedges and lighting lanterns fill the fever tube (`HEAT_FULL`). In a fever balls are free for 10 seconds and every ball in the gate is a key, uncapped. `LIT_LANTERN` in `src/rules/pachinko.js` decides what an already lit lantern does (now: splits the ball).
- Moving the aim from lantern to lantern should beat every fixed power; the simulation prints both.
- A new player's first wheel spin always lands on a key, and someone is always behind the first door. 20 spins and 20 balls earn five diamond keys.
- Repeat visits give hearts and fizz. A full champagne tower becomes a diamond key, which always finds someone new.
- Missions open at three guests: pick a poster, send three guests, wait half an hour of real time. Rules in `missions/README.md`.
- `node gamba/tools/sim.mjs` plays whole guest books with the same rules files and prints the hours to 1, 10, 25, 50, 75, 90 and 100 guests, keys an hour and time spent out of coins. Run it after changing anything in `src/rules/`. `AUTO=1` plays slots the way the Auto button does, `BET=0` bets as high as it can, `HOURS` is the length of a sitting, `SLIP` how shaky the aim is, `Q=1` leaves out the table of fixed powers.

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
