// Level 3 (Basic Strategy) scenarios: https://hanabi.github.io/level-3 and its
// challenge questions (github.com/hanabi/hanabi.github.io, docs/level-3.mdx,
// docs/challenge-questions/level-3-*; CC BY-SA 4.0). Seats: 0 Alice, 1 Bob,
// 2 Cathy, 3 Donald. Slots count from 1. draws: the cards the next draws give.
module.exports = [
  // ---- challenge questions
  { id: 'l3-unexpected-discard', level: 3, conv: ['sarcastic'], source: 'question',
    pos: { stacks: 'r2 y0 g0 b2 p0', players: ['g4 r5 b3* y4', 'p4 y3*n g3*n r4', 'r3*n g5 b3*n y5', 'p2 g2 b4 r4'] },
    expect: { move: { type: 'discard', slot: 3 } },
    then: { seat: 0, type: 'discard', slot: 3, expect: {
      sarc: [{ seat: 2, slot: 1, id: 'b3' }, { seat: 2, slot: 3, id: 'b3' }, { seat: 1, slot: 2 }, { seat: 1, slot: 3 }] } } },
  { id: 'l3-playing-multiple-1s-i', level: 3, conv: ['onesOrder'], source: 'question',
    pos: { early: true, stacks: '', players: ['x x x x x', 'g4 >r1 b3 p4 >y1', 'x x x x x'] }, clue: { from: 0, to: 1, c: '1' },
    expect: { oneOrder: { seat: 1, slots: [5, 2] }, moveSeat: 1, move: { type: 'play', slot: 5 } },
    below: { moveSeat: 1, move: { type: 'play', slot: 2 } } },
  { id: 'l3-playing-multiple-1s-ii', level: 3, conv: ['onesOrder'], source: 'question',
    pos: { early: true, stacks: '', draws: 'y1 g1', players: ['x x x x x', 'r2 >y1 >p1 >b1 >r1', 'x x x x x'] }, clue: { from: 0, to: 1, c: '1' },
    expect: { oneOrder: { seat: 1, slots: [5, 4, 3, 2] }, moveSeat: 1, move: { type: 'play', slot: 5 } },
    then: { seat: 1, type: 'play', slot: 5, next: { clue: { from: 0, to: 1, c: 'r' }, expect: { note: [{ seat: 1, slot: 2, cands: 'r2' }] },
      next: { seat: 1, type: 'play', slot: 5, next: { clue: { from: 0, to: 1, c: '1' },
        expect: { oneOrder: { seat: 1, slots: [2, 1, 5] }, trash: [{ seat: 1, slot: 4 }], notTrash: [{ seat: 1, slot: 5 }], moveSeat: 1, move: { type: 'play', slot: 2 } } } } } } },
  { id: 'l3-playing-multiple-1s-iii', giver: 'bad', level: 3, conv: ['onesOrder', 'fixClue'], source: 'question',
    pos: { early: true, stacks: '', players: ['x x x x x', 'x x x x x', 'g4 r3 y1 y1 b4'] }, clue: { from: 0, to: 2, c: '1' },
    expect: { oneOrder: { seat: 2, slots: [4, 3] } },
    then: { clue: { from: 1, to: 2, c: '1' }, expect: { kind: 'fix', trash: [{ seat: 2, slot: 4 }], notTrash: [{ seat: 2, slot: 3 }], moveSeat: 2, move: { type: 'play', slot: 3 } } } },
  // ---- level page examples
  { id: 'l3-ones-chop-focus', level: 3, conv: ['onesOrder'], source: 'page example',
    pos: { stacks: 'r2 y0 g0 b2 p0', draws: 'y1', players: ['g1 p1 g4 y1 r4', 'x x x x x', 'x x x x x'], seat: 0 },
    then: { seat: 0, type: 'discard', slot: 5, next: { clue: { from: 1, to: 0, c: '1' },
      expect: { oneOrder: { seat: 0, slots: [5, 1, 3] }, trash: [{ seat: 0, slot: 2 }], moveSeat: 0, move: { type: 'play', slot: 5 } } } } },
  { id: 'l3-fix-clue-fill-in', level: 3, conv: ['fixClue'], source: 'page example',
    pos: { stacks: 'r0 y0 g0 b0 p4', players: ['x x x x x', 'x x p3*c{p5} x x', 'x x x x x'] }, clue: { from: 0, to: 1, c: '3' },
    expect: { kind: 'fix', trash: [{ seat: 1, slot: 3 }] } },
  { id: 'l3-fix-clue-touches-more', level: 3, conv: ['fixClue'], source: 'page example',
    pos: { stacks: 'r1 y1 g0 b1 p1', players: ['x x x x x', '>b3 x x >b1*n{g1} x', 'r4 y4 p4 r3 y3'] }, clue: { from: 0, to: 1, c: 'b' },
    expect: { kind: 'fix', trash: [{ seat: 1, slot: 4 }], note: [{ seat: 1, slot: 1, cands: 'b2,b3,b4,b5' }], reactions: [] } },
  { id: 'l3-fix-clue-no-info', level: 3, conv: ['fixClue'], source: 'page example',
    pos: { early: true, stacks: '', draws: 'r4 y4', players: ['x x x x x', 'g4 b4 >y1 >b1 >r1', 'x x x x x'] }, clue: { from: 0, to: 1, c: '1' },
    then: { seat: 1, type: 'play', slot: 5, next: { seat: 1, type: 'play', slot: 5, next: { clue: { from: 0, to: 1, c: '1' },
      expect: { kind: 'fix', trash: [{ seat: 1, slot: 5 }] } } } } },
  { id: 'l3-information-lock', level: 3, conv: ['infoLock'], source: 'page example',
    pos: { stacks: 'r1', players: ['x x x x', 'g4 r2*n y4 b4', 'p4 g3 r3*n y3', 'b3 >r4 g2 p3'] }, clue: { from: 0, to: 3, c: 'r' },
    expect: { note: [{ seat: 3, slot: 2, cands: 'r4' }] } },
  { id: 'l3-sarcastic-discard', giver: 'bad', level: 3, conv: ['sarcastic'], source: 'page example',
    pos: { stacks: 'r2', players: ['r3*n x x x x', '>r3 x x x x', 'b4 p4 g4 y4 b3'] }, clue: { from: 0, to: 1, c: '3' },
    then: { seat: 1, type: 'discard', slot: 1, expect: { note: [{ seat: 0, slot: 1, cands: 'r3' }], sarc: [{ seat: 0, slot: 1, id: 'r3' }] } } },
  // ---- regressions (found by tools/audit_rejects.js --human, 2026-12-21)
  // A human's bad clue left Cathy's yellow 1 noted as y3/y4. A 1 clue that fills it in as a
  // playable yellow 1 corrects the note; it is not a Fix Clue that makes it trash.
  // (Check that should have caught it: the giver side refused the clue as a Fix Clue on a good card.)
  { id: 'l3-regression-lie-filled-in-playable', level: 3, conv: ['fixClue'], source: 'regression',
    pos: { stacks: 'r1', players: ['x x x x', 'x x x x', '>p1 g3 b2 >y1*c{y3,y4}', 'x x x x'] }, clue: { from: 0, to: 2, c: '1' },
    expect: { notTrash: [{ seat: 2, slot: 4 }], note: [{ seat: 2, slot: 4, cands: 'y1' }] } },
  // ---- regressions (Patrick's game, deal 35209936 turn 47, 2026-12-22): a clue on a card its holder
  // can prove is good was read as a Fix Clue, and the holder threw the good card away.
  // (No check could have caught this position: the audit only looks at refused clues that play out
  // well, and self-play skipped cards written off as trash. Now `provenGood` in tools/selfplay.js checks those
  // too, and tools/test_human.js fails on them.)
  // The game's position: Cathy's red card is noted r3 and r3 is next. A 3 clue just fills it in: play it.
  { id: 'l3-regression-fill-in-known-playable', level: 3, conv: ['fixClue'], source: 'regression',
    giver: { skip: 'a Tempo Clue on a card that already plays: only fine when forced to clue (graded in tools/exports)' },
    pos: { stacks: 'r2 y5 g5 b0 p1', discarded: 'r3', players: ['p5*n p4 p2*n b2*n', 'r1 g3 y4 r5*n', 'g2 r2 >r3*c{r3} y1', 'p1 b5*n b4*c r4*n'] }, clue: { from: 0, to: 2, c: '3' },
    expect: { kind: 'play', notTrash: [{ seat: 2, slot: 3 }], note: [{ seat: 2, slot: 3, cands: 'r3' }], moveSeat: 2, move: { type: 'play', slot: 3 } } },
  // Clued again once it is fully known: still a good card, so still not a Fix Clue.
  { id: 'l3-regression-known-card-reclued', level: 3, conv: ['fixClue'], source: 'regression',
    giver: { skip: 'a clue on a card that already plays: only fine when forced to clue' },
    pos: { stacks: 'r2', discarded: 'r3', players: ['x x x x', 'x x x x', 'g2 b2 >r3*{r3} y1', 'x x x x'] }, clue: { from: 0, to: 2, c: 'r' },
    expect: { notTrash: [{ seat: 2, slot: 3 }], moveSeat: 2, move: { type: 'play', slot: 3 } } },
  // The other side: only the colour is known and the clue repeats it, so it says nothing new: a Fix Clue.
  { id: 'l3-regression-reclue-no-info-still-fix', level: 3, conv: ['fixClue'], source: 'regression', giver: 'bad',
    pos: { stacks: 'r2', players: ['x x x x', 'x x x x', 'g2 b2 >r3*c{r3} y1', 'x x x x'] }, clue: { from: 0, to: 2, c: 'r' },
    expect: { kind: 'fix', trash: [{ seat: 2, slot: 3 }] } },
  // (The sloppy-human audit catches this one with 40 games: level 5 seed 21 turn 8; its 12-game run missed it.)
  // A card wrongly noted r3 is filled in as r4: a Fix Clue (it was about to misplay), but the r4 is good, so it is kept.
  { id: 'l3-regression-fix-clue-keeps-good-card', level: 3, conv: ['fixClue'], source: 'regression',
    pos: { stacks: 'r2', players: ['x x x x', 'x x x x', 'g2 b2 >r4*c{r3} y1', 'x x x x'] }, clue: { from: 0, to: 2, c: '4' },
    expect: { kind: 'fix', notTrash: [{ seat: 2, slot: 3 }], note: [{ seat: 2, slot: 3, cands: 'r4' }] } },
  // ---- regression (Patrick's game, deal 228017609 turn 53, 2026-12-22): with the deck empty Bob spent his
  // last turn on a Sarcastic Discard instead of playing his known yellow 4, and the point was lost.
  // (His y1 was noted y5 after a bad clue, and Alice holds the real y5.)
  // (No check could have caught it: bots almost never clue a card twice, so self-play never reached it.)
  { id: 'l3-regression-last-turn-play-not-sarcastic', level: 3, conv: ['sarcastic'], source: 'regression',
    pos: { stacks: 'r5 y3 g5 b5 p5', finalTurns: 3, players: ['r1 y1*c{y5} y4*{y4} b1', 'g1 g2 r3 b2', 'r1 y2 p2 b1', 'g1 b3 y5*n{y5} p1'] },
    expect: { move: { type: 'play', slot: 3 } } },
  // The other side: the same hand with cards left in the deck still passes the yellow 5 on.
  { id: 'l3-regression-sarcastic-with-deck-left', level: 3, conv: ['sarcastic'], source: 'regression',
    pos: { stacks: 'r5 y3 g5 b5 p5', players: ['r1 y1*c{y5} y4*{y4} b1', 'g1 g2 r3 b2', 'r1 y2 p2 b1', 'g1 b3 y5*n{y5} p1'] },
    expect: { move: { type: 'discard', slot: 2 } } }
];
