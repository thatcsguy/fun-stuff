// The boss's attacks as data. boss.js runs them; hazards.js draws the telegraphs and resolves the hits.
// The real fight is authored by editing this table and the LOOP order (later: one list per phase).
//   telegraph  seconds of warning on the floor before the hit
//   recover    seconds the boss rests afterwards
//   repeat / interval  cast the shape several times, this many seconds apart
//   lastDelay  s between the last start and the one before it, in place of interval, when there are three or more
//   repeats    [first cast of the fight, second, ...]: in place of repeat, for an attack that grows. The last number holds from then on
//   shape.type  'circle' | 'cone' | 'rect' | 'ring' | 'beam' | 'towers' | 'room' | 'charge'
//   shape 'room'  no mark on the floor: it hits him wherever he is and whatever he does. share: of his full health
//   counterable  the boss glows blue for the telegraph; Counter, in front of it and near enough, interrupts it (CFG.counter)
//   shape 'charge'  at one of the standing towers, chosen at random; skipped when there is none. The steps are in boss.js, the times in CFG.counter; blow: what the tower does when it comes down
//   shape 'doom'  the giant tower of the enrage: it forms over him for the length of the cast; then the fight is lost, and it is brought down on the room. Times in CFG.enrage; blow: as the charge's
//   check: { need }  a stagger check: the purple bar is open for the whole telegraph. Hits fill it (each hit's `stagger` in
//                    abilities.js counts toward `need`); fill it and the boss is stunned and the attack never happens.
import { CFG } from '../core/config.js';

const DEG = Math.PI / 180, E = CFG.enrage;

export const PATTERNS = {
  seeker: { name: 'Seeker Barrage', telegraph: 1.05, recover: 0.6, damage: 1800, repeat: 3, interval: 0.6, pose: 'point',
    shape: { type: 'circle', radius: 4.6, at: 'player' } },

  cleave: { name: 'Sundering Cleave', telegraph: 1.35, recover: 0.9, damage: 2600, pose: 'swing', face: true,
    shape: { type: 'cone', angle: 110 * DEG, range: 22 } },

  // Rings that roll outward from where the boss's hammer comes down, `ahead` m in front of its middle, and are dodged through. Under the hammer it hurts too. The band takes (width + 0.5) / speed = 0.13 s to pass over a standing hero,
  // against 0.20 s of invulnerability (CFG.dodge.iframes): dodge as it reaches you, not before.
  // Two rings, three beats (at 100 bpm) apart.
  // Dash into a ring or sideways: one who dashes straight away from it outruns it for a moment and is caught when the invulnerability is over.
  shockwave: { name: 'Shockwave', telegraph: 0.9, recover: 0.8, damage: 2000, repeat: 2, interval: 2.4 /* was 1.8: with the dash on 3 s a bot could not get through both rings clean at 1.8, and could at 2.4 (2026-12-26) */, pose: 'stomp',
    shape: { type: 'ring', ahead: 6.2 /* was 2.8, inside his own arms and head; clear of him now (Patrick, 2026-12-28) */, speed: 14, width: 1.3, maxRadius: 43 } },

  // Towers at random places, one after the other. Each hurts whoever stands under it, and sends out a ring like the shockwave's from where it landed.
  // near, far: m from the middle of the arena. They stand all round it, in degrees as seen from there: any two at least `apart` from each other, and all of them together
  // over an arc of at least spread[how many]. Within that they are random. (So the nearest two are 14 m apart, and none is in the way of the boss's charge at another.) How wide they are, and the circle in which they hurt: CFG.tower.
  // ring: speed, width and damage as the shockwave's. It reaches the far side of the arena from any tower, so no one can stand out of the reach of one of them. With three towers the last
  // comes late: the way through is a place where the first two rings cross, both in one dash, and the third with the next dash, 3 s later.
  towers: { name: 'Monolith Drop', telegraph: 1.9, recover: 0.8, damage: 3500, repeats: [2, 3], interval: 0.7, lastDelay: 2.0, pose: 'raise',
    shape: { type: 'towers', height: 13, near: 14, far: 21, apart: 60, spread: { 2: 120, 3: 210 }, maxStanding: 6, ring: { speed: 14, width: 1.3, maxRadius: 62, damage: 2000 } } },

  // Two beams, out of his left and his right side, turn with him: they start to either side of the hero, and one passes any place every sweep / turns = 1.64 s, four in all. With the dash on 3 s that is
  // more than dashing can answer: the answer is to stand behind a tower: what the pillar hides from the boss is safe, and nothing else. telegraph: long enough to reach one on foot with one dash.
  // hub: m round his middle that burn as well, for there one could run round with the beams; 0 for none.
  sweep: { name: 'Annihilation Sweep', telegraph: 4.0, recover: 1.0, damage: 3000, pose: 'beam',
    shape: { type: 'beam', beams: 2, width: 3.9, range: 44, hub: 5, sweep: 720 * DEG, duration: 6.78, height: 1.3 } },   // Patrick 2026-12-25: 50% wider (was 2.6), 50% faster (110 deg/s, was 74), two full circles (was 320 deg in 4.6 s)

  charge: { name: 'Overdrive', telegraph: CFG.counter.window, counterable: true, pose: 'slam', shape: { type: 'charge' },
    blow: { name: 'Overdrive', share: CFG.counter.miss, shape: { type: 'room' } } },

  // The stagger check: six seconds to break it or eat an arena-wide blast (the blast can still be dodged through).
  // It cannot be broken without Skyline (60) or Zenith (70), and either one is enough with ordinary play. In six perfect seconds the combo alone makes
  // about 30; the combo, Rend, Recoil and Engage about 40, half of what is needed; Skyline, Rend and the combo about 95, Zenith, Rend and the combo about 103.
  overload: { name: 'Core Overload', telegraph: 6.0, recover: 1.4, damage: 5200, pose: 'charge', check: { need: 80 },
    shape: { type: 'circle', radius: 41, at: 'boss', burst: true } },

  // The enrage (CFG.enrage), after the last pass of the loop. Not in LOOP: boss.js begins it.
  enrageBeams: { name: 'Last Revolution', telegraph: E.beams.wind, recover: 0.6, rest: E.beams.rest, damage: E.beams.damage, pose: 'beam',
    shape: { type: 'beam', beams: 2, width: 3.9, range: 44, hub: E.beams.hub, sweep: E.beams.turns * 360 * DEG, duration: E.beams.turns * 360 / E.beams.rate + 0.25, height: 1.3 } },
  enrageTower: { name: 'Final Monolith', telegraph: E.cast, recover: 1.0, pose: 'raise', shape: { type: 'doom' },
    blow: { name: 'Final Monolith', share: 1, shape: { type: 'room', doom: true } } },
};

// One pass through this list, then it repeats. The charge needs the towers, and breaks them all: it comes after the sweep, in which they are cover.
export const LOOP = ['seeker', 'cleave', 'shockwave', 'towers', 'sweep', 'charge', 'overload'];
