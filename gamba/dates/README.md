# Dates

About half of the dates are raunchy (innuendo and banter, always a fade to black before anything explicit); the rest are sweet or slow-burn. Raunchy five-stars: seraphine, valkyra, kirill, solenne, leontine, dante, yuelan, marisol, silas, ophelia. Words have to match the one picture each guest has: no hats coming off, no moustaches.

One text file per guest. Add the id to `written` in `src/love.js`, then run `node gamba/tools/check-dates.mjs`.

- `place` one of the backgrounds `assets/ui/place_*.webp`; `ask` the invitation; `after` the morning after; `keepsake` name | note.
- A plain line is spoken by the guest. `~` is narration.
- `[wide] [mid] [near] [face] [eyes]` moves the camera; `[beat]` is a heartbeat, `[dim]` lowers the lights. They combine: `[face beat]`.
- `>` is a reply the player can pick, `>*` a bold one that adds a spark. Indented lines under it are what follows.
- `?2` shows a line only with two or more sparks, `!2` only with fewer.
- Everyone is an adult and everything is suggestive at most. The scene ends in a fade to black.

Four-stars have shorter dates (4 exchanges) and no eye close-up picture, so do not use `[eyes]` for them. Raunchy four-stars: lulu, matteo, jasper, freya, pilar, tomas, vesper, saffron, lucien, greta, roxanne, finnian, zhenya, theodora, bastien, ximena, bianca, jolie, imani, priya, ignatius, malik, tatiana, leopold, yasmin, orion, ezekiel, electra, gideon, delphine, aleksei, kieran, balthazar, rhett, carmilla, nadira, marguerite, rosalind, amaya, sigrid.

## Double dates

`duo-<a>-<b>.txt`, one for each pair in `PAIRS` in `src/love.js`. They open when the player has met both, whatever their affection, and give 3 keys once. Same format, plus a `pair a b` line, and every spoken line says who speaks: `[a near]`, `[b]`. Without a shot the camera stays where it is. They are about lust more than romance, since each guest also has a date of their own. In the pairs of women the two want each other as well as the player; in the pairs of men both are there for the player. There are never mixed pairs.
