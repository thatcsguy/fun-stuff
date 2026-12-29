// Every tunable number in one place. Feel is tuned here, not in the systems.
export const params = new URLSearchParams(location.search);
const num = (name, fallback) => (params.has(name) && isFinite(+params.get(name)) ? +params.get(name) : fallback);
const flag = (name, fallback = false) => (params.has(name) ? params.get(name) !== '0' : fallback);

const bossWords = (params.get('boss') || '').split(',');

export const DEBUG = {
  god: flag('god'),                       // ?god=1   the player takes no damage (hits are still counted and shown as 0)
  bossIdle: bossWords.includes('idle'),   // ?boss=idle  the boss never attacks
  boss: bossWords.includes('grey') ? 'grey' : 'quorum',   // ?boss=grey  the greybox figure instead of QUORUM. Both: ?boss=grey,idle
  pattern: params.get('pattern') || '',   // ?pattern=sweep  loop one attack only. ?pattern=ending  he dies at once, for what follows on it (src/game/ending.js)
  intro: flag('intro', true),             // ?intro=0  no click on the title and no opening shot: straight to before the fight as soon as it is loaded (the tests)
  engaged: flag('engaged'),                // ?engaged=1  every round starts with the fight already on (the tests of the fight itself)
  fps: flag('fps'),                       // ?fps=1   start with the fps counter shown (` toggles it)
  forceGL: flag('gl'),                    // ?gl=1    force the WebGL2 fallback
  break: flag('break'),                   // ?break=1  Last Light on V. It is not in the game for now; this keeps it running and tested
  ignoreBinds: ['default', '0'].includes(params.get('binds')),   // ?binds=default  start with the default keys, whatever this browser has saved
  rig: params.get('rig') || 'glb',         // ?rig=proc  use the procedural stand-in figure instead of the Mixamo mannequin
  arena: params.get('arena') || 'dial',    // ?arena=grey  the plain greybox arena instead of the real one
  post: flag('post', true),               // ?post=0  no bloom pass (plain render)
  mirror: flag('mirror', true),           // ?mirror=0  no planar floor reflection
  vfx: flag('vfx', true),                 // ?vfx=0   skip the VFX library: plain mesh effects, plain telegraphs, bloom only
};

const BOSS_SCALE = num('bossScale', 0.7);   // ?bossScale=1  try another size

export const CFG = {
  arena: {
    radius: 40, edge: 39.3,
    // The light of the fight's own view, from overhead. Authored shots (intro, counter, enrage, ending) do not have it.
    // light: the pool of storm light on the floor round the fight; water: what the puddles mirror of the sky overhead. 1 = as set up, 0 = as dark as it was before 2026-12-27, 1.3 = a third more
    // shadows: how dark the ribs' long shadows are in that view (1 = as in the shots). follow: the pool's middle lies this share of the way from the boss to the hero
    stage: { light: num('stage', 1), water: num('stage', 1), shadows: num('stage', 1) ? 0.6 : 1, follow: 0.5, calm: num('stage', 1) },      // calm: 1 = the boss's loose swarm darker, without its gold glints, in the fight's view; 0 = as in the authored shots
  },
  // The towers: half their width, m. One number for the picture, what one bumps into, the circle in which a landing one hurts, and what they keep the beams from: the beam is stopped where the pillar is, no more
  tower: { radius: 2.2 },
  // Monolith Drop: the thin ring that closes in on the spot where a tower will land, so that one off the screen can be worked out from any piece of it (src/render/dropMark.js)
  // from: m, how wide it starts. 50 is wide enough that, at 16:9, some of it crosses the screen for any tower wherever the hero stands (measured; 42 for all but 1 in 200)
  // ease: how it closes: 1 = evenly, higher = most of the way at once and then settling in. fade: s it takes to appear. level: how strong it is, far: the share of that while it is at its widest
  // width: of the line, m. chevrons: how many point inward round it (a multiple of 3: every third stays when it is small), size: half the width of one, m. color: 1 = full, above that it begins to glow
  towerMark: { from: 50, ease: 2, fade: 0.15, level: 0.9, far: 0.6, width: 0.08, chevrons: 48, size: 0.75, color: [0.95, 1.05, 1.2] },
  // Before the fight the boss sleeps in the middle, and the hero can walk about and try his abilities. It starts when he crosses the ring, or strikes it.
  fight: {
    opening: 6.857,         // s from the click on the title until the fight's own view: the first four bars of The Charge (12/8 at 140), which play under it
    // In that shot the floor is empty at first and the boss puts himself together out of drones (src/boss/assemble.js). s into it: `cut` from behind the hero to close under the whirlwind, in the middle of the second bar, and at `wide` back again;
    // `whole` on the third: everything slams shut, the name lands. eye: how far the eye outside is open (0 to 1) at the start, when he is whole, and in the fight, which it narrows to in `back` s
    forming: { cut: 2.571, whole: 3.429, wide: 4.286, leave: 5.45, eye: { slit: 0.03, wide: 1, rest: 0.1, back: 1.3 } },
    card: { from: 3.33, in: 0.1, to: 5.45, out: 0.4 },      // s into that shot: the boss's name card, there in full as he is whole, and gone as the camera sets off for the fight's view (`leave`)
    // What follows on the kill (src/game/ending.js), in s. fall: from the blow until they all lie; late: the same under the giant tower, from the end of enrage.fall on, for its drones fall from higher up; hush: silence, nothing moves; rise: the pile becomes the snake; hint: from then until the restart key is named.
    // hero: where he stands in the last view, m. sky: the look of the arena it turns to meanwhile. eye: it shuts in `shut`, and as the snake is whole opens to `open` in `over`.
    // shade: the ribs' long shadows cross right where he stood and look like his: as the eye shuts they fade to this much of themselves, until the first cut
    // shot: `in` s from the fight's view to the pile; the shares of `rise` at which it cuts to the column and to the view it stays in
    ending: { fall: 3.6, late: 2.4, hush: 2.5, rise: 9, hint: 2.5, hero: [-2.4, 15.5], sky: 2, shade: 0.2, eye: { shut: 2.2, open: 0.6, over: 0.7 }, shot: { in: 1.6, climb: 0.27, wide: 0.52 } },
    start: 20,              // m from the boss at the start of a round
    engage: 13,             // m from the boss: the ring on the floor
    wake: 0.6,              // s from there until its first attack begins (which then has its own warning)
    flare: 0.7,             // s the ring takes to flash and go
    marks: 2.0,             // s that whatever an attack leaves on the floor (cracks, scorch, the beam's scar) stays, its fade included
  },
  // The ring on the floor that shows which way the boss faces (render/bossFacing.js). radius, width (half of the line's), point (how far the arrowhead stands out): m. gap: degrees left open in front.
  // counter: true, while it can be countered, the ring turns blue and shows the edges of the cone in which a counter lands
  facing: { radius: 4.3 /* was 3.5: it moved out with the boss's wider footprint, 2026-12-26 */, width: 0.07, gap: 90, point: 1.2, level: 0.8, counter: true },
  beat: { bpm: 100 },       // the fight's clock: the arena's minute marks and gears step on it. Counted in world time, so slow motion slows it

  player: {
    model: params.get('model') ? `./assets/player/${params.get('model').replace(/[^\w.-]/g, '')}` : './assets/player/hero.glb',   // ?model=standin.glb  the Mixamo mannequin (or any figure on the same skeleton and clip names)
    fallbackModel: './assets/player/standin.glb',
    height: 1.8, radius: 0.4, hp: 10000,
    runSpeed: 7.3,          // m/s, at once: no run-up. Patrick 2026-12-26: 15% slower (was 8.6); still being tuned
    turnRate: 24,           // 1/s, how fast the figure swings round to where it runs
    arrive: 0.12, dead: 0.45,   // m from the clicked spot that counts as there; m round the hero in which a held cursor means "stand still"
    clearance: 0.3,         // m he leaves between himself and a tower or the boss when he runs round it
    gravity: 25,            // for the hop of Skyline
    hitInvuln: 0.45,        // s of mercy after taking a hit
    potion: { heal: 0.4, charges: 3, cooldown: 20 },
    rim: num('rim', 1),     // the cold light along his edge in the fight's own view, strongest from above: how bright (0 = none). It sets him off from the floor; the shots do not have it
    ring: 0.6,              // how bright the ring under him is
    draw: num('hero', 1),    // how much larger than life he is drawn in the game (?hero=1.12 to try it; Patrick 2026-12-28: likes 1). Only the picture: his reach, his speed and what hits him are as they were. The cut-in's copy of him is not enlarged
  },

  dodge: {
    distance: 7.5, time: 0.24,   // m covered, s taken
    iframes: 0.20,               // s of invulnerability from the first frame. It ends before the dash does
    cooldown: 3.0,               // s from the start of one dash to the earliest start of the next. No charges. Patrick 2026-12-26: endless dashes made the rings and the beam too easy
  },

  // What counts as aiming at an enemy (game/targeting.js), and how far a targeted ability reaches. Which abilities need a target is in abilities.js.
  aim: {
    pad: 0.035,             // how far off its body the cursor may be, as a share of the screen's height (0.035 is 50 pixels at 1440p)
    keep: 0.12,             // s it still counts after the cursor has slipped off, so that a limb that moves away costs nothing
    grace: 0.4,             // m added to every reach when the game decides whether the target is close enough. What fires, hits
  },

  buffer: 0.32,             // s an ability press waits for the current lock to end
  comboWindow: 1.1,         // s after a basic hit in which the next press continues the combo
  critChance: 0.2, critMult: 1.6,

  tempoBreak: { damage: 16000 },

  // The camera looks along one fixed direction. The player never moves it. Lengths in metres, angles in degrees (yaw in radians), rates in 1/s.
  camera: {
    yaw: Math.PI,           // looks towards -Z: the fight starts with the boss on the far side of the hero
    pitch: 47,              // downward. Steeper reads the floor better, flatter gives the boss more height
    fov: 30,                // vertical. A narrow lens far away is what makes it look isometric
    heroAt: 0.59,           // how far down the screen his feet stand, always: 0 is the top edge, 1 the bottom
    dist: 39,               // how far away it is, always
    // It rides on him exactly while he runs. Only a change of speed is softened: it takes up his speed at `pickup` and closes what
    // is left at `settle`, so a start or a stop moves him a few pixels on the screen for a moment. Higher = stiffer.
    pickup: 40, settle: 12,
    // The framing it had until 2026-12-25: leaning towards the boss and stepping back to keep both in the picture, with the hero
    // anywhere inside `safe`. true brings all of it back; heroAt, dist, pickup and settle are then not used.
    frameBoss: false,
    boss: { dist: 27, lead: 2.5, follow: 11, share: 0.24, maxShift: 7, near: 9, far: 26, height: 0.85, top: 0.78, pullNear: 5, pullFar: 7, rate: 2.4 },
    safe: { top: 0.5, bottom: 0.36, bottomNear: 0.5, side: 0.72 },   // on a screen that runs from -1 (bottom, left) to 1 (top, right). bottomNear: the lower limit beside the boss
    shake: 1,               // scales every shake
    // Small knocks for big moments. dolly: share of the distance (negative = closer); push: metres along the floor; in, hold, out: seconds
    accents: {
      heavy: { dolly: -0.035, in: 0.04, hold: 0.05, out: 0.3 },
      stagger: { dolly: -0.16, in: 0.1, hold: 0.5, out: 0.9 },
    },
  },

  // The moment a counter lands (player.js, counterMoment): the fight stops dead at the clash in two flat tones, goes on in slow motion while
  // the camera drops low and circles him and the limb he stopped, and comes back up to speed as the camera returns. Lengths in real seconds.
  // Nothing can hurt him meanwhile, and what is pressed during it (the last ability, dodge or click) happens as it ends.
  counter: {
    // the rule: the boss turns to one of the standing towers and glows light blue for `window`, the turn included. Counter, pressed in that time by one who stands
    // in front of it and near enough, lands. Otherwise it charges to the tower, takes it up and brings it down on the room, and nothing avoids that.
    window: 1.2, turn: 0.2,   // s. Patrick 2026-12-26: 0.2 s longer (was 1.0), too tight
    cone: 90,               // degrees, half of it to either side of where the boss faces
    range: 6,               // m from the edge of the boss's body
    miss: 0.35,             // share of his full health it costs when nobody counters
    charge: {
      cinematic: true,       // a missed counter is a shot of its own: the camera leaves the hero, the controls and the HUD rest until it is back (render/chargeShot.js). false: the short version, in play, with a wider view
      // s: to the tower, taking it up (the hammer is whole at the end of it), the swing in one arc from there to the blow (it lies still for the first `still` of it, then goes all at once), standing after the blow, back to the middle
      film: { travel: 0.9, take: 1.3, wind: 1.6, still: 0.1975, recover: 1.0, back: 1.4 },      // still: Patrick's own, from the lab's timing panel, 2026-12-28 (was 0.75)
      short: { travel: 0.6, take: 0.5, wind: 0.5, recover: 0.8, back: 1.0 },
      beyond: -6.3,          // m past the tower's middle where it stops to take it up; below 0: short of it, on the side of the arena's centre, so that the pillar tips over away from him and becomes the hammer behind him
      reach: [10.5, 13.3],   // m, the least and the most it reaches with the hammer: it comes down on the middle of the arena, or as near to it as that allows
      camera: { fit: 0.86, top: 0.78, bottom: 0.46, most: 1.9, hold: 0.35, out: 0.9 } },   // short version: the fight's view opens to take in the boss, the raised tower and where it falls: shares of the half screen to stay within; the most it backs off (times its distance); s it stays after the blow, s back

    cutin: true,            // a landed counter cuts to the full-screen cut-in (src/render/cutin.js), then back to the boss thrown back. false = a flash, a shake and a short stop
    length: 2.2,            // s it lasts, the whole of it stretched to fit
    back: 0.3,              // s the boss's figure is already into its fall when the picture comes back
    moment: false,          // off: Patrick did not like the slow-motion shot (2026-12-25); a full-screen cut-in replaces it. false = none of it: a flash, a shake and a short stop, and the fight goes on
    stop: 0.065,            // s the fight stands still: 4 frames at 60 fps
    ink: 0.15,              // s of the two-tone picture, from the clash
    slow: 1.3, speed: 0.13, // s of slow motion after the stop, and how fast the fight runs in it
    ramp: 0.25,             // s to come back up to full speed
    strength: 1,            // how hard: how close the camera comes, its tilt, the speed lines, the shake and the boss's recoil. 0.5 is a hint of it
    in: 0.16, out: 0.45,    // s for the camera to leave the fight's view and to return to it
    dist: 9, pitch: 9, fov: 40, roll: 6,    // the shot: metres away, degrees downward, lens, degrees of tilt
    arc: 24,                // degrees it circles him during the shot, so that it never stands still
    burst: 1.5, settle: 0.35,   // sparks and shards fly at this speed for a moment when something lands, then slow to `speed` within so many s and hang
    light: 900, tone: 0.1,  // the two-tone frames: how strongly the floor under the clash is lit, and the brightness that splits black from white
    recoil: 2.2,            // m the boss is thrown back by it (the picture only)
  },

  // The end of the first phase, if he still stands after `after` passes of the loop (game/patterns.js, LOOP): two slow turns of the twin beams with nothing to hide behind,
  // then his last cast, in which a giant tower forms over him. He can be hit all through it, and killing him before the bar ends wins the fight. If he lives to the end of it the fight is lost:
  // his own body finishes the tower, it falls, and the blow kills. ?pattern=enrage goes straight to it.
  enrage: {
    after: 3,
    // wind: s of warning. rate: degrees per second, so a beam comes by every 180 / rate = 3.6 s, against 3 s for a dash. hub: m round him that burn. At 9 m (all that a runner needs to be slower than
    // the beams) nobody who ran round just outside it was ever caught up with in two turns: they start half a gap behind him. At 14 m two of the four still reach him, and one if he dashes along too.
    beams: { wind: 3.0, rate: 50, turns: 2, hub: 14, damage: 3000, rest: 0.6 },      // rest: s from their end until the tower begins
    cast: 8.5,      // s, the cast bar: the time to kill him, and in which the tower forms, all but its top
    slam: 1.2,      // s from the moment the finished tower is heaved up until it strikes
    // the fight's view opens over `open` s to take in the tower: shares of the half screen to stay within, and the most it backs off (times its distance)
    camera: { open: 5.0, fit: 0.9, top: 0.8, bottom: 0.5, most: 2.3 },
    fall: 2.4,      // s (real ones) the view stays open and the banner waits when he is killed under it, for the tower to be seen coming apart
    // What follows when the bar has ended (render/doomFilm.js, boss/doom.js): nobody has any say in it any more, but Enter goes straight to its end. In s, one after another:
    film: {
      in: 0.5,        // (part of zoom) the camera's way from the fight's view to the first shot
      zoom: 2.3,      // shot A, close in on him, while he comes apart
      climb: 3.3,     // shot B, up the side of the tower with the drones of his body. At its end the core is in its place
      seat: 0.8,      // still there, on the core and the light it brings
      wide: 0.6,      // shot C, from far away: the tower hangs whole, before it is heaved up (then `slam` above, and the blow)
      hold: 3.4,      // after the blow, on what is left. Then the banner
      out: 6,         // the camera's way back to the fight's view, under the banner
      apart: 0.6,     // s from the bar's end: the first drones leave his hands. The last are in place 0.4 s before the core
      core: 2.4,      // s from the bar's end: the core leaves his chest
      // the camera. In m, y: height over the floor. dist and y from one value to the other over the shot; look: the height it looks at
      near: { aside: 0.42 /* rad beside the line from him to the hero */, dist: [15, 11], y: [3.2, 4.6], look: 6.6, fov: 44 },
      up: { dist: 17, wide: 11 /* m further out half way up */, turn: 2.0 /* rad it goes round the tower */, over: 5 /* m above the core at the end */, fov: 50 },
      far: { pos: [-13, 63, 132], look: [31, 20], creep: 0.12 /* share of its distance it comes nearer */, fov: 58 },
    },
  },

  boss: {
    title: 'QUORUM',        // the large line of his name card in the opening shot; the name stands under it
    name: 'Vortex-9', hp: 90000, height: 10,
    // the second boss, on its card after the kill. A working name (Patrick 2026-12-26). music: a piece in assets/audio/music/music.json, null = silence. 'machine' is a stand-in until its own is written
    next: { title: 'QUORUM', name: 'M.A.M.B.A', note: '(coming soon)', music: 'thrash' /* Patrick's Pixabay stand-in, 2026-12-27 (was machine) */ },
    scale: BOSS_SCALE,      // of the Conductor, 14.4 m tall as it was made. Its footprint, limbs, core, towers and rune circles follow
    radius: 4.3 * BOSS_SCALE,   // m, its footprint: solid, and what the reach of a strike is measured to. Patrick 2026-12-26: 3.0 m (was 3.2 * scale = 2.24), he stood too far inside him
    turnRate: 1.6,          // rad/s when tracking the player between attacks
    gap: 1.3,               // s between attacks
    staggerMax: 100, stunTime: 5, stunDamageMult: 1.2 /* Patrick 2026-12-26: was 1.5 */,  // the stagger bar only fills while a pattern's stagger check is open (patterns.js)
    counterStun: 3.5,
  },

  hud: { grow: 0.7 },         // how much of a larger window the HUD takes up: 0 = always the same number of pixels, 1 = always the same share of the screen
};
