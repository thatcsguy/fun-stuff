// Image jobs for the five usable items and the stamp card's stamp. usage: node itemart.mjs jobs.json
import fs from 'node:fs';
const J = [], key = 'Centered, entire object in frame with margin. The background is a single flat solid pure chroma key green color (#00ff00), completely empty and uniform, no shadow, no floor.', keym = key.replace('chroma key green color (#00ff00)', 'magenta color (#ff00ff)');
for (const [id, p, k] of [
  ['comp', 'a folded cream and gold casino voucher card with a wax seal shaped like a heart and a fan of gold coins behind it'],
  ['espresso', 'a tiny white porcelain espresso cup with a gold rim on a saucer, dark coffee, a curl of steam shaped like a heart'],
  ['car', 'a small glossy black and burgundy 1930s getaway car with gold trim, seen from the front three quarter view, headlights on, no people'],
  ['shot', 'a shot glass filled with glowing cherry red liquid with one cherry on the rim and small red flames licking around the glass', 0],
  ['pass', 'a laminated backstage pass badge in violet and gold with a big gold star on it, on a looped gold lanyard, no text, no letters', 0],
]) for (let i = 0; i < 4; i++) J.push({ id: `it_${id}_${i}`, w: 768, h: 768, seed: 7100 + i * 91 + id.length * 17, prompt: `Premium mobile game item icon, glossy 3D render, bright studio highlights, bold silhouette. ${p}. ${k ? keym : key}` });
fs.writeFileSync(process.argv[2], JSON.stringify(J)); console.log(J.length);
