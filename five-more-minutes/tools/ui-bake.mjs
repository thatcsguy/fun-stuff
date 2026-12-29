// Bakes the few figures that the menus show large, finer than the run needs them: node tools/ui-bake.mjs
// Same drawings as js/cast.js (run it again when they change) -> assets/ui/cast.json, assets/ui/*.webp. Names begin with ui_.
import fs from 'node:fs'; import path from 'node:path'; import { ROOT, dilate, sharp, withPage } from './bake.mjs';
const LIST = { front_idle: 250, front_idle_pop: 250, parents_wait: 170, front_caught: 200, front_caught_pop: 200 }, dir = path.join(ROOT, 'assets/ui'), json = {}; fs.mkdirSync(path.join(dir, 'cast'), { recursive: true }); let px = 0, kb = 0;
await withPage(async (page, posted) => {
  await page.evaluate(async () => { window.ART = await loadArt('/js/cast.js'); });
  for (const [name, ppm] of Object.entries(LIST)) {
    const m = await page.evaluate(async ([n, ppm]) => { if (!ART[n]) return null; const e = ART[n]; ART['ui_' + n] = () => ({ ...make(e), ppm }); return bakeOne('ui_' + n); }, [name, ppm]); if (!m) { console.log('no', name); continue; }
    const { touch, ...meta } = m, d = posted.get('raw'), file = path.join(dir, 'cast', `${name}.webp`); void touch; dilate(d, m.W, m.H); await sharp()(d, { raw: { width: m.W, height: m.H, channels: 4 } }).webp({ quality: 86, alphaQuality: 92, smartSubsample: true, effort: 5, exact: true }).toFile(file);
    json['ui_' + name] = { file: `cast/${name}.webp`, ...meta }; px += m.W * m.H; kb += fs.statSync(file).size / 1024; console.log(name, m.W, m.H, m.n, 'w', m.w, 'h', m.h, 'ax', m.ax);
  }
  await page.evaluate(() => contact('for the menus')); fs.writeFileSync(path.join(ROOT, 'tools/out/ui-cast.png'), posted.get('contact'));
});
fs.writeFileSync(path.join(dir, 'cast.json'), `{\n${Object.entries(json).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`); console.log((px / 1e6).toFixed(1), 'Mpx', Math.round(kb), 'KB');
