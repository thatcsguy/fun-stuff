// Pictures of the game, frame by frame, without waiting for real time.
//   node tools/shot.mjs <out.png> "<query>" [seconds,seconds,...] [WxH] [--print "js expression on __fmm"]
//   node tools/shot.mjs tools/out/midway.png "ride=midway&bot&seed=3" 2,6,12,20 540x960
// The run is stepped at 60 frames a second from its start; each time listed becomes one picture, set side by side in one sheet. Several can run at once.
import { createRequire } from 'node:module'; import path from 'node:path'; import fs from 'node:fs'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url), dev = path.resolve(ROOT, '../..');
const { chromium } = require(path.join(dev, 'just-a-moment/node_modules/playwright-core')); require(path.join(dev, 'fun-stuff/hatchling/tools/guarded-playwright.js'))(chromium);
const args = process.argv.slice(2), pi = args.indexOf('--print'), print = pi >= 0 ? args.splice(pi, 2)[1] : null, [out, query = '', times = '3', size = '540x960'] = args, [W, H] = size.split('x').map(Number), list = times.split(',').map(Number);
const port = 8200 + Math.floor(Math.random() * 700), srv = spawn(process.execPath, [path.join(ROOT, 'tools/serve.mjs'), String(port)], { stdio: 'ignore' });
let browser; try {
  await new Promise((r) => setTimeout(r, 500));
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 }); const said = new Set(); page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|ReadPixels/.test(m.text())) said.add(m.type() + ': ' + m.text().slice(0, 600)); }); page.on('pageerror', (e) => said.add('page error: ' + e.message));
  await page.goto(`http://localhost:${port}/?hold&mute&${query}`); await page.waitForFunction('window.__fmm?.ready', null, { timeout: 60000 }).catch(() => said.add('never ready')); if (!(await page.evaluate('!!window.__fakePointerLock'))) throw new Error('pointer lock is not faked');
  const shots = []; let t = 0;
  for (const to of list) { const n = Math.max(1, Math.round((to - t) * 60)); t = to; await page.evaluate(async (n) => { const { game, ui } = __fmm; for (let i = 0; i < n; i++) { game.frame(1 / 60); ui.frame?.(1 / 60); if (i % 30 === 29) await new Promise((r) => setTimeout(r, 0)); } await Promise.all([...game.loading.values()]); game.frame(1 / 600); }, n); shots.push((await page.screenshot()).toString('base64')); }
  if (print) console.log(JSON.stringify(await page.evaluate(`(()=>{const {game,app,ui}=__fmm,sim=game.sim;return (${print})})()`), null, 1));
  console.log(JSON.stringify(await page.evaluate(() => { const { game } = __fmm, i = game.r.info; return { cels: game.stage.count, draws: [...game.stage.batches.values()].filter((b) => b.n).length, sheets: game.stage.sheets.size, over: game.sim.over, s: Math.round(game.sim.s), ride: game.sim.ride.id }; })));
  const sheet = await browser.newPage({ viewport: { width: W * shots.length, height: H } }); await sheet.setContent(`<body style="margin:0;display:flex;background:#000">${shots.map((s) => `<img src="data:image/png;base64,${s}">`).join('')}`); fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true }); await sheet.screenshot({ path: out }); for (const s of said) console.log(s);
} finally { await browser?.close(); srv.kill(); }
