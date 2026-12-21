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
    if ((guide.rule === 'save' || guide.rule === 'chopplay' || guide.rule === 'savebad' || guide.rule === 'chopmove') && !same) {
      var q = guide.move.target;
      var handled = mv.type === 'clue' && mv.target === q && ev && ev.sound;
      if (!handled) add('Skipped a needed save: ' + guide.text.split('.')[0] + '.', link('save'));
    }
    if (same) probs = []; // the guide's own pick is never a slip (e.g. a forced clue on the last turn)
    var grade = same ? 'match' : probs.length ? 'violation' : 'ok';
    return { grade: grade, problems: probs, guide: guide, ev: ev };
  }

  // Replay a whole game. moves: [{type, order|target+clue, hint?}] in turn order.
  // opts: {level} as the game was played.
  function review(seed, start, moves, humanSeat, players, opts) {
    opts = opts || {};
    var st = H.newGame({ seed: seed, start: start, players: players || 4, level: opts.level || 1 });
    var K = H.newKnowledge(st);
    var turns = [];
    var sum = { strikes: [], humanClues: 0, humanCardsGotten: 0, violations: [], matches: 0, ok: 0, hints: 0, humanTurns: 0 };
    for (var i = 0; i < moves.length && !st.over; i++) {
      var m = moves[i], seat = st.cur;
      var mv = { type: m.type, seat: seat, order: m.order, target: m.target, clue: m.clue };
      var rec = { turn: st.turn, seat: seat, before: { st: H.clone(st), K: H.cloneK(K) } };
      if (seat === humanSeat) {
        var guide = H.chooseMove(st, K, seat);
        var g = gradeMove(st, K, seat, mv, guide);
        rec.grade = g.grade; rec.problems = g.problems; rec.guide = guide; rec.hint = !!m.hint;
        sum.humanTurns++;
        if (m.hint) sum.hints++;
        if (g.grade === 'match') sum.matches++; else if (g.grade === 'ok') sum.ok++;
        g.problems.forEach(function (p) { sum.violations.push({ turn: st.turn, text: p.text, link: p.link }); });
        if (mv.type === 'clue') { sum.humanClues++; if (g.ev) sum.humanCardsGotten += g.ev.cardsPlayed + (g.ev.kind === 'save' ? 1 : 0); }
      } else {
        rec.decision = H.chooseMove(st, K, seat);
      }
      var preNote = mv.type !== 'clue' ? H.cloneNote(K.notes[mv.order]) : null;
      var act = H.apply(st, mv);
      var info = H.interpret(st, K, act, { human: humanSeat });
      rec.act = act; rec.info = info;
      if (act.type === 'play' && !act.success) {
        var cause = preNote.finessed ? 'blind-played as a Finesse' : preNote.promise ? 'played as a Prompt' : H.touched(preNote) ? 'its note read ' + H.compactIds(H.bits(preNote.cands)) : 'played without a clue';
        sum.strikes.push({ turn: act.turn, seat: seat, id: act.id, cause: cause });
      }
      turns.push(rec);
    }
    sum.score = H.score(st); sum.endReason = st.endReason; sum.over = st.over;
    return { turns: turns, summary: sum, final: { st: st, K: K } };
  }

  H.gradeMove = gradeMove; H.review = review; H.sameMove = sameMove;
})(globalThis.H);
