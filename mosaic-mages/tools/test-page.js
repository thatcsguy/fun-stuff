#!/usr/bin/env node
/* Mosaic Mages page tests (Playwright + Chromium). Run: node mosaic-mages/tools/test-page.js
 * Serves mosaic-mages/ from a tiny local static server, drives the built index.html at a 390x844
 * touch viewport (deviceScaleFactor 2), and writes screenshots to /tmp/mm-shots/.
 * Exits non-zero on any failure. Build first: bash mosaic-mages/build.sh */
'use strict';
var http = require('http');
var fs = require('fs');
var path = require('path');
var chromium = require('playwright').chromium;

var ROOT = path.join(__dirname, '..');
var SHOTS = process.env.MM_SHOTS || '/tmp/mm-shots';
var MM = require(path.join(ROOT, 'src', '20_solver.js'));
require(path.join(ROOT, 'src', '80_levels.js'));
var LEVELS = MM.LEVELS;

var failures = 0, passes = 0;
function ok(cond, msg) { if (cond) { passes++; return; } failures++; console.log('  FAIL ' + msg); }
async function step(name, fn) {
  var before = failures, t0 = Date.now();
  try { await fn(); } catch (e) { failures++; console.log('  FAIL [' + name + '] threw: ' + (e && e.stack || e)); }
  console.log((failures === before ? 'ok   ' : 'FAIL ') + name + ' (' + (Date.now() - t0) + 'ms)');
}

/* ---------- static server ---------- */
var TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
var served = [];
var server = http.createServer(function (req, res) {
  var p = decodeURIComponent(req.url.split('?')[0]);
  served.push(p);
  if (p.endsWith('/')) p += 'index.html';
  var f = path.join(ROOT, p);
  if (f.indexOf(ROOT) !== 0 || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' });
  res.end(fs.readFileSync(f));
});

var ALLOWED = { '/': 1, '/index.html': 1, '/sw.js': 1, '/manifest.webmanifest': 1 };

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

async function newPage(browser, base, opts) {
  opts = opts || {};
  var ctx = await browser.newContext({ viewport: { width: opts.w || 390, height: opts.h || 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  var page = await ctx.newPage();
  page.__errors = [];
  page.on('console', function (m) { if (m.type() === 'error') page.__errors.push('console: ' + m.text()); });
  page.on('pageerror', function (e) { page.__errors.push('pageerror: ' + e.message); });
  ctx.on('request', function (r) {
    var u = r.url();
    if (u.indexOf('data:') === 0 || u.indexOf('blob:') === 0) return;
    var parsed = new URL(u);
    if (parsed.origin !== new URL(base).origin || !ALLOWED[parsed.pathname]) page.__errors.push('unexpected request: ' + u);
  });
  page.__ctx = ctx;
  return page;
}
function noErrors(page, label) {
  ok(page.__errors.length === 0, label + ': no console/page errors or stray requests' + (page.__errors.length ? ' -> ' + page.__errors.slice(0, 5).join(' | ') : ''));
  page.__errors.length = 0;
}
async function waitFor(page, fnSrc, arg, timeout) {
  await page.waitForFunction(fnSrc, arg, { timeout: timeout || 15000, polling: 50 });
}
async function idle(page) { await waitFor(page, function () { return !window.__mm.busy(); }, null, 30000); }
async function st(page) { return page.evaluate(function () { return window.__mm.state(); }); }
async function tapMove(page, tok) {
  var lay = await page.evaluate(function () { return window.__mm.layout(); });
  var k = parseInt(tok.slice(1), 10);
  var p = tok[0] === 'c' ? lay.cols[k] : lay.alcoves[k];
  await page.touchscreen.tap(p.x, p.y);
}
async function tapSel(page, sel) {
  var box = await page.locator(sel).boundingBox();
  if (!box) throw new Error('no box for ' + sel);
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
}
async function visible(page, sel) { return page.evaluate(function (s) { var e = document.querySelector(s); return !!e && e.offsetParent !== null && getComputedStyle(e).display !== 'none'; }, sel); }
async function shot(page, name) { await page.screenshot({ path: path.join(SHOTS, name + '.png') }); }

/* Find a move list for `level` whose last move hard-jams, from a position that is not already a soft jam. */
function findJam(level) {
  var rnd = MM.rng(99);
  for (var t = 0; t < 4000; t++) {
    var s = MM.newState(level), moves = [];
    for (var n = 0; n < 200; n++) {
      var legal = MM.usefulMoves(s);
      if (!legal.length) break;
      var mv = legal[(rnd() * legal.length) | 0];
      var r = MM.send(s, mv);
      if (r.jam) {
        if (!MM.isSoftJam(s) && mv.from === 'col') return { prefix: moves, last: MM.moveToken(mv) };
        break;
      }
      moves.push(MM.moveToken(mv));
      s = r.state;
      if (s.won || MM.isSoftJam(s)) break;
    }
  }
  return null;
}

/* A move list for `level` after which no win is possible (solver-proven), without a jam or soft jam. */
function findNoWin(level) {
  var rnd = MM.rng(5);
  for (var t = 0; t < 300; t++) {
    var s = MM.newState(level), moves = [];
    for (var n = 0; n < 60; n++) {
      var u = MM.usefulMoves(s);
      if (!u.length) break;
      var mv = u[(rnd() * u.length) | 0], r = MM.send(s, mv);
      if (r.jam || r.state.won) break;
      s = r.state; moves.push(MM.moveToken(mv));
      if (MM.isSoftJam(s)) break;
      if (MM.solve(s, { maxNodes: 50000 }).proven) return moves;
    }
  }
  return null;
}

(async function main() {
  fs.mkdirSync(SHOTS, { recursive: true });
  await new Promise(function (r) { server.listen(0, '127.0.0.1', r); });
  var base = 'http://127.0.0.1:' + server.address().port + '/';
  var browser = await chromium.launch();
  var page = await newPage(browser, base);
  var T0 = Date.now();

  await step('load and home screen', async function () {
    await page.goto(base);
    await page.waitForSelector('#home.on .tile.next');
    ok(await page.evaluate(function () { return typeof window.__mm === 'object' && window.MM.LEVELS.length === 60; }), 'hooks and 60 levels present');
    ok(await page.locator('.chap').count() === 4, 'four Calm chapters on the home track');
    ok(await page.locator('.tile').count() === 40, '40 Calm tiles');
    await sleep(300);
    await shot(page, '01-home');
    noErrors(page, 'home');
  });

  await step('Calm 1 by real taps reaches the win panel', async function () {
    await tapSel(page, '.tile.next');
    await page.waitForSelector('#level.on');
    var lv = await page.evaluate(function () { return window.__mm.level(); });
    ok(lv.id === 'calm-01', 'opened calm-01 from the tile (got ' + lv.id + ')');
    ok(await visible(page, '#tip'), 'tutorial tip shown on Calm 1');
    var sol = lv.solution.split(' ');
    for (var i = 0; i < sol.length; i++) {
      await tapMove(page, sol[i]);
      // tap two in a row now and then to exercise the queue
      if (i % 3 !== 0) await idle(page);
      var s = await st(page);
      ok(s.moves.length === i + 1, 'tap ' + (i + 1) + ' registered (moves=' + s.moves.length + ')');
    }
    await page.waitForSelector('#winVeil.on', { timeout: 20000 });
    var s2 = await st(page);
    ok(s2.won && s2.cellsLeft === 0, 'mosaic cleared');
    ok((await page.evaluate(function () { return window.__mm.solved(); })).indexOf('calm-01') >= 0, 'calm-01 saved as solved');
    await sleep(400);
    await shot(page, '05-win');
    noErrors(page, 'calm-01');
  });

  await step('undo and restart', async function () {
    await page.evaluate(function () { window.__mm.setSpeed(2); window.__mm.goto('calm-04'); });
    await page.waitForSelector('#level.on');
    var sol = (await page.evaluate(function () { return window.__mm.level().solution; })).split(' ');
    await tapMove(page, sol[0]); await idle(page);
    await tapMove(page, sol[1]); await idle(page);
    var a = await st(page);
    ok(a.moves.length === 2, 'two sends made');
    await tapSel(page, '#btnUndo');
    var b = await st(page);
    ok(b.moves.length === 1 && b.moves[0] === sol[0], 'undo removed the last send');
    // undo during a flight skips the animation first
    await tapMove(page, sol[1]);
    await sleep(60);
    ok((await st(page)).busy, 'flight in progress');
    await tapSel(page, '#btnUndo');
    var c = await st(page);
    ok(c.moves.length === 1 && !c.busy, 'undo mid-flight: animation skipped and send undone');
    await tapMove(page, sol[1]); await idle(page);
    await tapSel(page, '#btnMenu');
    await page.waitForSelector('#menuVeil.on');
    await tapSel(page, '#menuRestart');
    var d = await st(page);
    ok(d.moves.length === 0 && !d.busy && d.panel === null, 'restart resets to the fresh puzzle');
    var fresh = await page.evaluate(function () { return window.MM.cellsLeft(window.MM.newState(window.MM.LEVELS[3])); });
    ok(d.cellsLeft === fresh, 'all cells back after restart');
    noErrors(page, 'undo/restart');
  });

  await step('reload mid-level resumes the same state', async function () {
    await page.evaluate(function () { window.__mm.goto('calm-06'); });
    var sol = (await page.evaluate(function () { return window.__mm.level().solution; })).split(' ');
    for (var i = 0; i < 6; i++) { await tapMove(page, sol[i]); if (i % 2) await idle(page); }
    await idle(page);
    var before = await st(page);
    await page.reload();
    await page.waitForSelector('#level.on');
    await idle(page);
    var after = await st(page);
    ok(after.id === 'calm-06', 'reload opened the same level');
    ok(JSON.stringify([after.moves, after.cellsLeft, after.colPos, after.alcoves]) === JSON.stringify([before.moves, before.cellsLeft, before.colPos, before.alcoves]),
      'same moves, cells, columns and alcoves after reload');
    noErrors(page, 'reload');
  });

  await step('jam shows the Jammed panel and Undo recovers', async function () {
    var lvl = LEVELS.filter(function (l) { return l.id === 'calm-12'; })[0];
    var jam = findJam(lvl);
    ok(!!jam, 'found a jamming line for calm-12');
    if (!jam) return;
    await page.evaluate(function () { window.__mm.setSpeed(1); window.__mm.goto('calm-12'); });
    await page.evaluate(function (p) { return window.__mm.playMoves(p, { instant: true }); }, jam.prefix);
    var s0 = await st(page);
    ok(s0.moves.length === jam.prefix.length && !s0.jammed && s0.panel === null, 'prefix played, no panel yet');
    await tapMove(page, jam.last);
    await page.waitForSelector('#jamVeil.on', { timeout: 15000 });
    var s1 = await st(page);
    ok(s1.jammed, 'state is jammed');
    ok((await page.textContent('#jamTitle')) === 'Jammed', 'panel says Jammed');
    await sleep(350);
    await shot(page, '04-jammed');
    await tapSel(page, '#jamUndo');
    var s2 = await st(page);
    ok(!s2.jammed && s2.panel === null && s2.moves.length === jam.prefix.length, 'undo recovers from the jam');
    noErrors(page, 'jam');
  });

  await step('hint pulses a wizard', async function () {
    await page.evaluate(function () { window.__mm.goto('calm-08'); });
    var sol = (await page.evaluate(function () { return window.__mm.level().solution; })).split(' ');
    // play off the stored line so the solver has to search
    var s = MM.newState(LEVELS.filter(function (l) { return l.id === 'calm-08'; })[0]);
    var alt = [];
    for (var i = 0; i < 4; i++) {
      var mv = MM.usefulMoves(s).map(MM.moveToken).filter(function (t) { return t !== sol[alt.length]; })[0];
      if (!mv) break;
      var r = MM.send(s, mv); if (r.jam || r.state.won) break;
      alt.push(mv); s = r.state;
    }
    await page.evaluate(function (p) { return window.__mm.playMoves(p, { instant: true }); }, alt);
    await page.evaluate(function () { return window.__mm.idle(); });
    var p0 = (await st(page)).panel;
    if (p0 === 'jamVeil') { await tapSel(page, '#jamUndo'); }
    await tapSel(page, '#btnHint');
    await waitFor(page, function () { var s = window.__mm.state(); return !!s.hint || s.panel === 'nowinVeil'; }, null, 20000);
    var h = await st(page);
    ok(!!h.hint || h.panel === 'nowinVeil', 'hint produced a wizard to pulse (or a no-win notice): ' + JSON.stringify(h.hint));
    if (h.hint) {
      var legal = await page.evaluate(function (mv) {
        var lv = window.MM.LEVELS.filter(function (l) { return l.id === 'calm-08'; })[0];
        return window.MM.isLegal(window.MM.replay(lv, window.__mm.state().moves), mv);
      }, h.hint);
      ok(legal, 'hinted move is legal');
      await sleep(250);
      await shot(page, '09-hint');
    }
    noErrors(page, 'hint');
  });

  await step('hint on an unwinnable position offers Undo to last winnable', async function () {
    var lvl = LEVELS.filter(function (l) { return l.id === 'tricky-05'; })[0];
    var line = findNoWin(lvl);
    ok(!!line, 'found an unwinnable line for tricky-05');
    if (!line) return;
    await page.evaluate(function () { window.__mm.goto('tricky-05'); });
    await page.evaluate(function (p) { return window.__mm.playMoves(p, { instant: true }); }, line);
    await tapSel(page, '#btnHint');
    await page.waitForSelector('#nowinVeil.on', { timeout: 20000 });
    await sleep(400);
    await shot(page, '09b-no-win');
    await tapSel(page, '#nowinBack');
    await waitFor(page, function () { return !!window.__mm.state().hint; }, null, 30000);
    var s = await st(page);
    var back = MM.replay(lvl, s.moves);
    ok(s.moves.length < line.length && s.panel === null, 'stepped back ' + (line.length - s.moves.length) + ' send(s), panel closed');
    ok(!MM.solve(back, { maxNodes: 200000 }).proven, 'the new position is winnable');
    ok(MM.isLegal(back, s.hint), 'a hint is pulsing there');
    noErrors(page, 'no-win');
  });

  await step('Tricky locked before Calm 10, open after', async function () {
    await page.evaluate(function () { window.__mm.resetProgress(); window.__mm.home('tricky'); });
    await page.waitForSelector('#home.on');
    ok(await page.locator('.lockcard').count() === 1, 'lock card shown on Tricky before Calm 10');
    ok(await page.locator('#track .tile.next').count() === 0, 'no playable Tricky tile while locked');
    await tapSel(page, '#track .tile >> nth=0');
    ok((await st(page)).screen === 'home', 'tapping a locked Tricky tile does not open it');
    await page.evaluate(function () {
      var ids = []; for (var i = 1; i <= 10; i++) ids.push('calm-' + (i < 10 ? '0' : '') + i);
      window.__mm.markSolved(ids); window.__mm.home('tricky');
    });
    ok(await page.locator('.lockcard').count() === 0, 'lock card gone after Calm 10');
    ok(await page.locator('#track .tile.next').count() === 1, 'Tricky 1 is the highlighted next level');
    await tapSel(page, '#track .tile.next');
    await page.waitForSelector('#level.on');
    ok((await page.evaluate(function () { return window.__mm.level().id; })) === 'tricky-01', 'Tricky 1 opens');
    noErrors(page, 'tricky lock');
  });

  await step('mid-flight screenshot with missiles in the air', async function () {
    await page.evaluate(function () { window.__mm.setSpeed(1); window.__mm.goto('calm-26'); });
    var sol = (await page.evaluate(function () { return window.__mm.level().solution; })).split(' ');
    await page.evaluate(function (p) { return window.__mm.playMoves(p, { instant: true }); }, sol.slice(0, 14));
    var got = false;
    for (var tries = 0; tries < 6 && !got; tries++) {
      var s = await st(page);
      var tok = sol[s.moves.length];
      await tapMove(page, tok);
      for (var k = 0; k < 60; k++) {
        var d = await page.evaluate(function () { return window.__mm.debug(); });
        if (d.missiles >= 2) { got = true; break; }
        if (!d.active && !d.queue) break;
        await sleep(15);
      }
      if (got) await shot(page, '02-calm-flight');
      await idle(page);
    }
    ok(got, 'caught missiles in the air');
    noErrors(page, 'flight');
  });

  await step('late Tricky level, settings and 2x', async function () {
    await page.evaluate(function () { window.__mm.goto('tricky-18'); });
    var sol = (await page.evaluate(function () { return window.__mm.level().solution; })).split(' ');
    await page.evaluate(function (p) { return window.__mm.playMoves(p, { instant: true }); }, sol.slice(0, 22));
    await tapSel(page, '#btnSpeed');
    ok(await page.evaluate(function () { return document.getElementById('btnSpeed').classList.contains('lit'); }), '2x toggled on');
    await tapMove(page, sol[22]);
    await sleep(220);
    await shot(page, '03-tricky-late');
    await idle(page);
    await tapSel(page, '#btnSpeed');
    await tapSel(page, '#btnMenu');
    await page.waitForSelector('#menuVeil.on');
    await tapSel(page, '#menuSettings');
    await page.waitForSelector('#setVeil.on');
    await sleep(350);
    await shot(page, '07-settings');
    await tapSel(page, '#setTargets');
    ok(await page.evaluate(function () { return document.getElementById('setTargets').getAttribute('aria-pressed') === 'true'; }), 'show targets toggles');
    await tapSel(page, '#setClose');
    await sleep(150);
    await shot(page, '08-targets');
    await page.evaluate(function () { document.getElementById('setTargets').click(); });
    noErrors(page, 'tricky/settings');
  });

  await page.__ctx.close();

  /* ---------- fast autoplay of every level through the UI path ---------- */
  var fast = await newPage(browser, base);
  await step('?fast=1 autoplay of all 60 stored solutions reaches a win each', async function () {
    await fast.goto(base + '?fast=1');
    await fast.waitForSelector('#home.on');
    var t0 = Date.now(), wins = 0, sends = 0;
    for (var i = 0; i < LEVELS.length; i++) {
      var lv = LEVELS[i];
      await fast.evaluate(function (id) { window.__mm.goto(id); }, lv.id);
      var r = await fast.evaluate(function (sol) { return window.__mm.playMoves(sol); }, lv.solution);
      sends += r.sent;
      try {
        await fast.waitForSelector('#winVeil.on', { timeout: 8000 });
        var s = await st(fast);
        if (s.won && s.id === lv.id) wins++; else ok(false, lv.id + ' not won after its solution');
      } catch (e) { ok(false, lv.id + ': no win panel (' + JSON.stringify(await st(fast)).slice(0, 300) + ')'); }
    }
    ok(wins === LEVELS.length, 'won ' + wins + '/' + LEVELS.length + ' levels');
    var solved = await fast.evaluate(function () { return window.__mm.solved().length; });
    ok(solved === LEVELS.length, 'all 60 recorded as solved (' + solved + ')');
    console.log('     autoplayed ' + sends + ' sends across ' + wins + ' levels in ' + ((Date.now() - t0) / 1000).toFixed(1) + 's');
    await fast.evaluate(function () { window.__mm.home('calm'); });
    await sleep(200);
    await shot(fast, '01b-home-solved');
    await tapSel(fast, '#btnGallery');
    await fast.waitForSelector('#gallery.on');
    await sleep(200);
    await shot(fast, '06-gallery');
    await tapSel(fast, '.gpic >> nth=4');
    await fast.waitForSelector('#lightVeil.on');
    await sleep(300);
    await shot(fast, '06b-gallery-picture');
    noErrors(fast, 'autoplay');
  });
  await fast.__ctx.close();

  /* ---------- small phone ---------- */
  var small = await newPage(browser, base, { w: 360, h: 640 });
  await step('360x640 layout', async function () {
    await small.goto(base);
    await small.waitForSelector('#home.on');
    await sleep(200);
    await shot(small, '10-small-home');
    await small.evaluate(function () { window.__mm.goto('calm-02'); });
    await sleep(200);
    await shot(small, '11-small-calm02');
    await small.evaluate(function () { window.__mm.goto('tricky-20'); });
    var sol = (await small.evaluate(function () { return window.__mm.level().solution; })).split(' ');
    await small.evaluate(function (p) { return window.__mm.playMoves(p, { instant: true }); }, sol.slice(0, 30));
    await tapMove(small, sol[30]);
    await sleep(400);
    await shot(small, '12-small-tricky20');
    var lay = await small.evaluate(function () { return window.__mm.layout(); });
    var fits = lay.cols.every(function (p) { return p.x > 0 && p.x < 360 && p.y > 0 && p.y < 640; });
    ok(fits, 'column fronts on screen at 360x640');
    var btn = await small.locator('#btnHint').boundingBox();
    ok(btn.width >= 44 && btn.height >= 44, 'top bar buttons at least 44px');
    noErrors(small, 'small');
  });
  await small.__ctx.close();

  await browser.close();
  server.close();
  var odd = served.filter(function (p) { return !ALLOWED[p]; });
  ok(odd.length === 0, 'server saw only allowed paths' + (odd.length ? ': ' + odd.join(', ') : ''));
  console.log((failures ? 'FAILED: ' : 'PASSED: ') + passes + ' checks passed, ' + failures + ' failed (' + ((Date.now() - T0) / 1000).toFixed(1) + 's). Screenshots in ' + SHOTS);
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
