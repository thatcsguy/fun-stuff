// The player's kit as data. Times are seconds from the start of the ability. An ability turns the hero to its target as it starts, or
// to the cursor when there is none.
//   target    true: it needs an enemy under the cursor, within reach; without one the key does nothing and costs nothing.
//             false: it can be used anywhere and goes toward the cursor. ONE WORD per ability, whichever way: nothing else has to change
//   range     metres to the nearest part of the target; left out, it is the reach of the first hit plus the ability's own step
//   duration  length of the animation
//   lock      until this time only a dodge can cancel it; after it, movement or the next ability can
//   hits      [{ t, dmg, stagger, reach, arc, stop (hit-stop s), shake, tilt, dir, big }]
//             reach: metres from the hero's middle to the nearest part of the boss's body; arc: degrees, centred on where he is aiming
//   move      { kind: 'toward' | 'away' | 'lunge' | 'hop', dist, t0, t1, height }  root motion along the aim. Only for what is meant to move him
//             lunge: flies to the target, at most `range` metres, and stops stopAt metres short of its body;
//             arriveAt = where in the ability's own time it carries on once the flight is over
//   iframes   [t0, t1] invulnerable window
//   expose    { more, time }  from its first hit on, for `time` seconds, the boss takes that much more damage from everything (not more stagger)
//   parry     [t0, t1] the counter's guard. It turns him to the boss by itself; when and from where it lands is in CFG.counter
// Recoil and Engage share one key and one cooldown (SHIFT below). The stagger numbers and what a stagger check needs (patterns.js) belong together:
// see the note there before changing either.
// Change numbers here to retune; player.js only interprets them, and the key bindings page (describe.js) reads its text's numbers from here.
const H = (t, dmg, o = {}) => ({ t, dmg, stagger: 1, reach: 5, arc: 120, stop: 0.04, shake: 0.12, tilt: 0, dir: 1, ...o });

// The names are Patrick's (2026-12-27: no music in them). Ids, pictures, sounds and saved keys kept the old words: crescendo is Zenith, closeIn is Engage,
// tempoBreak is Last Light, the picture `cadence` is Flurry's.
export const ABILITIES = {
  basic1: { slot: 'basic', name: 'Flurry I', anim: 'attack1', duration: 0.4, lock: 0.22, hits: [H(0.1, 110, { tilt: 0.12, dir: 1 })] },
  basic2: { slot: 'basic', name: 'Flurry II', anim: 'attack2', duration: 0.4, lock: 0.22, hits: [H(0.1, 125, { tilt: -0.3, dir: -1 })] },
  basic3: { slot: 'basic', name: 'Flurry III', anim: 'attack3', duration: 0.55, lock: 0.32, hits: [H(0.17, 215, { tilt: Math.PI / 2, stagger: 2, stop: 0.075, shake: 0.3, big: true })] },

  rend: { slot: 'rend', target: true, name: 'Rend', anim: 'rend', duration: 0.55, lock: 0.34, cooldown: 8, expose: { more: 0.1, time: 4 },   // Patrick 2026-12-26: 10% (was 20%); it multiplies with the 20% on a staggered boss
    hits: [H(0.09, 230, { tilt: 0.5, dir: 1, stagger: 4 }), H(0.25, 270, { tilt: -0.5, dir: -1, stagger: 4, stop: 0.06, shake: 0.25 })].map((h) => ({ ...h, reach: 5.4, arc: 140 })) },

  skyline: { slot: 'skyline', target: true, name: 'Skyline', anim: 'skyline', duration: 0.7, lock: 0.4, cooldown: 10,
    hits: [H(0.13, 560, { tilt: -Math.PI / 2, stagger: 60, stop: 0.08, shake: 0.35, big: true, reach: 5, arc: 90 })], move: { kind: 'hop', speed: 8.6, t0: 0.1 } },

  recoil: { slot: 'shift', target: true, name: 'Recoil', anim: 'recoil', duration: 0.8, lock: 0.62, iframes: [0.06, 0.56],
    hits: [H(0.09, 420, { tilt: 0.1, dir: 1, stagger: 4, stop: 0.06, shake: 0.3, reach: 5, arc: 140 })], move: { kind: 'away', dist: 10, t0: 0.12, t1: 0.62, height: 2.5 } },

  crescendo: { slot: 'crescendo', target: true, name: 'Zenith', anim: 'crescendo', duration: 1.05, lock: 0.82, cooldown: 16,
    hits: [H(0.56, 1250, { tilt: Math.PI / 2, stagger: 70, stop: 0.15, shake: 0.75, big: true, reach: 5.2, arc: 80, ground: true })], move: { kind: 'toward', dist: 2.2, t0: 0.46, t1: 0.57 } },

  closeIn: { slot: 'shift', target: true, name: 'Engage', anim: 'lunge', duration: 0.5, lock: 0.3,
    hits: [H(0, 420, { tilt: 0.05, stagger: 3, stop: 0.07, shake: 0.35, onArrive: true, reach: 4.2, arc: 160 })], move: { kind: 'lunge', speed: 62, range: 18, stopAt: 1.2, arriveAt: 0.2 } },

  counter: { slot: 'counter', name: 'Counter', anim: 'counter', duration: 0.5, lock: 0.42, cooldown: 3, parry: [0, 0.42], hits: [] },
  counterHit: { slot: 'counter', name: 'Riposte', anim: 'counterHit', duration: 0.6, lock: 0.3, iframes: [0, 0.6],
    hits: [H(0.12, 900, { tilt: -0.25, dir: -1, stagger: 0, stop: 0.05, shake: 0.5, big: true, reach: 99, arc: 360 })] },
};

/** How near its target has to be, in metres to the nearest part of it. */
export const rangeOf = (d) => d.range ?? (d.move && d.move.kind === 'lunge' ? d.move.range + d.move.stopAt : d.hits[0].reach + (d.move && d.move.kind === 'toward' ? d.move.dist : 0));
// One key, two abilities: Recoil when the boss is within its reach, else Engage. After a Recoil the key is Engage for `follow` seconds from the
// landing; the cooldown starts when Engage is used or that time has run out.
export const SHIFT = { cooldown: 8, follow: 3 };
// The swings of the basic combo, in order.
export const COMBO = ['basic1', 'basic2', 'basic3'];
// Last Light, seconds of real time: gather, leap back and up, cut through the boss. The storm of cuts then runs until it detonates (hold is its
// length when the effects library does not say), and settle gives control back. beyond: metres past the boss's body where you land.
export const TEMPO_BREAK = { charge: 0.8, leap: 1.5, cut: 1.72, hold: 0.9, settle: 1.15, beyond: 7 };

// The ability bar: one row, in groups with a gap between them. `id` is the input action (its name and keys are in core/binds.js), `icon` its picture
// (assets/icons). forms: the key does one of several abilities, and its slot shows which one the next press will be.
export const BAR = [
  [{ id: 'basic', icon: 'cadence' }, { id: 'rend', icon: 'rend' }, { id: 'skyline', icon: 'skyline' }, { id: 'crescendo', icon: 'crescendo' }],
  [{ id: 'counter', icon: 'counter' }, { id: 'shift', forms: ['recoil', 'closeIn'] }],
  [{ id: 'potion', icon: 'potion' }],
  [{ id: 'dodge', icon: 'dodge' }],
];
/** The pictures of a slot: one, or one for each form. */
export const ICONS = Object.fromEntries(BAR.flat().map((b) => [b.id, b.forms || [b.icon]]));
