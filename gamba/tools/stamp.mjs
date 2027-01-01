// Gives every script and style sheet an address with a version in it, so a browser that kept old files
// never mixes them with new ones after an update. Run it before publishing: node gamba/tools/stamp.mjs
// With --check it only says whether index.html is up to date.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
const root = new URL('../', import.meta.url), read = f => fs.readFileSync(new URL(f, root), 'utf8').replace(/\r\n/g, '\n');
// admin.js is not published, so it stays out of the list and out of the version
const js = ['src', 'src/rules'].flatMap(d => fs.readdirSync(new URL(d + '/', root)).filter(f => f.endsWith('.js') && f !== 'admin.js').map(f => `${d}/${f}`)).sort(), css = ['style.css', 'looks/champagne/champagne.css'];
const h = createHash('sha256'); for (const f of [...js, ...css]) h.update(f + '\n' + read(f)); const v = h.digest('hex').slice(0, 10);
const was = read('index.html'), map = { three: './lib/three/three.module.js', ...Object.fromEntries(js.map(f => [`./${f}`, `./${f}?v=${v}`])) };
let now = was.replace(/<script type="importmap">[\s\S]*?<\/script>/, () => `<script type="importmap">${JSON.stringify({ imports: map })}</script>`).replace(/src="src\/main\.js[^"]*"/, `src="src/main.js?v=${v}"`);
for (const f of css) now = now.replace(new RegExp(`href="${f.replaceAll('.', '\\.')}[^"]*"`), `href="${f}?v=${v}"`);
if (process.argv.includes('--check')) { console.log(now === was ? 'up to date' : 'run tools/stamp.mjs'); process.exit(now === was ? 0 : 1); }
fs.writeFileSync(new URL('index.html', root), now); console.log('version', v, js.length + css.length, 'files');
