// Checks every date script: fields, known shots, and that no path is broken. node gamba/tools/check-dates.mjs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} }; globalThis.addEventListener ??= () => {}; globalThis.document ??= { addEventListener() {} };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); const { parseDate, written, PAIRS } = await import('../src/love.js'); const { byId } = await import('../src/roster.js');
const shots = new Set(['wide', 'mid', 'near', 'face', 'eyes']); let bad = 0; const no = (id, m) => { bad++; console.log(`${id}: ${m}`); };
const files = fs.readdirSync(path.join(root, 'dates')).filter(f => f.endsWith('.txt')).map(f => f.slice(0, -4));
for (const id of written) if (!files.includes(id)) no(id, 'listed but not written');
for (const p of PAIRS) if (!files.includes(`duo-${p.join('-')}`)) no(p.join(' and '), 'no double date written');
for (const id of files) {
  const duo = id.startsWith('duo-');
  const d = parseDate(fs.readFileSync(path.join(root, 'dates', id + '.txt'), 'utf8')); if (duo) { const p = PAIRS.find(p => `duo-${p.join('-')}` === id); if (!p || d.pair !== p.join(' ') || p.some(i => !byId[i])) no(id, 'pair does not match love.js'); } else { if (!byId[id]) no(id, 'nobody has this id'); if (!written.has(id)) no(id, 'not listed in written'); }
  for (const k of ['place', 'ask', 'after']) if (!d[k]) no(id, `no ${k}`); if (!d.keepsake.name || !d.keepsake.note) no(id, 'no keepsake'); if (d.place && !fs.existsSync(path.join(root, `assets/ui/place_${d.place}.webp`))) no(id, `no picture of ${d.place}`);
  const asks = d.steps.filter(s => s.ask), hot = asks.filter(a => a.ask.some(o => o.hot)).length, lines = [...d.steps.filter(s => s.say != null), ...asks.flatMap(a => a.ask.flatMap(o => o.then))];
  for (const l of lines) { if (!l.say) no(id, 'empty line'); if (duo && !l.tell && l.who == null) no(id, `nobody is speaking: ${l.say.slice(0, 50)}`); if (l.shot && !shots.has(l.shot)) no(id, `unknown shot ${l.shot}`); if (l.shot === 'eyes' && (duo || byId[id]?.stars === 4)) no(id, 'no eye picture for four-stars'); if (/ ~ /.test(l.say) || / ~$/.test(l.say)) no(id, `narration inside speech: ${l.say.slice(0, 50)}`); if (l.say.length > 230) no(id, `long line (${l.say.length}): ${l.say.slice(0, 50)}`); if (/[\u2014\u2013]/.test(l.say)) no(id, `dash: ${l.say.slice(0, 50)}`); if (/^[>~?!\[]/.test(l.say)) no(id, `stray mark: ${l.say.slice(0, 50)}`); }
  for (const a of asks) { if (a.ask.length < 2) no(id, `only one reply: ${a.ask[0].text}`); for (const o of a.ask) { if (/~/.test(o.text)) no(id, `narration on a button: ${o.text.slice(0, 50)}`); if (!o.then.length) no(id, `nothing follows "${o.text}"`); if (o.text.length > 64) no(id, `long reply: ${o.text}`); } }
  if (asks.length < 4 || asks.length > 7) no(id, `${asks.length} exchanges`); console.log(`${id.padEnd(10)} ${d.place.padEnd(9)} ${asks.length} exchanges, ${hot} bold, ${lines.length} lines`);
}
console.log(bad ? `${bad} problems` : 'all fine'); process.exit(bad ? 1 : 0);
