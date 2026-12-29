// Real touches of several lengths and speeds: how many moves does each make?   node tools/ui-touch.mjs
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
const ROOT = process.cwd(), require = createRequire(import.meta.url), dev = require('node:path').resolve(import.meta.dirname, '../../..');
const { chromium } = require(dev + '/just-a-moment/node_modules/playwright-core'); require(dev + '/fun-stuff/hatchling/tools/guarded-playwright.js')(chromium);
const srv = spawn(process.execPath, [ROOT + '/tools/serve.mjs', '8878'], { stdio: 'ignore' }), nap = (ms) => new Promise((r) => setTimeout(r, ms)); let b;
try {
  await nap(500); b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }), p = await c.newPage(), cdp = await c.newCDPSession(p); p.on('pageerror', (e) => console.log('ERROR', e.stack));
  await p.goto('http://localhost:8878/?mute&seed=5'); await p.waitForFunction('window.__fmm?.ready'); if (!await p.evaluate('!!window.__fakePointerLock')) throw new Error('pointer lock is not faked');
  await nap(600); await p.tap('.go'); await nap(700); await p.evaluate(() => { const g = __fmm.game; g.sim.hits = () => {}; window.P = []; const f = g.press.bind(g); g.press = (k) => { if (k !== 'tap') P.push(k); f(k); }; });
  const T = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const go = async (name, want, path, ms) => { await p.evaluate(() => { P.length = 0; }); let [x, y] = [195, 520]; await T('touchStart', x, y); for (const q of path) { if (typeof q === 'number') { await nap(q); continue; } const n = 8; for (let i = 1; i <= n; i++) { await T('touchMove', x + q[0] * i / n, y + q[1] * i / n); await nap(ms / n); } x += q[0]; y += q[1]; } await T('touchEnd'); await nap(60); const got = (await p.evaluate(() => P.join(' '))); console.log(got === want ? 'ok  ' : 'BAD ', name, '->', got || '(nothing)'); };
  await go('short flick right', 'right', [[40, 4]], 50); await go('normal swipe left', 'left', [[-90, 12]], 90); await go('long swipe right', 'right', [[160, -30]], 140); await go('long swipe down', 'down', [[20, 200]], 150); await go('long swipe up', 'up', [[-25, -220]], 150);
  await go('right, then up, one touch', 'right up', [[80, 0], [0, -90]], 90); await go('left and back', 'left right', [[-80, 0], [80, 0]], 90); await go('right, rest, right', 'right right', [[60, 0], 260, [60, 0]], 80); await go('trembling tap', '', [[5, 4]], 40);
} finally { await b?.close(); srv.kill(); }
