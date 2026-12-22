#!/usr/bin/env node
// replay_export.js: run the engine on a game Patrick pasted ("Copy game for Claude").
// No setup: plain Node, loads src/10-60 like the other tools.
//
// Input (any one):
//   node tools/replay_export.js export.txt            the pasted export saved to a file
//   pbpaste | node tools/replay_export.js -            the export on stdin
//   node tools/replay_export.js --seed 329181181 --level 4 --start 0 --moves "c21 c35 p6 ..."
// The replay line at the end of every export ("To replay exactly: seed .., start .., level .., moves "..."")
// is all it needs; the human seat is read from the header (default Alice).
//
// What to print:
//   (nothing)            one line per turn: move made, engine's pick now, flagged when they differ
//   --turn N             the position before turn N (1-based, as in the export), with every
//                        valid move and its reason for whoever moves, and the engine's pick
//   --turn N --probe M   what the engine thinks of move M at turn N: legality, reading, problems.
//                        M uses the replay notation: c<seat><rank|colour> (c35 = 5 to Donald,
//                        c3b = blue to Donald), p<slot> / d<slot> = play / discard that SLOT (1-4)
//                        of the player to move. Add --playout to make M and let the engine play
//                        every seat to the end (score compared with the real game).
//   --clues N            at turn N, every clue the player could give with the engine's verdict
//   --export             the full export text, rebuilt with the engine as it is now
//   --level L            override the level (e.g. see how a higher level reads the same game)
//   --selfplay           with --seed and --level and no --moves: the bots play every seat
//                        (the games tools/selfplay.js and tools/audit_rejects.js play)
//
// Seats: 0 Alice, 1 Bob, 2 Cathy, 3 Donald. Hands are slot 1 (newest, left) to slot 4.
// SPOILERS: a LIVE export hides the human's own cards. This tool deals from the seed, so it
// sees them: never tell the human what their unseen cards are unless they ask.
'use strict';
const fs = require('fs');
const H = require('./load.js');
require('../src/65_export.js');

function usage(msg) { if (msg) console.error(msg); console.error(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 29).map(l => l.replace(/^\/\/ ?/, '')).join('\n')); process.exit(msg ? 1 : 0); }

// ---- args
const args = process.argv.slice(2), opt = {};
let input = null;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '-h' || a === '--help') usage();
  else if (a === '--playout' || a === '--export' || a === '--selfplay') opt[a.slice(2)] = true;
  else if (a.startsWith('--')) { opt[a.slice(2)] = args[++i]; if (opt[a.slice(2)] === undefined) usage('missing value for ' + a); }
  else input = a;
}

// ---- game description
let seed, start = 0, level = 1, movesStr, human = 0, live = false;
if (input != null) {
  const text = fs.readFileSync(input === '-' ? 0 : input, 'utf8');
  const m = text.match(/seed\s+(\d+),\s*start\s+(\d+),\s*level\s+(\d+),\s*moves\s+"([^"]*)"/);
  if (!m) usage('No replay line ("To replay exactly: seed .., start .., level .., moves "..."") found in ' + input);
  seed = +m[1]; start = +m[2]; level = +m[3]; movesStr = m[4];
  const hm = text.match(/(\w+) is the human/);
  if (hm && H.NAMES.indexOf(hm[1]) >= 0) human = H.NAMES.indexOf(hm[1]);
  live = /LIVE GAME/.test(text);
}
if (opt.seed != null) seed = +opt.seed;
if (opt.start != null) start = +opt.start;
if (opt.level != null) level = +opt.level;
if (opt.moves != null) movesStr = opt.moves;
if (opt.human != null) human = isNaN(+opt.human) ? H.NAMES.indexOf(opt.human) : +opt.human;
if (opt.selfplay && seed != null && movesStr == null) {
  // the bots' own game for this seed (newGame's default start seat, as in selfplay.js)
  const st = H.newGame({ seed, level }), K = H.newKnowledge(st), ms = [];
  start = st.cur; human = 0;
  while (!st.over && ms.length < 400) {
    const d = H.chooseMove(st, K, st.cur);
    ms.push(d.move.type === 'clue' ? 'c' + d.move.target + (d.move.clue.kind === 'rank' ? d.move.clue.value : H.SUITS[d.move.clue.value]) : (d.move.type === 'play' ? 'p' : 'd') + d.move.order);
    const act = H.apply(st, d.move); H.interpret(st, K, act);
  }
  movesStr = ms.join(' ');
}
if (seed == null || movesStr == null) usage('Give an export file (or - for stdin), or --seed and --moves.');

function parseTok(tok) {
  const t = tok.trim();
  let m = t.match(/^c(\d)([1-5]|[rygbp])$/);
  if (m) return { type: 'clue', target: +m[1], clue: /\d/.test(m[2]) ? { kind: 'rank', value: +m[2] } : { kind: 'colour', value: H.SUITS.indexOf(m[2]) } };
  m = t.match(/^([pd])(\d+)$/);
  if (m) return { type: m[1] === 'p' ? 'play' : 'discard', order: +m[2] };
  throw new Error('bad move token: ' + tok);
}
const moves = movesStr.trim() ? movesStr.trim().split(/\s+/).map(parseTok) : [];
const tokOf = m => m.type === 'clue' ? 'c' + m.target + (m.clue.kind === 'rank' ? m.clue.value : H.SUITS[m.clue.value]) : (m.type === 'play' ? 'p' : 'd') + m.order;

H.humanSeat = -1; // plain names, never "you"
const rv = H.review(seed, start, moves, human, 4, { level: level });
const id = (st, o) => H.idStr(st.cards[o].id);
const slotOf = (st, seat, o) => st.hands[seat].indexOf(o) + 1;

function moveText(st, seat, m) {
  if (m.type === 'clue') return 'clue ' + H.clueStr(m.clue) + ' to ' + H.NAMES[m.target];
  return m.type + ' slot ' + slotOf(st, seat, m.order) + ' (' + id(st, m.order) + ')';
}
function stateLine(st) {
  return 'clues ' + st.clues + ', strikes ' + st.strikes + ', deck ' + st.deck.length + ', score ' + H.score(st) +
    ' | stacks ' + H.SUITS.map((s, i) => s + st.stacks[i]).join(' ') + (st.finalTurns >= 0 ? ' | deck empty, ' + st.finalTurns + ' turns left' : '') +
    ' | ' + (st.earlyGame ? 'Early Game' : 'Mid-Game');
}
function noteStr(st, K, seat, o) {
  const n = K.notes[o];
  let s = id(st, o);
  if (n.clued) s += '*';
  if (n.finessed) s += '!';
  if (H.touched(n)) s += n.trash ? '{trash}' : '{' + H.compactIds(H.bits(n.cands & H.explicit(n))) + '}';
  if (n.promise) s += 'P(' + H.compactIds(H.bits(n.promise)) + ')';
  if (n.cm) s += '(cm)';
  if (o === H.chopOf(st, K, seat)) s += '^';
  return s;
}
function showPosition(st, K) {
  console.log(stateLine(st));
  for (let p = 0; p < st.nP; p++) console.log('  ' + (H.NAMES[p] + (p === human ? ' (human)' : '') + ':').padEnd(17) + st.hands[p].map(o => noteStr(st, K, p, o)).join('  '));
}
function validMoves(st, K, seat, made) {
  const list = H.rankedMoves(H.clone(st), H.cloneK(K), seat);
  if (list.must) console.log('  required: ' + list.must);
  list.forEach((o, i) => console.log('  ' + (i + 1) + '. ' + o.label + (o.pick ? '  <- engine' : '') + (made && H.sameMove(o.move, made) ? '  <- played' : '') + (o.why ? '  [' + o.why + ']' : '')));
  if (made && !list.some(o => H.sameMove(o.move, made))) console.log('  (the move made, ' + moveText(st, seat, made) + ', is not on this list)');
}
function turnRec(n) {
  if (!(n >= 1 && n <= rv.turns.length + 1)) usage('turn must be 1..' + (rv.turns.length + 1));
  if (n === rv.turns.length + 1) return { st: rv.final.st, K: rv.final.K, seat: rv.final.st.cur, made: null };
  const t = rv.turns[n - 1];
  return { st: t.before.st, K: t.before.K, seat: t.seat, made: { type: t.act.type, order: t.act.order, target: t.act.target, clue: t.act.clue } };
}
function probeMove(st, seat, tok) {
  const m = parseTok(tok);
  if (m.type !== 'clue') {
    const o = st.hands[seat][m.order - 1];
    if (o == null) throw new Error(H.NAMES[seat] + ' has no slot ' + m.order);
    m.order = o;
  }
  return m;
}
function evalLine(ev) {
  const info = ev.info || {};
  return (ev.legal ? 'LEGAL' : 'not legal') + ' | ' + (ev.name || ev.kind) + (ev.trueId != null ? ' on ' + H.idName(ev.trueId) : '') +
    ' | touches ' + ev.touched.length + (info.focusSlot ? ', focus slot ' + info.focusSlot : '') +
    (info.cands != null ? ' | receiver reads focus as ' + (info.legalReading === false ? '(no convention reading)' : H.compactIds(H.bits(info.cands))) : '') +
    (ev.cardsPlayed ? ' | ' + ev.cardsPlayed + ' card(s) played' : '') + (ev.problems.length ? ' | problems: ' + ev.problems.join('; ') : '');
}
function playout(st, K) {
  st = H.clone(st); K = H.cloneK(K);
  const log = [];
  let guard = 0;
  while (!st.over && guard++ < 200) {
    const seat = st.cur, d = H.chooseMove(st, K, seat);
    log.push(H.NAMES[seat] + ': ' + moveText(st, seat, d.move));
    const act = H.apply(st, d.move);
    H.interpret(st, K, act, { human: -1 });
    if (act.type === 'play' && !act.success) log[log.length - 1] += ' (MISPLAY)';
  }
  return { st, log };
}

// ---- output
console.log('Deal #' + seed + ', start ' + H.NAMES[start] + ', level ' + level + ', human ' + H.NAMES[human] + ', ' + moves.length + ' moves. ' +
  (rv.final.st.over ? 'Game over, score ' + rv.summary.score + '/25. ' + H.endText(rv.final.st) + (rv.summary.dropped ? ' The last ' + rv.summary.dropped + ' move(s) in the file come after that and are ignored.' : '') : 'In progress, ' + H.NAMES[rv.final.st.cur] + ' to move.') +
  (live ? '\nLIVE export: the human has not seen their own cards. Do not reveal them.' : ''));

if (opt.export) {
  console.log(H.exportGame(seed, start, moves, human, { level: level, live: live }));
} else if (opt.turn != null) {
  const n = +opt.turn, r = turnRec(n), st = r.st, K = r.K, seat = r.seat;
  console.log('\nTurn ' + n + ': ' + H.NAMES[seat] + ' to move' + (r.made ? ', actually played: ' + moveText(st, seat, r.made) : ''));
  showPosition(st, K);
  const d = H.chooseMove(H.clone(st), H.cloneK(K), seat);
  console.log('Engine pick (' + d.rule + '): ' + moveText(st, seat, d.move) + '. ' + d.text);
  console.log('Valid moves for ' + H.NAMES[seat] + ':');
  validMoves(st, K, seat, r.made);
  if (opt.probe) {
    const m = probeMove(st, seat, opt.probe);
    console.log('\nProbe: ' + H.NAMES[seat] + ' ' + moveText(st, seat, m));
    if (m.type === 'clue') {
      if (!st.clues) console.log('  no clue tokens: not a legal move at all');
      else {
        const ev = H.evalClue(H.clone(st), H.cloneK(K), seat, m.target, m.clue);
        console.log('  ' + evalLine(ev));
        ((ev.info && ev.info.reactions) || []).forEach(x => console.log('  ' + H.NAMES[x.seat] + ' would be ' + (x.type === 'finesse' ? 'finessed' : 'prompted') + ' on slot ' + slotOf(st, x.seat, x.order)));
      }
    } else {
      const n2 = K.notes[m.order];
      console.log('  ' + H.NAMES[seat] + ' thinks slot ' + slotOf(st, seat, m.order) + ' is ' + H.compactIds(H.bits(H.belief(st, K, seat, m.order))) +
        (m.type === 'play' ? (H.knownPlayable(st, K, seat, m.order) ? ' (known playable)' : ' (NOT known playable)') : (H.knownTrash(st, K, seat, m.order) ? ' (known trash)' : m.order === H.chopOf(st, K, seat) ? ' (chop)' : ' (not chop, not known trash)')) +
        '; really ' + id(st, m.order) + (n2.cm ? ', Chop Moved' : ''));
    }
    if (opt.playout) {
      const st2 = H.clone(st), K2 = H.cloneK(K);
      m.seat = seat;
      const act = H.apply(st2, m);
      H.interpret(st2, K2, act, { human: -1 });
      const po = playout(st2, K2);
      console.log('\nPlayout after the probe (engine plays every seat):');
      po.log.forEach((x, i) => console.log('  ' + (n + 1 + i) + '. ' + x));
      console.log('  Final score ' + H.score(po.st) + '/25 (real game: ' + H.score(rv.final.st) + ').');
    }
  }
} else if (opt.clues != null) {
  const r = turnRec(+opt.clues), st = r.st, K = r.K, seat = r.seat;
  console.log('\nTurn ' + opt.clues + ': every clue ' + H.NAMES[seat] + ' could give');
  showPosition(st, K);
  H.evalAll(H.clone(st), H.cloneK(K), seat).forEach(ev => console.log('  ' + (H.clueStr(ev.move.clue) + ' to ' + H.NAMES[ev.move.target]).padEnd(18) + evalLine(ev)));
} else {
  // one line per turn; '!' marks a move that differs from the engine's pick now
  rv.turns.forEach(t => {
    const st = t.before.st, made = { type: t.act.type, order: t.act.order, target: t.act.target, clue: t.act.clue };
    const pick = t.seat === human ? t.guide : t.decision;
    const diff = pick && !H.sameMove(pick.move, made);
    console.log((diff ? '! ' : '  ') + ('T' + (t.turn + 1)).padEnd(4) + H.NAMES[t.seat].padEnd(7) + moveText(st, t.seat, made).padEnd(34) +
      (diff ? 'engine now: ' + moveText(st, t.seat, pick.move) : '') + (t.grade === 'violation' ? '  [slip]' : '') + (t.act.type === 'play' && !t.act.success ? '  [STRIKE]' : ''));
  });
  console.log('\n! = the engine (as it is now) would pick differently. Use --turn N to see why, --probe to test a move.');
}
