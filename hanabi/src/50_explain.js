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
  function kindLabel(kind) {
    return kind === 'fix' ? 'Fix Clue' : kind === 'play' ? 'Play Clue' : kind === 'save' ? 'Save Clue' : kind === 'either' ? 'Play or Save Clue' : 'Unclear clue';
  }

  function stepText(stp, viewer) {
    var who = H.poss(stp.seat);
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
    L.push('1. Focus: slot ' + info.focusSlot + (info.onesFocus ? ', the 1 that plays first (Playing Multiple 1s).' : info.tempo ? ', the leftmost re-touched card (no new cards were touched).' :
      info.chop ? ', the chop (a clue that touches the chop focuses it).' :
      nNew > 1 ? ', the leftmost new card.' : ', the only new card.'));
    L.push('2. ' + (info.fix ? 'It fixes a card that would have been misplayed or is a duplicate: a Fix Clue. The fixed card is trash, and nothing else is promised.' :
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
      var lvConv = { 'Reverse Finesse': 'reverseFinesse', 'Self-Finesse': 'selfFinesse', 'Prompt + Finesse': 'promptFinesse' }[lvName] ||
        (/(Double|Triple|Quadruple) Finesse/.test(lvName) ? 'multiFinesse' : /(Double|Triple|Quadruple) Prompt/.test(lvName) ? 'multiPrompt' : '');
      if (lvConv) out.links.push(H.conv(lvConv).link);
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
      list(waits[q].map(idName)) + '; if not, ' + list(bits(info.cands).filter(function (X) { return waits[q].indexOf(X) < 0; }).map(idName)) + '. So ' + H.nm(R) + ' waits a turn.');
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

  H.pathName = pathName; H.pendingText = pendingText; H.explainClue = explainClue; H.trueName = trueName; H.kindLabel = kindLabel; H.noteLabel = noteLabel;
  H.compactIds = compact; H.moveText = moveText; H.guideLink = link; H.reasonText = reasonText;
})(globalThis.H);
