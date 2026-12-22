// ---------------------------------------------------------------------------
// 40_policy.js: how an AI seat chooses a move, using only what it can see.
// Order (plan 3.6): blind-play finesse > play prompt > urgent save (chop check)
// > play a known card > best Play Clue > Save Clue > discard > forced clue.
// Every choice carries the rule that produced it.
// ---------------------------------------------------------------------------
(function (H) {
  'use strict';
  var has = H.has, bits = H.bits, idSuit = H.idSuit, idRank = H.idRank;

  // ---- clue evaluation ------------------------------------------------------
  // Simulate a clue from `seat` and judge it by the conventions, using only
  // what `seat` can see. Returns an evaluation record.
  // Level 5 Ambiguous Finesse (and its self-finesse form): the first reading
  // can point at the wrong blind-player, and the Urgency Principle fixes it
  // once that player's turn passes. The static check above cannot see that, so
  // a clue it refuses only for who-plays-what reasons is played forward one
  // round with the bots (up to, not including, the giver's next turn). It is
  // legal when the connecting cards all play, nobody misplays or discards a
  // touched card, and every note ends up true.
  var AMBIG_RE = /would not see that|would wrongly think|the receiver would not write|it would make someone write a wrong note/;
  function evalClue(st, K, seat, target, clue) {
    var ev = evalClue0(st, K, seat, target, clue);
    if (ev.legal || H._amb || !H.on(st, 'ambiguousFinesse') || ev.badTouches || ev.stomp || !ev.info || ev.info.fix || ev.info.chopMove || ev.info.stall || ev.info.tempo) return ev;
    var path = ev.info.truePath, T = ev.trueId;
    if (!path || !path.some(function (stp) { return stp.type === 'finesse'; }) || st.finalTurns >= 0) return ev;
    if (!ev.problems.length || !ev.problems.every(function (p) { return AMBIG_RE.test(p); })) return ev;
    if (!resolvesInARound(st, K, seat, ev)) return ev;
    ev.ambiguous = true; ev.sound = true; ev.notesOk = true; ev.kind = 'play';
    ev.problems = [];
    ev.cardsPlayed = 1;
    path.forEach(function (stp) { if (stp.type !== 'known') ev.cardsPlayed += 1 + (stp.walk ? stp.walk.length : 0); });
    ev.immediate = false;
    ev.mcvp = ev.newUseful > 0;
    ev.name = 'Ambiguous ' + clueName(ev, st);
    ev.legal = ev.mcvp;
    if (!ev.mcvp) ev.problems.push('Minimum Clue Value: it gets no new card played or saved');
    return ev;
  }
  function resolvesInARound(st0, K0, seat, ev) {
    H._amb = true;
    try {
      var st = H.clone(st0), K = H.cloneK(K0), T = ev.trueId, s = idSuit(T);
      var tch = ev.touched.slice(), f = ev.focus;
      var act = H.apply(st, ev.move); H.interpret(st, K, act);
      for (var i = 1; i < st.nP && !st.over; i++) {
        var p = st.cur;
        if (p === seat) break;
        var d = chooseMove(st, K, p);
        act = H.apply(st, d.move); H.interpret(st, K, act);
        if (act.type === 'play' && !act.success) return false;
        if (act.type === 'discard' && tch.indexOf(d.move.order) >= 0) return false;
        if (!notesTrue(st, K, seat)) return false; // after every move: a wrong note can vanish by the end of the round
      }
      if (st.stacks[s] < idRank(T) - 1) return false;
      var target = ev.move.target;
      if (st.hands[target].indexOf(f) >= 0 && !has(K.notes[f].cands & H.explicit(K.notes[f]), T)) return false;
      return notesTrue(st, K, seat);
    } finally { H._amb = false; }
  }
  function notesTrue(st, K, seat) {
    for (var q = 0; q < st.nP; q++) {
      if (q === seat) continue;
      for (var j = 0; j < st.hands[q].length; j++) {
        var o = st.hands[q][j], n = K.notes[o];
        // (an outer layer of a Layered Finesse is blind-played under the wrong name by design)
        if (H.touched(n) && !n.badTouch && !has(n.cands & H.explicit(n), st.cards[o].id) &&
            !(n.finessed && !n.clued && has(H.playableMask(st), st.cards[o].id))) return false;
      }
    }
    return true;
  }

  // a note that was already wrong before the clue (e.g. after a human's bad clue)
  // is not this clue's doing, so it does not make the clue unsound
  function wasWrong(K, st, o) {
    var n = K.notes[o];
    return H.touched(n) && !has(n.cands & H.explicit(n), st.cards[o].id);
  }

  function evalClue0(st, K, seat, target, clue) {
    var tch = H.touches(st, target, clue);
    var ev = { move: { type: 'clue', seat: seat, target: target, clue: clue }, touched: tch, problems: [] };
    if (!tch.length) { ev.legal = false; ev.problems.push('touches nothing'); return ev; }
    var K2 = H.cloneK(K);
    var act = { type: 'clue', seat: seat, target: target, clue: clue, turn: st.turn, earlyGame: st.earlyGame, clueCount: st.clues };
    var info = H.interpretClue(st, K2, act, {});
    ev.info = info; ev.K2 = K2;
    var T = info.trueId;
    ev.focus = info.focus; ev.trueId = T;
    if (info.fix) {
      // level 3 Fix Clue: legal when every fixed card really is bad (about to be misplayed or a duplicate),
      // or is filled in as a good card that is not playable yet and stays in hand
      ev.kind = 'fix'; ev.fixes = info.fixed; ev.focus = info.focus; ev.trueId = T;
      ev.sound = !!info.fixTrue; ev.notesOk = ev.sound;
      if (!ev.sound) ev.problems.push('Fix Clue on a card that is not bad: ' + H.Nm(target) + ' would throw away a good card');
      ev.badTouches = info.fresh.filter(function (o) { return H.isTrash(st, st.cards[o].id); }).length;
      ev.newUseful = 0; ev.cardsPlayed = 0; ev.immediate = false; ev.colour = clue.kind === 'colour'; ev.mcvp = false;
      ev.name = 'Fix Clue';
      ev.legal = ev.sound;
      return ev;
    }
    if (info.chopMove) return evalChopMove(st, K, seat, ev, info);
    if (H.on(st, 'ambiguousFinesse')) ev.busy = hasPlay(st, K, target, seat);
    ev.kind = info.tempo ? 'tempo' : info.stall ? (info.trueKind === 'save' ? 'stall' : 'none') : info.trueKind;
    // --- Good Touch: every new card must be one that will be played
    var bad = 0;
    // gets: a new card really is played or saved, even if the clue is a Bad Touch for another reason
    // (it might be a copy of a card in my own hand, or both copies are touched). Without it the review
    // called a clue that plays four cards "no new card played" (Patrick's deal 228017609, turn 4).
    var gets = false;
    var ownMask = 0;
    st.hands[seat].forEach(function (o) {
      if (H.touched(K.notes[o])) ownMask |= H.belief(st, K, seat, o);
    });
    function ownMight(t) {
      var slots = [];
      st.hands[seat].forEach(function (o, i) { if (H.touched(K.notes[o]) && has(H.belief(st, K, seat, o), t)) slots.push(i + 1); });
      return 'one of your own clued cards might be ' + H.idName(t) + ' too (slot ' + slots.join(' or ') + ')';
    }
    function problem(text) { if (ev.problems.indexOf(text) < 0) ev.problems.push(text); }
    var pendIds = H.on(st, 'hiddenFinesse') ? pendingTargets(st, K, seat).map(function (o) { return { order: o, id: st.cards[o].id }; }) : [];
    info.fresh.forEach(function (o) {
      var t = st.cards[o].id, why = '', maybe = false;
      if (H.isTrash(st, t)) why = H.idName(t) + ' is already played or useless';
      else {
        for (var p = 0; p < st.nP && (!why || maybe); p++) {
          if (p === seat) continue;
          st.hands[p].forEach(function (o2) {
            if (o2 === o || st.cards[o2].id !== t) return;
            if (H.touched(K.notes[o2])) { why = H.idName(t) + ' would be clued twice'; maybe = false; }
            else if (!why && info.fresh.indexOf(o2) >= 0) { why = H.idName(t) + ' would be clued twice'; maybe = true; }
          });
        }
        if (!why && has(ownMask, t)) { why = ownMight(t); maybe = true; }
        // level 5: an unmarked card a Layered or Hidden Finesse is still waiting for
        if (!why && pendIds.some(function (x) { return x.id === t && x.order !== o; })) why = H.idName(t) + ' is about to be played from another hand (a finesse is still waiting for it)';
        if (!why && info.truePath && info.truePath.some(function (stp) { return stp.id === t && stp.order !== o; }))
          why = H.idName(t) + ' is about to be played from another hand';
      }
      if (why) { bad++; problem('Bad Touch: ' + why); }
      if (!why || maybe) gets = true;
    });
    // a card this clue makes someone play must not be one my own clued cards might be
    if (info.truePath) info.truePath.forEach(function (stp) {
      if (stp.type === 'known') return;
      if (has(ownMask, stp.id)) { bad++; problem('Good Touch: this clue makes ' + H.nm(stp.seat) + ' play ' + H.idName(stp.id) + ', but ' + ownMight(stp.id)); return; }
      for (var p = 0; p < st.nP; p++) {
        if (p === seat) continue;
        if (st.hands[p].some(function (o2) { return o2 !== stp.order && H.touched(K.notes[o2]) && st.cards[o2].id === stp.id; })) {
          bad++; ev.problems.push('Good Touch: ' + H.idName(stp.id) + ' is already clued in ' + H.poss(p) + " hand, so another copy would be wasted"); return;
        }
      }
    });
    // a prompt that walks over another playable card: that card must not be clued elsewhere too (level 2)
    if (H.on(st, 'multiPrompt') && info.truePath) info.truePath.forEach(function (stp) {
      (stp.walk || []).forEach(function (wo) {
        var wid = st.cards[wo].id;
        for (var p = 0; p < st.nP; p++) if (st.hands[p].some(function (o2) { return o2 !== wo && H.touched(K.notes[o2]) && st.cards[o2].id === wid; })) {
          bad++; ev.problems.push('Good Touch: the ' + H.idName(wid) + ' this prompt plays first is clued twice'); return;
        }
      });
    });
    // Stomping on a Finesse (level 2): never clue a card that is about to be blind-played
    // level 5: also the card a Hidden or Layered Finesse is still waiting for
    var pend = H.on(st, 'hiddenFinesse') ? pendingTargets(st, K, seat) : [];
    if (H.on(st, 'stomp') && tch.some(function (o) { return K.notes[o].finessed || pend.indexOf(o) >= 0; })) {
      bad++; ev.problems.push('Stomps on a Finesse: that card is already going to be blind-played');
      ev.stomp = true;
    }
    ev.badTouches = bad;
    ev.newUseful = info.fresh.length - bad;
    // --- soundness: every note on a card I can see must still hold the truth
    // (level 5: a Layered Finesse's outer layers are blind-played under the wrong
    // name by design, and they play fine, so their finesse notes do not count)
    var layers = [];
    if (info.truePath) info.truePath.forEach(function (stp) { if (stp.layered && stp.walk) layers = layers.concat(stp.walk); });
    var sound = true;
    for (var p2 = 0; p2 < st.nP; p2++) {
      if (p2 === seat) continue;
      st.hands[p2].forEach(function (o) {
        var n = K2.notes[o];
        if (!H.touched(n) || n.badTouch || wasWrong(K, st, o)) return;
        if (!has(n.cands & H.explicit(n), st.cards[o].id)) {
          if (n.finessed && !n.clued && layers.indexOf(o) >= 0) ev.layerNote = true; else sound = false;
        }
      });
    }
    // the outer layers of a Layered Finesse must not be cards someone holds clued
    // (or that this clue touches): playing them would make that clued copy look like something else
    if (info.truePath) info.truePath.forEach(function (stp) {
      if (!stp.layered || !stp.walk) return;
      stp.walk.forEach(function (wo) {
        var wid = st.cards[wo].id;
        if (has(ownMask, wid)) { sound = false; ev.problems.push('a layer of this finesse might be one of your own clued cards (' + H.idName(wid) + ')'); return; }
        for (var p3 = 0; p3 < st.nP; p3++) {
          if (p3 === seat) continue;
          if (st.hands[p3].some(function (o2) { return o2 !== wo && st.cards[o2].id === wid && (H.touched(K.notes[o2]) || tch.indexOf(o2) >= 0); })) {
            sound = false; ev.problems.push('a layer of this finesse is ' + H.idName(wid) + ', which is clued elsewhere'); return;
          }
        }
      });
    });
    // keep it readable: no new finesse on a player whose Layered Finesse is still
    // unwinding (a finessed card of theirs is not what its note says): the queue
    // and the layers get mixed up (self-play seed 428, level 5). A Layered Finesse
    // queued after a plain finesse is fine (Patrick's deal 727443186, turn 3).
    if (info.truePath) info.truePath.forEach(function (stp) {
      if (stp.type !== 'finesse' || stp.seat === seat) return;
      var fins = st.hands[stp.seat].filter(function (o) { return K.notes[o].finessed; });
      if (!fins.length) return;
      var unwinding = fins.some(function (o) { return !has(K.notes[o].cands, st.cards[o].id); });
      if (unwinding) { sound = false; ev.problems.push(H.Nm(stp.seat) + ' is still unwinding a Layered Finesse, so another finesse on top is too hard to read'); }
    });
    // keep it readable: no Layered Finesse together with a Self-Finesse by the receiver
    if (info.truePath && info.truePath.some(function (stp) { return stp.layered; }) &&
        info.truePath.some(function (stp) { return stp.type === 'finesse' && stp.seat === target; })) {
      sound = false; ev.problems.push('a Layered Finesse mixed with a Self-Finesse is too hard to read');
    }
    // a Layered Finesse's real card is not marked, so it must not sit on that player's chop
    if (info.truePath) info.truePath.forEach(function (stp) {
      if (stp.layered && stp.order === H.chopOf(st, K2, stp.seat)) {
        sound = false; ev.problems.push('the layered ' + H.idName(stp.id) + ' is on ' + H.poss(stp.seat) + ' chop and could be discarded first');
      }
    });
    ev.notesOk = sound && has(info.cands, T);
    if (!has(info.cands, T)) { sound = false; ev.problems.push('the receiver would not write ' + H.idName(T) + ' on the focused card'); }
    else if (!sound) ev.problems.push('it would make someone write a wrong note');
    // --- reactions must match the real connections
    var path = info.truePath;
    if (ev.kind === 'play' || ev.kind === 'tempo') {
      if (!path) { sound = false; ev.problems.push(H.idName(T) + ' cannot be made playable'); }
      else {
        path.forEach(function (stp) {
          if (stp.type === 'known' || stp.seat === seat) return;
          var ok = info.reactions.some(function (r) {
            return r.seat === stp.seat && (r.order === stp.order || (stp.walk && stp.walk[0] === r.order)) && has(r.ids, stp.id);
          });
          if (!ok) { sound = false; ev.problems.push(H.Nm(stp.seat) + ' would not see that ' + H.they(stp.seat) + ' must play ' + H.idName(stp.id)); }
        });
      }
    }
    info.reactions.forEach(function (r) {
      var ok = path && path.some(function (stp) { return stp.seat === r.seat && (stp.order === r.order || (stp.walk && stp.walk[0] === r.order)); });
      if (!ok) { sound = false; ev.problems.push(H.Nm(r.seat) + ' would wrongly think ' + H.they(r.seat) + ' ' + H.are(r.seat) + ' ' + (r.type === 'finesse' ? 'finessed' : 'prompted')); }
    });
    // finessed player must be able to blind-play in time (end game)
    if (path && st.finalTurns >= 0) {
      if (H.turnsLeftFor(st, target) < 1) { sound = false; ev.problems.push('no turns left'); }
      path.forEach(function (stp) { if (stp.type !== 'known' && H.turnsLeftFor(st, stp.seat) < 1) sound = false; });
    }
    ev.sound = sound;
    // --- what it achieves
    ev.cardsPlayed = 0;
    if ((ev.kind === 'play' || ev.kind === 'tempo') && path) {
      var alreadyPlaying = ev.kind === 'tempo' && H.knownPlayable(st, K, target, info.focus, [target, seat]);
      ev.cardsPlayed = alreadyPlaying ? 0 : 1;
      path.forEach(function (stp) { if (stp.type !== 'known') ev.cardsPlayed += 1 + (stp.walk ? stp.walk.length : 0); });
    }
    ev.immediate = H.knownPlayable(st, K2, target, info.focus, [target, seat]);
    ev.colour = clue.kind === 'colour';
    // --- the verdict
    if (ev.kind === 'tempo') {
      ev.mcvp = false;
      // fixes the receiver's own out-of-order prompt cards (prompt question 3):
      // the re-clued card waits on a clued card to its right in the same hand
      var hh = st.hands[target];
      ev.untangle = !!path && path.some(function (stp) {
        return stp.seat === target && stp.type === 'prompt' && hh.indexOf(stp.order) > hh.indexOf(info.focus);
      });
    } else ev.mcvp = ev.newUseful > 0;
    ev.name = clueName(ev, st);
    ev.legal = sound && (ev.kind === 'play' || ev.kind === 'save' || ev.kind === 'tempo' || ev.kind === 'stall') && bad === 0 &&
      (ev.kind === 'tempo' ? ev.untangle : ev.mcvp);
    ev.noValue = !ev.mcvp && ev.kind !== 'tempo' && sound; // no certain new card: right by principle, never "engine unsure"
    if (ev.noValue && !gets) ev.problems.push('Minimum Clue Value: it gets no new card played or saved');
    if (ev.kind === 'tempo' && !ev.untangle) ev.problems.push('Tempo Clue: only allowed when you are forced to clue');
    if (!ev.legal && !ev.problems.length) ev.problems.push('Unclear clue: it is not a Play, Save or Tempo Clue for ' + H.idName(T) + ', so nobody would know what to do with it');
    return ev;
  }

  // Level 4: a Trash Chop Move or 5's Chop Move. Legal when it is read the same
  // by everyone, touches nothing that would be clued twice, and protects at
  // least one card that needs saving.
  function evalChopMove(st, K, seat, ev, info) {
    var cm = info.chopMove, q = ev.move.target, K2 = ev.K2;
    ev.kind = 'chopmove'; ev.cm = cm; ev.focus = info.focus; ev.trueId = info.trueId;
    ev.name = cm.type === 'tcm' ? 'Trash Chop Move' : "5's Chop Move";
    var bad = 0;
    if (cm.type === '5cm') info.fresh.forEach(function (o) {
      var t = st.cards[o].id;
      if (H.isTrash(st, t)) { bad++; ev.problems.push('Bad Touch: ' + H.idName(t) + ' is already played or useless'); return; }
      for (var p = 0; p < st.nP; p++) if (p !== seat && st.hands[p].some(function (o2) { return o2 !== o && st.cards[o2].id === t && (H.touched(K.notes[o2]) || info.fresh.indexOf(o2) >= 0); })) {
        bad++; ev.problems.push('Bad Touch: ' + H.idName(t) + ' would be clued twice'); return;
      }
    });
    var sound = true;
    for (var p2 = 0; p2 < st.nP; p2++) {
      if (p2 === seat) continue;
      st.hands[p2].forEach(function (o) {
        var n = K2.notes[o];
        if (!H.touched(n) || n.badTouch || n.trash || wasWrong(K, st, o)) return;
        if (!has(n.cands & H.explicit(n), st.cards[o].id)) sound = false;
      });
    }
    if (!sound) ev.problems.push('it would make someone write a wrong note');
    if (info.reactions.length) { sound = false; ev.problems.push('someone would think they are finessed or prompted'); }
    // what it protects: Chop Moved cards that need saving, and (5CM) the 5s it touches
    ev.cmSaves = cm.orders.filter(function (o) { return !!needsSave(st, K, seat, q, o); }).length;
    ev.cmTrash = cm.orders.filter(function (o) { return H.isTrash(st, st.cards[o].id); }).length;
    ev.newUseful = cm.type === '5cm' ? info.fresh.length - bad : 0;
    ev.saves = ev.cmSaves + ev.newUseful;
    // a 5CM happens whether or not the 5 is playable, and the receiver plays a 5 it
    // now knows is playable (guide, level 4). That play is value too: e.g. in the
    // end game, when every 5 still out is playable, a 5 clue gets the last 5 played.
    ev.plays5 = cm.type === '5cm' ? ev.touched.filter(function (o) {
      return H.isPlayable(st, st.cards[o].id) && H.knownPlayable(st, K2, q, o, [q, seat]) && !H.knownPlayable(st, K, q, o, [q, seat]);
    }) : [];
    var endGame = st.finalTurns >= 0;
    if (endGame && H.turnsLeftFor(st, q) < 1) ev.plays5 = [];
    ev.badTouches = bad; ev.cardsPlayed = ev.plays5.length; ev.immediate = ev.plays5.length > 0; ev.colour = ev.move.clue.kind === 'colour';
    ev.mcvp = ev.cmSaves > 0 || ev.cardsPlayed > 0;
    ev.sound = sound; ev.notesOk = sound;
    ev.legal = sound && bad === 0 && ((ev.cmSaves > 0 && !endGame) || ev.cardsPlayed > 0);
    if (sound && !ev.cmSaves && !ev.cardsPlayed) ev.problems.push('Chop Move: none of the cards it moves needs saving');
    return ev;
  }

  // Cards a visible clued card's real reading still waits to be blind-played
  // (level 5: the end of a Hidden or Layered Finesse, not marked yet).
  function pendingTargets(st, K, seat) {
    var out = [];
    var amb = H.on(st, 'ambiguousFinesse');
    var add = function (path) {
      if (path) path.forEach(function (s) {
        if (s.type !== 'finesse') return;
        if (s.seat !== seat && !K.notes[s.order].finessed) out.push(s.order);
        // the outer layers of a Layered Finesse still to be blind-played (self-play seed 2506)
        if (s.seat !== seat && s.walk) s.walk.forEach(function (w) { if (st.hands[s.seat].indexOf(w) >= 0 && out.indexOf(w) < 0) out.push(w); });
        // Ambiguous Finesse: whoever else holds that card on their Finesse Position
        // may be the one to blind-play it, so it is not mine to clue either
        if (amb && !K.notes[s.order].finessed) for (var q = 0; q < st.nP; q++) {
          if (q === seat || q === s.seat) continue;
          var fp = H.finessePos(st, K, q);
          if (fp >= 0 && st.cards[fp].id === s.id && out.indexOf(fp) < 0) out.push(fp);
        }
      });
    };
    for (var p = 0; p < st.nP; p++) {
      if (p === seat) {
        // my own clued cards: I cannot see them, so any finesse one of my readings
        // still waits for counts (a Clandestine Finesse hides which one is real)
        st.hands[p].forEach(function (o) {
          var n = K.notes[o];
          if (n.clued && n.kind === 'play' && n.paths) for (var x in n.paths) if (has(n.cands, +x)) add(n.paths[x]);
        });
        continue;
      }
      st.hands[p].forEach(function (o) {
        var n = K.notes[o];
        if (n.clued) add(n.paths[st.cards[o].id]);
      });
    }
    return out;
  }

  function clueName(ev, st) {
    var info = ev.info;
    if (!info) return '';
    if (ev.kind === 'tempo') return 'Tempo Clue';
    if (ev.kind === 'stall') return '5 Stall';
    if (ev.kind === 'fix') return 'Fix Clue';
    if (ev.kind === 'save') {
      var r = idRank(ev.trueId);
      if (r === 5) return '5 Save';
      if (r === 2 && ev.move.clue.kind === 'rank' && !H.isCritical(st, ev.trueId)) return '2 Save';
      return 'Critical Save';
    }
    if (ev.kind === 'play') return H.pathName(info.truePath || [], st);
    return 'Unclear clue';
  }

  function allClues(st, seat) {
    var out = [];
    for (var d = 1; d < st.nP; d++) {
      var t = (seat + d) % st.nP;
      for (var s = 0; s < 5; s++) out.push({ target: t, clue: { kind: 'colour', value: s } });
      for (var r = 1; r <= 5; r++) out.push({ target: t, clue: { kind: 'rank', value: r } });
    }
    return out.filter(function (c) { return H.touches(st, c.target, c.clue).length > 0; });
  }

  function evalAll(st, K, seat) {
    return allClues(st, seat).map(function (c) { return evalClue(st, K, seat, c.target, c.clue); });
  }

  // Play-clue ranking (plan 3.6 step 4).
  function rankPlay(a, b, st, seat) {
    // Efficiency (level 3): every new useful card touched counts, as do blind plays
    if (H.on(st, 'efficiency')) {
      var ea = a.newUseful + Math.max(0, a.cardsPlayed - 1), eb = b.newUseful + Math.max(0, b.cardsPlayed - 1);
      if (ea !== eb) return eb - ea;
    }
    var base = (b.cardsPlayed - a.cardsPlayed) || (b.newUseful - a.newUseful) || ((b.immediate ? 1 : 0) - (a.immediate ? 1 : 0));
    if (base) return base;
    if (H.on(st, 'ambiguousFinesse') && a.info && b.info) {
      // level 5: prefer the clue the receiver can read in fewer ways (no Ambiguous
      // Finesse), then a receiver who has nothing else to do
      var amb = ambiguity(a) - ambiguity(b);
      if (amb) return amb;
      var busy = (a.busy ? 1 : 0) - (b.busy ? 1 : 0);
      if (busy) return busy;
    }
    return ((b.colour ? 1 : 0) - (a.colour ? 1 : 0)) || (H.dist(st.nP, seat, a.move.target) - H.dist(st.nP, seat, b.move.target));
  }

  // Level 5, Ambiguous Finesse: how many of the receiver's readings wait on a
  // blind play from a player the clue does not really finesse.
  function ambiguity(e) {
    if (e.amb != null) return e.amb;
    var info = e.info, T = info.trueId, fs = [];
    (info.truePath || []).forEach(function (s) { if (s.type === 'finesse') fs.push(s.seat); });
    e.amb = bits(info.cands || 0).filter(function (X) {
      var p = info.paths && info.paths[X];
      return X !== T && p && p.some(function (s) { return s.type === 'finesse' && fs.indexOf(s.seat) < 0; });
    }).length;
    return e.amb;
  }

  // ---- own cards ------------------------------------------------------------
  function ownPlays(st, K, seat) {
    var h = st.hands[seat], out = [];
    h.forEach(function (o, i) { if (H.knownPlayable(st, K, seat, o)) out.push(o); });
    return out;
  }
  // H3: unlocks a teammate's clued card first, then lowest rank, then leftmost.
  function pickPlay(st, K, seat, plays) {
    function idOf(o) {
      var n = K.notes[o];
      if (n.promise) return bits(n.promise)[0];
      var b = H.belief(st, K, seat, o);
      return bits(b)[0];
    }
    function unlocks(o) {
      var b = H.belief(st, K, seat, o);
      if (H.popcount(b) !== 1 && !K.notes[o].finessed) return 0;
      var id = idOf(o), nxt = H.ID(idSuit(id), idRank(id) + 1);
      if (idRank(id) === 5) return 0;
      for (var p = 0; p < st.nP; p++) {
        if (p === seat) continue;
        if (st.hands[p].some(function (o2) { return H.touched(K.notes[o2]) && st.cards[o2].id === nxt; })) return 1;
      }
      return 0;
    }
    var h = st.hands[seat];
    var fin = plays.filter(function (o) { return K.notes[o].finessed; });
    // Queued Finesse (level 5): blind-play into finesses in the order they were given
    if (fin.length > 1 && H.on(st, 'queuedFinesse')) fin.sort(function (a, b) { return ((K.notes[a].finesseTurn || 0) - (K.notes[b].finesseTurn || 0)) || (h.indexOf(a) - h.indexOf(b)); });
    if (fin.length) return { order: fin[0], rule: 'finesse' };
    var pro = plays.filter(function (o) { return K.notes[o].promise; });
    if (pro.length) return { order: pro[0], rule: 'prompt' };
    var sorted = plays.slice().sort(function (a, b) {
      return (unlocks(b) - unlocks(a)) || (idRank(idOf(a)) - idRank(idOf(b))) || (h.indexOf(a) - h.indexOf(b));
    });
    // Playing Multiple 1s (level 3): known 1s play in their agreed order
    if (H.on(st, 'onesOrder') && K.notes[sorted[0]].oneOrder != null && K.notes[sorted[0]].pr === 1) {
      var ones = plays.filter(function (o) { return K.notes[o].pr === 1 && K.notes[o].oneOrder != null; });
      ones.sort(function (a, b) { return K.notes[a].oneOrder - K.notes[b].oneOrder; });
      return { order: ones[0], rule: 'play', ones: true };
    }
    return { order: sorted[0], rule: 'play' };
  }

  // Does a teammate have a play, as far as `seat` can tell?
  function hasPlay(st, K, q, seat) {
    return st.hands[q].some(function (o) { return H.knownPlayable(st, K, q, o, [q, seat]); });
  }

  // Does this card on a chop need saving (Save Principle), seen by `seat`?
  function needsSave(st, K, seat, q, o) {
    var t = st.cards[o].id;
    if (H.isTrash(st, t)) return '';
    // already clued elsewhere (or one of mine may be it): not unique
    for (var p = 0; p < st.nP; p++) {
      if (p === seat) continue;
      var dup = st.hands[p].some(function (o2) { return o2 !== o && st.cards[o2].id === t && H.touched(K.notes[o2]); });
      if (dup) return '';
    }
    // one of my own clued cards might be it: not my job (Good Touch question 3)
    var mine = st.hands[seat].some(function (o2) { return H.touched(K.notes[o2]) && has(H.belief(st, K, seat, o2), t); });
    if (mine) return '';
    if (idRank(t) === 5) return '5';
    if (H.isCritical(st, t)) return 'critical';
    var visibleOther = false, onChop = true;
    for (var p2 = 0; p2 < st.nP; p2++) {
      if (p2 === seat) continue;
      var ch = H.chopOf(st, K, p2);
      st.hands[p2].forEach(function (o2) { if (o2 !== o && st.cards[o2].id === t) { visibleOther = true; if (o2 !== ch) onChop = false; } });
    }
    if (idRank(t) === 2 && (!visibleOther || onChop)) return '2';
    if (H.isPlayable(st, t) && !visibleOther) return 'playable';
    return '';
  }

  // ---- the decision -----------------------------------------------------------
  function chooseMove(st, K, seat, opts) {
    opts = opts || {};
    var out = decide(st, K, seat, opts);
    out.move.seat = seat;
    return out;
  }

  function decide(st, K, seat, opts) {
    var nP = st.nP;
    var plays = ownPlays(st, K, seat);
    var evs = null;
    // the AIs give Layered Finesses too (since 2026-12-21, after two reading fixes)
    function getEvs() {
      if (!evs) evs = st.clues > 0 ? evalAll(st, K, seat) : [];
      return evs;
    }
    function playMove(p, rule, text) { return { move: { type: 'play', order: p }, rule: rule, text: text }; }

    // 1-2. blind-play a finesse / play a prompted card
    if (plays.length) {
      var pk = pickPlay(st, K, seat, plays);
      if (pk.rule === 'finesse') return playMove(pk.order, 'finesse', 'Blind-play the finessed card right away (Finesse).');
      if (pk.rule === 'prompt') return playMove(pk.order, 'prompt', 'Play the prompted card (Prompt).');
    }
    // 2b. level 4: Order Chop Move (play the 1s out of order to protect a teammate's chop)
    if (plays.length && H.on(st, 'orderChopMove')) {
      var ocm = ocmMove(st, K, seat, plays);
      if (ocm) return ocm;
    }
    // 3. chop check
    if (st.clues > 0) {
      var urgent = chopCheck(st, K, seat, plays.length > 0, getEvs);
      if (urgent) return urgent;
    }
    // 3b. level 3: Sarcastic Discard a known card that is clued in someone else's hand too
    // (never instead of a play on my last turn: the point would be lost, Patrick's deal 228017609 turn 53)
    if (H.on(st, 'sarcastic') && st.clues < 8 && !(st.finalTurns >= 0 && plays.length)) {
      var sd = sarcasticCard(st, K, seat);
      if (sd) return { move: { type: 'discard', order: sd.order }, rule: 'sarcastic', text: 'Sarcastic Discard: your ' + H.idName(sd.id) + ' is also clued in ' + H.poss(sd.seat) + ' hand, so pass it to them.' };
    }
    // 3c. level 3: Fix Clue a teammate's card that is about to misplay (Misplay Cost Principle)
    if (H.on(st, 'fixClue') && st.clues > 0) {
      var fx = fixNeeded(st, K, seat, getEvs);
      if (fx) return fx;
    }
    // 4. play a known playable card
    if (plays.length) {
      var pk2 = pickPlay(st, K, seat, plays);
      return playMove(pk2.order, 'play', pk2.ones ? 'Play the next 1 in order (Playing Multiple 1s).' : 'Play a card known to be playable.');
    }
    var deckEmpty = st.finalTurns >= 0;
    // 5. best play clue
    if (st.clues > 0) {
      var pc = getEvs().filter(function (e) { return e.legal && (e.kind === 'play' || (e.kind === 'chopmove' && e.cardsPlayed > 0)); });
      if (deckEmpty) pc = pc.filter(function (e) { return H.turnsLeftFor(st, e.move.target) > 0; });
      if (pc.length) {
        pc.sort(function (a, b) { return rankPlay(a, b, st, seat); });
        return clueMove(pc[0], 'playclue', 'Give the best Play Clue: ' + describe(st, pc[0]) + '.');
      }
      var unt = getEvs().filter(function (e) { return e.legal && e.kind === 'tempo'; });
      if (unt.length) {
        unt.sort(function (a, b) { return rankPlay(a, b, st, seat); });
        return clueMove(unt[0], 'untangle', 'Re-clue to untangle out-of-order prompt cards: ' + describe(st, unt[0]) + '.');
      }
      // 6. save clues
      var sc = getEvs().filter(function (e) { return e.legal && e.kind === 'save'; });
      if (deckEmpty) sc = [];
      if (sc.length) {
        sc.sort(function (a, b) { return (H.dist(nP, seat, a.move.target) - H.dist(nP, seat, b.move.target)) || (b.newUseful - a.newUseful) || ((b.colour ? 1 : 0) - (a.colour ? 1 : 0)); });
        return clueMove(sc[0], 'saveclue', 'Give a Save Clue: ' + describe(st, sc[0]) + '.');
      }
    }
    // 6b. 5 Stall (level 2): in the Early Game, stall with an off-chop 5 rather than discard
    if (st.clues > 0 && st.earlyGame && H.on(st, 'fiveStall')) {
      var stall = bestStall(st, seat, getEvs());
      if (stall) return clueMove(stall, 'fivestall', 'Early Game: give a 5 Stall instead of discarding: ' + describe(st, stall) + '.');
    }
    // 7. discard
    var trash = st.hands[seat].filter(function (o) { return H.knownTrash(st, K, seat, o); });
    var chop = H.chopOf(st, K, seat);
    if (st.clues < 8) {
      if (trash.length) return { move: { type: 'discard', order: trash[0] }, rule: 'discardtrash', text: 'Discard a card known to be trash.' };
      if (chop >= 0) return { move: { type: 'discard', order: chop }, rule: 'discard', text: st.clues > 0 ? 'No legal Play or Save Clue, so discard the chop.' : 'No clue tokens, so discard the chop.' };
    }
    // 8. forced: cannot discard
    if (st.clues > 0) {
      var forced = forcedClue(st, K, seat, getEvs());
      if (forced) return forced;
    }
    // H4: no chop, nothing playable, zero clues: discard the clued card most likely to be trash
    var h = st.hands[seat];
    var best = h[h.length - 1], bestScore = -1;
    var keepFin = H.on(st, 'reverseFinesse') && h.some(function (o) { return !K.notes[o].finessed; });
    if (keepFin) best = h.filter(function (o) { return !K.notes[o].finessed; }).pop();
    h.forEach(function (o) {
      if (keepFin && K.notes[o].finessed) return; // level 2+: never throw away a card that is about to be blind-played
      var b = H.belief(st, K, seat, o), tm = H.trashMask(st);
      var sc2 = H.popcount(b & tm) / Math.max(1, H.popcount(b));
      if (sc2 > bestScore) { bestScore = sc2; best = o; }
    });
    if (st.clues < 8) return { move: { type: 'discard', order: best }, rule: 'H4', text: 'House rule H4: no chop and no clues, so discard the clued card most likely to be trash.', house: true };
    return { move: { type: 'play', order: best }, rule: 'H4', text: 'House rule: nothing else is possible.', house: true };
  }

  // A card I know exactly that someone else also has clued (level 3).
  function sarcasticCard(st, K, seat) {
    var h = st.hands[seat];
    for (var i = 0; i < h.length; i++) {
      var n = K.notes[h[i]];
      if (!n.clued || n.fixed || n.finessed) continue;
      var X = H.single(H.belief(st, K, seat, h[i]));
      if (X < 0 || H.isTrash(st, X)) continue;
      for (var p = 0; p < st.nP; p++) {
        if (p === seat) continue;
        if (st.hands[p].some(function (o) { return K.notes[o].clued && !K.notes[o].fixed && st.cards[o].id === X; })) return { order: h[i], id: X, seat: p };
      }
    }
    return null;
  }

  // A teammate believes a card is playable but it is not: fix it with one clue.
  function fixNeeded(st, K, seat, getEvs) {
    for (var d = 1; d < st.nP; d++) {
      var q = (seat + d) % st.nP;
      if (st.finalTurns >= 0 && H.turnsLeftFor(st, q) < 1) continue;
      var bad = st.hands[q].filter(function (o) {
        var n = K.notes[o];
        return H.touched(n) && !n.finessed && !n.promise && H.knownPlayable(st, K, q, o, [q, seat]) && !H.isPlayable(st, st.cards[o].id);
      });
      if (!bad.length) continue;
      var fixes = getEvs().filter(function (e) { return e.legal && e.kind === 'fix' && e.move.target === q && bad.some(function (o) { return e.fixes.indexOf(o) >= 0; }); });
      if (!fixes.length) continue;
      fixes.sort(function (a, b) { return (a.info.fresh.length - b.info.fresh.length) || (a.badTouches - b.badTouches); });
      return clueMove(fixes[0], 'fix', H.Poss(q) + ' card is about to misplay, and one clue stops one strike (Misplay Cost Principle): Fix Clue ' + H.clueStr(fixes[0].move.clue) + ' to ' + H.nm(q) + '.');
    }
    return null;
  }

  // Every valid move for `seat`, in the order the engine weighs them (review screen).
  // The engine's own pick comes first; then plays (pickPlay order), Fix, Play,
  // Tempo, Save and 5 Stall clues (each ranked as decide ranks them), then discards.
  function rankedMoves(st, K, seat) {
    var nP = st.nP, out = [], h = st.hands[seat];
    function same(a, b) {
      if (a.type !== b.type) return false;
      if (a.type === 'clue') return a.target === b.target && a.clue.kind === b.clue.kind && a.clue.value === b.clue.value;
      return a.order === b.order;
    }
    function add(move, label, why) {
      if (out.some(function (x) { return same(x.move, move); })) return;
      out.push({ move: move, label: label, why: why });
    }
    function slotOf(o) { return h.indexOf(o) + 1; }
    function belief(o) { return H.compactIds(bits(H.belief(st, K, seat, o))); }
    var pick = chooseMove(st, K, seat);
    var evs = st.clues > 0 ? evalAll(st, K, seat) : [];
    function clueItem(ev, why) {
      add({ type: 'clue', target: ev.move.target, clue: ev.move.clue }, 'Clue ' + describe(st, ev), why);
    }
    // the engine's pick
    var pm = pick.move;
    if (pm.type === 'clue') add({ type: 'clue', target: pm.target, clue: pm.clue }, 'Clue ' + (pick.ev ? describe(st, pick.ev) : H.clueStr(pm.clue) + ' to ' + H.nm(pm.target)), pick.text);
    else add({ type: pm.type, order: pm.order }, (pm.type === 'play' ? 'Play' : 'Discard') + ' slot ' + slotOf(pm.order) + ' (' + belief(pm.order) + ')', pick.text);
    out[0].pick = true;
    // A required move rules the others out (the review would grade them as slips):
    // a Finesse or Prompt must be played, and a chop that needs saving now must be dealt with.
    var rule = pick.rule, mustSeat = -1;
    if (rule === 'finesse') out.must = 'A finessed card must be blind-played right away, so nothing else is valid this turn.';
    else if (rule === 'prompt') out.must = 'A prompted card must be played, so nothing else is valid this turn.';
    else if ((rule === 'save' || rule === 'chopplay' || rule === 'savebad' || rule === 'chopmove') && pick.shared == null) {
      mustSeat = pm.target;
      out.must = H.Poss(mustSeat) + ' chop must be dealt with now, so only clues to ' + H.nm(mustSeat) + ' are valid this turn.';
    }
    // plays
    var plays = ownPlays(st, K, seat), rest = plays.slice();
    if (rule === 'finesse') rest = rest.filter(function (o) { return K.notes[o].finessed; });
    else if (rule === 'prompt') rest = rest.filter(function (o) { return K.notes[o].promise; });
    else if (mustSeat >= 0) rest = [];
    while (rest.length) {
      var pk = pickPlay(st, K, seat, rest);
      add({ type: 'play', order: pk.order }, 'Play slot ' + slotOf(pk.order) + ' (' + belief(pk.order) + ')',
        pk.rule === 'finesse' ? 'Finessed card (blind play).' : pk.rule === 'prompt' ? 'Prompted card.' : pk.ones ? 'Next 1 in order.' : 'Known playable.');
      rest.splice(rest.indexOf(pk.order), 1);
    }
    // clues (forced to clue: any Tempo Clue that is read right is fine, as the review grades it)
    var legal = evs.filter(function (e) { return e.legal || (rule === 'tempo' && e.kind === 'tempo' && e.sound); });
    if (rule === 'finesse' || rule === 'prompt') legal = [];
    else if (mustSeat >= 0) legal = legal.filter(function (e) { return e.move.target === mustSeat; });
    var deckEmpty = st.finalTurns >= 0;
    // Early Game: no discarding while a legal clue is still available
    var noDiscard = !!out.must || (st.earlyGame && legal.some(function (e) { return !e.layerNote && e.kind !== 'fix' && e.kind !== 'chopmove'; }));
    function group(kind, sorter, why) {
      var g = legal.filter(function (e) { return e.kind === kind || (kind === 'play' && e.kind === 'chopmove' && e.cardsPlayed > 0); });
      if (sorter) g.sort(sorter);
      g.forEach(function (e) { clueItem(e, typeof why === 'function' ? why(e) : why); });
    }
    var rp = function (a, b) { return rankPlay(a, b, st, seat); };
    group('fix', function (a, b) { return (a.info.fresh.length - b.info.fresh.length) || (a.badTouches - b.badTouches); }, 'Fix Clue.');
    group('play', rp, function (e) { return (e.kind === 'chopmove' ? e.name + ' that also makes the 5 known playable: ' : 'Play Clue: ') + e.cardsPlayed + ' card' + (e.cardsPlayed === 1 ? '' : 's') + ' played, ' + e.newUseful + ' new useful card' + (e.newUseful === 1 ? '' : 's') + ' touched' + (e.immediate ? ', plays right away' : '') + (deckEmpty && H.turnsLeftFor(st, e.move.target) < 1 ? ' (no turns left for them)' : '') + '.'; });
    group('tempo', rp, function (e) { return e.cardsPlayed ? 'Tempo Clue.' : 'Tempo Clue on a card already known to be playable: harmless, but it gains nothing.'; });
    group('save', function (a, b) { return (H.dist(nP, seat, a.move.target) - H.dist(nP, seat, b.move.target)) || (b.newUseful - a.newUseful) || ((b.colour ? 1 : 0) - (a.colour ? 1 : 0)); }, 'Save Clue.');
    group('chopmove', function (a, b) { return (b.saves - a.saves) || (a.cmTrash - b.cmTrash); }, function (e) { return e.name + ': protects ' + e.cm.orders.length + ' card' + (e.cm.orders.length === 1 ? '' : 's') + '.'; });
    group('stall', function (a, b) { return (a.info.fresh.length - b.info.fresh.length) || (H.dist(nP, seat, a.move.target) - H.dist(nP, seat, b.move.target)); }, '5 Stall' + (st.earlyGame ? '.' : ' (only when forced to clue).'));
    // discards
    if (st.clues < 8 && !noDiscard) {
      h.forEach(function (o) { if (H.knownTrash(st, K, seat, o)) add({ type: 'discard', order: o }, 'Discard slot ' + slotOf(o) + ' (known trash)', 'Known trash.'); });
      var chop = H.chopOf(st, K, seat);
      if (chop >= 0) add({ type: 'discard', order: chop }, 'Discard slot ' + slotOf(chop) + ' (chop)', 'Discard the chop.');
    }
    return out;
  }

  function clueMove(ev, rule, text) {
    return { move: { type: 'clue', target: ev.move.target, clue: ev.move.clue }, rule: rule, text: text, ev: ev };
  }

  function describe(st, ev) {
    return H.clueStr(ev.move.clue) + ' to ' + H.nm(ev.move.target) + ' (' + ev.name + ' on ' + H.idName(ev.trueId) + ')';
  }

  // Chop check (plan 3.6 step 2 / guide "Other General Strategy").
  function chopCheck(st, K, seat, iHavePlay, getEvs) {
    var nP = st.nP;
    for (var d = 1; d < nP; d++) {
      var q = (seat + d) % nP;
      if (st.finalTurns >= 0 && H.turnsLeftFor(st, q) < 1) continue;
      var c = H.chopOf(st, K, q);
      if (c < 0) continue;
      var need = needsSave(st, K, seat, q, c);
      if (!need) continue;
      if (hasPlay(st, K, q, seat)) continue;           // they will play, not discard
      if (st.hands[q].some(function (o) { return K.notes[o].finessed || K.notes[o].promise; })) continue;
      // can someone between us deal with it?
      var helper = -1;
      for (var e = 1; e < d; e++) {
        var b = (seat + e) % nP;
        if (st.hands[b].some(function (o) { return K.notes[o].finessed; })) continue;
        helper = b; break;
      }
      if (helper >= 0) {
        var hp = hasPlay(st, K, helper, seat);
        if (iHavePlay && !hp) return null;   // I play, they save (Other General Strategy Q1)
        if (iHavePlay && hp) return null;
        // neither has a play, or only they do: I save (better teamwork, but
        // not required: the guide leaves it to the helper too, so the review
        // and the valid moves list treat it as a preference, not a must)
      }
      var shared = helper >= 0;
      var tag = function (d0) { if (shared) d0.shared = helper; return d0; };
      // options: an immediate Play Clue to them, or a clue on the chop itself
      var evs = getEvs().filter(function (e) { return e.legal && e.move.target === q; });
      var direct = evs.filter(function (e) { return e.focus === c && (e.kind === 'save' || e.kind === 'play'); });
      // level 5, Urgency Principle: blind plays happen right away, so a finesse whose
      // blind plays all come from players before q also gives q a play in time
      var urgent5 = H.on(st, 'urgency');
      var playNow = evs.filter(function (e) {
        return e.kind === 'play' && (e.immediate || (urgent5 && e.info.truePath && e.info.truePath.length &&
          e.info.truePath.some(function (stp) { return stp.type === 'finesse'; }) &&
          e.info.truePath.every(function (stp) { return H.between(nP, seat, q, stp.seat); })));
      });
      var why = need === '5' ? 'a 5' : need === '2' ? 'a unique 2' : need === 'critical' ? 'a critical ' + H.idName(st.cards[c].id) : 'the only ' + H.idName(st.cards[c].id) + ', which is playable';
      var who = H.Poss(q) + " chop is " + why;
      var opts2 = playNow.concat(direct.filter(function (e) { return playNow.indexOf(e) < 0; }));
      // level 4: a Chop Move that protects this chop (and more) with one clue
      var cmOpts = evs.filter(function (e) { return e.kind === 'chopmove' && e.cm.orders.indexOf(c) >= 0; });
      cmOpts.sort(function (a, b) { return (b.saves - a.saves) || (a.cmTrash - b.cmTrash) || (a.cm.orders.length - b.cm.orders.length); });
      // a 5's Chop Move also saves the 5; a Trash Chop Move only when it saves two or more
      // (never Trash Chop Move a card a Save Clue could save directly)
      var directMax = 0;
      opts2.forEach(function (e) {
        var n = e.info.fresh.filter(function (o) { return st.hands[q].indexOf(o) >= 0 && !!needsSave(st, K, seat, q, o); }).length;
        directMax = Math.max(directMax, n);
      });
      var cmBetter = cmOpts.filter(function (e) { return e.saves > directMax && (e.cm.type === '5cm' ? e.saves >= 2 : e.cmSaves >= 2); });
      if (cmBetter.length || (cmOpts.length && !opts2.length)) {
        var cme = (cmBetter.length ? cmBetter : cmOpts)[0];
        return tag(clueMove(cme, 'chopmove', who + (cmBetter.length ? '. A ' + cme.name + ' protects it' + (cme.saves > 1 ? ' and more with one clue: ' : ': ') : ' and no Save Clue can reach it, so a ' + cme.name + ': ') + describe(st, cme) + '.'));
      }
      if (opts2.length) {
        opts2.sort(function (a, b) { return rankPlay(a, b, st, seat); });
        var pick = opts2[0];
        var onChop = pick.focus === c || pick.touched.indexOf(c) >= 0;
        return tag(clueMove(pick, onChop ? 'save' : 'chopplay', who + (onChop ? ' and nobody else can deal with it first: ' : '. A Play Clue keeps them busy instead of discarding: ') + describe(st, pick) + '.'));
      }
      // Save Principle beats Good Touch: allow the least bad touch
      var lesser = getEvs().filter(function (e) {
        return e.move.target === q && e.focus === c && e.sound && (e.kind === 'save' || e.kind === 'play') && e.badTouches > 0 &&
          !(H.on(st, 'reverseFinesse') && e.info.reactions.some(function (r) { return !r.self; })); // no blind plays off a bad touch
      });
      if (lesser.length) {
        lesser.sort(function (a, b) { return (a.badTouches - b.badTouches) || (b.newUseful - a.newUseful); });
        var ev = lesser[0];
        return tag(clueMove(ev, 'savebad', who + '. Save Principle beats Good Touch, so give the least bad clue: ' + describe(st, ev) + '.'));
      }
    }
    return null;
  }

  // Order Chop Move (level 4): with several unknown 1s to play, skipping k of
  // them Chop Moves the player k seats along. Used when that player's chop
  // needs saving and they have nothing to play.
  function ocmMove(st, K, seat, plays) {
    var h = st.hands[seat];
    var pub = h.filter(function (o) {
      var m = K.notes[o];
      return m.clued && m.pr === 1 && m.oneOrder != null && !m.fixed && !m.trash && !m.promise && !m.finessed &&
        H.single(m.cands & H.explicit(m)) < 0 && !H.knownTrash(st, K, seat, o, [seat]);
    });
    if (pub.length < 2 || pub.some(function (o) { return plays.indexOf(o) < 0 || K.notes[o].clueTurns.length !== K.notes[pub[0]].clueTurns.length; })) return null;
    pub.sort(function (a, b) { return K.notes[a].oneOrder - K.notes[b].oneOrder; });
    for (var d = 1; d < Math.min(pub.length, st.nP); d++) {
      var q = (seat + d) % st.nP, c = H.chopOf(st, K, q);
      if (c < 0 || (st.finalTurns >= 0 && H.turnsLeftFor(st, q) < 1)) continue;
      if (!needsSave(st, K, seat, q, c) || hasPlay(st, K, q, seat)) continue;
      if (st.hands[q].some(function (o) { return K.notes[o].finessed || K.notes[o].promise; })) continue;
      return { move: { type: 'play', order: pub[d] }, rule: 'ocm', text: 'Order Chop Move: play your 1s out of order, skipping ' + d + ', so ' + H.nm(q) + ' Chop Moves ' + H.poss(q) + ' chop (' + H.idName(st.cards[c].id) + ').' };
    }
    return null;
  }

  function bestStall(st, seat, evs) {
    var ss = evs.filter(function (e) { return e.legal && e.kind === 'stall'; });
    ss.sort(function (a, b) { return (a.info.fresh.length - b.info.fresh.length) || (H.dist(st.nP, seat, a.move.target) - H.dist(st.nP, seat, b.move.target)); });
    return ss[0] || null;
  }

  // Forced to clue (8 clues or no chop): Tempo Clue, else the least harmful clue (H2).
  function forcedClue(st, K, seat, evs) {
    // never "fix" a good card (a level 3 Fix Clue reading that is not true)
    var noFalseFix = evs.filter(function (e) { return !(e.kind === 'fix' && !e.legal); });
    if (noFalseFix.length) evs = noFalseFix;
    var tempo = evs.filter(function (e) { return e.sound && e.kind === 'tempo' && e.badTouches === 0 && e.cardsPlayed > 0; });
    if (tempo.length) {
      tempo.sort(function (a, b) { return rankPlay(a, b, st, seat); });
      return clueMove(tempo[0], 'tempo', 'Cannot discard, so give a Tempo Clue: ' + describe(st, tempo[0]) + '.');
    }
    if (H.on(st, 'fiveStall')) {
      var stall = bestStall(st, seat, evs);
      if (stall) return clueMove(stall, 'fivestall', 'Cannot discard, so give a 5 Stall: ' + describe(st, stall) + '.');
    }
    var calm = function (e) { return e.info.reactions.length === 0; };
    var tiers = [
      evs.filter(function (e) { return e.sound && e.badTouches === 0 && calm(e); }),
      evs.filter(function (e) { return e.notesOk && e.badTouches === 0 && calm(e); }),
      evs.filter(function (e) { return e.notesOk && calm(e); }),
      evs.filter(function (e) { return e.sound && calm(e); }),
      evs.filter(function (e) { return e.sound && e.badTouches === 0; }),
      evs.filter(function (e) { return e.sound; }),
      H.on(st, 'reverseFinesse') ? evs.filter(function (e) { return calm(e) && !e.immediate; }) : [],
      H.on(st, 'reverseFinesse') ? evs.filter(function (e) { return e.notesOk && e.info.reactions.every(function (r) { return (r.ids & (1 << st.cards[r.order].id)) !== 0; }); }) : [],
      H.on(st, 'reverseFinesse') ? evs.filter(calm) : [],
      H.on(st, 'reverseFinesse') ? evs.filter(function (e) { return e.notesOk; }) : [],
      evs.slice()
    ];
    var pool = tiers.filter(function (t) { return t.length; })[0] || [];
    pool.sort(function (a, b) {
      return (a.info.fresh.length - b.info.fresh.length) || (a.badTouches - b.badTouches) || ((a.immediate ? 1 : 0) - (b.immediate ? 1 : 0));
    });
    var ev = pool[0];
    if (!ev) return null;
    return clueMove(ev, 'H2', 'House rule H2: forced to clue with no legal clue, so give the least harmful one: ' + H.clueStr(ev.move.clue) + ' to ' + H.nm(ev.move.target) + '.');
  }

  H.evalClue = evalClue; H.evalAll = evalAll; H.chooseMove = chooseMove; H.rankedMoves = rankedMoves; H.needsSave = needsSave;
  H.hasPlay = hasPlay; H.ownPlays = ownPlays; H.rankPlay = rankPlay; H.clueName = clueName; H.describeClue = describe;
})(globalThis.H);
