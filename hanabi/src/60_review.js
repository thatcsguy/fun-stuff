// ---------------------------------------------------------------------------
// 60_review.js: post-game review. Replays a game from its seed and moves,
// grades each of the human's turns against the conventions. Pure logic.
// ---------------------------------------------------------------------------
(function (H) {
  'use strict';
  var link = function (k) { return H.guideLink(k); };

  function sameMove(a, b) {
    if (a.type !== b.type) return false;
    if (a.type === 'clue') return a.target === b.target && a.clue.kind === b.clue.kind && a.clue.value === b.clue.value;
    return a.order === b.order;
  }

  function problemLink(text) {
    if (/Stomps on a Finesse/.test(text)) return H.conv('stomp').link;
    if (/5 Stall/.test(text)) return H.conv('fiveStall').link;
    if (/Bad Touch|Good Touch/.test(text)) return link('goodtouch');
    if (/Minimum Clue Value|Tempo/.test(text)) return link('mcvp');
    if (/finesse/i.test(text)) return link('finesse');
    if (/prompt/i.test(text)) return link('prompt');
    return link('interpret');
  }

  // Play a move, then let the engine play every seat for `turns` more turns.
  // watch: card orders (the cards a clue touched). Used by the review's
  // "engine unsure" label and by tools/audit_rejects.js.
  function rollForward(st0, K0, mv, turns, watch) {
    var st = H.clone(st0), K = H.cloneK(K0), s0 = H.score(st);
    watch = watch || [];
    var r = { strike: false, played: 0, lost: false, gain: 0 };
    var act = H.apply(st, mv); H.interpret(st, K, act);
    for (var i = 0; i < turns && !st.over; i++) {
      var d = H.chooseMove(st, K, st.cur);
      act = H.apply(st, d.move); H.interpret(st, K, act);
      if (act.type === 'play') { if (!act.success) r.strike = true; else if (watch.indexOf(d.move.order) >= 0) r.played++; }
      if (act.type === 'discard' && watch.indexOf(d.move.order) >= 0) r.lost = true;
    }
    r.gain = H.score(st) - s0;
    return r;
  }
  // A clue the engine refuses that plays out cleanly two rounds forward: no
  // misplay, no touched card thrown away, a touched card played, and a score at
  // least as good as the engine's own pick. Then the refusal may be an engine gap.
  function playsOutCleanly(st, K, seat, mv, guide, ev) {
    var fresh = (ev && ev.info && ev.info.fresh) || [];
    if (!fresh.length) return false;
    var n = 2 * st.nP;
    var base = rollForward(st, K, guide.move, n, []);
    var r = rollForward(st, K, mv, n, fresh);
    return !r.strike && !r.lost && r.played >= 1 && r.gain >= base.gain;
  }

  // Grade one move. Returns {grade:'match'|'ok'|'violation', problems:[{text, link}], guide, ev}
  function gradeMove(st, K, seat, mv, guide) {
    var probs = [];
    function add(text, l) { probs.push({ text: text, link: l || problemLink(text) }); }
    var same = sameMove(mv, guide.move);
    var ev = null;
    if (guide.rule === 'finesse' && !(mv.type === 'play' && K.notes[mv.order].finessed))
      add('Missed a Finesse: your finesse position was promised to be playable, and a finessed player blind-plays right away.', link('finesse'));
    if (guide.rule === 'prompt' && !(mv.type === 'play' && K.notes[mv.order].promise))
      add('Missed a Prompt: one of your clued cards was promised to be playable.', link('prompt'));
    if (mv.type === 'play' && !H.knownPlayable(st, K, seat, mv.order))
      add('Played a card that was not known to be playable' + (H.touched(K.notes[mv.order]) ? ' (its note still had unplayable possibilities).' : ' (a blind play without a Finesse).'), link('notes'));
    if (mv.type === 'discard') {
      var chop = H.chopOf(st, K, seat);
      if (!H.knownTrash(st, K, seat, mv.order) && mv.order !== chop)
        add(chop < 0 ? 'Discarded a clued card with no chop. The guide does not cover this at these levels; by this game\'s house rule a player with no chop clues instead of discarding.' : 'Discarded off the chop: players always discard their chop card so the team knows what is at risk.', link('chop'));
      if (st.earlyGame && st.clues > 0 && mv.order !== undefined && !(H.on(st, 'sarcastic') && K.notes[mv.order].clued) && H.evalAll(st, K, seat).some(function (e) { return e.legal && !e.layerNote && e.kind !== 'fix' && e.kind !== 'chopmove'; }))
        add(H.on(st, 'fiveStall') && !H.evalAll(st, K, seat).some(function (e) { return e.legal && !e.layerNote && e.kind !== 'stall'; }) ?
          'Early-game discard: a 5 Stall was available, and in the Early Game you stall rather than discard.' :
          'Early-game discard: a legal Play or Save Clue was still available.', link('early'));
    }
    if (mv.type === 'clue') {
      ev = H.evalClue(st, K, seat, mv.target, mv.clue);
      if (!ev.legal && !(guide.rule === 'savebad' && ev.sound) && !(guide.rule === 'tempo' && ev.kind === 'tempo' && ev.sound))
        ev.problems.forEach(function (p) { add(p + '.'); });
    }
    // (a save another player could make first is the engine's preference, not a must: Other General Strategy)
    if ((guide.rule === 'save' || guide.rule === 'chopplay' || guide.rule === 'savebad' || guide.rule === 'chopmove') && !same && guide.shared == null) {
      var q = guide.move.target;
      var handled = mv.type === 'clue' && mv.target === q && ev && ev.sound;
      if (!handled) add('Skipped a needed save: ' + guide.text.split('.')[0] + '.', link('save'));
    }
    if (same) probs = []; // the guide's own pick is never a slip (e.g. a forced clue on the last turn)
    var grade = same ? 'match' : probs.length ? 'violation' : 'ok';
    // "engine unsure": a clue graded a slip only because the engine refuses it,
    // which plays out cleanly. Likely an engine gap, so it is not counted as a slip.
    if (grade === 'violation' && mv.type === 'clue' && ev && !ev.stomp && !ev.noValue && !H._noUnsure &&
        probs.every(function (p) { return !/^Skipped a needed save|^Missed a|^Played a card|^Discarded|^Early-game|one of your own clued cards might be|^Minimum Clue Value/.test(p.text); }) &&
        playsOutCleanly(st, K, seat, mv, guide, ev)) grade = 'unsure';
    return { grade: grade, problems: probs, guide: guide, ev: ev };
  }

  // Replay a whole game. moves: [{type, order|target+clue, hint?}] in turn order.
  // opts: {level} as the game was played.
  // Games saved before the maximum-score ending existed can hold moves after the
  // point where the game now ends: those are not replayed (summary.dropped counts them).
  function review(seed, start, moves, humanSeat, players, opts) {
    opts = opts || {};
    var st = H.newGame({ seed: seed, start: start, players: players || 4, level: opts.level || 1 });
    var K = H.newKnowledge(st);
    var turns = [];
    var sum = { strikes: [], humanClues: 0, humanCardsGotten: 0, violations: [], matches: 0, ok: 0, hints: 0, humanTurns: 0 };
    for (var i = 0; i < moves.length && !st.over; i++) {
      var m = moves[i], seat = st.cur;
      var mv = { type: m.type, seat: seat, order: m.order, target: m.target, clue: m.clue };
      var clueEv = null;
      var rec = { turn: st.turn, seat: seat, before: { st: H.clone(st), K: H.cloneK(K) } };
      if (seat === humanSeat) {
        var guide = H.chooseMove(st, K, seat);
        var g = gradeMove(st, K, seat, mv, guide);
        clueEv = g.ev;
        rec.grade = g.grade; rec.problems = g.problems; rec.guide = guide; rec.hint = !!m.hint;
        sum.humanTurns++;
        if (m.hint) sum.hints++;
        if (g.grade === 'match') sum.matches++; else if (g.grade === 'ok') sum.ok++; else if (g.grade === 'unsure') sum.unsure = (sum.unsure || 0) + 1;
        if (g.grade === 'violation') g.problems.forEach(function (p) { sum.violations.push({ turn: st.turn, text: p.text, link: p.link }); });
        if (mv.type === 'clue') { sum.humanClues++; if (g.ev) sum.humanCardsGotten += g.ev.cardsPlayed + (g.ev.kind === 'save' ? 1 : 0); }
      } else {
        rec.decision = H.chooseMove(st, K, seat);
        if (mv.type === 'clue') clueEv = H.evalClue(st, K, seat, mv.target, mv.clue);
      }
      var preNote = mv.type !== 'clue' ? H.cloneNote(K.notes[mv.order]) : null;
      var act = H.apply(st, mv);
      var info = H.interpret(st, K, act, { human: humanSeat });
      rec.act = act; rec.info = info;
      if (act.type === 'clue') rec.complex = H.complexClue(rec.before.st, info, clueEv); // null for a plain Play, Save or 5 Stall
      if (act.type === 'play' && !act.success) {
        var cause = preNote.finessed ? 'blind-played as a Finesse' : preNote.promise ? 'played as a Prompt' : H.touched(preNote) ? 'its note read ' + H.compactIds(H.bits(preNote.cands)) : 'played without a clue';
        sum.strikes.push({ turn: act.turn, seat: seat, id: act.id, cause: cause });
      }
      turns.push(rec);
    }
    sum.score = H.score(st); sum.endReason = st.endReason; sum.over = st.over; sum.dropped = moves.length - turns.length;
    return { turns: turns, summary: sum, final: { st: st, K: K } };
  }

  H.gradeMove = gradeMove; H.rollForward = rollForward; H.playsOutCleanly = playsOutCleanly; H.review = review; H.sameMove = sameMove;
})(globalThis.H);
