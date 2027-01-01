// Turns data/roster.txt into image jobs for gen.mjs.
// usage: node jobs.mjs out.json   (chars, eyes and backgrounds, several takes each)
import fs from 'node:fs';
export const roster = fs.readFileSync(new URL('../data/roster.txt', import.meta.url), 'utf8').split(/\r?\n/).filter(l => l && l[0] !== '#').map(l => {
  const [stars, id, name, sex, suit, title, fx, color, key, look, bg, vibe, bio, likes, greet, win, lose] = l.split('|');
  return { stars: +stars, id, name, sex, suit, title, fx, color, key, look, bg, vibe, bio, likes, greet, win, lose };
});
const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const KEY = { g: 'a single flat solid pure chroma key green color (#00ff00)', m: 'a single flat solid pure magenta color (#ff00ff)' };
const POSE5 = ['Dramatic dynamic full body hero pose with flowing hair and fabric', 'Elegant full body pose with sweeping motion in the costume, looking at the viewer', 'Powerful full body pose, slight low angle, hair and fabric billowing'];
const POSE4 = ['Confident full body standing pose looking at the viewer', 'Lively full body pose with a characterful gesture', 'Relaxed stylish full body pose, one hand on the hip'];
export function jobs() {
  const J = [];
  for (const c of roster) {
    const short = /\bshort\b[^,]*hair/.test(c.look), five = c.stars === 5, h = hash(c.id), n = five ? 6 : 3;
    const style = five
      ? 'Masterpiece five-star limited banner anime gacha game character art, exceptionally beautiful detailed face, luminous jewel-like eyes, crisp cel shading with painterly rendering, lavish intricate costume with ornate metal and flowing fabric, clean lineart, soft rim light. '
      : 'High-end anime gacha game character art, attractive detailed face, luminous eyes, crisp cel shading with painterly detail, stylish costume design, clean lineart, soft rim light. ';
    for (let i = 0; i < n; i++) J.push({ id: `c_${c.id}_${i}`, w: five ? 1088 : 960, h: five ? 1632 : 1440, seed: h + i * 7919,
      prompt: `${style}Solo ${five ? 'adult character' : 'mature adult character with grown-up proportions, long legs and a mature refined face'}: ${c.look}. ${(five ? POSE5 : POSE4)[i % 3].replace(/(flowing )?hair and /, m => short ? (m[0] === 'f' ? 'flowing ' : '') : m)},${short && five ? ' neat short haircut cropped above the collar with the back of the neck bare,' : ''} ${five ? '' : 'zoomed out wide shot showing the whole body from the hair down to the shoes, '}head to feet entirely inside the frame with margin on all sides. Character cutout on an empty backdrop. The background is ${KEY[c.key]}, completely empty and uniform, no gradient, no floor, no shadow, no text.` });
    for (let i = 0; i < (five ? 2 : 1); i++) J.push({ id: `b_${c.id}_${i}`, w: 1536, h: 864, seed: h + 31 + i * 7919,
      prompt: `Anime gacha game background art, wide scenic environment, no people, no characters, no text. ${c.bg}. Dramatic volumetric light, rich color, painterly detail, cinematic wide composition with open space in the center.` });
    if (five) for (let i = 0; i < 3; i++) J.push({ id: `e_${c.id}_${i}`, w: 1536, h: 512, seed: h + 77 + i * 7919,
      prompt: `Extreme close-up anime cut-in panel of a face filling the whole frame, cropped from the forehead to the nose, both eyes large and in focus, intense look at the viewer. The adult character: ${c.look}. Dramatic colored rim light, speed lines, crisp cel shading, jewel-like detailed irises, no text.` });
  }
  return J;
}
if (process.argv[1].endsWith("jobs.mjs") && process.argv[2]) { const J = jobs(); const o = { c: 0, e: 1, b: 2 }; J.sort((a, b) => o[a.id[0]] - o[b.id[0]]); fs.writeFileSync(process.argv[2], JSON.stringify(J)); console.log(roster.length, J.length); }
