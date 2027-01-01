# The same progress on more than one device

Optional and off until a player asks for a code in Settings. `src/sync.js` is the game's half, `worker.js` the online half: a Cloudflare Worker with a D1 database, one row per save.

- The browser's own save stays the real one. The online copy is sent about once a minute while something changed, and when the game is put away.
- Turning it on uploads the save that is already there. Entering a code on a device with progress asks which save to keep; the other is set aside in that browser and can be swapped back in.
- Every upload names the copy it builds on (`rev`). If another device was faster, nothing is overwritten: the game loads the newer save if nothing changed here, and asks if something did.
- The code is 16 characters, about 79 bits. The browser sends a hash of it, the database keeps a hash of that.
- Never change the save key `pleasure-casino-v1`, and keep old saves loading: people have progress under it.
- `LIVE` in `src/sync.js` is the Worker's address. While it is empty the game hides the whole feature. Test mode never syncs.

Try it here: `node gamba/sync/local.mjs 8139 http://localhost:8137`, then in the game's console `localStorage.setItem('pleasure-casino-sync-url', '"http://localhost:8139/"')` and reload.

Put it online, from this folder: `npx wrangler login`, `npx wrangler d1 create pleasure-casino-saves` (its id goes into `wrangler.toml`), `npx wrangler d1 execute pleasure-casino-saves --remote --file schema.sql`, `npx wrangler deploy`.
