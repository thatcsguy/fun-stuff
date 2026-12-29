// Which moment of the fight makes which sound. It listens to the event bus and, once a frame, looks at the hazards on the floor, so the
// game's own code does not know that there is sound. The sounds themselves are in table.js.
import { bus } from '../core/bus.js';
import { CFG } from '../core/config.js';
import { TEMPO_BREAK as TB } from '../game/abilities.js';
import { createMusic } from './music.js';
import { RECIPES } from './recipes.js';

const SWING = { basic1: 'swing.basic1', basic2: 'swing.basic2', basic3: 'swing.basic3', rend: 'swing.rend', skyline: 'swing.skyline', recoil: 'swing.recoil', crescendo: 'swing.crescendo', closeIn: 'closeIn.fly', counter: 'counter.swing' };
const RISE = RECIPES['ending.rise'].len;
const WEIGHT = { basic3: 'medium', rend: 'medium', recoil: 'medium', closeIn: 'medium', skyline: 'heavy', crescendo: 'heavy' };   // everything else is light
const WIND = { seeker: 'seeker.wind', cleave: 'cleave.wind', shockwave: 'shockwave.wind', towers: 'towers.raise', sweep: 'sweep.wind', enrageBeams: 'sweep.wind', overload: 'overload.wind' };
const BLOW = { seeker: 'seeker.hit', cleave: 'cleave.hit', shockwave: 'shockwave.hit', charge: 'charge.slam', sweep: 'beam.start', enrageBeams: 'beam.start', enrageTower: 'charge.slam', overload: 'overload.hit' };
// The counter's cut-in, in the seconds of its own script (render/cutin.js, ONE_RING): cut, leap, everything stops with a hit at 0.5, the dive from 1.4, the stroke at 1.69, the split
export const CUTIN = [[0, 'cut.hit'], [0.02, 'cut.leap'], [0.46, 'cut.held'], [0.5, 'cut.freeze'], [1.405, 'cut.dive', 'cut.freeze'], [1.69, 'cut.stroke'], [1.74, 'cut.split']];   // [at, what, what it ends]
export const BREAK = [[0, 'break.charge'], [TB.charge, 'break.leap']];

// The charge at a tower: when in each sound the thing it is about happens (it arrives, the hammer is whole, the blow falls). The sound starts part of the way in, or
// waits, so that this meets the picture whichever version of the attack is on (CFG.counter.charge).
export const BEAT = { 'charge.rush': 0.9, 'charge.form': 1.6, 'charge.heave': 1.3 };

export function createGameAudio(world, audio) {
  const { cam, time, hazards } = world, on = (type, f) => bus.on(type, f);
  const music = audio.music = createMusic(audio), decoded = music.known.then(() => music.load(music.using)); let begun = false;
  const entries = new Map();       // hazard -> { wind, rise, loop, passed }
  const later = [];                // { t (seconds of real time), id, o }
  let seq = null, swing = null, idle = null, paused = false, over = false, won = false, slow = 1, held = false; const sunk = new WeakSet();

  // ---- where a sound is: from side to side as on the screen, and a little quieter off it
  const place = (x, y, z) => { const q = cam.project(x, y, z), out = Math.max(Math.abs(q.x), Math.abs(q.y)) - 1; return { pan: Math.max(-0.85, Math.min(0.85, q.x * 0.7)), gain: out > 0 ? -Math.min(5, 1.5 + out * 3) : 0 }; };
  const atBoss = () => { const b = world.boss.pos; return place(b.x, 3, b.z); }, atHazard = (h) => (h.shape.type === 'towers' || h.shape.type === 'ring' ? place(h.x, 2, h.z) : h.shape.type === 'circle' || h.shape.type === 'rect' || h.shape.type === 'cone' ? place(h.x + Math.sin(h.yaw || 0) * (h.shape.type === 'circle' ? 0 : 5), 0, h.z + Math.cos(h.yaw || 0) * (h.shape.type === 'circle' ? 0 : 5)) : atBoss());
  const soon = (t, id, o) => later.push({ t, id, o });
  const start = (items, clock, rate = 1) => { stopSeq(); seq = { items, clock, rate, i: 0, voices: {} }; runSeq(); };
  const stopSeq = () => { if (seq) for (const id in seq.voices) seq.voices[id].stop(0.05); seq = null; };
  // Every piece is handed to the sound card a moment ahead, timed from the pictures' own clock, so a slow frame does not pull the two apart.
  const runSeq = () => {
    const s = seq; if (!s) return; const T = s.clock(); if (T == null) { stopSeq(); return; }
    while (s.i < s.items.length && s.items[s.i][0] - T < 0.05 * s.rate) { const [t, id, ends, o] = s.items[s.i++], v = audio.play(id, { ...o, when: Math.max(0, (t - T) / s.rate), rate: s.rate * (o && o.rate || 1) }); if (v) s.voices[id] = v; if (ends && s.voices[ends]) s.voices[ends].stop(0.12); }
  };

  // ---- the hero
  on('player:ability', (e) => { if (e.id === 'counterHit') return; const id = SWING[e.id]; if (id) swing = audio.play(id); });
  on('player:slash', (e) => { if (e.ability === 'closeIn') audio.play('closeIn.land'); if (e.ability === 'crescendo') audio.play('hit.ground'); });
  on('player:whiff', (e) => { if (e.ability !== 'counterHit') audio.play('swing.miss'); });
  on('boss:hit', (e) => {
    const at = place(e.x, e.y, e.z); if (e.ability === 'counterHit') { audio.duck(1, 0.03); audio.play('counter.thud'); if (held) { held = false; soon(0.05, 'towers.shatter', atBoss()); soon(0.16, 'boss.stun', atBoss()); } return; }
    audio.play('hit.' + (WEIGHT[e.ability] || 'light'), at); if (e.crit) audio.play('hit.crit', at);
  });
  on('player:dodge', () => { if (swing && !swing.ended) swing.stop(0.05); audio.play('dodge'); });
  on('player:dodgeReady', () => { if (!won) audio.play('dodge.ready'); }); on('player:evade', () => audio.play('evade')); on('player:land', () => audio.play('land')); on('player:potion', () => audio.play('potion'));
  on('player:hit', () => audio.play('hurt')); on('player:denied', () => audio.play('ui.denied'));
  on('player:dead', () => { over = true; music.dip(0.3, 1.2); stopLoops(); if (swing) swing.stop(); });      // no death sound and no defeat sting: Patrick 2026-12-26, too cheesy for now

  // ---- the counter
  on('player:counter', () => { if (swing) swing.stop(0.02); if (!(CFG.counter.cutin && world.cutin)) audio.play('cut.hit'); });
  on('cutin:start', () => { audio.duck(0, 0.02, false); stopLoops(); const c = world.cutin; start(CUTIN, () => (c.live ? c.time : null), c.script.length / CFG.counter.length); });
  on('cutin:end', () => { audio.duck(1, 0.04); if (seq && seq.i < seq.items.length) { held = false; stopSeq(); } else if (seq) { for (const id of ['cut.held', 'cut.freeze']) if (seq.voices[id]) seq.voices[id].stop(0.05); seq = null; } });

  // ---- the boss
  on('boss:cast', (e) => { const b = world.boss.pos, q = cam.project(b.x, 2, b.z); if (Math.abs(q.x) > 1 || Math.abs(q.y) > 1) audio.play('warn.offscreen', { pan: Math.max(-0.9, Math.min(0.9, q.x)) }); });
  on('boss:counterable', () => audio.play('counter.warn'));
  let charge = []; const beat = (id, seconds) => { const v = audio.play(id, { ...atBoss(), skip: Math.max(0, BEAT[id] - seconds), when: Math.max(0, seconds - BEAT[id]) }); charge = charge.filter((q) => !q.ended); if (v) charge.push(v); };
  on('charge:start', (e) => beat('charge.rush', e.duration)); on('charge:arrive', (e) => beat('charge.form', e.duration)); on('charge:wind', (e) => beat('charge.heave', e.duration)); on('charge:cancel', () => { for (const v of charge) if (!v.ended) v.stop(0.05); charge = []; });
  on('charge:shatter', (e) => { for (const p of world.pillars) sunk.add(p); if (e.why === 'slam') soon(0.06, 'towers.shatter', atBoss()); else if (!(world.cutin && world.cutin.live)) audio.play('towers.shatter', atBoss()); });      // one sound for all of them. In the cut-in it waits for the way back
  on('boss:fire', (e) => { const id = BLOW[e.id]; if (id) audio.play(id, e.x != null ? atHazard({ ...e, shape: { type: e.shape } }) : atBoss()); if (e.id === 'overload') soon(0.2, 'boss.scatter', atBoss()); });
  // the giant tower: takes we have, played slow and low, one over the other. Over the cast the winding engine lasts as long as the bar and the drones come in three waves, each lower, with a lock as it
  // ends. Then his body scatters, two more waves climb, the last lock is on the moment the core is in its place, and the heave runs into the blow. docs/notes/foundation.md: what is still a stand-in here
  // the opening shot: the drones pour in, and the last lock is on the moment he is whole
  on('boss:assemble', (e) => { const W = e.seconds; start([[0, 'boss.scatter', '', { rate: 0.6, gain: -5 }], [0.1, 'towers.raise', '', { rate: 0.7, gain: -5 }], [W - BEAT['charge.form'] / 0.75, 'charge.form', '', { rate: 0.75, gain: -4 }], [W - 0.02, 'boss.reform', '', { gain: -3 }]].sort((a, b) => a[0] - b[0]), e.clock); });
  on('enrage:raise', (e) => { const L = e.seconds, c = world.boss.cast;
    start([[0, 'overload.wind', '', { rate: 6 / L }], [0.05, 'boss.scatter', '', { rate: 0.6 }], [0.1 * L, 'towers.raise', '', { rate: 0.7 }], [0.12 * L, 'charge.form', '', { rate: 0.6 }], [0.36 * L, 'towers.raise', '', { rate: 0.58, gain: 2 }], [0.64 * L, 'towers.raise', '', { rate: 0.48, gain: 3 }], [L - BEAT['charge.form'] / 0.6, 'charge.form', '', { rate: 0.6, gain: 2 }]].sort((a, b) => a[0] - b[0]), () => (world.boss.cast === c ? c.t : null)); });
  on('enrage:finish', (e) => start([[e.leave[0] - 0.1, 'boss.scatter', '', { rate: 0.6, gain: 1 }], [e.leave[0] + 0.5, 'towers.raise', '', { rate: 0.75, gain: 1 }], [e.climb + 0.8, 'towers.raise', '', { rate: 0.6, gain: 2 }], [e.seat - BEAT['charge.form'] / 0.7, 'charge.form', '', { rate: 0.7, gain: 2 }], [e.seat - 0.02, 'boss.reform', '', { rate: 0.8, gain: 2 }], [e.blow - BEAT['charge.heave'] / 0.8, 'charge.heave', '', { rate: 0.8, gain: 2 }]].sort((a, b) => a[0] - b[0]), e.clock));
  on('enrage:end', () => stopSeq());      // skipped: only the blow is heard
  on('enrage:blow', () => { audio.play('overload.hit', { ...atBoss(), rate: 0.7 }); audio.play('shockwave.hit', { ...atBoss(), rate: 0.6 }); soon(0.12, 'towers.shatter', { ...atBoss(), rate: 0.7 }); });
  let fall = 0, fallAt = -1; on('tower:land', (e) => { if (won) return; if (time.real - fallAt > 0.2) fall = 0; fallAt = time.real; audio.play('tower.land', { ...place(e.x, 2, e.z), when: fall * 0.045, rate: 1 - fall * 0.05 }); fall++; });   // three at once: the first on the frame, the others right behind it
  on('boss:checkOpen', () => audio.play('check.open')); on('boss:checkBroken', () => audio.play('check.broken', atBoss())); on('boss:checkFailed', () => audio.play('check.failed'));
  on('boss:stunned', (e) => { if (e.why === 'counter' && world.cutin && world.cutin.live) held = true; else soon(e.why === 'stagger' ? 0.3 : 0.12, 'boss.stun', atBoss()); });
  on('boss:recovered', () => audio.play('boss.reform', atBoss()));
  on('boss:dead', (e) => { over = won = true; music.stop(0.25); if (CFG.boss.next.music) music.load(CFG.boss.next.music); stopLoops(); if (!e.finisher) audio.play('boss.death', atBoss()); else soon(0.9, 'boss.death', atBoss()); });      // no victory sting (Patrick 2026-12-26); the boss's own collapse still sounds

  // after the kill (game/ending.js): silence; then one unbroken whirlwind (ending.rise in recipes.js) for as long as the pile climbs and becomes the snake, whose music, as it is whole, is the first thing struck.
  // From the kill on `won` keeps everything of the fight quiet that may still come due: a tower landing or sinking, the dash ready again.
  let other = false, climb = null; const rise = () => { const T = climb.clock(), k = RISE / climb.seconds; if (T != null) climb.voice = audio.play('ending.rise', { skip: T * k, rate: k }); };
  on('ending:rise', (e) => { climb = { seconds: e.seconds, clock: e.clock, voice: null }; rise(); });
  on('ending:whole', (e) => { if (climb && climb.voice) climb.voice.stop(0.1); climb = null; if (e.music && begun) { other = true; music.play(e.music); } });

  // ---- Last Light
  on('tempoBreak:start', () => { audio.duck(0.1, 0.1); start(BREAK, () => (world.player.cine ? world.player.cine.t : null)); });
  on('tempoBreak:cut', () => audio.play('break.cut')); on('tempoBreak:slice', () => audio.play('break.slice', { pan: Math.random() * 1.2 - 0.6 })); on('tempoBreak:impact', () => { audio.play('break.payoff'); audio.duck(1, 0.6); });
  on('tempoBreak:end', () => audio.duck(1, 0.1));

  // ---- the round and the interface. The music starts with the opening shot (begin) and plays on under everything: before the fight, into it, through a defeat (quieter) and the
  // next round. Only the boss's death ends it; then the next round has it from the top, also when the second boss's music is on by then.
  const carryOn = () => { if (begun && audio.ready && !music.playing && !paused) return music.play(); return false; };
  // the blow the fight begins with rings a D and an A: moved to the key of what is playing, so many semitones
  const KEY = { charge: 2, 'charge-first-mix': 2, machine: 5, requiem: -2, duel: 0 }, strike = () => audio.play('round.start', { rate: 2 ** ((KEY[music.playing] ?? 0) / 12) });
  on('round:start', () => { over = won = false; climb = null; held = false; later.length = 0; stopSeq(); stopLoops(); audio.stop(0.05, ['small', 'fx', 'boss', 'warn', 'cut']); audio.duck(1, 0.05); music.dip(1, 1.5); if (other) { other = false; music.stop(0.15); } carryOn(); });
  on('fight:engage', () => { strike(); if (world.boss.state === 'waking') audio.play('boss.reform', atBoss()); });
  on('ui:open', () => { api.pause(true); audio.play('ui.open'); }); on('ui:close', () => { audio.play('ui.close'); api.pause(false); }); on('ui:bind', () => audio.play('ui.bind')); on('ui:error', () => audio.play('ui.error'));
  audio.onReady.push(() => { if (begun && !paused && !over && world.boss.awake) strike(); });      // the first click or key: until then the browser allows no sound

  const drop = (e) => { for (const k of ['wind', 'rise', 'loop']) if (e[k]) e[k].stop(0.07); };
  const stopLoops = () => { for (const e of entries.values()) drop(e); entries.clear(); if (idle) idle.stop(0.2); idle = null; };
  // A wind-up that has to end when the warning does: it starts part of the way in when there is less time than it is long, waits when there is more,
  // and is held to the fight's clock while it plays, so slow motion slows it too and the blow still lands on its end.
  const align = (v, id, left, o) => {
    if (v && v.ended) return v; const B = audio.buffers.get(id); if (!B || !B.list.length) return null;
    if (!v) { const len = B.list[0].buffer.duration; if (left <= 0.12 || left > len + 0.02) return null; return audio.play(id, { ...o, skip: Math.max(0, len - left), rate: slow }); }
    v.setRate(Math.max(0.06, Math.min(2, slow * (1 + 2.5 * (v.len - v.pos - left))))); return v;
  };

  const api = {
    get paused() { return paused; }, entries, decoded,
    /** The music, from its very first note. Resolves when it has been handed to the sound card (true), or when the browser first allows sound and it has been then. */
    begin() { begun = true; return audio.ready ? Promise.resolve(carryOn()) : new Promise((r) => audio.onReady.push(() => r(carryOn()))); },
    /** Everything that belongs to the fight stops, and is taken up again where the fight is when it goes on. */
    pause(yes) { paused = yes; music.pause(yes); if (yes) { stopLoops(); stopSeq(); audio.stop(0.06, ['small', 'fx', 'boss', 'warn', 'cut']); } else if (climb) rise(); },
    update(dt) {
      if (paused || !audio.ready) return;
      for (let i = later.length - 1; i >= 0; i--) if ((later[i].t -= dt) <= 0) { const l = later.splice(i, 1)[0]; audio.play(l.id, l.o); }
      runSeq(); if (world.cutin && world.cutin.live) return;
      if (time.stop <= 0) slow = world.player.state === 'cine' ? 1 : Math.max(0.06, time.worldScale);      // a hit-stop is too short to bend a sound for
      audio.muffle(world.player.state === 'cine' ? 1 : slow);
      for (const h of hazards.live) {
        if (h.done || over) continue; let e = entries.get(h); if (!e) { entries.set(h, e = { wind: null, rise: null, loop: null, passed: false }); if (h.t < 0.1 && h.telegraph && h.shape.type !== 'room') audio.play('warn.tick', atHazard(h)); }
        if (!h.fired) { const left = h.telegraph - h.t, o = atHazard(h); if (h.nth && !h.late) o.gain -= 1 + 1.5 * h.nth;      // the towers of one cast form over each other: each a little under the one before
          if (WIND[h.id]) e.wind = align(e.wind, WIND[h.id], left, o); if (!h.def.check && h.shape.type !== 'room') e.rise = align(e.rise, 'warn.rise', left, o); }
        else {
          if (e.rise) { e.rise.stop(0.02); e.rise = null; } if (e.wind && !e.wind.ended) e.wind.stop(0.03);
          if (h.shape.type === 'beam') { if (!e.loop) e.loop = audio.play('beam.loop', atBoss()); else { e.loop.setPan(atBoss().pan); e.loop.setRate(Math.max(0.4, slow)); } if (h.passes > (e.passes || 0)) { e.passes = h.passes; audio.play('ring.pass'); } }      // two beams, one to either side: the drone stays with him, and each one rushes past the hero
          if (h.shape.type === 'ring' && !e.passed && h.radius > Math.hypot(world.player.pos.x - h.x, world.player.pos.z - h.z) - (h.shape.speed || 14) * 0.3) { e.passed = true; audio.play('ring.pass'); }
        }
      }
      for (const [h, e] of entries) if (h.done || !hazards.live.includes(h)) { if (e.loop) audio.play('beam.end', atBoss()); drop(e); entries.delete(h); }
      for (const p of world.pillars) if (p.sink > 0 && !sunk.has(p)) { sunk.add(p); if (!won) audio.play('tower.sink', place(p.x, 1, p.z)); }
      if (!over && world.boss.alive && (!idle || idle.ended)) idle = audio.play('boss.idle', atBoss()); else if (idle) { const q = atBoss(); idle.setPan(q.pan); idle.setRate(Math.max(0.5, slow)); }
    },
  };
  return api;
}
