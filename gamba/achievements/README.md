# Achievements, items, looks and the inventory page

The game reads the three text files. The rules are in `src/rules/achievements.js`, the pages in `src/pockets.js` and the colors and shapes in `src/looks.js`. Lines starting with `#` are comments and `|` separates fields.

| File | What it holds |
|---|---|
| `achievements.txt` | 120 achievements: counter, target, reward, title, whether it is hidden |
| `items.txt` | The five usable items |
| `looks.txt` | 17 neon colors and 17 click effects, including the two defaults |

**Removing something:** delete an item's line in `items.txt` and swap its `reward` entries for something else. Delete a look's line and its `neon:` or `click:` reward. Nothing else depends on them. Skip unknown reward kinds instead of failing.

## Saving

Counters are kept in `st.stats`, and stamps are counted from `st.stats.days`. The rest is in `ach`, `items`, `looks` and `stamps`; see `fresh()` in the rules file. The list below is the original plan.

Add to the save, and merge each one with its defaults in `load()` the way `stats` and `mis` are, or old saves will miss new fields:

- `ach`: `{ n: {counter: number}, got: {id: time}, claimed: {id: 1}, wins: {guestId: missions won}, kinds: {missionId: 1}, stars: {guestId: 1}, foil: {guestId: 1} }`
- `items`: `{ comp, espresso, car, shot, pass }`, plus `passOn: false`
- `looks`: `{ neon: [], click: [], title: [], on: { neon: 'rose', click: 'default', title: '' } }`
- `stamps`: `{ n, last, days, full }`

## How achievements work

- An achievement is done when its counter reaches its target. It stays done.
- Rewards are **claimed by hand** on the achievements page, one at a time or with "Claim all". The menu dot shows while anything is waiting.
- Finishing one shows a small toast with its name. Hold toasts during big wins, fevers, door scenes and dates, and show them afterwards. Several at once become one toast.
- **First load with an older save:** credit everything below without toasts, then show one line: "You've already earned 23 achievements. Go and claim them."
- Reward kinds: `coins`, `pearls`, `fizz`, `gold` (diamond keys); `gift:n` is n random gifts from the gift bag's types; `comp`, `espresso`, `car`, `shot`, `pass` are items; `neon:id` and `click:id` unlock looks. A filled `title` field also unlocks that title.
- Claimed coins may go over 10,000, like winnings do. Pay fizz through `give('fizz', n)` so a full tower still pops.
- Show tiers of the same thing together: one row per family, with the next target and a progress bar.

### Hidden ones

- `hide` = `secret`: show as "???" with the line "You'll know it when you've done it." These are in the total.
- `hide` = a guest's id: **don't show it at all, and leave it out of the total, until the player has met that guest.** If it is earned somehow before then, it appears once they are met. This keeps guests a surprise.
- No visible achievement names a guest.

## Counters

**From the save already, so progress so far counts:**

| Counter | Read from |
|---|---|
| `warmup` | spins plus balls, each counted up to 20: the present of five diamond keys for newcomers |
| `spins` `balls` `fevers` `pulls` `five` | `st.stats`. Spins include After Hours spins and balls include fever balls, as today |
| `doors` | `st.stats.doors`. It was added partway, so early bonuses are missing |
| `guests` | number of ids in `st.owned` |
| `fiveMet`, `suitH` `suitS` `suitD` `suitC` | ids in `st.owned`, by stars and suit |
| `copiesMax` | highest number in `st.owned` |
| `dates` | ids in `st.dates` that don't start with `duo-`, each counted once |
| `duos` | ids in `st.dates` that start with `duo-` |
| `jobs` `jobsWon` | `st.mis.done`, `st.mis.won` |
| `favorites` | ids in `st.mis.favoriteGiven` |
| `lovedFound` | guests with a `loved` in `st.mis.seen` |
| `achieved` | achievements done, not counting `meta1` to `meta3` |

**New, starting from zero** (the save never kept these). If one was added to the game in the meantime, use that instead.

| Counter | Goes up when |
|---|---|
| `holdWins` `nudgeWins` | the spin after a hold, or the finished nudges, paid anything |
| `after` | After Hours starts |
| `megaWins` | one spin pays 25 times the bet or more, jackpots and free spins included |
| `jackpots` | `res.jackpot` |
| `doorsDeep` | best so far: doors opened in one velvet door bonus, not counting the bouncer who ends it (`picks - 1`) |
| `bounced` | a bouncer ends a velvet door bonus |
| `dryBest` | longest run of paid spins that gave nothing at all, after any hold or nudge. Keep the current run too |
| `goldWheels` | the `wheel` event with gold true |
| `tenWedge` | the gold wheel lands on 10 keys |
| `splits` | the `lantern` event with `split` |
| `lidHits` | the `lid` event |
| `feverBest` | most keys from one fever (`caught` when the gate closes) |
| `diamonds` | a door is opened with a diamond key |
| `pityBest` | highest number of doors opened without a five-star, counted after each door |
| `quickFive` | 1 when a five-star comes within 5 doors of the last one. Ignore diamond keys and Invitations |
| `moons` `invites` | `moon` or `invitation` is won |
| `missionKinds` | different mission ids won, out of 9. For Leontine count where they ended up |
| `starsWon` | different five-stars who were on a winning crew |
| `bails` | a successful bail |
| `failed95` | 1 when a mission shown at 95% is lost |
| `won15` | 1 when a mission shown at 15% or less is won by its own roll, not by folding, insurance or blame |
| `fiveSongs` | 1 when the haul is taken after five songs |
| `tabFull` | 1 when the tab is collected at its maximum |
| `debtsPaid` | a won haul goes to Silas's debt |
| `insured` | Ophelia's insurance is used |
| `detours` | a mission with Leontine's detour finishes |
| `giftsGiven` | any gift is given, favorites included |
| `foils` | a gold-foil card is earned |
| `pokes` `cheeky` | the guest is clicked; hips or chest also counts for `cheeky` |
| `pokeStreak` | best run of clicks on one guest with under 3 seconds between them |
| `relived` | a date is watched again |
| `itemsUsed` `neonChanged` | an item is used; a different neon color is picked |
| `days` | see the stamp card |
| `brokeOnce` | 1 when coins are under 25 with no pearls and no keys, no ball on the board and no spin running |
| `niceOnce` | 1 when pearls stand at exactly 69 with no ball on the board |
| `idleBest` | longest time in minutes on the casino floor with no sheet open, tab visible and nothing played |

## Items

Used from the inventory page, and offered where they help. Always ask once before using one, except Espresso. Never spend an item if it would do nothing.

| Item | Exactly what it does | Can't be used when | Also offered |
|---|---|---|---|
| House Comp | `coins` becomes 10,000 | coins are already 10,000 or more. Over 5,000, say how many coins it will add | on the "out of coins" sheet |
| Espresso | removes one guest's `m.rest` entry | the guest is out or arrested. It doesn't replace bail | on resting guests when picking a crew |
| Getaway Car | sets `m.out.end` to now. Odds and results were fixed when the crew left, so nothing else changes. The crew still rests afterwards | nobody is out, or they are already back | on the "crew is out" screen |
| Fever Shot | fills the tube with `heat(HEAT_FULL)`, which starts the normal fever | a fever is running or about to start. It works best on an empty tube, so say that if the tube is over half full | beside the red tube |
| Backstage Pass | sets `passOn`. The next paid spin also gives one velvet door bonus after its normal result, then `passOn` clears | one is already on | beside the slot buttons |

**Backstage Pass always pays as if the bet were 100.** Otherwise everyone would save passes for one 500 bet, worth about ten times more than at 50. `SR.doors` takes the bet already, but `ui.velvetDoors` and the slot's `doors()` read `st.bet` for their labels and effects, so pass the 100 in. Save `passOn` before the spin, and clear it when the bonus is paid, so a reload neither loses nor doubles it.

## The stamp card

A steady source of items, so they don't run out when the achievements do.

- The first paid spin or paid ball on a new calendar day gives one stamp and adds 1 to `days`. Only count a date later than `last`, so turning the clock back does nothing.
- Missed days don't reset anything.
- At 10 stamps the card is full and the player picks **one**: 1 Fever Shot, 1 Backstage Pass, 2 Getaway Cars or 4 Espressos. Then a new card starts. Unpicked cards wait in `full`.

## Pace

`node tools/sim.mjs` plays with all of this included (`ACH=0` leaves it out). A full set takes about 18 days on average either way. House Comps are what speeds it up, about a day each, so they are kept rare.

## Gold-foil cards

- A guest's card turns gold once the player has **watched their date and won 5 missions with them**. Dates already watched count. Mission wins per guest start from zero (`ach.wins`).
- Each gold card also gives 1 Espresso, straight into the bag.
- It must look different from what is there now: five hearts already give a rainbow shine, and five-stars already shimmer. Gold foil is a **gold frame and warm gold tint**, and the rainbow shine can run over it.
- On the guest's page, show the progress: "Gold card: date done, 3 of 5 missions won."

## Looks

- **Neon** recolors the casino's lights and signs. Keep text, coins, pearls, keys, suits and the red fever tube in their own colors, so nothing gets harder to read. `prism` cycles slowly, one full round a minute, and stands still when calm mode is on.
- **Click effects** replace what bursts out when a guest is clicked. Keep the size and number of pieces as now. Draw the shapes in code. `guest` as a color means the guest's own color.
- **Titles** show under the heading of the inventory page and on the guest book. The player can choose none.
- Locked looks show as a dark swatch with the achievement that gives them. If that achievement is hidden, show only "???".

## The inventory page

One page called **Your Pockets**, opened from the top-right menu. Achievements are their own page in the same menu. Sections in this order:

1. **Top:** chosen title, stamp card, and a button to achievements.
2. **Valuables:** coins with time until full, pearls, keys, diamond keys, and the champagne tower's level. Tapping one says what it does and has a button to where it's used.
3. **Items:** the five items with amounts and a Use button. An item at zero is dimmed with "Comes from achievements and stamp cards." When one can't be used right now, say why on the button.
4. **Gifts:** the gift bag that exists now, with favorites by guest. Giving still happens from here and from the guest's page.
5. **Waiting for you:** Azriel's tab, an unused Invitation, and the crown. Show each only when it exists.
6. **Keepsakes:** one per date watched, with its note and guest. Tapping one opens the guest. Show only a count for the rest, without names. Load notes only when the section opens, because each one is in its own date file.
7. **Looks:** neon colors, click effects, titles.

Empty sections get one friendly line instead of disappearing, apart from "Waiting for you".

## Test mode

Add to `?admin`: give 5 of every item, unlock all looks, finish or reset any achievement, fill the stamp card, and turn a chosen guest's card gold.
