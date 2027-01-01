// Clicking the guest at your side. Lines are in clicks/clicks.txt, and clicks/README.md explains the format.
// It only gives a reaction: no affection and no prizes, so there is nothing to farm.
import { byId } from './roster.js';
import { play } from './audio.js';
import { count, peak } from './state.js';
import { bits } from './looks.js';

// Where a cheeky click counts, as shares of the picture: hips x, hips y, and for women chest x, chest y.
const SPOT = { seraphine: [.486, .431, .5, .253], idris: [.488, .453], kirill: [.515, .476], minase: [.445, .467], corvin: [.433, .453], solenne: [.419, .489, .419, .342], azrael: [.479, .433], yuelan: [.452, .504, .474, .371], leontine: [.463, .444, .476, .253], thaddeus: [.491, .471], isolde: [.457, .453, .457, .26], dante: [.471, .453], nyx: [.471, .438, .487, .26], haru: [.472, .46], marisol: [.462, .464, .468, .304], silas: [.456, .482], valkyra: [.448, .427, .448, .231], aurelian: [.543, .482], ophelia: [.514, .467, .514, .311], zephyr: [.473, .489], bram: [.485, .489], lulu: [.404, .453, .444, .244], matteo: [.51, .476], noor: [.475, .438, .5, .26], jasper: [.449, .476], freya: [.462, .46, .483, .249], elliot: [.449, .471], kaori: [.358, .449, .435, .244], osric: [.572, .46], pilar: [.496, .504, .571, .338], dashiell: [.461, .471], mirabel: [.494, .453, .523, .26], tomas: [.438, .467], vesper: [.492, .449, .503, .256], hiroshi: [.568, .482], saffron: [.488, .504, .502, .338], lucien: [.419, .489], greta: [.462, .493, .486, .304], caspian: [.461, .489], roxanne: [.359, .476, .327, .271], emrys: [.644, .516], celeste: [.479, .438, .479, .249], viktor: [.441, .438], imani: [.489, .46, .511, .271], finnian: [.648, .504], zhenya: [.447, .444, .447, .26], rafferty: [.503, .482], odette: [.479, .438, .496, .26], kenji: [.458, .471], theodora: [.389, .471, .424, .26], bastien: [.546, .471], ximena: [.456, .46, .519, .26], soren: [.414, .516], bianca: [.368, .467, .333, .282], castor: [.526, .476], jolie: [.4, .46, .438, .26], ambrose: [.598, .46], sunniva: [.623, .542, .645, .371], declan: [.603, .504], priya: [.471, .438, .504, .271], hollis: [.594, .482], akemi: [.458, .449, .465, .271], ignatius: [.447, .46], wilhelmina: [.532, .46, .566, .26], malik: [.513, .504], tatiana: [.436, .444, .468, .249], leopold: [.505, .46], yasmin: [.304, .493, .323, .304], orion: [.452, .482], coralie: [.441, .453, .457, .282], ezekiel: [.54, .467], momoka: [.368, .438, .4, .271], gideon: [.48, .467], delphine: [.364, .438, .374, .271], ronan: [.496, .453], safiya: [.459, .493, .482, .304], benedikt: [.448, .46], electra: [.492, .46, .471, .293], cassius: [.439, .467], hana: [.416, .449, .457, .26], augustin: [.419, .467], thorne: [.472, .482], aleksei: [.338, .504], kieran: [.482, .471], shion: [.354, .471], percival: [.502, .476], balthazar: [.486, .482], rhett: [.5, .476], ingrid: [.475, .449, .55, .244], carmilla: [.473, .438, .483, .26], tavi: [.54, .467, .554, .282], nadira: [.665, .476, .687, .271], beatrix: [.44, .449, .446, .26], marguerite: [.408, .438, .461, .249], rosalind: [.428, .449, .497, .249], amaya: [.535, .453, .562, .26], lavinia: [.478, .438, .53, .26], juno: [.432, .449, .432, .267], sigrid: [.488, .449, .508, .26], emil: [.457, .46] };
const HIPS = [.047, .04], CHEST = [.062, .04];   // half width and half height, both as shares of the picture's height
const $ = id => document.getElementById(id);

let lines = null, loading = null;
export const loadLines = () => loading ||= fetch('clicks/clicks.txt').then(r => { if (!r.ok) throw new Error(r.status); return r.text(); }).then(t => {
  const all = {}; let now = null;
  for (const raw of t.split(/\r?\n/)) { const l = raw.trim(); if (!l || l[0] === '#') continue; const m = l.match(/^(-|\*c?)\s+(.+)$/); if (m) now?.[m[1]].push(m[2]); else now = all[l] = { '-': [], '*': [], '*c': [] }; }
  return lines = all;
}).catch(() => { loading = null; });

// The picture's outline, so clicks beside the guest fall through to the game.
const outlines = new Map();
function solid(im, id, u, v) {
  if (!im.complete || !im.naturalWidth) return false;
  let o = outlines.get(id);
  if (!o) { const c = document.createElement('canvas'); c.width = 128; c.height = Math.round(128 * im.naturalHeight / im.naturalWidth); const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, c.width, c.height); o = g.getImageData(0, 0, c.width, c.height); outlines.clear(); outlines.set(id, o); }
  return o.data[(Math.floor(v * o.height) * o.width + Math.floor(u * o.width)) * 4 + 3] > 60;
}
// What a point on the screen touches: null, 'any', 'hips' or 'chest'
export function touch(x, y, id) {
  const e = $('host'), im = e.querySelector('img'); if (!id || !e.classList.contains('on')) return null;
  const r = im.getBoundingClientRect(); if (!r.width || x < r.left || x >= r.right || y < r.top || y >= r.bottom) return null;
  const u = (x - r.left) / r.width, v = (y - r.top) / r.height; if (!solid(im, id, u, v)) return null;
  const s = SPOT[id] || [], ar = r.width / r.height, near = (i, [a, b]) => s.length > i && ((u - s[i]) * ar / a) ** 2 + ((v - s[i + 1]) / b) ** 2 < 1;
  return near(0, HIPS) ? 'hips' : byId[id].sex === 'f' && near(2, CHEST) ? 'chest' : 'any';
}
// Every line is said once before any comes round again.
const bags = {};
function next(key, list) {
  const b = bags[key] ||= { left: [], last: null };
  if (!b.left.length) { b.left = list.slice(); for (let i = b.left.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b.left[i], b.left[j]] = [b.left[j], b.left[i]]; } if (b.left.length > 1 && b.left.at(-1) === b.last) b.left.unshift(b.left.pop()); }
  return b.last = b.left.pop();
}
export function burst(x, y, cheeky, color) {
  const ring = document.createElement('i'); ring.className = 'ck-ring'; ring.style.cssText = `left:${x}px;top:${y}px;--c:${cheeky ? '#ff4f86' : color}`; document.body.append(ring); setTimeout(() => ring.remove(), 700);
  for (let n = cheeky ? 14 : 8, i = 0; i < n; i++) {
    const e = document.createElement('i'), a = (i + Math.random() * .7) / n * Math.PI * 2, d = (cheeky ? 62 : 44) * (.6 + Math.random() * .8); e.className = 'ck-bit'; const own = bits(i); if (own) e.innerHTML = own; else e.textContent = cheeky ? (i % 4 ? '♥' : '✦') : (i % 4 ? '✦' : '♥');
    e.style.cssText = `left:${x}px;top:${y}px;--x:${Math.cos(a) * d}px;--y:${Math.sin(a) * d - (cheeky ? 46 : 18)}px;--r:${(Math.random() - .5) * 90}deg;font-size:${(cheeky ? 17 : 13) + Math.random() * 13}px;color:${e.textContent === '♥' ? '#ff5f8f' : i % 2 ? '#fff3c4' : color};animation-delay:${Math.random() * 60}ms`; if (own) e.style.fontSize = `${(cheeky ? 21 : 17) + Math.random() * 15}px`; document.body.append(e); setTimeout(() => e.remove(), 1200);
  }
}
let said = 0, last = null, lastAt = 0, streak = 0;
// Returns true when the click landed on the guest. `say` shows the line in the speech bubble.
export function poke(x, y, id, say) {
  const where = touch(x, y, id); if (!where) return false;
  const e = $('host'), cheeky = where !== 'any', im = e.querySelector('img'); burst(x, y, cheeky, byId[id].color); count('pokes'); if (cheeky) count('cheeky'); streak = last === id && performance.now() - lastAt < 3000 ? streak + 1 : 1; last = id; lastAt = performance.now(); peak('pokeStreak', streak); play(cheeky ? 'flirt' : 'poke');
  // a fresh wiggle for every click, away from the side that was touched
  const r = im.getBoundingClientRect(), s = x < r.left + r.width / 2 ? 1 : -1, k = cheeky ? 1.6 : 1;
  im.getAnimations().filter(a => a.id === 'poke').forEach(a => a.cancel());
  if (!matchMedia('(prefers-reduced-motion:reduce)').matches) im.animate([{ transform: 'none' }, { transform: `rotate(${1.5 * s * k}deg) scale(${1 + .012 * k},${1 - .014 * k})` }, { transform: `rotate(${-1.2 * s * k}deg) scale(${1 - .006 * k},${1 + .012 * k})` }, { transform: `rotate(${.7 * s * k}deg)` }, { transform: `rotate(${-.3 * s * k}deg)` }, { transform: 'none' }], { duration: cheeky ? 620 : 480, easing: 'ease-out' }).id = 'poke';
  const now = performance.now(); if (now - said < 700) return true;
  const go = () => { const l = lines?.[id]; if (!l) return; const key = cheeky && where === 'chest' ? [...l['*'], ...l['*c']] : cheeky ? l['*'] : l['-']; if (key.length) { said = performance.now(); say(next(id + where, key)); } };
  lines ? go() : loadLines().then(go); return true;
}
