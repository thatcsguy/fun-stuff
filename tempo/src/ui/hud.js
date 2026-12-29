// The HUD: a DOM overlay. It only reads game state; nothing here changes the game.
import { CFG, DEBUG } from '../core/config.js';
import { ABILITIES, BAR, ICONS } from '../game/abilities.js';
import { LOOP } from '../game/patterns.js';
import { icons } from './icons.js';
import { binds } from '../core/binds.js';

const $ = (id) => document.getElementById(id);
// a bar fill: slid, never scaled (see the note on .hair > i in index.html)
const setScale = (el, v) => { const s = `translateX(${(-100 * (1 - Math.max(0, Math.min(1, v)))).toFixed(2)}%)`; if (el._s !== s) { el._s = s; el.style.transform = s; } };
const setText = (el, t) => { if (el._t !== t) { el._t = t; el.textContent = t; } };
const toggle = (el, cls, on) => { if (!!el['_' + cls] !== !!on) { el['_' + cls] = !!on; el.classList.toggle(cls, !!on); } };
const whole = (v) => Math.ceil(v).toLocaleString('en-US');
// The trail of a health bar: what was just lost stays for a moment, then runs down to what is left. took: the sum of the hits that came in one go
const HOLD = 0.45, RUN = 0.55, TOOK = 1.6;      // s it stays, s it then takes, s after which a hit starts a new sum
const trail = () => ({ hp: 0, lag: 0, rate: 0, since: 99, took: 0, step(hp, dt) {
  if (hp > this.hp) { this.took = 0; this.since = 99; } else if (hp < this.hp) { this.took = (this.since < TOOK ? this.took : 0) + this.hp - hp; this.since = 0; }
  this.hp = hp; this.since += dt; if (this.since < HOLD) this.rate = (this.lag - hp) / RUN; else this.lag -= this.rate * dt; if (this.lag < hp || this.since > 9) this.lag = hp; return this.lag; } });
const up = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };

export function createHud(world) {
  const root = $('hud');
  const bossBox = $('boss'), bossHp = $('boss-hp'), bossStagger = $('boss-stagger'), bossCast = $('boss-cast'), me = $('me'), meHp = $('me-hp'), exposed = $('boss-exposed');
  const el = {
    bossFill: bossHp.querySelector('.fill'), bossLag: bossHp.querySelector('.lag'), bossShare: $('boss-share'), bossTook: $('boss-took'),
    halves: bossStagger.querySelectorAll('i'), castFill: bossCast.querySelector('i'), castText: bossCast.querySelector('span'),
    meFill: meHp.querySelector('.fill'), meLag: meHp.querySelector('.lag'), meText: $('me-text'), exposedFill: exposed.querySelector('i'), exposedText: exposed.querySelector('span'),
    callout: $('callout'), banner: $('banner'), vignette: $('vignette'), flash: $('flash'), fps: $('fps'), notice: $('notice'), letterbox: $('letterbox'), way: $('boss-way'), card: $('namecard'), skip: $('skip'), again: $('again'),
  };
  $('boss-name').textContent = world.boss.view.name || CFG.boss.name;
  const card = (title, name, note = '') => { setText(el.card.querySelector('h2'), title); setText(el.card.querySelector('p'), name); setText(el.card.querySelector('small'), note); toggle(el.card, 'next', !!note); }; card(CFG.boss.title, CFG.boss.name);
  const passes = Array.from({ length: CFG.enrage.after }, () => $('boss-passes').appendChild(document.createElement('i'))), bossTrail = trail(), meTrail = trail();
  const fade = (e, v) => { v = v.toFixed(3); if (e._o !== v) { e._o = v; e.style.opacity = v; } };

  // ability bar: one row, in groups
  const slots = {};
  const slotOf = (item, host) => {
    const d = document.createElement('div'); host.appendChild(d);
    d.className = 'slot ' + item.id; d.dataset.slot = item.id;
    d.innerHTML = `<div class="pane"><div class="icon"></div><div class="sweep"></div>${item.forms ? '<div class="window"><i></i></div>' : ''}</div><div class="aim"></div><div class="name">${binds.name(item.id)}</div><div class="secs"></div><div class="key"></div><div class="count"></div>`;
    slots[item.id] = { root: d, secs: d.querySelector('.secs'), count: d.querySelector('.count'), key: d.querySelector('.key'), forms: item.forms, name: d.querySelector('.name'), window: d.querySelector('.window > i') };
    // both pictures of a slot with two forms lie on each other, drawn and ready: a change of form only shows the other one
    const pics = {}; for (const id of ICONS[item.id]) { const i = pics[id] = icons.img(id, item.id === 'dodge' ? 'wide' : 'bar'); d.querySelector('.icon').append(i); } slots[item.id].pics = pics;
  };
  for (const group of BAR) { const g = document.createElement('div'); g.className = 'group'; $('abilities').appendChild(g); for (const item of group) slotOf(item, g); }

  // The HUD grows with the window, a little slower than it does: 1 at 1280x720, 1.33 at 1920x1080, 1.62 at 2560x1440.
  let scale = 1; const fit = () => { scale = Math.max(0.8, Math.min(2.4, Math.min(window.innerWidth / 1280, window.innerHeight / 720) ** CFG.hud.grow)); document.documentElement.style.setProperty('--hud', scale.toFixed(3)); icons.fit(scale); };
  fit(); window.addEventListener('resize', fit);

  // Everything on the HUD that names a key follows the binds.
  const showKeys = () => {
    for (const id in slots) { const k = binds.keyOf(id, true); setText(slots[id].key, k || '\u2013'); toggle(slots[id].key, 'none', !k); }
  };
  showKeys(); binds.onChange(showKeys);
  if (DEBUG.fps) el.fps.classList.add('on');

  // ---- warm-up ---------------------------------------------------------------
  // Chrome builds a GPU pipeline the first time it paints each kind of thing (a gradient, a glow, a rotated clip, a filtered layer).
  // Traced on the RTX 3080 Ti: 80 to 150 ms each, in the GPU process, freezing the picture mid-fight on the first dodge and the first
  // boss cast. So while the loading cover is up the HUD is driven through every state it can show, by the same code that draws it
  // in play, a few frames each. (The earlier warm-up toggled classes by hand and missed the variants it did not think of.)
  const fakeWorld = (o) => ({
    boss: { hp: o.bossHp * 1000, maxHp: 1000, stagger: o.stagger * 100, staggerMax: 100, state: o.bossState || 'idle', castProgress: 0.5,
      cast: o.cast ? { fired: false, def: { name: 'Calibrating', counterable: o.cast === 'counter', check: o.cast === 'check' ? {} : null } } : null,
      exposed: o.exposed ? { more: 0.2, time: 4, left: 4 * o.exposed } : null, counterable: o.cast === 'counter', enraged: o.enraged || 0, loopIndex: (o.passes || 0) * LOOP.length, check: o.check ? { t: 1.2, window: 4 } : null },
    player: { hp: o.hp * 1000, maxHp: 1000, state: 'free', action: null, slot: () => o.slot },
  });
  const pressAll = () => { for (const id in slots) hud.pressed(id); };
  const WARM = [
    { s: fakeWorld({ bossHp: 0.7, stagger: 0.5, bossState: 'cast', cast: 'plain', exposed: 0.6, hp: 0.8, slot: { cd: 0.5, secs: 3.2, charges: 1, usable: false, form: 'recoil' } }), go: () => { pressAll(); hud.callout('TEMPO'); hud.hurt(); } },
    { s: fakeWorld({ bossHp: 0.4, stagger: 1, bossState: 'stunned', cast: 'counter', exposed: 0.1, passes: 1, hp: 0.2, slot: { cd: 0, secs: 0, charges: 0, usable: true, form: 'closeIn', window: 0.6 } }), go: () => { pressAll(); hud.flash(0.6); hud.cinematic(true); hud.callout('STAGGERED', true); } },
    { s: fakeWorld({ bossHp: 0.4, stagger: 0.3, bossState: 'cast', cast: 'check', check: true, passes: 2, hp: 1, slot: { cd: 1, secs: 12, charges: 2, usable: false, form: 'closeIn' } }), go: () => { for (const id in slots) hud.denied(id); hud.cinematic(false); hud.banner('TEMPO', 'LOADING'); } },
    { s: fakeWorld({ bossHp: 1, stagger: 0, hp: 1, slot: { cd: 0, secs: 0, usable: true, block: 'target', form: 'closeIn', window: 0.2 } }), go: () => { pressAll(); hud.banner('', ''); hud.callout('TEMPO'); } },
    { s: fakeWorld({ bossHp: 0.6, stagger: 0, bossState: 'cast', cast: 'plain', enraged: 1, hp: 0.5, slot: { cd: 0, secs: 0, charges: 0, usable: true, form: 'recoil' } }), go: () => { pressAll(); hud.callout('ENRAGED', true); hud.toast('TEMPO'); hud.next(99); } },
    { s: fakeWorld({ bossHp: 1, stagger: 0, hp: 1, slot: { cd: 0, secs: 0, usable: false, block: 'range', form: 'recoil' } }), go: () => pressAll() },
  ];
  const WARM_FRAMES = 7;
  let warmAt = -1;   // frames into the warm-up, -1 when not warming

  let hurtA = 0, flashA = 0, fpsT = 0;
  const hud = {
    /** Start (true) or end (false) the start-up warm-up. `warmed` turns true once every state has been shown. */
    warm(on) {
      root.classList.toggle('warming', on); if (on) { warmAt = 0; hud.warmed = false; return; }
      warmAt = -1; $('toast').classList.remove('show'); hud.next(-1); hud.warmed = true; hurtA = flashA = 0;
      el.callout.classList.remove('show'); hud.banner('', ''); hud.cinematic(false);
      for (const id in slots) slots[id].root.classList.remove('flash', 'no');
    },
    warmed: false,
    /** A new round: nothing of the last one is on the screen. */
    clear() { hurtA = flashA = 0; el.callout.classList.remove('show'); hud.banner('', ''); for (const id in slots) slots[id].root.classList.remove('flash', 'no'); },
    /** The red at the screen's edge. k: how strong, by the size of the hit. */
    hurt(k = 1) { hurtA = Math.max(hurtA, k); },
    flash(a) { flashA = Math.max(flashA, a); },
    callout(text, hype = false) { el.callout.textContent = text; el.callout.classList.toggle('hype', hype); el.callout.classList.remove('show'); void el.callout.offsetWidth; el.callout.classList.add('show'); },
    pressed(slot) { const s = slots[slot]; if (!s) return; s.root.classList.remove('flash', 'no'); void s.root.offsetWidth; s.root.classList.add('flash'); },
    /** A key that did nothing: its slot shakes its head. why: 'cooldown' | 'target' | 'range' (the slot shows which). */
    denied(slot) { const s = slots[slot]; if (!s) return; s.root.classList.remove('flash', 'no'); void s.root.offsetWidth; s.root.classList.add('no'); },
    /** The opening shot, t seconds into it: the boss's name card and the word on how to skip. Anything below 0: neither. */
    opening(t) {
      const C = CFG.fight.card, card = t < 0 ? 0 : up((t - C.from) / C.in) * up((C.to - t) / C.out), skip = t < 0 ? 0 : up((t - 0.4) / 0.6) * up((CFG.fight.opening * 0.7 - t) / 0.4);
      fade(el.card, card); fade(el.skip, skip);
    },
    /** The word on how to skip, for any other shot: 0..1. */
    skip(k) { fade(el.skip, k); },
    /** After the kill, t seconds since the second boss is whole: its name card, which stays, and later the word on how to go on. Below 0: neither, and the card is the first boss's again. */
    next(t) { const N = CFG.boss.next, B = CFG.boss; if (t < 0) card(B.title, B.name); else card(N.title, N.name, N.note); fade(el.card, t < 0 ? 0 : up(t / CFG.fight.card.in)); fade(el.again, t < 0 ? 0 : up((t - CFG.fight.ending.hint) / 0.8)); },
    /** How to go on, with the key it is on now. */
    again(text) { setText(el.again, text); },
    /** He is dead: the bars, the abilities and all that belongs to the fight go. */
    fightOver(on) { toggle(root, 'over', on); if (on) hurtA = 0; },
    /** The whole of it gone at once, for a cut-in, and back at once. */
    hide(on) { root.style.visibility = on ? 'hidden' : ''; },
    cinematic(on) { root.classList.toggle('cine', on); el.letterbox.classList.toggle('on', on); },
    banner(title, sub) { el.banner.querySelector('h1').textContent = title; el.banner.querySelector('p').textContent = sub; el.banner.classList.toggle('show', !!title); },
    notice(text) { el.notice.textContent = text; el.notice.classList.toggle('on', !!text); },
    /** A short word at the top of the screen that goes away by itself. */
    toast(text) { const t = $('toast'); t.textContent = text; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show'); },
    toggleFps() { el.fps.classList.toggle('on'); },
    fatal(text) { const f = $('fatal'); f.textContent = text; f.classList.add('on'); },

    update(realDt, info) {
      let src = world;
      if (warmAt >= 0 && icons.ready) {      // it begins once the pictures are drawn
        const i = Math.min(WARM.length - 1, Math.floor(warmAt / WARM_FRAMES));
        if (warmAt % WARM_FRAMES === 0 && warmAt < WARM.length * WARM_FRAMES) WARM[i].go();
        src = WARM[i].s; warmAt++;
        if (warmAt >= WARM.length * WARM_FRAMES + 4) hud.warmed = true;
      }
      const { player, boss } = src;
      // boss: nothing of it before the fight
      toggle(bossBox, 'asleep', warmAt < 0 && !world.boss.awake);
      setScale(el.bossFill, boss.hp / boss.maxHp); setScale(el.bossLag, bossTrail.step(boss.hp, realDt) / boss.maxHp);
      setText(el.bossShare, `${(100 * boss.hp / boss.maxHp).toFixed(1)}%`); toggle(el.bossTook, 'on', bossTrail.since < TOOK); if (bossTrail.took) setText(el.bossTook, whole(bossTrail.took));
      // a lamp for each pass through his attacks that is over (the one he is casting is counted already when it starts); after the last he is enraged
      const over = boss.enraged ? passes.length : Math.floor(Math.max(0, boss.loopIndex - (boss.cast ? 1 : 0)) / LOOP.length); for (let i = 0; i < passes.length; i++) toggle(passes[i], 'on', i < over); toggle(bossBox, 'enraged', boss.enraged > 0);
      // how much more he takes right now, all of it together: stunned (by a stagger or a counter) times Rend. The strip runs down Rend's time, or the stun's when there is no Rend
      const x = boss.exposed, more = (boss.state === 'stunned' ? CFG.boss.stunDamageMult : 1) * (x ? 1 + x.more : 1) - 1; toggle(exposed, 'on', more > 0.001);
      if (more > 0.001) { setScale(el.exposedFill, x ? x.left / x.time : Math.max(0, Math.min(1, (boss.timer || 0) / (boss.stunTotal || 1)))); setText(el.exposedText, `+${Math.round(more * 100)}%`); }
      // the stagger line is there only while a stagger check is open, and a moment after he breaks. How long the check still runs is on the line of its cast
      const chk = boss.check; for (const h of el.halves) setScale(h, boss.stagger / boss.staggerMax); toggle(bossStagger, 'broken', boss.state === 'stunned'); toggle(bossStagger, 'open', !!chk);
      const c = boss.cast;
      toggle(bossCast, 'on', !!c && !c.fired); toggle(bossCast, 'counter', !!boss.counterable); toggle(bossBox, 'counter', !!boss.counterable); toggle(bossCast, 'check', !!c && !!c.def.check);
      if (c) { setScale(el.castFill, chk ? 1 - chk.t / chk.window : boss.castProgress); setText(el.castText, c.def.name); }   /* Patrick 2026-12-27: the attack's own name, always: no "Counter [A]" prompt and no "break it" */
      // player
      setScale(el.meFill, player.hp / player.maxHp); setScale(el.meLag, meTrail.step(player.hp, realDt) / player.maxHp);
      setText(el.meText, whole(player.hp)); toggle(el.meText, 'on', player.hp < player.maxHp);
      toggle(me, 'low', player.hp / player.maxHp < 0.3);
      // ability bar
      for (const id in slots) {
        const s = slots[id], st = player.slot(id), cd = Math.max(0, Math.min(1, st.cd)).toFixed(3);
        if (s._cd !== cd) { s._cd = cd; s.root.style.setProperty('--cd', cd); }
        setText(s.secs, st.secs > 0.05 ? (st.secs >= 10 ? String(Math.ceil(st.secs)) : st.secs.toFixed(1)) : '');
        setText(s.count, st.charges != null ? String(st.charges) : '');
        toggle(s.root, 'cooling', st.cd > 0); toggle(s.root, 'unusable', !st.usable && !(st.cd > 0));
        if (s.forms) { for (const f of s.forms) toggle(s.pics[f], 'off', f !== st.form); setText(s.name, ABILITIES[st.form].name); toggle(s.root, 'follow', st.window > 0); setScale(s.window, st.window || 0); }
        toggle(s.root, 'notarget', st.block === 'target' && !(st.cd > 0)); toggle(s.root, 'far', st.block === 'range' && !(st.cd > 0));
      }
      // the boss off the screen: an arrow at the edge, along the line from the hero to it
      { const b = world.boss, me = world.player, cam = world.cam, q = cam.project(b.pos.x, 0, b.pos.z), off = warmAt < 0 && b.alive && me.state !== 'cine' && (Math.abs(q.x) > 1 || Math.abs(q.y) > 1); toggle(el.way, 'on', off);
        if (off) { const h = cam.project(me.pos.x, 0.9, me.pos.z), l = Math.hypot(b.pos.x - me.pos.x, b.pos.z - me.pos.z) || 1, k = 4 / l, n = cam.project(me.pos.x + (b.pos.x - me.pos.x) * k, 0.9, me.pos.z + (b.pos.z - me.pos.z) * k), A = window.innerWidth / window.innerHeight;
          let dx = n.x - h.x, dy = n.y - h.y; const s = Math.min(dx > 0 ? (0.95 - h.x) / dx : dx < 0 ? (-0.95 - h.x) / dx : 99, dy > 0 ? (0.78 - h.y) / dy : dy < 0 ? (-0.64 - h.y) / dy : 99);   // the lower limit is above the ability bar
          el.way.style.transform = `translate(${((h.x + dx * s) * 0.5 + 0.5) * window.innerWidth - 27}px, ${(0.5 - (h.y + dy * s) * 0.5) * window.innerHeight - 17}px) rotate(${Math.atan2(dx * A, dy).toFixed(3)}rad) scale(${scale.toFixed(2)})`; } }
      // overlays
      hurtA = Math.max(0, hurtA - realDt * 2.2); flashA = Math.max(0, flashA - realDt * 2.8);
      const lowHp = !world.ending && player.hp / player.maxHp < 0.3 && player.state !== 'dead' ? 0.35 + 0.15 * Math.sin(performance.now() / 180) : 0;
      el.vignette.style.opacity = Math.max(hurtA, lowHp).toFixed(3); el.flash.style.opacity = flashA.toFixed(3);
      // fps, a few times a second
      fpsT += realDt;
      if (fpsT > 0.25 && el.fps.classList.contains('on')) { fpsT = 0; el.fps.textContent = `${info.fps.toFixed(0)} fps   ${info.ms.toFixed(1)} ms (worst ${info.worst.toFixed(1)})\n${info.backend}   ${info.size}\ncalls ${info.calls}   tris ${info.tris}${info.vfx ? '   particles ' + info.vfx : ''}\nplayer ${world.player.state}${world.player.action ? ':' + world.player.action.id : ''}   boss ${world.boss.state}${world.boss.cast ? ':' + world.boss.cast.id : ''}\ntime x${world.time.worldScale.toFixed(2)}`; }
    },
  };
  return hud;
}
