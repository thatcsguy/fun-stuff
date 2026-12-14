#!/usr/bin/env node
/* Headless rules, solver, generator and level tests. Run: node mosaic-mages/tools/test-sim.js
 * Exits non-zero on failure. No framework. */
'use strict';
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');
var MM = require(path.join(ROOT, 'src', '20_solver.js'));
var gen = require('./gen.js');

var failures = 0, passes = 0, section = '';
function ok(cond, msg) {
  if (cond) { passes++; return; }
  failures++; console.log('  FAIL [' + section + '] ' + msg);
}
function eq(a, b, msg) { ok(JSON.stringify(a) === JSON.stringify(b), msg + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'); }
function test(name, fn) {
  section = name;
  var before = failures, t0 = Date.now();
  try { fn(); } catch (e) { failures++; console.log('  FAIL [' + name + '] threw: ' + (e.stack || e)); }
  console.log((failures === before ? 'ok   ' : 'FAIL ') + name + ' (' + (Date.now() - t0) + 'ms)');
}
function shots(ev) { return ev.filter(function (e) { return e.type === 'shot'; }); }
function ending(ev) { return ev.filter(function (e) { return e.type === 'vanish' || e.type === 'rest' || e.type === 'jam'; }); }
function L(rows, columns, alcoves) {
  return { w: rows[0].length, h: rows.length, palette: ['#000', '#f00', '#0f0', '#00f'], cells: rows, columns: columns, alcoves: alcoves == null ? 5 : alcoves };
}
function snapshot(s) {
  return JSON.stringify({ cells: Array.from(s.g.cells), fronts: Array.from(s.g.fronts), left: s.g.left, counts: Array.from(s.g.counts),
    hA: s.g.hA, hB: s.g.hB, colPos: Array.from(s.colPos), alcC: Array.from(s.alcC), alcM: Array.from(s.alcM),
    jammed: s.jammed, won: s.won, jamWizard: s.jamWizard, moves: s.moves });
}

/* ------------------------------------------------------------------ rules */
test('flight path geometry and corners', function () {
  var p = MM.pathPositions(4, 3);
  eq(p.length, 2 * 4 + 2 * 3 + 4, 'path length');
  eq([p[0].x, p[0].y, p[0].side], [-1, 3, 'corner'], 'starts at bottom-left corner');
  eq([p[1].x, p[1].y, p[1].side], [-1, 2, 'left'], 'then up the left side');
  eq([p[4].x, p[4].y, p[4].side], [-1, -1, 'corner'], 'top-left corner');
  eq([p[5].x, p[5].y, p[5].side], [0, -1, 'top'], 'then along the top left to right');
  eq([p[9].x, p[9].y, p[9].side], [4, -1, 'corner'], 'top-right corner');
  eq([p[10].x, p[10].y, p[10].side], [4, 0, 'right'], 'down the right side');
  eq([p[13].x, p[13].y, p[13].side], [4, 3, 'corner'], 'bottom-right corner');
  eq([p[14].x, p[14].y, p[14].side], [3, 3, 'bottom'], 'along the bottom right to left');
  eq([p[17].x, p[17].y], [0, 3], 'last position');
  // a corner never shoots: a 1x1 mosaic is seen from 4 sides only
  var lv = L(['0'], [[{ c: 0, m: 1 }]]);
  var r = MM.send(MM.newState(lv), 'c0');
  var sh = shots(r.events);
  eq(sh.length, 1, 'one shot');
  eq(r.events.filter(function (e) { return e.type === 'step'; }).length, 8, 'eight steps on a 1x1 lap');
  var shotStep = r.events[r.events.indexOf(sh[0]) - 1];
  eq(shotStep.side, 'left', 'first shot from the left side, not the corner');
  r.events.forEach(function (e, i) {
    if (e.type === 'shot') ok(r.events.slice(0, i).reverse().find(function (x) { return x.type === 'step'; }).side !== 'corner', 'no shot from a corner');
  });
});

test('line of sight from all four sides', function () {
  // centre cell colour 0 at (2,2) of a 5x5; block three directions with colour 1 so only one side sees it
  function only(side) {
    var rows = ['.....', '.....', '..0..', '.....', '.....'].map(function (r) { return r.split(''); });
    if (side !== 'left') rows[2][0] = '1';
    if (side !== 'right') rows[2][4] = '1';
    if (side !== 'top') rows[0][2] = '1';
    if (side !== 'bottom') rows[4][2] = '1';
    rows = rows.map(function (r) { return r.join(''); });
    var n1 = rows.join('').split('1').length - 1;
    var lv = L(rows, [[{ c: 0, m: 1 }], [{ c: 1, m: n1 }]]);
    var r = MM.send(MM.newState(lv), 'c0');
    var sh = shots(r.events);
    eq(sh.length, 1, side + ': one shot');
    if (!sh.length) return;
    eq([sh[0].x, sh[0].y, sh[0].c, sh[0].mana], [2, 2, 0, 0], side + ': hits the centre');
    var p = MM.pathPositions(5, 5)[sh[0].pos];
    eq(p.side, side, side + ': fired from the ' + side + ' side');
    eq(ending(r.events)[0].type, 'vanish', side + ': vanishes');
    eq(r.won, false, side + ': not won (blockers left)');
    ok(!r.events.some(function (e) { return e.type === 'win'; }), side + ': no win event');
  }
  ['left', 'top', 'right', 'bottom'].forEach(only);
  // all four blocked: nothing to hit, rests
  var lv = L(['..1..', '.....', '1.0.1', '.....', '..1..'], [[{ c: 0, m: 1 }], [{ c: 1, m: 4 }]]);
  var r = MM.send(MM.newState(lv), 'c0');
  eq(shots(r.events).length, 0, 'buried: no shots');
  eq(ending(r.events)[0], { type: 'rest', alcove: 0, c: 0, m: 1 }, 'buried: rests in alcove 0');
  eq(MM.canHit(MM.newState(lv), 0), false, 'canHit false for buried colour');
  eq(MM.canHit(MM.newState(lv), 1), true, 'canHit true for exposed colour');
});

test('bursts on and off', function () {
  var lv = L(['000'], [[{ c: 0, m: 3 }]]);
  MM.BURST = true;
  var r = MM.send(MM.newState(lv), 'c0');
  var sh = shots(r.events);
  eq(sh.map(function (s) { return [s.x, s.pos, s.burst, s.mana]; }), [[0, 1, 0, 2], [1, 1, 1, 1], [2, 1, 2, 0]], 'burst clears the row from one position');
  eq(r.won, true, 'won');
  eq(r.events[r.events.length - 1].type, 'win', 'win event last');
  MM.BURST = false;
  try {
    r = MM.send(MM.newState(lv), 'c0');
    sh = shots(r.events);
    eq(sh.map(function (s) { return [s.x, s.burst]; }), [[0, 0], [1, 0], [2, 0]], 'no burst: one shot per position (left, then top x=1, top x=2)');
    eq(sh.map(function (s) { return MM.pathPositions(3, 1)[s.pos].side; }), ['left', 'top', 'top'], 'no burst sides');
    // burst stops at a different colour
    var lv2 = L(['0010'], [[{ c: 0, m: 3 }], [{ c: 1, m: 1 }]]);
    MM.BURST = true;
    r = MM.send(MM.newState(lv2), 'c0');
    sh = shots(r.events);
    eq(sh.map(function (s) { return [s.x, MM.pathPositions(4, 1)[s.pos].side]; }), [[0, 'left'], [1, 'left'], [3, 'top']], 'burst stops at another colour');
  } finally { MM.BURST = true; }
});

test('exact mana, rest and vanish', function () {
  var lv = L(['000'], [[{ c: 0, m: 2 }, { c: 0, m: 1 }]]);
  var r = MM.send(MM.newState(lv), 'c0');
  eq(shots(r.events).length, 2, 'mana 2 fires twice');
  eq(ending(r.events)[0].type, 'vanish', 'vanishes at 0');
  eq(MM.cellsLeft(r.state), 1, 'one cell left');
  r = MM.send(r.state, 'c0');
  eq(r.won, true, 'second wizard wins');
  // too much mana: rests with the remainder
  var lv2 = L(['000', '1..'], [[{ c: 0, m: 2 }], [{ c: 0, m: 1 }, { c: 1, m: 1 }]]);
  var s = MM.newState(lv2);
  r = MM.send(s, 'c1');               // c0 m1: hits (0,0)... fires once and vanishes
  eq(ending(r.events)[0].type, 'vanish', 'm1 vanishes');
  var lv3 = L(['00.', '1..'], [[{ c: 0, m: 3 }], [{ c: 1, m: 1 }]]);
  lv3.cells = ['00.', '1..'];
  var t = MM.levelTotals(lv3);
  eq(t.cells, [2, 1, 0, 0], 'levelTotals cells');
  r = MM.send(MM.newState(lv3), 'c0');
  eq(ending(r.events)[0], { type: 'rest', alcove: 0, c: 0, m: 1 }, 'rests with leftover mana in lowest alcove');
  eq(MM.alcoveAt(r.state, 0), { c: 0, m: 1 }, 'alcoveAt');
  eq(MM.freeAlcoves(r.state), 4, 'four free');
});

test('alcove freeing on re-send, lowest free alcove', function () {
  // colour 1 buried behind colour 0 cells; two colour-1 wizards must rest first
  var lv = L(['0000', '0110', '0000'], [[{ c: 1, m: 1 }, { c: 1, m: 1 }, { c: 0, m: 10 }]], 2);
  var s = MM.newState(lv);
  var r = MM.send(s, 'c0'); eq(ending(r.events)[0], { type: 'rest', alcove: 0, c: 1, m: 1 }, 'first rests in 0');
  r = MM.send(r.state, 'c0'); eq(ending(r.events)[0], { type: 'rest', alcove: 1, c: 1, m: 1 }, 'second rests in 1');
  eq(MM.freeAlcoves(r.state), 0, 'alcoves full');
  eq(MM.isSoftJam(r.state), false, 'front wizard can clear and vanish: no soft jam');
  // alcove wizard that cannot hit: take off frees the alcove, it lands back in the lowest free (its own)
  var r2 = MM.send(r.state, 'a1');
  eq(shots(r2.events).length, 0, 'idle alcove send hits nothing');
  eq(ending(r2.events)[0], { type: 'rest', alcove: 1, c: 1, m: 1 }, 'returns to the alcove it freed');
  eq(MM.usefulMoves(r.state).map(MM.moveToken), ['c0'], 'idle alcove sends are not useful');
  eq(MM.legalMoves(r.state).map(MM.moveToken), ['c0', 'a0', 'a1'], 'but they are legal');
  r = MM.send(r.state, 'c0');
  eq(ending(r.events)[0].type, 'vanish', 'ring cleared');
  eq(MM.usefulMoves(r.state).map(MM.moveToken), ['a0', 'a1'], 'resting wizards now useful');
  var lv4 = L(['222', '212', '222'], [[{ c: 1, m: 1 }, { c: 2, m: 8 }]], 3);
  s = MM.newState(lv4);
  r = MM.send(s, 'c0'); eq(ending(r.events)[0].alcove, 0, 'buried colour 1 rests in 0');
  r = MM.send(r.state, 'c0'); eq(ending(r.events)[0].type, 'vanish', 'ring cleared');
  r = MM.send(r.state, 'a0'); eq(ending(r.events)[0].type, 'vanish', 'resting wizard re-sent and vanishes');
  eq(MM.freeAlcoves(r.state), 3, 'alcove freed');
  eq(r.won, true, 'won');
  // explicit lowest-free on re-send: alcoves [A, B], free A by vanishing, re-send B with mana left -> lands in 0
  var lv5 = L(['3330', '3113', '3223', '3333'], [[{ c: 1, m: 2 }, { c: 2, m: 3 }, { c: 3, m: 11 }, { c: 0, m: 1 }]], 5);
  s = MM.newState(lv5);
  r = MM.send(s, 'c0'); eq(ending(r.events)[0].alcove, 0, 'c1 m2 rests 0');
  r = MM.send(r.state, 'c0'); eq(ending(r.events)[0].alcove, 1, 'c2 m3 rests 1');
  r = MM.send(r.state, 'c0'); eq(ending(r.events)[0].type, 'vanish', 'ring cleared');
  r = MM.send(r.state, 'a0'); eq(ending(r.events)[0].type, 'vanish', 'alcove 0 vanishes, freeing 0');
  r = MM.send(r.state, 'a1');
  eq(shots(r.events).length, 2, 'two colour-2 cells');
  eq(ending(r.events)[0], { type: 'rest', alcove: 0, c: 2, m: 1 }, 'lands in lowest free alcove 0 after freeing 1');
});

test('jam and soft jam', function () {
  var lv = L(['000', '010', '020', '000'], [[{ c: 1, m: 1 }, { c: 2, m: 1 }, { c: 0, m: 10 }]], 1);
  var s = MM.newState(lv);
  var r = MM.send(s, 'c0');
  eq(ending(r.events)[0].type, 'rest', 'first buried wizard rests');
  eq(MM.isSoftJam(r.state), true, 'soft jam: resting cannot hit, front would jam');
  var r2 = MM.send(r.state, 'c0');
  eq(r2.jam, true, 'second buried wizard jams');
  eq(ending(r2.events)[0], { type: 'jam', c: 2, m: 1 }, 'jam event');
  eq(r2.state.jammed, true, 'state marked jammed');
  eq(MM.isJammed(r2.state), true, 'isJammed');
  eq(MM.legalMoves(r2.state).length, 0, 'no moves after a jam');
  eq(MM.isSoftJam(r2.state), false, 'hard jam is not a soft jam');
  ok(MM.isSoftJam(s) === false, 'fresh state is not soft-jammed');
  // no useful move at all: columns empty and the resting wizard cannot hit (deliberately inexact level)
  var lv2 = L(['000', '010', '000'], [[{ c: 1, m: 1 }]], 2);
  var t = MM.send(MM.newState(lv2), 'c0').state;
  eq(MM.usefulMoves(t).length, 0, 'no useful moves');
  eq(MM.isSoftJam(t), true, 'no useful moves is a soft jam');
});

test('send never mutates its input; undo by keeping states', function () {
  var lv = L(['0000', '0110', '0000'], [[{ c: 1, m: 1 }, { c: 1, m: 1 }, { c: 0, m: 10 }]], 2);
  var s = MM.newState(lv), states = [s];
  ['c0', 'c0', 'c0', 'a0', 'a1'].forEach(function (mv) {
    var before = snapshot(states[states.length - 1]);
    var r = MM.send(states[states.length - 1], mv);
    eq(snapshot(states[states.length - 1]), before, 'input unchanged by ' + mv);
    states.push(r.state);
  });
  eq(states[5].won, true, 'line wins');
  // replaying a prefix reproduces every field (what undo restores)
  for (var i = 0; i < states.length; i++) eq(snapshot(MM.replay(lv, states[i].moves)), snapshot(states[i]), 'replay of ' + i + ' moves matches');
  eq(states[5].moves, ['c0', 'c0', 'c0', 'a0', 'a1'], 'move tokens recorded');
  var threw = false;
  try { MM.send(states[0], 'a0'); } catch (e) { threw = true; }
  ok(threw, 'illegal move throws');
});

/* ------------------------------------------------------------------ solver */
test('solver finds wins and proves losses', function () {
  var lv = L(['0000', '0110', '0000'], [[{ c: 1, m: 1 }, { c: 1, m: 1 }], [{ c: 0, m: 10 }]], 1);
  var r = MM.solve(MM.newState(lv));
  ok(r.moves && MM.replay(lv, r.moves).won, 'finds a win with one alcove (send the ring first)');
  // lost: two buried wizards ahead of the ring, one alcove
  var lost = L(['000', '010', '020', '000'], [[{ c: 1, m: 1 }, { c: 2, m: 1 }, { c: 0, m: 10 }]], 1);
  r = MM.solve(MM.newState(lost));
  eq([r.moves, r.proven, r.exhausted], [null, true, false], 'proves the lost position lost');
  var h = MM.hint(MM.newState(lost), 200);
  eq(h.noWin, true, 'hint says no win');
  // the same level with two alcoves is fine
  var lv2 = L(['000', '010', '020', '000'], [[{ c: 1, m: 1 }, { c: 2, m: 1 }, { c: 0, m: 10 }]], 2);
  r = MM.solve(MM.newState(lv2));
  eq(r.solution, 'c0 c0 c0 a0 a1', 'two alcoves: win');
  eq(MM.peakAlcoves(lv2, r.solution), 2, 'peak 2');
  var g = MM.grade(lv2, 200);
  eq([g.solved, g.peakAlcoves, g.peakProven], [true, 2, true], 'grade peak');
  // budget runs out -> exhausted
  r = MM.solve(MM.newState(lv2), { maxNodes: 1 });
  eq(r.exhausted, true, 'tiny budget is reported as exhausted');
  // hint: follows stored solution, and searches off it
  lv2.solution = 'c0 c0 c0 a0 a1';
  h = MM.hint(MM.newState(lv2));
  eq(MM.moveToken(h.move), 'c0', 'hint from stored solution');
  var j = MM.hint(MM.send(MM.newState(lv2), 'c0').state, { maxNodes: 1000 });
  ok(j.move && j.fromStored, 'hint follows stored line');
  var resumable = MM.hint(MM.newState(lost), { maxNodes: 0 });
  ok(resumable.unknown || resumable.noWin, 'zero budget is unknown or immediate');
  if (resumable.unknown) eq(MM.hintContinue(resumable.search, 200).noWin, true, 'continued hint proves no win');
});

/* ------------------------------------------------------------------ generator */
function checkLevel(lv, label, solverNodes) {
  var t = MM.levelTotals(lv);
  eq(t.mana, t.cells, label + ': mana per colour equals cells per colour');
  var fin = MM.replay(lv, lv.solution);
  ok(fin.won && fin.illegalAt === undefined, label + ': stored solution wins');
  ok(lv.columns.every(function (c) { return c.length > 0; }), label + ': no empty column');
  ok(lv.columns.every(function (c) { return c.every(function (w) { return w.m > 0; }); }), label + ': every wizard has mana');
  if (solverNodes) {
    var r = MM.solve(MM.newState(lv), { maxNodes: solverNodes });
    ok(!!r.moves && MM.replay(lv, r.moves).won, label + ': solver independently finds a win (' + r.nodes + ' nodes)');
  }
}

test('generator on test pictures', function () {
  var dir = path.join(__dirname, 'test-pictures');
  var files = fs.readdirSync(dir).filter(function (f) { return /\.txt$/.test(f); }).sort();
  ok(files.length >= 3, 'test pictures present');
  var sets = [
    { columns: 3, maxMana: 6, targetWinRate: [0.25, 1], seed: 7, playouts: 300, searchPlayouts: 150, attempts: 10 },
    { columns: 2, maxMana: 8, bigWizards: 3, bigMax: 20, pPark: 0.3, spread: 0.8, cloakedCount: 3, targetWinRate: [0.01, 0.3], seed: 11, playouts: 300, searchPlayouts: 150, attempts: 20 },
    { columns: 1, maxColours: 2, attempts: 0, seed: 3, playouts: 100 }
  ];
  files.forEach(function (f) {
    var pic = gen.parsePicture(fs.readFileSync(path.join(dir, f), 'utf8'), f);
    sets.forEach(function (P, k) {
      var out = gen.generate(pic, P);
      checkLevel(out.level, f + '#' + k, 100000);
      if (P.maxColours) ok(out.level.palette.length <= P.maxColours, f + ': colours limited');
      if (P.cloakedCount) ok(out.level.columns.every(function (c) { return !c[0].cloaked; }), f + ': no cloaked wizard at the front');
      var again = gen.generate(pic, P);
      eq(JSON.stringify(again.level), JSON.stringify(out.level), f + '#' + k + ': deterministic for a fixed seed');
    });
  });
  // the one-rest tutorial shape
  var pic2 = gen.parsePicture(fs.readFileSync(path.join(dir, files[1]), 'utf8'));
  var o2 = gen.generate(pic2, { columns: 1, bigWizards: 1, pBig: 1, pResend: 1, bigMin: 6, bigMax: 12, exactRests: 1, attempts: 0, seed: 5, playouts: 100 });
  checkLevel(o2.level, 'one-rest', 10000);
  eq(MM.parseMoves(o2.level.solution).filter(function (m) { return m.from === 'alcove'; }).length, 1, 'one-rest: exactly one alcove send on the line');
  eq(o2.grade.peakAlcoves, 1, 'one-rest: needs exactly one alcove');
});

test('picture parser', function () {
  var pic = gen.parsePicture('name: X\nchapter: y\npalette: a=#000000 b=#ffffff z=#123456\nrows:\n.ab\nba.\n');
  eq([pic.w, pic.h, pic.palette.length, pic.cells], [3, 2, 2, [-1, 0, 1, 1, 0, -1]], 'parsed, unused colour dropped');
  var threw = false;
  try { gen.parsePicture('palette: a=#000\nrows:\naa\na\n'); } catch (e) { threw = true; }
  ok(threw, 'ragged rows rejected');
});

/* ------------------------------------------------------------------ shipped levels */
var levelsFile = path.join(ROOT, 'src', '80_levels.js');
if (fs.existsSync(levelsFile)) {
  test('shipped levels (src/80_levels.js)', function () {
    var levels = require(levelsFile);
    ok(Array.isArray(levels) && levels.length > 0, 'levels present');
    var ids = {};
    levels.forEach(function (lv) {
      ok(!ids[lv.id], lv.id + ': unique id'); ids[lv.id] = 1;
      checkLevel(lv, lv.id, 300000);
      var A = lv.alcoves;
      ok(A === 4 || A === 5, lv.id + ': 4 or 5 alcoves');
      ok(lv.columns.length >= 1 && lv.columns.length <= 5, lv.id + ': 1-5 columns');
      if (lv.track === 'calm') ok(lv.columns.every(function (c) { return c.every(function (w) { return !w.cloaked; }); }), lv.id + ': no cloaked wizards in Calm');
      if (lv.track === 'tricky' && lv.number < 6) ok(lv.columns.every(function (c) { return c.every(function (w) { return !w.cloaked; }); }), lv.id + ': no cloaked before Tricky 6');
    });
    var c1 = levels.filter(function (l) { return l.id === 'calm-01'; })[0];
    if (c1) {
      eq(c1.columns.length, 1, 'calm-01: one column');
      ok(new Set([].concat.apply([], c1.columns).map(function (w) { return w.c; })).size <= 3, 'calm-01: at most three colours of wizards');
      eq(c1.grade.peakAlcoves, 0, 'calm-01: no alcove needed');
    }
    var c2 = levels.filter(function (l) { return l.id === 'calm-02'; })[0];
    if (c2) eq(c2.grade.peakAlcoves, 1, 'calm-02: forces exactly one rest');
    var c3 = levels.filter(function (l) { return l.id === 'calm-03'; })[0];
    if (c3) eq(c3.columns.length, 2, 'calm-03: two columns');
    // trend report (informational): grade should generally fall through each track
    ['calm', 'tricky'].forEach(function (tr) {
      var g = levels.filter(function (l) { return l.track === tr; }).map(function (l) { return l.grade.winRate; });
      if (g.length < 4) return;
      var h = Math.floor(g.length / 2), a = 0, b = 0;
      for (var i = 0; i < h; i++) a += g[i];
      for (i = h; i < g.length; i++) b += g[i];
      console.log('     ' + tr + ': mean win rate first half ' + (a / h * 100).toFixed(1) + '%, second half ' + (b / (g.length - h) * 100).toFixed(1) + '%');
      if (tr === 'calm') ok(g.slice(3).every(function (x) { return x > 0.25; }), 'calm win rates above 25% (after the tutorial)');
    });
  });
}

console.log((failures ? 'FAILED' : 'PASSED') + ': ' + passes + ' checks passed, ' + failures + ' failed');
process.exit(failures ? 1 : 0);
