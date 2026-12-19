// ---------------------------------------------------------------------------
// 20_knowledge.js: card notes, explicit clue information, card counting.
// Pure logic. A "note" is what the card's holder writes on it, the way the
// beginner's guide tells every player to write notes. Masks are 25-bit sets
// of identities.
// ---------------------------------------------------------------------------
(function (H) {
  'use strict';
  var ID = H.ID, idSuit = H.idSuit, idRank = H.idRank, COPIES = H.COPIES;
  var ALL = (1 << 25) - 1;

  var SUIT_MASK = [], RANK_MASK = [0];
  for (var s = 0; s < 5; s++) { var m = 0; for (var r = 1; r <= 5; r++) m |= 1 << ID(s, r); SUIT_MASK.push(m); }
  for (var r2 = 1; r2 <= 5; r2++) { var m2 = 0; for (var s2 = 0; s2 < 5; s2++) m2 |= 1 << ID(s2, r2); RANK_MASK.push(m2); }

  function bits(mask) { var out = []; for (var i = 0; i < 25; i++) if (mask & (1 << i)) out.push(i); return out; }
  function popcount(mask) { var n = 0; while (mask) { mask &= mask - 1; n++; } return n; }
  function single(mask) { return mask && !(mask & (mask - 1)) ? bits(mask)[0] : -1; }
  function has(mask, id) { return (mask & (1 << id)) !== 0; }
  function maskStr(mask) { return bits(mask).map(H.idStr).join(', '); }

  function newNote(order, holder) {
    return {
      order: order, holder: holder,
      clued: false,          // has a real clue on it
      finessed: false,       // marked for a blind play (counts as touched)
      ps: 31, pr: 31,        // possible suits / ranks from explicit clues
      cands: ALL,            // the convention note (identities)
      why: {},               // id -> reason tag for the note (play, delayed, 5save, ...)
      paths: {},             // id -> connecting steps the identity waits on
      promise: 0,            // prompt promise: play when these are playable
      saveMask: 0,           // identities on the note that are there as a Save Clue
      kind: '',              // 'play' | 'save' | 'either' | 'touch' (non-focus)
      clueTurns: [],
      badTouch: false,       // engine-only test flag: giver knowingly touched trash/dupe
      trash: false
    };
  }

  // Knowledge = notes for every card order plus bookkeeping.
  function newKnowledge(st) {
    var K = { notes: [], nP: st.nP };
    for (var p = 0; p < st.nP; p++) st.hands[p].forEach(function (o) { K.notes[o] = newNote(o, p); K.notes[o].start = true; });
    return K;
  }
  function cloneNote(n) {
    var c = {};
    for (var k in n) c[k] = n[k];
    c.why = Object.assign({}, n.why); c.paths = Object.assign({}, n.paths); c.clueTurns = n.clueTurns.slice();
    return c;
  }
  function cloneK(K) { return { notes: K.notes.map(function (n) { return n ? cloneNote(n) : n; }), nP: K.nP }; }

  function explicit(n) {
    var m = 0;
    for (var s = 0; s < 5; s++) if (n.ps & (1 << s)) for (var r = 1; r <= 5; r++) if (n.pr & (1 << (r - 1))) m |= 1 << ID(s, r);
    return m;
  }
  function touched(n) { return n.clued || n.finessed; }

  // Chop: rightmost card with no clue (finessed cards count as clued). -1 if none.
  // Level 4: a Chop Moved card (n.cm) has an "invisible" clue, so it is skipped.
  function chopOf(st, K, seat) {
    var h = st.hands[seat];
    for (var i = h.length - 1; i >= 0; i--) if (!touched(K.notes[h[i]]) && !K.notes[h[i]].cm) return h[i];
    return -1;
  }
  // Finesse position: leftmost unclued card (Chop Moved cards are skipped too).
  function finessePos(st, K, seat) {
    var h = st.hands[seat];
    for (var i = 0; i < h.length; i++) if (!touched(K.notes[h[i]]) && !K.notes[h[i]].cm) return h[i];
    return -1;
  }

  // --- counting -------------------------------------------------------------
  function discardCount(st, id) {
    var n = 0;
    for (var i = 0; i < st.discard.length; i++) if (st.cards[st.discard[i]].id === id) n++;
    return n;
  }
  // trash: already played, or can never be played because a lower card is gone.
  function isTrash(st, id) {
    var s = idSuit(id), r = idRank(id);
    if (r <= st.stacks[s]) return true;
    for (var k = st.stacks[s] + 1; k < r; k++) if (discardCount(st, ID(s, k)) >= COPIES[k]) return true;
    return false;
  }
  function trashMask(st) { var m = 0; for (var i = 0; i < 25; i++) if (isTrash(st, i)) m |= 1 << i; return m; }
  function playableMask(st) { var m = 0; for (var s = 0; s < 5; s++) if (st.stacks[s] < 5) m |= 1 << ID(s, st.stacks[s] + 1); return m; }
  function isCritical(st, id) {
    return !isTrash(st, id) && discardCount(st, id) >= COPIES[idRank(id)] - 1;
  }

  // What a viewer "knows" about a card. hidden = seats whose own cards are
  // unknown in this view. Returns the identity, or -1 if unknown.
  function knownId(st, K, order, holder, hidden) {
    if (hidden.indexOf(holder) < 0) return st.cards[order].id;
    var n = K.notes[order];
    if (touched(n)) { var one = single(n.cands & explicit(n)); if (one >= 0) return one; }
    return -1;
  }

  // Count copies of each identity that a view can account for (played,
  // discarded, or seen). skip = an order to leave out (the card being asked about).
  function accounted(st, K, hidden, skip) {
    var cnt = new Array(25).fill(0);
    for (var s = 0; s < 5; s++) for (var r = 1; r <= st.stacks[s]; r++) cnt[ID(s, r)]++;
    st.discard.forEach(function (o) { cnt[st.cards[o].id]++; });
    for (var p = 0; p < st.nP; p++) st.hands[p].forEach(function (o) {
      if (o === skip) return;
      var k = knownId(st, K, o, p, hidden);
      if (k >= 0) cnt[k]++;
    });
    return cnt;
  }
  // Identities that cannot be this card because every copy is accounted for.
  function countedOut(st, K, hidden, skip) {
    var cnt = accounted(st, K, hidden, skip), m = 0;
    for (var i = 0; i < 25; i++) if (cnt[i] >= COPIES[idRank(i)]) m |= 1 << i;
    return m;
  }
  // Identities already clued (touched) in a hand the view can see, or known
  // in a hidden hand. Good Touch says a clue never duplicates these.
  function cluedElsewhere(st, K, hidden, skipOrders) {
    var m = 0;
    for (var p = 0; p < st.nP; p++) st.hands[p].forEach(function (o) {
      if (skipOrders && skipOrders.indexOf(o) >= 0) return;
      var n = K.notes[o];
      if (!touched(n) || n.trash) return;
      var k = knownId(st, K, o, p, hidden);
      if (k >= 0) m |= 1 << k;
    });
    return m;
  }

  // A seat's belief about one of its own cards: the note, minus identities the
  // seat can count out or that Good Touch rules out (clued elsewhere).
  function belief(st, K, seat, order, hidden) {
    hidden = hidden || [seat];
    var n = K.notes[order];
    var base = n.cands & explicit(n);
    if (!base) base = explicit(n) & ~trashMask(st);
    if (!base) base = explicit(n);
    var m = base & ~countedOut(st, K, hidden, order);
    if (touched(n)) {
      var gt = m & ~cluedElsewhere(st, K, hidden, [order]);
      if (gt) m = gt;
    }
    return m || base;
  }

  // Is the card certainly playable / trash for its holder?
  function knownPlayable(st, K, seat, order, hidden) {
    var n = K.notes[order];
    if (n.fixed) return false; // level 3: a Fix Clue said "do not play this"
    var pm = playableMask(st);
    if (n.finessed) return (n.cands & ~pm) === 0;
    if (n.promise && (n.promise & ~pm) === 0) return true;
    if (!touched(n)) return false;
    var b = belief(st, K, seat, order, hidden);
    return b !== 0 && (b & ~pm) === 0;
  }
  function knownTrash(st, K, seat, order, hidden) {
    var n = K.notes[order];
    if (!touched(n)) return false;
    if (n.trash) return true;
    var b = belief(st, K, seat, order, hidden);
    var tm = trashMask(st);
    return b !== 0 && (b & ~tm) === 0;
  }

  // Update explicit info for a clue. Returns {touched, newCards}.
  function applyExplicit(st, K, target, clue, turn) {
    var tch = [], fresh = [];
    st.hands[target].forEach(function (o) {
      var n = K.notes[o], c = st.cards[o];
      var hit = clue.kind === 'colour' ? c.suit === clue.value : c.rank === clue.value;
      if (clue.kind === 'colour') n.ps = hit ? (1 << clue.value) : (n.ps & ~(1 << clue.value));
      else n.pr = hit ? (1 << (clue.value - 1)) : (n.pr & ~(1 << (clue.value - 1)));
      if (hit) {
        tch.push(o);
        if (!touched(n)) fresh.push(o);
        n.clueTurns.push(turn);
      }
      n.cands &= explicit(n);
    });
    return { touched: tch, fresh: fresh };
  }

  H.ALL = ALL; H.SUIT_MASK = SUIT_MASK; H.RANK_MASK = RANK_MASK;
  H.bits = bits; H.popcount = popcount; H.single = single; H.has = has; H.maskStr = maskStr;
  H.newNote = newNote; H.newKnowledge = newKnowledge; H.cloneK = cloneK; H.cloneNote = cloneNote;
  H.explicit = explicit; H.touched = touched; H.chopOf = chopOf; H.finessePos = finessePos;
  H.discardCount = discardCount; H.isTrash = isTrash; H.trashMask = trashMask; H.playableMask = playableMask;
  H.isCritical = isCritical; H.knownId = knownId; H.accounted = accounted; H.countedOut = countedOut;
  H.cluedElsewhere = cluedElsewhere; H.belief = belief; H.knownPlayable = knownPlayable; H.knownTrash = knownTrash;
  H.applyExplicit = applyExplicit;
})(globalThis.H);
