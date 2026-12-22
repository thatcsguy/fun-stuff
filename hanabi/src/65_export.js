// ---------------------------------------------------------------------------
// 65_export.js: a whole game as plain text, to paste to an assistant with a
// question. Pure logic: replays the game with H.review and writes every turn
// with the hands, the convention notes, the engine's reading and reasons.
// opts: {level, live, viewTurn}. live = the game is still going: the human's
// own unseen cards are written as #n and only named in a block at the end.
// ---------------------------------------------------------------------------
(function (H) {
  'use strict';
  var bits = H.bits, idStr = H.idStr;

  function exportGame(seed, start, moves, humanSeat, opts) {
    opts = opts || {};
    var level = opts.level || 1, live = !!opts.live;
    var secret = {}; // orders the human still holds and has not seen (live only)
    var keep = H.humanSeat;
    H.humanSeat = -1; // plain names everywhere, never "you"
    try { return build(); } finally { H.humanSeat = keep; }

    function nm(s) { return H.NAMES[s] + (s === humanSeat ? ' (human)' : ''); }
    function hide(st, o) { return live && secret[o]; }

    function cardStr(st, K, seat, o, chop) {
      var n = K.notes[o], c = st.cards[o];
      var s = hide(st, o) ? '#' + o : idStr(c.id);
      if (n.clued) {
        s += '*';
        var ex = '';
        if (H.popcount(n.ps) === 1) ex += H.SUITS[bits(n.ps)[0]];
        if (H.popcount(n.pr) === 1) ex += (bits(n.pr)[0] + 1);
        s += ex;
      }
      if (n.finessed) s += '!';
      if (H.touched(n)) {
        var m = n.cands & H.explicit(n);
        s += n.trash ? '{trash}' : '{' + (H.popcount(m) > 10 ? 'any' : H.compactIds(bits(m))) + '}';
        if (n.promise) s += 'P(' + H.compactIds(bits(n.promise)) + ')';
      }
      if (n.cm) s += '(cm)';
      if (o === chop) s += '^';
      return s;
    }
    function handLine(st, K, seat) {
      var chop = H.chopOf(st, K, seat);
      return '  ' + (nm(seat) + ':').padEnd(16) + st.hands[seat].map(function (o) { return cardStr(st, K, seat, o, chop); }).join('  ');
    }
    function stateLine(st) {
      return 'clues ' + st.clues + ', strikes ' + st.strikes + ', deck ' + st.deck.length + ', score ' + H.score(st) +
        ' | stacks ' + H.SUITS.map(function (s, i) { return s + st.stacks[i]; }).join(' ') +
        ' | discards ' + (st.discard.length ? st.discard.map(function (o) { return idStr(st.cards[o].id); }).sort().join(' ') : 'none') +
        ' | ' + (st.earlyGame ? 'Early Game' : 'Mid-Game') + (st.finalTurns >= 0 ? ' | deck empty, ' + st.finalTurns + ' turns left' : '');
    }
    function slotOf(st, seat, o) { return st.hands[seat].indexOf(o) + 1; }
    function slots(st, seat, arr) { return arr.map(function (o) { return slotOf(st, seat, o); }).join(','); }
    function stepStr(st, s) {
      return (s.type === 'finesse' ? (s.self ? 'self-finesse' : s.rev ? 'reverse finesse' : 'finesse') : s.type === 'prompt' ? 'prompt' : 'already clued') +
        ' ' + (live && secret[s.order] ? '#' + s.order : idStr(s.id)) + ' from ' + H.NAMES[s.seat] + ' slot ' + slotOf(st, s.seat, s.order);
    }
    // labels and reasons that would name a card the human has not seen
    function safeMove(st, o, seat) {
      var hidden = live && o.move.type === 'clue' && o.move.target === humanSeat;
      return hidden ? 'Clue ' + H.clueStr(o.move.clue) + ' to ' + H.NAMES[humanSeat] : o.label;
    }
    function movesBlock(st, K, seat, full, playedMove) {
      var list, out = [];
      try { list = H.rankedMoves(H.clone(st), H.cloneK(K), seat); } catch (e) { return out; }
      if (list.must) out.push('    required: ' + list.must);
      list.forEach(function (o, i) {
        var hidden = live && o.move.type === 'clue' && o.move.target === humanSeat;
        out.push('    ' + (i + 1) + '. ' + safeMove(st, o, seat) + (playedMove && H.sameMove(o.move, playedMove) ? '  <- played' : '') +
          (full && o.why && !hidden ? '  [' + o.why + ']' : ''));
      });
      if (playedMove && !list.some(function (o) { return H.sameMove(o.move, playedMove); })) out.push('    (the move made is not on this list)');
      return out;
    }

    function build() {
      var rv = H.review(seed, start, moves, humanSeat, 4, { level: level });
      var fin = rv.final.st, finK = rv.final.K, sum = rv.summary;
      if (live && !fin.over) fin.hands[humanSeat].forEach(function (o) { secret[o] = true; });
      var L = [];
      L.push('HANABI GAME EXPORT (fun-stuff/hanabi, H-Group conventions)');
      L.push('Table level ' + level + ' (' + H.LEVELS.NAMES[level] + '): every player uses the H-Group conventions of levels 1 to ' + level + ' and nothing above. Guide: https://hanabi.github.io/learning-path');
      L.push('Deal #' + seed + ', first player ' + H.NAMES[start] + '. 4 players, 4 cards each, 5 suits (r y g b p), no variant.');
      L.push('Seats in turn order: ' + [0, 1, 2, 3].map(nm).join(', ') + '. ' + H.NAMES[humanSeat] + ' is the human; the others are the game\'s AI teammates.');
      L.push(fin.over ? 'Game over: score ' + sum.score + '/25, ' + fin.strikes + ' strike(s). ' + H.endText(fin) + (sum.dropped ? ' (This game was played on for ' + sum.dropped + ' more move(s) before the game ended here by rule; they are left out.)' : '') :
        'Game in progress after ' + rv.turns.length + ' turns: score ' + H.score(fin) + ', ' + H.NAMES[fin.cur] + ' to move.');
      if (opts.viewTurn != null) L.push('The human was looking at turn ' + (opts.viewTurn + 1) + ' in the review when copying this.');
      if (live && !fin.over) L.push('LIVE GAME: the human cannot see their own cards. Cards still in their hand are written #n and named only in the SPOILERS block at the end. Do not tell the human what those cards are, or anything from that block, unless they ask.');
      L.push('FOR CLAUDE: run the engine on this game instead of reasoning from the text alone. Save this text to a file and run, in the fun-stuff repo, node hanabi/tools/replay_export.js FILE (one line per turn), --turn N (position, valid moves and reasons), --turn N --probe c35 --playout (test a move; c35 = clue 5 to Donald). See hanabi/README.md.');
      L.push('');
      L.push('HOW TO READ THIS');
      L.push('- Hands are listed slot 1 (newest, left) to slot 4 (oldest, right). Each card is its true identity, e.g. r3 = red 3.');
      L.push('- * = has a clue on it; letters or digits right after * are what the clues told the holder (b = blue, 3 = a 3). ! = marked as finessed (to be blind-played). (cm) = Chop Moved (level 4: treated as clued, never discarded). ^ = the chop.');
      L.push('- {..} = the holder\'s convention note: what the card can be by the conventions (r34 = red 3 or red 4; ry2 = red 2 or yellow 2). P(..) = promised playable by a Prompt.');
      L.push('- Hands are shown BEFORE the move of that turn. "engine" is the game\'s convention engine: the AIs play its first choice, and it grades the human against it.');
      L.push('- Valid moves are every move the conventions allow that turn, in the engine\'s order of preference.');
      L.push('');
      L.push('TURNS');
      rv.turns.forEach(function (t) {
        var st = t.before.st, K = t.before.K, a = t.act, info = t.info, seat = t.seat;
        L.push('');
        L.push('Turn ' + (t.turn + 1) + ': ' + nm(seat) + ' | ' + stateLine(st));
        for (var p = 0; p < st.nP; p++) L.push(handLine(st, K, p));
        if (a.type === 'clue') {
          var R = a.target, hideT = live && secret[info.focus];
          L.push('  MOVE: ' + H.NAMES[seat] + ' clued ' + H.clueStr(a.clue) + ' to ' + H.NAMES[R] + '. Touched slot(s) ' + slots(st, R, a.touched) +
            (info.fresh.length ? ', new: ' + slots(st, R, info.fresh) : ', no new cards') + '. Focus: slot ' + info.focusSlot +
            (info.chop ? ' (chop)' : '') + (info.onesFocus ? ' (the 1 that plays first)' : '') + '.');
          var read = '  Receiver reads it as: ' + (info.fix ? 'Fix Clue' : info.stall ? '5 Stall' : H.kindLabel(info.kind)) + (info.tempo ? ' (Tempo Clue, no new card)' : '') +
            '; note on the focus: ' + (info.legalReading ? H.compactIds(bits(info.cands)) : 'no convention reading fits') + '.';
          if (info.selfFinesse) read += ' Self-Finesse: nothing else explains it.';
          L.push(read);
          if (info.fix && info.fixed) {
            var kept = info.kept || [], gone = info.fixed.filter(function (o) { return kept.indexOf(o) < 0; });
            if (gone.length) L.push('  Fixed (now known trash): slot(s) ' + slots(st, R, gone) + '.');
            if (kept.length) L.push('  Fixed (good but not playable yet, so kept): slot(s) ' + slots(st, R, kept) + '.');
          }
          if (!hideT) L.push('  What it really is: ' + H.trueName(info, st) + ' on ' + idStr(info.trueId) +
            (info.truePath && info.truePath.length ? ', connecting through: ' + info.truePath.map(function (s) { return stepStr(st, s); }).join('; ') : '') + '.');
          (info.reactions || []).forEach(function (r) {
            L.push('  ' + H.NAMES[r.seat] + ' is ' + (r.type === 'finesse' ? 'finessed' : 'prompted') + ': slot ' + slotOf(st, r.seat, r.order) + ' as ' + H.compactIds(bits(r.ids)) + (r.self ? ' (own hand)' : '') + '.');
          });
          H.pendingText(st, info).forEach(function (x) { L.push('  ' + x); });
        } else {
          L.push('  MOVE: ' + H.NAMES[seat] + (a.type === 'play' ? (a.success ? ' played ' : ' MISPLAYED (strike) ') : ' discarded ') + idStr(a.id) + ' from slot ' + (a.slot + 1) +
            (a.gainedClue ? ' (+1 clue)' : '') + (a.drawn != null ? ', drew ' + (live && secret[a.drawn] ? '#' + a.drawn : idStr(st.cards[a.drawn].id)) : ', no card to draw') + '.');
          if (info.contradiction) L.push('  The card was not what its note said: that hand\'s notes reset to the clues alone.');
          if (info.sarcastic != null) L.push('  Sarcastic Discard of ' + idStr(info.sarcastic) + (info.sarcasticTo != null ? ', passing it to ' + H.NAMES[info.sarcasticTo] : '') + '.');
          if (info.wrongPrompt) L.push('  Wrong Prompt: ' + H.NAMES[info.wrongPrompt.seat] + '\'s Finesse Position card is now marked to blind-play.');
          if (info.strikeReset) L.push('  After the strike, notes from the clue behind it were wiped.');
        }
        H.revealLines(st, info).forEach(function (x) { L.push('  ' + x); });
        if (info.chopMove) L.push('  ' + (info.chopMove.type === 'tcm' ? 'Trash' : "5's") + ' Chop Move: slot(s) ' + slots(st, a.target, info.chopMove.orders) + ' Chop Moved.');
        if (info.ignoredFinesse) L.push('  ' + H.NAMES[seat] + ' did not blind-play a finessed card, so that reading is dropped.');
        if (info.ignoredPrompt) L.push('  ' + H.NAMES[seat] + ' did not play a prompted card, so that promise is dropped.');
        var mv = { type: a.type, order: a.order, target: a.target, clue: a.clue };
        if (seat === humanSeat) {
          L.push('  Engine grade: ' + (t.grade === 'match' ? 'same as the engine\'s choice' : t.grade === 'ok' ? 'a different valid move' : t.grade === 'unsure' ? 'ENGINE UNSURE (refused, but plays out cleanly two rounds forward; not counted as a slip)' : 'CONVENTION SLIP') + (t.hint ? ' (hint used)' : '') + '.');
          (t.problems || []).forEach(function (pb) { L.push('    ' + (t.grade === 'unsure' ? 'engine says' : 'slip') + ': ' + pb.text); });
          if (t.grade !== 'match' && t.guide) L.push('  Engine would have: ' + (t.guide.move.type === 'clue' ? 'clued ' + H.clueStr(t.guide.move.clue) + ' to ' + H.NAMES[t.guide.move.target] :
            t.guide.move.type + 'ed slot ' + slotOf(st, seat, t.guide.move.order)) + '. ' + t.guide.text);
          L.push('  Valid moves for ' + H.NAMES[seat] + ':');
          movesBlock(st, K, seat, true, mv).forEach(function (x) { L.push(x); });
        } else {
          var hiddenWhy = live && a.type === 'clue' && a.target === humanSeat && secret[info.focus];
          if (t.decision) L.push('  Engine reason (' + t.decision.rule + '): ' + (hiddenWhy ? '(names a card the human has not seen; omitted)' : t.decision.text) + (t.decision.house ? ' [house rule, not from the guide]' : ''));
          L.push('  Valid moves for ' + H.NAMES[seat] + ':');
          movesBlock(st, K, seat, false, mv).forEach(function (x) { L.push(x); });
        }
      });
      L.push('');
      L.push(fin.over ? 'FINAL POSITION' : 'CURRENT POSITION (' + H.NAMES[fin.cur] + ' to move)');
      L.push(stateLine(fin));
      for (var p = 0; p < fin.nP; p++) L.push(handLine(fin, finK, p));
      if (fin.over) {
        L.push('');
        L.push('SUMMARY: score ' + sum.score + '/25. Human turns ' + sum.humanTurns + ': ' + sum.matches + ' same as the engine, ' + sum.ok + ' other valid, ' + sum.violations.length + ' slip(s), ' + (sum.unsure ? sum.unsure + ' engine unsure, ' : '') + sum.hints + ' hint(s).');
        sum.strikes.forEach(function (s) { L.push('Strike on turn ' + (s.turn + 1) + ': ' + H.NAMES[s.seat] + ' misplayed ' + idStr(s.id) + ' (' + s.cause + ').'); });
      } else if (live) {
        L.push('');
        L.push('SPOILERS (the human has not seen any of this; do not reveal it unless asked)');
        L.push('Human\'s hand, slot 1 to 4: ' + fin.hands[humanSeat].map(function (o) { return '#' + o + ' = ' + idStr(fin.cards[o].id); }).join(', '));
        L.push('Deck, next card first: ' + fin.deck.slice().reverse().map(function (o) { return idStr(fin.cards[o].id); }).join(' '));
        if (fin.cur === humanSeat) {
          var d = H.chooseMove(fin, finK, humanSeat);
          L.push('Engine\'s choice for the human now: ' + (d.move.type === 'clue' ? 'clue ' + H.clueStr(d.move.clue) + ' to ' + H.NAMES[d.move.target] : d.move.type + ' slot ' + slotOf(fin, humanSeat, d.move.order)) + '. ' + d.text);
          L.push('Valid moves for the human now:');
          live = false;
          movesBlock(fin, finK, humanSeat, true, null).forEach(function (x) { L.push(x); });
          live = true;
        }
      }
      L.push('');
      L.push('To replay exactly: seed ' + seed + ', start ' + start + ', level ' + level + ', moves ' + JSON.stringify(moves.slice(0, rv.turns.length).map(function (m) {
        return m.type === 'clue' ? 'c' + m.target + (m.clue.kind === 'rank' ? m.clue.value : H.SUITS[m.clue.value]) : (m.type === 'play' ? 'p' : 'd') + m.order;
      }).join(' ')));
      return L.join('\n');
    }
  }

  H.exportGame = exportGame;
})(globalThis.H);
