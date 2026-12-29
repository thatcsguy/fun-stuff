// Looks at the drawings of the menus: node tools/ui-look.mjs <out.png> [names, or nothing for all] [--k 1] [--dpr 2] [--raw]
import fs from 'node:fs'; import path from 'node:path'; import { ROOT, withPage } from './bake.mjs';
const av = process.argv.slice(2), opt = (k, d) => { const i = av.indexOf(k); return i < 0 ? d : av.splice(i, 2)[1]; }, k = +opt('--k', 1), dpr = +opt('--dpr', 2), W = +opt('--w', 1500), out = av.shift(), names = av;
await withPage(async (page) => {
  await page.setViewportSize({ width: W, height: 900 }); await page.addStyleTag({ url: '/style.css' });
  await page.evaluate(async ({ names, k, dpr }) => {
    const { Cel, env } = await import('/js/ui/cel.js'), { ART } = await import('/js/ui/art.js'); env.k = k; env.dpr = dpr; const box = document.createElement('div'); box.style.cssText = 'position:absolute;inset:0 0 auto 0;background:#2c5d5a;display:flex;flex-wrap:wrap;gap:14px;padding:14px;font:12px sans-serif;color:#fff'; document.body.style.cssText = 'height:auto;overflow:visible;position:static'; document.documentElement.style.cssText = 'height:auto;overflow:visible'; document.body.append(box);
    for (const n of names.length ? names : Object.keys(ART)) { const t = performance.now(), q = document.createElement('div'), a = ART[n](), c = new Cel(a).ready(); q.append(n + ' ' + Math.round(performance.now() - t) + ' ms', c.el); box.append(q); }
    window.boxH = box.offsetHeight;
  }, { names, k, dpr });
  await page.setViewportSize({ width: W, height: Math.min(6000, await page.evaluate('boxH')) }); await page.waitForTimeout(100);
  await page.screenshot({ path: path.join(ROOT, 'tools/out', out) });
});
void fs;
