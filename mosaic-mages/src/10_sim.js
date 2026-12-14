/* ==========================================================================
 * Mosaic Mages - 10_sim.js : the rules (no drawing code).
 * Shared by the page (concatenated as a plain script, attaches to global MM)
 * and by the Node tools (require('./src/10_sim.js') returns MM).
 *
 * LEVEL FORMAT
 * ------------
 * {
 *   id: 'calm-01', name: 'Potion Bottle', chapter: 'study', track: 'calm', number: 1,
 *   w: 10, h: 10,                       // mosaic size in cells
 *   palette: ['#2b1b3d', '#7fd1ff'],    // colour index -> css colour
 *   cells: ...,                         // w*h entries, row-major (y down), any of:
 *                                       //  - array of numbers: colour index, -1 = empty
 *                                       //  - string of w*h chars: '.' empty, '0'-'9' then 'a'-'z' = index 0-35
 *                                       //  - array of h row strings in the same char code (what 80_levels.js uses)
 *   columns: [[{c: 0, m: 5}, {c: 1, m: 12, cloaked: true}, ...], ...],
 *                                       // column 0 is the leftmost queue; element 0 is the FRONT wizard.
 *                                       // c = colour index, m = mana, cloaked = colour hidden until at the front
 *                                       // (cloaked is presentation only; the rules ignore it)
 *   alcoves: 5,                         // number of resting places
 *   solution: 'c0 c1 a0 c2 ...',        // one known winning line (see MOVES); array of move objects also accepted
 *   grade: { winRate, peakAlcoves, solutionLength }   // written by the generator, informational
 * }
 * Invariant: for every colour, total mana of its wizards == number of cells of that colour.
 *
 * MOVES
 * -----
 * A move is {from: 'col', i: n} (send the front wizard of column n) or {from: 'alcove', i: n}
 * (send the wizard resting in alcove n). Compact token form: 'c3' / 'a1'. MM.send accepts both;
 * MM.parseMoves('c0 c1 a0') -> [move objects]; MM.moveToken(move) -> 'c0'.
 *
 * GEOMETRY
 * --------
 * Cells are addressed (x, y), x = 0..w-1 left to right, y = 0..h-1 top to bottom.
 * The flight path is one cell outside the mosaic. MM.pathPositions(w, h) lists its 2w+2h+4
 * positions in flight order. Position 0 is the bottom-left corner (-1, h); the wizard flies
 * clockwise on screen: up the left side (x = -1, y = h-1 .. 0), corner (-1,-1), along the top
 * (y = -1, x = 0 .. w-1), corner (w,-1), down the right side (x = w, y = 0 .. h-1), corner (w,h),
 * along the bottom (y = h, x = w-1 .. 0), then lands back at position 0. Corners have no line of sight.
 * From the left side the wizard looks right along its row; top looks down; right looks left;
 * bottom looks up. The first non-empty cell on that line is "exposed".
 *
 * API
 * ---
 * MM.BURST                     true: keep firing along a line while the newly exposed cell matches.
 * MM.newState(level)           -> state (fresh puzzle)
 * MM.cloneState(state)         -> deep copy
 * MM.send(state, move)         -> {state, events, jam, won}; never mutates its input.
 * MM.legalMoves(state)         -> every move the player may make now (fronts + all resting wizards)
 * MM.usefulMoves(state)        -> legal moves minus alcove sends that would hit nothing
 * MM.canHit(state, colour)     -> is a cell of that colour exposed anywhere right now
 * MM.isWon(state), MM.isJammed(state), MM.isSoftJam(state)
 * MM.cellAt(state, x, y)       -> colour index or -1
 * MM.frontOf(state, col)       -> {c, m, cloaked} or null;   MM.columnRest(state, col) -> remaining wizards array
 * MM.alcoveAt(state, k)        -> {c, m} or null;            MM.freeAlcoves(state) -> count
 * MM.cellsLeft(state)
 * state.moves                  -> array of move tokens made so far ('c0', 'a2', ...)
 * state.jammed / state.won     -> booleans; state.jamWizard = {c, m} when jammed
 *
 * EVENTS (ordered, for the renderer to animate) returned by MM.send:
 *   {type:'takeoff', from:'col'|'alcove', i, c, m, cloaked}  wizard leaves column i / alcove i
 *                                                             (for 'col' the column then shuffles forward)
 *   {type:'step', pos, x, y, side:'corner'|'left'|'top'|'right'|'bottom', line}   one per path position, 0..N-1
 *   {type:'shot', pos, x, y, c, mana, burst}   fired from the current step at cell (x,y); mana = mana after;
 *                                              burst = 0 for the first shot at this position, 1, 2... after
 *   then exactly one ending:
 *   {type:'vanish', c}                         mana reached 0 (on its last shot; it still finishes the lap visually
 *                                              if the renderer likes, the rules stop shooting at mana 0)
 *   {type:'rest', alcove: k, c, m}             lands in alcove k with m mana
 *   {type:'jam', c, m}                         no free alcove: the level is jammed
 *   and, if the mosaic is now empty, a final {type:'win'}.
 * ========================================================================== */
(function (root, factory) {
  var MM = root.MM || (root.MM = {});
  factory(MM);
  if (typeof module !== 'undefined' && module.exports) module.exports = MM;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function (MM) {
  'use strict';

  MM.BURST = true;

  var CODE = '0123456789abcdefghijklmnopqrstuvwxyz';

  /* ---------- seeded PRNG (mulberry32), shared by solver / generator ---------- */
  MM.rng = function (seed) {
    var a = (seed >>> 0) || 0x9e3779b9;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  /* ---------- level parsing ---------- */
  function parseCells(level) {
    var w = level.w, h = level.h, n = w * h, out = new Int8Array(n), i, src = level.cells;
    if (typeof src === 'string') {
      if (src.length !== n) throw new Error('cells string length ' + src.length + ' != ' + n);
      for (i = 0; i < n; i++) out[i] = charToColour(src.charAt(i));
    } else if (src && src.length === h && typeof src[0] === 'string' && (h !== n)) {
      for (var y = 0; y < h; y++) {
        if (src[y].length !== w) throw new Error('row ' + y + ' length ' + src[y].length + ' != ' + w);
        for (var x = 0; x < w; x++) out[y * w + x] = charToColour(src[y].charAt(x));
      }
    } else {
      if (!src || src.length !== n) throw new Error('cells length mismatch');
      for (i = 0; i < n; i++) {
        var v = src[i];
        out[i] = (v === null || v === undefined || v < 0) ? -1 : v;
      }
    }
    return out;
  }
  function charToColour(ch) {
    if (ch === '.' || ch === ' ') return -1;
    var k = CODE.indexOf(ch.toLowerCase());
    if (k < 0) throw new Error('bad cell char ' + ch);
    return k;
  }
  MM.cellsToRows = function (cells, w, h) {
    var rows = [];
    for (var y = 0; y < h; y++) {
      var s = '';
      for (var x = 0; x < w; x++) { var v = cells[y * w + x]; s += v < 0 ? '.' : CODE.charAt(v); }
      rows.push(s);
    }
    return rows;
  };
  MM.parseCells = function (level) { return parseCells(level); };

  /* ---------- moves ---------- */
  function normMove(mv) {
    if (typeof mv === 'string') {
      var k = parseInt(mv.slice(1), 10);
      if (mv.charAt(0) === 'c') return { from: 'col', i: k };
      if (mv.charAt(0) === 'a') return { from: 'alcove', i: k };
      throw new Error('bad move ' + mv);
    }
    return mv;
  }
  MM.moveToken = function (mv) { mv = normMove(mv); return (mv.from === 'col' ? 'c' : 'a') + mv.i; };
  MM.parseMoves = function (sol) {
    if (!sol) return [];
    if (typeof sol === 'string') sol = sol.split(/\s+/).filter(function (t) { return t.length; });
    return sol.map(normMove);
  };
  MM.normMove = normMove;

  /* ---------- geometry ---------- */
  MM.pathPositions = function (w, h) {
    var p = [], x, y;
    p.push({ x: -1, y: h, side: 'corner', line: -1 });
    for (y = h - 1; y >= 0; y--) p.push({ x: -1, y: y, side: 'left', line: y });
    p.push({ x: -1, y: -1, side: 'corner', line: -1 });
    for (x = 0; x < w; x++) p.push({ x: x, y: -1, side: 'top', line: h + x });
    p.push({ x: w, y: -1, side: 'corner', line: -1 });
    for (y = 0; y < h; y++) p.push({ x: w, y: y, side: 'right', line: h + w + y });
    p.push({ x: w, y: h, side: 'corner', line: -1 });
    for (x = w - 1; x >= 0; x--) p.push({ x: x, y: h, side: 'bottom', line: 2 * h + w + x });
    return p;
  };

  /* Per-level context shared by every state of that level (immutable). */
  function makeCtx(w, h, nColours) {
    var L = 2 * (w + h), ls = new Int32Array(L), lstep = new Int32Array(L), llen = new Int32Array(L), i;
    for (var y = 0; y < h; y++) {
      ls[y] = y * w; lstep[y] = 1; llen[y] = w;                       // left side, looking right
      ls[h + w + y] = y * w + w - 1; lstep[h + w + y] = -1; llen[h + w + y] = w; // right side, looking left
    }
    for (var x = 0; x < w; x++) {
      ls[h + x] = x; lstep[h + x] = w; llen[h + x] = h;              // top, looking down
      ls[2 * h + w + x] = (h - 1) * w + x; lstep[2 * h + w + x] = -w; llen[2 * h + w + x] = h; // bottom, looking up
    }
    var path = MM.pathPositions(w, h);
    var pathLine = new Int32Array(path.length);
    for (i = 0; i < path.length; i++) pathLine[i] = path[i].line;
    // lines in flight order, corners removed (fast laps)
    var order = new Int32Array(L), oi = 0;
    for (i = 0; i < path.length; i++) if (pathLine[i] >= 0) order[oi++] = pathLine[i];
    // Zobrist keys for removed cells (two 32-bit halves), deterministic per size
    var r = MM.rng(w * 7919 + h * 104729 + 17), n = w * h;
    var zA = new Int32Array(n), zB = new Int32Array(n);
    for (i = 0; i < n; i++) { zA[i] = (r() * 4294967296) | 0; zB[i] = (r() * 4294967296) | 0; }
    return { w: w, h: h, n: n, L: L, ls: ls, lstep: lstep, llen: llen, path: path, pathLine: pathLine,
      order: order, zA: zA, zB: zB, nColours: nColours };
  }
  MM._makeCtx = makeCtx;

  /* ---------- grid core (used by sim, solver and generator) ----------
   * A "grid" is {cells: Int8Array, fronts: Int16Array(L), left, counts: Int16Array(colours), hA, hB}
   * fronts[line] = depth of the first non-empty cell on that line (== line length when empty). */
  function initGrid(ctx, cells, nColours) {
    var g = { cells: cells, fronts: new Int16Array(ctx.L), left: 0, counts: new Int16Array(Math.max(1, nColours)), hA: 0, hB: 0 };
    for (var i = 0; i < ctx.n; i++) if (cells[i] >= 0) { g.left++; g.counts[cells[i]]++; }
    for (var l = 0; l < ctx.L; l++) advance(ctx, g, l);
    return g;
  }
  function advance(ctx, g, l) {
    var d = g.fronts[l], len = ctx.llen[l], s = ctx.ls[l], st = ctx.lstep[l], cells = g.cells;
    while (d < len && cells[s + d * st] < 0) d++;
    g.fronts[l] = d;
  }
  function removeCell(ctx, g, idx) {
    var c = g.cells[idx];
    g.cells[idx] = -1; g.left--; g.counts[c]--;
    g.hA ^= ctx.zA[idx]; g.hB ^= ctx.zB[idx];
    var w = ctx.w, h = ctx.h, x = idx % w, y = (idx - x) / w;
    advance(ctx, g, y); advance(ctx, g, h + w + y); advance(ctx, g, h + x); advance(ctx, g, 2 * h + w + x);
  }
  /* Exposed cell index on line l, or -1 */
  function exposedOn(ctx, g, l) {
    var d = g.fronts[l];
    return d < ctx.llen[l] ? ctx.ls[l] + d * ctx.lstep[l] : -1;
  }
  /* Bitmask of colours exposed anywhere. */
  function exposedMask(ctx, g) {
    var m = 0, cells = g.cells, fr = g.fronts, ls = ctx.ls, st = ctx.lstep, ln = ctx.llen;
    for (var l = 0; l < ctx.L; l++) { var d = fr[l]; if (d < ln[l]) m |= 1 << cells[ls[l] + d * st[l]]; }
    return m;
  }
  /* Fly one lap with colour c and mana; returns mana left. Mutates g. Fast path, no events. */
  function lapFast(ctx, g, c, mana, burst) {
    var order = ctx.order, fr = g.fronts, cells = g.cells, ls = ctx.ls, st = ctx.lstep, ln = ctx.llen;
    for (var k = 0; k < order.length && mana > 0; k++) {
      var l = order[k];
      for (;;) {
        var d = fr[l];
        if (d >= ln[l]) break;
        var idx = ls[l] + d * st[l];
        if (cells[idx] !== c) break;
        removeCell(ctx, g, idx); mana--;
        if (!burst || mana <= 0) break;
      }
    }
    return mana;
  }
  /* Same lap, emitting events. */
  function lapEvents(ctx, g, c, mana, burst, ev) {
    var path = ctx.path, w = ctx.w;
    for (var p = 0; p < path.length; p++) {
      var pp = path[p], l = pp.line;
      ev.push({ type: 'step', pos: p, x: pp.x, y: pp.y, side: pp.side, line: l });
      if (l < 0) continue;
      var b = 0;
      while (mana > 0) {
        var idx = exposedOn(ctx, g, l);
        if (idx < 0 || g.cells[idx] !== c) break;
        removeCell(ctx, g, idx); mana--;
        ev.push({ type: 'shot', pos: p, x: idx % w, y: (idx - idx % w) / w, c: c, mana: mana, burst: b++ });
        if (!burst) break;
      }
    }
    return mana;
  }
  MM._grid = { init: initGrid, removeCell: removeCell, exposedMask: exposedMask, lapFast: lapFast,
    lapEvents: lapEvents, exposedOn: exposedOn };
  MM._cloneGrid = function (g) {
    return { cells: new Int8Array(g.cells), fronts: new Int16Array(g.fronts), left: g.left,
      counts: new Int16Array(g.counts), hA: g.hA, hB: g.hB };
  };

  /* ---------- level context (columns flattened for speed) ---------- */
  function levelCtx(level) {
    if (level.__mm) return level.__mm;
    var ncol = level.columns.length, i, k, nW = 0;
    var nColours = level.palette ? level.palette.length : 0;
    for (k = 0; k < ncol; k++) nW += level.columns[k].length;
    var colStart = new Int32Array(ncol + 1), colC = new Int8Array(nW), colM = new Int16Array(nW);
    var pos = 0;
    for (k = 0; k < ncol; k++) {
      colStart[k] = pos;
      for (i = 0; i < level.columns[k].length; i++) {
        var wz = level.columns[k][i];
        colC[pos] = wz.c; colM[pos] = wz.m; if (wz.c + 1 > nColours) nColours = wz.c + 1; pos++;
      }
    }
    colStart[ncol] = pos;
    var cells = parseCells(level);
    for (i = 0; i < cells.length; i++) if (cells[i] + 1 > nColours) nColours = cells[i] + 1;
    var ctx = makeCtx(level.w, level.h, nColours);
    ctx.ncol = ncol; ctx.colStart = colStart; ctx.colC = colC; ctx.colM = colM; ctx.nW = nW;
    ctx.A = level.alcoves == null ? 5 : level.alcoves;
    ctx.cells0 = cells;
    // Zobrist for column positions and alcove multiset
    var r = MM.rng(nW * 31 + ncol * 977 + 3);
    ctx.zcA = new Int32Array(nW + ncol + 1); ctx.zcB = new Int32Array(nW + ncol + 1);
    for (i = 0; i < ctx.zcA.length; i++) { ctx.zcA[i] = (r() * 4294967296) | 0; ctx.zcB[i] = (r() * 4294967296) | 0; }
    try { Object.defineProperty(level, '__mm', { value: ctx, enumerable: false, configurable: true }); } catch (e) { /* frozen */ }
    return ctx;
  }
  MM._levelCtx = levelCtx;

  /* ---------- states ---------- */
  MM.newState = function (level) {
    var ctx = levelCtx(level);
    var g = initGrid(ctx, new Int8Array(ctx.cells0), ctx.nColours);
    return {
      level: level, ctx: ctx, g: g,
      colPos: new Int16Array(ctx.ncol),
      alcC: new Int8Array(ctx.A).fill(-1), alcM: new Int16Array(ctx.A),
      jammed: false, won: g.left === 0, jamWizard: null,
      moves: []
    };
  };
  function cloneState(s, keepMoves) {
    return {
      level: s.level, ctx: s.ctx, g: MM._cloneGrid(s.g),
      colPos: new Int16Array(s.colPos), alcC: new Int8Array(s.alcC), alcM: new Int16Array(s.alcM),
      jammed: s.jammed, won: s.won, jamWizard: s.jamWizard,
      moves: keepMoves === false || !s.moves ? null : s.moves.slice()
    };
  }
  MM.cloneState = function (s) { return cloneState(s, true); };
  MM._cloneBare = function (s) { return cloneState(s, false); };

  /* Copy src into dst in place (no allocation; for playouts). */
  MM._copyInto = function (dst, src) {
    dst.g.cells.set(src.g.cells); dst.g.fronts.set(src.g.fronts); dst.g.counts.set(src.g.counts);
    dst.g.left = src.g.left; dst.g.hA = src.g.hA; dst.g.hB = src.g.hB;
    dst.colPos.set(src.colPos); dst.alcC.set(src.alcC); dst.alcM.set(src.alcM);
    dst.jammed = src.jammed; dst.won = src.won; dst.jamWizard = src.jamWizard;
  };

  /* Core move application. Mutates s. ev = array or null. Returns outcome code:
   * 0 vanished, 1 rested, 2 jammed, -1 illegal. Sets s.lastHits. */
  function apply(s, mv, ev) {
    var ctx = s.ctx, c, m, cloaked = false, fromCol = mv.from === 'col', i = mv.i;
    if (s.jammed || s.won) return -1;
    if (fromCol) {
      if (i < 0 || i >= ctx.ncol) return -1;
      var p = ctx.colStart[i] + s.colPos[i];
      if (p >= ctx.colStart[i + 1]) return -1;
      c = ctx.colC[p]; m = ctx.colM[p];
      if (ev) { var wz = s.level.columns[i][s.colPos[i]]; cloaked = !!(wz && wz.cloaked); }
      s.colPos[i]++;
    } else {
      if (i < 0 || i >= ctx.A || s.alcC[i] < 0) return -1;
      c = s.alcC[i]; m = s.alcM[i];
      s.alcC[i] = -1; s.alcM[i] = 0;                        // frees the alcove on take-off
    }
    if (ev) ev.push({ type: 'takeoff', from: fromCol ? 'col' : 'alcove', i: i, c: c, m: m, cloaked: cloaked });
    var before = m;
    m = ev ? lapEvents(ctx, s.g, c, m, MM.BURST, ev) : lapFast(ctx, s.g, c, m, MM.BURST);
    s.lastHits = before - m;
    var code;
    if (m <= 0) {
      code = 0;
      if (ev) ev.push({ type: 'vanish', c: c });
    } else {
      var k = -1;
      for (var a = 0; a < ctx.A; a++) if (s.alcC[a] < 0) { k = a; break; }
      if (k < 0) {
        code = 2; s.jammed = true; s.jamWizard = { c: c, m: m };
        if (ev) ev.push({ type: 'jam', c: c, m: m });
      } else {
        code = 1; s.alcC[k] = c; s.alcM[k] = m;
        if (ev) ev.push({ type: 'rest', alcove: k, c: c, m: m });
      }
    }
    if (s.g.left === 0) { s.won = true; if (ev) ev.push({ type: 'win' }); }
    return code;
  }
  MM._apply = apply;

  MM.send = function (state, move) {
    var mv = normMove(move);
    var s = cloneState(state, true);
    var ev = [];
    var code = apply(s, mv, ev);
    if (code < 0) throw new Error('illegal move ' + MM.moveToken(mv));
    if (s.moves) s.moves.push(MM.moveToken(mv));
    return { state: s, events: ev, jam: code === 2, won: s.won };
  };

  MM.isLegal = function (s, move) {
    var mv = normMove(move), ctx = s.ctx;
    if (s.jammed || s.won) return false;
    if (mv.from === 'col') return mv.i >= 0 && mv.i < ctx.ncol && ctx.colStart[mv.i] + s.colPos[mv.i] < ctx.colStart[mv.i + 1];
    return mv.i >= 0 && mv.i < ctx.A && s.alcC[mv.i] >= 0;
  };

  MM.legalMoves = function (s) {
    var out = [], ctx = s.ctx, k;
    if (s.jammed || s.won) return out;
    for (k = 0; k < ctx.ncol; k++) if (ctx.colStart[k] + s.colPos[k] < ctx.colStart[k + 1]) out.push({ from: 'col', i: k });
    for (k = 0; k < ctx.A; k++) if (s.alcC[k] >= 0) out.push({ from: 'alcove', i: k });
    return out;
  };
  MM.usefulMoves = function (s) {
    var mask = exposedMask(s.ctx, s.g);
    return MM.legalMoves(s).filter(function (mv) { return mv.from === 'col' || ((mask >> s.alcC[mv.i]) & 1); });
  };
  MM.canHit = function (s, c) { return ((exposedMask(s.ctx, s.g) >> c) & 1) === 1; };
  MM.exposedColours = function (s) {
    var m = exposedMask(s.ctx, s.g), out = [];
    for (var c = 0; c < 31; c++) if ((m >> c) & 1) out.push(c);
    return out;
  };

  MM.isWon = function (s) { return s.g.left === 0; };
  MM.isJammed = function (s) { return !!s.jammed; };
  MM.cellsLeft = function (s) { return s.g.left; };
  MM.cellAt = function (s, x, y) { return (x < 0 || y < 0 || x >= s.ctx.w || y >= s.ctx.h) ? -1 : s.g.cells[y * s.ctx.w + x]; };
  MM.frontOf = function (s, col) {
    var ctx = s.ctx, p = ctx.colStart[col] + s.colPos[col];
    if (p >= ctx.colStart[col + 1]) return null;
    var wz = s.level.columns[col][s.colPos[col]];
    return { c: wz.c, m: wz.m, cloaked: !!wz.cloaked };
  };
  MM.columnRest = function (s, col) { return s.level.columns[col].slice(s.colPos[col]); };
  MM.alcoveAt = function (s, k) { return s.alcC[k] < 0 ? null : { c: s.alcC[k], m: s.alcM[k] }; };
  MM.freeAlcoves = function (s) { var n = 0; for (var k = 0; k < s.ctx.A; k++) if (s.alcC[k] < 0) n++; return n; };
  MM.restingCount = function (s) { return s.ctx.A - MM.freeAlcoves(s); };
  MM.wizardsLeft = function (s) {
    var n = 0, ctx = s.ctx;
    for (var k = 0; k < ctx.ncol; k++) n += ctx.colStart[k + 1] - ctx.colStart[k] - s.colPos[k];
    return n + MM.restingCount(s);
  };

  /* Soft jam: no resting wizard can hit anything AND every front wizard would jam if sent
   * (true too when there is no useful move at all). False when won or already jammed. */
  MM.isSoftJam = function (s) {
    if (s.won || s.jammed) return false;
    var ctx = s.ctx, mask = exposedMask(ctx, s.g), k;
    for (k = 0; k < ctx.A; k++) if (s.alcC[k] >= 0 && ((mask >> s.alcC[k]) & 1)) return false;
    for (k = 0; k < ctx.ncol; k++) {
      if (ctx.colStart[k] + s.colPos[k] >= ctx.colStart[k + 1]) continue;
      var t = cloneState(s, false);
      if (apply(t, { from: 'col', i: k }, null) !== 2) return false;
    }
    return true;
  };

  /* Count cells per colour in a level / total mana per colour (for checks). */
  MM.levelTotals = function (level) {
    var ctx = levelCtx(level), cells = new Int32Array(ctx.nColours), mana = new Int32Array(ctx.nColours), i;
    for (i = 0; i < ctx.cells0.length; i++) if (ctx.cells0[i] >= 0) cells[ctx.cells0[i]]++;
    for (i = 0; i < ctx.nW; i++) mana[ctx.colC[i]] += ctx.colM[i];
    return { cells: Array.prototype.slice.call(cells), mana: Array.prototype.slice.call(mana) };
  };

  /* Replay a move list from the start; returns final state (stops at first illegal move / jam). */
  MM.replay = function (level, moves) {
    var s = MM.newState(level), mv = MM.parseMoves(moves);
    for (var i = 0; i < mv.length; i++) {
      if (!MM.isLegal(s, mv[i])) { s.illegalAt = i; return s; }
      s = MM.send(s, mv[i]).state;
      if (s.jammed) return s;
    }
    return s;
  };

  /* Peak number of resting wizards along a move list (-1 if it does not win). */
  MM.peakAlcoves = function (level, moves) {
    var s = MM.newState(level), mv = MM.parseMoves(moves), peak = 0;
    for (var i = 0; i < mv.length; i++) {
      if (!MM.isLegal(s, mv[i])) return -1;
      apply(s, mv[i], null);
      if (s.jammed) return -1;
      var r = MM.restingCount(s); if (r > peak) peak = r;
    }
    return s.won ? peak : -1;
  };
});
