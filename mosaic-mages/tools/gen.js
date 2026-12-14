#!/usr/bin/env node
/* Mosaic Mages level generator (Node only, build time). PLAN.md section 4.2.
 *
 *   const gen = require('./gen.js');
 *   const pic = gen.parsePicture(text);            // {name, chapter, w, h, palette, cells, keys}
 *   const out = gen.generate(pic, params);         // {level, grade, inBand, tries, notes}
 *
 * params (all optional):
 *   columns 3        number of wizard columns (K)
 *   alcoves 5        resting places
 *   maxMana 8        cap on an ordinary wizard's mana (it gets exactly what one lap hits, up to this)
 *   bigWizards 0     how many "big" wizards the intended line may create: they get mana for more than one
 *                    lap, rest in an alcove and are re-sent later (this is what makes alcove pressure)
 *   bigMin 12, bigMax 30   target total mana range for a big wizard
 *   pBig 0.35        chance a new wizard becomes big while big wizards remain and an alcove is spare
 *   pPark 0          chance a big wizard is sent before its colour is exposed at all (first lap hits nothing)
 *   pResend 0.5      chance the intended line re-sends a resting big wizard as soon as it can hit
 *   spread 0.3       dealing: 0 = round robin (columns stay in step, easy), 1 = random column per wizard
 *   cloakedCount 0, cloakedFrom 1   number of cloaked wizards, never within the first cloakedFrom of a column
 *   maxColours       merge rarest colours into the nearest kept one (tutorial)
 *   exactRests       if set, the intended line must contain exactly this many rests (tutorial)
 *   targetWinRate [0, 1]   random-playout win-rate band to steer into
 *   patience 30 (stop a plan's steering after this many steps without getting closer to the band),
 *   restartPatience 2 (stop after this many fresh plans that did not beat the best so far)
 *   seed 1, attempts 60 (perturbation steps per plan), restarts 6 (fresh plans; each one after a miss
 *                    nudges spread / bigWizards / pPark / pBig towards the band)
 *   searchPlayouts 400 (while steering), playouts 2000 (final grade), maxNodes 40000 (solver per check)
 * Deterministic for a fixed seed. If the band is not reached the closest solvable level is returned
 * with inBand = false.
 */
'use strict';
var path = require('path');
var MM = require(path.join(__dirname, '..', 'src', '20_solver.js'));

var G = MM._grid;

/* ---------------- pictures ---------------- */
function parsePicture(text, fileName) {
  var lines = text.replace(/\r/g, '').split('\n');
  var pic = { name: '', chapter: '', palette: [], keys: [], rows: [] }, inRows = false;
  for (var i = 0; i < lines.length; i++) {
    var ln = lines[i];
    if (inRows) { if (ln.trim().length) pic.rows.push(ln.trim()); continue; }
    var m = /^\s*([a-zA-Z]+)\s*:\s*(.*)$/.exec(ln);
    if (!m) continue;
    var key = m[1].toLowerCase(), val = m[2].trim();
    if (key === 'name') pic.name = val;
    else if (key === 'chapter') pic.chapter = val;
    else if (key === 'palette') {
      val.split(/\s+/).forEach(function (tok) {
        var mm = /^(.)=(#[0-9a-fA-F]{3,8})$/.exec(tok);
        if (!mm) throw new Error((fileName || '') + ': bad palette entry ' + tok);
        pic.keys.push(mm[1]); pic.palette.push(mm[2].toLowerCase());
      });
    } else if (key === 'rows') inRows = true;
  }
  if (!pic.rows.length) throw new Error((fileName || '') + ': no rows');
  pic.h = pic.rows.length; pic.w = pic.rows[0].length;
  pic.cells = [];
  pic.rows.forEach(function (r, y) {
    if (r.length !== pic.w) throw new Error((fileName || '') + ': row ' + y + ' has length ' + r.length + ', expected ' + pic.w);
    for (var x = 0; x < pic.w; x++) {
      var ch = r.charAt(x);
      if (ch === '.') { pic.cells.push(-1); continue; }
      var k = pic.keys.indexOf(ch);
      if (k < 0) throw new Error((fileName || '') + ': unknown key ' + ch + ' at ' + x + ',' + y);
      pic.cells.push(k);
    }
  });
  // drop palette entries that are unused and renumber
  var used = pic.palette.map(function (_, k) { return pic.cells.indexOf(k) >= 0; });
  if (used.some(function (u) { return !u; })) {
    var map = [], pal = [], keys = [];
    used.forEach(function (u, k) { if (u) { map[k] = pal.length; pal.push(pic.palette[k]); keys.push(pic.keys[k]); } });
    pic.cells = pic.cells.map(function (v) { return v < 0 ? -1 : map[v]; });
    pic.palette = pal; pic.keys = keys;
  }
  if (!pic.name && fileName) pic.name = path.basename(fileName, '.txt');
  return pic;
}

function hexRgb(h) {
  h = h.replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
/* Merge the rarest colours into the nearest remaining one until at most n remain. */
function limitColours(pic, n) {
  var notes = [];
  pic = JSON.parse(JSON.stringify(pic));
  while (pic.palette.length > n) {
    var counts = pic.palette.map(function (_, k) { return pic.cells.filter(function (v) { return v === k; }).length; });
    var rare = 0;
    counts.forEach(function (c, k) { if (c < counts[rare]) rare = k; });
    var rgb = hexRgb(pic.palette[rare]), best = -1, bd = 1e9;
    pic.palette.forEach(function (p, k) {
      if (k === rare) return;
      var q = hexRgb(p), d = (q[0] - rgb[0]) * (q[0] - rgb[0]) + (q[1] - rgb[1]) * (q[1] - rgb[1]) + (q[2] - rgb[2]) * (q[2] - rgb[2]);
      if (d < bd) { bd = d; best = k; }
    });
    notes.push('merged colour ' + pic.palette[rare] + ' (' + counts[rare] + ' cells) into ' + pic.palette[best]);
    pic.cells = pic.cells.map(function (v) { return v === rare ? best : (v > rare ? v - 1 : v); });
    pic.palette.splice(rare, 1); pic.keys.splice(rare, 1);
  }
  return { pic: pic, notes: notes };
}

/* Colours with no exposed cell in the full picture: the main source of difficulty. Pictures where
 * every colour shows from some side cannot be made hard for random play. */
function hiddenColours(pic) {
  var ctx = MM._makeCtx(pic.w, pic.h, pic.palette.length);
  var g = G.init(ctx, Int8Array.from(pic.cells), pic.palette.length), m = G.exposedMask(ctx, g), n = 0;
  for (var c = 0; c < pic.palette.length; c++) if (!((m >> c) & 1)) n++;
  return n;
}

/* ---------------- phase 1: the intended line ---------------- */
/* Returns {wizards: [{id, c, m, big}], sends: [{id, alc: bool}], peak} or null. */
function plan(pic, P, rnd) {
  var nColours = pic.palette.length;
  var ctx = MM._makeCtx(pic.w, pic.h, nColours);
  var g = G.init(ctx, Int8Array.from(pic.cells), nColours);
  var wizards = [], sends = [], open = [], bigLeft = P.bigWizards, peak = 0, rests = 0, guard = 0;
  function pick(arr) { return arr[(rnd() * arr.length) | 0]; }
  function trial(c, mana) { var t = MM._cloneGrid(g); var left = G.lapFast(ctx, t, c, mana, MM.BURST); return { t: t, hits: mana - left, left: left }; }
  function resend(wz) {
    var capLeft = wz.cap - wz.m;
    var left = G.lapFast(ctx, g, wz.c, capLeft, MM.BURST);
    wz.m += capLeft - left;
    sends.push({ id: wz.id, alc: true });
    var close = left === 0 || g.counts[wz.c] === 0 || wz.m >= wz.target || rnd() < P.pClose;
    if (P.exactRests != null) close = true;
    if (close) { wz.open = false; open.splice(open.indexOf(wz), 1); }
  }
  while (g.left > 0) {
    if (++guard > 5000) return null;
    var mask = G.exposedMask(ctx, g), E = [], c;
    for (c = 0; c < nColours; c++) if ((mask >> c) & 1) E.push(c);
    var cands = open.filter(function (w) { return (mask >> w.c) & 1; });
    if (cands.length && rnd() < P.pResend) { resend(pick(cands)); continue; }
    // optional parking: a big wizard sent before its colour shows
    if (bigLeft > 0 && open.length < P.alcoves - 1 && P.pPark > 0 && rnd() < P.pPark) {
      var hidden = [];
      for (c = 0; c < nColours; c++) if (!((mask >> c) & 1) && g.counts[c] > 0 && !open.some(function (w) { return w.c === c; })) hidden.push(c);
      if (hidden.length) {
        c = pick(hidden);
        var pw = { id: wizards.length, c: c, m: 0, big: true, open: true, cap: P.bigMax,
          target: Math.min(g.counts[c], P.bigMin + ((rnd() * (P.bigMax - P.bigMin + 1)) | 0)) };
        wizards.push(pw); open.push(pw); sends.push({ id: pw.id, alc: false }); bigLeft--; rests++;
        if (open.length > peak) peak = open.length;
        continue;
      }
    }
    c = pick(E);
    var ow = null;
    for (var j = 0; j < open.length; j++) if (open[j].c === c) ow = open[j];
    if (ow) {
      // never let a new wizard take the last cells of a colour an open wizard still needs
      var tr = trial(c, P.maxMana);
      if (tr.t.counts[c] === 0 || rnd() < 0.5) { resend(ow); continue; }
    }
    var wantBig = !ow && bigLeft > 0 && open.length < P.alcoves - 1 && rnd() < P.pBig;
    if (wantBig) {
      var tb = trial(c, P.bigMax);
      if (tb.left > 0 && tb.t.counts[c] > 0) {
        g = tb.t;
        var bw = { id: wizards.length, c: c, m: tb.hits, big: true, open: true, cap: P.bigMax,
          target: Math.max(tb.hits + 1, P.bigMin + ((rnd() * (P.bigMax - P.bigMin + 1)) | 0)) };
        wizards.push(bw); open.push(bw); sends.push({ id: bw.id, alc: false }); bigLeft--; rests++;
        if (open.length > peak) peak = open.length;
        continue;
      }
    }
    var tn = trial(c, P.maxMana);
    g = tn.t;
    wizards.push({ id: wizards.length, c: c, m: tn.hits, big: false, open: false });
    sends.push({ id: wizards.length - 1, alc: false });
  }
  if (open.length) return null;
  if (P.exactRests != null && rests !== P.exactRests) return null;
  return { wizards: wizards, sends: sends, peak: peak };
}

/* ---------------- phase 2: deal into columns ---------------- */
function deal(planned, K, spread, rnd) {
  var cols, tries = 0;
  do {
    cols = [];
    for (var k = 0; k < K; k++) cols.push([]);
    var rr = (rnd() * K) | 0;
    planned.wizards.forEach(function (w) {
      var k = rnd() < spread ? (rnd() * K) | 0 : (rr++ % K);
      cols[k].push(w.id);
    });
  } while (cols.some(function (c) { return !c.length; }) && ++tries < 50 && planned.wizards.length >= K);
  return cols.filter(function (c) { return c.length; });
}

function buildLevel(pic, cols, wizById, P) {
  return {
    w: pic.w, h: pic.h, palette: pic.palette.slice(), cells: pic.cells.slice(),
    columns: cols.map(function (col) { return col.map(function (id) { var w = wizById[id]; return { c: w.c, m: w.m }; }); }),
    alcoves: P.alcoves
  };
}

/* Replay the planned sends on the real rules to get move tokens; null if the line fails. */
function lineFor(level, planned, cols) {
  var where = {}, idxInCol = {};
  cols.forEach(function (col, k) { col.forEach(function (id, i) { where[id] = k; idxInCol[id] = i; }); });
  var s = MM.newState(level), alcId = [], moves = [];
  for (var a = 0; a < level.alcoves; a++) alcId.push(-1);
  for (var i = 0; i < planned.sends.length; i++) {
    var sd = planned.sends[i], mv;
    if (!sd.alc) {
      var k = where[sd.id];
      if (s.colPos[k] !== idxInCol[sd.id]) return null;
      mv = { from: 'col', i: k };
    } else {
      var at = alcId.indexOf(sd.id);
      if (at < 0) return null;
      mv = { from: 'alcove', i: at }; alcId[at] = -1;
    }
    var r = MM.send(s, mv);
    s = r.state; moves.push(MM.moveToken(mv));
    if (r.jam) return null;
    var rest = r.events[r.events.length - (r.won ? 2 : 1)];
    if (rest.type === 'rest') alcId[rest.alcove] = sd.id;
  }
  return s.won ? moves.join(' ') : null;
}

/* ---------------- phase 3: perturbation ---------------- */
function cloneCols(cols) { return cols.map(function (c) { return c.map(function (w) { return { c: w.c, m: w.m }; }); }); }

function mutate(cols, dir, P, rnd) {
  var nc = cloneCols(cols), k, i, tries;
  var r0 = rnd(), kind;
  if (dir > 0) kind = r0 < 0.35 ? 'advance' : (r0 < 0.65 ? 'merge' : (r0 < 0.85 ? 'swap' : 'move'));
  else kind = r0 < 0.35 ? 'retreat' : (r0 < 0.65 ? 'split' : (r0 < 0.85 ? 'swap' : 'move'));
  for (tries = 0; tries < 20; tries++) {
    k = (rnd() * nc.length) | 0;
    var col = nc[k];
    if (kind === 'swap') {
      if (col.length < 2) continue;
      i = (rnd() * (col.length - 1)) | 0;
      if (col[i].c === col[i + 1].c) continue;
      var t = col[i]; col[i] = col[i + 1]; col[i + 1] = t;
      return { cols: nc, kind: kind };
    }
    if (kind === 'advance' || kind === 'retreat') {
      if (col.length < 2) continue;
      var from, to;
      if (kind === 'advance') { from = 1 + ((rnd() * (col.length - 1)) | 0); to = (rnd() * from) | 0; }
      else { from = (rnd() * (col.length - 1)) | 0; to = from + 1 + ((rnd() * Math.min(6, col.length - 1 - from)) | 0); }
      var wz = col.splice(from, 1)[0];
      col.splice(to, 0, wz);
      return { cols: nc, kind: kind };
    }
    if (kind === 'merge') {
      if (col.length < 2) continue;
      i = (rnd() * col.length) | 0;
      for (var j = i + 1; j < Math.min(col.length, i + 8); j++) {
        if (col[j].c === col[i].c && col[i].m + col[j].m <= P.mergeMax) {
          col[i].m += col[j].m; col.splice(j, 1);
          return { cols: nc, kind: kind };
        }
      }
      continue;
    }
    if (kind === 'split') {
      i = (rnd() * col.length) | 0;
      if (col[i].m < 4) continue;
      var a = 1 + ((rnd() * (col[i].m - 1)) | 0);
      col.splice(i + 1, 0, { c: col[i].c, m: col[i].m - a }); col[i].m = a;
      return { cols: nc, kind: kind };
    }
    if (kind === 'move') {
      if (nc.length < 2 || col.length < 2) continue;
      i = (rnd() * col.length) | 0;
      var k2 = (k + 1 + ((rnd() * (nc.length - 1)) | 0)) % nc.length;
      var w = col.splice(i, 1)[0];
      var at = Math.min(nc[k2].length, Math.round(i * nc[k2].length / Math.max(1, col.length + 1)) + ((rnd() * 3) | 0) - 1);
      nc[k2].splice(Math.max(0, at), 0, w);
      return { cols: nc, kind: kind };
    }
  }
  return null;
}

function bandDist(r, band) { return r < band[0] ? band[0] - r : (r > band[1] ? r - band[1] : 0); }

function defaults(p) {
  var P = {
    columns: 3, alcoves: 5, maxMana: 8, bigWizards: 0, bigMin: 12, bigMax: 30, pBig: 0.35, pPark: 0,
    pResend: 0.5, pClose: 0.25, spread: 0.3, cloakedCount: 0, cloakedFrom: 1, maxColours: 0, exactRests: null,
    targetWinRate: [0, 1], seed: 1, attempts: 60, restarts: 6, searchPlayouts: 400, playouts: 2000, maxNodes: 40000,
    mergeMax: null, peakNodes: 40000, patience: 30, restartPatience: 2
  };
  for (var k in p) if (p[k] !== undefined) P[k] = p[k];
  if (P.mergeMax == null) P.mergeMax = Math.max(P.maxMana, P.bigWizards > 0 ? P.bigMax : P.maxMana);
  return P;
}

function generate(picIn, params) {
  var P = defaults(params || {});
  var notes = [];
  var pic = picIn;
  if (P.maxColours && pic.palette.length > P.maxColours) {
    var lc = limitColours(pic, P.maxColours); pic = lc.pic; notes = notes.concat(lc.notes);
  }
  var band = P.targetWinRate, best = null, tries = 0, staleRestarts = 0;
  // steer into a slightly narrower band so the 2000-playout final grade lands inside the real one
  var mg = (band[1] - band[0]) * 0.2, steer = [band[0] + (band[0] > 0 ? mg : 0), band[1] - (band[1] < 1 ? mg : 0)];
  for (var rs = 0; rs < P.restarts; rs++) {
    var rnd = MM.rng((P.seed * 1000003 + rs * 7919) >>> 0);
    var planned = null;
    for (var pt = 0; pt < 200 && !planned; pt++) planned = plan(pic, P, rnd);
    if (!planned) continue;
    var wizById = {};
    planned.wizards.forEach(function (w) { wizById[w.id] = w; });
    var cols = deal(planned, Math.min(P.columns, planned.wizards.length), P.spread, rnd);
    var level = buildLevel(pic, cols, wizById, P);
    var sol = lineFor(level, planned, cols);
    if (!sol) throw new Error('internal: intended line failed for ' + pic.name);
    level.solution = sol;
    var rate = MM.playouts(level, P.searchPlayouts, P.seed);
    var cur = { columns: level.columns, solution: sol, rate: rate };
    var noMutate = P.attempts <= 0;
    var stale = 0;
    for (var at = 0; at < P.attempts && bandDist(cur.rate, steer) > 0 && stale < P.patience; at++) {
      tries++; stale++;
      var dir = cur.rate > steer[1] ? 1 : -1;
      var mu = mutate(cur.columns, dir, P, rnd);
      if (!mu) continue;
      var cand = { w: pic.w, h: pic.h, palette: pic.palette, cells: pic.cells, columns: mu.cols, alcoves: P.alcoves };
      var r = MM.solve(MM.newState(cand), { maxNodes: P.maxNodes });
      if (!r.moves) continue;
      var cr = MM.playouts(cand, P.searchPlayouts, P.seed);
      var dn = bandDist(cr, steer), dc = bandDist(cur.rate, steer);
      if (dn < dc) stale = 0;
      if (dn < dc || (dn === dc && mu.kind !== 'merge' && mu.kind !== 'split' && rnd() < 0.3)) cur = { columns: mu.cols, solution: r.solution, rate: cr };
    }
    var d = bandDist(cur.rate, steer);
    if (!best || d < best.d - 1e-9) { best = { d: d, cur: cur, pic: pic }; staleRestarts = 0; } else staleRestarts++;
    if (d === 0 || noMutate || staleRestarts >= P.restartPatience) break;
    // steer the next fresh plan by its parameters
    if (cur.rate > steer[1]) {
      P.spread = Math.min(1, P.spread + 0.2); P.bigWizards += 1; P.pPark = Math.min(0.4, P.pPark + 0.1);
      P.pBig = Math.min(0.6, P.pBig + 0.1); P.mergeMax = Math.max(P.mergeMax, P.bigMax);
    } else {
      P.spread = Math.max(0, P.spread - 0.2); P.bigWizards = Math.max(0, P.bigWizards - 1); P.pPark = Math.max(0, P.pPark - 0.1);
    }
  }
  if (!best) throw new Error('could not plan a line for ' + pic.name);
  var lv = {
    w: pic.w, h: pic.h, palette: pic.palette.slice(), cells: MM.cellsToRows(pic.cells, pic.w, pic.h),
    columns: best.cur.columns, alcoves: P.alcoves, solution: best.cur.solution
  };
  // cloaked wizards (presentation only, does not change the grade)
  if (P.cloakedCount > 0) {
    var crnd = MM.rng(P.seed * 31 + 7), slots = [];
    lv.columns.forEach(function (col, k) { col.forEach(function (w, i) { if (i >= P.cloakedFrom) slots.push(w); }); });
    for (var n = 0; n < P.cloakedCount && slots.length; n++) slots.splice((crnd() * slots.length) | 0, 1)[0].cloaked = true;
  }
  var grade = MM.grade(lv, P.playouts, { seed: P.seed, maxNodes: P.maxNodes * 5, peakNodes: P.peakNodes });
  if (grade.solution) lv.solution = grade.solution;
  var fin = MM.replay(lv, lv.solution);
  if (!fin.won) throw new Error('internal: stored solution does not win for ' + pic.name);
  return { level: lv, grade: grade, inBand: bandDist(grade.winRate, band) === 0, tries: tries, notes: notes,
    hiddenColours: hiddenColours(pic) };
}

module.exports = { parsePicture: parsePicture, hiddenColours: hiddenColours, generate: generate, limitColours: limitColours, plan: plan, MM: MM };

if (require.main === module) {
  var fs = require('fs');
  var file = process.argv[2];
  if (!file) { console.error('usage: node gen.js picture.txt [json-params]'); process.exit(1); }
  var pic = parsePicture(fs.readFileSync(file, 'utf8'), file);
  var t0 = Date.now();
  var out = generate(pic, process.argv[3] ? JSON.parse(process.argv[3]) : {});
  console.log(JSON.stringify(out.level));
  console.error(pic.name, pic.w + 'x' + pic.h, 'win', out.grade.winRate, 'peak', out.grade.peakAlcoves,
    'len', out.grade.solutionLength, 'inBand', out.inBand, (Date.now() - t0) + 'ms');
}
