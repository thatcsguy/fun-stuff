// Every sound the game can make, one line each. A sound is generated (recipes.js) or a file. The recorded and layered versions there are of an
// event, its takes, are listed in takes.js, which tools/audio/cut.py writes together with the files. `use` names the one the game plays:
//     'hit.heavy': hit(-12, { use: 'layered' }),
// Without `use`, or with a name that does not exist, or when none of its files loads, the generated sound plays. The files of a take are played
// in turn, and are brought to the event's loudness like everything else, so a swap does not upset the mix. The sound board (lab/sound.html)
// plays all of them side by side. Files of your own: put them in assets/audio/<event>/ and give the event `files: ['a.ogg', 'b.ogg']`.
//
//   bus       small (gives way to big moments) | fx | boss | warn: the fight, silent under a cut-in. cut: over everything. ui. music (nothing yet)
//   loud      its level: the loudest tenth of a second, in dB (K-weighted, as in LUFS). The one number to change when something is too loud
//   vary      how much each play differs: [pitch, as a share; volume, in dB]
//   gap       seconds before it may play again. voices: how many at once; one more ends the oldest. pri: who gives way when there are too many (9 stays)
//   dip       the small bus drops by so many dB for a moment under it
//   align     'end': a wind-up. It ends on the blow, whatever is left of the warning, also in slow motion
//   loop      goes on until it is stopped
//   file      where the sound starts in `files`, in seconds, if there is air in front of it: { skip: 0.05 }
import { TAKES } from './takes.js';

// How loud each group is, in dB on top of every line in it: the place to turn the whole hero up or down against the boss. 0 leaves the lines as they are.
export const LEVELS = {
  'Hero: swings': -6, 'Hero: hits on the boss': -6, 'Hero: moving and surviving': -4,
  Counter: 0, Tempo: 0,          // the hero's two big moments stay big
  'Boss: wind-ups': 0, 'Boss: blows': 0, 'Boss: states': 0,
  Warnings: 0, Interface: 0, Round: 0,
};

const E = (bus, loud, o = {}) => ({ bus, loud, vary: [0.03, 1], gap: 0.04, voices: 3, pri: 4, ...o });
const swing = (loud = -23, o) => E('small', loud, { vary: [0.05, 1.5], voices: 2, pri: 3, ...o }), hit = (loud, o) => E('small', loud, { vary: [0.06, 1.5], voices: 4, pri: 4, ...o });
const wind = (loud = -21, o) => E('boss', loud, { vary: [0, 0], voices: 3, pri: 6, align: 'end', gap: 0, ...o }), blow = (loud = -13, o) => E('boss', loud, { vary: [0.04, 1], voices: 3, pri: 8, dip: 6, ...o });
const cut = (loud, o) => E('cut', loud, { vary: [0, 0], voices: 1, pri: 9, gap: 0, ...o }), ui = (loud = -25, o) => E('ui', loud, { vary: [0, 0], voices: 1, pri: 7, ...o });

export const GROUPS = {
  'Hero: swings': {
    'swing.basic1': swing(-23, { use: 'layered' }), 'swing.basic2': swing(-23, { use: 'layered' }), 'swing.basic3': swing(-21, { use: 'layered' }), 'swing.rend': swing(-21, { use: 'layered' }), 'swing.skyline': swing(-21, { use: 'layered' }), 'swing.recoil': swing(-21, { use: 'layered' }), 'swing.crescendo': swing(-18, { pri: 5, use: 'layered' }),
    'closeIn.fly': swing(-21, { use: 'layered' }), 'closeIn.land': swing(-20), 'swing.miss': swing(-27),
  },
  'Hero: hits on the boss': {
    'hit.light': hit(-18, { use: 'blade' }), 'hit.medium': hit(-15.5, { use: 'blade' }), 'hit.heavy': hit(-12, { bus: 'fx', pri: 7, dip: 4, use: 'layered' }), 'hit.crit': hit(-23, { voices: 2, pri: 3 }), 'hit.ground': hit(-15, { bus: 'fx', pri: 6, use: 'layered' }),
  },
  'Hero: moving and surviving': {
    dodge: E('fx', -20, { pri: 5, use: 'layered' }), 'dodge.ready': E('small', -28, { voices: 1, vary: [0, 0] }), evade: E('fx', -22), land: E('small', -25), potion: E('fx', -20, { voices: 1 }), hurt: E('fx', -13, { pri: 8, dip: 6, voices: 2 }),
  },
  Counter: {
    'counter.warn': E('warn', -16, { vary: [0, 0], voices: 1, pri: 9, dip: 4 }), 'counter.swing': E('fx', -26, { voices: 1, pri: 6 }),
    'cut.hit': cut(-10), 'cut.leap': cut(-18), 'cut.freeze': cut(-11, { use: 'knock with ring' }), 'cut.held': cut(-30), 'cut.dive': cut(-15, { use: 'layered' }), 'cut.stroke': cut(-14), 'cut.split': cut(-16, { use: 'layered' }), 'counter.thud': cut(-7.5, { dip: 14, use: 'tight' }),
  },
  'Boss: wind-ups': {
    'seeker.wind': wind(-23, { use: 'layered' }), 'cleave.wind': wind(-21, { use: 'layered' }), 'shockwave.wind': wind(), 'towers.raise': wind(-20, { use: 'drones' }), 'sweep.wind': wind(-20), 'slam.wind': wind(-21, { use: 'layered' }), 'charge.rush': wind(-18, { voices: 1, pri: 8, use: 'layered' }), 'charge.form': wind(-17, { voices: 1, pri: 8, use: 'layered' }), 'charge.heave': wind(-18, { voices: 1, pri: 8, use: 'layered' }), 'overload.wind': wind(-18),
  },
  'Boss: blows': {
    'seeker.hit': blow(-14.5), 'cleave.hit': blow(), 'shockwave.hit': blow(-13, { use: 'layered' }), 'ring.pass': E('boss', -20, { voices: 2, pri: 5 }), 'tower.land': blow(-13, { gap: 0, use: 'layered' }), 'tower.sink': E('boss', -24, { voices: 3, use: 'drones let go' }), 'slam.hit': blow(-12, { use: 'layered' }),
    'beam.start': blow(), 'beam.loop': E('boss', -21, { vary: [0, 0], voices: 1, pri: 8, loop: true }), 'beam.end': E('boss', -20, { voices: 1, pri: 6 }), 'overload.hit': blow(-10, { voices: 1, pri: 9 }), 'charge.slam': blow(-7.5, { voices: 1, pri: 9, dip: 12, vary: [0, 0], use: 'layered' }), 'towers.shatter': E('boss', -14.5, { voices: 1, pri: 9, use: 'layered' }),
  },
  'Boss: states': {
    'check.open': E('warn', -15, { vary: [0, 0], voices: 1, pri: 9, dip: 4 }), 'check.broken': E('cut', -11, { voices: 1, pri: 9, dip: 8, use: 'layered' }), 'check.failed': E('warn', -20, { voices: 1, pri: 7 }), 'boss.stun': E('boss', -17, { voices: 1, pri: 7, use: 'layered' }),
    'boss.scatter': E('boss', -21, { voices: 1, pri: 5, use: 'layered' }), 'boss.reform': E('boss', -21, { voices: 1, pri: 5 }), 'boss.idle': E('boss', -36, { vary: [0, 0], voices: 1, pri: 9, loop: true }), 'boss.death': E('cut', -13, { voices: 1, pri: 9, dip: 8, use: 'layered' }),
    'ending.rise': E('boss', -15, { vary: [0, 0], voices: 1, pri: 9, gap: 0 }),
  },
  Warnings: {
    'warn.tick': E('warn', -25, { vary: [0, 0], voices: 2, pri: 5, gap: 0.08 }), 'warn.rise': E('warn', -31, { vary: [0, 0], voices: 1, pri: 4, align: 'end', gap: 0 }), 'warn.offscreen': E('warn', -18, { vary: [0, 0], voices: 1, pri: 8, gap: 0.5 }),
  },
  Tempo: {
    'break.charge': cut(-17), 'break.leap': cut(-16), 'break.cut': cut(-12), 'break.slice': cut(-16, { voices: 4, vary: [0.05, 1.5] }), 'break.payoff': cut(-8, { dip: 14, use: 'layered' }),
  },
  Interface: { 'ui.open': ui(), 'ui.close': ui(), 'ui.bind': ui(), 'ui.error': ui(), 'ui.denied': ui(-27, { gap: 0.12 }) },
  Round: { 'round.start': E('cut', -17, { vary: [0, 0], voices: 1, pri: 8 }) },
};
export const SOUNDS = Object.assign({}, ...Object.values(GROUPS));
for (const g in GROUPS) for (const id in GROUPS[g]) SOUNDS[id].group = g;
/** The level an event is played at: its line and its group. */
export const levelOf = (id) => SOUNDS[id].loud + (LEVELS[SOUNDS[id].group] || 0);
for (const id in TAKES) if (SOUNDS[id]) SOUNDS[id].takes = TAKES[id];
