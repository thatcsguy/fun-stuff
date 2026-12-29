// Everything on top of the picture: the sign over the gate, the clock, cards, hints, pause, the end. All of it is drawn (js/ui/art.js), painted ahead
// and moved by CSS; while he runs, only the numbers are touched, and only when they change.
import { C } from './ink.js';
import { Cel, Strip, U, env } from './ui/cel.js';
import * as A from './ui/art.js';
import { centre, cut, measure, write } from './ui/hand.js';
import { AGAIN, HINT, LINES, POWER, RIDE, clockOf, fives, verdict } from './ui/words.js';

const make = (tag, cls = '', ...kids) => { const e = document.createElement(tag); e.className = cls; e.append(...kids); return e; };
const wide = (c) => measure(c, 1), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
/** Lettering with nothing behind it. */
const words = (text, size0, o = {}) => () => { const r = [].concat(text), size = Math.min(size0, 3.35 / Math.max(...r.map((q) => measure(q, 1, o.track)))), lead = size * 1.42, w = Math.max(...r.map((q) => measure(q, size, o.track))) + size * .7; return { w, h: lead * r.length + size * .56, n: o.n ?? 2, seed: o.seed ?? 5, draw(ctx) { r.forEach((q, i) => { const y = (r.length - 1 - i) * lead + size * .46; if (o.plain) centre(ctx, q, w / 2, y, size, o.color ?? C.cream, { seed: 3 + i, ...o }); else cut(ctx, q, w / 2, y, size, { seed: 3 + i, side: C.verm, deep: .08, edge: .5, ...o }); }); } }; };

export function createUI(app, el) {
  const { game, store } = app, cels = new Set(), jobs = []; let now = '', W = 390, H = 844, dirty = true;
  const cel = (art, cls) => { const c = new Cel(typeof art === 'function' ? art() : art, cls); cels.add(c); return c; };
  /** A button that is a drawing. */
  const button = (art, label, cls, act) => { const c = cel(art), b = make('button', 'press ' + cls, c.el); b.type = 'button'; b.setAttribute('aria-label', label); b.addEventListener('click', (e) => { e.stopPropagation(); app.unlock(); app.audio?.sfx?.('ui'); act(b); }); b.cel = c; return b; };
  const swap = (b, art) => b.cel.set(art()).ready();
  const say = (t) => { live.textContent = t; };
  /** Painted when there is nothing better to do. */
  const later = (f) => { jobs.push(f); if (jobs.length === 1) idle(); }, idle = () => (window.requestIdleCallback ?? ((f) => setTimeout(f, 30)))(() => { const f = jobs.shift(); f?.(); if (jobs.length) idle(); }, { timeout: 400 });
  const inksOf = (id) => { const L = { ...app.look0, ...game.rides.get(id)?.look }; return { a: L.inkA, b: L.inkB }; };
  const best = () => store.get('best', { stolen: 0, tickets: 0 }), sound = () => store.get('sound', true), music = () => store.get('music', true);

  const live = make('div', 'sr'); live.setAttribute('aria-live', 'polite');
  // ------------------------------------------------ waiting for the park
  const lickBox = make('div', 'lick'), licks = cel(A.lick(0), 'sweet'), wait = cel(words('JUST A MINUTE...', .30, { plain: true })), load = make('div', 'screen load', lickBox, wait.el); lickBox.append(licks.el); load.setAttribute('role', 'progressbar'); load.setAttribute('aria-label', 'Loading'); let licked = 0;
  // ------------------------------------------------ the title
  const sign = [cel(A.sign), cel(A.signLights, 'over chase'), cel(A.signMore, 'over more')], signBox = make('div', 'sign', ...sign.map((c) => c.el));
  const go = button(A.pass('RUN!'), 'Run! Start the game', 'go', () => app.play()), mute = button(A.token('sound', { s: .64, on: true }), 'Sound', 'round', () => { const on = !(sound() || music()); app.setSound(on); app.setMusic(on); toggles(); }), cog = button(A.token('cog', { s: .64 }), 'Settings', 'round', () => ui.show('settings'));
  const record = cel(A.label('just this once')), foot = make('div', 'foot', record.el, make('div', 'row', go, mute, cog)), name = make('h1', 'sr'); name.textContent = 'Five More Minutes'; const title = make('div', 'screen title', name, signBox, foot);
  // ------------------------------------------------ the run
  const clock = cel(A.clock), face = make('canvas', 'digits'), count = make('canvas', 'tally'), ink = new Strip('0123456789+:', .37 * A.CLOCK, C.ink, { fat: 1.12 }), small = new Strip('0123456789', .19 * A.CLOCK, C.cream, { fat: 1.1 }), stub = cel(A.stub, 'stub'), faceBox = make('div', 'face', face), clockBox = make('div', 'clock', clock.el, faceBox, stub.el, count);
  const pocket = [0, 1, 2, 3].map((n) => cel(A.pocket(n))), pocketBox = make('div', 'pocket', ...pocket.map((c) => c.el)), hold = button(A.token('pause', { s: .62 }), 'Pause', 'round hold', () => app.pause(true));
  const charms = {}, charmBox = make('div', 'charms'); for (const k of ['candy', 'balloons', 'bumper', 'double', 'magnet']) { const c = cel(A.charm(k, 12)); c.el.classList.add('charm'); charms[k] = { c, left: 0 }; charmBox.append(c.el); }
  const cardBox = make('div', 'cards'), sayBox = make('div', 'says'), hintBox = make('div', 'hint'); hintBox.setAttribute('aria-hidden', 'true');
  const hud = make('div', 'screen hud', clockBox, pocketBox, charmBox, hold, cardBox, hintBox, sayBox);
  // ------------------------------------------------ choices
  const flag = (key, label, icon, get, set) => { const b = button(A.plate(label, { icon, on: get(), w: 2.6 }), label, 'plate', () => { set(!get()); toggles(); }); b.setAttribute('role', 'switch'); b.redo = () => { b.setAttribute('aria-checked', String(get())); if (b.was !== get()) { b.was = get(); b.cel.set(A.plate(label, { icon, on: get(), w: 2.6 })()); if (b.offsetParent) b.cel.ready(); } }; flags.push(b); return b; }, flags = [];
  const three = () => [flag('sound', 'SOUND', 'sound', sound, app.setSound), flag('music', 'MUSIC', 'music', music, app.setMusic), flag('shake', 'SHAKING', 'shake', () => !app.calm, (on) => app.setCalm(!on))];
  const toggles = () => { for (const f of flags) f.redo(); const on = sound() || music(); if (mute.was !== on) { mute.was = on; mute.setAttribute('aria-pressed', String(!on)); swap(mute, A.token('sound', { s: .64, on })); } };
  const panel = (cls, head, h, ...kids) => { const c = cel(A.sheetOf(head, { h })), list = make('div', 'list', ...kids), box = make('div', 'panel', cel(A.line2, 'lead l').el, cel(A.line2, 'lead r').el, c.el, list), s = make('div', 'screen ' + cls, make('div', 'shade'), box); s.setAttribute('role', 'dialog'); s.setAttribute('aria-label', head); return s; };
  const pause = panel('pause', 'WAIT, WAIT!', 5.0, button(A.plate('CARRY ON', { icon: 'play', w: 2.6, face: C.verm }), 'Carry on', 'plate main', () => app.pause(false)), button(A.plate('START AGAIN', { icon: 'again', w: 2.6 }), 'Start again', 'plate', () => app.play()), button(A.plate('TO THE GATE', { icon: 'home', w: 2.6 }), 'Back to the title', 'plate', () => app.title()), ...three());
  const settings = panel('settings', 'PARK OFFICE', 3.75, ...three(), button(A.plate('DONE', { icon: 'play', w: 2.6, face: C.verm }), 'Done', 'plate main', () => ui.show('title')));
  const digits = [3, 2, 1].map((n) => cel(words(String(n), 1.5))), counter = make('div', 'screen count', ...digits.map((c) => c.el)); let counting = 0;
  // ------------------------------------------------ the end
  const bye = cel(words(['OKAY. NOW it\'s', 'time to go.'], .36, { track: .11 })), big = new Strip('0123456789+:', .80, C.cream, { fat: 1.15 }), sum = make('canvas', 'sum'), under = cel(words('a good try', .20, { plain: true, color: C.bone })), tally = cel(words('0 tickets', .22, { plain: true })), stamp = cel(A.board('NEW BEST!', '', { size: .30, up: .02, face: C.verm }), 'stamp');
  const more = button(A.pass('ONE MORE?', { w: 2.9, h: .96, size: .385 }), 'One more go', 'go', () => { if (ended > .6) app.play(); }), home = button(A.token('home', { s: .64 }), 'Back to the title', 'round', () => app.title()), result = make('div', 'result', sum, under.el, tally.el, make('div', 'row', home, more)), over = make('div', 'screen end', bye.el, result, stamp.el); let ended = 0, end = null, shown = -1;

  const screens = { load, title, run: hud, pause, settings, over, count: counter }; el.append(hud, title, over, pause, settings, counter, load, live); for (const s of Object.values(screens)) s.inert = true;
  const ready = (...list) => { for (const c of list) c.ready(); }, kids = (s) => [...cels].filter((c) => s.contains(c.el));

  // ------------------------------------------------ cards from the top
  const cards = []; let card = null;
  /** art: how it looks; time: how long it stays; first: may push another one out. */
  function drop(art, time = 1.5, { first = false, inks = env.inks, text = '' } = {}) { const c = art instanceof Cel ? art : new Cel(art()); c.ready(inks); if (first) cards.length = 0; if (cards.length > 1) cards.shift(); cards.push({ c, time, text }); if (first && card) card.time = Math.min(card.time, .1); }
  function deal(dt) {
    if (card) { card.t += dt; if (card.t > card.time && !card.gone) { card.gone = true; card.c.el.classList.remove('in'); } if (card.t > card.time + .3) { card.c.el.remove(); card = null; } }
    if (!card && cards.length && !hint) { card = cards.shift(); card.t = 0; card.c.el.classList.add('card'); cardBox.replaceChildren(card.c.el); void card.c.el.offsetWidth; card.c.el.classList.add('in'); if (card.text) say(card.text); }
  }
  const power = {}; const rideCard = (r) => { const lap = r.lap ?? 0; return A.board(RIDE[r.id] ?? r.id.toUpperCase(), lap ? AGAIN[(lap - 1) % AGAIN.length] : HINT[r.id] ?? '', { size: .36 }); };
  let first = null; const firstCard = (id) => (first?.id === id ? first : first = { id, c: new Cel(rideCard({ id, lap: 0 })()) }).c;
  let next5 = null; const fiveCard = (m) => (next5?.m === m ? next5 : next5 = { m, c: new Cel(A.board(fives(m), `${clockOf(m * 60)} and counting`, { face: C.teal, dark: C.deep, size: .36 })()) }).c;
  let nextCard = null, fresh = 0, soon = null; const prepare = () => { const { course } = game.sim, i = course.rides.indexOf(game.sim.ride), r = course.rides[i + 1] ?? { id: course.upNext?.(), lap: game.sim.ride.lap }; if (!r.id) return; nextCard = { id: r.id, c: new Cel(rideCard(r)()) }; game.need(r.id).then(() => nextCard?.id === r.id && nextCard.c.ready(inksOf(r.id))); };

  // ------------------------------------------------ what the parents have to say
  let said = new Set(), line = null, sayT = 0, sayOn = false, quiet = 0;
  function pick() { const m = game.sim.stolen / 60, open = LINES.filter((q) => q[0] <= m + .4 && !said.has(q)); if (!open.length) { line = null; return; } const near = open.slice(-4), q = near[Math.floor(Math.random() * near.length)]; line = { q, m, c: new Cel(A.napkin(q[2], { poles: true, up: .05, low: .03, size: .215, seed: 2 + said.size % 5 })()) }; line.c.ready(); }
  function speak() { if (sayOn || quiet > 0) return; if (!line) pick(); if (!line) return; said.add(line.q); line.c.ready(); line.c.el.className = 'cel say ' + line.q[1]; sayBox.replaceChildren(line.c.el); void line.c.el.offsetWidth; line.c.el.classList.add('in'); sayOn = true; sayT = Math.min(1.75, 1.1 + line.q[2].length * .03); }

  // ------------------------------------------------ learning to run
  const learned = store.get('learned', {}); let hint = null; const hints = {}, WORD = { left: 'LEFT!', right: 'RIGHT!', up: 'JUMP!', down: 'ROLL!', car: 'BUMPER CAR!' }, kind = (k) => k === 'left' || k === 'right' ? 'side' : k;
  function teach(k) {
    hint = lessonOf(k); for (const c of cels) if (hint.box.contains(c.el)) c.ready(); hintBox.replaceChildren(hint.box); void hint.box.offsetWidth; hint.box.classList.add('in'); if (card) card.time = 0;
  }
  function lessonOf(k) {
    const id = k + app.touch; if (!hints[id]) { const box = make('div', 'lesson ' + k, cel(A.lesson(k, WORD[k], !app.touch)).el); if (app.touch) box.append(cel(() => ({ w: .62, h: .92, n: 2, draw(ctx) { A.at(ctx, .30, .46, 0, .78, () => A.glove(ctx)); } }), 'glove').el); hints[id] = { k, box }; } return hints[id];
  }
  /** Learned is what he came through alive, not what was pressed. */
  let trial = null; const pass = (k) => { k = kind(k); learned[k] = (learned[k] ?? 0) + 1; store.set('learned', learned); };
  function unteach(done) {
    if (!hint) return; const h = hint, { sim } = game; hint = null; h.box.classList.remove('in'); if (!done) return; if (h.k === 'car') { pass('car'); return; } trial = { k: h.k, at: h.at };
    /* who does as the board says, at once, must not be punished for it: the first roll and the first jump last until he is past the thing */
    const left = (h.at - sim.s) / sim.v + .3; if (h.k === 'down' && sim.roll > 0) sim.roll = Math.max(sim.roll, left); else if (h.k === 'up' && sim.air && left > .7) { sim.g = 14 / (left * left); sim.vy = sim.g * left / 2; }
  }
  const knows = (k) => (learned[kind(k)] ?? 0) >= (kind(k) === 'side' ? 2 : 1);
  function lessons() {
    const { sim } = game; if (trial) { if (sim.s > trial.at + 1.5) { if (!sim.over) pass(trial.k); trial = null; } return; } if (hint) { if (hint.k === 'car' ? !(sim.near > 0) || sim.t > hint.till : sim.s > hint.at) unteach(false); return; } if (game.fly || sim.power.balloons > 0) return;
    if (!knows('car') && sim.cars > 0 && sim.near > 0 && sim.near < 5.2 && !sim.safe && !(sim.power.bumper > 0)) { teach('car'); hint.till = sim.t + 4; return; }
    if (knows('up') && knows('down') && knows('left')) return; const next = sim.course.route?.find((r) => r.s > sim.s + 2); if (!next || next.s - sim.s > sim.v * 1.35) return; const d = next.lane - sim.lane, k = d ? (d < 0 ? 'left' : 'right') : next.act === 'jump' ? 'up' : next.act === 'roll' ? 'down' : ''; if (!k || knows(k)) return; if ((k === 'up' || k === 'down') && next.s - sim.s > sim.v * 1.15) return; teach(k); hint.at = next.s;
  }

  // ------------------------------------------------ numbers
  let told = '', tick = -1, cars = -1, kicked = 0, beaten = false, near = -1;
  const kick = (e, big = 1) => { const t = performance.now(); if (t - kicked < 90) return; kicked = t; e.animate([{ transform: 'scale(1)' }, { transform: `scale(${1 + .07 * big}) rotate(${(Math.random() - .5) * 2.4 * big}deg)`, offset: .3 }, { transform: 'scale(1)' }], { duration: 190 + 120 * (big - 1), easing: 'ease-out' }); };
  const size = (cv, w, h) => { const s = env.dpr * env.k * U; cv.width = Math.round(w * s); cv.height = Math.round(h * s); cv.style.width = cv.width / env.dpr + 'px'; cv.style.height = cv.height / env.dpr + 'px'; };
  function digitsUp(force) {
    const { sim } = game; if (!sim) return; const t = clockOf(sim.stolen); if (t !== told || force) { told = t; const x = face.getContext('2d'); x.clearRect(0, 0, face.width, face.height); ink.put(x, t, face.width / 2, (face.height - ink.h) / 2, face.width * .96); }
    if (sim.tickets !== tick || force) { tick = sim.tickets; const x = count.getContext('2d'); x.clearRect(0, 0, count.width, count.height); small.put(x, String(tick), count.width / 2, (count.height - small.h) / 2, count.width); }
    if (sim.cars !== cars || force) { cars = sim.cars; pocket.forEach((c, i) => c.el.classList.toggle('on', i === cars)); }
  }
  /** The dyes of another ride: everything that shows in the run is printed again, a piece at a time. */
  function dye(id, all = false) { env.inks = inksOf(id); const go = [() => { ink.ready(write, wide); small.ready(write, wide); digitsUp(true); }, ...kids(hud).filter((c) => !hintBox.contains(c.el)).map((c) => () => c.ready())]; if (all) go.forEach((f) => f()); else dyes = go; } let dyes = [];

  /** What the end will say is known two seconds before it is shown. */
  function ends(e) {
    const was = best(), m = e.stolen / 60; end = { ...e, best: was.stolen, isBest: !app.practice && e.stolen > was.stolen && e.stolen > 5 }; if (end.isBest) store.set('best', { stolen: e.stolen, tickets: e.tickets, ride: e.ride }); store.set('tickets', store.get('tickets', 0) + e.tickets);
    env.inks = inksOf(e.ride); under.set(words(verdict(m), .20, { plain: true, color: C.bone })()); const n = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`; tally.set(words([`${n(e.tickets, 'ticket')}, as far as ${(RIDE[e.ride] ?? '').toLowerCase()}`, end.isBest ? (was.stolen > 0 ? `the old best was ${clockOf(was.stolen)}` : 'your very first record') : `the best is ${clockOf(was.stolen)}`], .18, { plain: true })());
    for (const c of kids(over)) later(() => c.ready()); later(() => { big.ready(write, wide); size(sum, 3.6, 1.0); }); shown = -1; end.words = (`Okay. Now it is time to go. You stole ${Math.floor(m)} minutes and ${Math.floor(e.stolen % 60)} seconds${end.isBest ? ', a new best' : ''}.`);
  }
  function endFrame(dt) {
    ended += dt; const k = clamp((ended - .55) / Math.min(1.4, .5 + end.stolen / 300), 0, 1), v = Math.round(end.stolen * (1 - (1 - k) ** 2.2)); if (v !== shown) { if (Math.floor(ended * 14) !== Math.floor((ended - dt) * 14)) app.audio?.sfx?.('ui', { gain: .35, rate: 1 + k * .5 }); shown = v; const x = sum.getContext('2d'); x.clearRect(0, 0, sum.width, sum.height); big.put(x, clockOf(v), sum.width / 2, (sum.height - big.h) / 2, sum.width); }
    if (k >= 1 && end.isBest && !end.cheered) { end.cheered = true; stamp.el.classList.add('in'); app.audio?.music?.('best', { fade: .1, atBar: false }); kick(sum, 2); confetti(); }
  }
  /** Card in all the colours there are: a record is as good as a lollipop. */
  function confetti() { if (app.calm) return; const col = ['#ee2a2f', '#ff8a14', '#ffdc1e', '#35c046', '#1c86ee', '#8b3ed6'], box = make('div', 'confetti'); for (let i = 0; i < 36; i++) { const p = make('i'); p.style.cssText = `left:${50 + (Math.random() - .5) * 30}%;background:${col[i % 6]};width:${7 + Math.random() * 7}px;height:${9 + Math.random() * 9}px`; box.append(p); const a = Math.random() * 6.28, r = (90 + Math.random() * 190) * env.k; p.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 1 }, { transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r * .7 - 60}px) rotate(${Math.random() * 500}deg)`, opacity: 1, offset: .35, easing: 'ease-in' }, { transform: `translate(${Math.cos(a) * r * 1.3}px,${H * .75}px) rotate(${Math.random() * 1500}deg)`, opacity: .9 }], { duration: 1500 + Math.random() * 1100, easing: 'cubic-bezier(.1,.7,.4,1)', fill: 'both' }); } over.append(box); setTimeout(() => box.remove(), 2700); }

  const ui = {
    get now() { return now; },
    show(n) {
      const was = now; now = n; el.dataset.on = n; for (const [k, s] of Object.entries(screens)) { const on = k === n || (k === 'run' && (n === 'pause' || n === 'count')) || (k === 'title' && n === 'settings'); s.classList.toggle('on', on); s.inert = k !== n; } counting = 0;
      if (n === 'title') { dye('midway', true); record.set(A.label(best().stolen ? `best so far ${clockOf(best().stolen)}` : 'just this once')()); toggles(); ready(...kids(title)); for (const c of [...kids(settings)]) later(() => c.ready()); for (const c of kids(hud)) later(() => c.ready()); for (const k of ['down', 'up', 'left', 'right', 'car']) if (!knows(k)) later(() => { const q = lessonOf(k); for (const c of cels) if (q.box.contains(c.el)) c.ready(); }); later(() => firstCard(app.first).ready()); for (const c of kids(over)) later(() => c.ready()); later(() => fiveCard(5).ready()); for (const c of kids(pause)) later(() => c.ready()); for (const k in POWER) later(() => (power[k] ??= new Cel(A.board(POWER[k], '', { size: .23, most: 3 })())).ready()); }
      if (n === 'pause' || n === 'settings') { toggles(); ready(...kids(screens[n])); }
      if (n === 'over') { ended = 0; stamp.el.classList.remove('in'); ready(...kids(over)); } if (n === 'count') { counting = 1.5; ready(...digits); digits.forEach((c) => c.el.classList.remove('in')); }
      document.activeElement?.blur?.(); if (n === 'pause' || n === 'settings') screens[n].querySelector('.main')?.focus({ preventScroll: true }); else if (was === 'settings') cog.focus({ preventScroll: true });
    },
    /** 0..1 of the pictures are here. */
    progress(k) { const n = Math.min(10, Math.floor(k * 10)); load.setAttribute('aria-valuenow', Math.round(k * 100)); if (n > licked) { licked = n; licks.set(A.lick(n / 10)()).ready(); lickBox.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-7deg) scale(.96)' }, { transform: 'rotate(0)' }], 160); } },
    press(k, from) {
      if (now === 'run') return false; if (now === 'count') { if (k === 'pause') app.pause(true); return true; } const go = k === 'go' || k === 'tap' || k === 'car', arrows = from === 'key' && ['up', 'down', 'left', 'right'].includes(k);
      if (arrows && screens[now]) { document.documentElement.classList.add('keys'); const list = [...screens[now].querySelectorAll('button')], i = list.indexOf(document.activeElement); list[(i + (k === 'up' || k === 'left' ? -1 : 1) + list.length) % list.length]?.focus({ focusVisible: true }); return true; }
      if (now === 'title') { if (go) app.play(); else if (k === 'mute') mute.click(); return true; } if (now === 'over') { if (ended > .6 && go) app.play(); else if (ended > .6 && k === 'pause') app.title(); return true; }
      if (now === 'settings') { if (k === 'pause' || k === 'go') ui.show('title'); return true; } if (now === 'pause') { if (k === 'pause' || k === 'go') app.pause(false); return true; } return true;
    },
    event(type, e) {
      if (type === 'over') { if (!end) ends(e); big.ready(write, wide); if (sum.width < 9 || !sum.style.width) size(sum, 3.6, 1.0); ui.show('over'); say(end.words); return; }
      if (type === 'start') { end = null; trial = null; said = new Set(); line = null; sayOn = false; quiet = 2.2; sayBox.replaceChildren(); cardBox.replaceChildren(); card = null; cards.length = 0; hint = null; hintBox.replaceChildren(); beaten = false; tick = cars = near = -1; told = ''; for (const k in charms) { charms[k].left = -1; charms[k].c.el.classList.remove('on'); } dye(e.ride, true); clockBox.classList.add('up'); fresh = 1.2; soon = { at: 1.35, f: () => drop(firstCard(e.ride), 1.5, { text: RIDE[e.ride] }) }; later(() => firstCard(e.ride).ready()); later(pick); later(prepare); later(() => fiveCard(5).ready()); for (const k in POWER) later(() => (power[k] ??= new Cel(A.board(POWER[k], '', { size: .23, most: 3 })())).ready()); for (const c of kids(over)) if (c !== under && c !== tally) later(() => c.ready()); return; }
      if (app.state !== 'run') return;
      if (type === 'ticket') kick(faceBox); else if (type === 'ride') { dye(e.ride.id); const c = nextCard?.id === e.ride.id ? nextCard.c : rideCard(e.ride); soon = { at: .9, f: () => drop(c, 1.6, { first: true, inks: inksOf(e.ride.id), text: RIDE[e.ride.id] }) }; /* once his head is through the gate, which has its own sign */ nextCard = null; line = null; setTimeout(() => { later(prepare); later(pick); for (const k in POWER) later(() => power[k]?.ready()); later(() => next5?.c.ready()); }, 2600); }
      else if (type === 'five') { kick(faceBox, 3); drop(fiveCard(e.minutes), 1.5, { text: `${e.minutes} minutes stolen` }); setTimeout(() => later(() => fiveCard(e.minutes + 5).ready()), 2500); }
      else if (type === 'prize') { kick(faceBox, 1.5); if (POWER[e.kind]) drop(power[e.kind] ??= new Cel(A.board(POWER[e.kind], '', { size: .23, most: 3 })()), .9, { text: POWER[e.kind] }); }
      else if (type === 'stumble') speak(); else if (type === 'crash' || type === 'caught') { if (type === 'caught') { const { sim } = game; ends({ stolen: sim.stolen, tickets: sim.tickets, ride: sim.ride.id }); } unteach(false); if (card) card.time = 0; cards.length = 0; }
      if (hint) { const k = hint.k; if ((type === 'lane' && kind(k) === 'side') || (type === 'jump' && k === 'up') || (type === 'roll' && k === 'down') || (type === 'bumper' && k === 'car')) unteach(true); } else if (type === 'bumper' && !learned.car) { learned.car = 1; store.set('learned', learned); }
    },
    frame(dt) {
      if (now === 'count') { const n = Math.ceil(counting / .5); counting -= dt; digits.forEach((c, i) => c.el.classList.toggle('in', 3 - i === n)); if (counting <= 0) app.go(); return; }
      if (now === 'over') { endFrame(dt); return; } if (now !== 'run' || !game.sim) return; const { sim } = game; if (dyes.length) dyes.shift()(); digitsUp(); deal(dt); if (game.state === 'run') lessons(); if (fresh > 0 && (fresh -= dt) <= 0) clockBox.classList.remove('up'); if (soon && (soon.at -= dt) <= 0) { const f = soon.f; soon = null; if (game.state === 'run') f(); }
      for (const k in charms) { const q = charms[k], n = Math.ceil(clamp(sim.power[k] / app.times[k], 0, 1) * 12); if (n !== q.left) { q.left = n; q.c.el.classList.toggle('on', n > 0); q.c.el.classList.toggle('low', n > 0 && n < 4); if (n) q.c.set(A.charm(k, n)()).ready(); } }
      const w = game.state !== 'run' || sim.power.balloons > 0 ? 0 : sim.near > 2.6 ? 2 : sim.near > 0 ? 1 : 0; if (w !== near) { near = w; hud.dataset.near = w; } quiet = Math.max(0, quiet - dt);
      if (sayOn) { sayT -= dt; if (sayT < 0 || game.state !== 'run') { sayOn = false; quiet = 3; line?.c.el.classList.remove('in'); line = null; later(pick); } } else if (sim.near > 0 && sim.t > 2.2 && sim.t < 3.2) speak();
      if (!beaten && !app.practice && best().stolen > 30 && sim.stolen > best().stolen) { beaten = true; kick(faceBox, 3); drop(A.board('YOUR BEST EVER!', 'keep going, keep going', { size: .34 }), 1.6, { text: 'Your best ever' }); app.audio?.sfx?.('cheer'); }
    },
    fit(w, h) {
      W = w; H = h; const k = Math.min(w / 390, h / 760), d = Math.min(2, Math.max(1, devicePixelRatio || 1)); if (k === env.k && d === env.dpr && !dirty) return; dirty = false; env.k = k; env.dpr = d; el.style.setProperty('--k', k); el.style.setProperty('--c', k * A.CLOCK); el.style.setProperty('--h', h + 'px'); size(face, 1.78 * A.CLOCK, .52 * A.CLOCK); size(count, .44 * A.CLOCK, .28 * A.CLOCK); ink.ready(write, wide); small.ready(write, wide); if (now) { ready(...[...cels].filter((c) => c.key)); if (now === 'over') { big.ready(write, wide); size(sum, 3.6, 1.0); shown = -1; } digitsUp(true); }
    },
    reink: dye, debug: { teach, speak, drop, charms, cards: A },
  };
  A.pickups((k) => { const s = game.stage.sheets.get(k + '_pop'), i = s?.tex.image; return i?.width ? { image: i, cw: i.width / s.cols, ch: i.height / Math.ceil(s.n / s.cols) } : null; }); ready(licks, wait); return ui;
}
