// Sound on a pretend iPhone (Chrome with its name, and a stand-in for navigator.audioSession): is all asked for that iOS needs? Not a test of iOS itself.   node tools/iphone.mjs
import { createRequire } from 'node:module'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url), dev = path.resolve(ROOT, '../..');
const { chromium } = require(path.join(dev, 'just-a-moment/node_modules/playwright-core')); require(path.join(dev, 'fun-stuff/hatchling/tools/guarded-playwright.js'))(chromium);
const port = 8957, srv = spawn(process.execPath, [path.join(ROOT, 'tools/serve.mjs'), String(port)], { stdio: 'ignore' }), nap = (ms) => new Promise((r) => setTimeout(r, ms)); let b, bad = 0;
const ok = (what, yes, got) => { if (!yes) bad++; console.log(yes ? 'ok ' : 'BAD', what, JSON.stringify(got)); };
try { await nap(500); b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
  for (const [name, has] of [['iOS 16.4 and later', true], ['older iOS', false]]) { console.log(name);
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.0.0 Mobile/15E148 Safari/604.1' });
    await c.addInitScript(() => { // iOS starts sound only inside the end of a touch, a click or a key; before that, resume() stays unanswered. (Playwright's own evaluate counts as a touch for Chrome, so Chrome's rule cannot be used)
      let may = false; window.__refused = 0; for (const n of ['touchend', 'click', 'keydown']) addEventListener(n, () => { may = true; setTimeout(() => { may = false; }); }, true);
      const Real = AudioContext; window.AudioContext = class extends Real { constructor(o) { super(o); if (!may) super.suspend(); } resume() { if (may || this.freed) { this.freed = true; return super.resume(); } __refused++; return new Promise(() => {}); } };
      const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { if (may || this.freed) { this.freed = true; return play.call(this); } __refused++; return Promise.reject(new DOMException('no gesture', 'NotAllowedError')); }; });
    if (has) await c.addInitScript(() => Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' } }));
    const p = await c.newPage(), wrong = [], files = []; p.on('pageerror', (e) => wrong.push(e.message)); p.on('request', (r) => /\.(mp3|ogg)$/.test(r.url()) && files.push(r.url().split('.').pop()));
    await p.goto(`http://localhost:${port}/?sound`); await p.waitForFunction('window.__fmm?.ready', null, { timeout: 90000 }); if (!await p.evaluate('!!window.__fakePointerLock')) throw new Error('pointer lock is not faked');
    const now = () => p.evaluate(() => { const a = __fmm.app.audio; return { ...a.session(), ctx: a.state().ctx, cue: a.state().cue }; }), loudest = async () => { let m = 0; for (let i = 0; i < 25; i++) { m = Math.max(m, await p.evaluate(() => __fmm.app.audio.level())); await nap(60); } return +m.toFixed(2); };
    await nap(500); ok('quiet until touched', (await now()).ctx === 'suspended', await now());
    await p.tap('.go'); await nap(2500); let s = await now(); ok('running after one tap', s.ctx === 'running' && s.beside === 'playing' && (!has || s.type === 'playback'), s); let l = await loudest(); ok('there is sound', l > 0.05, l); ok('MP3 only', files.length > 0 && files.every((f) => f === 'mp3'), files);
    if (has) await p.screenshot({ path: path.join(ROOT, 'tools/out/iphone.png') });
    await p.evaluate(() => { __fmm.app.setSound(false); __fmm.app.setMusic(false); }); await nap(400); s = await now(); ok('both off: given back', s.beside === 'stopped' && (!has || s.type === 'ambient'), s);
    await p.evaluate(() => { __fmm.app.setSound(true); __fmm.app.setMusic(true); }); await p.touchscreen.tap(195, 500); await nap(500); s = await now(); ok('on again', s.beside === 'playing' && (!has || s.type === 'playback'), s); l = await loudest(); ok('sound again', l > 0.05, l); ok('no errors', !wrong.length, wrong); await c.close(); }
} finally { await b?.close(); srv.kill(); } process.exitCode = bad ? 1 : 0;
