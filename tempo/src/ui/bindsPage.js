// The key bindings page: every action, what it does (game/describe.js) and its two keys. It only edits core/binds.js; main.js pauses the
// fight while it is open. Sound, music and picture quality are set here as well. It takes all input through input.capture, so no key reaches the game.
import { ACTIONS, FIXED, binds, label, refusal } from '../core/binds.js';
import { ICONS } from '../game/abilities.js';
import { icons } from './icons.js';
import { describe, describeMove } from '../game/describe.js';

const el = (tag, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const QUIET = /^none$/;   // facts that say "nothing here" are dimmed
const HINT = 'Click a key to change it, the cross to clear it. An action can have two keys; the ability bar shows the first.';
const list = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

export function createBindsPage({ input, audio = null, quality = null, bus = { emit() {} }, onRestart = null, onOpen = () => {}, onClose = () => {} }) {
  const root = document.getElementById('binds'), opener = document.getElementById('open-binds');
  const rows = new Map();          // action id -> { row, what, facts, slots: [{ box, key, clear }] }
  let listening = null;            // { id, slot } while waiting for a key
  let eatUp = '';                  // the key just bound: its release must not click the button that has the focus
  let resetArmed = 0;

  // ---- built once
  const panel = el('div', 'panel'); panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Key bindings');
  const head = el('header'), title = el('div', 'title'); title.append(el('h1', '', 'Key bindings'), el('p', '', 'The fight is paused'));
  const reset = el('button', 'act', 'Reset to defaults'), resume = el('button', 'act main', 'Resume  \u00b7  Esc'); head.append(title);
  if (audio) {      // the sound: a slider and a switch, in the head so that they are always in sight. Letting go of the slider plays something to judge it by
    const box = el('div', 'sound'), slide = el('input'), pct = el('span', 'pct'), off = el('button', 'act'); slide.type = 'range'; slide.min = 0; slide.max = 100; slide.setAttribute('aria-label', 'Volume'); box.append(el('h3', '', 'Sound'), slide, pct, off); head.append(box);
    const show = () => { const v = Math.round(audio.volume * 100); if (+slide.value !== v) slide.value = v; pct.textContent = audio.muted ? 'off' : `${v}%`; off.textContent = audio.muted ? 'Turn on' : 'Mute'; off.setAttribute('aria-pressed', String(audio.muted)); };
    slide.oninput = () => audio.setVolume(slide.value / 100); slide.onchange = () => bus.emit('ui:bind', {}); off.onclick = () => audio.setMuted(!audio.muted); audio.onChange(show); show();
    const music = audio.music; if (music) {      // the music by itself. Letting go plays a few seconds of it, for the fight has stopped it here
      const box = el('div', 'sound music'), slide = el('input'), pct = el('span', 'pct'), show = () => { const v = Math.round(music.volume * 100); if (+slide.value !== v) slide.value = v; pct.textContent = v ? `${v}%` : 'off'; };
      slide.type = 'range'; slide.min = 0; slide.max = 100; slide.setAttribute('aria-label', 'Music volume'); box.append(el('h3', '', 'Music'), slide, pct); head.append(box); slide.oninput = () => music.setVolume(slide.value / 100); slide.onchange = () => music.preview(); music.onChange(show); show();
    }
  }
  const restart = onRestart && el('button', 'act', 'Restart fight'); if (restart) { restart.id = 'restart-fight'; restart.onclick = () => { page.close(); onRestart(); }; head.append(restart); }
  head.append(reset, resume);
  const status = el('div', 'status'), say = el('p', 'say'), warn = el('p', 'warn'); say.setAttribute('role', 'status'); status.append(say, warn);
  // the picture: a step to stay on, or the game's own judgement, with what that has come to (core/quality.js). Under the head, like the sound: in sight wherever the list below is
  const strip = el('div', 'quality');
  if (quality) {
    const pick = el('div', 'pick'), now = el('p'), which = el('b'), means = el('span'), buttons = [], cap = (s) => s[0].toUpperCase() + s.slice(1), pct = (x) => `${Math.round(x * 100)}%`; now.setAttribute('role', 'status');
    pick.setAttribute('role', 'radiogroup'); pick.setAttribute('aria-label', 'Quality'); now.append(which, means); strip.append(el('h3', '', 'Quality'), pick, now);
    for (const name of ['auto', ...quality.steps.map((s) => s.name)]) { const b = el('button', 'act', cap(name)); b.dataset.quality = name; b.setAttribute('role', 'radio'); b.onclick = () => { if (listening) stop('Cancelled. Nothing changed.'); if (name === 'auto') quality.auto(); else quality.hold(name); }; pick.append(b); buttons.push(b); }
    const says = (k) => {      // from the numbers of the step, so it cannot say anything else than what is done
      const s = quality.steps[k], top = quality.steps[0]; if (k === 0) return 'The whole picture, nothing left out.';
      return `${pct(quality.share(k))} resolution, a softer floor reflection with ${pct(s.drones / top.drones)} of the drones${s.echo ? '' : ' and no sparks or smoke in it'}, ${pct(s.sparks)} of the particles${s.shadows > 1 ? ', shadows every other frame' : ''}.`;
    };
    const show = () => { for (const b of buttons) { const on = b.dataset.quality === quality.choice; b.classList.toggle('main', on); b.setAttribute('aria-checked', String(on)); } which.textContent = `${quality.forced ? '' : 'Auto: '}${cap(quality.name)}`; means.textContent = `${says(quality.step)}${quality.address ? ' Set by the address, for this visit.' : ''}`; };
    quality.onChange(show); show();
  }
  const body = el('div', 'body'); panel.append(head, ...(quality ? [strip] : []), status, body); root.append(panel);

  // which mouse button moves the hero: a choice of two, the other one does nothing
  const other = (code) => (code === 'Mouse1' ? 'Mouse2' : 'Mouse1');
  const mover = { what: el('p', 'what'), note: el('p', 'aside'), buttons: [] };
  const moveRow = () => {
    const row = el('div', 'row plain'); row.dataset.action = 'move'; const text = el('div', 'text'), line = el('div', 'line'); line.append(el('h3', '', 'Move button'), mover.what); text.append(line, mover.note);
    const pick = el('div', 'pick'); pick.setAttribute('role', 'radiogroup'); pick.setAttribute('aria-label', 'Move button');
    for (const code of ['Mouse1', 'Mouse2']) { const b = el('button', 'act', label(code)); b.dataset.code = code; b.setAttribute('role', 'radio'); b.onclick = () => { stop(); if (binds.move === code) return; binds.setMove(code); tell(`The ${label(code).toLowerCase()} button now moves you. The ${label(other(code)).toLowerCase()} button does nothing.`); }; pick.append(b); mover.buttons.push(b); }
    row.append(text, pick); return row;
  };
  const section = (name, group, col) => {
    const sec = el('section'); sec.append(el('h2', '', name)); if (group === 'move') sec.append(moveRow());
    for (const a of ACTIONS.filter((q) => q.group === group)) {
      const row = el('div', group === 'ability' ? 'row' : 'row plain'); row.dataset.action = a.id;
      const text = el('div', 'text'), what = el('p', 'what'), facts = el('dl'); const line = el('div', 'line'); line.append(el('h3', '', a.name), what); text.append(line, facts);
      const keys = el('div', 'keys'), slots = [0, 1].map((slot) => {
        const box = el('div', 'bind'), key = el('button', 'cap'), clear = el('button', 'clear', '\u00d7');
        key.dataset.slot = slot; clear.title = 'Clear this key';
        key.onclick = () => (listening && listening.id === a.id && listening.slot === slot ? stop(HINT) : listen(a.id, slot));
        clear.onclick = () => { stop(); const was = binds.clear(a.id, slot); tell(`${label(was)} cleared from ${a.name}.`); };
        box.append(key, clear); keys.append(box); return { box, key, clear };
      });
      if (group === 'ability') { const box = el('div', 'icons'); for (const id of ICONS[a.id] || []) box.append(icons.img(id)); row.append(box); } row.append(text, keys); sec.append(row); rows.set(a.id, { row, what, facts, slots, name: a.name });
    }
    col.append(sec);
  };
  const left = el('div', 'col'), right = el('div', 'col'); body.append(left, right);
  section('Abilities', 'ability', left); section('Movement', 'move', right); section('Other', 'other', right);
  const fixed = el('section'); fixed.append(el('h2', '', 'Always the same')); const fixedList = el('dl', 'fixed'); fixed.append(fixedList); right.append(fixed);

  // ---- drawing
  const tell = (text, bad = false) => { say.textContent = text; say.classList.toggle('bad', bad); };
  const facts = (dl, pairs) => { dl.textContent = ''; for (const [k, v] of pairs) { const d = el('div', QUIET.test(v) ? 'quiet' : ''); d.append(el('dt', '', k), el('dd', '', v)); dl.append(d); } };
  const paint = () => {
    for (const [id, r] of rows) {
      const keys = binds.keys(id); r.row.classList.toggle('unbound', !keys[0] && !keys[1]);
      r.slots.forEach((s, i) => {
        const on = !!listening && listening.id === id && listening.slot === i, name = label(keys[i]);
        s.box.classList.toggle('on', on); s.box.classList.toggle('empty', !keys[i]);
        s.key.textContent = on ? 'Press a key' : name || '\u2013'; s.key.setAttribute('aria-label', `${r.name}, ${i ? 'second' : 'main'} key: ${name || 'none'}`);
        s.clear.hidden = !keys[i] || on;
      });
    }
    for (const b of mover.buttons) { const on = b.dataset.code === binds.move; b.classList.toggle('main', on); b.setAttribute('aria-checked', String(on)); }
    mover.note.textContent = `The ${label(other(binds.move)).toLowerCase()} button does nothing.`;
    const none = binds.unbound().map((id) => binds.name(id));
    warn.textContent = none.length ? `No key set for ${list(none)}.` : binds.saveFailed ? 'This browser would not save your keys: they last until the page is reloaded.' : '';
    fixedList.textContent = '';
    for (const [k, v] of [[label(binds.move), 'runs to the spot you click'], ['The camera', 'follows by itself: nothing turns or zooms it'],
      ...Object.entries(FIXED).map(([c, a]) => [a === 'fps' ? `${label(c)}  (left of 1)` : label(c), a === 'menu' ? 'opens and closes this page' : 'shows the fps counter'])]) { const d = el('div'); d.append(el('dt', '', k), el('dd', '', v)); fixedList.append(d); }
  };
  const write = () => {              // the texts, read from the live numbers each time the page opens
    mover.what.textContent = describeMove(); for (const [id, r] of rows) { const d = describe(id); r.what.textContent = d.what; facts(r.facts, d.facts); }
  };

  // ---- changing a key
  const listen = (id, slot) => { listening = { id, slot }; tell(`Press the new ${slot ? 'second ' : ''}key for ${binds.name(id)}. Escape cancels.`); paint(); };
  const stop = (text) => { if (listening) { listening = null; paint(); } if (text) tell(text); };
  const give = (code) => {
    const { id, slot } = listening, name = binds.name(id), r = binds.set(id, slot, code);
    bus.emit(r.ok ? 'ui:bind' : 'ui:error', {}); if (!r.ok) { tell(`${r.why} Press another key, or Escape to cancel.`, true); return; }
    let text = `${label(code)} is now ${name}.`;
    if (r.from) text += ` ${binds.name(r.from)} lost it${binds.keyOf(r.from) ? ` and still has ${binds.keyOf(r.from)}` : ' and now has no key'}.`;
    if (r.replaced) text += ` ${label(r.replaced)} is free.`;
    stop(); tell(text, !!r.from);
  };
  const disarm = () => { clearTimeout(resetArmed); resetArmed = 0; reset.textContent = 'Reset to defaults'; reset.classList.remove('armed'); };
  reset.onclick = () => {
    stop();
    if (!resetArmed) { reset.textContent = 'Click again to reset'; reset.classList.add('armed'); resetArmed = setTimeout(disarm, 4000); return; }
    disarm(); binds.reset(); tell('Every key is back to its default.');
  };
  resume.onclick = () => page.close();
  opener.onclick = () => page.open();
  for (const b of [opener, resume, ...(restart ? [restart] : [])]) b.addEventListener('mousedown', (e) => e.preventDefault());   // do not leave the focus on a button the next Space would press
  binds.onChange(() => { if (page.isOpen) { write(); paint(); } });     // some texts name the mouse buttons

  const capture = (type, code, e) => {
    if (type === 'keyup') { if (code === eatUp) { e.preventDefault(); eatUp = ''; } return; }
    if (type === 'keydown') {
      if (code === 'Escape') { e.preventDefault(); if (e.repeat) return; if (listening) stop('Cancelled. Nothing changed.'); else page.close(); return; }
      if (!listening && audio && binds.actionOf(code) === 'mute' && !e.repeat) { audio.setMuted(!audio.muted); return; }
      if (!listening) return;                                               // Tab, Enter and the arrows work the page as usual
      if ((e.ctrlKey || e.altKey || e.metaKey) && !refusal(code)) return;   // a browser shortcut, not a key to bind
      e.preventDefault(); if (e.repeat) return;
      eatUp = code; give(code); return;
    }
    if (type === 'mousedown' && listening) {
      if (code === 'Mouse1') { if (!e.target.closest || !e.target.closest('.bind')) stop('Cancelled. Nothing changed.'); } else give(code);
    }
  };

  const page = {
    isOpen: false,
    open() {
      if (page.isOpen) return; page.isOpen = true; onOpen(); bus.emit('ui:open', {});
      input.release(); input.capture = capture; binds.readLayout();
      write(); paint(); tell(binds.ignored ? 'Your saved keys are ignored for this visit (?binds=default). Any change you make here replaces them.' : HINT);
      root.classList.add('on'); body.scrollTop = 0;
    },
    close() {
      if (!page.isOpen) return; listening = null; disarm(); page.isOpen = false; input.release(); input.capture = null;
      root.classList.remove('on'); document.getElementById('view').focus({ preventScroll: true }); onClose(); bus.emit('ui:close', {});
    },
    toggle() { if (page.isOpen) page.close(); else page.open(); },
  };
  return page;
}
