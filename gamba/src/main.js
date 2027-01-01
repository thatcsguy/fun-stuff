import * as THREE from 'three';
import { poke, touch } from './clicks.js';
import { load, st, refill, changed, give, save, count, peak, TEST } from './state.js';
const away = load();
// ?admin: test mode on its own save. Delete src/admin.js to leave it out of a public version.
const admin = TEST ? await import('./admin.js').catch(() => null) : null; admin?.seed();
const { camera, resize, render, setScene, pointer, tickPointer, view, fade, canvas, bloom } = await import('./stage.js');
const hall = await import('./hall.js');
const SV = await import('./slotview.js');
const PV = await import('./pachiview.js');
const velvet = await import('./velvet.js');
const { slot, pachi } = await import('./games.js');
const ui = await import('./ui.js');
const audio = await import('./audio.js');
const { tickTweens, damp, lerp, wait, clamp } = await import('./fx.js');
const { roster, byId } = await import('./roster.js');
const { fond, FOND, dateState, loveOf, loadDate, partnerOf, pairId, pairState } = await import('./love.js');
const D = await import('./date.js');
const GR = await import('./rules/gacha.js');
const MS = await import('./missions.js');
const { isAway } = await import('./rules/missions.js');
const PK = await import('./pockets.js'), LK = await import('./looks.js');
const TB = await import('./topbar.js'), SY = await import('./sync.js');
const { $ } = ui;

let room = 'hall', busy = false, pan = 0, started = false;
// --- camera places
const P = new THREE.Vector3(0, 4.2, 16), L = new THREE.Vector3(0, 2.4, 0), wantP = new THREE.Vector3(), wantL = new THREE.Vector3();
const T19 = Math.tan(19 * Math.PI / 180);
const far = (w, h) => Math.max(h / (2 * T19), w / (2 * T19 * view.aspect));    // distance that fits w by h
function aim() {
  if (room === 'hall') { const d = view.portrait ? 12.6 : Math.max(12.7, far(11.8, 1)); wantP.set(pan * .8, 3.35, d + .3); wantL.set(pan, 2.25 - (view.portrait ? .2 : 0), 0); }
  if (room === 'slot') { const d = far(3.7, 3.7); wantP.copy(SV.world(0, 2.2, .55 + d)); wantL.copy(SV.world(view.portrait ? 0 : 0, 2.12 - (view.portrait ? .5 : .1), .55)); }
  if (room === 'pachi') { const d = far(view.portrait ? 2.86 : 2.5, 3.12), x = view.portrait ? .17 : 0; wantP.copy(PV.world(x, 2.2, .5 + d)); wantL.copy(PV.world(x, PV.boardMid - (view.portrait ? .5 : .28), .5)); }
  if (room === 'door') { const d = far(4.4, 6.5); wantP.set(0, 3.0, hall.DOOR_AT[2] + d); wantL.set(0, 3.15, hall.DOOR_AT[2]); }
}
function go(r, free) {
  if (busy || r === room) return;
  if (free); else if (r === 'pachi' && !st.unlocked.pearls) { audio.play('deny'); ui.toast('Pachinko takes pearls. Win some on the slots first.', 'Go to slots', () => go('slot')); return; }
  if (r === 'door' && !st.unlocked.keys) { audio.play('deny'); ui.toast(st.unlocked.pearls ? 'The Velvet Floor takes keys. Win them at pachinko.' : 'The Velvet Floor takes keys. Start with the slots.', 'Go there', () => go(st.unlocked.pearls ? 'pachi' : 'slot')); return; }
  if (r !== 'hall') audio.play('click'); $('toasts').replaceChildren();
  room = r; slot.active = r === 'slot'; pachi.active = r === 'pachi'; slot.auto = 0; pachi.stop(); velvet.resetDoor();
  aim(); hall.clearFor(r === 'hall' ? null : wantP, wantL, r === 'door' ? 2.6 : 1.9); ui.setRoom(r); audio.setRoom({ hall: 'hall', slot: 'slot', pachi: 'pachi', door: 'velvet' }[r]);
  if (r === 'pachi') pachi.run();
  if (r === 'pachi' && !st.tips.pachi2) setTimeout(() => room === 'pachi' && !ui.sheetOpen() && ui.pachiHelp(), 900);
}
// --- pulling
function meet(r) { if (!r.id) return; if (r.isNew) { st.met.push(r.id); st.newIds.push(r.id); } }
async function pull(n, golden) {
  if (busy) return; if (golden ? st.gold < 1 : st.keys < n) { audio.play('deny'); return; }
  busy = true; if (golden) st.gold--; else st.keys -= n;
  // results are decided and saved before the show, so a closed tab loses nothing
  const list = []; for (let i = 0; i < n; i++) { const r = GR.pull(Math.random, st, roster, golden); st.stats.pulls++; if (golden) count('diamonds'); if (r.stars === 5) { st.stats.five++; if (!golden) { if (st.stats.lastFive && st.stats.pulls - st.stats.lastFive <= 5) count('quickFive'); st.stats.lastFive = st.stats.pulls; } } peak('pityBest', st.pity5); r.copies = st.owned[r.id]; if (r.id && !r.isNew) fond(FOND.again, r.id); meet(r); list.push(r); }
  const fizz = list.reduce((a, r) => a + (r.fizz || 0) + (r.item?.kind === 'fizz' ? r.item.n : 0), 0); for (const r of list) if (r.item && r.item.kind !== 'fizz') st[r.item.kind] += r.item.n;
  st.fizz += fizz; changed('pull'); save(); await arrivals(list, golden);
  audio.setRoom('velvet'); const more = await ui.results(list); busy = false; room = 'door'; ui.setRoom('door');
  if (Object.keys(st.owned).length === roster.length && !st.tips.all) { st.tips.all = true; changed('tips'); fullHouse(); } else if (more) pull(n); else { const h = list.find(r => r.id && (r.copies === 3 || r.copies === 5)); if (h) ui.toast(h.copies === 5 ? `${ui.firstName(byId[h.id])} has five hearts: better odds on every mission.` : `${ui.firstName(byId[h.id])} has three hearts, and now rests half as long after missions.`, null, null, 7000); const r = list.find(r => r.isNew && pairState(r.id) === 'ready'); if (r) ui.toast(`${ui.firstName(byId[r.id])} and ${ui.firstName(byId[partnerOf(r.id)])} want to see you. Together.`, 'Join them', () => date(pairId(r.id))); }
}
// the show at the door, for guests who are already decided and saved
async function arrivals(list, golden) {
  ui.setRoom('none'); $('toasts').replaceChildren(); $('hud').hidden = true;
  const people = list.filter(r => r.id), ids = [...new Set(people.map(r => r.id))], pre = velvet.preload(ids);
  const skip = () => velvet.skip(); addEventListener('pointerdown', skip); addEventListener('keydown', skip);
  try {
    await velvet.openDoor(list, golden); await pre;
    for (const r of people) { await velvet.reveal(byId[r.id], r); removeEventListener('pointerdown', skip); removeEventListener('keydown', skip); await tapOn(); addEventListener('pointerdown', skip); addEventListener('keydown', skip); fade.flash = .5; velvet.hide(); }
  } finally { removeEventListener('pointerdown', skip); removeEventListener('keydown', skip); velvet.hide(); fade.flash = 0; velvet.resetDoor(); }
  // newcomers join the hall only now: anywhere earlier and their standee gives the surprise away
  for (const r of people) if (r.isNew) hall.addGuest(r.id, st.met.indexOf(r.id), true); hall.clearFor(wantP, wantL, 2.6);
  velvet.unload(ids); $('hud').hidden = false; give('fizz', 0); if (st.fizz >= GR.FIZZ_FULL) { st.fizz -= 1; give('fizz', 1); }
}
// An invitation won on a mission: one certain guest, and the champagne and pity counters stay as they are.
async function arrive(id) {
  if (busy || viewing || !id || st.owned[id] || st.mis.invite !== id) return; go('door', true); busy = true;
  const c = byId[id], r = { stars: c.stars, id, isNew: true, fizz: 0, copies: 1 }; st.owned[id] = 1; st.mis.invite = null; if (c.stars === 5) st.stats.five++; meet(r); changed('pull'); save();
  await wait(900); await arrivals([r], false); busy = false; room = 'door'; ui.setRoom('door'); audio.setRoom('velvet');
  if (Object.keys(st.owned).length === roster.length && !st.tips.all) { st.tips.all = true; changed('tips'); fullHouse(); } else ui.toast(`${ui.firstName(c)} accepted your invitation.`);
}
const tapOn = () => new Promise(r => { const e = document.createElement('div'); e.className = 'tapon'; e.textContent = 'Tap to continue'; document.body.append(e); const f = ev => { if (ev.type === 'keydown' && !['Enter', ' ', 'Escape'].includes(ev.key)) return; removeEventListener('pointerdown', f); removeEventListener('keydown', f); e.remove(); setTimeout(r, 30); }; setTimeout(() => { addEventListener('pointerdown', f); addEventListener('keydown', f); }, 250); });
function fullHouse() { audio.play('jackpot'); go('hall'); hall.cheer(400); SV.rain(300); ui.sheet(`<h2>Full house</h2><p>All ${roster.length} guests have checked in. Nobody has ever filled the place before, and Seraphine is pretending not to be impressed.</p><p>It took you ${st.stats.pulls.toLocaleString('en-US')} doors, ${st.stats.spins.toLocaleString('en-US')} spins and ${st.stats.balls.toLocaleString('en-US')} pachinko balls. The drinks are on the house, forever.</p>`); }
// --- a date: the machines wait where they are until the player is back
const midGame = () => { if (!(slot.busy && !slot.offer || pachi.board.gate || pachi.busy)) return false; slot.auto = 0; ui.toast(room === 'slot' ? 'Finish this spin first.' : 'Finish this round first.'); return true; };
async function date(id, from) {
  if (D.on || busy) return; if (midGame()) return;
  const gone = (id.startsWith('duo-') ? id.split('-').slice(1) : [id]).find(x => isAway(st, x)); if (gone) { audio.play('deny'); return ui.toast(`${ui.firstName(byId[gone])} isn’t here right now. ${MS.whereIs(gone)}`); }
  if (viewing) viewing.close(true); const was = [slot.active, pachi.active]; slot.active = pachi.active = false; pachi.stop(); slot.auto = 0; busy = true; $('toasts').replaceChildren(); audio.setRoom('velvet');
  try { await D.date(id); } catch { ui.toast('That evening could not be loaded. Try again in a moment.'); }
  document.activeElement?.blur(); busy = false; [slot.active, pachi.active] = was; audio.setRoom({ hall: 'hall', slot: 'slot', pachi: 'pachi', door: 'velvet' }[room]); ui.syncMoney(); ui.side(); if (room === 'slot') ui.slotBar(); if (room === 'pachi') { ui.pachiBar(); pachi.run(); } if (from === 'book') ui.book();
}
// --- looking at one guest
let viewing = null;
async function showcase(id, from) {
  if (viewing || busy && from !== 'res') return; const c = byId[id]; viewing = { id, from }; const res = $('res'); if (from === 'res') res.classList.remove('on'); st.newIds = st.newIds.filter(i => i !== id); changed('seen');
  $('hud').hidden = true; $('pins').hidden = true; $('tag').classList.remove('on'); $('toasts').replaceChildren(); await velvet.preload([id]); await velvet.showcase(c); audio.play('hello');
  const bar = document.createElement('div'); bar.id = 'rvbar'; const mine = roster.filter(r => st.owned[r.id]), i = mine.indexOf(c);
  const ds = dateState(id), love = document.createElement('div'); love.className = `rvlove ${ds}`; love.style.setProperty('--k', loveOf(id)); if (from !== 'res') { love.innerHTML = `<span>${ds === 'done' ? 'Yours' : ds === 'none' ? 'Affection' : 'Smitten'}</span><i class="lb"><i></i></i><p></p>${ds === 'ready' || ds === 'done' ? `<button class="btn" id="godate">${ds === 'done' ? 'Relive the date' : 'Go on a date'}</button>` : ''}`; if (ds === 'done') loadDate(id).then(d => { love.querySelector('p').innerHTML = `<b>${d.keepsake.name}</b> ${d.keepsake.note}`; }).catch(() => {}); else love.querySelector('p').textContent = ds === 'none' ? 'Play the slots or pachinko with them at your side.' : ds === 'soon' ? 'Still planning the perfect evening for you.' : ''; $('rv').querySelector('.rv-panel').append(love); }
  // the other half of a double date: only a silhouette until the player has met them
  const mate = byId[partnerOf(id)]; if (mate && from !== 'res') { const ps = pairState(id), e = document.createElement('div'), nm = ui.firstName(mate); e.className = `rvduo ${ps}`; e.innerHTML = `<i><b style="background-image:url(assets/s/${mate.id}.webp)"></b></i><p>Double date with ${nm}<small>${ps === 'apart' ? `Meet ${nm} to open it.` : ps === 'done' ? 'It went very well.' : 'They are both waiting for you.'}</small></p>${ps === 'apart' ? '' : `<button class="btn" id="goduo">${ps === 'done' ? 'Watch again' : 'Join them'}</button>`}`; $('rv').querySelector('.rv-panel').append(e); if ($('goduo')) $('goduo').onclick = () => date(pairId(id), from); }
  const panel = $('rv').querySelector('.rv-panel'), gone = isAway(st, id); if (from !== 'res') panel.insertAdjacentHTML('beforeend', MS.jobLine(id) + MS.heartLine(id) + PK.foilLine(id));
  bar.innerHTML = `${mine.length > 1 && from !== 'res' ? '<button class="ghost" data-d="-1">Previous</button><button class="ghost" data-d="1">Next</button>' : ''}${MS.giftsOpen() && from !== 'res' ? '<button class="ghost" id="gift">Give a present</button>' : ''}<button class="ghost" id="inv" ${gone ? 'disabled' : ''}>${gone ? MS.whereIs(id).replace(/\.$/, '') : ui.hostId() === id ? 'At your side' : 'Invite to your side'}</button>`; document.body.append(bar);
  const end = () => { bar.remove(); velvet.hide(); velvet.unload([id]); viewing = null; $('hud').hidden = false; $('pins').hidden = room !== 'hall' || busy; };
  viewing.close = quiet => { end(); if (quiet === true) return; audio.play('back'); if (from === 'book') ui.book(); if (from === 'mis') MS.show(); if (from === 'pockets') PK.pockets(); if (from === 'res') res.classList.add('on'); };
  if ($('gift')) $('gift').onclick = () => { audio.play('click'); MS.giftSheet(id, () => { if (viewing?.id === id) { end(); showcase(id, from); } }); }; if ($('godate')) $('godate').onclick = () => date(id, from); bar.querySelector('#inv').onclick = e => { st.host = id; changed('host'); audio.play('hello'); e.target.textContent = 'At your side'; ui.host(room === 'slot' || room === 'pachi'); };
  bar.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { const n = mine[(i + +b.dataset.d + mine.length) % mine.length].id; end(); showcase(n, from); });
}
Object.assign(ui.nav, { go, pull, showcase, date, arrive,
  stuck: () => D.on || busy || !!viewing || velvet.isShowing() || midGame(),
  quiet: on => { if (on) { slot.auto = 0; pachi.stop(); } document.activeElement?.blur(); document.body.classList.toggle('inmis', on); if (room === 'slot') ui.slotBar(); if (room === 'pachi') ui.pachiBar(); },
  // not the moment for a message about achievements
  hush: () => D.on || busy || !!viewing || velvet.isShowing() || ui.sheetOpen() || MS.isShowing() || slot.busy && !slot.auto || !!slot.offer || !!slot.free || !!pachi.board.gate || pachi.wait || $('show').classList.contains('on'),
  home: r => { viewing?.close(true); go(r, true); }, redock: () => { if (room === 'slot') ui.slotBar(); if (room === 'pachi') ui.pachiBar(); },
  rehost: () => { if (!D.on) ui.host(room === 'slot' || room === 'pachi'); },
});

// --- the top bar: where the player is, one step back, and all the way back to the floor
const ROOM = { slot: 'Slots', pachi: 'Pachinko', door: 'Velvet Floor' };
function stepName() {
  if (viewing) return { book: 'Guest book', res: 'Your guests', mis: 'Missions', pockets: 'Your Pockets' }[viewing.from] || ROOM[room] || null;
  if (MS.isShowing()) return MS.stepName() || ROOM[room] || null;
  return ui.pageOpen() ? ROOM[room] || null : null;
}
function stepBack() { if (!stepName()) return false; if (viewing) viewing.close?.(); else if (ui.pageOpen()) ui.closeSheet(); else MS.step() || MS.close(); return true; }
TB.begin({
  where: () => {
    const res = !!$('res')?.classList.contains('on'), hidden = !started || D.on || busy && !viewing && !res, floor = room === 'hall' && !viewing && !MS.isShowing() && !ui.pageOpen();
    return { hidden, mode: busy ? 'none' : floor ? 'menu' : 'home', back: stepName(), page: ui.pageOpen() };
  },
  back: stepBack,
  home: () => { if (busy) return; audio.play('back'); ui.dropSheet(); MS.close(true); viewing?.close(true); go('hall'); },
});

// --- hall: pointing, picking, swiping
let drag = null;
canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, pan, moved: false }; });
addEventListener('pointermove', e => {
  if (!started || velvet.isShowing()) return;
  if (room === 'slot' || room === 'pachi') { canvas.style.cursor = e.target === canvas && touch(e.clientX, e.clientY, ui.hostId()) ? 'pointer' : ''; return; }
  if (room !== 'hall') return;
  if (drag && e.buttons && view.portrait) { const d = e.clientX - drag.x; if (Math.abs(d) > 8) drag.moved = true; pan = clamp(drag.pan - d / view.w * 5.2, -4.3, 4.3); }
  if (e.target !== canvas) { hall.setHover(null); canvas.style.cursor = ''; return; }
  const h = hall.pick(e.clientX / view.w * 2 - 1, 1 - e.clientY / view.h * 2); hall.setHover(h?.guest || null); canvas.style.cursor = h ? 'pointer' : '';
});
canvas.addEventListener('pointerup', e => {
  const d = drag; drag = null; if (!started || !d || d.moved || velvet.isShowing()) return;
  if ((room === 'slot' || room === 'pachi') && poke(e.clientX, e.clientY, ui.hostId(), ui.tell)) return;
  if (room === 'slot') { SV.root.updateMatrixWorld(); const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(e.clientX / view.w * 2 - 1, 1 - e.clientY / view.h * 2), camera); if (r.intersectObject(SV.leverHit, true)[0]) slot.spin(); return; }
  if (room !== 'hall') return; const h = hall.pick(e.clientX / view.w * 2 - 1, 1 - e.clientY / view.h * 2); if (h?.guest) showcase(h.guest.id, 'hall'); else if (h?.place) go(h.place);
});
addEventListener('keydown', e => {
  if (!started) return;
  if (D.on) { if (e.key === 'Escape') D.leave(); else if ((e.key === ' ' || e.key === 'Enter') && e.target.tagName !== 'BUTTON') { e.preventDefault(); if (!e.repeat) D.tapOn(); } return; }
  if (e.key === 'Escape') { if (TB.closeMenu(true) || ui.closeSheet()) return; if (stepBack()) return; if (MS.close()) return; if (viewing) return viewing.close?.(); if (!busy) go('hall'); return; }
  if (ui.sheetOpen() || viewing || busy || MS.isShowing() || TB.menuOpen()) return;
  if (room === 'slot' && slot.offer && /^[1-5]$/.test(e.key)) return ui.pickReel(+e.key - 1);
  if (e.key === ' ') { if (e.target.tagName === 'BUTTON' && !e.target.closest('#dock,#offer')) return; e.preventDefault(); if (e.repeat) return; if (room === 'slot') slot.spin(); if (room === 'pachi') pachi.press(); }
  if (room === 'pachi' && pachi.lock && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && e.target.id !== 'pow') { st.power = clamp(st.power + (e.key === 'ArrowLeft' ? -.02 : .02), .15, 1); ui.pachiBar(); }
});
addEventListener('keyup', e => { if (e.key === ' ') { if (room === 'slot' || room === 'pachi') e.preventDefault(); pachi.release(); } });
addEventListener('blur', () => { pachi.firing = false; pachi.charge = null; });
document.querySelectorAll('#pins button').forEach(b => b.onclick = () => go(b.dataset.go));

// --- labels over the machines, and guests chatting
const pinAt = { slot: [hall.SLOT_AT[0], 1.0, 2.6], pachi: [hall.PACHI_AT[0], 1.0, 2.6], door: [0, .75, -1.4] }, v = new THREE.Vector3(); let chat = null, chatT = 5;
function labels(dt) {
  if (room !== 'hall') return;
  document.querySelectorAll('#pins button').forEach(b => { v.set(...pinAt[b.dataset.go]).project(camera); b.style.transform = `translate(${clamp((v.x + 1) / 2 * view.w, b.offsetWidth / 2 + 8, view.w - b.offsetWidth / 2 - 8)}px,${(1 - v.y) / 2 * view.h}px) translate(-50%,-50%)`; const k = b.dataset.go, lock = (k === 'pachi' && !st.unlocked.pearls) || (k === 'door' && !st.unlocked.keys); b.classList.toggle('locked', lock); b.classList.toggle('call', !lock && ((k === 'slot' && !st.stats.spins) || (k === 'pachi' && st.unlocked.pearls && !st.stats.balls) || (k === 'door' && (st.keys >= 10 || st.gold > 0 || (st.keys > 0 && !st.stats.pulls))))); });
  const tag = $('tag'), h = hall.hover; chatT -= dt; if (chatT < 0 && !h) { if (chat) { chat = null; chatT = 3 + Math.random() * 5; } else { const a = hall.guestList.filter(g => hall.screenOf(g).ok && g.show > .9); chat = a.length ? { g: a[Math.floor(Math.random() * a.length)] } : null; if (chat) { chat.g.hop = 1; const c = chat.g.c; chat.t = [c.greet, c.greet, c.win, `Likes: ${c.likes.toLowerCase()}`][Math.floor(Math.random() * 4)]; if (chat.t.startsWith('Likes')) chat.t = c.greet; } chatT = 4; } }
  const g = h || chat?.g; tag.classList.toggle('on', !!g && !covered()); if (!g || covered()) return; const s = hall.screenOf(g), html = h ? `<span>${g.c.name}<small>${g.c.title}</small></span>` : `<span>${chat.t}</span>`; if (tag.dataset.k !== html) { tag.dataset.k = html; tag.innerHTML = html; } tag.style.transform = `translate(${clamp(s.x, 130, view.w - 130)}px,${Math.max(90, s.y)}px) translate(-50%,-100%)`;
}
// --- small things noticed twice a second: counters for odd moments, and the tip about the tower
let idle = 0;
function moments() {
  PK.notice();
  const still = !pachi.board.balls.length && !slot.busy && !pachi.busy;
  if (still && st.coins < 25 && st.pearls < 1 && st.keys < 1) peak('brokeOnce', 1); if (still && st.pearls === 69) peak('niceOnce', 1);
  idle = covered() || document.hidden ? 0 : idle + .5; peak('idleBest', Math.floor(idle / 60));
  if (st.fizz > 0 && !st.tips.fizz && !busy && !viewing && !D.on && !ui.sheetOpen() && !MS.isShowing() && !TB.menuOpen() && !st.gold) {
    st.tips.fizz = true; changed('tips'); const t = $('tower'); t.classList.add('look'); setTimeout(() => t.classList.remove('look'), 9000);
    ui.toast('That is fizz in your champagne tower. Repeat guests bring more, and a full tower becomes a diamond key, which always finds someone new.', 'Lovely', () => {});
  }
}
// --- the loop
let prev = performance.now(), T = 0, slowTick = 0;
let lean = 1;                                    // how much the view follows the mouse: not at all at the machines
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.05, Math.max(.0005, (now - prev) / 1000)); prev = now; T += dt; step(dt);
}
// the name bubble belongs to the open hall only: gone the moment anything covers it
const covered = () => room !== 'hall' || busy || !!viewing || D.on || velvet.isShowing() || ui.sheetOpen() || MS.isShowing() || TB.menuOpen();
function step(dt) {
  TB.sync(); LK.step(dt);
  if (covered()) { $('tag').classList.remove('on'); hall.setHover(null); chat = null; }
  if (D.on) { tickTweens(dt); tickPointer(dt); return; }      // the casino holds still during a date
  tickTweens(dt); tickPointer(dt); pachi.update(dt); velvet.update(dt, T);
  if (!velvet.isShowing()) { aim(); const k = room === 'hall' ? 2.6 : 3.4; if (!velvet.driving) { for (const c of 'xyz') { P[c] = damp(P[c], wantP[c], k, dt); L[c] = damp(L[c], wantL[c], k, dt); } lean = damp(lean, { hall: 1, slot: 0, pachi: 0 }[room] ?? .22, k, dt); const a = lean < .002 ? 0 : lean; camera.position.set(P.x + pointer.sx * .75 * a, P.y + pointer.sy * .28 * a, P.z); camera.lookAt(L.x + pointer.sx * .35 * a, L.y, L.z); } hall.update(dt, T); SV.update(dt, T); PV.update(dt, T, pachi.board, room === 'pachi'); labels(dt); }
  if ((slowTick += dt) > .5) { if (!document.hidden) st.stats.playMs += slowTick * 1000; slowTick = 0; refill(); if (started) moments(); }
  if (!velvet.isShowing()) bloom.strength = damp(bloom.strength, room === 'hall' ? .42 : .3, 3, dt); ui.tick(dt); const f = fade.flash, still = TB.menuOpen() || !$('sheet').hidden; if (st.calm) fade.flash = Math.min(f, .3); render(dt, still); fade.flash = f; if (f > 0 && !velvet.driving && !velvet.isShowing()) fade.flash = Math.max(0, f - dt * 2.5);
}
document.fonts?.load('40px Limelight').catch(() => {}); 
st.met = st.met.filter(id => byId[id]); st.met.forEach((id, i) => hall.addGuest(id, i));
setScene(hall.scene); resize(); aim(); ui.syncMoney(); requestAnimationFrame(frame);
await Promise.race([Promise.all([SV.ready, document.fonts?.ready]), wait(8000)]);
Object.assign(ui.nav, { entered: () => started, syncPanel: SY.panel, syncOn: SY.on }); await SY.begin();
const en = $('enter'); en.disabled = false; en.textContent = st.stats.spins ? 'Welcome back' : 'Come in'; en.focus({ focusVisible: false });
en.onclick = () => { audio.start(); audio.play('after'); started = true; MS.begin(); $('intro').classList.add('off'); setTimeout(() => $('intro').remove(), 900); $('hud').hidden = false; $('pins').hidden = false; changed('start'); if (away.away > 60) setTimeout(() => ui.toast(`${away.away.toLocaleString('en-US')} coins came in while you were away`), 1200); else if (!st.stats.spins) setTimeout(() => ui.toast('You have 10,000 coins on the house. Try the slots.'), 1500); };
window.__pc = { st, SY, MS, TB, PK, LK, date, D, fond, slot, pachi, hall, velvet, ui, go, pull, showcase, step, SV, PV, view, give, get room() { return room; }, get busy() { return busy; } };
admin?.panel(window.__pc);
