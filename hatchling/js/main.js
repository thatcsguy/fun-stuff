// Hatchling: boot, zone changes, player, and the main loop. Zone behaviour is in js/zones/.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { G, OPT, patch, noise2DS, noise3DS, clamp, damp, lerp, smooth, angDelta } from './glsl.js';
import { Stage, QUALITY } from './render.js';
import { wake } from './bench.js';
import { Projection } from './projection.js';
import { Dust } from './dust.js';
import { Sky } from './sky.js';
import { Walker } from './physics.js';
import { Robot, makeKeeperS } from './robot.js';
import { Hatchling } from './hatchling.js';
import { Pour } from './pour.js';
import { CameraRig } from './camera.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { Music } from './music.js';
import { Hint } from './hint.js';
import * as standins from './standins.js';
import { Zone } from './zone.js';
import { mergeS, fuseRig } from './merge.js';
import { bar, breathe, idle, inLine, run } from './slice.js';
import { record, replay, settled, shaders, shoot } from './prepare.js';
import { warm, flightPictures } from './warm.js';
import { fetchGlb, optional, trouble, lap } from './load.js';
import { Pace, choose, guard, resume, resumed, sitOut, fellLately } from './pace.js';
import { buildTestRoom } from './testroom.js';
import observatory from './zones/observatory.js';
import city from './zones/city.js';
import tower from './zones/tower.js';

const ZONES = { observatory, city, tower };

const Q = new URLSearchParams(location.search), $ = (s) => document.querySelector(s), V = (x, y, z) => new THREE.Vector3(x, y, z);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('hatchling.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('hatchling.' + k, JSON.stringify(v)); } catch { /* private window */ } } };

// What a load consists of, by how long each part usually takes (tenths of a second, high, RTX 3080 Ti). bar (js/slice.js) sends `hatchling:load`, 0 to 1, and js/ui.js fills its lamp with it
const PARTS = { first: { bytes: 12, card: 5, stage: 6, parse: 3 }, zone: { bytes: 6, parse: 5, build: 4, things: 4, flight: 0, merge: 3, pictures: 4, shaders: 14, objects: 8, rooms: 2 }, observatory: { rooms: 9 }, city: { things: 8 }, tower: { flight: 22 } };
const files = new Map(); addEventListener('hatchling:bytes', (e) => { const { url, got, of } = e.detail; files.set(url, Math.min(1, got / (of || 2.2e7))); let s = 0; for (const v of files.values()) s += v; bar.at('bytes', s / Math.max(files.size, bar.files || 1)); });
// low keeps every picture at half size, a quarter of the graphics memory. Medium does it to relief and roughness, and to colours over 1024, but not to the characters or to what one stands in front of
let small = false, trim = false; const HERO = /egg|globe|dial|glow|marks|greatlamp|figure|reel/i;
async function halve(g, all = true) {
  const seen = new Map(), keep = new Set(); for (const s of g.scenes) s.traverse((o) => { for (const m of [].concat(o.material || [])) for (const k in m) { const t = m[k]; if (!t || !t.isTexture || !t.source.data || !(t.source.data.width > 600)) continue; if (all || (!HERO.test(m.name) && (/normal|rough|metal|ao/i.test(k) || t.source.data.width > 1100))) seen.set(t.source, t); else if (HERO.test(m.name)) keep.add(t.source); } }); for (const s of keep) seen.delete(s);
  for (const [s] of seen) { await breathe(); const i = s.data; try { const b = await createImageBitmap(i, { resizeWidth: i.width >> 1, resizeHeight: i.height >> 1, resizeQuality: 'medium', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); s.data = b; if (i.close) i.close(); } catch (e) { console.info('[load] picture kept whole:', e.message); } }
}
let decoder; // glbs may be meshopt-compressed
// every part of a file waits its turn, so that reading one never holds the page up. The loader gives out names in the order things are ready, and a camera ready before its node would take the node's name:
// so scenes and nodes have theirs before anything is read
const pieces = (say) => (P) => { const unique = P.createUniqueName.bind(P), list = (L) => (L || []).map((n) => (n.name ? unique(n.name) : '')), scenes = list(P.json.scenes), nodes = list(P.json.nodes); let mine = null; P.createUniqueName = (n) => mine ?? unique(n); for (const [f, L] of [['loadScene', scenes], ['_loadNodeShallow', nodes]]) { const go = P[f].bind(P); P[f] = (i) => { const was = mine; mine = L[i]; try { return go(i); } finally { mine = was; } }; }
  const get = P.getDependency.bind(P), mem = new Map(); let n = 0, all = 0; P.getDependency = (t, i) => { const k = t + i; if (!mem.has(k)) { all++; mem.set(k, inLine().then(() => get(t, i)).then(async (r) => { await inLine(); if (say) say(++n / Math.max(all, 40)); return r; })); } return mem.get(k); }; return { name: 'pieces' }; };
async function parseGlb(buf, url, say) { if (!buf) return null; try { if (decoder === undefined) decoder = await optional('three/addons/libs/meshopt_decoder.module.js', 'MeshoptDecoder'); if (decoder && !decoder.busy) { decoder.busy = true; try { decoder.useWorkers(2); } catch { /* on the page, then */ } } const L = new GLTFLoader(); L.register(pieces(say)); if (decoder) L.setMeshoptDecoder(decoder); const g = await L.parseAsync(buf, url.replace(/[^/]*$/, '')); if (small) await halve(g); else if (trim && !/characters/.test(url)) await halve(g, false); return g; } catch (e) { console.warn(`could not read ${url}:`, e.message); return null; } }

class Game {
  constructor() { this.control = false; this.fades = { main: 0, fall: 1, end: 1 }; this.paused = false; this.started = false; this.idle = 0; this.auto = false; this.aim = null; this.time = 0; this.frames = []; this.hitches = []; this.hooks = new Set(); this.flags = {}; this.beat = null; this.riding = this.held = this.takeover = false; this.speed = clamp(+(Q.get('speed') || 1), 1, 12) | 0; this.pre = new Map(); }
  // for tests and other modules: where things stand
  get state() { const z = this.zone, R = this.robot, P = this.pet; return { ready: !!this.ready, loading: !!this.loading, zone: z && z.def.id, grey: !!(z && z.grey), beat: this.beat, next: z && z.next(), control: this.control, lamp: +R.level.toFixed(3), dark: +R.dark.toFixed(2), whale: P.g.visible ? { growth: +P.growth.toFixed(3), length: +P.len.toFixed(2), mode: P.mode } : null, riding: this.riding, flying: this.takeover, lastCall: !!this.lastCall, ended: !!this.ended, hint: this.hint.shown, playing: this.music.playing }; }
  get whale() { return this.pet; }
  async boot() {
    Audio.wake(); const card = wake();
    bar.files = 3; bar.begin({ ...PARTS.first, ...PARTS.zone, ...PARTS[Q.get('zone')] || PARTS.observatory }); const early = ['robot', 'whale'].map((n) => { const u = `assets/characters/${n}.glb`; return fetchGlb(u, true).then((b) => () => parseGlb(b, u)); }); early.forEach((p) => p.catch(() => {})); // on their way while the graphics card is being got ready
    const pick = this.pick = await choose(Q, store), q = this.qName = pick.name, cv = $('#gl'); if (pick.soft) Object.assign(QUALITY.low, { scale: .34, ao: 1, steps: 4, dust: 200, lights: 2, lamp: 512 }); /* no graphics card at all: as little as still looks like the game */ const back = this.back = Q.has('beat') ? null : resume(); cv.addEventListener('webglcontextcreationerror', (e) => { this.blocked = /block/i.test(e.statusMessage); }); bar.at('card'); G.uNoise.value = await run(noise2DS()); G.uNoise3.value = await run(noise3DS()); await breathe();
    const b = Q.get('beat'), known = (z) => ZONES[z].beats.some((q) => q.id === b); let id = back ? back.zone : ZONES[Q.get('zone')] ? Q.get('zone') : b && !known('observatory') ? Object.keys(ZONES).find(known) || 'observatory' : 'observatory'; { const s = !back && !b && !Q.has('zone') && window.ui && ui.saved && ui.saved(); if (ZONES[s]) id = s; } if (Q.get('room') !== 'test' && !Q.has('grey')) this.pre.set(id, fetchGlb(ZONES[id].glb));
    lap('page, modules, measuring the graphics card'); await card; await breathe(); { const o = cv.getContext('webgl2', { alpha: true, depth: true, stencil: false, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false }); if (o) { await idle(o); for (const n of o.getSupportedExtensions() || []) { if (/^(EXT_color_buffer|OES_texture_float|WEBGL_clip|WEBGL_multis|WEBGL_render|EXT_texture_filter|KHR_parallel|EXT_disjoint)/.test(n)) o.getExtension(n); await breathe(); } } } /* the very one three.js will ask for: got here first, its parts take their turns */ const st = this.stage = new Stage(cv, QUALITY[q]); this.input = new Input(cv); this.audio = new Audio(); { const a = this.audio, go = a.start; a.start = function () { try { go.call(a); } catch (e) { console.warn('[sound] none:', e); a.ok = false; } }; } /* a game without sound rather than no game */ this.music = new Music(this.audio); this.hint = new Hint($('#hint')); this.audio.onReady = () => this.music.enter(this.zone ? this.zone.def.music || [] : []); st.q.name = q; small = OPT.plain = q === 'low'; trim = q === 'med'; this.size(); await breathe(); this.pace = new Pace(this, pick.auto, store, pick.gpu); guard(this, cv, store); if (Q.has('trace')) optional('./trace.js', 'makeTrace').then((f) => { if (f) this.trace = f(this); }); this.audio.vol = store.get('vol', 1); this.input.sens = store.get('sens', 1);
    const gl = st.renderer.getContext(), env = this.envScene(); this.pm = new THREE.PMREMGenerator(st.renderer); await idle(gl); await st.prepare(); bar.at('stage', .3); st.scene.environment = this.baseEnv = (await replay(st.renderer, record(st.renderer, () => this.pm.fromScene(env, .02)))).texture; bar.at('stage', .6);
    this.sky = new Sky(st.scene); this.projection = await replay(st.renderer, record(st.renderer, () => new Projection(st.renderer, st.q))); bar.at('stage', .9); this.sky.onStrike = (k) => this.audio.thunder(k * .8);
    await breathe(); this.robot = new Robot(st.scene, st.q); await breathe(); this.pet = new Hatchling(st.scene, null); this.pet.sfx = (k) => { if (k === 'answer' && this.sing()) return; this.audio.chirp(k, 0, Math.min(1.9, this.pet.len)); }; this.robot.stepCb = (r) => this.audio.step(r); await breathe(); this.pourFx = new Pour(st.scene); this.dust = new Dust(st, st.q.dust); this.cam = new CameraRig(st, []);
    if (Q.get('room') !== 'test') this.prefetch(id);
    lap('stage'); const [rb, wh] = await Promise.all([...early.map((p) => p.then((f) => f())), this.music.load()]); await this.audio.prepare(); lap('characters'); bar.at('stage'); await breathe(); await this.dress(rb, wh); await breathe(); lap('dressing');
    this.bind(); this.size(); addEventListener('resize', () => this.size()); this.timer();
    await this.loadZone(id); if (back) { if (back.growth) this.pet.setGrowth(back.growth); if (back.used) this.hint.used = back.used; if (this.def.beats.findIndex((q) => q.id === back.beat) > 0) { this.jump(back.beat); if (back.pos) this.placeAt(V(...back.pos), back.yaw); this.robot.setLampLevel(back.level); } else this.back = null; } resumed(); /* the place is only given up once we are back in it */ $('#load').classList.add('off'); if (b) { this.begin(false); this.jump(b); } else $('#start').classList.remove('off');
    this.last = performance.now(); this.stats = Q.has('stats') ? $('#stats') : null; if (this.stats) { this.stats.hidden = false; this.timer(); } requestAnimationFrame((t) => this.frame(t)); this.ready = true;
  }
  // the real characters, when they and the modules that dress them exist
  async dress(rb, wh) {
    if (rb) { const f = await optional('./robot-lamp.js', 'dressRobot'); try { if (f) { const D = f(rb, { patch, quality: this.stage.q.name }); this.robot.useDressed(D); fuseRig(D.group, (o) => /^robot_/.test(o.material.name)); this.robot.dressedAs = D; } else this.robot.useGltf(rb); } catch (e) { console.warn('[robot]', e); } }
    if (wh) { const f = await optional('./whale-glass.js', 'dressWhale'); try { this.pet.useGltf(wh, f && ((g, o) => f(g, { ...o, quality: this.stage.q.name }))); } catch (e) { console.warn('[whale]', e); } }
  }
  // ---- zones -------------------------------------------------------------
  prefetch(id) { const d = ZONES[id]; if (d && !this.pre.has(id) && !Q.has('grey')) this.pre.set(id, fetchGlb(d.glb)); if (d) this.music.preload(d.music || []); }
  // Only one zone is ever in memory: the old one is thrown away before the new one is read.
  async loadZone(id) {
    const def = ZONES[id], st = this.stage, gl = st.renderer.getContext(), t0 = performance.now(); this.loading = true; if (this.pace) this.pace.rise(); this.going = id; this.control = this.auto = this.riding = this.held = this.takeover = this.lastCall = this.falling = false; this.aim = null; this.pourL = null; this.pourOn = false; this.hooks.clear(); this.flags = {};
    if (this.zone) { this.zone.dispose(); this.zone = null; this.realEnv = false; st.scene.environment = this.baseEnv; st.vol.uSunMap.value = null; st.vol.uSunCol.value.set(0, 0, 0); G.uProjOn.value.set(0, 0, 0); G.uHallFill.value.setRGB(0, 0, 0); this.projection.on = 0; }
    if (!bar.parts) { bar.files = 1; files.clear(); bar.begin({ ...PARTS.zone, ...PARTS[id] }); } await breathe(); let gltf = null, test = Q.get('room') === 'test' && id === 'observatory'; if (!test && !Q.has('grey')) { const p = this.pre.get(id); this.pre.delete(id); const b = (p && await p) || await fetchGlb(def.glb, true); bar.at('bytes'); gltf = await parseGlb(b, def.glb, (k) => bar.at('parse', k)) || await parseGlb(await fetchGlb(def.glb, true, 'reload'), def.glb); }
    lap('zone file'); if (!gltf) { if (!test && !Q.has('grey')) console.warn(`${def.glb} not found: using plain blocks`); gltf = def.grey ? def.grey() : buildTestRoom(); gltf.grey = true; if (!def.grey) gltf.test = true; } if (small) { const fine = []; gltf.scene.traverse((o) => { if (o.userData.lod === 'high') fine.push(o); }); for (const o of fine) o.removeFromParent(); } if (def.prepare) def.prepare(gltf); bar.at('parse'); await breathe();
    if (OPT.stars !== !!def.dome || OPT.plain !== small) { OPT.stars = !!def.dome; OPT.plain = small; st.scene.traverse((o) => { for (const m of [].concat(o.material || [])) m.needsUpdate = true; }); }
    this.def = def; this.room = gltf.grey ? 'test' : 'glb'; const z = new Zone(def, gltf, this); await run(z.build()); this.zone = z; z.grey = !!gltf.grey; bar.at('build'); await breathe(); lap('zone built'); this.player = new Walker(z.col); const C = this.cam; C.cols = [z.col, z.camCol]; C.shot = C.track = C.focus = C.nook = null; C.pull = 0; C.rise = null; this.pet.col = z.col; this.pet.carry(null); this.pet.clipT = null; this.pet.point = null; this.robot.sit = 0;
    const ctx = { renderer: st.renderer, scene: st.scene, camera: st.camera, quality: st.q, stage: st, game: this };
    if (z.waters.length) { const f = await optional('./water.js', 'makeWater'), v = await optional('./water.js', 'wavesS'); if (v) await run(v(st.renderer)); for (const m of z.waters) { await breathe(); let w = null; try { w = f && f(m, ctx); } catch (e) { console.warn('[water]', e); } w = w || standins.water(m, ctx); if (w.set && def.water) w.set(def.water); if (w.follow) w.follow(this.pet.g, { radius: .5 }); z.live.push(w); if (w.splash || w.pour) z.wet = w; } }
    if (Object.keys(z.plays).length) { const f = await optional('./shadowplay.js', 'makeShadowplay'); for (const n in z.plays) { const p = z.plays[n]; if (!p.mesh) continue; await breathe(); try { p.fx = f && f(p.mesh, p.reel, ctx); } catch (e) { console.warn('[shadowplay]', e); } if (!p.fx) p.fx = standins.shadowplay(p.mesh, p.reel); z.live.push(p.fx); } }
    lap('water, plays'); let nk = 0; for (const k of z.keepers) { try { const m = await run(makeKeeperS(k.pose, this.robot.dressedAs)); bar.at('things', ++nk / (z.keepers.length + 1)); k.node.updateWorldMatrix(true, false); m.position.setFromMatrixPosition(k.node.matrixWorld); m.quaternion.setFromRotationMatrix(k.node.matrixWorld); m.rotateY(Math.PI); /* an empty looks along its -Z, the robot's front is +Z */ m.traverse((o) => { if (o.isMesh && this.robot.dressedAs) o.userData.shared = true; }); z.own(m); k.model = m; } catch (e) { console.warn('[keeper]', e); } }
    for (const n in z.plays) { const f = z.plays[n].fx; await breathe(); if (f && f.warm) (z.undo = z.undo || []).push(await replay(st.renderer, record(st.renderer, () => f.warm()))); } await breathe(); if (def.setup) await def.setup(z); bar.at('things'); await breathe(); if (id === 'tower') { const f = await optional('./flight.js', 'prepareFlight'); if (f) try { await f(this, (k) => bar.at('flight', k * .9)); await flightPictures(this); } catch (e) { console.warn('[flight]', e); } bar.at('flight'); } st.camera.far = def.far || Math.max(2000, z.vistaBox.isEmpty() ? 0 : z.vistaBox.getSize(V()).length() * 1.2 + 500); st.camera.updateProjectionMatrix();
    this.robot.dark = this.robot.darkT = 0; this.robot.wake = 1; this.robot.lamp = 1; this.robot.setLampLevel(def.level ?? 1); if (def.growth) this.pet.setGrowth(Math.max(def.growth, this.pet.growth)); if (id === 'observatory') this.pet.reset(); if (def.nook && z.node(def.nook.at) && !gltf.test) C.setNook(z.spawn, z.spawnYaw, def.nook);
    lap('keepers, setup, flight'); { const mv = new Set(); for (const c of z.clips) for (const t of c.tracks) { const n = z.root.getObjectByName(THREE.PropertyBinding.parseTrackName(t.name).nodeName); if (n) mv.add(n); } z.merged = Q.has('nomerge') ? 0 : await run(mergeS(z, (o) => { if (o.userData.vista) return true; for (let p = o; p && p !== z.root; p = p.parent) if (mv.has(p) || z.gates[p.name] || z.plays[p.name] || p.name === 'egg' || /^(vista|water)_/i.test(p.name)) return true; return false; })); bar.at('merge', .8); await breathe();
      // what stands outside the hall can throw no shadow from the projector. On low, neither do fine brasswork and whoever walks about: it is redrawn too rarely there
      // low, outdoors: stone and rock throw shadows, metalwork does not. The sun's and the lamp's take turns too (see frame)
      if (!z.pl && st.q.name === 'low') z.scene.traverse((o) => { if (!o.isMesh || !o.castShadow || !/brass|iron|verdi|scales|glass/.test(o.material.name + o.name)) return; for (let p = o; p; p = p.parent) if (p === this.robot.g || p === this.pet.g) return; o.castShadow = false; });
      if (z.pl) { const b = new THREE.Box3(), c = V(), low = st.q.name === 'low', every = []; z.scene.traverse((o) => every.push(o)); const sort = (o) => { if (!o.isMesh || !o.castShadow || o.userData.ghost || z.small.includes(o) || o === this.robot.g) return; for (let p = o; p; p = p.parent) if (p === this.robot.g || p === this.pet.g) { if (low) z.small.push(o); return; } if (z.proxies.length || (low && /brass|rubber|canvas/.test(o.name))) { z.small.push(o); return; } b.setFromObject(o); if (b.distanceToPoint(c.set(z.center.x, clamp(z.center.y, b.min.y, b.max.y), z.center.z)) > z.domeR - .3) z.small.push(o); }; for (const o of every) { sort(o); await breathe(); } } }
    { const f = await optional('./ambient.js', 'makeAmbient'); if (f) try { const b = await optional('./ambient.js', 'findBulbs'); if (b) await run(b(z)); f(z, ctx); } catch (e) { console.warn('[ambient]', e); } }
    // see-through, two-sided things: three.js would draw them twice, and work out their shader anew both times in every frame. Once looks the same (all but the whale, whose far side matters)
    { const pet = new Set(); this.pet.g.traverse((o) => { for (const m of [].concat(o.material || [])) pet.add(m); }); st.scene.traverse((o) => { for (const m of [].concat(o.material || [])) if (m.transparent && m.side === THREE.DoubleSide && !pet.has(m)) m.forceSinglePass = true; }); }
    this.beat = null; this.placeAt(z.spawn, z.spawnYaw); z.glows = []; await run(C.learnS(z)); await breathe(); this.tick(1 / 60, true); bar.at('merge'); await breathe(); lap('merging, ambient'); await warm(this, def.dome ? null : async () => { const f = await optional('./envmap.js', 'makeEnvmap'); if (f) try { const E = z.env = f(z, { ...ctx, later: true }); await shaders(st.renderer, E.mats.map((m) => ({ objs: [new THREE.Mesh(this.pm._cubeMapGenerator._boxMesh.geometry, m)], cam: st.camera, scene: null, rt: E.out }))); await run(E.first(), gl); } catch (e) { console.warn('[envmap]', e); } }); lap('last'); if (!gltf.grey) this.letGo(); this.music.enter(def.music || []); this.loadMs = performance.now() - t0; await breathe(); this.last = performance.now(); bar.end(); this.loading = false; return z;
  }
  // the zone's pictures are on the graphics card now: the copies in main memory can go (js/pace.js loads the page again if the card loses them)
  letGo() {
    const P = this.stage.renderer.properties, sent = new Set(), waiting = new Set();
    this.zone.root.traverse((o) => { for (const m of [].concat(o.material || [])) for (const k in m) { const t = m[k]; if (t && t.isTexture && t.source.data instanceof ImageBitmap) (P.get(t).__webglTexture ? sent : waiting).add(t.source); } });
    for (const s of sent) if (!waiting.has(s)) s.data.close();
  }
  // leave this zone for the next one. The screen is already black.
  async goto(id) { this.loading = true; this.audio.hush(true); this.fades.end = 0; $('#load').classList.remove('off'); try { await this.loadZone(id); } catch (e) { this.fail(e); return; } $('#load').classList.add('off'); this.audio.hush(false); this.begin(false); }
  // the end: the last picture goes on living (js/closing.js) and the name comes up over it (js/ui.js). The Observatory is loaded when somebody asks to play again
  async toTitle() {
    this.ended = true; this.lastCall = this.control = false; document.exitPointerLock && document.exitPointerLock(); dispatchEvent(new CustomEvent('hatchling:end')); $('#start').classList.add('again'); setTimeout(() => { if (this.ended && !this.leaving) $('#start').classList.remove('off'); }, 6500);
    const f = await optional('./closing.js', 'hold'); if (f && this.ended) try { f(this); } catch (e) { console.warn('[closing]', e); }
  }
  async replay() {
    if (this.leaving) return; this.leaving = true; $('#start').classList.add('off'); this.audio.start(); this.input.lock(); this.music.silence(1.2);
    await new Promise((ok) => { const t0 = performance.now(), f = () => { const k = Math.min(1, (performance.now() - t0) / 1200); this.fades.end = Math.min(this.fades.end, 1 - k * k * (3 - 2 * k)); k < 1 ? setTimeout(f, 16) : ok(); }; f(); });
    this.leaving = false; if (this.loading || !this.ended) return; // something else has already gone somewhere
    this.calls = undefined; this.hint.reset(); this.pet.setGrowth(0); this.robot.dark = this.robot.darkT = 0; this.audio.calm = 1; this.stage.bloom = 1; this.fades.main = 0; await this.goto('observatory');
  }
  fail(e) { console.error(e); if (!document.createElement('canvas').getContext('webgl2') && (this.blocked || fellLately())) { $('#load').classList.remove('off'); sitOut(e.message); return; } resumed(); $('#err').hidden = false; $('#err').textContent = 'Hatchling could not start: ' + e.message; const gl = document.createElement('canvas').getContext('webgl2'); $('#err').classList.toggle('quiet', !!gl); $('#load').classList.remove('off'); trouble(gl ? 'error' : 'webgl', e.message).then(() => location.reload()); }
  // ---- used by the zone scripts ---------------------------------------------
  cue(n, o) { return n ? this.music.cue(n, o) : false; }
  drain(d, instant) { if (d) this.robot.setLampLevel(Math.max(.02, this.robot.levelT - d), !!instant); }
  // js/flight.js owns the camera and the whale until it is done: it moves game.pet (p, yaw, pitch, roll) from a function in game.hooks
  async fly(o) { let f = await optional('./flight.js', 'runFlight'); try { if (f) await f(this, o); else await standins.runFlight(this, o); } catch (e) { console.warn('[flight]', e); } }
  async beam(p) { let f = await optional('./flight.js', 'runBeam') || await optional('./clouds.js', 'runBeam'); try { await (f || standins.runBeam)(this, p); } catch (e) { console.warn('[beam]', e); standins.runBeam(this, p); } }
  // the whale learns the melody as it grows: wrong, nearly, almost, and at last the whole of it
  sing() { const k = this.pet.growth; return this.cue(k > .9 ? 'song_grown' : k > .6 ? 'song_hatchling_3' : k > .33 ? 'song_hatchling_2' : 'song_hatchling'); }
  // which control the way forward asks for right now. The picture for it comes sooner if it has never been used (js/hint.js)
  need() {
    const z = this.zone, u = this.hint.used, p = this.player.p; if (this.lastCall) return 'call'; if (!this.control) return null; const id = z.next(); if (!id) return u.walk ? null : 'walk'; const L = z.light[id], G_ = z.gates[id], b = z.bridges[id], at = z.stepAt(id);
    if (L && z.pours(L, this.robot.lampPos) && (u.walk || at.distanceTo(p) < 3.4)) return 'pour'; /* only where a pour works */ if (!u.walk) return 'walk'; if ((G_ && G_.key === 'call' && at.distanceTo(p) < 6) || (b && at.distanceTo(p) < 9)) return 'call'; if (this.def.hops && this.def.hops(z).some((q) => q.distanceTo(p) < 2.6)) return 'hop'; return null;
  }
  call() {
    const z = this.zone, p = this.player.p; this.humT = this.time + 1.3; this.robot.hum = 1; this.hint.use('call'); this.cue(this.lastCall ? 'call' : ['call', 'call_2', 'call_3'][(this.calls = (this.calls ?? -1) + 1) % 3]) || this.audio.hum(); z.event('called');
    for (const n in z.gates) { const g = z.gates[n]; if (g.key === 'call' && !g.open && g.box.distanceToPoint(p) < 7) { z.run((function* () { yield .9; z.openGate(g); })()); } }
    const h = z.def.on.call; if (h && h(z)) { this.pet.answerIn = .6; return; } if (this.pet.g.visible) this.pet.call(z.guide()); else z.flicker(p);
  }
  envScene() { // a dim blue room with a few soft lamps, so metal has something to reflect
    const s = new THREE.Scene(), box = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 d; void main(){ vec3 n = normalize(d); vec3 c = mix(vec3(.035,.05,.075), vec3(.30,.43,.62), smoothstep(-.35, .95, n.y)); c += vec3(.10,.13,.17) * exp(-abs(n.y) * 7.); gl_FragColor = vec4(c, 1.); }' })); s.add(box);
    const p = (c, k, w, h, a, y) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(Math.cos(a) * 7, y, Math.sin(a) * 7); m.lookAt(0, 0, 0); s.add(m); }; p(0x9cc4ff, 5, 3.4, 1.2, .6, 5); p(0x7fa8e8, 3.2, 1.2, 4, 2.8, 2.5); p(0xffb070, 3.5, 1.3, 1.3, 4.4, .6); p(0x8fb4ff, 2.6, 2.2, .7, 5.4, 4.4); return s;
  }
  // a picture of the room all round, seen from p, for reflections. Things that move about are left out.
  async capture(p) {
    const s = this.stage, sc = s.scene, M = s.renderer.shadowMap, hide = [this.robot.g, this.pet.g, this.dust.m, this.pourFx.pts, this.pourFx.rib, this.sky.bolt, ...(this.zone.beam ? [this.zone.beam.o] : [])], was = hide.map((o) => o.visible), sh = M.autoUpdate;
    return shoot(this.pm, sc, { near: .1, far: 3000, position: p, before() { hide.forEach((o) => { o.visible = false; }); M.autoUpdate = false; }, after() { M.autoUpdate = sh; hide.forEach((o, i) => { o.visible = was[i]; }); } });
  }
  bind() {
    const go = () => { if (this.ended && this.started) this.replay(); else if (!this.started) this.begin(true); }; $('#start').addEventListener('click', go); this.goKey = go;
    this.input.onUnlock = () => { if (this.started && !this.paused && !this.ended) this.pause(true); }; $('#resume').addEventListener('click', () => this.pause(false)); $('#gl').addEventListener('mousedown', () => { if (this.started && !this.paused && !this.input.locked && !Q.has('nolock')) { this.audio.start(); this.input.lock(); } });
    const qs = $('#q'); qs.value = this.pick.auto ? 'auto' : this.qName; qs.addEventListener('change', () => { this.quality = qs.value; }); const v = $('#vol'); v.value = this.audio.vol; v.addEventListener('input', () => { this.volume = +v.value; }); const sn = $('#sens'); sn.value = this.input.sens; sn.addEventListener('input', () => { this.input.sens = +sn.value; store.set('sens', +sn.value); });
    addEventListener('visibilitychange', () => { if (document.hidden && this.started && !this.loading && !Q.has('beat')) this.pause(true); });
  }
  size() { const d = Math.min(devicePixelRatio || 1, Q.get('dpr') ? +Q.get('dpr') : this.stage.q.dpr), m = Math.min(1, Math.sqrt(3840 * 2160 / (innerWidth * innerHeight * d * d))); this.stage.resize(innerWidth, innerHeight, d * m); }
  begin(gesture) {
    this.started = true; this.ended = false; $('#start').classList.add('off'); if (gesture) { this.audio.start(); this.input.lock(); } const z = this.zone;
    if ((Q.get('beat') || this.back) && !this.jumped) { this.jumped = true; this.fades.main = 1; this.fades.end = 1; this.control = true; if (z.def.id !== 'observatory') this.pet.put(this.player.p.clone().add(V(-1, 1.4, 0)), z.spawnYaw); this.pet.set('follow'); return; }
    this.fades.main = z.def.id === 'observatory' ? 0 : 1; z.run(z.def.enter(z));
  }
  // a low three-quarter view of the robot's face from wherever there is most room in front of it
  faceShot() {
    const p = this.player.p, y = p.y + .62, T = new THREE.Vector3(p.x, p.y + .52, p.z); let best = null; for (const a of [.45, -.45, .7, -.7, .2, 0]) { const x = Math.sin(this.robot.yaw + a), z = Math.cos(this.robot.yaw + a), d = Math.min(2.1, this.cam.cast({ x: p.x, y, z: p.z }, x, 0, z, 2.4) - .2); if (!best || d > best.d + .15) best = { d, x, z }; }
    const pos = new THREE.Vector3(p.x + best.x * best.d, y, p.z + best.z * best.d), m = new THREE.Matrix4().lookAt(pos, T, new THREE.Vector3(0, 1, 0)); return { pos, quat: new THREE.Quaternion().setFromRotationMatrix(m), fov: best.d > 1.6 ? 40 : 54, push: .03 };
  }
  pause(on) { if (on && (this.loading || !this.started || this.ended)) return; this.paused = on; $('#pause').classList.toggle('off', !on); this.audio.mute(on); if (on) { document.exitPointerLock && document.exitPointerLock(); this.input.k.clear(); this.input.mouse = false; $('#resume').focus({ preventScroll: true }); } else { this.audio.start(); this.input.lock(); this.last = performance.now(); } }
  placeAt(p, yaw) { this.player.place(p); this.robot.yaw = yaw; this.cam.snap(this.player.p, yaw); }
  face(p) { this.robot.yaw = Math.atan2(p.x - this.player.p.x, p.z - this.player.p.z); }
  // a free spot to stand near something, facing it
  standNear(t, far = 1.35, from = null) {
    const c = this.zone.col, W = this.player, keep = W.p.clone(); let best = null, bs = 1e9;
    for (const r of [far, far + .4, far + .8, far + 1.3, Math.max(.4, far - .4)]) for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283, x = t.x + Math.cos(a) * r, z = t.z + Math.sin(a) * r, g = c.ground(x, t.y + .4, z, 3.2, (q) => q.g === 1); if (!g || Math.abs(g.n.ny) < .85) continue; W.p.set(x, g.y, z); if (!W.clear()) continue; const d = V(t.x - x, t.y - g.y - .55, t.z - z), L = d.length(); if (c.ray(x, g.y + .55, z, d.x / L, d.y / L, d.z / L, Math.max(.05, L - .5))) continue; let room = 9; for (let k = 0; k < 8; k++) { const h = c.ray(x, g.y + .5, z, Math.cos(k * .785), 0, Math.sin(k * .785), 2); if (h) room = Math.min(room, h.d); } if (room < .32) continue; const s = r + Math.abs(t.y - .6 - g.y) * .8 - Math.min(room, 1.2) * .5 + (from ? Math.hypot(from.x - x, from.z - z) * .3 : 0); if (s < bs) { bs = s; best = V(x, g.y, z); } }
    W.p.copy(keep); return best;
  }
  // start at a story beat: everything on the way there is done first
  jump(id) {
    const z = this.zone, B = this.def.beats, i = B.findIndex((b) => b.id === id); if (i < 0) { console.warn(`unknown beat "${id}" in ${this.def.id}. Known: ${B.map((b) => b.id).join(', ')}`); return; }
    const path = this.def.path, upto = (u) => { for (const s of path) { if (s === u) break; if (z.stepAt(s)) z.complete(s); } }; for (let k = 0; k <= i; k++) { if (B[k].upto) upto(B[k].upto); if (B[k].set) B[k].set(z); } this.beat = id; const b = B[i]; let t = null, p = null;
    if (b.at === 'spawn_player') { this.placeAt(z.spawn, z.spawnYaw); } else if (b.at) {
      const T = z.triggers && z.triggers[b.at], n = path.indexOf(b.at), prev = n > 0 ? z.stepAt(path[n - 1]) : z.spawn; t = T ? T.getCenter(V()) : z.stepAt(b.at) || z.pos(b.at); if (t && b.far <= .6) { const g = z.col.ground(t.x, t.y + 1.2, t.z, 4, (q) => q.g === 1); if (g) p = V(t.x, g.y, t.z); }
      if (t && !p) p = this.standNear(T ? t.clone().setY(T.min.y + .9) : t, b.far || 1.35, prev);
    } else if (b.out !== undefined) { for (const da of [0, .05, -.05, .1, -.1]) { const d = z.out.clone().applyAxisAngle(V(0, 1, 0), da), q = z.center.clone().addScaledVector(d, z.domeR + b.out); for (let y = z.center.y + 2.5; y > z.center.y - 8 && !p; y -= .5) { const g = z.col.ground(q.x, y, q.z, .5); if (g) p = q.setY(g.y); } if (p) break; } t = p && p.clone().addScaledVector(z.out, 5); }
    if (p) this.placeAt(p, Math.hypot(t.x - p.x, t.z - p.z) > .1 ? Math.atan2(t.x - p.x, t.z - p.z) : z.spawnYaw); else if (b.at !== 'spawn_player') console.warn(`beat "${id}": nowhere to stand`); if (this.pet.g.visible) this.pet.put(this.player.p.clone().add(V(0, 1.2 + this.pet.len * .5, 0)), this.robot.yaw); if (b.go) z.run((function* () { yield .6; b.go(z); })()); this.stage.exposure = 1.1;
  }
  tick(dt, quiet) {
    const I = this.input.poll(dt), z = this.zone, P = this.player, R = this.robot, C = this.cam, A = this.audio; G.uTime.value += dt; if (I.pause && this.started && !quiet) { this.pause(true); }
    this.lastInput = I; if (this.lastCall && (I.call || I.light || I.hop)) { this.lastCall = false; this.hint.use('call'); }
    C.look(this.control || this.lastCall ? I.lx : 0, this.control || this.lastCall ? I.ly : 0, dt); if (C.rise != null && C.idle > .7) C.pitch = damp(C.pitch, C.rise, .9, dt);
    // movement, relative to the camera
    const on = this.control, ride = z.riding, wish = V(0, 0, 0); let mag = 0; if (on) { mag = I.mag; const wy = C.walk ?? C.yaw, s = Math.sin(wy), c = Math.cos(wy), sp = (I.run ? 3.5 : 2.05) * (this.pourOn ? .35 : 1) * (1 - .12 * (1 - smooth(.05, .5, R.level))); wish.set((s * I.y - c * I.x) * sp, 0, (c * I.y + s * I.x) * sp); } else if (this.auto) wish.set(Math.sin(R.yaw) * 1.4, 0, Math.cos(R.yaw) * 1.4);
    const vb = Math.hypot(P.v.x, P.v.z), y0 = P.v.y; P.hop = false; if (this.riding) { this.pet.seat(P.p); P.v.set(0, 0, 0); P.grounded = true; P.landed = 0; P.fell = false; R.yaw = this.pet.yaw; } else if (this.held) { P.v.set(0, 0, 0); P.landed = 0; P.fell = false; } else { P.step(dt, wish, on && I.hop && !ride); if (z.waterY !== undefined && P.p.y < z.waterY - .3) { if (!this.falling) { A.splash(); if (z.wet) z.wet.splash(P.p, 1); } P.fell = true; } } if (P.hop) { A.hop(); this.hint.use('hop'); } if (P.landed > 1.2) A.land(P.landed); const speed = Math.hypot(P.v.x, P.v.z);
    if (P.fell && !this.falling) { this.falling = true; const g = this; z.run((function* () { yield* z.tween(.22, (k) => { g.fades.fall = 1 - k; }); P.respawn(); g.cam.piv.set(P.p.x, P.p.y + 1.14, P.p.z); g.stage.cut(); if (g.pet.g.visible && g.pet.mode === 'follow') { g.pet.p.set(P.p.x + .5 + g.pet.len * .4, P.p.y + 1.4 + g.pet.len * .3, P.p.z); g.pet.excite = 1; } R.squashV = -2; yield .12; g.falling = false; yield* z.tween(.4, (k) => { g.fades.fall = k; }); })()); }
    // light
    const f = C.forward(V()), chest = R.lampPos.clone(); let T = on && !quiet ? z.target(chest, f, R.yaw) : null; if (this.pourL && I.light && on && !this.pourL.lit && this.pourL.dist < (this.pourL.def.reach || 3.4) + .5) T = this.pourL; const pouring = !!(T && I.light && on); this.pourOn = pouring; this.pourL = pouring ? T : null;
    if (pouring) { if (z.isLocked(T)) { T.charge = Math.min(.16, T.charge + dt * .2); if (!this.deny || this.time > this.deny) { this.deny = this.time + 1.8; z.event('locked', T); } } else { T.charge += dt / T.def.time; if (T.charge >= 1) { z.lit(T); this.pourL = null; this.hint.use('pour'); } } } A.pour(pouring, pouring ? T.charge : 0);
    // facing
    let want = R.yaw; if (this.riding || this.held) want = R.yaw; else if (pouring) want = Math.atan2(T.p.x - P.p.x, T.p.z - P.p.z); else if (speed > .35 && (mag > .1 || this.auto)) want = Math.atan2(P.v.x, P.v.z); else if (on && Math.abs(angDelta(R.yaw, C.yaw)) > 1.25 && C.idle < .5) want = C.yaw; const dy = angDelta(R.yaw, want); R.yaw += dy * (1 - Math.exp(-dt * (pouring ? 7 : 9.5)));
    const aim = pouring ? V().subVectors(T.p, R.lampPos).normalize() : null, look = this.aim ? V().subVectors(this.aim, V(P.p.x, P.p.y + .8, P.p.z)) : aim || f; R.lookYaw = damp(R.lookYaw, angDelta(R.yaw, Math.atan2(look.x, look.z)) * (on || aim || this.aim ? 1 : 0), 8, dt); R.lookPitch = damp(R.lookPitch, on || aim || this.aim ? Math.asin(clamp(look.y / Math.max(.01, look.length()), -1, 1)) * .9 + (aim || this.aim ? 0 : .06) : 0, 8, dt);
    R.pour = damp(R.pour, pouring || (I.light && on) ? 1 : 0, 7, dt); if (I.call && on && !(this.humT > this.time)) this.call(); if (on && speed > .5) { this.walked = (this.walked || 0) + speed * dt; if (this.walked > 1) this.hint.use('walk'); } if (!quiet) this.hint.update(dt, this.started ? this.need() : null, this.input.usedPad);
    R.g.position.copy(P.p); R.update(dt, { speed: P.grounded || speed < .1 ? speed : speed * .3, grounded: P.grounded, landed: P.landed, hopped: P.hop, accF: (speed - vb) / Math.max(dt, .001) * .1, turn: dy / Math.max(dt, .001) * .1, aim });
    this.idle = mag > .1 || pouring || I.call ? 0 : this.idle + dt; if (C.idle < .1) this.idle = Math.min(this.idle, 3.5); 
    z.update(dt, { p: P.p, chest: R.lampPos, dir: R.lampDir, lamp: R.lamp, pouring: pouring ? T : null }); const gd = z.guide();
    this.pet.update(dt, { p: P.p, yaw: R.yaw }, { idle: on ? this.idle : 0, guide: gd, speed, pouring: pouring ? T.p : null, waterY: z.waterY, dist: (p) => p.distanceTo(P.p) });
    C.pour = damp(C.pour, pouring ? 1 : 0, 4, dt); if (!this.takeover) C.update(dt, P.p, speed); for (const f of [...this.hooks]) { try { f(dt, G.uTime.value); } catch (e) { console.warn('[hook]', e); this.hooks.delete(f); } } this.music.update(); this.pourFx.update(dt, pouring, V().copy(R.lampPos).addScaledVector(V(Math.sin(R.yaw), 0, Math.cos(R.yaw)), .06), pouring ? T.p : V(), this.stage.h);
    // the robot fades away if the camera is pushed into it
    R.g.visible = C.shot || C.track || this.takeover ? true : this.stage.camera.position.distanceTo(V(P.p.x, P.p.y + .6, P.p.z)) > .52;
    // volumetrics follow the lamp
    const v = this.stage.vol, S = R.spot; v.uLampPos.value.copy(S.position); v.uLampDir.value.copy(R.lampDir); v.uLampCol.value.set(1, .62, .30).multiplyScalar(5.2); { const c = this.stage.camera.position, d = V().subVectors(c, R.lampPos), l = d.length(); v.uLampOn.value = R.shine * (1 + R.pour * .4) * (1 - .85 * smooth(.45, .95, d.dot(R.lampDir) / Math.max(.01, l)) * (1 - smooth(6, 14, l))); } v.uLampCos.value.set(Math.cos(S.angle), Math.cos(S.angle * .45)); v.uLampMap.value = S.shadow.map ? S.shadow.map.depthTexture : null; v.uLampMat.value.copy(S.shadow.matrix);
    this.stage.setGlows(z.glows.concat([{ p: R.lampPos, r: .8, c: LC, k: .10 * R.shine }])); this.dust.u.uH.value = this.stage.h; this.sky.update(dt, this.stage.camera.position); this.projection.update(dt); this.stage.fade = this.fades.main * this.fades.fall * this.fades.end;
  }
  frame(now) {
    if (this.dead) return; /* the graphics card went away: js/pace.js is about to load the page again, and drawing on would send everything to the card once more first */ requestAnimationFrame((t) => this.frame(t)); now = Math.max(now, this.last); /* after a long wait the browser may hand over a time from before it */ const raw = this.raw = now - this.last; this.last = now; if (this.trace) this.trace(raw, this.spent || 0); if (this.loading) return; if (!this.started && this.input.any) { this.input.any = false; if (this.input.hit.has('Enter') || this.input.hit.has('Space')) this.begin(true); }
    if (!this.started && !window.ui /* js/ui.js steers its own menus */) { const p = navigator.getGamepads ? [...navigator.getGamepads()].find((q) => q && q.buttons.some((b) => b.pressed)) : null; if (p) this.begin(true); }
    if (this.paused) { if (this.input.hit.has('Escape') || this.input.hit.has('KeyP')) { this.input.hit.clear(); this.pause(false); } const g = navigator.getGamepads ? [...navigator.getGamepads()].find((q) => q) : null; const b = g && g.buttons[9] && g.buttons[9].pressed; if (b && !this.pb) this.pause(false); this.pb = b; return; }
    if (this.freeze) return; const dt = clamp(raw / 1000, .001, .05); const t0 = performance.now(); for (let i = 0; i < this.speed && this.started && !this.loading; i++) { this.time += dt; if (this.onTick) this.onTick(dt); this.tick(dt); } if (this.loading) return; const t1 = G.uTime.value; for (const f of this.zone.live) if (!(f.fails > 2)) try { f.update(Math.min(.1, t1 - (this.liveT ?? t1)), t1); } catch (e) { f.fails = (f.fails || 0) + 1; if (f.fails === 1) console.error('[live]', e); } /* one of them failing must not stop the picture: after three times it is left out */ this.liveT = t1; this.gpuStart(); const PL = this.zone.pl, heavy = PL && PL.shadow.needsUpdate, small = heavy ? this.zone.small.filter((o) => o.castShadow) : [] /* some throw none to begin with */, SS = this.robot.spot.shadow, U = this.zone.sun.shadow; SS.autoUpdate = false; this.odd = !this.odd; const turns = PL || this.qName === 'low', sun = U.needsUpdate, wait = turns && sun && !heavy && this.odd; if (wait) U.needsUpdate = false; /* under the open dome, and everywhere on low, the sun's shadow and the lamp's take turns */ SS.needsUpdate = !heavy && !(turns && U.needsUpdate) && (this.qName !== 'low' || this.odd); /* the projector's six-sided shadow leaves out the small things, and never shares a frame with the lamp's */ const late = heavy && this.zone.sun.shadow.needsUpdate; /* so the sun waits a frame too */ if (heavy) { this.zone.sun.shadow.needsUpdate = false; for (const o of small) o.castShadow = false; for (const o of this.zone.proxies) o.visible = o.castShadow = true; } this.stage.render(); if (heavy) { for (const o of small) o.castShadow = true; for (const o of this.zone.proxies) o.visible = o.castShadow = false; } if (late || wait) U.needsUpdate = true; this.gpuEnd(); this.spent = performance.now() - t0; this.cpu = lerp(this.cpu || 5, this.spent, .05); this.meter(raw);
  }
  // ---- for the menus. quality: { choice: 'auto' or a tier, now: the tier in use, picked: what the measurement at the start said }
  get quality() { return { choice: this.pace.auto ? 'auto' : this.qName, now: this.qName, picked: this.pick.auto ? this.pick.name : null, scale: this.stage.scale }; }
  set quality(n) { const auto = n === 'auto'; if (!auto && !QUALITY[n]) return; store.set('q', n); if (auto && !this.pick.auto) { choose(new URLSearchParams(), store).then((p) => { this.pick = p; if (store.get('q') === 'auto') this.quality = 'auto'; }); return; } if (auto) n = this.pick.name; this.pace.auto = auto; if (n !== this.qName) this.setQuality(n); this.stage.scale = this.pace.max = QUALITY[n].scale; this.pace.reset(); this.stage.alloc(); }
  get volume() { return this.audio.vol; }
  set volume(v) { this.audio.vol = clamp(v); store.set('vol', this.audio.vol); }
  // a different quality from now on; what is built with a zone follows at the next one
  setQuality(n) { const st = this.stage, q = QUALITY[n]; q.name = this.qName = n; small = n === 'low'; trim = n === 'med'; st.setQuality(q); this.dust.m.geometry.setDrawRange(0, q.dust); const S = this.robot.spot.shadow; if (S.mapSize.x !== q.lamp) { S.mapSize.set(q.lamp, q.lamp); if (S.map) { S.map.dispose(); S.map = null; } } this.size(); }
  timer() { const gl = this.gl = this.stage.renderer.getContext(); this.tq = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.qs = []; this.gpu = 0; }
  gpuStart() { if (!this.tq || this.qa || this.qs.length > 3) return; this.qa = this.gl.createQuery(); this.gl.beginQuery(this.tq.TIME_ELAPSED_EXT, this.qa); }
  gpuEnd() { if (!this.tq || !this.qa) return; this.gl.endQuery(this.tq.TIME_ELAPSED_EXT); this.qs.push(this.qa); this.qa = null; while (this.qs.length && this.gl.getQueryParameter(this.qs[0], this.gl.QUERY_RESULT_AVAILABLE)) { const n = this.gl.getQueryParameter(this.qs[0], this.gl.QUERY_RESULT) / 1e6; this.gpu = lerp(this.gpu || n, n, .08); this.gl.deleteQuery(this.qs.shift()); } }
  meter(raw) {
    if (this.skipMeter > 0) { this.skipMeter--; return; } // a test did something slow of its own
    { const i = this.stage.renderer.info, n = [i.programs.length, i.memory.textures, i.memory.geometries], o = this.seen || n; if (raw > 100 && this.started && this.hitches.length < 200) this.hitches.push([this.zone && this.zone.def.id, this.beat, +this.time.toFixed(1), Math.round(raw), n.map((v, k) => v - o[k]).join('/'), Math.round(this.busy || 0), this.last]); this.seen = n; this.busy = this.spent; } // zone, beat, when, how long, new programs/textures/geometries, script time
    const F = this.frames; F.push(raw); if (F.length > 120) F.shift(); if (this.stats && (this.mt = (this.mt || 0) + 1) % 20 === 0) { const a = F.reduce((x, y) => x + y, 0) / F.length, i = this.stage.renderer.info.render; this.stats.textContent = `${(1000 / a).toFixed(0)} fps  worst ${Math.max(...F).toFixed(1)} ms  cpu ${this.cpu.toFixed(1)}  gpu ${this.gpu.toFixed(1)}\n${this.stage.w}x${this.stage.h}  ${i.calls} draws  ${(i.triangles / 1000).toFixed(0)}k tris`; }
    if (this.started && !Q.has('fixed')) this.pace.frame(raw, this.spent, this.tq ? this.gpu : 0); // js/pace.js: trades resolution for frame rate
  }
}
const LC = new THREE.Color(1, .66, .34);
const game = window.game = new Game(); game.boot().catch((e) => game.fail(e));
