// Builds a game position from a compact description (used by the guide scenarios).
// Card tokens, left = slot 1:
//   r3      a known red 3, unclued          x     an unknown filler card
//   r / 3   some red card / some 3 (filler)  >tok  this card is touched by the scenario's clue
//   tok*    clued; '*c' colour only, '*n' number only, default: what the token names
//   tok{r3,b3}  the holder's note           tok!  finessed
//   tok-rg      negative information: not red, not green (also -34 for ranks)
//   tok^        Chop Moved (level 4)          tok+  drawn during the game (not a starting-hand card)
const H = require('./load.js');

function parseStacks(s) {
  const st = [0, 0, 0, 0, 0];
  if (s) s.trim().split(/\s+/).forEach(t => { st[H.SUITS.indexOf(t[0])] = +t.slice(1); });
  return st;
}
const RE = /^(>?)(x|[rygbp][1-5]?|[1-5])(\*([cn])?)?(\{([^}]*)\})?(-([rygbp1-5]+))?(!)?(\^)?(\+)?$/;

function build(spec) {
  const nP = spec.players.length;
  const stacks = parseStacks(spec.stacks);
  const pool = new Array(25).fill(0);
  for (let i = 0; i < 25; i++) pool[i] = H.COPIES[H.idRank(i)];
  for (let s = 0; s < 5; s++) for (let r = 1; r <= stacks[s]; r++) pool[H.ID(s, r)]--;
  const discards = spec.discarded ? spec.discarded.trim().split(/\s+/).map(H.parseId) : [];
  discards.forEach(i => pool[i]--);
  const clue = spec.clue ? parseClue(spec.clue.c) : null;
  const toks = spec.players.map(p => p.trim().split(/\s+/).map(t => {
    const m = RE.exec(t);
    if (!m) throw new Error('bad token ' + t);
    const core = m[2];
    const tok = { raw: t, touch: !!m[1], core, clued: !!m[3], how: m[4] || '', note: m[6], neg: m[8] || '', fin: !!m[9], cm: !!m[10], fresh: !!m[11] };
    if (/^[rygbp][1-5]$/.test(core)) tok.id = H.parseId(core);
    else if (/^[rygbp]$/.test(core)) tok.suit = H.SUITS.indexOf(core);
    else if (/^[1-5]$/.test(core)) tok.rank = +core;
    return tok;
  }));
  // pin: [{seat, slot, cands}] (the scenario's expected notes): a filler there is one of those cards
  (spec.pin || []).forEach(n => { const t = toks[n.seat] && toks[n.seat][n.slot - 1]; if (t && t.id == null) t.allow = n.cands.split(',').map(x => H.parseId(x.trim())); });
  const draws = spec.draws ? spec.draws.trim().split(/\s+/).map(H.parseId) : [];
  draws.forEach(i => { pool[i]--; if (pool[i] < 0) throw new Error('draws: too many ' + H.idStr(i)); });
  toks.forEach(h => h.forEach(t => { if (t.id != null) { pool[t.id]--; if (pool[t.id] < 0) throw new Error('too many ' + t.raw); } }));
  const trash = i => H.idRank(i) <= stacks[H.idSuit(i)];
  let pick = function (t, seat) {
    let best = -1, bestScore = 1e9;
    for (let i = 0; i < 25; i++) {
      if (pool[i] <= 0) continue;
      if (t.allow && t.allow.indexOf(i) < 0) continue;
      if (t.suit != null && H.idSuit(i) !== t.suit) continue;
      if (t.rank != null && H.idRank(i) !== t.rank) continue;
      if (clue && spec.clue.to === seat) {
        const hit = clue.kind === 'colour' ? H.idSuit(i) === clue.value : H.idRank(i) === clue.value;
        if (hit !== t.touch) continue;
      }
      const r = H.idRank(i);
      let sc = trash(i) ? 0 : 100 + (r === 5 ? 60 : r === 2 ? 40 : r === 1 ? 30 : 0) + (H.idRank(i) === stacks[H.idSuit(i)] + 1 ? 50 : 0) - r;
      // A card the scenario's clue touches is a real card the giver chose to touch:
      // useful, not a duplicate of another clued card, nearest the stack first.
      // (Untouched fillers stay harmless trash.) Keeps the giver side checkable.
      if (t.touch || t.clued) sc = (trash(i) ? 1000 : 0) + (usedTouch.has(i) ? 500 : 0) + (r - stacks[H.idSuit(i)]) * 10 + r;
      if (spec.avoid && spec.avoid.indexOf(H.idStr(i)) >= 0) sc += 1000;
      if (sc < bestScore) { bestScore = sc; best = i; }
    }
    if (best < 0) throw new Error('no filler for ' + t.raw);
    pool[best]--;
    return best;
  }
  const usedTouch = new Set();
  toks.forEach(h => h.forEach(t => { if (t.id != null && (t.touch || t.clued)) usedTouch.add(t.id); }));
  const pick0 = pick;
  pick = (t, seat) => { const id = pick0(t, seat); if (t.touch || t.clued) usedTouch.add(id); return id; };
  // constrained fillers first
  toks.forEach((h, seat) => h.forEach(t => { if (t.id == null && t.allow) t.id = pick(t, seat); }));
  toks.forEach((h, seat) => h.forEach(t => { if (t.id == null && (t.suit != null || t.rank != null)) t.id = pick(t, seat); }));
  toks.forEach((h, seat) => h.forEach(t => { if (t.id == null) t.id = pick(t, seat); }));
  // cards
  const cards = [];
  const add = id => { const c = { suit: H.idSuit(id), rank: H.idRank(id), id, order: cards.length }; cards.push(c); return c.order; };
  const hands = toks.map(h => h.map(t => add(t.id)));
  const discard = discards.map(add);
  for (let s = 0; s < 5; s++) for (let r = 1; r <= stacks[s]; r++) add(H.ID(s, r));
  const deck = [];
  for (let i = 0; i < 25; i++) for (let k = 0; k < pool[i]; k++) deck.push(add(i));
  // draws: ids the next draws give, in order (reserved before the fillers)
  draws.slice().reverse().forEach(id => deck.push(add(id)));
  const st = {
    nP, handSize: Math.max(...hands.map(h => h.length)), seed: 0, cards, deck, hands, stacks, discard,
    clues: spec.clues != null ? spec.clues : 4, strikes: 0, turn: 20, cur: spec.seat != null ? spec.seat : (spec.clue ? spec.clue.from : 0),
    finalTurns: -1, over: false, endReason: '', earlyGame: !!spec.early, history: [], startSeat: 0,
    level: spec.level || 1
  };
  // end game: finalTurns = turns left once the deck is empty (the rest of the deck is set aside)
  if (spec.finalTurns != null) { st.deck = []; st.finalTurns = spec.finalTurns; }
  const K = H.newKnowledge(st);
  toks.forEach((h, seat) => h.forEach((t, i) => {
    const n = K.notes[hands[seat][i]];
    if (t.clued) {
      n.clued = true;
      const c = cards[hands[seat][i]];
      const colour = t.how === 'c' || (t.how === '' && (t.suit != null || t.core.length === 2));
      const number = t.how === 'n' || (t.how === '' && (t.rank != null || t.core.length === 2));
      if (colour) n.ps = 1 << c.suit;
      if (number) n.pr = 1 << (c.rank - 1);
      n.cands = H.explicit(n) & ~H.trashMask(st);
      if (!n.cands) n.cands = H.explicit(n);
    }
    for (const ch of t.neg) {
      if (/[1-5]/.test(ch)) n.pr &= ~(1 << (+ch - 1)); else n.ps &= ~(1 << H.SUITS.indexOf(ch));
      n.cands &= H.explicit(n);
    }
    if (t.note) n.cands = t.note.split(',').map(x => 1 << H.parseId(x.trim())).reduce((a, b) => a | b, 0);
    if (t.fin) { n.finessed = true; n.cands = 1 << t.id; }
    if (t.cm) { n.cm = true; n.cmTurn = 0; }
    if (t.fresh) { n.start = false; n.born = 0; }
  }));
  return { st, K };
}

function parseClue(c) {
  c = String(c);
  if (/^[1-5]$/.test(c)) return { kind: 'rank', value: +c };
  return { kind: 'colour', value: H.SUITS.indexOf(c[0]) };
}
function clueKey(target, clue) { return target + ':' + (clue.kind === 'rank' ? clue.value : H.SUITS[clue.value]); }

module.exports = { build, parseClue, clueKey, H };
