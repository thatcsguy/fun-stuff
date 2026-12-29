// Tempo entry point: builds the world, runs the loop, exposes window.__tempo for tests and debugging.
import * as THREE from 'three';
import { CFG, DEBUG, params } from './config.js';
import { bus } from './bus.js';
import { createInput } from './input.js';
import { binds } from './binds.js';
import { createTime } from './time.js';
import { createRenderer } from '../render/renderer.js';
import { createArena } from '../render/arena.js';
import { createCamera } from '../render/camera.js';
import { createFx } from '../render/fx.js';
import { createCutin } from '../render/cutin.js';
import { createHeroMark } from '../render/heroMark.js';
import { createEngageRing } from '../render/engageRing.js';
import { createBossFacing } from '../render/bossFacing.js';
import { createPlayer } from '../game/player.js';
import { createStandInRig } from '../game/playerRig.js';
import { loadGlbRig } from '../game/playerRigGlb.js';
import { createQuality } from './quality.js';
import { createHeroLights, mergeLamps } from '../game/heroLights.js';
import { createBoss } from '../game/boss.js';
import { createEnding } from '../game/ending.js';
import { createTargeting } from '../game/targeting.js';
import { createHazards } from '../game/hazards.js';
import { PATTERNS, LOOP } from '../game/patterns.js';
import { ABILITIES } from '../game/abilities.js';
import { createHud } from '../ui/hud.js';
import { createFloaters } from '../ui/floaters.js';
import { createCursor } from '../ui/cursor.js';
import { createBindsPage } from '../ui/bindsPage.js';
import { createTitle } from '../ui/title.js';
import { createAudio } from '../audio/engine.js';
import { createGameAudio } from '../audio/game.js';

// The game cannot start, or cannot go on: say so over everything, and stop.
function fail(msg) {
  window.__tempoError = msg; const f = document.getElementById('fatal'), l = document.getElementById('loading'); if (l) l.remove();
  if (f && !f.classList.contains('on')) { document.body.append(f); f.style.cssText = 'position: fixed; z-index: 30; cursor: default'; f.textContent = msg; f.classList.add('on'); }      // out of the HUD, which may be hidden
}

async function boot() {
  const canvas = document.getElementById('view'), title = createTitle();
  const audio = createAudio(); let soundsMade = false; audio.prepare((k) => title.part('sounds', k)).catch((e) => console.warn('No sound:', e)).then(() => { soundsMade = true; title.part('sounds'); });   // the sounds are made while the rest loads
  const R = await createRenderer(canvas, (info) => {      // the browser has taken the graphics device away: nothing can be drawn any more, and only a new page gets it back
    R.renderer.setAnimationLoop(null); audio.off(); document.body.style.cursor = canvas.style.cursor = 'default';
    fail(`The browser has lost the graphics device, so Tempo cannot draw any more.\n\nReload the page (F5) to start again. If it happens again, close other programs that use the graphics card, or restart the browser.\n\n${info.api}: ${info.message || 'no reason given'}`);
  }), B = R.builder; title.part('renderer');
  const scene = new THREE.Scene();
  const cam = createCamera();
  const input = createInput(canvas);
  const time = createTime();

  const world = { scene, cam, camera: cam.camera, input, time, bus, renderer: R.renderer, render: R, pillars: [], enemies: [] };
  // the real arena, loaded on its own so that the game still starts without it. ?arena=grey asks for the greybox
  let arenaNote = '';
  if (DEBUG.arena !== 'grey') {
    const had = new Set(scene.children);
    try { world.arena = (await import('../render/arenaDial.js')).createDial(world); }
    catch (e) { for (const o of [...scene.children]) if (!had.has(o)) scene.remove(o); scene.fogNode = null; scene.environment = null; arenaNote = 'The arena did not load (' + (e && e.message || e) + '): showing the greybox.'; console.warn(arenaNote, e); }
  }
  if (!world.arena) world.arena = createArena(world);
  title.part('arena');
  // The effects library (src/vfx) is loaded on its own, so the game still starts if it is missing or broken: fx then falls back
  // to plain meshes. ?vfx=0 skips it on purpose.
  let vfx = null, createPost = null, vfxNote = '';
  if (DEBUG.vfx) {
    try {
      const [lib, post] = await Promise.all([import('../vfx/index.js'), import('../vfx/post.js')]);
      vfx = lib.createVfx(R.renderer, scene, cam.camera, { quality: 1 }); createPost = post.createPost;
    } catch (e) { vfx = null; createPost = null; vfxNote = 'The effects library did not load (' + (e && e.message || e) + '): showing plain stand-in effects.'; console.warn(vfxNote, e); }
  }
  world.vfx = vfx;
  world.fx = createFx(world, vfx); title.part('effects');
  world.floaters = createFloaters(cam.camera);
  world.hazards = createHazards(world);
  // the player figure: the Mixamo mannequin if its GLB is there (it is not in git), else the procedural stand-in. ?rig=proc forces the stand-in.
  let rig = null, rigNote = '';
  if (DEBUG.rig !== 'proc') { for (const file of new Set([CFG.player.model, CFG.player.fallbackModel])) { try { rig = await loadGlbRig(file, undefined, CFG.player.draw); if (rigNote) rigNote += 'using ' + file + '.'; break; } catch (e) { rigNote += file + ' did not load (' + (e && e.message || e) + '): '; console.warn(rigNote); } } if (!rig) rigNote += 'using the procedural stand-in figure.'; }
  world.targeting = createTargeting(world); title.part('hero');
  world.player = createPlayer(world, () => rig || createStandInRig());
  // the boss's picture: QUORUM, loaded on its own like the arena. ?boss=grey asks for the greybox figure
  let makeView, bossNote = '';
  if (DEBUG.boss !== 'grey') {
    const had = new Set(scene.children);
    try { makeView = await (await import('../render/bossQuorum.js')).loadQuorum(world); }
    catch (e) { for (const o of [...scene.children]) if (!had.has(o)) scene.remove(o); bossNote = 'The boss model did not load (' + (e && e.message || e) + '): showing the greybox figure.'; console.warn(bossNote, e); }
  }
  world.boss = createBoss(world, makeView); world.enemies.push(world.boss); title.part('boss');
  const heroLights = rig ? createHeroLights(rig.model, bus) : null;
  world.hud = createHud(world);
  const heroMark = world.heroMark = createHeroMark(world), cursor = createCursor(canvas), engageRing = createEngageRing(world), bossFacing = createBossFacing(world); cam.director.onLetterbox = (on) => world.hud.cinematic(on);
  const { player, boss, hud, hazards, fx, floaters } = world, sound = createGameAudio(world, audio); let musicMade = false; sound.decoded.then(() => { musicMade = true; title.part('music'); });
  boss.reset();
  // the stage of the counter's cut-in. The stand-in figure has no twin, so there the counter is the plain flash
  if (CFG.counter.cutin) { try { world.cutin = R.stage = createCutin({ renderer: R.renderer, scene, rig: player.rig, bus }); } catch (e) { console.warn('No cut-in stage: a counter is the plain flash.', e); } }
  const lamps = rig ? mergeLamps(rig.model) : null;
  const cutin = world.cutin || null; if (cutin) bus.on('cutin:start', () => hud.hide(true)), bus.on('cutin:end', () => hud.hide(false));

  R.setup(scene, cam.camera, vfx, createPost, world.arena, boss.view.createShafts); R.resize();
  // what a step of quality.js means for each of the things it touches
  const quality = createQuality({ R, apply(s, pixels) {
    const env = world.arena.env, Q = boss.view.quorum; if (R.share !== pixels) { R.share = pixels; R.resize(); }
    if (env) { if (env.mirror) env.mirror.reflector.resolutionScale = s.mirror; env.shadowEvery = s.shadows; } if (Q && Q.shards) Q.shards.echo = s.drones;
    if (vfx) for (const p of Object.values(vfx.pools)) if (p.mesh) { p.share = s.sparks; if (s.echo) p.mesh.layers.set(0); else p.mesh.layers.set(3); }      // 3: the arena's layer for what its mirror leaves out
  } });
  if (rigNote) hud.notice(rigNote);
  if (vfxNote) hud.notice(vfxNote);
  if (arenaNote) hud.notice(arenaNote);
  if (bossNote) hud.notice(bossNote);
  if (R.backend !== 'webgpu') hud.notice(DEBUG.forceGL ? 'Running on the WebGL2 fallback (?gl=1).' : 'WebGPU is not available in this browser. Running on the WebGL2 fallback: GPU particles and some effects will be missing.');

  // ---- round flow
  let over = '', overT = 0, told = true;      // told: the closing banner is up
  // A new round, from any moment of the last one, and the only place that ends it. First everyone lets go of what he holds, then the effects are cleared as a whole.
  const reset = () => {
    over = ''; told = true; overT = 0;
    hazards.clear(); time.reset(); player.reset(); boss.reset(); hazards.clear(); ending.clear();      // twice: a boss stopped in its charge lets go of a tower
    fx.clear(); floaters.clear(); heroMark.clear(); hud.clear(); bus.emit('round:start', {}); if (DEBUG.engaged) boss.engage('test');
  };
  // the fight's clock begins with the fight, and so does the arena's
  bus.on('fight:engage', () => { beat.t = beat.n = 0; if (world.arena.setBeat) world.arena.setBeat(0); });
  const ending = createEnding(world);
  const verdict = () => {          // the closing banner names the restart key, so it is written again if the binds change
    const key = binds.keyOf('restart').toUpperCase(), again = (what) => (key ? `${key} TO ${what}` : 'NO RESTART KEY SET  \u00b7  ESC TO CHOOSE ONE');
    hud.again(again('FIGHT AGAIN')); if (over === 'dead' && told) hud.banner('DEFEATED', again('TRY AGAIN'));
  };
  binds.onChange(verdict); verdict();
  bus.on('player:dead', () => { over = 'dead'; overT = 0; told = !player.watching && !cam.director.shot; verdict(); });      // killed in the middle of a shot: the banner waits until it has shown the blow
  bus.on('boss:dead', (e) => { over = 'won'; if (e.hold) time.slowmo(0.15, 0.35, 0.5); else time.slowmo(0.15, 1.2, 1.0); ending.begin(e); });      // a shorter slow motion under the giant tower, which has to come down as well

  // ---- the key bindings page. While it is open the whole fight stands still: the frame loop only draws
  const page = createBindsPage({ input, audio, bus, quality, onRestart: () => reset() });

  // ---- frame stats
  const perf = { fps: 0, ms: 0, worst: 0, frames: 0, long: [], _acc: 0, _n: 0, _worst: 0, _end: 0 };
  const info = { fps: 0, ms: 0, worst: 0, backend: R.backend, size: '', calls: 0, tris: 0, vfx: vfx ? 0 : null };

  // the arena's light for the fight's view: gone as far as the camera is in an authored shot, its pool between the boss and the hero
  const pool = { x: 0, z: 0 }, light = (dt) => { const A = world.arena, Q = boss.view.quorum, w = Math.min(1, cam.director.weight), fight = 1 - w * w * (3 - 2 * w); if (Q) { Q.fight = fight; Q.swarmQuiet = CFG.arena.stage.calm; } if (A.env && A.env.cull) A.env.cull.on = window.__tempo.ready; /* not while loading: there everything is to be drawn once */ if (!A.setStage) return; const o = CFG.arena.stage, k = 1 - Math.exp(-2.5 * dt); for (const c of ['x', 'z']) pool[c] += (boss.pos[c] + (player.pos[c] - boss.pos[c]) * o.follow - pool[c]) * k; A.setStage(fight, pool.x, pool.z, o); };
  const beat = world.beat = { t: 0, n: 0 }; let dieNow = DEBUG.pattern === 'ending';      // once, as soon as the game has begun
  let last = performance.now();
  const frame = () => {
    B.frame();
    const now = performance.now(), rawDt = (now - last) / 1000; last = now;
    const realDt = Math.min(0.05, Math.max(0.0001, rawDt));
    // long frames, and where the time went (ms), for hunting hitches. A long gap is noticed at the start of the next frame, so the work
    // listed is that of the frame before it. prevEnd = the part of the gap spent outside this function (the browser, the GPU, other programs)
    if (rawDt > 0.018 && perf._work && perf.long.length < 200) perf.long.push({ at: Math.round(now), frame: Math.round(rawDt * 1000), ...perf._work, prevEnd: +(now - perf._end).toFixed(1) });
    perf.frames++; perf._acc += rawDt; perf._n++; perf._worst = Math.max(perf._worst, rawDt * 1000);
    if (perf._acc >= 0.5) { perf.fps = perf._n / perf._acc; perf.ms = (perf._acc / perf._n) * 1000; perf.worst = perf._worst; perf._acc = 0; perf._n = 0; perf._worst = 0; }

    input.begin(now / 1000);
    for (const action of input.ui) {
      if (action === 'fps') hud.toggleFps();
      else if (action === 'restart' && (over === 'won' || (over && told))) reset();
      else if (action === 'mute') { audio.setMuted(!audio.muted); hud.toast(audio.muted ? 'Sound off' : 'Sound on'); }
      else if (action === 'menu') page.open();
    }
    if (page.isOpen) { input.end(); perf._work = null; R.render(); if (window.__tempo.ready) quality.frame(rawDt, performance.now() - now); return; }      // the picture behind the page costs what it does in the fight: automatic quality goes on judging, and the page shows what it finds
    if (input.shut && window.__tempo.ready && !cam.director.shot && cam.director.weight < 0.1) input.shut = false;      // the fight camera has the picture (almost): now what is pressed counts
    if (!told && !cam.director.shot) { told = true; verdict(); }
    if (over === 'dead' && told) { overT += realDt; if (overT > 5) reset(); }
    sound.update(realDt);
    // a cut-in has the whole screen: nothing in the fight moves under it, and what is pressed waits for its end
    if (cutin && cutin.live) { input.keep(rawDt); if (cutin.update(realDt)) { cursor.set('none'); input.end(); perf._work = null; R.render(); return; } }

    time.shot = cam.director.timeScale; const step = time.step(realDt); if (player.moment || player.riposte) input.keep(rawDt); else if (time.shot < 1) input.keep(realDt * (1 - time.shot));
    // a shot may slow the fight and still let the effects and the boss's figure move (a counter); the figure waits for the fight to move at all
    const pictures = cam.director.pictures, figure = pictures != null && step.world > realDt * 0.01 ? Math.max(step.world, realDt * pictures) : step.world;
    const t1 = performance.now(); if (intro) shape(intro); ending.update(realDt); if (dieNow && window.__tempo.ready && !cam.director.shot && !(cam.director.weight > 0)) window.__tempo.debug.ending();
    player.update(step.player, realDt);
    if (heroLights) heroLights.update(realDt, player, cam.director.weight); if (lamps) lamps.update();
    const t2 = performance.now();
    boss.update(step.world, player.state === 'cine' ? realDt * 0.4 : figure);
    hazards.update(step.world);
    // Effects live in world time: they slow with slow motion and freeze in a hit-stop. The Last Light cinematic stops the world
    // but its own effects must keep moving, so there they run on real time (and still catch on its hit-stops).
    fx.update(player.state === 'cine' ? realDt * (time.stop > 0 ? 0.08 : 1) : pictures != null ? realDt * pictures : step.world, realDt);
    // the arena runs on world time like the effects, and on real time in the cinematic. Its beat is the fight's clock
    const arenaDt = player.state === 'cine' ? realDt : step.world; beat.t += arenaDt * CFG.beat.bpm / 60;
    if (Math.floor(beat.t) !== beat.n) { beat.n = Math.floor(beat.t); if (world.arena.setBeat) world.arena.setBeat(beat.n); bus.emit('beat', { n: beat.n }); }
    if (world.arena.update) world.arena.update(arenaDt, realDt);
    cam.update(realDt, player.pos, world); light(realDt); heroMark.update(realDt); engageRing.update(realDt); bossFacing.update(realDt); cursor.set(player.state === 'cine' || player.watching ? 'none' : player.target ? 'boss' : 'floor');
    floaters.update(realDt); if (intro) { hud.opening(intro.h.done ? -1 : intro.h.t * intro.speed); if (intro.h.done) formed(true); }
    const t3 = performance.now();

    info.fps = perf.fps; info.ms = perf.ms; info.worst = perf.worst; info.size = `${canvas.width}x${canvas.height}${quality.step ? '  ' + quality.name : ''}`;
    hud.update(realDt, info);
    input.end();
    const t4 = performance.now();
    R.render();
    const t5 = performance.now();
    perf._end = t5; perf._work = { player: +(t2 - t1).toFixed(1), world: +(t3 - t2).toFixed(1), hud: +(t4 - t3).toFixed(1), render: +(t5 - t4).toFixed(1) }; if (window.__tempo.ready) quality.frame(rawDt, t5 - now);
    const ri = R.renderer.info && R.renderer.info.render;
    if (ri) { info.calls = ri.drawCalls ?? 0; info.tris = ri.triangles ?? 0; }
    if (vfx && perf.frames % 20 === 0) info.vfx = fx.particles();
  };

  // ---- the opening shot, once per visit, as long as the first four bars of the music (CFG.fight.opening). From behind the hero: an empty floor, and drones that pour in from all sides. In the middle of
  // the second bar to a place close under the whirlwind they make; on the third's he is whole, with his name; half a bar on, from behind the hero again, he stands before the open eye. Then the camera goes to its place in the fight and is there with the fifth bar. Enter, and nothing
  // else, cuts it short: whatever the moment, he stands there whole and the eye outside is as it is in the fight.
  let intro = null;      // the shot while it runs, and how much faster than it should: the name card goes by it
  // where the shot has got to, for the boss and the eye: both go by its clock
  const shape = (q) => {
    const t = q.h.t * q.speed, F = CFG.fight.forming, E = F.eye, up = (a, b) => { const x = Math.max(0, Math.min(1, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
    if (q.form) q.form.seek(t); if (world.arena.setEye) world.arena.setEye(E.slit + (E.wide - E.slit) * (0.62 * up(0.5, F.whole - 0.1) + 0.38 * up(F.whole - 0.22, F.whole + 0.06)));
    if (!q.whole && t >= F.whole) { q.whole = true; if (world.arena.pulse) world.arena.pulse(1.6); if (world.arena.strike) world.arena.strike(0.5, 0.3); if (q.speed === 1) cam.shake(0.3); }
  };
  const formed = (slowly) => { if (!intro) return; if (intro.form) intro.form.finish(); if (world.arena.setEye) world.arena.setEye(CFG.fight.forming.eye.rest, slowly ? CFG.fight.forming.eye.back / intro.speed : 0); intro = null; world.forming = false; };
  const opening = (speed = 1) => {
    formed();
    const H = boss.height / 14.4, B = boss.pos, P = CFG.fight.start, at = (x, y, z) => new THREE.Vector3(B.x + x * H, y * H, B.z + z * H), by = (x, y, z) => new THREE.Vector3(B.x + x, y, B.z + P + z), F = CFG.fight.forming, cut = F.cut / speed, whole = F.whole / speed, wide = F.wide / speed, leave = F.leave / speed;
    const h = cam.director.play({ letterbox: true, late: 0.35, in: 0, out: (CFG.fight.opening - CFG.fight.forming.leave) / speed, drift: 0.03, duration: CFG.fight.forming.leave / speed, keys: [
      { t: 0, fov: 37, pos: by(1.6, 1.7, 14.5), look: at(0.4, 10.6, 0), ease: 'linear' }, { t: cut, fov: 35, pos: by(1.2, 1.9, 11), look: at(0.2, 10.6, 0), ease: 'linear' },
      { t: cut, cut: true, fov: 46, pos: at(-2.6, 1.2, 23), look: at(0, 7.2, 0) }, { t: whole, fov: 44, pos: at(-1.6, 1.5, 21), look: at(0, 8.0, 0), ease: 'in' }, { t: wide, fov: 43, pos: at(-1.1, 1.7, 22), look: at(0, 8.3, 0), ease: 'out' },
      { t: wide, cut: true, fov: 35, pos: by(1.1, 1.8, 11.5), look: at(0.2, 10.8, 0) }, { t: leave, fov: 35, pos: by(0.8, 2.1, 13.5), look: at(0.1, 10.6, 0), ease: 'linear' } ] });
    intro = { h, speed, whole: false, form: boss.view.assemble ? boss.view.assemble({ seconds: CFG.fight.forming.whole }) : null }; world.forming = true; shape(intro);
    if (speed === 1) { const q = intro; bus.emit('boss:assemble', { seconds: CFG.fight.forming.whole, clock: () => (intro === q ? q.h.t : null) }); } return h;
  };
  // The click on the title. The browser opens the sound output on it, which takes some hundredths of a second; the music and the shot then begin together.
  const start = async () => {
    await Promise.race([sound.begin(), new Promise((r) => setTimeout(r, 700))]);       // no sound at all must not hold the game back
    const h = opening(); title.leave(); window.__tempo.ready = true; window.__tempo.startedAt = performance.now();
    const skip = (e) => { if (h.done) window.removeEventListener('keydown', skip, true); else if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !e.repeat) { window.removeEventListener('keydown', skip, true); h.stop(0.45); hud.opening(-1); formed(); } };
    window.addEventListener('keydown', skip, true);
  };

  // ---- debug handle
  const snap = (v) => ({ x: +v.x.toFixed(3), y: +v.y.toFixed(3), z: +v.z.toFixed(3) });
  window.__tempo = {
    ready: false, quality, title, backend: R.backend, revision: THREE.REVISION, world, player, boss, cam, time, bus, hazards, fx, vfx, cutin, perf, audio, sound, heroLights, heroMark, engageRing, bossFacing, cursor, input, binds, page, CFG, DEBUG, PATTERNS, LOOP, ABILITIES, params,
    // A plain snapshot, safe to pass out of the page.
    state() {
      return {
        backend: R.backend, arena: world.arena.name, bossView: boss.view.quorum ? 'quorum' : 'grey', beat: beat.n, vfx: !!vfx, post: R.post ? 'vfx' : R.pipeline ? 'bloom' : 'none', particles: fx.particles(), over, ending: ending.step, engaged: boss.awake, shut: input.shut, paused: page.isOpen, fps: perf.fps, ms: perf.ms, frames: perf.frames, timeScale: time.worldScale,
        player: { pos: snap(player.pos), yaw: player.yaw, rigYaw: player.rigYaw, hp: player.hp, state: player.state, action: player.action ? player.action.id : '', grounded: player.grounded,
          dodgeReady: player.t >= player.dodge.readyAt, follow: player.follow, shift: player.slot('shift').form, potions: player.potion.charges, cds: { ...player.cds }, combo: player.combo.step, goal: player.goal ? snap(player.goal) : null, cursor: snap(player.cursor), target: !!player.target, gap: player.target ? +player.gap.toFixed(2) : null, hidden: heroMark.hidden, parry: player.parryActive, clip: player.rig.name, stats: JSON.parse(JSON.stringify(player.stats)) },
        boss: { hp: boss.hp, maxHp: boss.maxHp, stagger: boss.stagger, check: boss.check ? { t: +boss.check.t.toFixed(2), window: boss.check.window, need: boss.check.need } : null, state: boss.state, enraged: boss.enraged, exposed: boss.exposed ? +boss.exposed.left.toFixed(2) : 0, cast: boss.cast ? boss.cast.id : '', counterable: boss.counterable, yaw: boss.yaw, stats: { ...boss.stats } },
        cam: { pos: snap(cam.camera.position), quat: cam.camera.quaternion.toArray().map((q) => +q.toFixed(5)), dist: cam.dist, fov: cam.camera.fov, shot: !!cam.director.shot, weight: cam.director.weight },
        hazards: hazards.live.map((h) => ({ id: h.id, type: h.shape.type, t: +h.t.toFixed(2), fired: h.fired })), pillars: hazards.pillars.length, fx: fx.count,
        held: [...input.down],
      };
    },
    debug: {
      reset,
      pattern: (id) => boss.forcePattern(id),
      engage: () => boss.engage('test'),
      enrage: () => boss.forcePattern('enrage'),      // straight to the end of the phase
      teleport: (x, z, y = 0) => { player.pos.set(x, y, z); player.goal = null; cam.snap(player.pos, world); },
      face: (yaw) => { player.yaw = player.rigYaw = yaw; },
      setHp: (v) => { player.hp = Math.max(1, Math.min(player.maxHp, v)); },
      setBossHp: (v) => { boss.hp = Math.max(1, Math.min(boss.maxHp, v)); },
      ending: () => { dieNow = false; if (!over) { if (Math.hypot(player.pos.x, player.pos.z) > 8) { player.pos.set(0, 0, 5.6); player.yaw = player.rigYaw = Math.PI; player.goal = null; cam.snap(player.pos, world); } boss.takeHit(1e9); } },      // he dies on the spot, and what follows on it
      phase: (n, seconds = 5) => { if (world.arena.setPhase) world.arena.setPhase(n, seconds); },   // the look only: the fight has no phases yet
      god: (on) => { DEBUG.god = !!on; },
      tower: (x, z) => { const o = boss.view.towers || { radius: PATTERNS.towers.shape.pillarRadius, height: 13 }; hazards.pillars.push({ x, z, r: o.radius, h: o.height, mesh: null, sink: 0 }); },      // one that stands at once, without its picture: for the tests
      bossIdle: (on) => { DEBUG.bossIdle = !!on; },
      events: (type) => bus.recent.filter((e) => !type || e.type === type).map((e) => ({ type: e.type, t: e.t, data: e.data })),
    },
  };

  // warm-up: draw every effect and telegraph variant once, out of sight, so no shader is built mid-fight
  const CUTS = 12, SHADERS = 175;   // the cut-in's moments; about how many pipelines there are, for the bar
  const drawn = () => new Promise(requestAnimationFrame), marks = [heroMark, engageRing, bossFacing];
  // The pipelines are built on other threads, and what is not built yet is not drawn (render/build.js). So the warm-up is played again until a round of it finds everything there.
  const bar = (round) => { const n = Math.max(SHADERS, B.asked); title.part('warm', Math.min(0.99, 0.9 * B.built / n + 0.09 * round)); if (performance.now() > 6000 && B.busy) title.say(`BUILDING SHADERS  \u00b7  ${B.left} LEFT  \u00b7  ${Math.round(performance.now() / 1000)} S`); };      // the long ones take seconds each: the clock shows that it is not stuck
  // What is made once and kept came out empty while its pipelines were missing: the boss's first step, the clouds, what metal reflects
  // Nothing is drawn while it only waits: on a slow machine the frames would take the processor away from the building
  const built = async () => { if (!B.busy) return; await R.renderer.setAnimationLoop(null); for (let n = -1, at = 0; B.busy; await drawn()) { bar(0); if (B.built !== n) { n = B.built; at = performance.now(); } else if (performance.now() - at > 120000) { console.warn('A pipeline is still not built after two minutes: going on without it.'); break; } } await R.renderer.setAnimationLoop(frame); };
  // The reflections have half a dozen shaders of their own, and on a slow machine only one new thing gets into a frame: so these are made over and over until nothing is missing, and not once in every round, which took five rounds more
  const again = async () => {
    const q = boss.view.quorum, e = world.arena.env; if (e) e.clouds.refresh();      // first: they are in what is reflected
    for (let i = 0; i < 16; i++) { const had = B.news; B.frame(); if (q) q.prime(); if (e) e.bakeEnvironment(); if (B.news === had) break; await built(); await drawn(); }
  };
  const warmUp = async (round) => {
    const t0 = perf.frames; let cut = 0;
    fx.warm(true, player.rig.root); hazards.warm(true); if (!round) hud.warm(true); for (const m of marks) m.warm(true); boss.view.warm?.(true);
    ['', 'crit', 'big', 'hurt', 'heal', 'note'].forEach((cls, i) => floaters.spawn({ x: -5 + i * 2, y: 3 + i, z: 0 }, '1234', cls));
    if (!round) await R.renderer.setAnimationLoop(frame);
    while (perf.frames - t0 < 24 || (cutin && cut < CUTS) || !hud.warmed || !fx.warmed || !soundsMade || !musicMade) {
      if (cutin && cut < CUTS && perf.frames - t0 > cut) cutin.warmAt(cut++ / (CUTS - 1));
      bar(round ? 1 : 0); await drawn();
    }
    await built();
  };
  // Behind the title, in turn: the warm-up; the opening shot, quickly, so that what it is first to show is built as well; then its first view, held until the frames run
  // evenly. Only then does the title ask for the click, and nothing but the click starts the game. ?intro=0 (the tests) does without all but the warm-up.
  const t0 = perf.frames, rounds = window.__tempo.rounds = [];      // rounds: how many new things each asked for
  for (let n = 0; n < 8; n++) { if (n) await again(); B.news = 0; await warmUp(n); rounds.push(B.news); if (!B.news) break; }
  title.say('LOADING'); window.__tempo.warmFrames = perf.frames - t0; title.part('warm');
  fx.warm(false); hazards.warm(false); hud.warm(false); for (const m of marks) m.warm(false); boss.view.warm?.(false); floaters.clear(); fx.ambience(); if (DEBUG.engaged) boss.engage('test');
  if (!DEBUG.intro) { B.finish(); title.leave(); sound.begin(); setTimeout(() => { input.shut = false; window.__tempo.ready = true; }, 340); return; }
  for (let n = 0; n < 4; n++) { B.news = 0; opening(8); while (cam.director.shot || cam.director.weight > 0) await drawn(); await built(); rounds.push(B.news); if (!B.news) break; await again(); }
  B.finish();
  for (let i = 0; i < 6; i++) await drawn();
  opening(1e-4);                                                                    // as good as standing still
  for (let even = 0, last = performance.now(), from = last; even < 45 && last - from < (quality.log.length ? 9000 : 6000);) { await drawn(); const now = performance.now(), w = perf._work; even = now - last < 21 ? even + 1 : 0; if (w && quality.frame((now - last) / 1000, w.player + w.world + w.hud + w.render)) even = 0; last = now; }      // a machine too slow for this picture is given a lighter one here. One that is still not even after six seconds, or nine if there was something to try, never will be
  title.part('opening'); await title.ask(); await start();
}

boot().catch((e) => {
  console.error(e);
  fail(`Tempo could not start.\n\n${e && (e.stack || e.message) || e}`);
});
