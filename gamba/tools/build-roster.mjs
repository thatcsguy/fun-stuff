// data/roster.txt -> src/roster.js (what the game needs, without the art prompts)
import fs from 'node:fs'; import { roster } from './jobs.mjs';
let meta = {}; try { meta = JSON.parse(fs.readFileSync(new URL('../data/art-meta.json', import.meta.url))); } catch {}
const out = roster.map(({ look, bg, key, ...c }) => ({ ...c, ...(meta[c.id] || {}) }));
fs.writeFileSync(new URL('../src/roster.js', import.meta.url), '// made by tools/build-roster.mjs from data/roster.txt\nexport const roster = [\n' + out.map(c => '  ' + JSON.stringify(c)).join(',\n') + ',\n];\nexport const byId = Object.fromEntries(roster.map(c => [c.id, c]));\n');
console.log(out.length);
