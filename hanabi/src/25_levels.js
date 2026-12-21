// ---------------------------------------------------------------------------
// 25_levels.js: the table level and the convention registry.
// The H-Group learning path (https://hanabi.github.io/learning-path) is
// cumulative: at table level N every convention of levels 1..N is on and
// nothing above N is used or read. Engine code asks H.on(st, id), never
// st.level directly, so every convention knows its level and guide link.
// kind: 'conv' = a convention the bots give and read (needs scenarios),
//       'strategy' = judgment, used as a policy weight,
//       'review' = only used to grade the human's moves.
// ---------------------------------------------------------------------------
(function (H) {
  'use strict';
  var SITE = 'https://hanabi.github.io/';
  var B = SITE + 'beginner/';
  var MAX_LEVEL = 5; // highest level that is built and selectable

  var LEVEL_NAMES = ['', 'Beginner', 'Basic Moves', 'Basic Strategy', 'Chop Moves', 'Intermediate Finesses',
    'Tempo Clues', 'Last Resorts', 'End-Game', 'Stalling', 'Special Discards'];

  function L(n, frag) { return SITE + 'level-' + n + (frag ? '#' + frag : ''); }

  var REG = [
    // ---- level 1: the beginner's guide (what the game did before levels existed)
    { id: 'chop', level: 1, kind: 'conv', name: 'Chop', link: B + 'chop', use: /rule:discard$/, floor: 3000 },
    { id: 'playClue', level: 1, kind: 'conv', name: 'Play Clue', link: B + 'play-clues', use: /clue:Play Clue$/, floor: 3000 },
    { id: 'delayedPlay', level: 1, kind: 'conv', name: 'Delayed Play Clue', link: B + 'delayed-play-clues', use: /clue:Delayed Play Clue$/, floor: 300 },
    { id: 'fiveSave', level: 1, kind: 'conv', name: '5 Save', link: B + '5-save', use: /clue:5 Save$/, floor: 400 },
    { id: 'twoSave', level: 1, kind: 'conv', name: '2 Save', link: B + '2-save', use: /clue:2 Save$/, floor: 200 },
    { id: 'criticalSave', level: 1, kind: 'conv', name: 'Critical Save', link: B + 'critical-save', use: /clue:Critical Save$/, floor: 250 },
    { id: 'focus', level: 1, kind: 'conv', name: 'Single Card Focus', link: B + 'single-card-focus', noFloor: 'a principle every clue uses; measured through the clue kinds' },
    { id: 'goodTouch', level: 1, kind: 'conv', name: 'Good Touch Principle', link: B + 'good-touch-principle', noFloor: 'a principle every clue uses; the audit and soundness checks cover it' },
    { id: 'mcvp', level: 1, kind: 'conv', name: 'Minimum Clue Value', link: B + 'minimum-clue-value-principle', noFloor: 'a principle every clue uses' },
    { id: 'earlyGame', level: 1, kind: 'conv', name: 'Early Game', link: B + 'early-game', noFloor: 'a phase, not a move; self-play checks no Early Game discards' },
    { id: 'prompt', level: 1, kind: 'conv', name: 'Prompt', link: B + 'prompt', use: /rule:prompt$/, floor: 600 },
    { id: 'finesse', level: 1, kind: 'conv', name: 'Finesse', link: B + 'finesse', use: /rule:finesse$/, floor: 150 },
    { id: 'chopCheck', level: 1, kind: 'strategy', name: 'Other General Strategy', link: B + 'other-general-strategy' },
    // ---- level 2: Basic Moves
    { id: 'fiveStall', level: 2, kind: 'conv', name: '5 Stall', link: L(2, 'the-5-stall-cluing-off-chop-5s'), use: /clue:5 Stall$/, floor: 150,
      blurb: 'In the Early Game, a number 5 clue to 5s off the chop is a stall, not a Play Clue.' },
    { id: 'multiPrompt', level: 2, kind: 'conv', name: 'Double Prompt', link: L(2, 'the-double-prompt--triple-prompt--quadruple-prompt'), use: /clue:(Double|Triple|Quadruple) Prompt$/, floor: 40,
      blurb: 'One clue can prompt two or more clued cards in a row.' },
    { id: 'multiFinesse', level: 2, kind: 'conv', name: 'Double Finesse', link: L(2, 'the-double-finesse--triple-finesse--quadruple-finesse'), use: /clue:(Double|Triple|Quadruple) Finesse$/, floor: 10,
      blurb: 'A clue to a two-away card can make two blind plays, from two players or one.' },
    { id: 'promptFinesse', level: 2, kind: 'conv', name: 'Prompt + Finesse', link: L(2, 'the-prompt--finesse'), use: /clue:Prompt \+ Finesse$/, floor: 8,
      blurb: 'One player plays a prompted card, then blind-plays the next card in the chain.' },
    { id: 'reverseFinesse', level: 2, kind: 'conv', name: 'Reverse Finesse', link: L(2, 'the-reverse-finesse'), use: /clue:Reverse Finesse$/, floor: 250,
      blurb: 'The blind-play can come from a player after the clue receiver, so the receiver waits a round.' },
    { id: 'selfFinesse', level: 2, kind: 'conv', name: 'Self-Finesse', link: L(2, 'the-self-finesse'), use: /clue:Self-Finesse$/, floor: 70,
      blurb: 'When nothing else explains a Play Clue, the receiver blind-plays their own Finesse Position.' },
    { id: 'afterStrike', level: 2, kind: 'conv', name: 'What to Do After a Strike', link: L(2, 'what-to-do-after-a-strike'), noFloor: 'only after a misplay, which the bots almost never make',
      blurb: 'After a misplay, notes written since the mistaken clue are wiped.' },
    { id: 'wrongPrompt', level: 2, kind: 'conv', name: 'The Wrong Prompt', link: L(2, 'the-wrong-prompt'), noFloor: 'only after a Wrong Prompt mistake, which the bots never make',
      blurb: 'A prompted card that misplays means the Finesse Position card was the real target.' },
    { id: 'stomp', level: 2, kind: 'review', name: 'Stomping on a Finesse', link: L(2, 'stomping-on-a-finesse'),
      blurb: 'Never clue a card that is about to be blind-played.' },
    { id: 'oneAway', level: 2, kind: 'strategy', name: 'Trash and One-Away Cards', link: L(2, 'one-away-from-playable-cards'),
      blurb: 'Keep one-away-from-playable cards as long as you can.' },
    // ---- level 3: Basic Strategy
    { id: 'onesOrder', level: 3, kind: 'conv', name: 'Playing Multiple 1s', link: L(3, 'playing-multiple-1s'), use: /info:onesMulti$/, floor: 30,
      blurb: 'Starting-hand 1s play oldest first; fresh 1s go before them; a 1 on chop goes first of all.' },
    { id: 'fixClue', level: 3, kind: 'conv', name: 'Fix Clue', link: L(3, 'the-fix-clue'), use: /clue:Fix Clue$/, floor: 8,
      blurb: 'A clue that reveals a clued card is bad (or re-touches a card about to play) means "do not play that card".' },
    { id: 'sarcastic', level: 3, kind: 'conv', name: 'Sarcastic Discard', link: L(3, 'the-sarcastic-discard-sd'), noFloor: 'needs a card clued twice, which the bots avoid (about 1 per 50 games at level 3)',
      blurb: 'Discarding a known, still-useful clued card says another player has that card clued.' },
    { id: 'infoLock', level: 3, kind: 'conv', name: 'Information Lock', link: L(3, 'information-lock-principle'), noFloor: 'a reading rule with no move of its own',
      blurb: 'A note can only narrow, and promised in-between cards lock in too.' },
    { id: 'misplayCost', level: 3, kind: 'strategy', name: 'Misplay Cost Principle', link: L(3, 'misplay-cost-principle'),
      blurb: 'Spending one clue to stop one misplay is worth it.' },
    { id: 'efficiency', level: 3, kind: 'strategy', name: 'Efficiency', link: L(3, 'efficiency'),
      blurb: 'Prefer clues that get more cards: every new useful card touched counts.' },
    // ---- level 4: Chop Moves
    { id: 'chopMove', level: 4, kind: 'conv', name: 'Chop Moves', link: L(4, 'chop-moves'), use: /info:chopMove$/, floor: 200,
      blurb: 'A Chop Moved card counts as invisibly clued: it is never discarded, and the chop moves to the next unclued card.' },
    { id: 'trashChopMove', level: 4, kind: 'conv', name: 'Trash Chop Move', link: L(4, 'the-trash-chop-move-tcm'), use: /clue:Trash Chop Move$/, floor: 120,
      blurb: 'A clue that touches only known trash Chop Moves every unclued card to the right of the rightmost trash.' },
    { id: 'fiveChopMove', level: 4, kind: 'conv', name: "5's Chop Move", link: L(4, 'the-5s-chop-move-5cm'), use: /clue:5's Chop Move$/, floor: 80,
      blurb: 'Outside a 5 Stall, a number 5 clue to a 5 one away from chop Chop Moves the chop.' },
    { id: 'orderChopMove', level: 4, kind: 'conv', name: 'Order Chop Move', link: L(4, 'the-order-chop-move-ocm'), use: /info:orderChopMove$/, floor: 12,
      blurb: 'Playing 1s out of order: skipping one 1 Chop Moves the next player, two the player after, and so on.' },
    { id: 'cmNewClues', level: 4, kind: 'conv', name: 'Chop Moves and New Clues', link: L(4, 'chop-moves--new-clues'), use: /info:cmFocus$/, floor: 100,
      blurb: 'A Chop Moved card counts as an old card for focus, unless it is the only new card a clue touches.' },
    { id: 'cmPrompts', level: 4, kind: 'conv', name: 'Chop Moves and Prompts', link: L(4, 'chop-moves--prompts'), noFloor: 'a reading rule with no move of its own',
      blurb: 'Chop Moved cards are never prompted and are skipped when finding the Finesse Position.' },
    { id: 'cmUndo', level: 4, kind: 'conv', name: 'Critical Discard after a Chop Move', link: L(4, 'critical-discards-after-a-chop-move-mistake'), noFloor: 'needs a critical discard right after a Chop Move (about 1 per 300 games)',
      blurb: 'Discarding a critical card right after a Chop Move undoes that Chop Move.' },
    // ---- level 5: Intermediate Finesses
    { id: 'hiddenFinesse', level: 5, kind: 'conv', name: 'Hidden Finesse', link: L(5, 'the-hidden-finesse'), use: /clue:Hidden Finesse$/, floor: 10,
      blurb: 'A prompted card that plays as a different card means the real card is on that Finesse Position.' },
    { id: 'layeredFinesse', level: 5, kind: 'conv', name: 'Layered Finesse', link: L(5, 'the-layered-finesse'), gap: 'the AIs never START a Layered Finesse (they read and accept them). Letting them gave 4 unexplained strikes per 1000 games (PR #114).',
      blurb: 'A finessed player who blind-plays a different playable card keeps blind-playing until the promised card comes.' },
    { id: 'clandestineFinesse', level: 5, kind: 'conv', name: 'Clandestine Finesse', link: L(5, 'the-clandestine-finesse'), noFloor: 'given only by chance inside other finesses; not counted separately',
      blurb: 'A layer can match the clue: the receiver waits to see if the blind-player keeps going.' },
    { id: 'queuedFinesse', level: 5, kind: 'conv', name: 'Queued Finesse', link: L(5, 'the-queued-finesse'), noFloor: 'arises by chance when one player is finessed twice; not counted separately',
      blurb: 'A player finessed twice blind-plays into the finesses in the order they were given.' },
    { id: 'ambiguousFinesse', level: 5, kind: 'conv', name: 'Ambiguous Finesse', link: L(5, 'the-ambiguous-finesse'), use: /clue:Ambiguous Finesse$/, floor: 30,
      blurb: 'If the player expected to blind-play does not, the next player with the card blind-plays it.' },
    { id: 'urgency', level: 5, kind: 'conv', name: 'Urgency Principle', link: L(5, 'urgency-principle-playing-into-finesses-as-soon-as-possible'), noFloor: 'a reading rule; fires about 1 per 50 games at level 5',
      blurb: 'Blind-play into a finesse as soon as possible: a player who does not was never finessed.' },
    { id: 'schrodinger', level: 5, kind: 'strategy', name: "Schrodinger's Cat Principle", link: L(5, 'schrödingers-cat-principle'),
      blurb: 'A card with several possible readings is treated as all of them until it plays.' },
    { id: 'layeredDupe', level: 5, kind: 'strategy', name: 'Layered Finesse Dupe Clue', link: L(5, 'the-layered-finesse-dupe-clue'),
      blurb: 'Not built: the bots never give it, and a duplicated card is just played.' },
    { id: 'tempoClue', level: 6, kind: 'conv', name: 'Tempo Clues', link: L(6) },
    { id: 'screamDiscard', level: 7, kind: 'conv', name: 'Scream, Shout and Generation Discards', link: L(7) },
    { id: 'endGame', level: 8, kind: 'conv', name: 'End-Game moves', link: L(8) },
    { id: 'stallTable', level: 9, kind: 'conv', name: 'Stalling', link: L(9) },
    { id: 'gentlemans', level: 10, kind: 'conv', name: 'Special Discards', link: L(10) }
  ];
  var BY = {};
  REG.forEach(function (c) { BY[c.id] = c; });

  function levelOf(st) { return (st && st.level) || 1; }
  // Is a convention on at this table level?
  function on(st, id) {
    var c = BY[id];
    if (!c) throw new Error('unknown convention ' + id);
    return levelOf(st) >= c.level;
  }
  function newAt(level) { return REG.filter(function (c) { return c.level === level; }); }
  function clampLevel(n) { n = Math.round(+n || 1); return Math.max(1, Math.min(MAX_LEVEL, n)); }

  H.LEVELS = { REG: REG, BY: BY, NAMES: LEVEL_NAMES, MAX: MAX_LEVEL, SITE: SITE, link: L };
  H.on = on; H.levelOf = levelOf; H.newAt = newAt; H.clampLevel = clampLevel;
  H.conv = function (id) { return BY[id]; };
})(globalThis.H);
