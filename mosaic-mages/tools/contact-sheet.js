#!/usr/bin/env node
// Validates every picture in tools/pictures/ and renders contact sheets
// (one PNG per chapter) to /tmp/mm-sheets/ using Playwright + Chromium.
//
// Usage: node tools/contact-sheet.js [outDir]

const fs = require('fs');
const path = require('path');

const PIC_DIR = path.join(__dirname, 'pictures');
const OUT_DIR = process.argv[2] || '/tmp/mm-sheets';
const BG = '#1a1430';
const TARGET_PX = 300;

const CHAPTERS = ['study', 'garden', 'feast', 'menagerie', 'nightsky', 'castle'];
// Size range (min, max) per chapter index, applied to width and height.
const SIZE = [[10, 12], [12, 14], [14, 16], [16, 18], [16, 20], [20, 24]];
const MIN_CELLS_PER_COLOUR = 4;

function colourRange(n) {
  if (n <= 2) return [3, 3];
  if (n <= 10) return [3, 4];
  if (n <= 40) return [4, 5];
  return [5, 7];
}

function parse(file) {
  const errors = [];
  const text = fs.readFileSync(file, 'utf8');
  const lines = text.replace(/\n$/, '').split('\n');
  const pic = { file: path.basename(file), errors };
  const m = pic.file.match(/^(\d\d)-([a-z0-9-]+)\.txt$/);
  if (!m) errors.push('bad file name');
  pic.num = m ? parseInt(m[1], 10) : 0;

  lines.forEach((l, i) => {
    if (/\s$/.test(l)) errors.push(`line ${i + 1}: trailing whitespace`);
    if (l.includes('\r')) errors.push(`line ${i + 1}: CR character`);
  });

  const head = (i, key) => {
    const l = lines[i] || '';
    const pre = key + ': ';
    if (!l.startsWith(pre)) { errors.push(`line ${i + 1}: expected "${pre}"`); return ''; }
    return l.slice(pre.length);
  };
  pic.name = head(0, 'name');
  pic.chapter = head(1, 'chapter');
  const pal = head(2, 'palette');
  if (lines[3] !== 'rows:') errors.push('line 4: expected "rows:"');
  pic.rows = lines.slice(4);

  if (!CHAPTERS.includes(pic.chapter)) errors.push(`unknown chapter "${pic.chapter}"`);
  else if (pic.num && CHAPTERS.indexOf(pic.chapter) !== Math.floor((pic.num - 1) / 10))
    errors.push(`chapter ${pic.chapter} does not match number ${pic.num}`);

  pic.palette = {};
  for (const tok of pal.split(' ').filter(Boolean)) {
    const pm = tok.match(/^([a-z])=(#[0-9a-f]{6})$/);
    if (!pm) { errors.push(`bad palette entry "${tok}"`); continue; }
    if (pic.palette[pm[1]]) errors.push(`duplicate key ${pm[1]}`);
    pic.palette[pm[1]] = pm[2];
  }

  if (pic.rows.length === 0) errors.push('no rows');
  pic.w = pic.rows[0] ? pic.rows[0].length : 0;
  pic.h = pic.rows.length;
  const counts = {};
  pic.rows.forEach((r, y) => {
    if (r.length !== pic.w) errors.push(`row ${y + 1}: length ${r.length}, expected ${pic.w}`);
    for (const ch of r) {
      if (ch === '.') continue;
      if (!pic.palette[ch] && !errors.includes(`undefined key "${ch}"`)) errors.push(`undefined key "${ch}"`);
      counts[ch] = (counts[ch] || 0) + 1;
    }
  });
  pic.counts = counts;
  for (const k of Object.keys(pic.palette)) {
    if (!counts[k]) errors.push(`palette colour ${k} unused`);
    else if (counts[k] < MIN_CELLS_PER_COLOUR) errors.push(`colour ${k} covers only ${counts[k]} cells`);
  }
  const cols = Object.keys(pic.palette).length;
  if (pic.num) {
    const [cmin, cmax] = colourRange(pic.num);
    if (cols < cmin || cols > cmax) errors.push(`${cols} colours, expected ${cmin}-${cmax}`);
    const [smin, smax] = SIZE[Math.floor((pic.num - 1) / 10)] || [0, 0];
    if (pic.w < smin || pic.w > smax || pic.h < smin || pic.h > smax)
      errors.push(`size ${pic.w}x${pic.h}, expected ${smin}..${smax}`);
  }
  // Fill check: picture should not be tiny inside its grid.
  let minx = 1e9, maxx = -1, miny = 1e9, maxy = -1;
  pic.rows.forEach((r, y) => [...r].forEach((ch, x) => {
    if (ch !== '.') { minx = Math.min(minx, x); maxx = Math.max(maxx, x); miny = Math.min(miny, y); maxy = Math.max(maxy, y); }
  }));
  if (maxx >= 0 && (maxx - minx + 1 < pic.w - 2 && maxy - miny + 1 < pic.h - 2))
    errors.push('silhouette leaves more than one empty margin on both axes');
  pic.colours = cols;
  pic.filled = Object.values(counts).reduce((a, b) => a + b, 0);
  return pic;
}

function html(pics, title) {
  const data = JSON.stringify(pics.map(p => ({ num: p.num, name: p.name, rows: p.rows, palette: p.palette, w: p.w, h: p.h, colours: p.colours })));
  return `<!doctype html><html><head><style>
  body{margin:0;background:${BG};color:#e8e0ff;font:16px sans-serif}
  h1{font-size:22px;margin:16px 24px 0}
  #g{display:grid;grid-template-columns:repeat(5,${TARGET_PX + 24}px);gap:20px;padding:20px 24px}
  .c{text-align:center} canvas{display:block;margin:0 auto 6px;image-rendering:pixelated}
  .s{color:#a99cd0;font-size:13px}
  </style></head><body><h1>${title}</h1><div id="g"></div><script>{
  const pics=${data};
  const g=document.getElementById('g');
  for(const p of pics){
    const cell=Math.floor(${TARGET_PX}/Math.max(p.w,p.h));
    const cv=document.createElement('canvas');
    cv.width=${TARGET_PX};cv.height=${TARGET_PX};
    const x0=Math.floor((${TARGET_PX}-cell*p.w)/2),y0=Math.floor((${TARGET_PX}-cell*p.h)/2);
    const c=cv.getContext('2d');c.fillStyle='${BG}';c.fillRect(0,0,${TARGET_PX},${TARGET_PX});
    p.rows.forEach((r,y)=>[...r].forEach((ch,x)=>{if(ch==='.')return;c.fillStyle=p.palette[ch];c.fillRect(x0+x*cell,y0+y*cell,cell,cell);}));
    const d=document.createElement('div');d.className='c';d.appendChild(cv);
    const t=document.createElement('div');t.textContent=String(p.num).padStart(2,'0')+'  '+p.name;d.appendChild(t);
    const s=document.createElement('div');s.className='s';s.textContent=p.w+'x'+p.h+', '+p.colours+' colours';d.appendChild(s);
    g.appendChild(d);
  }
  }</script></body></html>`;
}

async function main() {
  const only = process.env.MM_ONLY ? new RegExp(process.env.MM_ONLY) : null; // optional filter for quick previews
  const files = fs.readdirSync(PIC_DIR).filter(f => f.endsWith('.txt') && (!only || only.test(f))).sort();
  const pics = files.map(f => parse(path.join(PIC_DIR, f)));
  let bad = 0;
  const seen = new Set();
  for (const p of pics) {
    if (seen.has(p.num)) p.errors.push('duplicate number');
    seen.add(p.num);
    const tag = `${p.file.padEnd(28)} ${String(p.w).padStart(2)}x${String(p.h).padEnd(2)} ${p.colours} colours`;
    if (p.errors.length) { bad++; console.log(`FAIL ${tag}\n     ${p.errors.join('\n     ')}`); }
    else console.log(`ok   ${tag}`);
  }
  for (let n = 1; n <= 60; n++) if (!only && !seen.has(n)) console.log(`MISSING picture ${String(n).padStart(2, '0')}`);
  console.log(`${pics.length} pictures, ${bad} with errors`);

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 5 * (TARGET_PX + 24) + 4 * 20 + 48, height: 800 } });
  page.on('pageerror', e => console.log('page error:', e.message));
  for (let ci = 0; ci < CHAPTERS.length; ci++) {
    const group = pics.filter(p => Math.floor((p.num - 1) / 10) === ci && p.rows.length);
    if (!group.length) continue;
    await page.setContent(html(group, `Chapter ${ci + 1}: ${CHAPTERS[ci]}`));
    const out = path.join(OUT_DIR, `sheet-${ci + 1}-${CHAPTERS[ci]}.png`);
    await page.screenshot({ path: out, fullPage: true });
    console.log('wrote', out);
  }
  await browser.close();
  process.exitCode = bad ? 1 : 0;
}

main().catch(e => { console.error(e); process.exit(2); });
