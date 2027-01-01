// Everything drawn as page elements: money, buttons, cards, dialogs, speech.
import { st, onChange, changed, DUST, give, wipe, canSave } from './state.js';
import { roster, byId } from './roster.js';
import { hostId, loveOf, dateState, loadDate, partnerOf, pairState } from './love.js';
import * as SR from './rules/slot.js';
import * as GR from './rules/gacha.js';
import * as PR from './rules/pachinko.js';
import { play, volumes, start as audioStart } from './audio.js';
import { wait, clamp, damp } from './fx.js';
import { camera, view } from './stage.js';
import { slot, pachi } from './games.js';
import * as SV from './slotview.js';
import * as PV from './pachiview.js';
import { setBeside } from './hall.js';
import * as THREE from 'three';

export const $ = id => document.getElementById(id);
const fmt = n => Math.floor(n).toLocaleString('en-US');
const ownedCount = () => Object.keys(st.owned).length;
export const nav = {};      // main.js fills this with its actions
let where = 'hall';

// ------------------------------------------------- what the player has: gold on its way to a key, and keys
const many = (n, w) => `${fmt(n)} ${w}${n === 1 ? '' : 's'}`;
// gold in words: 240 is two keys and 40 gold
export const worth = n => [n >= DUST && many(Math.floor(n / DUST), 'key'), (n % DUST || !n) && `${fmt(n % DUST)} gold`].filter(Boolean).join(' and ');
const now = () => { const all = st.keys * DUST + st.dust - held; return { keys: Math.floor(all / DUST), dust: all % DUST }; };
let held = 0; const shown = now();
export const syncMoney = () => Object.assign(shown, now());
// a prize that is saved but not shown yet, in gold
export function hold(n) { held += n; }
export function release() { held = 0; }
const chipEl = { dust: $('c-dust'), keys: $('c-keys') };
const bump = k => { const e = chipEl[k]; if (!e) return; e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); };
let last = {};
export function tick(dt) {
  if (offerEls.length) place();
  const v = now(), up = v.dust < shown.dust - .5, to = up ? DUST : v.dust;            // gold only ever climbs: past the top it starts again from nothing
  shown.keys = Math.abs(v.keys - shown.keys) < .6 ? v.keys : damp(shown.keys, v.keys, 7, dt);
  shown.dust = Math.abs(to - shown.dust) < .6 ? to : damp(shown.dust, to, 7, dt); if (up && shown.dust >= DUST - .6) shown.dust = 0;
  const t = { keys: fmt(shown.keys + .001), dust: `${Math.floor(shown.dust + .001) % DUST}/${DUST}` };
  for (const k in t) if (last[k] !== t[k]) { last[k] = t[k]; chipEl[k].querySelector('b').textContent = t[k]; if (k === 'dust') { chipEl.dust.querySelector('.fill').style.width = shown.dust / DUST * 100 + '%'; if (to - shown.dust > 3) play('count', shown.dust / DUST); } }
  const z = Math.floor(st.fizz / GR.FIZZ_FULL * 100); if (last.z !== z) { last.z = z; $('tower').querySelector('b').textContent = z + '%'; $('tower').querySelector('.glass i').style.height = z + '%'; }
}
chipEl.dust.onclick = () => toast(`Gold comes from both machines. Every ${DUST} gold is cast into a key.`);
chipEl.keys.onclick = () => toast('Keys come from the slots and from pachinko, and both are free to play. Each one opens a door on the Velvet Floor.');
// enough gold for a key: it jumps from one counter to the other
export function cast(n) {
  const a = chipEl.dust.getBoundingClientRect(), b = chipEl.keys.getBoundingClientRect(); play('gate', 1);
  for (let i = 0; i < Math.min(5, n); i++) { const im = new Image(); im.src = 'assets/ui/ico_key.webp'; $('fly').append(im); im.animate([{ transform: `translate(${a.left}px,${a.top}px) scale(.3)` }, { transform: `translate(${(a.left + b.left) / 2}px,${a.top + 60}px) scale(1.2)`, offset: .5 }, { transform: `translate(${b.left}px,${b.top}px) scale(.6)` }], { duration: 700 + i * 90, easing: 'ease-in-out' }).onfinish = () => { im.remove(); bump('keys'); }; }
}

// ------------------------------------------------------- small feedback
export function toast(text, btn, fn, ms = 3600) {
  const e = document.createElement('div'); e.className = 'toast'; e.textContent = text;
  if (btn) { const b = document.createElement('button'); b.textContent = btn; b.onclick = () => { e.remove(); fn(); }; e.append(b); ms = Math.max(ms, 9000); }
  $('toasts').append(e); while ($('toasts').children.length > 3) $('toasts').firstChild.remove(); setTimeout(() => e.remove(), ms); return e;
}
const v = new THREE.Vector3();
const toScreen = p => { v.copy(p).project(camera); return [(v.x + 1) / 2 * view.w, (1 - v.y) / 2 * view.h]; };
const ICON = { dust: 'coin', keys: 'key', fizz: 'fizz', gold: 'goldkey' };
export function fly(kind, n, pos) {
  const [x, y] = toScreen(pos), r = (chipEl[kind] || $('tower')).getBoundingClientRect(), k = Math.min(9, Math.max(1, Math.round(n / (kind === 'dust' ? 5 : 1.5))));
  for (let i = 0; i < k; i++) { const im = new Image(); im.src = `assets/ui/ico_${ICON[kind]}.webp`; $('fly').append(im); const dx = (Math.random() - .5) * 160, dy = -60 - Math.random() * 90;
    im.animate([{ transform: `translate(${x}px,${y}px) scale(.3)` }, { transform: `translate(${x + dx}px,${y + dy}px) scale(1.25)`, offset: .35, easing: 'ease-in' }, { transform: `translate(${r.left + 26}px,${r.top + 26}px) scale(.6)` }], { duration: 800 + i * 60, easing: 'ease-out' }).onfinish = () => { im.remove(); bump(kind); }; }
}
export function pop(pos, text, kind) { const [x, y] = toScreen(pos), e = document.createElement('div'); e.className = 'popt'; e.textContent = text; e.style.cssText = `transform:translate(${x}px,${y}px) translate(-50%,-100%);color:${{ dust: '#ffd67e', split: '#ffc4d8', keys: '#fff2b0', heat: '#ff7a86' }[kind]};${kind === 'keys' ? 'font-size:34px' : ''}`; document.body.append(e); setTimeout(() => e.remove(), 950); }
// The row under the gold wheel: one place for each spin, filled as it lands, and the sum at the end.
const prizeIcon = d => d.kind === 'keys' || d.kind === 'dust' ? `<img src="assets/ui/ico_${ICON[d.kind]}.webp" alt="">` : '<i></i>', prizeWord = d => d.kind === 'fever' ? 'Fever' : d.kind === 'heat' ? `+${d.n}` : d.n;
export function goldRow(n, done = []) {
  goldRow.close(); const e = document.createElement('div'), [x, y] = toScreen(PV.underWheel()); e.id = 'goldrow'; e.style.left = `${x}px`; e.style.top = `${y}px`; e.innerHTML = `<div>${'<span></span>'.repeat(n)}</div><p></p>`; document.body.append(e);
  const low = $('dock').firstElementChild?.getBoundingClientRect().top || view.h; e.style.top = `${Math.min(y, low - e.offsetHeight - 8)}px`; done.forEach((d, i) => goldRow.set(i, d));
}
goldRow.set = (i, d) => { const s = $('goldrow')?.querySelectorAll('span')[i]; if (s) { s.className = `got ${d.kind}`; s.innerHTML = `${prizeIcon(d)}<b>${prizeWord(d)}</b>`; } };
goldRow.sum = list => { const p = $('goldrow')?.querySelector('p'), t = k => list.reduce((a, d) => a + (d.kind === k ? d.n : 0), 0), k = t('keys'), g = t('dust'), h = t('heat'); if (p) { p.textContent = [k && `${k} ${k > 1 ? 'keys' : 'key'}`, g && `${g} gold`, h && `+${h} fever`, list.some(d => d.kind === 'fever') && 'a full fever'].filter(Boolean).join(', '); p.parentNode.classList.add('sum'); } };
goldRow.close = () => $('goldrow')?.remove();
export function win(n, wins) { $('win').innerHTML = n ? `+${fmt(n)} gold<small>${wins?.length > 1 ? `${wins.length} lines` : ''}</small>` : ''; }
export async function bigWin(name, res, tier) {
  const keys = res.jackpot, amount = keys || res.dust;
  const e = $('show'); e.innerHTML = `<div class="in"><img src="assets/ui/sign_${name}.webp" alt="${name === 'bigwin' ? 'Big win' : name === 'megawin' ? 'Mega win' : 'Jackpot'}"><b>0</b><p>${keys ? `keys${res.dust ? `, and ${res.dust} gold` : ''}` : `gold. That’s ${worth(amount)}.`}</p></div>`; e.classList.add('on'); const b = e.querySelector('b'), T = 1500 + tier * 800, t0 = performance.now(); let go = false; const h = () => { go = true; }; addEventListener('pointerdown', h, { once: true });
  for (;;) { const k = go ? 1 : clamp((performance.now() - t0) / T); b.textContent = fmt(amount * (1 - (1 - k) ** 2)); play('count', k); if (k >= 1) break; await wait(30); }
  removeEventListener('pointerdown', h); await wait(go ? 350 : 1100); e.classList.remove('on');
}
export async function banner(name, text, ms) { const e = $('show'); e.innerHTML = `<div class="in"><img src="assets/ui/sign_${name}.webp" alt=""><p>${text}</p></div>`; e.classList.add('on'); await wait(ms); e.classList.remove('on'); }

// ------------------------------------------------------ the guest beside you
export { hostId };
export const firstName = c => { if (c.name.length < 8) return c.name; const w = c.name.split(' '); return /^(Lord|Lady|Captain|Madame|Sir|Dr\.?|Professor|Miss|Mr\.?|Count|Baron|Duke|Duchess|Sister|Brother|Father|Chef|Saint|Old|The|Princess|Prince|Queen|King|Doctor|General|Judge|Big|Little|Auntie|Uncle)$/.test(w[0]) && w[1] ? w[1] : w[0]; };
let sideOn = false;
// the affection bar of whoever is beside you; when it is full it becomes the way to a date
export function side() {
  const e = $('side'), id = hostId(), c = byId[id]; e.hidden = !sideOn || !c; if (e.hidden) return; const k = loveOf(id), s = dateState(id);
  e.className = s; e.style.setProperty('--k', k); e.style.setProperty('--c', c.color);
  e.setAttribute('aria-label', `${firstName(c)}, ${s === 'ready' ? 'go on a date' : 'affection'}`);
  e.innerHTML = `<i class="mug" style="background-image:url(assets/s/${id}.webp)"></i><svg viewBox="0 0 32 29" aria-hidden="true"><defs><linearGradient id="lvg" x1="0" y1="1" x2="0" y2="0"><stop offset="${k}" stop-color="#ff3f78"/><stop offset="${k}" stop-color="#3a0c1c"/></linearGradient></defs><path d="M16 28C2 18 1 12 1 8.500 1 4 4.500 1 8.500 1 12 1 15 3 16 6c1-3 4-5 7.500-5C27.500 1 31 4 31 8.500 31 12 30 18 16 28Z" fill="url(#lvg)" stroke="#ffd67e" stroke-width="1.600"/></svg><span><b>${firstName(c)}</b><i class="lb"><i></i></i><small>${s === 'ready' ? 'Wants you alone. Go on a date' : s === 'soon' ? 'Smitten with you' : s === 'done' ? 'Yours. See them again' : k < .25 ? 'Curious about you' : k < .5 ? 'Warming to you' : k < .8 ? 'Flirting with you' : 'Falling for you'}</small></span>`;
}
$('side').onclick = () => { $('side').blur(); const id = hostId(), c = byId[id], s = dateState(id); if (s === 'ready' || s === 'done') return nav.date(id); play('click'); toast(s === 'soon' ? `${firstName(c)} is smitten, and is still planning the perfect evening. The date will be waiting here when it is ready.` : `${firstName(c)} grows fond of you while you play together. Playing by hand counts for much more than auto, and big moments count most.`, null, null, 7000); };
const LV = [.25, .5, .8];
onChange((k, d) => {
  if (k === 'host' || k === 'dated') side(); if (k !== 'love' || d.id !== hostId()) return; side();
  if (d.now >= 1 && d.was < 1) { const c = byId[d.id]; play('favour'); hearts(16); $('side').classList.add('pop'); if (dateState(d.id) === 'ready') loadDate(d.id).then(t => quip(t.ask, 1, 6500)).catch(() => {}); else quip('win'); toast(dateState(d.id) === 'ready' ? `${firstName(c)} wants to take you out` : `${firstName(c)} is smitten with you`, dateState(d.id) === 'ready' ? 'Go on a date' : null, () => nav.date(d.id), 9000); }
  else if (LV.some(v => d.was < v && d.now >= v)) { play('hello'); hearts(6); quip('greet'); }
});
export function hearts(n) { const r = $('side').getBoundingClientRect(); for (let i = 0; i < n; i++) { const e = document.createElement('div'); e.className = 'hrt'; e.textContent = '♥'; e.style.cssText = `left:${r.left + Math.random() * r.width}px;top:${r.top}px;--x:${(Math.random() - .5) * 90}px;--s:${.6 + Math.random()};animation-delay:${i * 50}ms`; document.body.append(e); setTimeout(() => e.remove(), 2200 + i * 50); } }
let sayT = 0;
export function host(on) { const id = hostId(), e = $('host'); sideOn = on; side(); setBeside(on ? id : null); if (!on || !id) { e.classList.remove('on', 'say'); return; } const im = e.querySelector('img'); im.src = `assets/c/${id}.webp`; im.alt = byId[id].name; e.classList.add('on'); setTimeout(() => quip('greet', 1), 700); }
let told = 0;
// a line in answer to a click; the small talk of the game waits until it has been read
export function tell(text) { const e = $('host'); e.querySelector('p').textContent = text; e.classList.add('say'); told = performance.now() + 2600; clearTimeout(sayT); sayT = setTimeout(() => e.classList.remove('say'), 4200); }
export function quip(kind, chance = 1, ms = 3400) { const id = hostId(); if (!id || !$('host').classList.contains('on') || Math.random() > chance || (ms < 5000 && performance.now() < told)) return; const e = $('host'); e.querySelector('p').textContent = byId[id][kind] || kind; e.classList.add('say'); if (kind !== 'lose') { e.classList.remove('hop'); void e.offsetWidth; e.classList.add('hop'); } play('hello'); clearTimeout(sayT); sayT = setTimeout(() => e.classList.remove('say'), ms); }
export function favour(off, id) { const e = $('favour'); if (off === null) { e.classList.remove('on'); return; } const all = Object.keys(st.owned), who = Math.random() < .4 && hostId() ? hostId() : all[Math.floor(Math.random() * all.length)], c = byId[who]; if (!c) return null; e.style.setProperty('--c', c.color + 'dd'); e.innerHTML = `<img src="assets/c/${who}.webp" alt=""><div>${c.name}<small>throws you some wilds</small></div>`; e.classList.add('on'); return who; }

// ------------------------------------------------------------------ docks
let offerEls = [];
function offerBar(o) {
  const nudge = o.kind === 'nudge', prize = q => [q.jackpot && 'the jackpot', q.dust && `${fmt(q.dust)} gold`, q.free && 'free spins', q.doors && 'velvet doors'].filter(Boolean).join(' and '), v = nudge ? prize(o.res) : '';
  $('dock').innerHTML = `<div class="plate ask"><b>${nudge ? `${o.n} ${o.n > 1 ? 'nudges' : 'nudge'}` : 'Hold'}</b><span>${nudge ? (v ? `Worth ${v} now` : 'Bump a reel up or down to make a win') : 'Pick reels to keep, the rest spin again free'}</span></div><button class="go rose" id="spin">${nudge ? (v ? 'Take it' : 'Pass') : 'Respin'}</button><div class="plate"><button class="tog" id="pays">Lines</button></div>`;
  $('pays').onclick = paytable; $('spin').onclick = () => slot.press(); const box = $('offer'); box.innerHTML = '';
  for (let r = 0; r < 5; r++) for (const d of nudge ? [-1, 1] : [0]) {
    const b = document.createElement('button'); b.className = nudge ? 'nudge' : 'hold';
    if (nudge) { const strip = SR.STRIPS[r], sym = strip[(o.stops[r] + (d < 0 ? -1 : 3) + strip.length) % strip.length]; b.innerHTML = d < 0 ? `<img src="assets/ui/sym_${SR.SYM[sym]}.webp" alt=""><i>▼</i>` : `<i>▲</i><img src="assets/ui/sym_${SR.SYM[sym]}.webp" alt="">`; b.setAttribute('aria-label', `Reel ${r + 1}: bring in ${SR.SYM[sym]} from ${d < 0 ? 'above' : 'below'}`); b.onclick = () => slot.offer?.go([r, d]);
      // resting on a nudge shows what it would win, and along which lines
      const say = $('dock').querySelector('.ask span'), was = say.textContent, q = SR.worth(SR.bump(o.stops, r, d), SR.OFFER_MULT), gain = prize(q);
      b.onpointerenter = b.onfocus = () => { if (slot.offer !== o) return; SV.clearWins(); SV.showWins(q.wins, { light: false }); say.textContent = gain ? `This bump makes ${gain}` : 'This bump wins nothing yet'; };
      b.onpointerleave = b.onblur = () => { if (slot.offer !== o) return; SV.showWins(o.res.wins, { extra: SV.extras(o.res) }); say.textContent = was; }; }
    else { const lab = () => { b.textContent = o.held[r] ? 'Held' : 'Hold'; b.classList.toggle('on', o.held[r]); b.setAttribute('aria-pressed', o.held[r]); }; lab(); b.onclick = () => { o.held[r] = !o.held[r]; play('hold', o.held[r]); lab(); }; }
    box.append(b); offerEls.push([b, () => nudge ? SV.reelTop(r, d < 0 ? .7 : -.7) : SV.buttonAt(r)]);
  }
  place();
}
function place() { for (const [e, at] of offerEls) { const [x, y] = toScreen(at()); e.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`; } }
export const pickReel = n => offerEls.length === 5 && offerEls[n]?.[0].click();
export function badge(t) { const e = document.createElement('div'); e.className = 'badge'; e.textContent = t; document.body.append(e); setTimeout(() => e.remove(), 1500); }
export function slotBar() {
  $('offer').innerHTML = ''; offerEls = [];
  if (where !== 'slot') return; if (slot.offer) return offerBar(slot.offer); const b = slot.busy;
  $('dock').innerHTML = `<button class="go rose" id="spin">${slot.auto ? 'Stop auto' : slot.free ? `Free ${slot.free}` : b ? 'Stop' : 'Spin'}</button><div class="plate"><button class="tog ${slot.auto ? 'on' : ''}" id="auto">${slot.auto ? `Auto ${slot.auto}` : 'Auto'}</button><button class="tog ${slot.turbo ? 'on' : ''}" id="turbo">Fast</button><button class="tog" id="pays">Lines</button></div>${nav.itemButton('pass')}`; nav.itemWire();
  $('spin').onclick = () => slot.press(); $('auto').onclick = () => { slot.next = false; slot.auto = slot.auto ? 0 : 25; play('click'); slotBar(); if (slot.auto && !slot.busy) { slot.auto--; slot.spin(); } };
  $('turbo').onclick = () => { slot.turbo = !slot.turbo; play('click'); slotBar(); }; $('pays').onclick = paytable;
}
let barKey = '';
export function pachiBar() {
  if (where !== 'pachi') return; const auto = pachi.lock, pct = p => (p - PR.LOW) / (1 - PR.LOW) * 100;
  const html = `<div class="plate"><div class="dial">${auto ? `<label for="pow"><span>Power</span><span id="powt"></span></label><input id="pow" type="range" min="${PR.LOW}" max="1" step="0.01">` : `<label><span>Strength</span><span id="powt"></span></label><div id="meter" aria-hidden="true"><i class="fill"></i>${PR.ZONES.map(z => `<u data-z="${z.id}" style="left:${pct(z.from)}%;width:${pct(z.to) - pct(z.from)}%">${z.id === 'wheel' ? '<img src="assets/ui/ico_key.webp" alt="">' : '<b></b>'}</u>`).join('')}<i class="last" hidden></i></div>`}</div></div><button class="go rose" id="shoot">${auto ? 'Stop' : 'Hold to shoot'}</button><div class="plate"><button class="tog ${auto ? 'on' : ''}" id="lock">Auto</button><button class="tog" id="how">How it works</button></div>${nav.itemButton('shot')}`;
  // the button under a held finger must stay the same button, so the bar is only drawn again when it has changed
  if (html !== barKey || !$('shoot')) {
    barKey = html; $('dock').innerHTML = html; nav.itemWire(); meterWas = '';
    $('shoot').onpointerdown = e => { if (e.button) return; e.preventDefault(); pachi.press(); }; $('shoot').onclick = e => { if (e.detail === 0) pachi.lock ? pachi.press() : pachi.fire(.75); }; $('shoot').oncontextmenu = e => e.preventDefault();
    $('lock').onclick = () => { pachi.charge = null; pachi.lock = !pachi.lock; play('click'); pachiBar(); }; $('how').onclick = pachiHelp;
  }
  const p = $('pow'); if (p) { const lab = () => { $('powt').textContent = zoneName(st.power); }; p.value = st.power; lab(); p.oninput = () => { st.power = +p.value; changed('power'); lab(); }; }
}
addEventListener('pointerup', () => pachi.release()); addEventListener('pointercancel', () => { pachi.charge = null; pachi.firing = false; });
const zoneName = p => PR.zoneAt(p)?.name || (p >= .98 ? 'Full power' : p < .34 ? 'Too soft' : 'In between');
// called every frame: how full the strength meter is, or null while nobody holds the button
let meterWas = '';
export function meter(p, last, fever, gold) {
  const e = $('meter'); if (!e || where !== 'pachi') return; const k = p === null ? 0 : (p - PR.LOW) / (1 - PR.LOW), lit = pachi.board.lit, key = [k.toFixed(3), last, fever, gold, lit.ll, lit.lc, lit.lr].join(); if (key === meterWas) return; meterWas = key;
  const z = p === null || fever ? null : PR.zoneAt(p); e.style.setProperty('--k', Math.max(0, k)); e.classList.toggle('hot', fever); $('shoot').classList.toggle('down', p !== null && (!fever || p > 0));
  // the places worth hitting now: lanterns that are still dark, then the wheel
  for (const u of e.querySelectorAll('u')) { const id = u.dataset.z; u.classList.toggle('in', z?.id === id); u.classList.toggle('want', id === 'wheel' ? pachi.board.allLit : !lit[id]); }
  const m = e.querySelector('.last'); m.hidden = !last || fever; if (last) m.style.left = (last - PR.LOW) / (1 - PR.LOW) * 100 + '%';
  $('powt').textContent = gold ? 'Gold wheel' : fever ? 'Hold to spray!' : p !== null ? zoneName(p) : last ? `Last: ${zoneName(last)}` : 'Hold, then let go'; const g = $('shoot'), s = gold ? 'Faster' : fever ? 'Hold!' : p !== null ? 'Let go!' : 'Hold to shoot'; if (g.textContent !== s) g.textContent = s;
}
export function velvetBar() {
  if (where !== 'door') return; const k = st.keys, left5 = GR.HARD5 - st.pity5, left4 = GR.HARD4 - st.pity4;
  $('dock').innerHTML = `<div class="vel"><div class="pity"><span>Five-star within <b>${left5}</b></span><span>Four-star within <b>${left4}</b></span><button id="odds">Odds and guests</button></div><div class="row"><button class="go" id="p1" ${k < 1 ? 'disabled' : ''}>Open one<small>1 key</small></button>${st.gold ? `<button class="go gold" id="pg">Diamond key<small>Someone new (${st.gold})</small></button>` : ''}<button class="go rose" id="p10" ${k < 10 ? 'disabled' : ''}>Open ten<small>10 keys</small></button></div></div>`;
  $('p1').onclick = () => nav.pull(1); $('p10').onclick = () => nav.pull(10); if (st.gold) $('pg').onclick = () => nav.pull(1, true); $('odds').onclick = oddsSheet;
}
export function setRoom(r) { where = r; document.body.dataset.room = r; $('dock').innerHTML = ''; win(0); $('pins').hidden = r !== 'hall'; $('tag').classList.remove('on'); $('feat').classList.toggle('on', r === 'door' && !view.portrait); host(r === 'slot' || r === 'pachi'); slotBar(); pachiBar(); velvetBar(); if (r === 'door') features(); }
let featT = 0;
// Only guests the player has met stand by the doors, so everyone else stays a surprise. Five-stars first.
function features() {
  clearInterval(featT); const met = roster.filter(c => st.owned[c.id]), five = met.filter(c => c.stars === 5), f = five.length > 1 ? five : [...five, ...met.filter(c => c.stars === 4)], els = [...$('feat').children]; let i = Math.floor(Math.random() * f.length);
  els.forEach(e => { e.classList.add('out'); e.removeAttribute('src'); }); if (!f.length) return;
  const show = (e, c) => { e.classList.add('out'); const im = new Image(); im.onload = () => setTimeout(() => { e.src = im.src; e.classList.remove('out'); }, 650); im.src = `assets/c/${c.id}.webp`; };
  const next = () => { if (where !== 'door') return clearInterval(featT); els.slice(0, f.length).forEach((e, k) => show(e, f[(i + k * Math.max(1, Math.floor(f.length / 2))) % f.length])); i++; };
  next(); if (f.length > 2) featT = setInterval(next, 6500);
}

// ---------------------------------------------------------------- dialogs
let onClose = null;
// on a phone the filters are one row that slides; keep the chosen one in sight
export function slideTabs(p) { const t = p.querySelector('.tabs.one'), o = t?.querySelector('.on'); if (o) t.scrollLeft = o.offsetLeft - t.offsetLeft - t.clientWidth / 2 + o.offsetWidth / 2; }
export function sheet(html, { wide = false, page = false, close = true, done } = {}) { const s = $('sheet'), p = s.querySelector('.paper'); p.className = 'paper' + (wide ? ' wide' : '') + (page ? ' page' : ''); p.innerHTML = (close ? '<button class="x" aria-label="Close">×</button>' : '') + html; s.hidden = false; p.scrollTop = 0; slideTabs(p); onClose = done; p.focus(); const x = p.querySelector('.x'); if (x) x.onclick = closeSheet; s.querySelector('.scrim').onclick = close ? closeSheet : null; return p; }
export function closeSheet() { if (!$('doors').hidden) return true; if ($('sheet').hidden) return false; $('sheet').hidden = true; play('back'); const f = onClose; onClose = null; f?.(); return true; }
// a page keeps the money and the corner button in reach; a dialog sits on top of them
export const pageOpen = () => !$('sheet').hidden && $('sheet').querySelector('.paper').classList.contains('page');
export const dropSheet = () => { $('sheet').hidden = true; onClose = null; };
export const sheetOpen = () => !$('sheet').hidden || !$('doors').hidden;
// Nine velvet doors. d.deck is already shuffled, and doors open in that order whichever ones are picked.
export function velvetDoors(d) {
  $('toasts').replaceChildren(); const e = $('doors'), mine = Object.keys(st.owned).filter(i => byId[i]); let n = 0, over = false, lockd = false;
  e.innerHTML = `<div class="in"><h2>Velvet doors</h2><p>Pick a door. Keep going until a bouncer throws you out.</p><div class="row9">${d.deck.map((_, i) => `<button class="vd" aria-label="Door ${i + 1}"><span class="prize"></span><img class="leaf l" src="assets/ui/door.webp" alt=""><img class="leaf r" src="assets/ui/door.webp" alt=""></button>`).join('')}</div><div class="tot"><span id="dt">Nothing yet</span><button class="go rose" id="dgo" hidden>Collect</button></div></div>`; e.hidden = false;
  const text = c => c.kind === 'dust' || c.kind === 'keys' ? `${c.n}` : c.kind === 'double' ? 'Double' : c.kind === 'bribe' ? 'Bribe' : 'Out!';
  const fill = (b, c, late) => { const p = b.querySelector('.prize'), g = mine.length && ['dust', 'keys', 'double'].includes(c.kind) ? mine[Math.floor(Math.random() * mine.length)] : null; p.innerHTML = `${c.kind === 'bouncer' ? '<img class="who" src="assets/ui/bouncer.webp" alt="">' : c.kind === 'bribe' ? '<img class="who b" src="assets/ui/ico_coin.webp" alt="">' : g ? `<img class="who g" src="assets/s/${g}.webp" alt="">` : ''}<b>${ICON[c.kind] ? `<img src="assets/ui/ico_${ICON[c.kind]}.webp" alt="">` : ''}${c.bribed && !late ? 'Bribed!' : text(c)}</b>`; b.classList.add('open', c.kind); if (late) b.classList.add('late'); };
  return new Promise(done => {
    const all = [...e.querySelectorAll('.vd')], left = new Set(all);
    const finish = () => { over = true; let k = n; for (const b of left) { b.disabled = true; setTimeout(() => fill(b, d.deck[k++], true), 700 + (k - n) * 60); } setTimeout(() => { const g = $('dgo'); g.hidden = false; g.textContent = d.dust || d.keys ? 'Collect' : 'Fair enough'; g.focus({ focusVisible: false }); g.onclick = () => { e.hidden = true; play('click'); done(); }; }, 1300); };
    all.forEach(b => b.onclick = async () => {
      if (over || lockd || !left.has(b)) return; lockd = true; left.delete(b); const c = d.deck[n++]; fill(b, c); play('doors'); await wait(330);
      if (c.kind === 'bouncer') play(c.bribed ? 'favour' : 'bouncer'); else if (c.kind === 'dust') play('win', c.n >= 15 ? 2 : 1); else if (c.kind === 'keys') play('gate', 3); else play('favour');
      $('dt').textContent = [c.keys && many(c.keys, 'key'), c.dust && `${c.dust} gold`].filter(Boolean).join(' and ') || (c.kind === 'bouncer' && !c.bribed ? 'Thrown out with nothing. Rude.' : 'Nothing yet');
      e.querySelector('.in > p').textContent = c.kind === 'bouncer' ? (c.bribed ? 'He takes the bribe and looks the other way.' : 'The bouncer has seen enough of you.') : c.kind === 'bribe' ? 'Keep it handy. The first bouncer can be bought.' : c.kind === 'double' ? 'Everything you have found so far is doubled.' : 'Pick another door.';
      if (n >= d.picks) finish(); lockd = false;
    });
  });
}
// each line drawn on a little copy of the reels, in the colour it lights up in when it pays
const lineArt = (l, i) => `<figure><svg viewBox="0 0 106 64" role="img" aria-label="Line ${i + 1}: ${l.map(k => ['top', 'middle', 'bottom'][k]).join(', ')}">${l.map((on, r) => [0, 1, 2].map(k => `<rect x="${3 + r * 20}" y="${3 + k * 20}" width="18" height="18" rx="4" fill="${k === on ? SV.LC[i] + '55' : '#ffffff14'}"/>`).join('')).join('')}<polyline points="${l.map((k, r) => `${12 + r * 20},${12 + k * 20}`).join(' ')}" fill="none" stroke="${SV.LC[i]}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg><figcaption>${i + 1}</figcaption></figure>`;
function paytable() {
  const names = { 1: 'Sevens', 2: 'Diamonds', 3: 'Lips', 4: 'Champagne', 5: 'Roses', 6: 'Cherries', 7: 'Dice' };
  sheet(`<h2>The ten lines</h2><p>A line pays when its first three, four or all five symbols match, starting from the left reel. All ten are always on. A win draws its line in the same color and boxes the symbols that paid.</p><div class="lines">${SR.LINES.map(lineArt).join('')}</div><h3>What each symbol pays</h3><p>Every spin is free. These are gold per line, and every ${DUST} gold is cast into a key.</p><div class="pays">${Object.keys(names).map(k => `<div><img src="assets/ui/sym_${SR.SYM[k]}.webp" alt=""><span><b>${names[k]}</b><br>${SR.PAY[k].map((m, i) => `${i + 3}: ${k === '1' && i === 2 ? 'jackpot' : fmt(m)}`).join('<br>')}</span></div>`).join('')}</div><h3>Specials</h3><div class="pays" style="grid-template-columns:1fr"><div><img src="assets/ui/sym_wild.webp" alt=""><span><b>Heart</b> stands in for any symbol above. Guests you have met sometimes throw a few in for you.</span></div><div><img src="assets/ui/sym_pearl.webp" alt=""><span><b>Shells</b> pay anywhere, without a line: ${[3, 4, 5].map(n => `${SR.SHELL_PAY[n]} gold for ${['three', 'four', 'five'][n - 3]}`).join(', ')}.</span></div><div><img src="assets/ui/sym_moon.webp" alt=""><span><b>Moons</b> on reels 1, 3 and 5 open After Hours: ${SR.FREE_SPINS} free spins, and every win raises the heat, up to 8 times the prize. Heat ${SR.HEAT_KEYS.join(' and ')} pays a key.</span></div><div><img src="assets/ui/sym_door.webp" alt=""><span><b>Doors</b>, three of them on the middle reels, let you pick from nine velvet doors until a bouncer shows you out. One of them hides a key. He is never behind the first one. A bribe buys off one bouncer.</span></div><div><img src="assets/ui/sym_seven.webp" alt=""><span><b>Five sevens</b> win the jackpot, all of it in keys. It stands at ${Math.floor(st.pot)} and grows with every spin.</span></div></div><h3>Holds and nudges</h3><p>About one losing spin in six comes back to you. With a <b>hold</b>, keep the reels you like and the rest spin again free. With a <b>nudge</b>, bump a reel by one symbol. The buttons show what comes in, and resting on one lights up the lines it would win. There is always a win to find, and ${Math.round(SR.OFFER_KEY * 100)}% of these wins drop a key as well. Auto passes on both and stops for velvet doors.</p>`);
}
const wedges = (L, kind) => { const m = {}; for (const d of L) { const k = d.kind + d.n; (m[k] ||= { ...d, w: 0 }).w += d.w; } return Object.values(m).filter(d => kind(d)).sort((a, b) => b.w - a.w); };
const chance = (L, f) => L.filter(f).reduce((a, d) => a + d.w, 0);
export function pachiHelp() {
  st.tips.pachi2 = true; changed('tips'); const { plain, gold } = PR.WHEELS, name = d => d.kind === 'fever' ? 'Instant fever' : d.kind === 'heat' ? `+${d.n} fever` : d.kind === 'keys' ? `${d.n} ${d.n > 1 ? 'keys' : 'key'}` : `${fmt(d.n)} gold`;
  const rows = L => wedges(L, () => true).map(d => `<tr><td>${name(d)}</td><td>${d.w}%</td></tr>`).join('');
  sheet(`<h2>How pachinko works</h2><p>Every ball is free, and everything here leads to keys. Every ${DUST} gold is cast into one.</p><ol class="steps"><li><b>Light the three lanterns.</b> They hang left, middle and right, so each one needs its own strength: hold the button while the meter fills, and let go to shoot. Auto keeps shooting at the strength you set. A lantern stays lit until you spin.</li><li><b>Drop a ball in the wheel cup.</b> It spins the wheel under it. With all three lanterns lit it spins the gold wheel ${PR.GOLD_SPINS} times in a row, and you get all ${PR.GOLD_SPINS} prizes. ${chance(gold, d => d.kind === 'keys')}% of its spins pay keys. The normal wheel pays keys on ${chance(plain, d => d.kind === 'keys')}%.</li><li><b>Fill the red tube for a fever.</b> Red cups and red wheel spots add to it. In a fever balls are free for ${PR.GATE_TIME} seconds and every ball in the big gate is a key, with no limit.</li></ol><table><tr><th>Other places</th><th>What they do</th></tr><tr><td>Lit lantern</td><td>${PR.LIT_LANTERN === 'split' ? 'Splits your ball into two' : 'Nothing more'}</td></tr><tr><td>Red cups, bottom row</td><td>+${PR.POCKETS.find(p => p.pay?.heat).pay.heat} fever out of ${PR.HEAT_FULL}</td></tr><tr><td>Gold cups, bottom row</td><td>The gold on their label</td></tr><tr><td>Dark cups, bottom row</td><td>Nothing</td></tr></table><h3>Gold wheel, each of the ${PR.GOLD_SPINS} spins</h3><table>${rows(gold)}</table><h3>Normal wheel</h3><table>${rows(plain)}</table>`);
}
export function oddsSheet() {
  const n5 = roster.filter(c => c.stars === 5).length, n4 = roster.length - n5;
  sheet(`<h2>Odds on the Velvet Floor</h2><table><tr><th>Behind the door</th><th>Base chance</th><th>Guaranteed</th></tr><tr><td>Five-star guest (${n5})</td><td>${(GR.RATE5 * 100).toFixed(1)}%</td><td>By pull ${GR.HARD5}</td></tr><tr><td>Four-star guest (${n4})</td><td>${(GR.RATE4 * 100).toFixed(0)}%</td><td>By pull ${GR.HARD4}</td></tr><tr><td>Fizz, gold or a spare key</td><td>The rest</td><td></td></tr></table><p style="margin-top:12px">The five-star chance climbs quickly from pull ${GR.SOFT5}. Guests of the same rarity are equally likely. Once ${GR.LATE} guests have visited, half of all repeats are swapped for somebody new.</p><h3>Champagne tower</h3><p>Small prizes add fizz to the tower. A guest you already know adds ${GR.DUPE_FIZZ[4]} fizz, or ${GR.DUPE_FIZZ[5]} for a five-star, and gains a heart. A full tower (${GR.FIZZ_FULL} fizz) pops into a diamond key, which always finds someone you have not met.</p><h3>Your record</h3><p>${fmt(st.stats.pulls)} doors opened, ${st.stats.five} five-star visits.</p>`);
}
export function settings() {
  const p = sheet(`<h2>Settings</h2><div class="set"><label for="s1">Music</label><input id="s1" type="range" min="0" max="1" step=".05" value="${st.music}"><label for="s2">Sounds</label><input id="s2" type="range" min="0" max="1" step=".05" value="${st.sound}"></div><div class="row" style="margin-top:6px"><button class="tog ${st.calm ? 'on' : ''}" id="s3">Softer flashes</button></div><h3>Your visit so far</h3><p>${[['spins', 'spin'], ['balls', 'ball'], ['fevers', 'fever'], ['pulls', 'door']].map(([k, w]) => `${fmt(st.stats[k])} ${w}${st.stats[k] === 1 ? '' : 's'}`).join(', ')}. Best spin: ${worth(st.stats.best)}.</p><p>${canSave() ? 'Progress is saved in this browser.' : 'This browser is blocking storage, so progress will not be kept.'}</p><div class="row"><button class="btn quiet" id="s4">Start over</button></div>`, { page: true });
  const y = document.createElement('section'); y.id = 'sync'; p.querySelector('h3').before(y); nav.syncPanel?.(y);
  $('s1').oninput = e => { st.music = +e.target.value; volumes(); changed('set'); }; $('s2').oninput = e => { st.sound = +e.target.value; volumes(); changed('set'); play('click'); }; $('s3').onclick = e => { st.calm = !st.calm; changed('set'); e.target.classList.toggle('on', st.calm); };
  $('s4').onclick = () => { const q = sheet(`<h2>Start over?</h2><p class="confirm">This erases your keys, your gold and all ${ownedCount()} guests in this browser. It cannot be undone.${nav.syncOn?.() ? ' Syncing stops here too. The online copy stays under your code.' : ''}</p><div class="row"><button class="btn quiet" id="no">Keep my progress</button><button class="btn" id="yes">Erase everything</button></div>`); q.querySelector('#no').onclick = closeSheet; q.querySelector('#yes').onclick = wipe; };
}
export const cardHtml = (c, own, extra = '') => `<button class="card s${c.stars} ${own ? '' : 'no'} ${own >= GR.MAX_HEARTS ? 'max' : ''} ${own && st.ach.foil[c.id] ? 'gilt' : ''}" data-id="${c.id}" style="--c:${c.color};--i:url(../assets/s/${c.id}.webp)" ${own ? '' : 'disabled'} aria-label="${own ? c.name : 'A guest you have not met'}">${own && st.love[c.id] ? `<i class="lv ${dateState(c.id)}" style="--k:${loveOf(c.id)}"></i>` : ''}<i class="im" style="background-image:url(assets/s/${c.id}.webp)"></i>${extra}<span><small>${'★'.repeat(c.stars)}</small>${own ? c.name : 'Not met yet'}${own && partnerOf(c.id) ? `<em class="duo ${pairState(c.id)}">♥ with ${firstName(byId[partnerOf(c.id)])}</em>` : ''}</span></button>`;
let filter = 'all';
export function book() {
  const n = ownedCount(), F = { all: 'Everyone', met: 'Met', five: 'Five-star', four: 'Four-star', m: 'Gentlemen', f: 'Ladies' }, wants = c => !!st.owned[c.id] && (dateState(c.id) === 'ready' || pairState(c.id) === 'ready');
  if (roster.some(wants)) F.want = 'Wants a date'; else if (filter === 'want') filter = 'all';
  const list = roster.filter(c => ({ all: true, met: st.owned[c.id], five: c.stars === 5, four: c.stars === 4, m: c.sex === 'm', f: c.sex === 'f', want: wants(c) })[filter]);
  const p = sheet(`<h2>Guest book</h2>${st.looks.on.title ? `<p class="mytitle">${st.looks.on.title}</p>` : ''}<p>You have met ${n} of ${roster.length}. ${n ? 'Choose a guest to see them up close.' : 'Your first guest is waiting behind the velvet door.'}</p><div class="tabs one">${Object.entries(F).map(([k, t]) => `<button class="tog ${k === filter ? 'on' : ''}" data-f="${k}">${t}${k === 'want' ? '<i class="dot"></i>' : ''}</button>`).join('')}</div><div class="grid">${list.map(c => cardHtml(c, st.owned[c.id] || 0, st.newIds.includes(c.id) ? '<b class="n">New</b>' : '')).join('')}</div>`, { wide: true, page: true });
  p.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { filter = b.dataset.f; play('click'); book(); });
  p.querySelectorAll('.card').forEach(b => b.onclick = () => { $('sheet').hidden = true; onClose = null; nav.showcase(b.dataset.id, 'book'); });
}
export function results(list) {
  return new Promise(done => {
    let e = $('res'); if (!e) { e = document.createElement('div'); e.id = 'res'; document.body.append(e); }
    e.innerHTML = `<div class="res-grid ${list.length === 1 ? 'one' : ''}">${list.map((r, i) => r.item ? `<div class="item" style="--n:${i}"><img src="assets/ui/ico_${ICON[r.item.kind]}.webp" alt=""><b>+${r.item.n}</b><small>${r.item.name}</small></div>` : `<div style="--n:${i}">${cardHtml(byId[r.id], st.owned[r.id], r.isNew ? '<b class="n">New</b>' : `<b class="fizzn">+${r.fizz} fizz</b>`).replace('class="card', 'style="width:100%" class="card').replace('style="width:100%" class', 'class')}</div>`).join('')}</div><div class="row"><button class="btn quiet" id="r0">Done</button>${st.keys >= list.length ? `<button class="btn" id="r1">Open ${list.length === 1 ? 'another' : 'ten more'}</button>` : ''}</div>`;
    e.querySelectorAll('.card').forEach(c => { c.style.width = '100%'; c.onclick = () => nav.showcase(c.dataset.id, 'res'); }); list.forEach((_, i) => setTimeout(() => play('item'), 120 + i * 70)); e.classList.add('on');
    e.inert = true; setTimeout(() => { e.inert = false; }, 700);   // a tap meant for the last arrival must not open a card or spend keys
    $('r0').onclick = () => { e.classList.remove('on'); play('back'); done(false); }; if ($('r1')) $('r1').onclick = () => { e.classList.remove('on'); done(true); };
  });
}

// ------------------------------------------------------- reacting to money
onChange((k, d) => {
  if (k === 'keys' || k === 'tower' || k === 'gold') velvetBar();
  if (k === 'tower') { const t = $('tower'); t.classList.remove('pop'); void t.offsetWidth; t.classList.add('pop'); play('pop'); toast('The tower is full! You have a diamond key.', where === 'door' ? null : 'Use it', () => nav.go('door')); if (!st.unlocked.keys) st.unlocked.keys = true; }
  if (k === 'cast') cast(d);
  if (k === 'unlock') setTimeout(() => toast('A key! It opens a door on the Velvet Floor.', 'Go there', () => nav.go('door')), 1200);
  if (k === 'quiet' && st.keys >= 1 && !st.unlocked.keys) { st.unlocked.keys = true; setTimeout(() => changed('unlock', 'keys'), 2600); }
  if (k === 'othertab') sheet('<h2>Open in another tab</h2><p>Pleasure Casino is running in a newer tab. This one has stopped saving so the two do not overwrite each other. Reload here to carry on in this tab.</p><div class="row"><button class="btn" onclick="location.reload()">Reload</button></div>', { close: false });
});
$('tower').onclick = () => { play('click'); toast(`${Math.floor(st.fizz)} of ${GR.FIZZ_FULL} fizz. A full tower becomes a diamond key, which always finds someone new.`); };
