// ---------------------------------------------------------------------------
// 30_conventions.js: the H-Group beginner's guide as code.
// Focus, Play/Save reading, Delayed Play, Prompt, Finesse, Good Touch.
// interpret(st, K, act) updates every card note after an action, exactly the
// way the guide tells players to write notes. The AIs choose clues by running
// this same function on a copy first, so clue meaning is shared by construction.
//
// Views: a clue's meaning may only depend on what both the giver and the
// reader can see. So when a seat reads a clue, its own hand and the giver's
// hand are "hidden" (only their notes count) and every other hand is visible.
// ---------------------------------------------------------------------------
(function (H) {
  'use strict';
  var ID = H.ID, idSuit = H.idSuit, idRank = H.idRank, has = H.has, bits = H.bits;

  function dist(nP, a, b) { return (b - a + nP) % nP; }
  // F sits strictly between giver G and receiver R in turn order.
  function between(nP, G, R, F) { var d = dist(nP, G, F); return d > 0 && d < dist(nP, G, R); }

  function couldBe(K, o, id) {
    var n = K.notes[o];
    return has(n.cands & H.explicit(n), id) || has(n.promise, id);
  }

  // Focus of a clue. chop = the receiver's chop before the clue.
  function focusOf(st, K, target, tch, fresh, chop) {
    if (!fresh.length) {
      var h = st.hands[target];
      for (var i = 0; i < h.length; i++) if (tch.indexOf(h[i]) >= 0) return { order: h[i], chop: false, tempo: true };
    }
    if (chop >= 0 && fresh.indexOf(chop) >= 0) return { order: chop, chop: true, tempo: false };
    var hh = st.hands[target];
    for (var j = 0; j < hh.length; j++) if (fresh.indexOf(hh[j]) >= 0) return { order: hh[j], chop: false, tempo: false };
    return null;
  }

  // Find how identity X could become playable. ctx:
  //  giver, receiver, hidden (seats whose cards are unseen), exclude (orders),
  //  assume: {seat: {prompt, finesse}} seats whose own unseen cards may be the
  //  connecting card (the reader's own hand), maxFinesse (default 1).
  // Returns an array of steps [{type:'known'|'prompt'|'finesse', seat, order, id, walk}] or null.
  function findPath(st, K, X, ctx) {
    var s = idSuit(X), r = idRank(X);
    if (r <= st.stacks[s]) return null;
    var stacks = st.stacks.slice();
    var used = ctx.exclude ? ctx.exclude.slice() : [];
    var steps = [], fin = 0, maxFin = ctx.maxFinesse == null ? 1 : ctx.maxFinesse;
    var nP = st.nP, G = ctx.giver, R = ctx.receiver;
    var assume = ctx.assume || {};
    // level 2+: a clued card already promised as another card is skipped by prompts
    var skipP = H.on(st, 'multiPrompt');
    function promisedElse(o, id) { var pm = K.notes[o].promise; return skipP && pm && !has(pm, id); }
    for (var k = stacks[s] + 1; k < r; k++) {
      var need = ID(s, k), step = null;
      // a) cards already clued: known in hidden hands, or seen in visible hands
      for (var d = 1; d <= nP && !step; d++) {
        var Q = (G + d) % nP;
        var h = st.hands[Q];
        if (ctx.hidden.indexOf(Q) >= 0) {
          for (var i = 0; i < h.length; i++) {
            var o = h[i];
            if (used.indexOf(o) >= 0 || !H.touched(K.notes[o])) continue;
            if (H.knownId(st, K, o, Q, ctx.hidden) === need) { step = { type: 'known', seat: Q, order: o, id: need }; break; }
          }
        } else {
          var walk = [], vst = stacks.slice();
          for (var j = 0; j < h.length; j++) {
            var o2 = h[j];
            if (used.indexOf(o2) >= 0 || !H.touched(K.notes[o2]) || !couldBe(K, o2, need) || promisedElse(o2, need)) continue;
            var t = st.cards[o2].id;
            if (t === need) {
              var n2 = K.notes[o2];
              var single = H.single(n2.cands & H.explicit(n2)) === need;
              step = { type: single || n2.finessed ? 'known' : 'prompt', seat: Q, order: o2, id: need, walk: walk };
              break;
            }
            // a different card would be played first: it must succeed
            if (vst[idSuit(t)] === idRank(t) - 1) { walk.push(o2); vst[idSuit(t)]++; }
            else break;
          }
          if (step) {
            // walked cards really get played
            step.walk.forEach(function (wo) { used.push(wo); var wt = st.cards[wo].id; if (idSuit(wt) !== s) stacks[idSuit(wt)] = Math.max(stacks[idSuit(wt)], idRank(wt)); });
          }
        }
      }
      // b) a prompt on a seat that cannot see its own cards (the reader)
      if (!step) {
        for (var a in assume) {
          if (!assume[a].prompt) continue;
          var A = +a, ha = st.hands[A];
          for (var x = 0; x < ha.length; x++) {
            var o3 = ha[x];
            if (used.indexOf(o3) >= 0 || !H.touched(K.notes[o3]) || !couldBe(K, o3, need) || promisedElse(o3, need)) continue;
            step = { type: 'prompt', seat: A, order: o3, id: need, assumed: true }; break;
          }
          if (step) break;
        }
      }
      // c) a finesse on a seat between giver and receiver
      if (!step && fin < maxFin) {
        // finesse seats in turn order from the giver: between giver and receiver
        // (level 1); from level 2 also after the receiver (Reverse Finesse), and
        // the receiver itself last (Self-Finesse, only when ctx.self).
        var fseats = [];
        for (var e0 = 1; e0 < nP; e0++) {
          var F0 = (G + e0) % nP;
          if (F0 === R) continue;
          if (between(nP, G, R, F0) || ctx.reverse) fseats.push(F0);
        }
        if (ctx.self) fseats.push(R);
        // open readings: a visible Finesse Position that matches beats assuming one's own
        if (ctx.reverse) {
          var vis = fseats.filter(function (q) { return ctx.hidden.indexOf(q) < 0; });
          fseats = vis.concat(fseats.filter(function (q) { return ctx.hidden.indexOf(q) >= 0; }));
        }
        for (var e = 0; e < fseats.length && !step; e++) {
          var F = fseats[e];
          // prompts beat finesses: a clued card that could be it would be played instead
          var hf = st.hands[F], blocked = false, fp = -1;
          for (var y = 0; y < hf.length; y++) {
            var o4 = hf[y];
            if (used.indexOf(o4) >= 0) continue;
            if (H.touched(K.notes[o4])) { if (couldBe(K, o4, need) && !K.notes[o4].finessed && !promisedElse(o4, need)) blocked = true; }
            else if (fp < 0) fp = o4;
          }
          if (blocked || fp < 0) continue;
          if (ctx.hidden.indexOf(F) < 0) {
            if (st.cards[fp].id === need) step = { type: 'finesse', seat: F, order: fp, id: need };
          } else if (assume[F] && assume[F].finesse) {
            step = { type: 'finesse', seat: F, order: fp, id: need, assumed: true };
          }
          if (step && F === R) step.self = true;
          else if (step && !between(nP, G, R, F)) step.rev = true;
        }
        if (step) fin++;
      }
      if (!step) return null;
      used.push(step.order);
      steps.push(step);
      stacks[s] = k;
    }
    return steps;
  }

  // Path options at this table level (open readings, level 2 onward).
  // A clue that touches no new card (a Tempo Clue, level 6) keeps the level 1 reading.
  function pathOpts(st, ctx, tempo) {
    if (tempo) { ctx.self = false; return ctx; }
    ctx.reverse = H.on(st, 'reverseFinesse');
    if (H.on(st, 'multiFinesse')) ctx.maxFinesse = 4;
    return ctx;
  }
  // Blind plays a path asks of one seat.
  function finessesOn(path, seat) {
    return path ? path.filter(function (s) { return s.type === 'finesse' && s.seat === seat; }).length : 0;
  }

  // Could X on the chop be a Save Clue with this clue?
  function saveable(st, K, X, clue, hidden, self) {
    if (H.isTrash(st, X)) return false;
    var r = idRank(X);
    if (r === 5) return clue.kind === 'rank' && clue.value === 5;
    if (H.isCritical(st, X)) return true;
    if (r === 2 && clue.kind === 'rank' && clue.value === 2) {
      // 2 Save only if no other copy is visible in another hand (unless on that hand's chop)
      for (var p = 0; p < st.nP; p++) {
        if (hidden.indexOf(p) >= 0) continue;
        var chop = H.chopOf(st, K, p);
        var h = st.hands[p];
        for (var i = 0; i < h.length; i++) if (h[i] !== self && st.cards[h[i]].id === X && h[i] !== chop) return false;
      }
      return true;
    }
    return false;
  }

  // The receiver's reading of the focused card. Returns {play, save, paths}.
  function readFocus(st, K, info, hidden, assume, self) {
    var R = info.target, G = info.giver, f = info.focus, n = K.notes[f];
    var base = H.explicit(n) & ~H.trashMask(st);
    base &= ~H.cluedElsewhere(st, K, hidden, [f]);
    base &= ~H.countedOut(st, K, hidden, f);
    if (info.tempo) base &= n.cands;
    var play = 0, save = 0, paths = {};
    var exclude = info.fresh.slice(); if (exclude.indexOf(f) < 0) exclude.push(f);
    bits(base).forEach(function (X) {
      var p = findPath(st, K, X, pathOpts(st, { giver: G, receiver: R, hidden: hidden, exclude: exclude, assume: assume, self: !!self }, info.tempo));
      if (p) { play |= 1 << X; paths[X] = p; }
    });
    if (self && play) {
      // Self-Finesse: the receiver assumes the fewest blind plays from their own hand
      var fewest = 99;
      bits(play).forEach(function (X) { fewest = Math.min(fewest, finessesOn(paths[X], R)); });
      bits(play).forEach(function (X) { if (finessesOn(paths[X], R) > fewest) { play &= ~(1 << X); delete paths[X]; } });
    }
    if (info.chop) bits(base).forEach(function (X) { if (saveable(st, K, X, info.clue, hidden, f)) save |= 1 << X; });
    return { play: play, save: save, paths: paths };
  }

  function whyOf(X, rd) {
    if (has(rd.play, X)) {
      var p = rd.paths[X];
      if (!p.length) return 'play';
      if (p.some(function (s) { return s.type === 'finesse'; })) return 'finesse';
      if (p.some(function (s) { return s.type === 'prompt'; })) return 'prompt';
      return 'delayed';
    }
    if (rd.stall) return '5stall';
    if (idRank(X) === 5) return '5save';
    if (idRank(X) === 2 && rd.clue && rd.clue.kind === 'rank') return '2save';
    return 'critical';
  }

  // ---- level 3 -----------------------------------------------------------------
  // The receiver's notes before a clue, for spotting Fix Clues.
  function preClue(st, K, R) {
    var out = {};
    st.hands[R].forEach(function (o) {
      var n = K.notes[o];
      out[o] = { touched: H.touched(n), cands: n.cands & H.explicit(n), playable: H.knownPlayable(st, K, R, o, [R]),
        trash: H.knownTrash(st, K, R, o, [R]) };
    });
    return out;
  }
  // Playing Multiple 1s: chop focus first, then fresh 1s left to right, then
  // starting-hand 1s oldest first. Writes n.oneOrder; extra 1s become trash.
  function onesOrder(st, K, R, ex, fo, chop) {
    var h = st.hands[R], ones = h.filter(function (o) {
      var n = K.notes[o];
      return n.clued && !n.fixed && n.pr === 1; // known to be a 1
    });
    if (!ones.length) return [];
    var first = ones.filter(function (o) { return o === chop && ex.fresh.indexOf(o) >= 0; });
    var fresh = ones.filter(function (o) { return first.indexOf(o) < 0 && !K.notes[o].start; });
    var old = ones.filter(function (o) { return first.indexOf(o) < 0 && K.notes[o].start; }).reverse();
    var order = first.concat(fresh, old);
    order.forEach(function (o, i) { K.notes[o].oneOrder = i; });
    // Good Touch: more 1s than are still needed: the last ones will never play
    var need = 0, seen = H.cluedElsewhere(st, K, [R], order);
    for (var s = 0; s < 5; s++) if (st.stacks[s] === 0 && !has(seen, ID(s, 1))) need++;
    order.slice(need).forEach(function (o) { var n = K.notes[o]; n.fixed = true; n.trash = true; n.kind = 'fix'; });
    return order.slice(0, need);
  }
  // Which already-clued cards this clue fixes (from the receiver's view).
  function fixesOf(st, K, R, ex, fo, pre, ones) {
    var out = [];
    ex.touched.forEach(function (o) {
      var p = pre[o];
      if (!p || !p.touched || p.trash || K.notes[o].finessed) return;
      var now = K.notes[o].cands & H.explicit(K.notes[o]);
      var nowTrash = H.knownTrash(st, K, R, o, [R]) || (now && !(now & ~H.trashMask(st)));
      // fill-in: the card is now known to be bad, or the note it had was a lie
      if (nowTrash || !(p.cands & H.explicit(K.notes[o]))) out.push(o);
    });
    if (out.length) return out;
    // no additional information: re-touching only a card that was going to play anyway
    if (!ex.fresh.length && fo && pre[fo.order] && pre[fo.order].playable) {
      var cand = ex.touched.filter(function (o) { return pre[o] && pre[o].playable; });
      if (ones) { var o1 = ones.filter(function (o) { return cand.indexOf(o) >= 0; }); if (o1.length) cand = o1; }
      else cand = cand.slice(0, 1);
      if (cand.length) out.push(ones ? cand.sort(function (a, b) { return K.notes[a].oneOrder - K.notes[b].oneOrder; })[0] : cand[0]);
    }
    return out;
  }
  function fixClue(st, K, act, info, ex, fixed, ones) {
    var R = act.target, G = act.seat;
    fixed.forEach(function (o) {
      var n = K.notes[o];
      n.fixed = true; n.trash = true; n.kind = 'fix'; n.paths = {}; n.promise = 0; n.why = {};
    });
    // the other new cards only get Good Touch notes
    ex.fresh.forEach(function (o) {
      var n = K.notes[o];
      var m = H.explicit(n) & ~H.trashMask(st) & ~H.cluedElsewhere(st, K, [R, G], [o]) & ~H.countedOut(st, K, [R, G], o);
      n.cands = m || (H.explicit(n) & ~H.trashMask(st)) || H.explicit(n);
      n.kind = 'touch'; n.why = {}; bits(n.cands).forEach(function (X) { n.why[X] = 'goodtouch'; }); n.dcands = 0;
    });
    info.fix = true; info.fixed = fixed; info.kind = 'fix'; info.legalReading = true;
    var nf = K.notes[info.focus];
    info.cands = nf.cands & H.explicit(nf); info.play = 0; info.save = 0; info.paths = {}; info.whyMap = nf.why; info.dcands = 0;
    var T = info.trueId;
    info.trueKind = 'fix';
    info.truePath = null;
    info.fixTrue = fixed.every(function (o) { return H.isTrash(st, st.cards[o].id) || dupeOf(st, K, o); });
    tidy(st, K);
    return info;
  }
  // Is this card a duplicate of another clued card?
  function dupeOf(st, K, o) {
    var t = st.cards[o].id;
    for (var p = 0; p < st.nP; p++) if (st.hands[p].some(function (o2) { return o2 !== o && H.touched(K.notes[o2]) && st.cards[o2].id === t; })) return true;
    return false;
  }

  // ---------------------------------------------------------------------------
  // interpret a clue. Mutates K. Returns an info record for explanations.
  // opts.human: seat whose display notes should be computed without peeking
  // at that seat's own cards.
  function interpretClue(st, K, act, opts) {
    opts = opts || {};
    var G = act.seat, R = act.target, nP = st.nP;
    var chopBefore = H.chopOf(st, K, R);
    var L3 = H.on(st, 'fixClue');
    var pre = L3 ? preClue(st, K, R) : null;
    var ex = H.applyExplicit(st, K, R, act.clue, act.turn);
    var fo = focusOf(st, K, R, ex.touched, ex.fresh, chopBefore);
    var info = {
      giver: G, target: R, clue: act.clue, touched: ex.touched, fresh: ex.fresh,
      focus: fo.order, chop: fo.chop, tempo: fo.tempo, focusSlot: st.hands[R].indexOf(fo.order) + 1,
      reactions: [], trueId: st.cards[fo.order].id, clueCount: act.clueCount
    };
    // engine-only test flag: knowingly touched trash or a duplicate
    ex.fresh.forEach(function (o) {
      var t = st.cards[o].id;
      var dupe = false;
      for (var p = 0; p < nP; p++) st.hands[p].forEach(function (o2) {
        if (o2 !== o && st.cards[o2].id === t && (H.touched(K.notes[o2]) || ex.fresh.indexOf(o2) >= 0)) { dupe = true; K.notes[o2].badTouch = true; }
      });
      if (H.isTrash(st, t) || dupe) K.notes[o].badTouch = true;
    });
    // mark clued
    ex.touched.forEach(function (o) { K.notes[o].clued = true; });
    // level 3: Playing Multiple 1s; the clue focuses the 1 that plays first
    var ones = H.on(st, 'onesOrder') && act.clue.kind === 'rank' && act.clue.value === 1 ? onesOrder(st, K, R, ex, fo, chopBefore) : null;
    if (ones && ones.length && ex.fresh.indexOf(ones[0]) >= 0 && ones[0] !== fo.order) {
      fo = { order: ones[0], chop: ones[0] === chopBefore, tempo: false };
      info.focus = fo.order; info.chop = fo.chop; info.focusSlot = st.hands[R].indexOf(fo.order) + 1; info.trueId = st.cards[fo.order].id;
      info.onesFocus = true; // explanations: the focus is the 1 that plays first, not the leftmost new card
    }
    if (ones) info.onesCount = ones.length;
    // level 3: a Fix Clue fixes a Good Touch violation and means nothing else
    var fixed = L3 ? fixesOf(st, K, R, ex, fo, pre, ones) : [];
    if (fixed.length) return fixClue(st, K, act, info, ex, fixed, ones);

    var nf = K.notes[fo.order];
    var prior = nf.cands;
    var hidden = [R, G];
    var assumeR = {}; assumeR[R] = { prompt: true, finesse: false };
    var rd;
    if (H.on(st, 'fiveStall') && act.clue.kind === 'rank' && act.clue.value === 5 && !info.chop && !info.tempo &&
        (act.earlyGame || act.clueCount === 8 || H.chopOf(st, K, G) < 0)) {
      // 5 Stall: off-chop 5s clued in the Early Game (or by a player who could
      // not discard) are a stall, read like a 5 Save
      var m5 = H.explicit(nf) & ~H.trashMask(st);
      rd = { play: 0, save: m5, paths: {} };
      info.stall = true;
    } else rd = readFocus(st, K, info, hidden, assumeR);
    if (H.on(st, 'selfFinesse') && !rd.play && !rd.save && !info.tempo) {
      // only when nothing else explains the clue
      var assumeSelf = {}; assumeSelf[R] = { prompt: true, finesse: true };
      var rdS = readFocus(st, K, info, hidden, assumeSelf, true);
      if (rdS.play) { rd = rdS; info.selfFinesse = true; }
    }
    rd.clue = act.clue; rd.stall = info.stall;
    var cands = rd.play | rd.save;
    info.play = rd.play; info.save = rd.save; info.paths = rd.paths;
    info.legalReading = cands !== 0;
    if (!cands) {
      // a clue the conventions can't explain: keep what is explicitly possible
      cands = info.tempo ? (prior & H.explicit(nf)) : (H.explicit(nf) & ~H.trashMask(st));
      if (!cands) cands = H.explicit(nf);
    }
    var hadMeaning = !(info.tempo && H.single(prior & H.explicit(nf)) >= 0 && !H.isPlayable(st, H.single(prior)));
    nf.cands = cands;
    nf.saveMask = info.legalReading ? rd.save : 0;
    nf.why = {}; bits(cands).forEach(function (X) { nf.why[X] = info.legalReading ? whyOf(X, rd) : 'unclear'; });
    nf.paths = {}; for (var X in rd.paths) if (has(cands, +X)) nf.paths[X] = rd.paths[X];
    nf.giver = G;
    nf.kind = !info.legalReading ? 'unclear' : !rd.play ? 'save' : (!info.chop || !rd.save || (cands & ~H.playableMask(st)) === 0) ? 'play' : 'either';
    info.kind = nf.kind; info.cands = cands;
    info.hadMeaning = hadMeaning;

    // display note for a human third party (no peeking at their own hand)
    if (opts.human != null && opts.human !== R && opts.human !== G) {
      var hid2 = [R, G, opts.human];
      var as2 = {}; as2[R] = { prompt: true, finesse: false };
      as2[opts.human] = { prompt: true, finesse: between(nP, G, R, opts.human) || H.on(st, 'reverseFinesse') };
      // rebuild from the prior note for a tempo clue
      var saveC = nf.cands; nf.cands = prior;
      var rd2 = readFocus(st, K, info, hid2, as2, info.selfFinesse);
      nf.cands = saveC;
      nf.dcands = (rd2.play | rd2.save) || nf.cands;
    } else nf.dcands = 0;

    info.whyMap = nf.why; info.dcands = nf.dcands;
    // non-focused new cards: Good Touch only
    ex.fresh.forEach(function (o) {
      if (o === fo.order) return;
      var n = K.notes[o];
      var m = H.explicit(n) & ~H.trashMask(st) & ~H.cluedElsewhere(st, K, hidden, [o]) & ~H.countedOut(st, K, hidden, o);
      n.cands = m || (H.explicit(n) & ~H.trashMask(st)) || H.explicit(n);
      n.kind = 'touch'; n.why = {}; bits(n.cands).forEach(function (X) { n.why[X] = 'goodtouch'; });
      n.dcands = 0;
    });

    // the receiver's own other cards that every reading needs (self-prompt)
    var selfFin = [];
    if (info.legalReading) {
      st.hands[R].forEach(function (o) {
        if (o === fo.order) return;
        var need = 0, all = true, fin = false;
        bits(cands).forEach(function (X) {
          var p = nf.paths[X], hit = null;
          if (p) p.forEach(function (s) { if (s.order === o && (s.type === 'prompt' || (s.type === 'finesse' && info.selfFinesse))) hit = s; });
          if (hit) { need |= 1 << hit.id; if (hit.type === 'finesse') fin = true; } else all = false;
        });
        if (all && need && fin) selfFin.push({ o: o, need: need }); // marked after the other readings
        else if (all && need) {
          K.notes[o].promise = need;
          info.reactions.push({ seat: R, type: 'prompt', order: o, ids: need, self: true });
        }
      });
    }

    // what the clue really means (the focused card is visible to everyone else)
    var T = info.trueId;
    // engine-only test flag (level 2+): the giver knowingly wrote a wrong note (forced clue, house rule H2)
    if (H.on(st, 'reverseFinesse') && !has(nf.cands, T)) nf.badTouch = true;
    info.trueKind = 'none';
    if (info.stall) info.trueKind = has(rd.save, T) ? 'save' : 'none';
    else if (info.legalReading && has(rd.play | rd.save, T)) info.trueKind = has(rd.play, T) && !(info.chop && saveable(st, K, T, act.clue, [G], fo.order) && !H.isPlayable(st, T)) ? 'play' : 'save';
    // the giver's own intended connections
    info.truePath = findPath(st, K, T, pathOpts(st, { giver: G, receiver: R, hidden: [G], exclude: info.fresh.concat([fo.order]), assume: {}, self: H.on(st, 'selfFinesse') }, info.tempo));

    // third parties react to prompts and finesses on their own hands
    for (var S = 0; S < nP; S++) {
      if (S === R || S === G || info.stall) continue;
      if (info.chop && saveable(st, K, T, act.clue, [S, G], fo.order)) continue; // a save: nothing to do
      var path;
      // open readings: nobody blind-plays for a card the receiver cannot read as a Play Clue
      var noBlind = H.on(st, 'reverseFinesse') && !info.tempo && !has(rd.play, T);
      if (H.on(st, 'reverseFinesse') && !info.tempo) {
        // open readings: a player who sees the connecting card on someone
        // else's Finesse Position (or the receiver's) leaves it to them;
        // only if nobody visible can have it is this player finessed.
        var as0 = {}; as0[S] = { prompt: true, finesse: false };
        path = findPath(st, K, T, pathOpts(st, { giver: G, receiver: R, hidden: [S, G], exclude: info.fresh.concat([fo.order]), assume: as0, self: H.on(st, 'selfFinesse') }, info.tempo));
        if (!path) {
          as0[S].finesse = true;
          path = findPath(st, K, T, pathOpts(st, { giver: G, receiver: R, hidden: [S, G], exclude: info.fresh.concat([fo.order]), assume: as0, self: H.on(st, 'selfFinesse') }, info.tempo));
        }
      } else {
        var as = {}; as[S] = { prompt: true, finesse: between(nP, G, R, S) };
        path = findPath(st, K, T, { giver: G, receiver: R, hidden: [S, G], exclude: info.fresh.concat([fo.order]), assume: as });
      }
      if (!path) continue;
      if (noBlind && path.some(function (stp) { return stp.type === 'finesse' && stp.assumed; })) continue;
      path.forEach(function (stp) {
        if (stp.seat !== S || !stp.assumed) return;
        var n = K.notes[stp.order];
        if (stp.type === 'finesse') {
          n.finessed = true; n.cands = 1 << stp.id; n.why = {}; n.why[stp.id] = 'finessed';
          n.kind = 'finessed'; n.finesseTurn = act.turn;
          info.reactions.push({ seat: S, type: 'finesse', order: stp.order, ids: 1 << stp.id });
        } else {
          if (H.on(st, 'multiPrompt') && n.promise && !(n.promise & (1 << stp.id))) {
            // the card is promised as something else: that older promise walks right
            var hs = st.hands[S], old = n.promise;
            for (var wi = hs.indexOf(stp.order) + 1; wi < hs.length; wi++) {
              var wm = K.notes[hs[wi]];
              if (wm.clued && (wm.cands & old)) { wm.promise |= old; wm.promiseTurn = n.promiseTurn; break; }
            }
          }
          if (H.on(st, 'wrongPrompt')) n.promiseFp = H.finessePos(st, K, S);
          n.promise = 1 << stp.id; n.promiseTurn = act.turn;
          info.reactions.push({ seat: S, type: 'prompt', order: stp.order, ids: 1 << stp.id });
        }
      });
    }
    // Information Lock (level 3): already-clued cards this clue prompts as one
    // identity are not the receiver's card (Good Touch on the in-between cards).
    // Finesses stay open until they play.
    if (H.on(st, 'infoLock') && info.legalReading && !info.stall) {
      var taken = 0;
      info.reactions.forEach(function (r) { if (r.seat !== R && r.type === 'prompt' && H.popcount(r.ids) === 1) taken |= r.ids; });
      var keep = nf.cands & ~taken;
      if (taken && keep && keep !== nf.cands) { nf.cands = keep; info.cands = keep; }
    }
    // Self-Finesse: the receiver blind-plays their own Finesse Position
    selfFin.forEach(function (f) {
      var nfn = K.notes[f.o];
      nfn.finessed = true; nfn.cands = f.need; nfn.why = {}; bits(f.need).forEach(function (X) { nfn.why[X] = 'finessed'; });
      nfn.kind = 'finessed'; nfn.finesseTurn = act.turn; nfn.finOf = fo.order;
      info.reactions.push({ seat: R, type: 'finesse', order: f.o, ids: f.need, self: true });
    });
    tidy(st, K);
    return info;
  }

  // Did the holder have a reason to play this card now (a finesse or prompt they knew of)?
  function couldKnow(K, o, playable) {
    var m = K.notes[o];
    if (m.finessed) return (m.cands & ~playable) === 0;
    if (m.promise) return (m.promise & ~playable) === 0;
    return false;
  }

  // Remove identities that became trash, drop satisfied waiting steps.
  function tidy(st, K) {
    // Good Touch: a clued card is never a copy of a card already played.
    // (Cards that became useless through discards stay in the note: the
    // holder cannot tell, and keeping them blocks a misplay.)
    var tm = 0;
    for (var s0 = 0; s0 < 5; s0++) for (var r0 = 1; r0 <= st.stacks[s0]; r0++) tm |= 1 << ID(s0, r0);
    for (var p = 0; p < st.nP; p++) st.hands[p].forEach(function (o) {
      var n = K.notes[o];
      if (!H.touched(n)) return;
      if (n.fixed) { n.trash = true; return; } // level 3 Fix Clue / extra 1
      var left = n.cands & ~tm;
      if (left) { n.cands = left; n.trash = false; }
      else n.trash = true;
      if (n.dcands) { var dl = n.dcands & ~tm; n.dcands = dl || n.dcands; }
      if (n.promise) { n.promise &= ~tm; }
      for (var X in n.paths) {
        if (!has(n.cands, +X)) { delete n.paths[X]; continue; }
        n.paths[X] = n.paths[X].filter(function (s) { return idRank(s.id) > st.stacks[idSuit(s.id)]; });
      }
    });
  }

  function strike(n, X) {
    if (!has(n.cands, X)) return;
    if (has(n.saveMask, X)) { delete n.paths[X]; return; } // still possible as a Save Clue
    var left = n.cands & ~(1 << X);
    if (!left) return;
    n.cands = left; delete n.paths[X];
    if (n.dcands) n.dcands = (n.dcands & ~(1 << X)) || n.dcands;
  }

  // Reset a hand's notes after a contradiction (house rule H6).
  function playedMask(st) {
    var m = 0;
    for (var s = 0; s < 5; s++) for (var r = 1; r <= st.stacks[s]; r++) m |= 1 << ID(s, r);
    return m;
  }
  function repairHand(st, K, seat) {
    var tm = playedMask(st);
    st.hands[seat].forEach(function (o) {
      var n = K.notes[o];
      if (!n.clued) return;
      n.cands = (H.explicit(n) & ~tm) || H.explicit(n);
      n.paths = {}; n.promise = 0; n.why = {}; n.kind = 'repaired'; n.dcands = 0; n.saveMask = 0;
    });
  }

  // interpret a play or discard (st already updated by H.apply).
  function interpretReveal(st, K, act) {
    var info = { reveal: true, contradiction: false };
    // open readings (level 2+): a seat whose turn passes without playing the
    // connecting card kills every reading that needed it, whatever its notes say
    var open = H.on(st, 'reverseFinesse');
    var reroute = [];
    if (act.drawn != null) K.notes[act.drawn] = H.newNote(act.drawn, act.seat);
    var n = K.notes[act.order];
    var X = act.id;
    var prev = st.stacks.slice();
    if (act.type === 'play' && act.success) prev[idSuit(X)]--;
    var prevPlayable = 0;
    for (var s = 0; s < 5; s++) if (prev[s] < 5) prevPlayable |= 1 << ID(s, prev[s] + 1);
    var playedPromised = act.type === 'play' && (n.finessed || n.promise);
    // contradiction: the card was not what its note said
    if (H.touched(n) && !has(n.cands, X) && !n.trash) {
      info.contradiction = true;
      if (n.promise && act.type === 'play' && act.success) info.contradiction = false; // prompt walk
    }
    // a prompt walk: the promise moves right
    var walkMask = n.promise && !has(n.promise, X) ? n.promise : 0;
    if (walkMask) {
      var h = st.hands[act.seat];
      var oldSlot = act.slot; // slot index before removal; hand has shifted (drawn card at 0)
      var start = act.drawn != null ? oldSlot + 1 : oldSlot;
      for (var i = start; i < h.length; i++) {
        var o = h[i], m = K.notes[o];
        if (m.clued && (m.cands & walkMask)) { m.promise |= walkMask; if (open) m.promiseTurn = n.promiseTurn; break; }
      }
    }
    // other notes: steps waiting on this card
    for (var p = 0; p < st.nP; p++) st.hands[p].forEach(function (o) {
      var m = K.notes[o];
      for (var Y in m.paths) {
        m.paths[Y].forEach(function (stp) {
          if (stp.order !== act.order) return;
          // open readings: the connecting card turned out to be another card
          // (or was discarded): look for another way the reading can connect
          if (open && stp.type !== 'known' && (stp.id !== X || act.type === 'discard')) reroute.push([m, +Y]);
          else if (stp.type === 'finesse' && stp.id !== X) strike(m, +Y);
        });
      }
    });
    reroute.forEach(function (r) { rerouteReading(st, K, r[0], r[1], act.turn); });
    // seats that ignored their finesse/prompt: strike readings that needed it
    for (var q = 0; q < st.nP; q++) st.hands[q].forEach(function (o) {
      var m = K.notes[o];
      for (var Y in m.paths) {
        var bad = m.paths[Y].some(function (stp) {
          return stp.seat === act.seat && (stp.type === 'finesse' || stp.type === 'prompt') &&
            has(prevPlayable, stp.id) && stp.order !== act.order && !playedPromised &&
            st.hands[act.seat].indexOf(stp.order) >= 0 && ((open && !stp.assumed && !stp.self) || couldKnow(K, stp.order, prevPlayable));
        });
        if (bad) strike(m, +Y);
      }
    });
    // own finessed/promised cards that were ignored this turn lose the mark
    st.hands[act.seat].forEach(function (o) {
      var m = K.notes[o];
      if (playedPromised) return;
      if (m.finessed && (open ? !(m.cands & ~prevPlayable) : (m.cands & prevPlayable))) {
        m.finessed = false; m.cands = H.explicit(m); m.why = {}; m.kind = ''; info.ignoredFinesse = true;
      }
      if (m.promise && !(m.promise & ~prevPlayable) && !m.finessed) { m.promise = 0; info.ignoredPrompt = true; }
    });
    if (info.contradiction || (act.type === 'play' && !act.success)) repairHand(st, K, act.seat);
    if (act.type === 'play' && !act.success && H.on(st, 'afterStrike')) afterStrike(st, K, act, n, info);
    if (act.type === 'discard' && H.on(st, 'sarcastic')) sarcastic(st, K, act, n, info);
    tidy(st, K);
    if (open) syncSelfFinesse(st, K);
    return info;
  }

  // A clue action: someone else's turn passes too (strike ignored finesses).
  function interpretTurnPass(st, K, act) {
    var prevPlayable = H.playableMask(st);
    var open = H.on(st, 'reverseFinesse');
    var info = {};
    for (var q = 0; q < st.nP; q++) st.hands[q].forEach(function (o) {
      var m = K.notes[o];
      for (var Y in m.paths) {
        var bad = m.paths[Y].some(function (stp) {
          return stp.seat === act.seat && (stp.type === 'finesse' || stp.type === 'prompt') &&
            has(prevPlayable, stp.id) && (stp.turn == null || stp.turn < act.turn) &&
            st.hands[act.seat].indexOf(stp.order) >= 0 && ((open && !stp.assumed && !stp.self) || couldKnow(K, stp.order, prevPlayable));
        });
        if (bad) strike(m, +Y);
      }
    });
    st.hands[act.seat].forEach(function (o) {
      var m = K.notes[o];
      if (m.finessed && (open ? !(m.cands & ~prevPlayable) : (m.cands & prevPlayable)) && m.finesseTurn < act.turn) {
        m.finessed = false; m.cands = H.explicit(m); m.why = {}; m.kind = ''; info.ignoredFinesse = true;
      }
      if (m.promise && !(m.promise & ~prevPlayable) && !m.finessed && m.promiseTurn < act.turn) { m.promise = 0; info.ignoredPrompt = true; }
    });
    if (open) syncSelfFinesse(st, K);
    return info;
  }

  // Level 2, What to Do After a Strike: notes written from the clue behind the
  // misplay are wiped (explicit clue information stays). The Wrong Prompt
  // exception: a prompted card that misplays means the clue was a Finesse on
  // that player's Finesse Position as it was when the clue was given.
  function afterStrike(st, K, act, n, info) {
    var T = n.promise ? n.promiseTurn : n.finessed ? n.finesseTurn : n.clueTurns.length ? n.clueTurns[n.clueTurns.length - 1] : null;
    if (T == null) return;
    var fp = n.promiseFp;
    if (n.promise && H.on(st, 'wrongPrompt') && fp != null && st.hands[act.seat].indexOf(fp) >= 0 && !H.touched(K.notes[fp])) {
      var want = n.promise & H.playableMask(st);
      if (want) {
        var m = K.notes[fp];
        m.finessed = true; m.cands = want; m.why = {}; bits(want).forEach(function (X) { m.why[X] = 'finessed'; });
        m.kind = 'finessed'; m.finesseTurn = act.turn; m.wrongPrompt = true;
        info.wrongPrompt = { seat: act.seat, order: fp };
      }
    }
    var tm = playedMask(st), wiped = 0;
    for (var p = 0; p < st.nP; p++) st.hands[p].forEach(function (o) {
      var m = K.notes[o];
      var fromIt = m.clueTurns.indexOf(T) >= 0 || (m.finessed && m.finesseTurn === T) || (m.promise && m.promiseTurn === T);
      if (!fromIt || m.wrongPrompt) return;
      if (m.finessed && !m.clued) { m.finessed = false; m.cands = H.ALL; m.finOf = null; }
      else { m.cands = (H.explicit(m) & ~tm) || H.explicit(m); m.finessed = false; }
      m.paths = {}; m.promise = 0; m.why = {}; m.kind = m.clued ? 'repaired' : ''; m.dcands = 0; m.saveMask = 0;
      wiped++;
    });
    if (wiped) info.strikeReset = true;
  }

  // Level 3, Sarcastic Discard: discarding a clued card known to be a still-useful
  // X says someone else has X clued. Each seat that sees no other clued X and has
  // clued cards that could be X knows it holds X (locked in if only one card).
  function sarcastic(st, K, act, n, info) {
    if (!n.clued || n.fixed) return;
    var X = H.single(n.cands & H.explicit(n));
    if (X < 0 || H.isTrash(st, X)) return;
    // a player with no chop may have had to discard a clued card (house rule H4): not sarcastic
    var hadChop = st.hands[act.seat].some(function (o) { return o !== act.drawn && !H.touched(K.notes[o]); });
    if (!hadChop) return;
    info.sarcastic = X;
    for (var S = 0; S < st.nP; S++) {
      if (S === act.seat) continue;
      var seen = false;
      for (var p = 0; p < st.nP; p++) {
        if (p === S) continue;
        st.hands[p].forEach(function (o) { if (H.touched(K.notes[o]) && st.cards[o].id === X) seen = true; });
      }
      if (seen) continue;
      var mine = st.hands[S].filter(function (o) { var m = K.notes[o]; return m.clued && !m.fixed && has(m.cands & H.explicit(m), X); });
      if (mine.length === 1) { var m = K.notes[mine[0]]; m.cands = 1 << X; m.why = {}; m.why[X] = 'sarcastic'; m.kind = 'sarcastic'; m.paths = {}; }
      mine.forEach(function (o) { K.notes[o].sarc = X; });
      if (mine.length) info.sarcasticTo = S;
    }
  }

  // Find a new path for reading Y of note m, from its holder's view (open readings).
  function rerouteReading(st, K, m, Y, turn) {
    if (!has(m.cands, Y)) return;
    if (m.giver == null || st.hands[m.holder].indexOf(m.order) < 0) { strike(m, Y); return; }
    var as = {}; as[m.holder] = { prompt: true, finesse: false };
    var p = findPath(st, K, Y, pathOpts(st, { giver: m.giver, receiver: m.holder, hidden: [m.holder, m.giver], exclude: [m.order], assume: as }));
    if (!p) { strike(m, Y); return; }
    p.forEach(function (s) { s.turn = turn; });
    m.paths[Y] = p;
  }

  // A self-finessed card is whatever the remaining readings of its clue need.
  function syncSelfFinesse(st, K) {
    for (var p = 0; p < st.nP; p++) st.hands[p].forEach(function (o) {
      var m = K.notes[o];
      if (!m.finessed || m.finOf == null) return;
      var f = K.notes[m.finOf], need = 0;
      if (f && st.hands[p].indexOf(m.finOf) >= 0) for (var Y in f.paths) {
        if (!has(f.cands, +Y)) continue;
        f.paths[Y].forEach(function (s) { if (s.order === o) need |= 1 << s.id; });
      }
      if (need) { m.cands = need; return; }
      m.finessed = false; m.cands = H.explicit(m); m.why = {}; m.kind = ''; m.finOf = null;
    });
  }

  function interpret(st, K, act, opts) {
    if (act.type === 'clue') {
      var pass = interpretTurnPass(st, K, act);
      var info = interpretClue(st, K, act, opts);
      // tag new waiting steps with the clue turn so this same turn never strikes them
      st.hands.forEach(function (h) {
        h.forEach(function (o) {
          var m = K.notes[o];
          for (var Y in m.paths) m.paths[Y].forEach(function (s) { if (s.turn == null) s.turn = act.turn; });
        });
      });
      info.ignoredFinesse = pass.ignoredFinesse; info.ignoredPrompt = pass.ignoredPrompt;
      return info;
    }
    return interpretReveal(st, K, act);
  }

  H.dist = dist; H.between = between; H.focusOf = focusOf; H.findPath = findPath; H.saveable = saveable;
  H.readFocus = readFocus; H.interpret = interpret; H.interpretClue = interpretClue; H.tidy = tidy;
  H.couldBe = couldBe; H.pathOpts = pathOpts; H.finessesOn = finessesOn;
})(globalThis.H);
