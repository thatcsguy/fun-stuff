/* ==========================================================================
 * Mosaic Mages - 50_render.js : the canvas stage.
 * Draws the board, the wizards, missiles and particles, and animates the event
 * lists returned by MM.send. No rules live here: the UI resolves a move with
 * MM.send at tap time and hands the result to Stage.launch(); the stage only
 * keeps a *view* (cells, column fronts, alcoves) that catches up with the logic.
 *
 * Visual invariant: a tapped wizard leaves its column / alcove on screen at once
 * (it hops into the launch lane), so what the player can tap is always exactly
 * what the logic allows next, even while earlier flights are still in the air.
 * ========================================================================== */
(function (MM) {
  'use strict';
  var St = MM.Stage = {};
  var TAU = Math.PI * 2;
  var cv = null, cx = null, dpr = 1, W = 0, H = 0;
  var level = null, Lw = 0, Lh = 0, NP = 0;
  var L = {};                       // layout (CSS px)
  var CI = [];                      // colour info per palette index
  var theme = null;
  var base = null, bctx = null, mos = null, mctx = null;
  var view = null;
  var T = 0, lastTs = 0, raf = 0, running = false;
  var queue = [], active = null, jamActor = null;
  var preview = null, hint = null, badges = null, pressed = null;
  var win = null, idlePending = false, glowT = -9;
  var ringX = null, ringY = null;

  St.opt = { runes: 'auto', speed: 1, fast: 1, targets: false };
  St.on = {};

  var THEMES = {
    study:     { a: '#3a2a55', b: '#150f24', ink: '#f1d9a6', glow: '#e9b96e', title: 'The Study',     line: 'Potions, candles and dusty spellbooks' },
    garden:    { a: '#24503a', b: '#0d2117', ink: '#d6f5c2', glow: '#9be37a', title: 'The Garden',    line: 'Toadstools, frogs and sunflowers' },
    feast:     { a: '#5a2a3d', b: '#200d17', ink: '#ffd6dd', glow: '#ff9fb2', title: 'The Feast',     line: 'Cakes, pies and a pot of tea' },
    menagerie: { a: '#1f4352', b: '#0b1a22', ink: '#cdeff5', glow: '#7fd6e8', title: 'The Menagerie', line: 'Familiars great and small' },
    nightsky:  { a: '#252c6b', b: '#070920', ink: '#dcd6ff', glow: '#b9adff', title: 'The Night Sky', line: 'Moons, comets and auroras' },
    castle:    { a: '#3e3a52', b: '#14121c', ink: '#ffe7a8', glow: '#ffd166', title: 'The Castle',    line: 'Towers, crowns and dragon gold' }
  };
  St.THEMES = THEMES;
  St.CHAPTERS = ['study', 'garden', 'feast', 'menagerie', 'nightsky', 'castle'];

  /* ------------------------------------------------------------ colour helpers */
  function hexRgb(h) {
    h = String(h).replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function css(a, al) {
    return al == null ? 'rgb(' + (a[0] | 0) + ',' + (a[1] | 0) + ',' + (a[2] | 0) + ')'
      : 'rgba(' + (a[0] | 0) + ',' + (a[1] | 0) + ',' + (a[2] | 0) + ',' + al + ')';
  }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function lum(a) { return (0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]) / 255; }
  var WHITE = [255, 255, 255], BLACK = [0, 0, 0];
  function colourInfo(hx, k) {
    var c = hexRgb(hx), l = lum(c);
    return {
      k: k, rgb: c, css: css(c), lum: l,
      light: css(mix(c, WHITE, 0.42)), lighter: css(mix(c, WHITE, 0.7)),
      dark: css(mix(c, BLACK, 0.36)), deep: css(mix(c, BLACK, 0.62)),
      ink: l > 0.55 ? 'rgba(35,22,50,0.5)' : 'rgba(255,255,255,0.55)',
      hatInk: l > 0.55 ? 'rgba(35,22,50,0.85)' : 'rgba(255,255,255,0.92)',
      glow: null, spark: null
    };
  }
  St.colourInfo = colourInfo;
  St.hexRgb = hexRgb;

  function makeGlow(rgb) {
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.2, css(mix(rgb, WHITE, 0.55), 0.95));
    gr.addColorStop(0.5, css(rgb, 0.42));
    gr.addColorStop(1, css(rgb, 0));
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return c;
  }
  function makeSpark(rgb) {
    var c = document.createElement('canvas'); c.width = c.height = 32;
    var g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, css(mix(rgb, WHITE, 0.6), 0.9)); gr.addColorStop(0.35, css(rgb, 0.35)); gr.addColorStop(1, css(rgb, 0));
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    g.fillStyle = css(mix(rgb, WHITE, 0.75));
    g.beginPath();
    g.moveTo(16, 3); g.quadraticCurveTo(17.5, 14.5, 29, 16); g.quadraticCurveTo(17.5, 17.5, 16, 29);
    g.quadraticCurveTo(14.5, 17.5, 3, 16); g.quadraticCurveTo(14.5, 14.5, 16, 3); g.fill();
    return c;
  }
  function makeSmoke() {
    var c = document.createElement('canvas'); c.width = c.height = 48;
    var g = c.getContext('2d'), gr = g.createRadialGradient(24, 24, 0, 24, 24, 24);
    gr.addColorStop(0, 'rgba(235,232,245,0.85)'); gr.addColorStop(0.6, 'rgba(200,196,215,0.45)'); gr.addColorStop(1, 'rgba(180,176,200,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 48, 48);
    return c;
  }

  /* particle colours: 0 white, 1 gold, 2 smoke, 3+k palette colour k */
  var PCOL = [];
  function buildPCol() {
    PCOL = [];
    var fixed = [[255, 255, 255], [255, 214, 107]];
    for (var i = 0; i < fixed.length; i++) PCOL.push({ css: css(fixed[i]), spark: makeSpark(fixed[i]), glow: makeGlow(fixed[i]) });
    PCOL.push({ css: '#ddd', spark: makeSmoke(), glow: null });
    for (var k = 0; k < CI.length; k++) {
      CI[k].spark = makeSpark(CI[k].rgb); CI[k].glow = makeGlow(mix(CI[k].rgb, WHITE, 0.15));
      PCOL.push({ css: CI[k].css, spark: CI[k].spark, glow: CI[k].glow });
    }
  }

  /* ------------------------------------------------------------ pools */
  var PN = 900, pX = new Float32Array(PN), pY = new Float32Array(PN), pVX = new Float32Array(PN), pVY = new Float32Array(PN),
    pLife = new Float32Array(PN), pMax = new Float32Array(PN), pSize = new Float32Array(PN), pKind = new Uint8Array(PN),
    pCol = new Uint8Array(PN), pNext = 0;
  var K_SPARK = 0, K_SHARD = 1, K_SMOKE = 2, K_DUST = 3;
  function spawn(kind, x, y, vx, vy, life, size, col) {
    var i = pNext; pNext = (pNext + 1) % PN;
    pKind[i] = kind; pX[i] = x; pY[i] = y; pVX[i] = vx; pVY[i] = vy; pLife[i] = life; pMax[i] = life; pSize[i] = size; pCol[i] = col;
  }
  function burst(kind, x, y, n, speed, life, size, col) {
    for (var j = 0; j < n; j++) {
      var a = Math.random() * TAU, v = speed * (0.45 + Math.random() * 0.75);
      spawn(kind, x, y, Math.cos(a) * v, Math.sin(a) * v, life * (0.7 + Math.random() * 0.5), size * (0.7 + Math.random() * 0.6), col);
    }
  }
  var MS = [];
  for (var mi = 0; mi < 64; mi++) MS.push({ on: false, x0: 0, y0: 0, x1: 0, y1: 0, t: 0, dur: 0.12, c: 0, cx: 0, cy: 0, arc: 0 });
  var FL = [];
  for (var fi = 0; fi < 80; fi++) FL.push({ on: false, x: 0, y: 0, t: 0, s: 0 });
  var HATS = [];
  for (var hi = 0; hi < 8; hi++) HATS.push({ on: false, x: 0, y: 0, vx: 0, vy: 0, r: 0, vr: 0, t: 0, c: 0, s: 0 });

  /* ------------------------------------------------------------ drawing helpers */
  function rr(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  St.rr = rr;

  /* nine rune shapes, centred at (x, y), radius r */
  function runePath(g, k, x, y, r) {
    g.beginPath();
    var i, a;
    switch (k % 9) {
      case 0: g.arc(x, y, r * 0.82, 0, TAU); break;
      case 1: g.moveTo(x, y - r); g.lineTo(x + r * 0.95, y + r * 0.72); g.lineTo(x - r * 0.95, y + r * 0.72); g.closePath(); break;
      case 2: g.rect(x - r * 0.72, y - r * 0.72, r * 1.44, r * 1.44); break;
      case 3:
        for (i = 0; i < 10; i++) {
          a = -Math.PI / 2 + i * Math.PI / 5; var rad = (i & 1) ? r * 0.44 : r * 1.02;
          if (i) g.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); else g.moveTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
        }
        g.closePath(); break;
      case 4: g.moveTo(x, y - r); g.lineTo(x + r * 0.72, y); g.lineTo(x, y + r); g.lineTo(x - r * 0.72, y); g.closePath(); break;
      case 5:
        g.arc(x, y, r * 0.95, -Math.PI * 0.4, Math.PI * 0.4, true);
        g.arc(x + r * 0.52, y, r * 0.93, 1.82, -1.82, false); g.closePath(); break;
      case 6:
        g.moveTo(x, y - r);
        g.bezierCurveTo(x + r * 0.3, y - r * 0.45, x + r * 0.72, y - r * 0.05, x + r * 0.72, y + r * 0.3);
        g.arc(x, y + r * 0.3, r * 0.72, 0, Math.PI, false);
        g.bezierCurveTo(x - r * 0.72, y - r * 0.05, x - r * 0.3, y - r * 0.45, x, y - r); g.closePath(); break;
      case 7:
        g.moveTo(x, y + r * 0.85);
        g.bezierCurveTo(x - r * 1.35, y - r * 0.05, x - r * 0.6, y - r * 1.1, x, y - r * 0.42);
        g.bezierCurveTo(x + r * 0.6, y - r * 1.1, x + r * 1.35, y - r * 0.05, x, y + r * 0.85); g.closePath(); break;
      default:
        g.rect(x - r * 0.27, y - r * 0.92, r * 0.54, r * 1.84); g.rect(x - r * 0.92, y - r * 0.27, r * 1.84, r * 0.54); break;
    }
  }
  St.runePath = runePath;

  var SKIN = '#f8d6b8', OUT = 'rgba(14,9,28,0.88)', STRAW = '#e8b54d', STICK = '#7a4b27';

  function broomV(g, S, x, y, ang) {
    g.save(); g.translate(x, y); g.rotate(ang);
    g.lineCap = 'round';
    g.strokeStyle = OUT; g.lineWidth = S * 0.075; g.beginPath(); g.moveTo(0, -S * 0.9); g.lineTo(0, -S * 0.22); g.stroke();
    g.strokeStyle = STICK; g.lineWidth = S * 0.045; g.beginPath(); g.moveTo(0, -S * 0.9); g.lineTo(0, -S * 0.22); g.stroke();
    g.beginPath(); g.moveTo(-S * 0.045, -S * 0.26); g.lineTo(S * 0.045, -S * 0.26); g.lineTo(S * 0.12, 0); g.lineTo(-S * 0.12, 0); g.closePath();
    g.fillStyle = STRAW; g.fill(); g.lineWidth = Math.max(1, S * 0.025); g.strokeStyle = OUT; g.stroke();
    g.strokeStyle = 'rgba(120,70,20,0.6)'; g.lineWidth = Math.max(0.6, S * 0.012);
    g.beginPath(); g.moveTo(-S * 0.02, -S * 0.22); g.lineTo(-S * 0.05, -S * 0.02); g.moveTo(S * 0.02, -S * 0.22); g.lineTo(S * 0.05, -S * 0.02); g.stroke();
    g.fillStyle = '#b5532c'; g.fillRect(-S * 0.055, -S * 0.29, S * 0.11, S * 0.045);
    g.restore();
  }
  function broomH(g, S) {
    // horizontal broom under a flyer, bristles at the back (-x)
    g.lineCap = 'round';
    g.strokeStyle = OUT; g.lineWidth = S * 0.08; g.beginPath(); g.moveTo(-S * 0.5, S * 0.02); g.lineTo(S * 0.5, -S * 0.04); g.stroke();
    g.strokeStyle = STICK; g.lineWidth = S * 0.048; g.beginPath(); g.moveTo(-S * 0.5, S * 0.02); g.lineTo(S * 0.5, -S * 0.04); g.stroke();
    g.beginPath(); g.moveTo(-S * 0.48, -S * 0.03); g.lineTo(-S * 0.86, -S * 0.12); g.lineTo(-S * 0.9, S * 0.16); g.lineTo(-S * 0.48, S * 0.07); g.closePath();
    g.fillStyle = STRAW; g.fill(); g.lineWidth = Math.max(1, S * 0.025); g.strokeStyle = OUT; g.stroke();
    g.fillStyle = '#b5532c'; g.fillRect(-S * 0.52, -S * 0.035, S * 0.06, S * 0.1);
  }

  /* The wizard. Origin = feet centre, y up negative. S = full height (hat tip to feet).
   * kind: 0 stand (holding broom), 1 rest (broom propped), 2 sleep, 3 cloaked, 4 flying (seated; broom drawn by caller)
   * st: 0..1 how far the robe and hat tip stream back (towards -x). */
  function figure(g, S, ci, kind, st, staffGlow) {
    var cloak = kind === 3;
    var bc = cloak ? '#8a8fa0' : ci.css, dk = cloak ? '#5a5f70' : ci.dark, lt = cloak ? '#b8bdca' : ci.light;
    var lw = Math.max(1, S * 0.034);
    st = st || 0;
    g.lineJoin = 'round'; g.lineCap = 'round';
    if (kind === 0) broomV(g, S, -S * 0.3, 0, -0.1);
    if (kind === 1 || kind === 2) broomV(g, S, S * 0.4, 0, 0.32);
    // staff
    if (!cloak) {
      g.strokeStyle = OUT; g.lineWidth = S * 0.07; g.beginPath(); g.moveTo(S * 0.28, -S * 0.02); g.lineTo(S * 0.3, -S * 0.7); g.stroke();
      g.strokeStyle = '#8a5a30'; g.lineWidth = S * 0.04; g.beginPath(); g.moveTo(S * 0.28, -S * 0.02); g.lineTo(S * 0.3, -S * 0.7); g.stroke();
    }
    // robe
    g.beginPath();
    g.moveTo(-S * 0.12, -S * 0.5);
    g.bezierCurveTo(-S * 0.16 - st * S * 0.05, -S * 0.32, -S * 0.24 - st * S * 0.2, -S * 0.12, -S * 0.27 - st * S * 0.3, -S * 0.01 + st * S * 0.02);
    g.quadraticCurveTo(-S * 0.135 - st * S * 0.15, S * 0.04, -st * S * 0.08, -S * 0.005);
    g.quadraticCurveTo(S * 0.135 - st * S * 0.04, S * 0.04, S * 0.27 - st * S * 0.05, -S * 0.01);
    g.bezierCurveTo(S * 0.22, -S * 0.14, S * 0.16, -S * 0.32, S * 0.12, -S * 0.5);
    g.closePath();
    var gr = g.createLinearGradient(-S * 0.27, 0, S * 0.27, 0);
    gr.addColorStop(0, lt); gr.addColorStop(0.45, bc); gr.addColorStop(1, dk);
    g.fillStyle = gr; g.fill(); g.lineWidth = lw; g.strokeStyle = OUT; g.stroke();
    // little stars on the robe
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.beginPath(); g.arc(-S * 0.08 - st * S * 0.05, -S * 0.17, S * 0.02, 0, TAU); g.arc(S * 0.1, -S * 0.1, S * 0.016, 0, TAU); g.arc(S * 0.02, -S * 0.32, S * 0.015, 0, TAU); g.fill();
    if (cloak) {
      // hood
      g.beginPath(); g.moveTo(-S * 0.17, -S * 0.46);
      g.bezierCurveTo(-S * 0.2, -S * 0.72, -S * 0.06, -S * 0.86, S * 0.04, -S * 0.93);
      g.bezierCurveTo(S * 0.06, -S * 0.82, S * 0.2, -S * 0.7, S * 0.17, -S * 0.46);
      g.closePath(); g.fillStyle = bc; g.fill(); g.lineWidth = lw; g.strokeStyle = OUT; g.stroke();
      g.beginPath(); g.ellipse(0, -S * 0.6, S * 0.1, S * 0.115, 0, 0, TAU); g.fillStyle = '#1f2029'; g.fill();
      g.fillStyle = '#fff'; g.font = '800 ' + (S * 0.2).toFixed(1) + 'px system-ui, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 0, -S * 0.59);
      return;
    }
    // sleeve + hand
    g.beginPath(); g.ellipse(S * 0.18, -S * 0.36, S * 0.085, S * 0.05, -0.55, 0, TAU);
    g.fillStyle = bc; g.fill(); g.lineWidth = lw; g.stroke();
    g.beginPath(); g.arc(S * 0.28, -S * 0.39, S * 0.042, 0, TAU); g.fillStyle = SKIN; g.fill(); g.stroke();
    // face
    g.beginPath(); g.arc(0, -S * 0.585, S * 0.1, 0, TAU); g.fillStyle = SKIN; g.fill(); g.stroke();
    // beard
    g.beginPath(); g.moveTo(-S * 0.095, -S * 0.56);
    g.quadraticCurveTo(-S * 0.08, -S * 0.42, -st * S * 0.07, -S * 0.36 + st * S * 0.02);
    g.quadraticCurveTo(S * 0.08, -S * 0.42, S * 0.095, -S * 0.56);
    g.quadraticCurveTo(0, -S * 0.5, -S * 0.095, -S * 0.56); g.closePath();
    g.fillStyle = '#f3f0ea'; g.fill(); g.lineWidth = lw * 0.8; g.stroke();
    // eyes, cheeks, nose
    g.fillStyle = '#2a1a2e';
    if (kind === 2) {
      g.lineWidth = Math.max(0.8, S * 0.016); g.strokeStyle = '#2a1a2e';
      g.beginPath(); g.moveTo(-S * 0.058, -S * 0.6); g.quadraticCurveTo(-S * 0.04, -S * 0.588, -S * 0.022, -S * 0.6);
      g.moveTo(S * 0.022, -S * 0.6); g.quadraticCurveTo(S * 0.04, -S * 0.588, S * 0.058, -S * 0.6); g.stroke();
    } else {
      g.beginPath(); g.arc(-S * 0.04, -S * 0.603, S * 0.018, 0, TAU); g.arc(S * 0.04, -S * 0.603, S * 0.018, 0, TAU); g.fill();
    }
    g.fillStyle = 'rgba(255,120,130,0.45)';
    g.beginPath(); g.arc(-S * 0.065, -S * 0.565, S * 0.022, 0, TAU); g.arc(S * 0.065, -S * 0.565, S * 0.022, 0, TAU); g.fill();
    g.fillStyle = '#eaa58a'; g.beginPath(); g.arc(0, -S * 0.575, S * 0.022, 0, TAU); g.fill();
    // hat
    g.strokeStyle = OUT; g.lineWidth = lw;
    g.beginPath(); g.ellipse(0, -S * 0.665, S * 0.215, S * 0.05, 0, 0, TAU); g.fillStyle = dk; g.fill(); g.stroke();
    var tx = S * 0.09 - st * S * 0.32, ty = -S * 1.0 + st * S * 0.13;
    g.beginPath(); g.moveTo(-S * 0.15, -S * 0.675);
    g.quadraticCurveTo(-S * 0.06 - st * S * 0.06, -S * 0.86, tx, ty);
    g.quadraticCurveTo(S * 0.04 - st * S * 0.1, -S * 0.83, S * 0.15, -S * 0.675); g.closePath();
    var hg = g.createLinearGradient(-S * 0.15, 0, S * 0.15, 0); hg.addColorStop(0, lt); hg.addColorStop(0.5, bc); hg.addColorStop(1, dk);
    g.fillStyle = hg; g.fill(); g.stroke();
    g.strokeStyle = '#ffd66b'; g.lineWidth = S * 0.035;
    g.beginPath(); g.moveTo(-S * 0.135, -S * 0.7); g.quadraticCurveTo(0, -S * 0.73, S * 0.135, -S * 0.7); g.stroke();
    // rune on the hat
    g.fillStyle = ci.hatInk; runePath(g, ci.k, -st * S * 0.03, -S * 0.785, S * 0.058); g.fill();
    // staff tip
    g.beginPath(); g.arc(S * 0.3, -S * 0.72, S * 0.045, 0, TAU); g.fillStyle = ci.lighter; g.fill();
    g.lineWidth = lw * 0.7; g.strokeStyle = OUT; g.stroke();
  }
  St.figure = figure;

  function hatOnly(g, S, ci) {
    var lw = Math.max(1, S * 0.034);
    g.lineJoin = 'round'; g.strokeStyle = OUT; g.lineWidth = lw;
    g.beginPath(); g.ellipse(0, 0, S * 0.215, S * 0.05, 0, 0, TAU); g.fillStyle = ci.dark; g.fill(); g.stroke();
    g.beginPath(); g.moveTo(-S * 0.15, -S * 0.01); g.quadraticCurveTo(-S * 0.06, -S * 0.2, S * 0.09, -S * 0.335);
    g.quadraticCurveTo(S * 0.04, -S * 0.17, S * 0.15, -S * 0.01); g.closePath(); g.fillStyle = ci.css; g.fill(); g.stroke();
    g.strokeStyle = '#ffd66b'; g.lineWidth = S * 0.035; g.beginPath(); g.moveTo(-S * 0.135, -S * 0.035); g.quadraticCurveTo(0, -S * 0.065, S * 0.135, -S * 0.035); g.stroke();
  }

  /* sprite cache for standing / resting / cloaked wizards */
  var SPR = {};
  function sprite(c, kind, S) {
    var px = Math.max(8, Math.round(S * dpr));
    var key = c + '|' + kind + '|' + px;
    var sp = SPR[key];
    if (sp) return sp;
    var Sd = px / dpr;
    var can = document.createElement('canvas');
    can.width = Math.ceil(Sd * 1.4 * dpr); can.height = Math.ceil(Sd * 1.13 * dpr);
    var g = can.getContext('2d');
    g.scale(dpr, dpr); g.translate(Sd * 0.7, Sd * 1.06);
    figure(g, Sd, CI[c] || CI[0], kind, 0);
    sp = { can: can, S: Sd };
    SPR[key] = sp;
    return sp;
  }
  function drawSprite(sp, fx, fy, S, sy) {
    var k = S / sp.S, w = sp.can.width / dpr * k, h = sp.can.height / dpr * k;
    if (sy && sy !== 1) {
      cx.drawImage(sp.can, fx - sp.S * 0.7 * k, fy - sp.S * 1.06 * k * sy, w, h * sy);
    } else {
      cx.drawImage(sp.can, fx - sp.S * 0.7 * k, fy - sp.S * 1.06 * k, w, h);
    }
  }

  var FONTS = {};
  function font(px, wt) {
    var k = (wt || 800) + '|' + px;
    return FONTS[k] || (FONTS[k] = (wt || 800) + ' ' + px + 'px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif');
  }
  var NUMS = [];
  for (var ni = 0; ni < 200; ni++) NUMS.push(String(ni));
  function num(n) { return n >= 0 && n < 200 ? NUMS[n] : String(n); }

  function pill(x, y, txt, fsz, pop, bg, stroke) {
    var h = Math.round(fsz * 1.4), w = Math.max(h, txt.length * fsz * 0.62 + fsz * 0.75);
    var sc = 1 + pop * 0.5;
    cx.save(); cx.translate(x, y);
    if (sc !== 1) cx.scale(sc, sc);
    rr(cx, -w / 2, -h / 2, w, h, h / 2);
    cx.fillStyle = bg || 'rgba(18,12,34,0.86)'; cx.fill();
    cx.lineWidth = 1; cx.strokeStyle = stroke || 'rgba(255,255,255,0.4)'; cx.stroke();
    cx.fillStyle = '#fff'; cx.font = font(fsz); cx.textAlign = 'center'; cx.textBaseline = 'middle';
    cx.fillText(txt, 0, fsz * 0.06);
    cx.restore();
  }

  /* ------------------------------------------------------------ layout */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function snapPx(v) { return Math.round(v * dpr) / dpr; }

  function doLayout() {
    if (!cv || !level) return;
    var par = cv.parentNode;
    W = Math.max(200, par.clientWidth); H = Math.max(300, par.clientHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    SPR = {};
    var colsH = clamp(H * 0.29, 150, 250), alcH = clamp(H * 0.115, 58, 82), laneH = 22;
    var fieldH = H - colsH - alcH - laneH;
    var cs0 = Math.min((W - 24) / (Lw + 2), (fieldH - 30) / (Lh + 2));
    var fs = clamp(cs0 * 2.5, 34, 52);
    var padTop = fs * 0.5 + 12, padSide = Math.max(6, fs * 0.5), padBot = fs * 0.2;
    var cs = Math.min((W - 2 * padSide) / (Lw + 2), (fieldH - padTop - padBot) / (Lh + 2), 34);
    var csd = Math.max(3, Math.floor(cs * dpr)); cs = csd / dpr;
    // spare height under a wide board goes to the wizard columns
    var spareH = fieldH - (padTop + padBot + (Lh + 2) * cs);
    if (spareH > 12) {
      var give = Math.min((spareH - 12) * 0.8, Math.max(0, 300 - colsH));
      colsH += give; fieldH -= give;
    }
    L.cs = cs; L.csd = csd; L.fs = fs;
    L.ox = snapPx((W - Lw * cs) / 2);
    var spare = Math.max(0, fieldH - padTop - padBot - (Lh + 2) * cs);
    L.oy = snapPx(padTop + cs + spare * 0.5);
    L.fieldH = fieldH;
    // flight ring
    var path = MM.pathPositions(Lw, Lh);
    NP = path.length;
    ringX = new Float32Array(NP + 1); ringY = new Float32Array(NP + 1);
    for (var p = 0; p <= NP; p++) {
      var q = path[p % NP];
      ringX[p] = L.ox + (q.x + 0.5) * cs; ringY[p] = L.oy + (q.y + 0.5) * cs;
    }
    // launch lane
    var ringBottom = L.oy + (Lh + 1) * cs;
    var alcTop = fieldH + laneH;
    L.laneY = Math.min(alcTop - fs * 0.18, Math.max(ringBottom + fs * 0.1, (ringBottom + alcTop) / 2));
    L.laneX = Math.max(fs * 1.0, L.ox + cs * 0.5);
    // alcoves
    var A = level.alcoves == null ? 5 : level.alcoves;
    var slotW = Math.min((W - 16) / A, 78);
    var x0 = (W - slotW * A) / 2;
    L.alcRow = { x: x0 + 2, y: alcTop + 2, w: slotW * A - 4, h: alcH - 4 };
    L.alc = [];
    for (var k = 0; k < A; k++) {
      var r = { x: x0 + k * slotW + 4, y: alcTop + 6, w: slotW - 8, h: alcH - 12 };
      r.cx = r.x + r.w / 2; r.fx = r.cx - r.w * 0.06; r.fy = r.y + r.h - 5;
      L.alc.push(r);
    }
    L.Sa = Math.min((alcH - 12) * 0.66, (slotW - 8) * 0.78);
    // columns
    var nc = level.columns.length;
    var colW = Math.min((W - 8) / nc, 100);
    var cx0 = (W - colW * nc) / 2;
    var colTop = alcTop + alcH + 2;
    L.colTop = colTop; L.colW = colW;
    var Sf = Math.min(colW * 0.74, colsH * 0.31, 66);
    var feet0 = colTop + 15 + Sf * 1.0;
    var bottom = H - 22;
    var Sq = Math.max(16, Sf * 0.5), stepQ = Sq + 13;
    var nShow = Math.floor((bottom - feet0 - 6) / stepQ);
    while (nShow < 3 && Sq > 16) { Sq = Math.max(16, Sq - 2); stepQ = Sq + 12; nShow = Math.floor((bottom - feet0 - 6) / stepQ); }
    nShow = clamp(nShow, 1, 4);
    L.Sf = Sf; L.Sq = Sq;
    L.nShow = nShow;
    L.slotY = []; L.slotS = [];
    for (k = 0; k <= nShow + 1; k++) {
      if (k === 0) { L.slotY.push(feet0); L.slotS.push(Sf); }
      else { L.slotY.push(feet0 + 4 + k * stepQ); L.slotS.push(Sq); }
    }
    L.countY = H - 12;
    L.cols = [];
    for (k = 0; k < nc; k++) L.cols.push({ x: cx0 + k * colW, w: colW, cx: cx0 + k * colW + colW / 2 });
    buildBase();
    buildMosaic();
  }

  /* ------------------------------------------------------------ static layers */
  function seeded(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  function buildBase() {
    if (!base) { base = document.createElement('canvas'); bctx = base.getContext('2d'); }
    base.width = cv.width; base.height = cv.height;
    var g = bctx;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    var a = hexRgb(theme.a), b = hexRgb(theme.b);
    var gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, css(a)); gr.addColorStop(0.55, css(mix(a, b, 0.6))); gr.addColorStop(1, css(b));
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // soft vignette glow behind the board
    var bx = L.ox + Lw * L.cs / 2, by = L.oy + Lh * L.cs / 2, br = Math.max(Lw, Lh) * L.cs;
    var rg = g.createRadialGradient(bx, by, br * 0.2, bx, by, br * 0.95);
    rg.addColorStop(0, css(mix(a, WHITE, 0.12), 0.35)); rg.addColorStop(1, css(a, 0));
    g.fillStyle = rg; g.fillRect(0, 0, W, L.fieldH + 30);
    // specks of magic dust
    var rnd = seeded(Lw * 131 + Lh * 7 + level.number * 17);
    for (var i = 0; i < 70; i++) {
      var x = rnd() * W, y = rnd() * H, s = 0.5 + rnd() * 1.3;
      g.fillStyle = 'rgba(255,255,255,' + (0.05 + rnd() * 0.16).toFixed(2) + ')';
      g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill();
    }
    // board slab
    var cs = L.cs, ox = L.ox, oy = L.oy, bw = Lw * cs, bh = Lh * cs;
    rr(g, ox - 3, oy - 3, bw + 6, bh + 6, 5);
    g.fillStyle = css(mix(b, BLACK, 0.35)); g.fill();
    g.lineWidth = 1.5; g.strokeStyle = css(mix(a, WHITE, 0.25), 0.55); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.035)';
    for (var yy = 0; yy < Lh; yy++) for (var xx = (yy & 1); xx < Lw; xx += 2) g.fillRect(ox + xx * cs, oy + yy * cs, cs, cs);
    // dotted flight path
    var ink = css(hexRgb(theme.ink), 0.32);
    g.fillStyle = ink;
    var dot = Math.max(1, Math.min(2, cs * 0.12));
    for (var p = 0; p < NP; p++) {
      g.beginPath(); g.arc(ringX[p], ringY[p], dot, 0, TAU); g.fill();
      if (cs > 9) { g.beginPath(); g.arc((ringX[p] + ringX[p + 1]) / 2, (ringY[p] + ringY[p + 1]) / 2, dot * 0.6, 0, TAU); g.fill(); }
    }
    // take-off marker at the bottom-left corner
    g.strokeStyle = css(hexRgb(theme.glow), 0.6); g.lineWidth = 1.5;
    g.beginPath(); g.arc(ringX[0], ringY[0], Math.max(4, cs * 0.45), 0, TAU); g.stroke();
    // alcove niches
    var ar = L.alcRow;
    rr(g, ar.x, ar.y, ar.w, ar.h, 10);
    g.fillStyle = 'rgba(0,0,0,0.22)'; g.fill();
    for (var k = 0; k < L.alc.length; k++) {
      var r = L.alc[k];
      g.beginPath();
      g.moveTo(r.x, r.y + r.h); g.lineTo(r.x, r.y + r.w * 0.45);
      g.arc(r.cx, r.y + r.w * 0.45, r.w / 2, Math.PI, 0); g.lineTo(r.x + r.w, r.y + r.h); g.closePath();
      var ng = g.createLinearGradient(0, r.y, 0, r.y + r.h);
      ng.addColorStop(0, 'rgba(0,0,0,0.42)'); ng.addColorStop(1, 'rgba(0,0,0,0.18)');
      g.fillStyle = ng; g.fill();
      g.lineWidth = 2; g.strokeStyle = css(mix(a, WHITE, 0.28), 0.6); g.stroke();
      g.fillStyle = css(mix(a, WHITE, 0.2), 0.5); g.fillRect(r.x - 2, r.y + r.h - 2, r.w + 4, 3);
    }
    // column lanes
    for (k = 0; k < L.cols.length; k++) {
      var c = L.cols[k];
      rr(g, c.x + 4, L.colTop + 2, c.w - 8, H - L.colTop - 4, 14);
      g.fillStyle = 'rgba(255,255,255,0.045)'; g.fill();
      g.beginPath(); g.ellipse(c.cx, L.slotY[0] + 1, L.Sf * 0.36, L.Sf * 0.085, 0, 0, TAU);
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.fill();
    }
  }

  function runesOn() {
    var o = St.opt.runes;
    if (o === 'on') return true;
    if (o === 'off') return false;
    return L.cs >= 14;
  }
  St.runesOn = function () { return runesOn(); };

  function drawCell(idx, c) {
    var csd = L.csd, x0 = (idx % Lw) * csd, y0 = ((idx / Lw) | 0) * csd, ci = CI[c];
    if (!ci) return;
    mctx.fillStyle = ci.css; mctx.fillRect(x0, y0, csd, csd);
    if (csd >= 10) {
      var b = Math.max(1, Math.round(csd * 0.09));
      mctx.fillStyle = 'rgba(255,255,255,0.2)'; mctx.fillRect(x0, y0, csd, b); mctx.fillRect(x0, y0 + b, b, csd - b);
      mctx.fillStyle = 'rgba(0,0,0,0.2)'; mctx.fillRect(x0 + b, y0 + csd - b, csd - b, b); mctx.fillRect(x0 + csd - b, y0 + b, b, csd - 2 * b);
    }
    if (runesOn()) { mctx.fillStyle = ci.ink; runePath(mctx, c, x0 + csd / 2, y0 + csd / 2, csd * 0.23); mctx.fill(); }
  }
  function buildMosaic() {
    if (!mos) { mos = document.createElement('canvas'); mctx = mos.getContext('2d'); }
    mos.width = Lw * L.csd; mos.height = Lh * L.csd;
    mctx.clearRect(0, 0, mos.width, mos.height);
    if (!view) return;
    for (var i = 0; i < view.cells.length; i++) if (view.cells[i] >= 0) drawCell(i, view.cells[i]);
  }
  St.redrawMosaic = function () { if (level) buildMosaic(); };

  /* ------------------------------------------------------------ view */
  function viewFrom(state) {
    var A = state.ctx.A, alc = [];
    for (var k = 0; k < A; k++) alc.push(state.alcC[k] >= 0 ? { c: state.alcC[k], m: state.alcM[k], since: T - 5, land: -9 } : null);
    return {
      cells: new Int8Array(state.g.cells), colPos: new Int16Array(state.colPos),
      colShift: new Float32Array(state.ctx.ncol), alc: alc
    };
  }

  St.setLevel = function (lv, state) {
    level = lv; Lw = lv.w; Lh = lv.h;
    theme = THEMES[lv.chapter] || THEMES.study;
    CI = lv.palette.map(colourInfo);
    buildPCol();
    queue = []; active = null; jamActor = null; win = null; preview = null; hint = null; badges = null; pressed = null;
    clearFx();
    view = viewFrom(state);
    doLayout();
  };
  St.resize = function () { if (level) doLayout(); };
  function clearFx() {
    for (var i = 0; i < MS.length; i++) MS[i].on = false;
    for (i = 0; i < FL.length; i++) FL[i].on = false;
    for (i = 0; i < HATS.length; i++) HATS[i].on = false;
    for (i = 0; i < PN; i++) pLife[i] = 0;
  }
  /* Drop every pending animation and show `state` as it is. */
  St.snap = function (state) {
    if (!level) return;
    queue = []; active = null; jamActor = null; win = null; preview = null; idlePending = false;
    for (var i = 0; i < MS.length; i++) MS[i].on = false;
    for (i = 0; i < FL.length; i++) FL[i].on = false;
    view = viewFrom(state);
    buildMosaic();
  };
  St.busy = function () { return !!(active || queue.length || win); };
  St.waiting = function () { return queue.length; };
  St.flying = function () { return !!active; };

  /* ------------------------------------------------------------ positions */
  function frontSlot(i) { return { x: L.cols[i].cx, y: L.slotY[0], s: L.Sf }; }
  St.targetRect = function (mv) {
    if (!level) return null;
    if (mv.from === 'col') {
      var c = L.cols[mv.i];
      return c ? { x: c.cx, y: L.slotY[0] - L.Sf * 0.5, r: L.Sf * 0.62 } : null;
    }
    var a = L.alc[mv.i];
    return a ? { x: a.cx, y: a.y + a.h / 2, r: Math.max(a.w, a.h) * 0.55 } : null;
  };
  St.hit = function (x, y) {
    if (!level || !L.cols) return null;
    if (y >= L.colTop - 4) {
      for (var i = 0; i < L.cols.length; i++) { var c = L.cols[i]; if (x >= c.x && x < c.x + c.w) return { from: 'col', i: i }; }
      return null;
    }
    var ar = L.alcRow;
    if (y >= ar.y - 8 && y <= ar.y + ar.h + 4) {
      for (var k = 0; k < L.alc.length; k++) {
        var a = L.alc[k];
        if (x >= a.x - 4 && x <= a.x + a.w + 4) return view.alc[k] ? { from: 'alcove', i: k } : null;
      }
    }
    return null;
  };
  St.layoutInfo = function () {
    if (!level) return null;
    return {
      cols: L.cols.map(function (c) { return { x: c.cx, y: L.slotY[0] - L.Sf * 0.45 }; }),
      alcoves: L.alc.map(function (a) { return { x: a.cx, y: a.y + a.h * 0.6 }; }),
      cs: L.cs, W: W, H: H, ox: L.ox, oy: L.oy
    };
  };
  St.setPreview = function (cells) { preview = cells; };
  St.setHint = function (mv) { hint = mv ? { from: mv.from, i: mv.i, t0: T } : null; };
  St.getHint = function () { return hint ? { from: hint.from, i: hint.i } : null; };
  St.setBadges = function (b) { badges = b; };
  St.setPressed = function (p) { pressed = p; };

  /* ------------------------------------------------------------ flights */
  function speeds() {
    var two = St.opt.speed === 2, f = St.opt.fast;
    return {
      takeoff: (two ? 0.15 : 0.26) * f, lap: (two ? 0.45 : 1.0) * f, gap: (two ? 0.02 : 0.036) * f,
      missile: (two ? 0.085 : 0.12) * f, land: (two ? 0.17 : 0.3) * f, jam: 0.6 * f, vanishDelay: 0.05 * f
    };
  }
  function quiet() { return St.opt.fast < 0.5; }
  function sfx(name, a, b) { if (!quiet() && MM.Sfx && MM.Sfx[name]) MM.Sfx[name](a, b); }

  St.launch = function (res) {
    var ev = res.events, to = ev[0];
    var a = { c: to.c, m: to.m, x: 0, y: 0, s: L.fs, face: 1, rot: 0, pop: 0, mount: 0, trail: 0, bob: Math.random() * 6 };
    if (to.from === 'col') {
      var sl = frontSlot(to.i);
      a.x = sl.x; a.y = sl.y - sl.s * 0.5; a.s = sl.s;
      view.colPos[to.i]++;
      view.colShift[to.i] = 1;
      var nx = level.columns[to.i][view.colPos[to.i]];
      if (nx && nx.cloaked && !quiet()) {
        var ny = L.slotY[0] - L.Sf * 0.5;
        burst(K_SPARK, sl.x, ny, 10, 70, 0.6, 9, 3 + nx.c);
      }
    } else {
      var al = L.alc[to.i];
      a.x = al.fx; a.y = al.fy - L.Sa * 0.5; a.s = L.Sa;
      view.alc[to.i] = null;
    }
    var job = { a: a, ev: ev, won: res.won, started: false, done: false };
    queue.push(job);
    if (!quiet()) burst(K_DUST, a.x, a.y + a.s * 0.45, 5, 30, 0.35, 8, 2);
    return true;
  };

  function startJob(job, t) {
    var sp = speeds(), a = job.a, ev = job.ev;
    job.started = true; job.t0 = t;
    job.sx = a.x; job.sy = a.y; job.ss = a.s;
    job.lap0 = t + sp.takeoff; job.Tt = sp.takeoff; job.Tlap = sp.lap; job.md = sp.missile;
    job.lapEnd = job.lap0 + sp.lap;
    var shots = [], n = 0, last = job.lap0;
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (e.type === 'shot') {
        var at = job.lap0 + (e.pos / NP) * sp.lap + e.burst * sp.gap;
        shots.push({ at: at, x: e.x, y: e.y, c: e.c, mana: e.mana, k: n++ });
        if (at > last) last = at;
      } else if (e.type === 'vanish') { job.end = 'vanish'; }
      else if (e.type === 'rest') { job.end = 'rest'; job.k = e.alcove; job.m = e.m; }
      else if (e.type === 'jam') { job.end = 'jam'; }
    }
    job.shots = shots; job.si = 0;
    if (job.end === 'vanish') job.doneAt = Math.max(last + sp.missile + sp.vanishDelay, job.lap0 + 0.05 * St.opt.fast);
    else if (job.end === 'rest') job.doneAt = job.lapEnd + sp.land;
    else job.doneAt = job.lapEnd + sp.jam;
    job.landDur = sp.land;
    sfx('whoosh');
  }

  var PT = { x: 0, y: 0, dx: 0, dy: 0 };
  function lin(u, o) {
    if (u < 0) u = 0; if (u > NP) u = NP;
    var i = Math.floor(u), f = u - i; if (i >= NP) { i = NP - 1; f = 1; }
    o.x = ringX[i] + (ringX[i + 1] - ringX[i]) * f; o.y = ringY[i] + (ringY[i + 1] - ringY[i]) * f;
  }
  var T1 = { x: 0, y: 0 }, T2 = { x: 0, y: 0 }, T3 = { x: 0, y: 0 };
  function pathPoint(u) {
    lin(u - 0.45, T1); lin(u, T2); lin(u + 0.45, T3);
    PT.x = (T1.x + T2.x + T3.x) / 3; PT.y = (T1.y + T2.y + T3.y) / 3;
    PT.dx = T3.x - T1.x; PT.dy = T3.y - T1.y;
    return PT;
  }
  function ease(t) { return t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t); }

  function steer(a, dx, dy, dt) {
    var len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1e-4) return;
    dx /= len; dy /= len;
    if (Math.abs(dx) > 0.3) a.face = dx > 0 ? 1 : -1;
    else if (ringX) a.face = a.x < L.ox + Lw * L.cs / 2 ? 1 : -1;
    var pitch = -dy * 0.95;                         // nose up when climbing
    var target = -pitch * a.face;
    var k = Math.min(1, dt * 16);
    a.rot += (target - a.rot) * k;
  }

  function fire(job, sh, t) {
    var a = job.a;
    a.m = sh.mana; a.pop = 1;
    sfx('pew', sh.k);
    var tx = L.ox + (sh.x + 0.5) * L.cs, ty = L.oy + (sh.y + 0.5) * L.cs;
    var age = t - sh.at;
    if (age >= job.md) { impact(sh.x, sh.y, sh.c); return; }
    var m = null;
    for (var i = 0; i < MS.length; i++) if (!MS[i].on) { m = MS[i]; break; }
    if (!m) { impact(sh.x, sh.y, sh.c); return; }
    m.on = true; m.x0 = a.x + a.face * a.s * 0.22; m.y0 = a.y - a.s * 0.2; m.x1 = tx; m.y1 = ty;
    m.t = age; m.dur = job.md; m.c = sh.c; m.cx = sh.x; m.cy = sh.y; m.arc = (sh.k & 1) ? 1 : -1;
  }

  function impact(x, y, c) {
    var idx = y * Lw + x;
    if (!view || view.cells[idx] < 0) return;
    view.cells[idx] = -1;
    mctx.clearRect(x * L.csd, y * L.csd, L.csd, L.csd);
    var px = L.ox + (x + 0.5) * L.cs, py = L.oy + (y + 0.5) * L.cs;
    for (var i = 0; i < FL.length; i++) if (!FL[i].on) { var f = FL[i]; f.on = true; f.x = px; f.y = py; f.t = 0; f.s = L.cs; break; }
    if (quiet()) return;
    var sz = Math.max(7, L.cs * 0.95);
    burst(K_SPARK, px, py, 4 + ((x + y) & 1), 70 + L.cs * 3, 0.5, sz, 3 + c);
    burst(K_SPARK, px, py, 1, 50, 0.35, sz * 0.8, 0);
    burst(K_SHARD, px, py, 2, 60, 0.55, Math.max(1.5, L.cs * 0.22), 3 + c);
  }

  function finishJob(job) {
    var a = job.a;
    job.done = true;
    if (job.end === 'vanish') {
      if (!quiet()) {
        burst(K_SMOKE, a.x, a.y, 9, 45, 0.6, a.s * 0.75, 2);
        burst(K_SPARK, a.x, a.y, 10, 110, 0.6, 9, 3 + a.c);
        burst(K_SPARK, a.x, a.y, 4, 80, 0.5, 8, 1);
        for (var i = 0; i < HATS.length; i++) if (!HATS[i].on) {
          var h = HATS[i]; h.on = true; h.x = a.x; h.y = a.y - a.s * 0.35; h.vx = (Math.random() - 0.5) * 50; h.vy = -95;
          h.r = 0; h.vr = (Math.random() < 0.5 ? -1 : 1) * 9; h.t = 0; h.c = a.c; h.s = a.s; break;
        }
      }
      sfx('chime'); if (MM.Sfx && !quiet()) MM.Sfx.buzz(12);
    } else if (job.end === 'rest') {
      view.alc[job.k] = { c: a.c, m: a.m, since: T, land: T };
      var r = L.alc[job.k];
      if (!quiet()) burst(K_DUST, r.fx, r.fy, 6, 40, 0.4, 9, 2);
      sfx('thud'); if (MM.Sfx && !quiet()) MM.Sfx.buzz(8);
    } else {
      jamActor = a; jamActor.t0 = T;
      sfx('uhoh'); if (MM.Sfx && !quiet()) MM.Sfx.buzz([30, 50, 30]);
    }
  }

  function stepJob(job, t, dt) {
    var a = job.a, sp, u;
    if (t < job.lap0) {
      var e = ease((t - job.t0) / job.Tt);
      a.x = job.sx + (ringX[0] - job.sx) * e;
      a.y = job.sy + (ringY[0] - job.sy) * e - Math.sin(Math.PI * e) * L.fs * 0.9;
      a.s = job.ss + (L.fs - job.ss) * e;
      a.mount = Math.min(1, a.mount + dt * 8);
      steer(a, ringX[0] - job.sx, 0, dt);
    } else if (t < job.lapEnd && !(job.end === 'vanish' && job.si >= job.shots.length && t >= job.doneAt)) {
      u = (t - job.lap0) / job.Tlap * NP;
      pathPoint(u);
      a.x = PT.x; a.y = PT.y; a.s = L.fs; a.mount = 1;
      steer(a, PT.dx, PT.dy, dt);
      a.trail += dt;
      if (a.trail > 0.018 && !quiet()) {
        a.trail = 0;
        spawn(K_SPARK, a.x - a.face * a.s * 0.75 * Math.cos(a.rot), a.y + a.s * 0.18, (Math.random() - 0.5) * 20, 12 + Math.random() * 18, 0.42, 6 + Math.random() * 4, 3 + a.c);
      }
    } else if (job.end === 'rest') {
      var r = L.alc[job.k];
      var e2 = ease((t - job.lapEnd) / job.landDur);
      var tx = r.fx, ty = r.fy - L.Sa * 0.5;
      a.x = ringX[NP] + (tx - ringX[NP]) * e2;
      a.y = ringY[NP] + (ty - ringY[NP]) * e2 - Math.sin(Math.PI * e2) * L.fs * 0.6;
      a.s = L.fs + (L.Sa - L.fs) * e2;
      steer(a, tx - ringX[NP], 0, dt);
    } else if (job.end === 'jam') {
      var e3 = ease((t - job.lapEnd) / (job.doneAt - job.lapEnd));
      var jx = L.alcRow.x + L.alcRow.w / 2, jy = L.alcRow.y - L.fs * 0.25;
      a.x = ringX[NP] + (jx - ringX[NP]) * e3; a.y = ringY[NP] + (jy - ringY[NP]) * e3;
      steer(a, 1, 0, dt);
    }
    while (job.si < job.shots.length && job.shots[job.si].at <= t) { fire(job, job.shots[job.si], t); job.si++; }
    if (t >= job.doneAt) { finishJob(job); return true; }
    return false;
  }

  function updateJobs(dt) {
    var t = T, guard = 0;
    while (guard++ < 200) {
      if (!active) {
        if (!queue.length) break;
        active = queue.shift();
        startJob(active, active.readyAt != null && active.readyAt > t - 1 ? Math.min(t, active.readyAt) : t);
      }
      if (!stepJob(active, t, dt)) break;
      var endT = active.doneAt;
      active = null;
      if (queue.length) queue[0].readyAt = endT;
      else idlePending = true;
    }
  }

  /* ------------------------------------------------------------ win sweep */
  St.playWin = function (cb) {
    if (!level) { cb && cb(); return; }
    var f = St.opt.fast;
    win = { t0: T, dur: 1.25 * Math.max(f, 0.01), d: -1, cb: cb, cells0: level.__mm ? level.__mm.cells0 : MM.parseCells(level) };
    if (f < 0.5) { finishWin(); return; }
    sfx('sweep');
  };
  function finishWin() {
    var w = win; win = null;
    view.cells = new Int8Array(w.cells0);
    buildMosaic();
    glowT = T;
    if (!quiet()) {
      for (var i = 0; i < 26; i++) {
        var x = L.ox + Math.random() * Lw * L.cs, y = L.oy + Math.random() * Lh * L.cs;
        spawn(K_SPARK, x, y, (Math.random() - 0.5) * 60, -30 - Math.random() * 60, 0.9, 10 + Math.random() * 8, Math.random() < 0.5 ? 1 : 0);
      }
    }
    if (w.cb) w.cb();
  }
  function updateWin() {
    var p = (T - win.t0) / win.dur, dmax = Lw + Lh - 2;
    var reach = Math.min(dmax, Math.floor(p * (dmax + 1)));
    while (win.d < reach) {
      win.d++;
      var d = win.d;
      for (var x = Math.max(0, d - Lh + 1); x <= Math.min(Lw - 1, d); x++) {
        var y = d - x, idx = y * Lw + x, c = win.cells0[idx];
        if (c >= 0) {
          view.cells[idx] = c; drawCell(idx, c);
          if (((x * 7 + y * 3) % 5) === 0) spawn(K_SPARK, L.ox + (x + 0.5) * L.cs, L.oy + (y + 0.5) * L.cs, (Math.random() - 0.5) * 40, -20 - Math.random() * 40, 0.7, Math.max(8, L.cs), (x + y) % 3 === 0 ? 1 : 3 + c);
        }
      }
    }
    if (p >= 1) finishWin();
  }

  /* ------------------------------------------------------------ update */
  function update(dt) {
    T += dt;
    var i;
    if (view) {
      for (i = 0; i < view.colShift.length; i++) if (view.colShift[i] > 0) view.colShift[i] = Math.max(0, view.colShift[i] - dt / (0.2 * Math.max(St.opt.fast, 0.01)));
    }
    if (level) updateJobs(dt);
    for (i = 0; i < queue.length; i++) {
      var a = queue[i].a;
      var tx = L.laneX + i * L.fs * 1.15, ty = L.laneY + Math.sin(T * 3 + a.bob) * 2;
      var k = Math.min(1, dt * 10);
      a.x += (tx - a.x) * k; a.y += (ty - a.y) * k; a.s += (L.fs * 0.9 - a.s) * k;
      a.mount = Math.min(1, a.mount + dt * 8);
      a.rot *= (1 - k);
    }
    // missiles
    for (i = 0; i < MS.length; i++) {
      var m = MS[i]; if (!m.on) continue;
      m.t += dt;
      if (m.t >= m.dur) { m.on = false; impact(m.cx, m.cy, m.c); }
    }
    for (i = 0; i < FL.length; i++) if (FL[i].on) { FL[i].t += dt; if (FL[i].t > 0.2) FL[i].on = false; }
    for (i = 0; i < HATS.length; i++) {
      var h = HATS[i]; if (!h.on) continue;
      h.t += dt; h.x += h.vx * dt; h.y += h.vy * dt; h.vy += 120 * dt; h.r += h.vr * dt;
      if (h.t > 0.8) h.on = false;
    }
    // particles
    for (i = 0; i < PN; i++) {
      if (pLife[i] <= 0) continue;
      pLife[i] -= dt;
      var kd = pKind[i];
      pX[i] += pVX[i] * dt; pY[i] += pVY[i] * dt;
      if (kd === K_SHARD) pVY[i] += 420 * dt;
      else if (kd === K_SMOKE) { pVX[i] *= 0.93; pVY[i] = pVY[i] * 0.93 - 18 * dt; pSize[i] += dt * 30; }
      else if (kd === K_DUST) { pVX[i] *= 0.9; pVY[i] *= 0.9; pSize[i] += dt * 10; }
      else { pVX[i] *= 0.95; pVY[i] = pVY[i] * 0.95 + 25 * dt; }
    }
    if (win) updateWin();
    if (jamActor) { jamActor.bob += dt; }
    var al = view ? view.alc : null;
    if (al) for (i = 0; i < al.length; i++) if (al[i] && al[i].pop > 0) al[i].pop = Math.max(0, al[i].pop - dt * 5);
    if (active) active.a.pop = Math.max(0, active.a.pop - dt * 6);
    if (idlePending && !active && !queue.length) {
      idlePending = false;
      if (St.on.idle) St.on.idle();
    }
  }

  /* ------------------------------------------------------------ draw */
  function drawFlyer(a, alpha) {
    var S = a.s, ci = CI[a.c];
    if (!ci) return;
    // glow underneath
    cx.globalCompositeOperation = 'lighter';
    cx.globalAlpha = 0.16 * (alpha == null ? 1 : alpha);
    cx.drawImage(ci.glow, a.x - S * 0.6, a.y - S * 0.5, S * 1.2, S * 1.2);
    cx.globalCompositeOperation = 'source-over';
    cx.globalAlpha = alpha == null ? 1 : alpha;
    cx.save();
    cx.translate(a.x, a.y + S * 0.28);
    cx.rotate(a.rot);
    cx.scale(a.face, 1);
    var st = a.mount;
    cx.save(); cx.translate(0, -S * 0.02); cx.scale(0.92, 0.92);
    figure(cx, S, ci, 4, st * 0.9);
    cx.restore();
    if (a.mount > 0) {
      cx.globalAlpha = (alpha == null ? 1 : alpha) * Math.min(1, a.mount * 1.5);
      broomH(cx, S);
      cx.fillStyle = '#3a2440'; cx.beginPath(); cx.ellipse(S * 0.12, S * 0.03, S * 0.07, S * 0.04, 0, 0, TAU); cx.fill();
    }
    cx.restore();
    // staff glow
    cx.globalCompositeOperation = 'lighter';
    cx.globalAlpha = (0.55 + 0.25 * Math.sin(T * 9 + a.bob)) * (alpha == null ? 1 : alpha);
    var gx = a.x + a.face * S * 0.28, gy = a.y + S * 0.28 - S * 0.68;
    cx.drawImage(ci.glow, gx - S * 0.22, gy - S * 0.22, S * 0.44, S * 0.44);
    cx.globalCompositeOperation = 'source-over';
    cx.globalAlpha = 1;
  }

  function drawPreview() {
    if (!preview || !preview.length) return;
    var cs = L.cs, pulse = 0.5 + 0.5 * Math.sin(T * 7);
    cx.fillStyle = 'rgba(255,255,255,' + (0.22 + 0.2 * pulse).toFixed(3) + ')';
    cx.strokeStyle = 'rgba(255,255,255,0.95)'; cx.lineWidth = Math.max(1, cs * 0.1);
    for (var i = 0; i < preview.length; i++) {
      var idx = preview[i], x = L.ox + (idx % Lw) * cs, y = L.oy + ((idx / Lw) | 0) * cs;
      if (view.cells[idx] < 0) continue;
      cx.fillRect(x, y, cs, cs);
      cx.strokeRect(x + 0.5, y + 0.5, cs - 1, cs - 1);
    }
  }

  function drawAlcoves() {
    var free = 0, pending = 0, i;
    for (i = 0; i < view.alc.length; i++) if (!view.alc[i]) free++;
    if (active && !active.done && active.end === 'rest') pending++;
    for (i = 0; i < queue.length; i++) if (queue[i].ev) { var ev = queue[i].ev; for (var j = ev.length - 1; j >= 0; j--) if (ev[j].type === 'rest') { pending++; break; } }
    var logicalFree = free - pending;
    var ar = L.alcRow;
    if (logicalFree <= 1 && !win) {
      var red = logicalFree <= 0, pulse = 0.5 + 0.5 * Math.sin(T * (red ? 7 : 4));
      rr(cx, ar.x, ar.y, ar.w, ar.h, 10);
      cx.fillStyle = red ? 'rgba(255,60,70,' + (0.1 + 0.1 * pulse).toFixed(3) + ')' : 'rgba(255,176,50,' + (0.07 + 0.07 * pulse).toFixed(3) + ')';
      cx.fill();
      cx.lineWidth = 2; cx.strokeStyle = red ? 'rgba(255,90,90,' + (0.55 + 0.4 * pulse).toFixed(3) + ')' : 'rgba(255,190,80,' + (0.45 + 0.35 * pulse).toFixed(3) + ')';
      cx.stroke();
    }
    for (i = 0; i < view.alc.length; i++) {
      var w = view.alc[i]; if (!w) continue;
      var r = L.alc[i], S = L.Sa;
      var asleep = T - w.since > 1.6;
      var sq = 1, dtl = T - w.land;
      if (dtl < 0.3) sq = 1 - 0.18 * Math.sin(dtl / 0.3 * Math.PI);
      var isHold = pressed && pressed.from === 'alcove' && pressed.i === i;
      drawSprite(sprite(w.c, asleep ? 2 : 1, L.Sa), r.fx, r.fy, isHold ? S * 0.94 : S, sq);
      pill(r.fx, r.fy - S * 1.07 - 7, num(w.m), 11, w.pop || 0);
      if (asleep) {
        var ph = ((T - w.since) * 0.6 + i * 0.37) % 1;
        cx.fillStyle = 'rgba(255,255,255,' + (0.85 * (1 - ph)).toFixed(3) + ')';
        cx.font = font(Math.round(9 + ph * 5), 800); cx.textAlign = 'center'; cx.textBaseline = 'middle';
        cx.fillText('z', r.fx + S * 0.28 + ph * 6, r.fy - S * 0.75 - ph * 12);
        var ph2 = (ph + 0.5) % 1;
        cx.fillStyle = 'rgba(255,255,255,' + (0.85 * (1 - ph2)).toFixed(3) + ')';
        cx.font = font(Math.round(8 + ph2 * 4), 800);
        cx.fillText('z', r.fx + S * 0.28 + ph2 * 6, r.fy - S * 0.75 - ph2 * 12);
      }
      if (badges && badges.alc) drawBadge(r.fx + S * 0.38, r.fy - S * 0.2, badges.alc[i]);
    }
  }

  function drawBadge(x, y, n) {
    if (n == null) return;
    var on = n > 0;
    cx.beginPath(); cx.arc(x, y, 8.5, 0, TAU);
    cx.fillStyle = on ? 'rgba(255,214,107,0.95)' : 'rgba(80,80,100,0.85)'; cx.fill();
    cx.lineWidth = 1; cx.strokeStyle = 'rgba(0,0,0,0.5)'; cx.stroke();
    cx.fillStyle = on ? '#2a1a10' : '#ddd'; cx.font = font(10); cx.textAlign = 'center'; cx.textBaseline = 'middle';
    cx.fillText(num(n), x, y + 0.5);
  }

  function drawColumns() {
    var nc = L.cols.length;
    for (var i = 0; i < nc; i++) {
      var col = level.columns[i], p = view.colPos[i], left = col.length - p, c = L.cols[i];
      var sh = view.colShift[i] > 0 ? ease(view.colShift[i]) : 0;
      if (left <= 0) {
        cx.setLineDash([4, 4]); cx.strokeStyle = 'rgba(255,255,255,0.18)'; cx.lineWidth = 1.5;
        cx.beginPath(); cx.arc(c.cx, L.slotY[0] - L.Sf * 0.45, L.Sf * 0.32, 0, TAU); cx.stroke(); cx.setLineDash([]);
        continue;
      }
      for (var k = Math.min(L.nShow, left - 1); k >= 0; k--) {
        var wz = col[p + k];
        var fy = L.slotY[k] + (L.slotY[k + 1] - L.slotY[k]) * sh;
        var S = L.slotS[k] + (L.slotS[k + 1] - L.slotS[k]) * sh;
        var alpha = 1;
        if (k === L.nShow && sh > 0) alpha = 1 - sh;
        var front = k === 0;
        var bob = Math.sin(T * 2.3 + i * 1.7 + k * 0.9) * (front ? 1.6 : 0.9);
        if (front && pressed && pressed.from === 'col' && pressed.i === i) S *= 0.93;
        var cloak = wz.cloaked && !front;
        if (alpha < 1) cx.globalAlpha = alpha;
        if (front) {
          cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = 0.22 + 0.08 * Math.sin(T * 2 + i);
          var gl = CI[wz.c] && CI[wz.c].glow; if (gl) cx.drawImage(gl, c.cx - S * 0.62, fy - S * 1.02, S * 1.24, S * 1.24);
          cx.globalCompositeOperation = 'source-over'; cx.globalAlpha = alpha;
        }
        drawSprite(sprite(wz.c, cloak ? 3 : 0, front ? L.Sf : L.Sq), c.cx, fy + bob, S);
        if (front) pill(c.cx, fy + bob - S * 1.05 - 9, num(wz.m), 14, 0);
        else pill(c.cx, fy + bob - S * 1.05 - 6, cloak ? '?' : num(wz.m), 10, 0, 'rgba(18,12,34,0.7)', 'rgba(255,255,255,0.22)');
        if (alpha < 1) cx.globalAlpha = 1;
        if (front && badges && badges.col) drawBadge(c.cx + S * 0.36, fy - S * 0.18, badges.col[i]);
      }
      cx.fillStyle = 'rgba(255,255,255,0.6)'; cx.font = font(11, 700); cx.textAlign = 'center'; cx.textBaseline = 'middle';
      cx.fillText(left === 1 ? 'last one' : left + ' left', c.cx, L.countY);
    }
  }

  function drawActors() {
    for (var i = queue.length - 1; i >= 0; i--) { var a = queue[i].a; drawFlyer(a, 0.92); pill(a.x, a.y - a.s * 0.62, num(a.m), 10, 0); }
    if (jamActor) {
      var j = jamActor, sh = T - j.t0 < 0.6 ? Math.sin(T * 50) * 3 * (1 - (T - j.t0) / 0.6) : 0;
      var ox = j.x; j.x += sh; j.y += Math.sin(T * 3) * 0.15;
      drawFlyer(j);
      j.x = ox;
      pill(j.x, j.y - j.s * 0.7, '!', 13, 0.15 + 0.15 * Math.sin(T * 6), 'rgba(220,50,60,0.95)', 'rgba(255,255,255,0.7)');
    }
    if (active) {
      var b = active.a;
      drawFlyer(b);
      pill(b.x, b.y - b.s * 0.66, num(b.m), 12, b.pop);
    }
  }

  function drawMissiles() {
    cx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < MS.length; i++) {
      var m = MS[i]; if (!m.on) continue;
      var ci = CI[m.c]; if (!ci) continue;
      var dx = m.x1 - m.x0, dy = m.y1 - m.y0, len = Math.sqrt(dx * dx + dy * dy) || 1;
      var nx = -dy / len, ny = dx / len, arc = len * 0.12 * m.arc;
      var r = Math.max(5, L.cs * 0.55);
      for (var k = 3; k >= 0; k--) {
        var t = m.t / m.dur - k * 0.09; if (t < 0) continue;
        var bend = Math.sin(Math.PI * t) * arc;
        var x = m.x0 + dx * t + nx * bend, y = m.y0 + dy * t + ny * bend, rr2 = r * (1 - k * 0.2);
        cx.globalAlpha = k === 0 ? 1 : 0.5 - k * 0.12;
        cx.drawImage(ci.glow, x - rr2 * 1.6, y - rr2 * 1.6, rr2 * 3.2, rr2 * 3.2);
      }
    }
    cx.globalAlpha = 1;
    cx.globalCompositeOperation = 'source-over';
  }

  function drawFlashes() {
    for (var i = 0; i < FL.length; i++) {
      var f = FL[i]; if (!f.on) continue;
      var k = f.t / 0.2, s = f.s * (1 + k * 0.5);
      cx.globalAlpha = (1 - k) * 0.95; cx.fillStyle = '#fff';
      cx.fillRect(f.x - s / 2, f.y - s / 2, s, s);
    }
    cx.globalAlpha = 1;
  }

  function drawParticles() {
    var i, a;
    for (i = 0; i < PN; i++) {
      if (pLife[i] <= 0 || pKind[i] !== K_SMOKE && pKind[i] !== K_DUST) continue;
      a = pLife[i] / pMax[i]; cx.globalAlpha = a * (pKind[i] === K_DUST ? 0.45 : 0.8);
      var s = pSize[i]; cx.drawImage(PCOL[2].spark, pX[i] - s / 2, pY[i] - s / 2, s, s);
    }
    cx.globalAlpha = 1;
    for (i = 0; i < PN; i++) {
      if (pLife[i] <= 0 || pKind[i] !== K_SHARD) continue;
      a = pLife[i] / pMax[i]; cx.globalAlpha = a; cx.fillStyle = PCOL[pCol[i]] ? PCOL[pCol[i]].css : '#fff';
      cx.fillRect(pX[i] - pSize[i] / 2, pY[i] - pSize[i] / 2, pSize[i], pSize[i]);
    }
    cx.globalCompositeOperation = 'lighter';
    for (i = 0; i < PN; i++) {
      if (pLife[i] <= 0 || pKind[i] !== K_SPARK) continue;
      a = pLife[i] / pMax[i]; cx.globalAlpha = a;
      var sz = pSize[i] * (0.6 + 0.4 * a), pc = PCOL[pCol[i]];
      if (pc) cx.drawImage(pc.spark, pX[i] - sz / 2, pY[i] - sz / 2, sz, sz);
    }
    cx.globalCompositeOperation = 'source-over';
    cx.globalAlpha = 1;
  }

  function drawHats() {
    for (var i = 0; i < HATS.length; i++) {
      var h = HATS[i]; if (!h.on) continue;
      cx.save(); cx.globalAlpha = Math.max(0, 1 - h.t / 0.8);
      cx.translate(h.x, h.y); cx.rotate(h.r); hatOnly(cx, h.s * 0.9, CI[h.c] || CI[0]);
      cx.restore();
    }
    cx.globalAlpha = 1;
  }

  function drawHint() {
    if (!hint) return;
    var r = St.targetRect(hint);
    if (!r) return;
    var t = T - hint.t0, p = (t * 1.6) % 1;
    cx.lineWidth = 3; cx.strokeStyle = 'rgba(255,214,107,' + (0.9 * (1 - p)).toFixed(3) + ')';
    cx.beginPath(); cx.arc(r.x, r.y, r.r * (0.85 + p * 0.5), 0, TAU); cx.stroke();
    cx.lineWidth = 2.5; cx.strokeStyle = 'rgba(255,230,150,0.95)';
    cx.beginPath(); cx.arc(r.x, r.y, r.r * 0.9, 0, TAU); cx.stroke();
    var ay = r.y - r.r * 1.05 - 26 - Math.abs(Math.sin(t * 5)) * 7;
    cx.fillStyle = '#ffd66b'; cx.strokeStyle = 'rgba(40,20,0,0.6)'; cx.lineWidth = 1.5;
    cx.beginPath(); cx.moveTo(r.x, ay + 10); cx.lineTo(r.x - 9, ay); cx.lineTo(r.x - 3.5, ay); cx.lineTo(r.x - 3.5, ay - 9);
    cx.lineTo(r.x + 3.5, ay - 9); cx.lineTo(r.x + 3.5, ay); cx.lineTo(r.x + 9, ay); cx.closePath(); cx.fill(); cx.stroke();
  }

  function drawGlow() {
    var t = T - glowT;
    if (t < 0 || t > 1.6) return;
    var a = t < 0.25 ? t / 0.25 : 1 - (t - 0.25) / 1.35;
    cx.globalCompositeOperation = 'lighter';
    cx.globalAlpha = Math.max(0, a) * 0.4;
    cx.fillStyle = '#fff6d8';
    var pad = L.cs * 0.6;
    rr(cx, L.ox - pad, L.oy - pad, Lw * L.cs + pad * 2, Lh * L.cs + pad * 2, 8); cx.fill();
    cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
  }

  function draw() {
    if (!level || !view || !base) return;
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.drawImage(base, 0, 0, W, H);
    cx.imageSmoothingEnabled = false;
    cx.drawImage(mos, L.ox, L.oy, Lw * L.cs, Lh * L.cs);
    cx.imageSmoothingEnabled = true;
    if (win) {
      var p = Math.min(1, (T - win.t0) / win.dur), d = p * (Lw + Lh);
      cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = 0.5;
      var gx = L.ox + d * L.cs * 0.5, gy = L.oy + d * L.cs * 0.5;
      var g = cx.createLinearGradient(gx - L.cs * 3, gy - L.cs * 3, gx + L.cs * 3, gy + L.cs * 3);
      g.addColorStop(0, 'rgba(255,240,200,0)'); g.addColorStop(0.5, 'rgba(255,240,200,0.8)'); g.addColorStop(1, 'rgba(255,240,200,0)');
      cx.fillStyle = g; cx.fillRect(L.ox, L.oy, Lw * L.cs, Lh * L.cs);
      cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
    }
    drawGlow();
    drawPreview();
    drawFlashes();
    drawAlcoves();
    drawColumns();
    drawActors();
    drawMissiles();
    drawParticles();
    drawHats();
    drawHint();
  }

  /* ------------------------------------------------------------ loop */
  function frame(ts) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    var now = ts / 1000;
    var dt = lastTs ? Math.min(0.05, Math.max(0, now - lastTs)) : 0.016;
    lastTs = now;
    update(dt);
    draw();
  }
  St.init = function (canvas) { cv = canvas; cx = cv.getContext('2d'); };
  St.start = function () { if (running) return; running = true; lastTs = 0; raf = requestAnimationFrame(frame); };
  St.stop = function () { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; };
  St.now = function () { return T; };
  St.debug = function () {
    var n = 0; for (var i = 0; i < MS.length; i++) if (MS[i].on) n++;
    return { missiles: n, queue: queue.length, active: !!active, jam: !!jamActor, win: !!win };
  };

  /* Draw a picture (level cells + palette) into a canvas, one pixel per cell; scale with CSS. */
  St.pictureCanvas = function (lv) {
    var c = document.createElement('canvas'); c.width = lv.w; c.height = lv.h;
    var g = c.getContext('2d'), cells = MM.parseCells(lv), img = g.createImageData(lv.w, lv.h), pal = lv.palette.map(hexRgb);
    for (var i = 0; i < cells.length; i++) {
      var v = cells[i], o = i * 4;
      if (v < 0) { img.data[o + 3] = 0; continue; }
      img.data[o] = pal[v][0]; img.data[o + 1] = pal[v][1]; img.data[o + 2] = pal[v][2]; img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  };

  /* A standalone wizard drawing for menus (title, empty states). */
  St.drawMenuWizard = function (canvas, hexColour, flying, t) {
    var g = canvas.getContext('2d'), d = Math.min(window.devicePixelRatio || 1, 3);
    var w = canvas.clientWidth || 80, h = canvas.clientHeight || 80;
    if (canvas.width !== Math.round(w * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); }
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    var ci = colourInfo(hexColour, 3), S = h * 0.72;
    g.save();
    if (flying) {
      var y = h * 0.5 + Math.sin((t || 0) * 2.2) * 3;
      g.translate(w / 2, y + S * 0.28); g.rotate(-0.08 + Math.sin((t || 0) * 1.3) * 0.05);
      figure(g, S, ci, 4, 0.85); broomH(g, S);
      g.fillStyle = '#3a2440'; g.beginPath(); g.ellipse(S * 0.12, S * 0.03, S * 0.07, S * 0.04, 0, 0, TAU); g.fill();
    } else {
      g.translate(w / 2, h * 0.94); figure(g, S, ci, 0, 0);
    }
    g.restore();
  };
})(typeof globalThis !== 'undefined' ? globalThis.MM : window.MM);
