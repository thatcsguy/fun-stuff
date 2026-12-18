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
  var MAX_LEVEL = 2; // highest level that is built and selectable

  var LEVEL_NAMES = ['', 'Beginner', 'Basic Moves', 'Basic Strategy', 'Chop Moves', 'Intermediate Finesses',
    'Tempo Clues', 'Last Resorts', 'End-Game', 'Stalling', 'Special Discards'];

  function L(n, frag) { return SITE + 'level-' + n + (frag ? '#' + frag : ''); }

  var REG = [
    // ---- level 1: the beginner's guide (what the game did before levels existed)
    { id: 'chop', level: 1, kind: 'conv', name: 'Chop', link: B + 'chop' },
    { id: 'playClue', level: 1, kind: 'conv', name: 'Play Clue', link: B + 'play-clues' },
    { id: 'delayedPlay', level: 1, kind: 'conv', name: 'Delayed Play Clue', link: B + 'delayed-play-clues' },
    { id: 'fiveSave', level: 1, kind: 'conv', name: '5 Save', link: B + '5-save' },
    { id: 'twoSave', level: 1, kind: 'conv', name: '2 Save', link: B + '2-save' },
    { id: 'criticalSave', level: 1, kind: 'conv', name: 'Critical Save', link: B + 'critical-save' },
    { id: 'focus', level: 1, kind: 'conv', name: 'Single Card Focus', link: B + 'single-card-focus' },
    { id: 'goodTouch', level: 1, kind: 'conv', name: 'Good Touch Principle', link: B + 'good-touch-principle' },
    { id: 'mcvp', level: 1, kind: 'conv', name: 'Minimum Clue Value', link: B + 'minimum-clue-value-principle' },
    { id: 'earlyGame', level: 1, kind: 'conv', name: 'Early Game', link: B + 'early-game' },
    { id: 'prompt', level: 1, kind: 'conv', name: 'Prompt', link: B + 'prompt' },
    { id: 'finesse', level: 1, kind: 'conv', name: 'Finesse', link: B + 'finesse' },
    { id: 'chopCheck', level: 1, kind: 'strategy', name: 'Other General Strategy', link: B + 'other-general-strategy' },
    // ---- level 2: Basic Moves
    { id: 'fiveStall', level: 2, kind: 'conv', name: '5 Stall', link: L(2, 'the-5-stall-cluing-off-chop-5s'),
      blurb: 'In the Early Game, a number 5 clue to 5s off the chop is a stall, not a Play Clue.' },
    { id: 'multiPrompt', level: 2, kind: 'conv', name: 'Double Prompt', link: L(2, 'the-double-prompt--triple-prompt--quadruple-prompt'),
      blurb: 'One clue can prompt two or more clued cards in a row.' },
    { id: 'multiFinesse', level: 2, kind: 'conv', name: 'Double Finesse', link: L(2, 'the-double-finesse--triple-finesse--quadruple-finesse'),
      blurb: 'A clue to a two-away card can make two blind plays, from two players or one.' },
    { id: 'promptFinesse', level: 2, kind: 'conv', name: 'Prompt + Finesse', link: L(2, 'the-prompt--finesse'),
      blurb: 'One player plays a prompted card, then blind-plays the next card in the chain.' },
    { id: 'reverseFinesse', level: 2, kind: 'conv', name: 'Reverse Finesse', link: L(2, 'the-reverse-finesse'),
      blurb: 'The blind-play can come from a player after the clue receiver, so the receiver waits a round.' },
    { id: 'selfFinesse', level: 2, kind: 'conv', name: 'Self-Finesse', link: L(2, 'the-self-finesse'),
      blurb: 'When nothing else explains a Play Clue, the receiver blind-plays their own Finesse Position.' },
    { id: 'afterStrike', level: 2, kind: 'conv', name: 'What to Do After a Strike', link: L(2, 'what-to-do-after-a-strike'),
      blurb: 'After a misplay, notes written since the mistaken clue are wiped.' },
    { id: 'wrongPrompt', level: 2, kind: 'conv', name: 'The Wrong Prompt', link: L(2, 'the-wrong-prompt'),
      blurb: 'A prompted card that misplays means the Finesse Position card was the real target.' },
    { id: 'stomp', level: 2, kind: 'review', name: 'Stomping on a Finesse', link: L(2, 'stomping-on-a-finesse'),
      blurb: 'Never clue a card that is about to be blind-played.' },
    { id: 'oneAway', level: 2, kind: 'strategy', name: 'Trash and One-Away Cards', link: L(2, 'one-away-from-playable-cards'),
      blurb: 'Keep one-away-from-playable cards as long as you can.' },
    // ---- level 3: Basic Strategy
    { id: 'onesOrder', level: 3, kind: 'conv', name: 'Playing Multiple 1s', link: L(3, 'playing-multiple-1s'),
      blurb: 'Starting-hand 1s play oldest first; fresh 1s go before them; a 1 on chop goes first of all.' },
    { id: 'fixClue', level: 3, kind: 'conv', name: 'Fix Clue', link: L(3, 'the-fix-clue'),
      blurb: 'A clue that reveals a clued card is bad (or re-touches a card about to play) means "do not play that card".' },
    { id: 'sarcastic', level: 3, kind: 'conv', name: 'Sarcastic Discard', link: L(3, 'the-sarcastic-discard-sd'),
      blurb: 'Discarding a known, still-useful clued card says another player has that card clued.' },
    { id: 'infoLock', level: 3, kind: 'conv', name: 'Information Lock', link: L(3, 'information-lock-principle'),
      blurb: 'A note can only narrow, and promised in-between cards lock in too.' },
    { id: 'misplayCost', level: 3, kind: 'strategy', name: 'Misplay Cost Principle', link: L(3, 'misplay-cost-principle'),
      blurb: 'Spending one clue to stop one misplay is worth it.' },
    { id: 'efficiency', level: 3, kind: 'strategy', name: 'Efficiency', link: L(3, 'efficiency'),
      blurb: 'Prefer clues that get more cards: every new useful card touched counts.' },
    // ---- levels 4 to 10: listed for the picker, not built yet
    { id: 'chopMoves', level: 4, kind: 'conv', name: 'Chop Moves', link: L(4) },
    { id: 'interFinesse', level: 5, kind: 'conv', name: 'Hidden and Layered Finesses', link: L(5) },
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
