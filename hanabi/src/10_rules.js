// ---------------------------------------------------------------------------
// 10_rules.js: Hanabi rules engine. Pure logic, no DOM. Loads in Node unchanged.
// Identities are integers 0..24: id = suit*5 + (rank-1).
// Hands are arrays of card orders, index 0 = slot 1 = newest (the guide's layout).
// ---------------------------------------------------------------------------
globalThis.H = globalThis.H || {};

(function (H) {
  'use strict';

  var SUITS = ['r', 'y', 'g', 'b', 'p'];
  var SUIT_NAMES = ['red', 'yellow', 'green', 'blue', 'purple'];
  var COPIES = [0, 3, 2, 2, 2, 1]; // by rank
  var NAMES = ['Alice', 'Bob', 'Cathy', 'Donald', 'Emily'];

  function ID(s, r) { return s * 5 + r - 1; }
  function idSuit(i) { return (i / 5) | 0; }
  function idRank(i) { return (i % 5) + 1; }
  function idStr(i) { return SUITS[idSuit(i)] + idRank(i); }
  function idName(i) { return SUIT_NAMES[idSuit(i)] + ' ' + idRank(i); }
  function parseId(s) { return ID(SUITS.indexOf(s[0]), +s[1]); }

  // Small seeded PRNG (mulberry32).
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function handSizeFor(n) { return n <= 3 ? 5 : 4; }

  // Build a new game. opts: {seed, players, handSize, start}
  function newGame(opts) {
    opts = opts || {};
    var nP = opts.players || 4;
    var seed = opts.seed != null ? (opts.seed >>> 0) : ((Math.random() * 4294967296) >>> 0);
    var rand = rng(seed);
    var cards = [];
    for (var s = 0; s < 5; s++) for (var r = 1; r <= 5; r++)
      for (var c = 0; c < COPIES[r]; c++) cards.push({ suit: s, rank: r, id: ID(s, r) });
    // Fisher-Yates
    for (var i = cards.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var t = cards[i]; cards[i] = cards[j]; cards[j] = t;
    }
    cards.forEach(function (c, k) { c.order = k; });
    var st = {
      nP: nP,
      handSize: opts.handSize || handSizeFor(nP),
      seed: seed,
      cards: cards,              // by order
      deck: [],                  // orders, draw from the end
      hands: [],
      stacks: [0, 0, 0, 0, 0],
      discard: [],
      clues: 8,
      strikes: 0,
      turn: 0,
      cur: opts.start != null ? opts.start : Math.floor(rand() * nP),
      finalTurns: -1,           // >=0 once the deck is empty: turns left
      over: false,
      endReason: '',
      earlyGame: true,
      level: opts.level || 1,    // table level (25_levels.js)
      history: []               // applied actions with results
    };
    st.startSeat = st.cur;
    for (var k = cards.length - 1; k >= 0; k--) st.deck.push(k);
    // deal: like real Hanabi, one card at a time; newest goes to slot 1
    for (var p = 0; p < nP; p++) st.hands.push([]);
    for (var n = 0; n < st.handSize; n++)
      for (var q = 0; q < nP; q++) st.hands[q].unshift(st.deck.pop());
    return st;
  }

  function clone(st) {
    return {
      nP: st.nP, handSize: st.handSize, seed: st.seed, cards: st.cards,
      deck: st.deck.slice(), hands: st.hands.map(function (h) { return h.slice(); }),
      stacks: st.stacks.slice(), discard: st.discard.slice(), clues: st.clues,
      strikes: st.strikes, turn: st.turn, cur: st.cur, finalTurns: st.finalTurns,
      over: st.over, endReason: st.endReason, earlyGame: st.earlyGame,
      history: st.history.slice(), startSeat: st.startSeat, level: st.level
    };
  }

  function score(st) { return st.stacks.reduce(function (a, b) { return a + b; }, 0); }
  // How high a suit can still go: it stops below the first unplayed card whose
  // copies are all discarded (the cards above it are dead too).
  function suitMax(st, s) {
    for (var r = st.stacks[s] + 1; r <= 5; r++) {
      var gone = 0;
      for (var i = 0; i < st.discard.length; i++) if (st.cards[st.discard[i]].id === ID(s, r)) gone++;
      if (gone >= COPIES[r]) return r - 1;
    }
    return 5;
  }
  function maxScore(st) { var m = 0; for (var s = 0; s < 5; s++) m += suitMax(st, s); return m; }
  // Why a finished game ended, in one line ('' while it goes on). Same words on
  // the end screen, in the export and in the tools.
  function endText(st) {
    if (!st.over) return '';
    if (st.endReason === 'strikes') return 'Three strikes.';
    if (st.endReason === 'perfect') return 'Perfect game.';
    if (st.endReason === 'deck') return 'The deck ran out.';
    var lost = [];
    for (var s = 0; s < 5; s++) if (st.stacks[s] < 5) lost.push(idName(ID(s, st.stacks[s] + 1)));
    return 'Maximum possible score reached: no ' + (lost.length > 1 ? lost.slice(0, -1).join(', ') + ' or ' : '') + lost[lost.length - 1] + ' left to play.';
  }
  function cardId(st, order) { return st.cards[order].id; }
  function isPlayable(st, id) { return st.stacks[idSuit(id)] === idRank(id) - 1; }
  function holderOf(st, order) {
    for (var p = 0; p < st.nP; p++) if (st.hands[p].indexOf(order) >= 0) return p;
    return -1;
  }

  // Which cards of a hand a clue touches. clue = {kind:'colour'|'rank', value}
  function touches(st, seat, clue) {
    return st.hands[seat].filter(function (o) {
      var c = st.cards[o];
      return clue.kind === 'colour' ? c.suit === clue.value : c.rank === clue.value;
    });
  }

  function clueStr(clue) {
    return clue.kind === 'colour' ? SUIT_NAMES[clue.value] : String(clue.value);
  }

  // All legal moves for the seat to move (rules only, no conventions).
  function legalMoves(st) {
    var seat = st.cur, out = [];
    st.hands[seat].forEach(function (o) {
      out.push({ type: 'play', seat: seat, order: o });
      if (st.clues < 8) out.push({ type: 'discard', seat: seat, order: o });
    });
    if (st.clues > 0) {
      for (var t = 0; t < st.nP; t++) {
        if (t === seat) continue;
        for (var s = 0; s < 5; s++) if (touches(st, t, { kind: 'colour', value: s }).length)
          out.push({ type: 'clue', seat: seat, target: t, clue: { kind: 'colour', value: s } });
        for (var r = 1; r <= 5; r++) if (touches(st, t, { kind: 'rank', value: r }).length)
          out.push({ type: 'clue', seat: seat, target: t, clue: { kind: 'rank', value: r } });
      }
    }
    return out;
  }

  function isLegal(st, mv) {
    if (st.over || mv.seat !== st.cur) return false;
    if (mv.type === 'play') return st.hands[mv.seat].indexOf(mv.order) >= 0;
    if (mv.type === 'discard') return st.clues < 8 && st.hands[mv.seat].indexOf(mv.order) >= 0;
    if (mv.type === 'clue') return st.clues > 0 && mv.target !== mv.seat && mv.target >= 0 &&
      mv.target < st.nP && touches(st, mv.target, mv.clue).length > 0;
    return false;
  }

  // Apply a move. Mutates st. Returns the action record (also pushed to history).
  function apply(st, mv) {
    if (!isLegal(st, mv)) throw new Error('illegal move ' + JSON.stringify(mv));
    var seat = mv.seat;
    var act = { type: mv.type, seat: seat, turn: st.turn, clueCount: st.clues, earlyGame: st.earlyGame };
    if (mv.type === 'clue') {
      act.target = mv.target; act.clue = { kind: mv.clue.kind, value: mv.clue.value };
      act.touched = touches(st, mv.target, mv.clue);
      st.clues--;
    } else {
      var hand = st.hands[seat];
      var slot = hand.indexOf(mv.order);
      act.order = mv.order; act.slot = slot; act.id = st.cards[mv.order].id;
      hand.splice(slot, 1);
      if (mv.type === 'play') {
        if (isPlayable(st, act.id)) {
          st.stacks[idSuit(act.id)]++;
          act.success = true;
          if (idRank(act.id) === 5 && st.clues < 8) { st.clues++; act.gainedClue = true; }
        } else {
          act.success = false;
          st.strikes++;
          st.discard.push(mv.order);
        }
      } else {
        st.discard.push(mv.order);
        st.clues++;
        st.earlyGame = false;
      }
      if (st.deck.length) { act.drawn = st.deck.pop(); hand.unshift(act.drawn); if (!st.deck.length) act.lastCard = true; }
    }
    st.history.push(act);
    st.turn++;
    // end conditions
    if (st.strikes >= 3) { st.over = true; st.endReason = 'strikes'; }
    else if (score(st) === 25) { st.over = true; st.endReason = 'perfect'; }
    else if (score(st) === maxScore(st)) { st.over = true; st.endReason = 'max'; } // every card left is dead: nothing more to score
    else if (st.finalTurns >= 0) {
      st.finalTurns--;
      if (st.finalTurns <= 0) { st.over = true; st.endReason = 'deck'; }
    } else if (act.lastCard) st.finalTurns = st.nP;
    if (!st.over) st.cur = (st.cur + 1) % st.nP;
    return act;
  }

  // Does this seat still get a turn after the current one? (end game)
  function turnsLeftFor(st, seat) {
    if (st.over) return 0;
    var dist = (seat - st.cur + st.nP) % st.nP; // 0 = current mover
    if (st.finalTurns < 0) {
      // deck not empty: the current mover might draw the last card
      return Infinity;
    }
    return dist < st.finalTurns ? 1 : 0;
  }

  // Names as shown to the player: the human seat is "you".
  H.humanSeat = -1;
  H.nm = function (s) { return s === H.humanSeat ? 'you' : NAMES[s]; };
  H.Nm = function (s) { return s === H.humanSeat ? 'You' : NAMES[s]; };
  H.poss = function (s) { return s === H.humanSeat ? 'your' : NAMES[s] + "'s"; };
  H.Poss = function (s) { return s === H.humanSeat ? 'Your' : NAMES[s] + "'s"; };
  H.they = function (s) { return s === H.humanSeat ? 'you' : 'they'; };
  H.are = function (s) { return 'are'; };
  H.SUITS = SUITS; H.SUIT_NAMES = SUIT_NAMES; H.COPIES = COPIES; H.NAMES = NAMES;
  H.ID = ID; H.idSuit = idSuit; H.idRank = idRank; H.idStr = idStr; H.idName = idName; H.parseId = parseId;
  H.rng = rng; H.newGame = newGame; H.clone = clone; H.score = score; H.maxScore = maxScore; H.endText = endText; H.cardId = cardId;
  H.isPlayable = isPlayable; H.holderOf = holderOf; H.touches = touches; H.clueStr = clueStr;
  H.legalMoves = legalMoves; H.isLegal = isLegal; H.apply = apply; H.turnsLeftFor = turnsLeftFor;
  H.handSizeFor = handSizeFor;
})(globalThis.H);
