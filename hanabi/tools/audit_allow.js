// Verdicts for tools/audit_rejects.js groups: refused clues that played out
// cleanly two rounds forward, but whose refusal is CORRECT. Each entry says why.
// levels: [lowest, highest] table level; reason: matches the group's reason
// (card and player names are replaced by X and P); per100: ceiling per 100
// audited games (the audit adds 2 slack); skip: true = right by principle, so
// the audit does not even play it forward. A real bug is fixed, never listed here.
// Triage of 2026-12-21 (levels 1-5): every group below was checked on examples
// with `replay_export.js --selfplay --probe ... --playout`; in each one the clue
// breaks a convention and only plays out because of turn order or a lucky card.
module.exports = [
  { levels: [1, 10], reason: /^(Bad|Good) Touch: .*one of your own clued cards might be X too/, skip: true,
    why: 'the giver cannot see their own clued cards; if one is the same card, the clue is a Bad Touch (Good Touch Principle question 3). Playing out cleanly only means the giver was lucky.' },
  { levels: [1, 10], reason: /^the receiver would not write X on the focused card$/, per100: 60,
    why: 'the receiver reads a different card; it only works out when the misread card happens to wait (e.g. seed 5 turn 7 at level 1: a red 2 read as blue 2).' },
  { levels: [1, 10], reason: /^P would wrongly think P are (prompted|finessed)$/, per100: 40,
    why: 'a Wrong Prompt / Finesse on someone not meant; it works only when that card is playable anyway (e.g. level 2 seed 7 turn 2: Alice prompted on a g1 that plays).' },
  { levels: [1, 10], reason: /^P would not see that P must play X$/, per100: 70,
    why: 'the blind-player sees another explanation (often the receiver holds the same card on Finesse Position), so the finesse is ambiguous; it works only by turn order. Level 5 legal Ambiguous Finesses are accepted by the play-forward check in evalClue.' },
  { levels: [1, 10], reason: /^X cannot be made playable$/, per100: 30,
    why: 'no convention path: usually the Prompt would hit a different (leftmost) clued card first, e.g. level 1 seed 11 turn 25.' },
  { levels: [1, 10], reason: /^it would make someone write a wrong note$/, per100: 30,
    why: 'a note on some card would not hold the truth; harmless only within two rounds.' },
  { levels: [1, 10], reason: /^Unclear clue: /, per100: 60,
    why: 'not a Play, Save or Tempo Clue: the touched card only gets played later through other clues.' },
  { levels: [1, 10], reason: /^Bad Touch: X is about to be played from another hand$/, per100: 20,
    why: 'Good Touch: the touched copy becomes trash when the other copy plays.' },
  { levels: [2, 10], reason: /^Stomps on a Finesse/, per100: 30,
    why: 'Stomping on a Finesse (level 2): the card was going to be blind-played anyway, so the clue wastes the blind play.' },
  { levels: [1, 10], reason: /^(Minimum Clue Value|Tempo Clue)/, per100: 20,
    why: 'gets nothing new (or is a Tempo Clue when not forced); the play came from other clues.' },
  { levels: [4, 10], reason: /^Chop Move: none of the cards it moves needs saving$/, per100: 85, gap: true, human: true,
    why: 'same house rule as the next entry; with a sloppy human one game can repeat the same refused 5\'s Chop Move every turn (level 5 seed 12, turns 33-42: 7 of 12), so the ceiling is higher.' },
  { levels: [4, 10], reason: /^Chop Move: none of the cards it moves needs saving$/, per100: 60, gap: true,
    why: 'house rule, listed in Known gaps: the bots Chop Move only cards that need saving (5s, critical, unique 2s, playable). The guide also allows a Trash Chop Move to keep a one-away-from-playable card "if the game is going well".' },
  { levels: [5, 10], reason: /^a layer of this finesse (is X, which is clued elsewhere|might be one of your own clued cards)/, per100: 20,
    why: 'Good Touch: an outer layer would be blind-played while another copy is clued (or touched by this very clue), e.g. level 5 seed 4 turn 8: 2 to Cathy touches her b2 while Donald blind-plays his b2 as a layer.' },
  { levels: [5, 10], reason: /is still unwinding a Layered Finesse/, per100: 20,
    why: 'a new finesse on a player still unwinding a Layered Finesse mixes the queue and the layers up (self-play seed 428).' },
  { levels: [5, 10], reason: /^Bad Touch: X is about to be played from another hand \(a finesse is still waiting for it\)$/, per100: 12, human: true,
    why: 'Good Touch, as for a card a marked finesse will play. Only seen after a human clue that wrote a wrong note: level 5 seed 11 turn 3, Alice\'s 2 to Bob really is y2, but Bob (who cannot see it) reads r2 and waits for Cathy\'s r1, so he is right not to clue the other r1.' },
];
