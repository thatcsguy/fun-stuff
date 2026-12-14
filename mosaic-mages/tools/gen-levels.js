#!/usr/bin/env node
/* Mosaic Mages: pictures -> graded levels -> src/80_levels.js
 *
 *   node tools/gen-levels.js [--pictures DIR] [--out FILE] [--only 1,2,41] [--quiet]
 *
 * Reads every DIR/*.txt (default tools/pictures), sorted by filename. The number prefix of the
 * filename is the level slot: 01-40 = Calm 1-40, 41-60 = Tricky 1-20 (files without a number take
 * the next free slot). Picture order inside each chapter is the filename order; difficulty is
 * steered by the per-level parameter table below, so the grade generally falls through each track.
 * Tolerates a missing, empty or partial folder (it writes whatever levels it can).
 */
'use strict';
var fs = require('fs');
var path = require('path');
var gen = require('./gen.js');
var MM = gen.MM;

var ROOT = path.join(__dirname, '..');

function lerp(a, b, t) { return a + (b - a) * t; }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }


/* Backdrop: silhouettes on an empty grid leave every colour visible from some side, which makes a level
 * winnable by random tapping. Filling the empty cells with a backdrop colour (and, later, wrapping the tile
 * in a one-cell frame) buries the picture's colours, which is where the puzzle comes from. */
var BACKDROPS = { study: ['#4a3c8c', '#35607a', '#6a3f73'], garden: ['#2f6b4f', '#3c5f7d', '#5a5a2c'],
  feast: ['#7a4466', '#4a4f8a', '#2f6a66'], menagerie: ['#3d5a80', '#5b4a86', '#2f6b55'],
  nightsky: ['#2c3475', '#4b2f73', '#1f5a6b'], castle: ['#5b5670', '#3f5f6e', '#6b4a4a'] };
var FRAMES = ['#d9b24c', '#c9ced6', '#c97b4a', '#7fd6c2', '#e58fb1'];
function rgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.replace(/(.)/g, '$1$1');
  return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
function dist(a, b) { var x = rgb(a), y = rgb(b); return Math.sqrt(Math.pow(x[0] - y[0], 2) + Math.pow(x[1] - y[1], 2) + Math.pow(x[2] - y[2], 2)); }
function farthest(cands, palette) {
  var best = cands[0], bd = -1;
  cands.forEach(function (c) { var d = Math.min.apply(null, palette.map(function (p) { return dist(c, p); })); if (d > bd) { bd = d; best = c; } });
  return best;
}
function backdropFor(slot) { return slot <= 3 ? 'none' : (slot <= 20 ? 'fill' : 'frame'); }
function applyBackdrop(pic, mode) {
  if (mode === 'none') return pic;
  var b = pic.palette.length;
  pic.palette.push(farthest(BACKDROPS[pic.chapter] || BACKDROPS.study, pic.palette)); pic.keys.push('~');
  pic.cells = pic.cells.map(function (v) { return v < 0 ? b : v; });
  if (mode === 'frame') {
    var f = pic.palette.length;
    pic.palette.push(farthest(FRAMES, pic.palette)); pic.keys.push('^');
    var W = pic.w + 2, H = pic.h + 2, c = [];
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++)
      c.push((x === 0 || y === 0 || x === W - 1 || y === H - 1) ? f : pic.cells[(y - 1) * pic.w + (x - 1)]);
    pic.cells = c; pic.w = W; pic.h = H;
  }
  return pic;
}

/* Per-level parameter table (PLAN section 2). slot = 1..60. */
function paramsFor(slot) {
  var P;
  if (slot <= 40) {
    var n = slot, t = (n - 4) / 36;               // 0 at Calm 4, 1 at Calm 40
    if (n === 1) return { track: 'calm', number: 1, columns: 1, maxMana: 12, bigWizards: 0,
      attempts: 0, restarts: 1, targetWinRate: [0.99, 1], seed: 101,
      tip: 'Tap a wizard. They fly a lap and zap every cell of their colour they can see.' };
    if (n === 2) return { track: 'calm', number: 2, columns: 1, maxMana: 6, bigWizards: 1, pBig: 1, pResend: 1,
      bigMin: 6, bigMax: 12, exactRests: 1, attempts: 0, restarts: 1, targetWinRate: [0.99, 1], seed: 202,
      tip: 'A wizard with mana left rests in an alcove. Tap them again when their colour shows.' };
    if (n === 3) return { track: 'calm', number: 3, columns: 2, maxMana: 6, bigWizards: 0, spread: 0,
      attempts: 0, restarts: 1, targetWinRate: [0.9, 1], seed: 303,
      tip: 'Two queues now. Pick who goes next.' };
    var centre = lerp(0.88, 0.34, t);
    P = {
      track: 'calm', number: n,
      columns: n < 12 ? 3 : (n < 26 ? 4 : 5),
      maxMana: Math.round(lerp(5, 8, t)),
      bigWizards: n < 11 ? 0 : Math.round(lerp(1, 3, t)),
      bigMin: 8, bigMax: Math.round(lerp(10, 14, t)), pBig: 0.3, pPark: 0,
      spread: lerp(0.15, 0.5, t),
      targetWinRate: [clamp(centre - 0.08, 0.26, 1), clamp(centre + 0.08, 0.3, 1)],
      seed: 1000 + n * 37
    };
    return P;
  }
  var k = slot - 40, u = (k - 1) / 19;            // Tricky 1..20, u 0..1
  var tc = lerp(0.13, 0.025, u);
  P = {
    track: 'tricky', number: k,
    columns: k <= 6 ? 3 : (k <= 13 ? 4 : (k % 2 ? 3 : 4)),
    alcoves: k >= 18 ? 4 : 5,
    maxMana: Math.round(lerp(6, 9, u)),
    bigWizards: Math.round(lerp(3, 8, u)),
    bigMin: Math.round(lerp(14, 18, u)), bigMax: Math.round(lerp(22, 30, u)),
    pBig: lerp(0.3, 0.45, u), pPark: lerp(0.1, 0.3, u),
    spread: lerp(0.4, 0.7, u),
    cloakedCount: k >= 6 ? Math.round(lerp(2, 8, (k - 6) / 14)) : 0, cloakedFrom: 1,
    targetWinRate: [clamp(tc - 0.025, 0.01, 0.15), clamp(tc + 0.025, 0.01, 0.15)],
    searchPlayouts: 600, attempts: 100, patience: 40,
    seed: 5000 + k * 53
  };
  if (P.targetWinRate[1] - P.targetWinRate[0] < 0.02) P.targetWinRate[1] = P.targetWinRate[0] + 0.02;
  return P;
}

function listPictures(dir) {
  if (!fs.existsSync(dir)) return [];
  var files = fs.readdirSync(dir).filter(function (f) { return /\.txt$/i.test(f); }).sort();
  var used = {}, out = [];
  files.forEach(function (f) {
    var m = /^(\d+)/.exec(f), slot = m ? parseInt(m[1], 10) : 0;
    if (!(slot >= 1 && slot <= 60) || used[slot]) slot = 0;
    if (slot) used[slot] = true;
    out.push({ file: f, slot: slot });
  });
  var next = 1;
  out.forEach(function (o) { if (!o.slot) { while (used[next]) next++; if (next <= 60) { o.slot = next; used[next] = true; } } });
  return out.filter(function (o) { return o.slot; });
}

function pad(s, n) { s = String(s); while (s.length < n) s += ' '; return s; }
function lpad(s, n) { s = String(s); while (s.length < n) s = ' ' + s; return s; }

function levelToJs(lv) {
  var cols = lv.columns.map(function (col) {
    return '    [' + col.map(function (w) { return '{c:' + w.c + ',m:' + w.m + (w.cloaked ? ',cloaked:true' : '') + '}'; }).join(',') + ']';
  }).join(',\n');
  return '  {id:' + JSON.stringify(lv.id) + ', track:' + JSON.stringify(lv.track) + ', number:' + lv.number +
    ', name:' + JSON.stringify(lv.name) + ', chapter:' + JSON.stringify(lv.chapter) +
    (lv.tip ? ', tip:' + JSON.stringify(lv.tip) : '') + ',\n' +
    '   w:' + lv.w + ', h:' + lv.h + ', alcoves:' + lv.alcoves + ', palette:' + JSON.stringify(lv.palette) + ',\n' +
    '   cells:[\n' + lv.cells.map(function (r) { return '    ' + JSON.stringify(r); }).join(',\n') + '],\n' +
    '   columns:[\n' + cols + '],\n' +
    '   solution:' + JSON.stringify(lv.solution) + ',\n' +
    '   grade:' + JSON.stringify(lv.grade).replace(/"(\w+)":/g, '$1:') + '}';
}

function main() {
  var args = process.argv.slice(2), dir = path.join(__dirname, 'pictures'), out = path.join(ROOT, 'src', '80_levels.js');
  var only = null, quiet = false;
  for (var i = 0; i < args.length; i++) {
    if (args[i] === '--pictures') dir = path.resolve(args[++i]);
    else if (args[i] === '--out') out = path.resolve(args[++i]);
    else if (args[i] === '--only') only = args[++i].split(',').map(Number);
    else if (args[i] === '--quiet') quiet = true;
  }
  var pics = listPictures(dir);
  if (only) pics = pics.filter(function (p) { return only.indexOf(p.slot) >= 0; });
  var levels = [], rows = [], t00 = Date.now();
  var log = quiet ? function () {} : function (s) { console.log(s); };
  log(pad('level', 11) + pad('picture', 22) + pad('size', 7) + lpad('cols', 4) + lpad('clr', 5) + lpad('wiz', 5) +
    lpad('big', 5) + lpad('hid', 4) + lpad('win%', 8) + lpad('peak', 6) + lpad('len', 5) + '  band        ms   notes');
  pics.forEach(function (p) {
    var P = paramsFor(p.slot), t0 = Date.now();
    var pic;
    try { pic = gen.parsePicture(fs.readFileSync(path.join(dir, p.file), 'utf8'), p.file); }
    catch (e) { console.error('skip ' + p.file + ': ' + e.message); return; }
    pic = applyBackdrop(pic, backdropFor(p.slot));
    var res = gen.generate(pic, P);
    var lv = res.level;
    var id = P.track + '-' + (P.number < 10 ? '0' : '') + P.number;
    var full = {
      id: id, track: P.track, number: P.number, name: pic.name, chapter: pic.chapter, tip: P.tip,
      w: lv.w, h: lv.h, alcoves: lv.alcoves, palette: lv.palette, cells: lv.cells, columns: lv.columns,
      solution: lv.solution,
      grade: { winRate: Math.round(res.grade.winRate * 1000) / 1000, peakAlcoves: res.grade.peakAlcoves,
        solutionLength: res.grade.solutionLength }
    };
    levels.push(full);
    var nW = lv.columns.reduce(function (a, c) { return a + c.length; }, 0);
    var big = lv.columns.reduce(function (a, c) { return a + c.filter(function (w) { return w.m > (P.maxMana || 8); }).length; }, 0);
    var row = pad(id, 11) + pad(pic.name.slice(0, 21), 22) + pad(lv.w + 'x' + lv.h, 7) + lpad(lv.columns.length, 4) +
      lpad(lv.palette.length, 5) + lpad(nW, 5) + lpad(big, 5) + lpad(res.hiddenColours, 4) + lpad((res.grade.winRate * 100).toFixed(1), 8) +
      lpad(res.grade.peakAlcoves + (res.grade.peakProven ? '' : '?'), 6) + lpad(res.grade.solutionLength, 5) +
      '  ' + pad(P.targetWinRate.map(function (v) { return Math.round(v * 100); }).join('-') + (res.inBand ? '' : '!'), 9) +
      lpad(Date.now() - t0, 6) + '   ' + res.notes.join('; ');
    rows.push(row); log(row);
  });
  levels.sort(function (a, b) { return (a.track === b.track ? 0 : (a.track === 'calm' ? -1 : 1)) || a.number - b.number; });
  var js = '/* Mosaic Mages - 80_levels.js. GENERATED by tools/gen-levels.js from tools/pictures/*.txt. Do not edit.\n' +
    ' * Level format: see the header of 10_sim.js. cells: one string per row, "." empty, "0".."9" colour index.\n' +
    ' * solution: move tokens, "cN" = send front of column N, "aN" = send the wizard resting in alcove N.\n' +
    ' * grade: random-playout win rate (2000 playouts), minimum peak alcove use, solution length. */\n' +
    '(function (root) {\n  var MM = root.MM || (root.MM = {});\n  MM.LEVELS = [\n' +
    levels.map(levelToJs).join(',\n') + '\n  ];\n' +
    '  if (typeof module !== \'undefined\' && module.exports) module.exports = MM.LEVELS;\n' +
    '})(typeof globalThis !== \'undefined\' ? globalThis : (typeof window !== \'undefined\' ? window : this));\n';
  fs.writeFileSync(out, js);
  log('wrote ' + path.relative(process.cwd(), out) + ': ' + levels.length + ' levels in ' + ((Date.now() - t00) / 1000).toFixed(1) + 's');
  return levels;
}

module.exports = { paramsFor: paramsFor, listPictures: listPictures };
if (require.main === module) main();
