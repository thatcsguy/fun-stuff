// The top of the screen: money, one step back on the left, and the button in the right corner.
// That button opens the menu on the casino floor and leads back to the floor from everywhere else.
import { st } from './state.js';
import { roster, byId } from './roster.js';
import { dateState, pairState, hostId } from './love.js';
import { isAway } from './rules/missions.js';
import * as ui from './ui.js';
import * as MS from './missions.js';
import * as PK from './pockets.js';
import { play } from './audio.js';
import { ICON } from '../looks/champagne/icons.js';

const $ = id => document.getElementById(id), top = $('top'), corner = $('corner'), step = $('step'), menu = $('menu');
// someone wants a date: their bar is full, or both halves of a pair have arrived
const wanting = () => roster.filter(c => st.owned[c.id] && !isAway(st, c.id) && (dateState(c.id) === 'ready' || pairState(c.id) === 'ready')).length;
export const items = [
  { id: 'missions', label: 'Missions', sub: () => MS.status().text, dot: () => MS.status().call, locked: () => !MS.status().open, run: () => MS.show() },
  { id: 'book', label: 'Guest book', sub: () => { const n = wanting(); return n ? `${n} ${n > 1 ? 'want' : 'wants'} a date` : `${Object.keys(st.owned).length} of ${roster.length} met`; }, dot: () => wanting() > 0, run: () => ui.book() },
  { id: 'awards', label: 'Achievements', sub: () => PK.doneText(), dot: () => PK.unclaimed() > 0, run: () => PK.achievements() },
  { id: 'bag', label: 'Your Pockets', sub: () => { if (PK.fullCards()) return 'A full stamp card'; const n = MS.bagCount() + PK.itemCount(); return n ? `${n} ${n > 1 ? 'things' : 'thing'} inside` : 'Money and more'; }, dot: () => PK.fullCards() > 0, run: () => PK.pockets() },
  { id: 'settings', label: 'Settings', sub: () => 'Sound and save', run: () => ui.settings() },
];
const shown = () => items.filter(i => !i.show || i.show());
let ctl = null, key = '', open = false;
// main.js says where the player is and what the buttons do
export const begin = c => { ctl = c; };

export const menuOpen = () => open;
export function closeMenu(focus) { if (!open) return false; open = false; menu.classList.remove('on'); corner.setAttribute('aria-expanded', 'false'); key = ''; sync(); setTimeout(() => { if (!open) menu.hidden = true; }, 480); if (focus) corner.focus(); return true; }
// whoever is at your side, at the head of the menu
const me = () => { const c = byId[hostId()]; return c ? `<div class="me"><span class="face" style="--c:${c.color}"><i style="background-image:url(assets/s/${c.id}.webp)"></i></span><div><small>At your side</small><b>${c.name}</b><p>${c.title}</p></div></div>` : ''; };
function openMenu(byKey) {
  open = true; menu.hidden = false; corner.setAttribute('aria-expanded', 'true'); play('hello'); $('toasts').replaceChildren();
  menu.querySelector('.list').innerHTML = me() + shown().map((i, n) => `<button role="menuitem" data-i="${i.id}" style="--n:${n}"><span class="ic">${ICON[i.id] || ''}<i class="dot" hidden></i></span><b>${i.label}</b><small></small></button>`).join('');
  menu.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { const i = items.find(x => x.id === b.dataset.i); if (i.locked?.()) { play('deny'); return ui.toast('Missions open once you have met three guests.'); } closeMenu(); play('click'); i.run(); });
  key = ''; sync(); fill(); void menu.offsetWidth; menu.classList.add('on'); if (byKey) menu.querySelector('[data-i]').focus();
}
function fill() {
  const any = items.some(i => i.dot?.() && (!i.show || i.show())); corner.classList.toggle('dotted', any && corner.dataset.mode === 'menu');
  if (corner.dataset.mode === 'menu' && !open) corner.setAttribute('aria-label', any ? 'Menu, something is waiting' : 'Menu');
  if (open) menu.querySelectorAll('[data-i]').forEach(b => { const i = items.find(x => x.id === b.dataset.i), s = b.querySelector('small'), t = i.sub(), d = !!i.dot?.(); if (s.textContent !== t) s.textContent = t; b.querySelector('.dot').hidden = !d; b.classList.toggle('call', d); b.classList.toggle('locked', !!i.locked?.()); });
}
// Called every frame; touches the page only when something changed. { hidden, mode: 'menu' | 'home' | 'none', back: text or null, page }
export function sync() {
  if (!ctl) return; const s = ctl.where(), k = [s.hidden, s.mode, s.back, s.page, open].join('|'); if (k === key) return; key = k;
  if (open && (s.hidden || s.mode !== 'menu')) return void closeMenu();
  top.hidden = s.hidden; document.body.classList.toggle('onpage', !!s.page); step.hidden = !s.back; if (s.back) step.querySelector('b').textContent = s.back;
  corner.style.visibility = s.mode === 'none' ? 'hidden' : ''; corner.dataset.mode = s.mode; corner.innerHTML = open ? ICON.shut : s.mode === 'menu' ? ICON.menu : ICON.home;
  const name = open ? 'Close the menu' : s.mode === 'menu' ? 'Menu' : 'Back to the casino floor'; corner.setAttribute('aria-label', name); corner.title = name; if (s.mode === 'menu') corner.setAttribute('aria-haspopup', 'menu'); else corner.removeAttribute('aria-haspopup'); fill();
}
setInterval(() => ctl && fill(), 500);

corner.onclick = e => { if (corner.dataset.mode === 'menu') open ? closeMenu() : openMenu(e.detail === 0); else ctl.home(); };
step.onclick = () => ctl.back();
menu.querySelector('.scrim').onclick = () => { closeMenu(); play('back'); };
menu.addEventListener('keydown', e => {
  const L = [...menu.querySelectorAll('[data-i]')], i = L.indexOf(document.activeElement), d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
  if (d) { e.preventDefault(); L[(i + d + L.length) % L.length].focus(); } if (e.key === 'Home') L[0].focus(); if (e.key === 'End') L.at(-1).focus();
  if (e.key === 'Tab') { e.preventDefault(); closeMenu(true); }
});

// A phone keeps :hover on whatever was tapped last, so a button would stay lit. Without a mouse those rules go.
if (matchMedia('(hover:none)').matches) {
  const strip = list => { for (let i = list.cssRules.length - 1; i >= 0; i--) { const r = list.cssRules[i];
    if (r.selectorText?.includes(':hover')) { const keep = r.selectorText.split(/,(?![^(]*\))/).filter(s => !s.includes(':hover')); if (keep.length) r.selectorText = keep.join(','); else list.deleteRule(i); }
    else if (r.cssRules && r.media) strip(r); } };
  for (const s of document.styleSheets) { try { strip(s); } catch { /* a font sheet from another site */ } }
}
