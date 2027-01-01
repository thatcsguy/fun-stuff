// More takes for characters whose first three did not work out.
// usage: node redo.mjs out.json firstIndex id[:extra words] ...
import fs from 'node:fs';
import { jobs } from './jobs.mjs';
const [, , out, from, ...ids] = process.argv, all = jobs(), J = [];
for (const a of ids) {
  const [id, extra = ''] = a.split(':');
  all.filter(j => j.id.startsWith(`c_${id}_`)).slice(0, 3).forEach((j, i) => J.push({ ...j, id: `c_${id}_${+from + i}`, seed: j.seed + 104729 * +from, prompt: j.prompt.replace(' refined face:', ` refined face${extra ? ', ' + extra : ''}:`) }));
}
fs.writeFileSync(out, JSON.stringify(J)); console.log(J.length);
