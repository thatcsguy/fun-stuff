// ---------------------------------------------------------------------------
// 50_explain.js: plain-language explanations, built only from what the viewer
// can see. Pure logic (returns strings / small objects).
// ---------------------------------------------------------------------------
(function (H) {
  'use strict';
  var has = H.has, bits = H.bits, idName = H.idName, idStr = H.idStr;

  var GUIDE = 'https://hanabi.github.io/beginner/';
  var PAGES = {
    chop: 'chop', play: 'play-clues', delayed: 'delayed-play-clues', '5save': '5-save', '2save': '2-save',
    critical: 'critical-save', focus: 'single-card-focus', interpret: 'clue-interpretation', goodtouch: 'good-touch-principle',
    save: 'save-principle', mcvp: 'minimum-clue-value-principle', early: 'early-game', strategy: 'other-general-strategy',
    prompt: 'prompt', finesse: 'finesse', notes: 'card-notes', twoTypes: 'two-types-of-clues'
  };
  function link(key) { return GUIDE + (PAGES[key] || key); }

  function list(arr) {
    if (arr.length <= 1) return arr.join('');
    return arr.slice(0, -1).join(', ') + ' or ' + arr[arr.length - 1];
  }
  function noteText(mask) { return bits(mask).map(idStr).join(', '); }

  // Name of a Play Clue from its connecting steps. Level 2 names (Reverse,
  // Self, Double ...) only at level 2 and above.
  function pathName(p, st) {
    var fin = p.filter(function (s) { return s.type === 'finesse'; });
    var pro = p.filter(function (s) { return s.type === 'prompt'; });
    if (st && H.on(st, 'hiddenFinesse')) {
      if (fin.some(function (s) { return s.hidden; })) return 'Hidden Finesse';
      if (fin.some(function (s) { return s.layered; })) return 'Layered Finesse';
    }
    if (st && H.on(st, 'reverseFinesse')) {
      if (fin.some(function (s) { return s.self; })) return 'Self-Finesse';
      if (fin.some(function (s) { return s.rev; })) return 'Reverse Finesse';
      if (pro.length && fin.length && pro.some(function (a) { return fin.some(function (b) { return a.seat === b.seat; }); })) return 'Prompt + Finesse';
      if (fin.length >= 2) return (fin.length === 2 ? 'Double' : fin.length === 3 ? 'Triple' : 'Quadruple') + ' Finesse';
      if (!fin.length && pro.length >= 2) return (pro.length === 2 ? 'Double' : pro.length === 3 ? 'Triple' : 'Quadruple') + ' Prompt';
    }
    if (fin.length) return 'Finesse';
    if (pro.length) return 'Prompt';
    if (p.length) return 'Delayed Play Clue';
    return 'Play Clue';
  }

  // The name of a clue as the viewer can tell it.
  function trueName(info, st) {
    if (info.fix) return 'Fix Clue';
    if (info.chopMove) return info.chopMove.type === 'tcm' ? 'Trash Chop Move' : "5's Chop Move";
    if (info.tempo && info.trueKind === 'play') return 'Tempo Clue';
    if (info.stall && info.trueKind === 'save') return '5 Stall';
    if (info.trueKind === 'save') {
      var r = H.idRank(info.trueId);
      if (r === 5) return '5 Save';
      if (r === 2 && info.clue.kind === 'rank' && !H.isCritical(st, info.trueId)) return '2 Save';
      return 'Critical Save';
    }
    if (info.trueKind === 'play') return pathName(info.truePath || [], st);
    return 'Unconventional clue';
  }
  // The registry entry behind a clue's name ('Double Finesse' -> multiFinesse), or null.
  function convOfName(name) {
    var id = /^Ambiguous /.test(name) ? 'ambiguousFinesse' : /^(Double|Triple|Quadruple) Finesse$/.test(name) ? 'multiFinesse' :
      /^(Double|Triple|Quadruple) Prompt$/.test(name) ? 'multiPrompt' : name === 'Tempo Clue' ? 'tempoClue' : null;
    return id ? H.conv(id) : H.LEVELS.REG.filter(function (c) { return c.name === name; })[0] || null;
  }

  // Review: is this clue more than a plain Play Clue, Save Clue or 5 Stall?
  // Everything else with a name counts, so a clue kind added at a later level is
  // marked without touching this list. A clue no convention explains is not.
  // st = the table before the clue, info = what interpret returned, ev = evalClue
  // on the table before the clue (only it knows an Ambiguous Finesse).
  // Returns {name, text, link, how} or null.
  var PLAIN = ['Play Clue', 'Delayed Play Clue', '5 Save', '2 Save', 'Critical Save', '5 Stall'];
  var COMPLEX_TEXT = { // no blurb in the registry
    prompt: 'Another card that already has a clue must play first.',
    finesse: 'Another player must first blind-play the card in their Finesse Position.',
    tempoClue: 'It touches no new card: it says to play a card that already has a clue.'
  };
  function complexClue(st, info, ev) {
    var name = trueName(info, st), ways = info.trueKind === 'play' && info.truePath || [];
    if (ev && ev.ambiguous) {
      if (name === 'Unconventional clue') { name = ev.name; ways = ev.info.truePath; }
      else if (/Finesse$/.test(name)) name = 'Ambiguous ' + name;
    }
    if (name === 'Unconventional clue' || PLAIN.indexOf(name) >= 0) return null;
    var c = convOfName(name);
    return { name: name, text: c ? COMPLEX_TEXT[c.id] || c.blurb || '' : '', link: c ? c.link : link('interpret'),
      how: ways.length ? 'The ' + idName(info.trueId) + ' waits on ' + ways.map(function (s) { return stepText(s); }).join(' and ') + '.' : '' };
  }
  function kindLabel(kind) {
    return kind === 'chopmove' ? 'Chop Move' : kind === 'fix' ? 'Fix Clue' : kind === 'play' ? 'Play Clue' : kind === 'save' ? 'Save Clue' : kind === 'either' ? 'Play or Save Clue' : 'Unclear clue';
  }

  function stepText(stp, viewer) {
    var who = H.poss(stp.seat);
    if (stp.type === 'finesse' && stp.hidden) return 'the ' + idName(stp.id) + ' blind-played from ' + who + ' finesse position after a clued card there plays as another card (Hidden Finesse)';
    if (stp.type === 'finesse' && stp.layered) return 'the ' + idName(stp.id) + ' blind-played from ' + who + ' hand after ' + stp.walk.length + ' other playable card' + (stp.walk.length > 1 ? 's' : '') + ' in front of it (Layered Finesse)';
    if (stp.type === 'finesse') return 'the ' + idName(stp.id) + ' blind-played from ' + who + ' finesse position (' + (stp.self ? 'Self-Finesse' : stp.rev ? 'Reverse Finesse' : 'Finesse') + ')';
    if (stp.type === 'prompt') return 'the ' + idName(stp.id) + ' from ' + who + ' clued card (Prompt)';
    return 'the ' + idName(stp.id) + ' already clued in ' + who + ' hand';
  }
  function reasonText(tag, X, paths, viewer) {
    var p = paths && paths[X];
    switch (tag) {
      case 'play': return 'playable now';
      case 'delayed': case 'prompt': case 'finesse':
        return 'a Delayed Play Clue, waiting on ' + (p ? p.map(function (s) { return stepText(s, viewer); }).join(' and ') : 'other cards');
      case '5save': return 'a 5 Save';
      case '5stall': return 'a 5 Stall (not a Play Clue)';
      case '2save': return 'a 2 Save';
      case 'critical': return 'a Critical Save (the other copy is discarded)';
      case 'goodtouch': return 'useful later (Good Touch)';
      case 'finessed': return 'promised by a Finesse';
      case 'trash': return 'trash (a Trash Chop Move)';
      default: return 'possible';
    }
  }

  // A clue's headline and explanation for a viewer at a coach level (0 off, 1 hints, 2 full).
  function explainClue(st, info, viewer, level) {
    var G = info.giver, R = info.target;
    var involves = info.reactions.filter(function (r) { return r.seat === viewer; });
    var head = H.Nm(G) + ' clued ' + H.clueStr(info.clue) + ' to ' + H.nm(R);
    var out = { head: head, tag: '', lines: [], involves: involves.length > 0 || viewer === R, links: [] };
    if (level <= 0) return out;
    if (viewer === R) out.tag = kindLabel(info.kind);
    else if (involves.length && level < 2) out.tag = 'Play Clue · involves your hand';
    else out.tag = trueName(info, st);
    if (viewer !== R && viewer !== G && involves.length && level < 2) out.tag = 'this clue involves your hand';
    if (level < 2) return out;
    // Full: the guide's three questions
    var L = out.lines;
    var nNew = info.fresh.length;
    if (info.chopMove) {
      var cmv = info.chopMove, cmSlots = cmv.orders.map(function (o) { return st.hands[R].indexOf(o) + 1; });
      L.push('1. ' + (cmv.type === 'tcm' ? 'Every new card it touches is known trash: a Trash Chop Move.' : 'A number 5 clue to the 5 one away from chop, outside a 5 Stall: a 5\'s Chop Move.'));
      L.push('2. ' + (R === H.humanSeat ? 'Your' : H.Poss(R)) + ' slot' + (cmSlots.length > 1 ? 's ' : ' ') + cmSlots.join(', ') + (cmSlots.length > 1 ? ' are' : ' is') +
        ' Chop Moved: treated as clued, never discarded. The chop moves left' + (cmv.type === 'tcm' ? ', and the trash can be discarded safely.' : '; the 5s are saved.'));
      out.links.push(H.conv(cmv.type === 'tcm' ? 'trashChopMove' : 'fiveChopMove').link);
      return out;
    }
    L.push('1. Focus: slot ' + info.focusSlot + (info.onesFocus ? ', the 1 that plays first (Playing Multiple 1s).' : info.cmFocus ? ', the Chop Moved card (it is the only new card, so it is focused).' : info.tempo ? ', the leftmost re-touched card (no new cards were touched).' :
      info.chop ? ', the chop (a clue that touches the chop focuses it).' :
      nNew > 1 ? ', the leftmost new card.' : ', the only new card.'));
    L.push('2. ' + (info.fix ? 'It fixes a card that would have been misplayed or is a duplicate: a Fix Clue. ' + ((info.kept || []).length === info.fixed.length ? 'It is a good card, just not playable yet, so it is kept' : 'The fixed card is trash') + ', and nothing else is promised.' :
      info.stall ? 'A number 5 clue off the chop ' + (info.clueCount === 8 ? 'from a player who could not discard' : 'in the Early Game') + ' is a 5 Stall: the 5s are saved, nothing is to be played.' :
      info.tempo ? 'No new cards: a Tempo Clue, which means "play this card".' :
      info.chop ? 'It touched the chop, so it could be a Play Clue or a Save Clue.' : 'Not on the chop, so it is a Play Clue.'));
    var why = info.why || {};
    if (viewer === R) {
      var c = info.cands;
      var parts = bits(c).map(function (X) { return idStr(X) + ' (' + reasonText(info.whyMap[X], X, info.paths, viewer) + ')'; });
      L.push('3. ' + (info.legalReading ? 'It can be ' + list(parts) + '.' : 'No Play or Save reading fits, so only the clue itself is known: ' + noteText(c) + '.'));
      var allPlayable = (c & ~H.playableMask(st)) === 0;
      L.push(allPlayable ? 'Every possibility is playable: play it.' : 'Not every possibility is playable yet, so hold it and watch what your teammates do.');
      out.links.push(link('interpret'));
    } else {
      var T = info.trueId;
      if (info.trueKind === 'none') {
        L.push('3. You can see it is the ' + idName(T) + '. That is not a legal Play or Save Clue, so ' + H.nm(R) + ' may read it wrongly.');
      } else {
        var desc = 'You can see it is the ' + idName(T) + ': a ' + trueName(info, st);
        if (info.trueKind === 'play' && info.truePath && info.truePath.length)
          desc += ', waiting on ' + info.truePath.map(function (s) { return stepText(s, viewer); }).join(' and ');
        L.push('3. ' + desc + '.');
        var dn = info.dcands || info.cands;
        if (H.popcount(dn) > 1) L.push(H.Nm(R) + ' cannot see it and writes: ' + noteText(dn) + '.');
      }
      info.reactions.forEach(function (r) {
        var slot = st.hands[r.seat].indexOf(r.order) + 1;
        if (r.self) return;
        var who = r.seat === viewer ? 'You' : H.Nm(r.seat);
        if (r.type === 'finesse') L.push(who + (r.seat === viewer ? ' are' : ' is') + ' finessed: blind-play slot ' + slot + ' right away (it should be the ' + list(bits(r.ids).map(idName)) + ').');
        else L.push(who + (r.seat === viewer ? ' are' : ' is') + ' prompted: play the clued card in slot ' + slot + ' as the ' + list(bits(r.ids).map(idName)) + '.');
      });
      var lvName = info.trueKind === 'play' ? pathName(info.truePath || [], st) : '';
      var lvConv = convOfName(lvName);
      if (lvConv && lvConv.level >= 2) out.links.push(lvConv.link);
      else if (info.trueKind === 'play') out.links.push(link(info.truePath && info.truePath.some(function (s) { return s.type === 'finesse'; }) ? 'finesse' : info.truePath && info.truePath.length ? 'prompt' : 'play'));
      else if (info.stall) out.links.push(H.conv('fiveStall').link);
      else if (info.trueKind === 'save') out.links.push(link('save'));
    }
    if (info.fix) out.links.push(H.conv('fixClue').link);
    if (H.on(st, 'onesOrder') && !info.fix && info.clue.kind === 'rank' && info.clue.value === 1 && (info.touched || []).length > 1) {
      L.push('Several 1s: play the chop first, then new 1s left to right, then 1s from the starting hand oldest first.');
      out.links.push(H.conv('onesOrder').link);
    }
    pendingText(st, info).forEach(function (t) { L.push(t); });
    if (info.selfFinesse) L.push(H.Nm(R) + ' sees no other way to explain it, so ' + (R === H.humanSeat ? 'you blind-play your' : 'blind-plays their') + ' Finesse Position (Self-Finesse).');
    if (info.onesCount > 1 && !info.fix) L.push('All of the touched 1s are promised to be playable (Good Touch), in the order above.');
    else if (info.fresh.length > 1) L.push('The other touched cards are only promised to be useful later (Good Touch).');
    return out;
  }

  // Open readings (level 2+): which other seats the receiver waits on, in words.
  function pendingText(st, info) {
    if (!H.on(st, 'reverseFinesse') || !info.legalReading || H.popcount(info.cands) < 2) return [];
    var R = info.target, waits = {}, out = [];
    bits(info.cands).forEach(function (X) {
      (info.paths[X] || []).forEach(function (s) {
        if (s.type === 'finesse' && s.seat !== R && !s.assumed) (waits[s.seat] = waits[s.seat] || []).push(X);
      });
    });
    for (var q in waits) out.push(H.Nm(R) + ' cannot tell yet: if ' + H.nm(+q) + ' blind-' + (+q === H.humanSeat ? 'play' : 'plays') + ', it is the ' +
      list(waits[q].map(idName)) + '; if not, ' + list(bits(info.cands).filter(function (X) { return waits[q].indexOf(X) < 0; }).map(idName)) + '. So ' + H.nm(R) + (R === H.humanSeat ? ' wait' : ' waits') + ' a turn.');
    return out;
  }

  // Level 4 and 5 meanings carried by a play or discard, in words (log, export).
  function revealLines(st, info) {
    var out = [];
    if (info.orderChopMove) {
      var o = info.orderChopMove, sl = st.hands[o.seat].indexOf(o.order) + 1;
      out.push('Order Chop Move: the 1s were played out of order (' + o.skipped + ' skipped), so ' + H.nm(o.seat) + ' Chop ' + (o.seat === H.humanSeat ? 'Move' : 'Moves') + ' slot ' + sl + '.');
    }
    if (info.cmUndo) out.push(H.Nm(info.cmUndo.seat) + ' discarded a critical card right after a Chop Move, so that Chop Move is undone.');
    if (info.layered) out.push('Layered Finesse: that blind play was a different card, so ' + H.nm(info.layered.seat) + ' ' + (info.layered.seat === H.humanSeat ? 'keep' : 'keeps') + ' blind-playing for the ' + list(bits(info.layered.ids).map(idName)) + '.');
    if (info.hiddenFinesse) out.push('Hidden Finesse: the prompted card was a different card, so the ' + list(bits(info.hiddenFinesse.ids).map(idName)) + ' is on ' + H.poss(info.hiddenFinesse.seat) + ' Finesse Position.');
    (info.urgency || []).forEach(function (u) {
      out.push(u.self ? 'Urgency Principle: nobody else blind-played, so ' + H.nm(u.seat) + ' ' + (u.seat === H.humanSeat ? 'were' : 'was') + ' Self-Finessed: blind-play the Finesse Position.'
        : 'Urgency Principle: the player expected to blind-play did not, so ' + H.nm(u.seat) + ' ' + (u.seat === H.humanSeat ? 'have' : 'has') + ' the card (Ambiguous Finesse): blind-play slot ' + (st.hands[u.seat].indexOf(u.order) + 1) + '.');
    });
    return out;
  }

  // Short descriptions of card notes for display.
  function noteLabel(st, K, order, viewer) {
    var n = K.notes[order];
    if (!H.touched(n)) return '';
    if (n.trash) return 'trash';
    var mask = (viewer !== n.holder && n.dcands) ? n.dcands : n.cands;
    mask &= H.explicit(n);
    var ids = bits(mask);
    if (ids.length > 6) return '';
    return compact(ids);
  }
  // r3, y3 -> "r3 y3"; same suit group -> "r34"
  function compact(ids) {
    if (!ids.length) return '';
    var bySuit = {};
    ids.forEach(function (i) { var s = H.SUITS[H.idSuit(i)]; (bySuit[s] = bySuit[s] || []).push(H.idRank(i)); });
    var byRank = {};
    ids.forEach(function (i) { var r = H.idRank(i); (byRank[r] = byRank[r] || []).push(H.SUITS[H.idSuit(i)]); });
    var suits = Object.keys(bySuit), ranks = Object.keys(byRank);
    if (ranks.length === 1 && suits.length > 1) return suits.join('') + ranks[0];
    return suits.map(function (s) { return s + bySuit[s].join(''); }).join(' ');
  }

  function moveText(st, act) {
    if (act.type === 'clue') return H.Nm(act.seat) + ' clued ' + H.clueStr(act.clue) + ' to ' + H.nm(act.target);
    if (act.type === 'play') return H.Nm(act.seat) + ' played ' + idName(act.id) + (act.success ? '' : ' (misplay: strike)') + ' from slot ' + (act.slot + 1);
    return H.Nm(act.seat) + ' discarded ' + idName(act.id) + ' from slot ' + (act.slot + 1);
  }

  H.revealLines = revealLines; H.pathName = pathName; H.pendingText = pendingText; H.explainClue = explainClue; H.trueName = trueName; H.complexClue = complexClue; H.kindLabel = kindLabel; H.noteLabel = noteLabel;
  H.compactIds = compact; H.moveText = moveText; H.guideLink = link; H.reasonText = reasonText;
})(globalThis.H);
