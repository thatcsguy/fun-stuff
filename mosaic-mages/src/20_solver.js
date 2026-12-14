/* ==========================================================================
 * Mosaic Mages - 20_solver.js : solver, hint and grading (no drawing code).
 * Needs 10_sim.js loaded first (in Node it requires it itself).
 *
 * MM.solve(state, opts)        depth-first search, memoised on a 53-bit state hash, node budget.
 *     opts: {maxNodes = 200000, maxResting = alcoves (cap on resting wizards, for peak search),
 *            deadline (ms timestamp)}
 *     -> {moves: [move objects] | null, solution: 'c0 a1 ...' | null, nodes, exhausted, proven}
 *        exhausted = budget ran out before an answer; proven = search space fully explored (no win).
 * MM.createSearch(state, opts) the same search, resumable in slices:
 *     search.run(maxNodes, deadlineMs) -> 'won' | 'lost' | 'running'; search.result() as above.
 * MM.hint(state, budget)       budget: number = milliseconds (default 250), or {ms, maxNodes}.
 *     -> {move, line}   a move on a winning line (line = the full remaining winning line)
 *        {noWin: true}  proven: no win from this position
 *        {unknown: true, search}  budget ran out; call MM.hintContinue(result.search, ms) to keep going.
 *     Uses the level's stored solution instantly when the moves so far are a prefix of it.
 * MM.hintContinue(search, budget) same return shapes.
 * MM.grade(level, n, opts)     n random playouts (default 2000), seeded (opts.seed, default 12345).
 *     A playout picks uniformly among legal sends excluding alcove sends that would hit nothing,
 *     and ends on a win, a jam, no move left, or a length cap.
 *     opts.peak (default true): also find the minimum peak alcove use over winning lines
 *     (solver searches with a tighter resting cap until it fails; peakProven says whether the last
 *     failure was a proof rather than an exhausted budget).
 *     -> {winRate, wins, playouts, solved, solution, solutionLength, peakAlcoves, peakProven, nodes}
 * MM.playouts(level, n, seed)  just the win rate.
 * ========================================================================== */
(function (root, factory) {
  var MM = root.MM || (root.MM = {});
  if (!MM.send && typeof require === 'function') require('./10_sim.js');
  factory(MM);
  if (typeof module !== 'undefined' && module.exports) module.exports = MM;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function (MM) {
  'use strict';

  var G = MM._grid, apply = MM._apply, cloneBare = MM._cloneBare;

  function fmix(h) {
    h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
    return h;
  }
  /* 53-bit hash of the parts of a state that matter for the future (alcove order ignored). */
  function stateKey(s) {
    var ctx = s.ctx, a = s.g.hA, b = s.g.hB, k;
    for (k = 0; k < ctx.ncol; k++) { var z = ctx.colStart[k] + k + s.colPos[k]; a ^= ctx.zcA[z]; b ^= ctx.zcB[z]; }
    var sa = 0, sb = 0;
    for (k = 0; k < ctx.A; k++) if (s.alcC[k] >= 0) {
      var v = s.alcC[k] * 65536 + s.alcM[k] + 1;
      sa = (sa + fmix(v * 2654435761)) | 0; sb = (sb + fmix(v ^ 0x5bd1e995)) | 0;
    }
    a ^= sa; b ^= sb;
    return (a >>> 0) * 2097152 + ((b >>> 0) & 0x1fffff);
  }
  MM._stateKey = stateKey;

  function restingCount(s) { var n = 0; for (var k = 0; k < s.ctx.A; k++) if (s.alcC[k] >= 0) n++; return n; }

  var MOVE_COL = [], MOVE_ALC = [];
  function colMove(k) { return MOVE_COL[k] || (MOVE_COL[k] = { from: 'col', i: k }); }
  function alcMove(k) { return MOVE_ALC[k] || (MOVE_ALC[k] = { from: 'alcove', i: k }); }

  /* Ordered children of s: [{mv, s, key, score}], won children first. Skips jams, idle alcove sends,
   * duplicate resting wizards and children over the resting cap. */
  function expand(s, cap, visited) {
    var ctx = s.ctx, mask = G.exposedMask(ctx, s.g), kids = [], k, t, code, seen = 0;
    for (k = 0; k < ctx.A; k++) {
      var c = s.alcC[k];
      if (c < 0 || !((mask >> c) & 1)) continue;
      var dup = false;
      for (var j = 0; j < k; j++) if (s.alcC[j] === c && s.alcM[j] === s.alcM[k]) { dup = true; break; }
      if (dup) continue;
      t = cloneBare(s); code = apply(t, alcMove(k), null);
      if (code === 2) continue;
      if (t.won) return [{ mv: alcMove(k), s: t, key: 0, score: 1e9 }];
      if (restingCount(t) > cap) continue;
      kids.push({ mv: alcMove(k), s: t, key: 0, score: (code === 0 ? 3e6 : 2e6) + t.lastHits });
    }
    for (k = 0; k < ctx.ncol; k++) {
      if (ctx.colStart[k] + s.colPos[k] >= ctx.colStart[k + 1]) continue;
      t = cloneBare(s); code = apply(t, colMove(k), null);
      if (code === 2) continue;
      if (t.won) return [{ mv: colMove(k), s: t, key: 0, score: 1e9 }];
      if (restingCount(t) > cap) continue;
      kids.push({ mv: colMove(k), s: t, key: 0, score: (code === 0 ? 3e6 : (t.lastHits > 0 ? 1e6 : 0)) + t.lastHits * 10 - k });
      seen++;
    }
    var out = [];
    for (k = 0; k < kids.length; k++) {
      kids[k].key = stateKey(kids[k].s);
      if (!visited.has(kids[k].key)) out.push(kids[k]);
    }
    out.sort(function (x, y) { return y.score - x.score; });
    return out;
  }

  function now() { return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(); }

  function Search(state, opts) {
    opts = opts || {};
    this.root = cloneBare(state);
    this.cap = opts.maxResting == null ? state.ctx.A : opts.maxResting;
    this.visited = new Set();
    this.stack = null;
    this.nodes = 0;
    this.status = 'running';
    this.moves = null;
  }
  Search.prototype.run = function (maxNodes, deadline) {
    if (this.status !== 'running') return this.status;
    var limit = this.nodes + (maxNodes == null ? Infinity : maxNodes);
    if (!this.stack) {
      if (this.root.won) { this.status = 'won'; this.moves = []; return this.status; }
      if (this.root.jammed) { this.status = 'lost'; return this.status; }
      this.visited.add(stateKey(this.root));
      this.nodes++;
      this.stack = [{ mv: null, kids: expand(this.root, this.cap, this.visited), idx: 0 }];
    }
    var st = this.stack, vis = this.visited;
    while (st.length) {
      var top = st[st.length - 1];
      if (top.idx >= top.kids.length) { st.pop(); continue; }
      var kid = top.kids[top.idx++];
      if (kid.s.won) {
        var mv = [];
        for (var i = 1; i < st.length; i++) mv.push(st[i].mv);
        mv.push(kid.mv);
        this.moves = mv; this.status = 'won'; this.stack = null;
        return this.status;
      }
      if (vis.has(kid.key)) continue;
      vis.add(kid.key);
      this.nodes++;
      var s = kid.s; kid.s = null;          // drop reference, saves memory
      st.push({ mv: kid.mv, kids: expand(s, this.cap, vis), idx: 0 });
      if (this.nodes >= limit) return 'running';
      if (deadline && (this.nodes & 31) === 0 && now() >= deadline) return 'running';
    }
    this.status = 'lost';
    return this.status;
  };
  Search.prototype.result = function () {
    var won = this.status === 'won';
    return {
      moves: won ? this.moves.map(function (m) { return { from: m.from, i: m.i }; }) : null,
      solution: won ? this.moves.map(MM.moveToken).join(' ') : null,
      nodes: this.nodes, exhausted: this.status === 'running', proven: this.status === 'lost'
    };
  };
  MM.createSearch = function (state, opts) { return new Search(state, opts); };

  MM.solve = function (state, opts) {
    opts = opts || {};
    var s = new Search(state, opts);
    s.run(opts.maxNodes == null ? 200000 : opts.maxNodes, opts.deadline);
    return s.result();
  };

  /* ---------- hint ---------- */
  function budgetOf(b) {
    if (b == null) return { ms: 250, maxNodes: null };
    if (typeof b === 'number') return { ms: b, maxNodes: null };
    return { ms: b.ms, maxNodes: b.maxNodes };
  }
  function hintFromSearch(search, b) {
    var deadline = b.ms != null ? now() + b.ms : null;
    var st = search.run(b.maxNodes, deadline);
    if (st === 'won') {
      var r = search.result();
      if (!r.moves.length) return { won: true };
      return { move: r.moves[0], line: r.moves };
    }
    if (st === 'lost') return { noWin: true };
    return { unknown: true, search: search };
  }
  MM.hint = function (state, budget) {
    if (state.won) return { won: true };
    if (state.jammed) return { noWin: true };
    var sol = state.level && state.level.solution ? MM.parseMoves(state.level.solution) : null;
    if (sol && state.moves && state.moves.length < sol.length) {
      var ok = true;
      for (var i = 0; i < state.moves.length; i++) if (state.moves[i] !== MM.moveToken(sol[i])) { ok = false; break; }
      if (ok) return { move: sol[state.moves.length], line: sol.slice(state.moves.length), fromStored: true };
    }
    return hintFromSearch(new Search(state, {}), budgetOf(budget));
  };
  MM.hintContinue = function (search, budget) { return hintFromSearch(search, budgetOf(budget)); };

  /* ---------- grading ---------- */
  MM.playouts = function (level, n, seed) {
    var init = MM.newState(level), ctx = init.ctx;
    var s = cloneBare(init), rnd = MM.rng(seed == null ? 12345 : seed);
    var cap = 3 * ctx.nW + 30, wins = 0, buf = new Int16Array(ctx.ncol + ctx.A), p, step, k;
    for (p = 0; p < n; p++) {
      MM._copyInto(s, init);
      for (step = 0; step < cap; step++) {
        var mask = G.exposedMask(ctx, s.g), cnt = 0;
        for (k = 0; k < ctx.ncol; k++) if (ctx.colStart[k] + s.colPos[k] < ctx.colStart[k + 1]) buf[cnt++] = k;
        for (k = 0; k < ctx.A; k++) if (s.alcC[k] >= 0 && ((mask >> s.alcC[k]) & 1)) buf[cnt++] = -1 - k;
        if (!cnt) break;
        var pick = buf[(rnd() * cnt) | 0];
        apply(s, pick >= 0 ? colMove(pick) : alcMove(-1 - pick), null);
        if (s.won) { wins++; break; }
        if (s.jammed) break;
      }
    }
    return n ? wins / n : 0;
  };

  MM.grade = function (level, n, opts) {
    opts = opts || {};
    n = n == null ? 2000 : n;
    var seed = opts.seed == null ? 12345 : opts.seed;
    var maxNodes = opts.maxNodes == null ? 200000 : opts.maxNodes;
    var rate = MM.playouts(level, n, seed);
    var init = MM.newState(level);
    var res = MM.solve(init, { maxNodes: maxNodes });
    var nodes = res.nodes;
    var best = res.solution;
    var peak = best ? MM.peakAlcoves(level, best) : -1;
    if (level.solution) {
      var sp = MM.peakAlcoves(level, level.solution);
      if (sp >= 0 && (peak < 0 || sp < peak)) { peak = sp; if (!best) best = MM.parseMoves(level.solution).map(MM.moveToken).join(' '); }
    }
    var peakProven = peak === 0;
    if (peak > 0 && opts.peak !== false) {
      var pb = opts.peakNodes == null ? 40000 : opts.peakNodes;
      while (peak > 0) {
        var r = MM.solve(init, { maxNodes: pb, maxResting: peak - 1 });
        nodes += r.nodes;
        if (r.moves) { peak = MM.peakAlcoves(level, r.solution); continue; }
        peakProven = r.proven;
        break;
      }
    }
    if (peak === 0) peakProven = true;
    return {
      winRate: rate, wins: Math.round(rate * n), playouts: n,
      solved: !!res.moves, solverExhausted: res.exhausted,
      solution: best, solutionLength: best ? best.split(' ').length : 0,
      peakAlcoves: peak, peakProven: peakProven, nodes: nodes
    };
  };
});
