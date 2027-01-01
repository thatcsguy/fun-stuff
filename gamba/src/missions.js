// The mission board, picking a crew, the claim screen and the gift bag. The rules live in rules/missions.js.
import { st, save, changed, give, onChange, count, once, peak } from './state.js';
import { roster, byId } from './roster.js';
import { fond, loveFull, loveOf, dateState, hostId } from './love.js';
import * as R from './rules/missions.js';
import * as ui from './ui.js';
import { play } from './audio.js';
import { setGone, cheer } from './hall.js';
import { burst } from './clicks.js';
import { wait } from './fx.js';

const $ = id => document.getElementById(id), box = $('mis');
export let M = null, ready = null;
export const loadMissions = () => ready ||= Promise.all(['missions', 'traits', 'guests', 'gifts'].map(f => fetch(`missions/${f}.txt`).then(r => { if (!r.ok) throw Error(f); return r.text(); }))).then(([missions, traits, guests, gifts]) => { M = R.parse({ missions, traits, guests, gifts }); tick(); return M; }).catch(e => { ready = null; throw e; });
export const ctx = () => ({ M, byId, roster, rnd: Math.random, now: Date.now() });
const first = id => ui.firstName(byId[id]), num = n => Math.floor(n).toLocaleString('en-US');
const clock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `${h} h ${m} min` : `${m}:${String(s % 60).padStart(2, '0')}`; };
// One fixed color per suit wherever it matters for play (--H to --C in style.css), picked to stay apart for color-blind players too.
const SHAPE = {
  H: 'M12 21.500C3 14.500 2 10.500 2 8a5.200 5.200 0 0 1 10-2A5.200 5.200 0 0 1 22 8c0 2.500-1 6.500-10 13.500Z', D: 'M12 1 20.500 12 12 23 3.500 12Z',
  S: 'M12 1.500C20 8.500 22 11.500 22 14.300a4.700 4.700 0 0 1-8.400 2.900L15 22.500H9l1.400-5.300A4.700 4.700 0 0 1 2 14.300C2 11.500 4 8.500 12 1.500Z',
  C: 'M12 1.500a5 5 0 0 1 4.400 7.400 5 5 0 1 1-2.900 8.600L15 22.500H9l1.500-5a5 5 0 1 1-2.900-8.600A5 5 0 0 1 12 1.500Z', any: 'm12 1.500 3.200 6.900 7.500.9-5.500 5.200 1.400 7.400L12 18.200l-6.600 3.700 1.400-7.400L1.300 9.300l7.500-.9Z',
};
const suit = s => `<i class="su ${s}" title="${R.SUIT[s]?.[1] || 'Counts as any'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${SHAPE[s]}"/></svg></i>`;
const chip = s => `<span class="sp ${s}">${suit(s)}${R.SUIT[s][1]}</span>`;
const names = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
const commit = () => { changed('mis'); save(); };

// ---------------------------------------------------------------- the clock
let wasBack = false, wasOpen = null, goneKey = '', live = false;
export const begin = () => { setTimeout(() => { live = true; tick(); }, 1500); };      // once the player is in
export function tick() {
  if (!M) return; const m = st.mis, open = R.isOpen(st);
  if (R.refresh(ctx(), st)) { changed('mis'); if (view === 'board') board(); }
  const isBack = R.back(st);
  const gone = roster.filter(c => R.isAway(st, c.id)).map(c => c.id), key = gone.join(); if (key !== goneKey) { goneKey = key; setGone(gone); changed('host'); ui.nav.rehost?.(); }
  if (!live) return;
  if (wasOpen === false && open) setTimeout(() => ui.toast('You know three people now. That is a crew.', 'See the missions', () => show()), 1600);
  if (isBack && !wasBack && box.hidden) { play('favour'); ui.toast('Your crew is back.', 'How did it go?', () => show()); }
  wasBack = isBack; wasOpen = open;
  box.querySelectorAll('[data-until]').forEach(e => { e.textContent = clock(+e.dataset.until - Date.now()); });
  if (view === 'board' && isBack && !box.querySelector('.m-back')) board();
  if (view === 'away' && isBack) show();
}
setInterval(tick, 500);
// what the menu says about missions; call = something is waiting for the player
export function status() {
  const m = st.mis, open = !!M && R.isOpen(st), done = R.back(st); if (!open) return { open, call: false, text: 'Opens at three guests' };
  return { open, call: done || !!m.invite, text: done ? 'Your crew is back' : m.invite ? 'Someone is waiting' : m.out ? `Back in ${clock(m.out.end - Date.now())}` : 'Pick a job' };
}
export const bagCount = () => Object.values(st.mis.gifts).reduce((a, n) => a + n, 0) + st.mis.favorites.length;
// one step back inside the mission screens, if there is one
export const stepName = () => (view === 'crew' || view === 'away' || view === 'paid' ? 'Missions' : null);
export function step() { if (!stepName()) return false; play('back'); R.back(st) && view === 'away' ? claim() : board(); return true; }
export const redraw = () => { save(); tick(); if (view === 'board' || view === 'crew') board(); };      // for test mode

// ------------------------------------------------------------------ screens
let view = null, job = null, crew = [], run = 0;
export const isShowing = () => !box.hidden;
export function close(quiet) { if (box.hidden) return false; box.hidden = true; box.innerHTML = ''; view = null; run++; if (quiet !== true) play('back'); ui.nav.quiet?.(false); return true; }
export async function show() {
  try { await loadMissions(); } catch { return ui.toast('The mission board could not be loaded. Try again in a moment.'); }
  if (!R.isOpen(st)) return ui.toast('Missions open once you have met three guests.');
  if (ui.nav.stuck?.()) return; ui.nav.quiet?.(true); $('toasts').replaceChildren(); box.hidden = false;
  if (R.back(st)) return claim(); board();
}
const page = (html, cls) => { box.className = cls; box.innerHTML = html; box.scrollTop = 0; };
const ICO = { coins: 'ico_coin', pearls: 'ico_pearl', keys: 'ico_key', fizz: 'ico_fizz', gift: 'gift_favorite', favorite: 'gift_favorite', guest: 'ico_goldkey' };
const LOT = { coins: n => `${num(n)} coins`, pearls: n => `${n} ${n > 1 ? 'pearls' : 'pearl'}`, keys: n => `${n} ${n > 1 ? 'keys' : 'key'}`, fizz: n => `${n} fizz`, gift: n => `${n} ${n > 1 ? 'gifts' : 'gift'}`, favorite: () => 'Someone’s favorite thing', guest: () => 'A key to their door', crewlove: n => `${n}% affection for the crew` };
const pic = h => h.kind === 'crewlove' ? '<b class="hrtico">♥</b>' : `<img src="assets/ui/${h.kind === 'gift' && h.id ? 'gift_' + h.id : ICO[h.kind]}.webp" alt="">`;
const lot = h => `<span class="lot">${pic(h)}${h.kind === 'gift' && h.from ? names(h.from.map(g => M.gifts[g].name)) + (h.n > h.from.length ? ` and ${h.n - h.from.length} more` : '') : h.kind === 'gift' && h.id ? M.gifts[h.id].name : h.kind === 'favorite' && h.id ? `${M.guests[h.id].favorite}, for ${first(h.id)}` : LOT[h.kind](h.n)}</span>`;
const posterHtml = (p, tag = 'button') => { const q = M.missions[p.id]; return `<${tag} class="poster ${p.id} ${p.frozen ? 'iced' : ''}" data-uid="${p.uid}"><span class="art" style="background-image:url(assets/ui/job_${p.id}.webp)">${p.guest ? `<em class="shade ${byId[p.guest].stars === 5 ? 'five' : ''}"><i style="background-image:url(assets/s/${p.guest}.webp)"></i></em>` : ''}${p.frozen && p.bonus ? '<u>On ice, +25</u>' : ''}</span><b>${q.name}</b><span class="say">${q.line}</span><span class="wants"><small>Wants</small><small class="pc">${Math.min(95, q.base + (p.bonus || 0))}% to start</small><span class="three">${p.suits.map(chip).join('')}</span></span><span class="lots">${R.haul(ctx(), p.id, 1, p).map(lot).join('')}</span></${tag}>`; };
const face = (id, extra = '') => `<span class="face" style="--c:${byId[id].color}"><i style="background-image:url(assets/s/${id}.webp)"></i>${extra}</span>`;

function board() {
  view = 'board'; const m = st.mis, o = m.out, c = ctx(), caught = roster.filter(g => R.caughtNow(st, g.id)), bag = bagCount(), list = R.posters(st);
  page(`<h2>Missions</h2><p class="lead">${o ? 'One crew at a time. Yours is out there now.' : 'Pick a job, then pick three guests to send. They are gone for half an hour, even if you close the game.'}</p>
    <div class="posters n${list.length}">${list.map(p => posterHtml(p)).join('')}</div>
    <div class="strip">
      ${m.invite ? '<div class="note hot"><span>You have a key. Someone is waiting behind their door.</span><button class="btn" id="m-door">Open it</button></div>' : ''}
      ${o ? `<div class="note ${R.back(st) ? 'hot m-back' : ''}">${o.crew.map(id => face(id)).join('')}<span><b>${M.missions[o.poster.id].name}</b>${R.back(st) ? 'They are back.' : `Back in <time data-until="${o.end}">${clock(o.end - c.now)}</time>`}</span><button class="btn ${R.back(st) ? '' : 'quiet'}" id="m-out">${R.back(st) ? 'How did it go?' : 'Look in'}</button></div>` : ''}
      ${m.tab ? `<div class="note">${face('azrael')}<span><b>On Azriel’s tab</b>${R.tabHaul(c, m.tab).map(lot).join(' ')}<small>${R.tabGrowth(m.tab, c.now) < 1 ? 'Grows by a fifth every day, up to double.' : 'As big as it gets.'}</small></span><button class="btn" id="m-tab">Collect</button></div>` : ''}
      ${caught.map(g => `<div class="note">${face(g.id, '<em class="bars"></em>')}<span><b>${first(g.id)} ${R.canBail(st, g.id) ? 'got caught' : 'is out until tomorrow'}</b>Free in <time data-until="${m.caught[g.id].until}">${clock(m.caught[g.id].until - c.now)}</time></span>${R.canBail(st, g.id) ? `<button class="btn quiet" data-bail="${g.id}">Bail out, ${R.BAIL} coins</button>` : ''}</div>`).join('')}
      ${m.debt ? '<div class="note"><span><b>You signed something</b>The next mission pays nothing. Silas says thank you.</span></div>' : ''}
      ${m.crown ? `<div class="note">${face(m.crown, '<em class="crown">♛</em>')}<span><b>${first(m.crown)} wears the crown</b>Their next mission pays double.</span></div>` : ''}
    </div><div class="row mid"><button class="ghost" id="m-bag">Gift bag${bag ? ` (${bag})` : ''}</button><button class="ghost" id="m-help">How missions work</button></div>`, 'm-board');
  box.querySelectorAll('.poster').forEach(b => { const p = list.find(x => x.uid === +b.dataset.uid), taken = o?.poster.uid === p.uid; if (taken) { b.classList.add('taken'); b.disabled = true; b.insertAdjacentHTML('beforeend', '<u class="stamp">Crew is out</u>'); } b.onclick = () => { if (o) { play('deny'); return ui.toast(R.back(st) ? 'Hear how the last job went first.' : 'Wait for the crew to come back first.'); } job = p; crew = []; play('click'); pickCrew(); }; });
  if ($('m-out')) $('m-out').onclick = () => { play('click'); R.back(st) ? claim() : away(); };
  if ($('m-door')) $('m-door').onclick = () => { const id = m.invite; close(); ui.nav.arrive(id); };
  if ($('m-tab')) $('m-tab').onclick = () => { if (R.tabGrowth(m.tab, Date.now()) >= 1) count('tabFull'); const got = R.takeTab(ctx(), st); hand(got); commit(); play('big'); paidSheet('The tab is settled', got); board(); };
  box.querySelectorAll('[data-bail]').forEach(b => b.onclick = () => { if (!R.bail(ctx(), st, b.dataset.bail)) { play('deny'); return ui.toast(`Bail is ${R.BAIL} coins.`); } changed('coins', { n: -R.BAIL }); count('bails'); commit(); play('coin'); ui.toast(`${first(b.dataset.bail)} is out. They would like a nap.`); tick(); board(); });
  $('m-bag').onclick = () => { play('click'); bagSheet(); }; $('m-help').onclick = () => { play('click'); help(); };
}

// ------------------------------------------------------------- picking a crew
let sortBy = 'fit';
function pickCrew() {
  view = 'crew'; const c = ctx(), p = job, q = M.missions[p.id], now = c.now;
  page(`<div class="m-crew"><div class="left">${posterHtml(p, 'div')}</div><div class="mid"><div class="seats"></div><div class="odds"></div><div class="row mid"><button class="ghost" id="m-auto">Pick for me</button><button class="go rose" id="m-go">Send them</button></div></div>
    <div class="pool"><div class="tabs one">${[['fit', 'Best fit'], ['five', 'Five-stars'], ...R.SUITS.map(s => [s, suit(s) + ' ' + R.SUIT[s][1]])].map(([k, t]) => `<button class="tog ${k === sortBy ? 'on' : ''}" data-s="${k}">${t}</button>`).join('')}</div><div class="grid"></div></div></div>`, 'm-pick');
  const fits = id => p.suits.includes(byId[id].suit) || id === 'yuelan', grid = box.querySelector('.grid');
  const list = roster.filter(g => st.owned[g.id] && (sortBy === 'fit' || (sortBy === 'five' ? g.stars === 5 : g.suit === sortBy || g.id === 'yuelan'))).sort((a, b) => R.canGo(st, b.id, now) - R.canGo(st, a.id, now) || (sortBy === 'fit' ? fits(b.id) - fits(a.id) : 0) || b.stars - a.stars);
  grid.innerHTML = list.map(g => { const ok = R.canGo(st, g.id, now), t = M.traits[g.id]; return `<button class="card s${g.stars} ${ok ? '' : 'busy'}" data-id="${g.id}" style="--c:${g.color};--i:url(../assets/s/${g.id}.webp)" aria-label="${g.name}, ${R.SUIT[g.suit][1]}"><i class="im" style="background-image:url(assets/s/${g.id}.webp)"></i>${g.id === 'yuelan' ? suit('any') : suit(g.suit)}${st.mis.perk[g.id] ? '<b class="n">+10</b>' : st.mis.crown === g.id ? '<b class="n">♛</b>' : ''}<span>${first(g.id)}<em class="is ${g.id === 'yuelan' ? 'any' : g.suit}">${g.id === 'yuelan' ? 'Any suit' : R.SUIT[g.suit][1]}</em>${t ? `<em>${t.name}</em>` : ''}${ok ? '' : `<em>${R.resting(st, g.id, now) ? `Resting, ${clock(st.mis.rest[g.id] - now)}` : 'Locked up'}</em>`}</span></button>`; }).join('');
  grid.querySelectorAll('.card').forEach(b => b.onclick = () => toggle(b.dataset.id));
  box.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { sortBy = b.dataset.s; play('click'); const y = box.scrollTop; pickCrew(); box.scrollTop = y; }); ui.slideTabs(box);
  $('m-auto').onclick = () => { play('hello'); crew = best(p); drawCrew(); }; $('m-go').onclick = go; drawCrew();
}
function toggle(id) {
  const c = ctx(); if (crew.includes(id)) { crew = crew.filter(x => x !== id); play('back'); return drawCrew(); }
  if (!R.canGo(st, id, c.now)) { if (R.resting(st, id) && !R.isAway(st, id) && st.items.espresso) { play('hello'); return ui.toast(`${first(id)} is resting. An Espresso would wake them (you have ${st.items.espresso}).`, 'Use one', () => ui.nav.useItem('espresso', id, () => { if (view !== 'crew') return; const keep = crew, y = box.querySelector('.grid').scrollTop; pickCrew(); crew = keep; box.querySelector('.grid').scrollTop = y; if (!crew.includes(id)) toggle(id); else drawCrew(); })); } play('deny'); return ui.toast(R.resting(st, id) ? `${first(id)} is resting from the last one.` : `${first(id)} is locked up right now.`); }
  if (byId[id].stars === 5 && R.starOf(c, crew)) { crew = crew.filter(x => byId[x].stars !== 5); ui.toast('One five-star per crew. They don’t share top billing.'); }
  const room = R.slots(c, [...crew, id]); if (crew.length >= room) { play('deny'); return ui.toast('The crew is full. Tap someone to swap them out.'); }
  crew.push(id); play('hello'); drawCrew();
}
// the strongest crew, keeping any five-star already chosen
function best(p) {
  const c = ctx(), free = roster.filter(g => R.canGo(st, g.id, c.now)).map(g => g.id), four = free.filter(i => byId[i].stars !== 5), keep = R.starOf(c, crew); let top = null;
  for (const f of keep ? [keep] : [null, ...free.filter(i => byId[i].stars === 5)]) {
    const a = f ? [f] : [], want = p.suits.slice(); if (f && f !== 'yuelan') { const k = want.indexOf(byId[f].suit); if (k >= 0) want.splice(k, 1); }
    const room = R.slots(c, a), take = i => i && a.length < room && a.push(i);
    for (const s of want) take(four.find(i => byId[i].suit === s && !a.includes(i) && st.mis.perk[i]) || four.find(i => byId[i].suit === s && !a.includes(i)));
    for (const i of four) if (!a.includes(i)) take(i); if (!R.crewOk(c, a)) continue; const n = R.odds(c, st, p, a).chance + (f && !R.satOut(f, p.id) ? 3 : 0); if (!top || n > top.n) top = { n, a };
  }
  if (!top) ui.toast('Not enough rested guests for a crew yet.'); return top ? top.a : crew;
}
function drawCrew() {
  const c = ctx(), p = job, room = R.slots(c, crew); while (crew.length > room) crew.pop(); const o = R.odds(c, st, p, crew), full = R.crewOk(c, crew), t = o.star && M.traits[o.star], sits = R.satOut(o.star, p.id);
  box.querySelector('.seats').innerHTML = Array.from({ length: room }, (_, i) => { const id = crew[i]; return id ? `<button class="seat on" data-id="${id}" style="--c:${byId[id].color}" aria-label="Remove ${first(id)}"><i style="background-image:url(assets/s/${id}.webp)"></i>${id === 'yuelan' ? suit('any') : suit(byId[id].suit)}<b>${first(id)}</b></button>` : '<span class="seat">?</span>'; }).join('');
  let big = `${o.chance}%`, sub = full ? (o.left.length ? `<span class="miss">Nobody covers ${o.left.map(chip).join('')}</span>` : 'Every suit is covered.') : `Pick ${room - crew.length} more.`; const extra = o.why.map(([n, x]) => `${n} +${x}`);
  if (!sits && o.star === 'leontine') { const L = Object.values(M.missions).filter(x => x.w && x.id !== p.id).map(x => Math.min(95, x.base + o.chance - M.missions[p.id].base)); big = `${Math.min(...L)} to ${Math.max(...L)}%`; sub = 'It depends on where she takes them. ' + sub; }
  if (!sits && o.star === 'kirill') { big = `${R.bestOfThree(o.chance)}%`; sub = `Best of three rolls at ${o.chance}%. ` + sub; }
  const harmony = o.star === 'zephyr' && full && !sits ? (crew.every(i => byId[i].suit === byId[crew[0]].suit) ? ' All one suit. The pay is doubled!' : ' Not in harmony yet: everyone needs the same suit.') : '';
  box.querySelector('.odds').innerHTML = `<b class="big">${big}</b><p>${sub}${extra.length ? ` ${extra.join(', ')}.` : ''}</p><div class="bar"><i style="width:${o.chance}%"></i>${!sits && o.star === 'idris' ? `<em style="left:${p.roll}%"></em>` : ''}</div>${t ? `<div class="trait">${face(o.star)}<span><b>${t.name}</b>${sits || t.text}${!sits && o.star === 'idris' ? ` <strong>This one needs ${p.roll}% or better.</strong>` : ''}${harmony}</span></div>` : ''}${p.guest ? '<p class="small">If it fails, the invitation stays and you can try again.</p>' : ''}`;
  box.querySelectorAll('.seat.on').forEach(b => b.onclick = () => toggle(b.dataset.id)); box.querySelectorAll('.pool .card').forEach(b => b.classList.toggle('in', crew.includes(b.dataset.id)));
  const g = $('m-go'); g.disabled = !full; const swap = crew.includes(hostId()); g.title = swap ? `${first(hostId())} leaves your side for this` : '';
}
function go() { const c = ctx(); if (!R.send(c, st, job, crew)) return play('deny'); commit(); play('crew'); tick(); away(true); }

// --------------------------------------------------------------- while they are out
function away(leaving) {
  view = 'away'; const o = st.mis.out, q = M.missions[o.poster.id], t = new Date(o.end);
  page(`<div class="m-away ${leaving ? 'leaving' : ''}" style="--art:url(assets/ui/job_${q.id}.webp)"><h2>${o.encore ? 'Encore! ' : ''}${q.name}</h2><p class="lead">“${q.go}”</p><div class="walk">${o.crew.map((id, i) => `<img src="assets/c/${id}.webp" alt="${byId[id].name}" style="--n:${i}">`).join('')}</div><div class="eta"><small>Back in</small><b data-until="${o.end}">${clock(o.end - Date.now())}</b><p>That is at ${t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. Keep playing, or close the game. They know the way.</p><div class="row mid"><button class="btn" id="m-ok">Good luck</button>${st.items.car ? `<button class="btn rose" id="m-car">Use a Getaway Car (${st.items.car})</button>` : ''}</div></div></div>`, 'm-out');
  $('m-ok').onclick = close; if ($('m-car')) $('m-car').onclick = () => { play('click'); ui.nav.useItem('car'); };
}

// ------------------------------------------------------------------- the claim
const NOTE = {
  doubled: () => 'The house pays. Twice.', bust: () => 'The house wins. It was lovely while it lasted.', signed: () => 'Signed. The next mission pays nothing.', ran: o => `You left it at the altar and ran off with the haul from ${M.missions[o.swap].name}.`,
  card: o => ({ half: 'The dark side takes half.', normal: 'Normal pay. The moon shrugs.', triple: 'Triple pay! The kind one.' })[R.deck(o)[o.card]], sang: o => (o.songs === 5 ? 'Five songs, and nothing sank. Take it before she thinks of a sixth.' : 'Still afloat, and 40% richer. Another?'), sunk: () => 'A little leak, she says. The haul is at the bottom of the bay.',
  crowned: o => `${first(o.crowned)} wears the crown. Their next mission pays double.`, insured: o => `${names(o.sold.map(first))} are out until tomorrow. The cheque has cleared.`, upagain: () => 'Up at nine! She wins it on the second try.', kayo: () => 'Down again. The whole crew is out until tomorrow.',
  solved: o => `It was ${first(o.culprit)}. You keep half.`, wrong: o => `It wasn’t ${first(o.blamed)}. It was ${first(o.culprit)}.`,
};
function claim() {
  view = 'claim'; const c = ctx(), o = R.open(c, st); commit(); if (!o) return board();
  if (o.at === 'fold') return stage(false); stage(!o.seen);
}
async function stage(fresh) {
  const me = ++run, o = st.mis.out, real = M.missions[o.goes || o.poster.id], sp = o.crew[Math.floor(o.luck[16] * o.crew.length)], fold = o.at === 'fold';
  page(`<div class="m-claim ${fold ? 'fold' : fresh ? 'wait' : o.win ? 'won' : 'lost'}"><div class="who"><p></p><img src="assets/c/${fold ? 'haru' : sp}.webp" alt=""></div><div class="tell"><small>${o.goes ? `They set out for ${M.missions[o.poster.id].name} and ended up at` : o.encore ? 'The encore' : 'The job'}</small><h2>${real.name}</h2><div class="bar wide"><i style="width:${o.chance}%"></i>${(fold ? [] : o.rolls).map(() => '<em></em>').join('')}</div><p class="rollt">${fold ? `The chance was ${o.chance}%. The envelope is still sealed.` : ''}</p><div class="verdict"></div><div class="extra"></div><div class="row acts"></div></div></div>`, 'm-claimbox');
  const say = t => { box.querySelector('.who p').textContent = t; }, rollt = box.querySelector('.rollt');
  if (fold) { say(M.traits.haru.line); return acts(); }
  const marks = [...box.querySelectorAll('.bar.wide em')]; say('So.');
  if (fresh) {
    await wait(350);
    for (const [i, r] of o.rolls.entries()) {
      const e = marks[i], t0 = performance.now(), T = o.rolls.length > 1 ? 1300 : 2300; let k = 0, last = -9; e.style.opacity = 1;
      while (k < 1) { if (me !== run) return; k = Math.min(1, (performance.now() - t0) / T); const w = (1 - k) ** 2, x = r + w * 48 * Math.sin(k * 15 + i * 2); e.style.left = Math.min(100, Math.max(0, x)) + '%'; if (Math.abs(x - last) > 5) { last = x; play('tick', 1 - k); } await wait(16); }
      e.style.left = r + '%'; e.classList.add(o.chance >= r ? 'yes' : 'no'); play(o.chance >= r ? 'item' : 'wood', 6); await wait(o.rolls.length > 1 ? 250 : 450);
    }
    if (me !== run) return; o.seen = true; commit();
  }
  marks.forEach((e, i) => { e.style.cssText = `opacity:1;left:${o.rolls[i]}%`; e.className = o.chance >= o.rolls[i] ? 'yes' : 'no'; });
  // what was rolled, before any second chances changed the outcome
  const first3 = o.rolls.slice(0, o.star === 'kirill' ? 3 : 1), hit = first3.filter(r => o.chance >= r).length * 2 > first3.length;
  rollt.textContent = o.star === 'kirill' ? `Needed ${o.chance} or less, two times out of three: ${o.rolls.join(', ')}.` : `Needed ${o.chance} or less, and rolled ${o.rolls.join(', then ')}.`;
  if (fresh) { play('stamp'); setTimeout(() => play(hit ? 'big' : 'caught'), 180); if (hit) cheer(12); }
  box.querySelector('.m-claim').className = `m-claim ${o.win ? 'won' : 'lost'}`; say(M.guests[sp][hit ? 'won' : 'lost']); acts();
}
// the haul, the five-star's offer and the buttons; redrawn after every choice
function acts() {
  const c = ctx(), o = st.mis.out, V = R.view(c, st), t = o.star && M.traits[o.star], v = box.querySelector('.verdict'), x = box.querySelector('.extra'), row = box.querySelector('.acts'), fold = o.at === 'fold';
  const offers = V.filter(a => !a.big), deal = offers.length > 0 || o.note;
  v.innerHTML = fold ? '' : `<b class="stamp">${o.win ? (o.folded ? 'Folded' : 'Got away with it') : 'Busted'}</b>${o.win ? `<div class="lots ${o.void || o.nothing ? 'gone' : ''}">${R.haulOf(c, o).map(lot).join('')}</div>${o.void ? '<p>All of it goes to Silas. You did sign.</p>' : ''}${o.pay.length && !o.nothing ? `<small>${o.pay.map(p => p[0]).filter((n, i, a) => a.indexOf(n) === i).join(', ')}${o.half ? ', then halved' : ''}</small>` : ''}` : o.at === 'lost' ? `<p>${o.star === 'isolde' && !o.poster.frozen ? 'Nobody is caught, and the job is frozen. Next time the odds are 25 points better.' : o.sold ? '' : 'They come home with nothing.'}</p>` : ''}`;
  const pickers = offers.filter(a => /^(card|crown|blame)/.test(a.id)), plain = V.filter(a => !pickers.includes(a)), cards = o.card != null || pickers.some(a => a.id.startsWith('card'));
  x.innerHTML = deal && t ? `<div class="trait">${face(o.star)}<span><b>${t.name}</b>${o.note ? NOTE[o.note](o) : `“${t.line}”`}${o.note && !(o.star === 'marisol' && offers.length) ? '' : `<small>${t.text}</small>`}</span></div>${cards ? `<div class="deal">${[0, 1, 2].map(i => `<button class="flip ${o.card != null ? 'open' : ''} ${o.card === i ? 'mine' : ''}" data-a="card${i}" ${o.card != null ? 'disabled' : ''}><i>☾</i><b>${{ half: 'Half', normal: 'Normal', triple: 'Triple' }[o.card != null ? R.deck(o)[i] : 'normal']}</b></button>`).join('')}</div>` : pickers.length ? `<div class="deal">${pickers.map(a => `<button class="suspect" data-a="${a.id}">${face(a.text)}<b>${first(a.text)}</b></button>`).join('')}</div>` : ''}` : '';
  row.innerHTML = plain.map(a => `<button class="${a.big ? 'btn' : 'btn rose'}" data-a="${a.id}">${o.nothing && a.id === 'take' ? 'Oh well' : a.text}</button>`).join('');
  box.querySelectorAll('[data-a]').forEach(b => b.onclick = () => choose(b.dataset.a));
}
let choosing = false;
async function choose(id) {
  if (choosing) return; choosing = true;
  try {
    const c = ctx(), o = st.mis.out, was = o.at, res = R.act(c, st, id); if (!res) return; commit();
    if (res.done) { tally(o, res.done); hand(res.done.paid); commit(); tick(); return paid(res.done); }
    if (id === 'see') return stage(true);
    play({ doubled: 'big', bust: 'bouncer', signed: 'hold', ran: 'doors', card: 'flash', sang: 'favour', sunk: 'glug', crowned: 'star', insured: 'coin', upagain: 'big', kayo: 'bouncer', solved: 'big', wrong: 'deny' }[o.note] || 'click');
    const el = box.querySelector('.m-claim'); if (was !== o.at) el.className = 'm-claim won'; el.classList.remove('kick'); void el.offsetWidth; el.classList.add('kick');
    if (id === 'again') { const bar = box.querySelector('.bar.wide'), r = o.rolls.at(-1); bar.insertAdjacentHTML('beforeend', `<em class="${o.chance >= r ? 'yes' : 'no'}" style="opacity:1;left:${r}%"></em>`); box.querySelector('.rollt').textContent = `Needed ${o.chance} or less, and rolled ${o.rolls.join(', then ')}.`; }
    acts();
  } finally { choosing = false; }
}
// what this job adds to the lifetime counters
function tally(o, d) {
  const kind = d.mission; if (o.goes) count('detours'); if (o.songs === 5 && !o.nothing) count('fiveSongs'); if (o.note === 'insured') count('insured'); if (d.void) count('debtsPaid');
  if (!d.win) { if (o.chance >= R.MAX_CHANCE) count('failed95'); return; }
  const w = st.stats.wins ||= {}; for (const id of o.crew) w[id] = (w[id] || 0) + 1;
  once('kinds', kind); if (kind === 'moon') count('moons'); if (kind === 'invitation') count('invites'); if (o.chance <= 15 && !d.folded && !['insured', 'solved'].includes(o.note)) count('won15'); const s = R.starOf(ctx(), o.crew); if (s) once('starsWon', s);
}
// coins, pearls, fizz, keys and affection go out here; gifts are already in the bag
function hand(list) { for (const h of list) { if (h.kind === 'crewlove') for (const id of h.crew) fond(loveFull(id) * h.n / 100, id); else if (['coins', 'pearls', 'fizz', 'keys'].includes(h.kind)) give(h.kind, h.n); } }
function paid(d) {
  view = 'paid'; const door = d.paid.some(h => h.kind === 'guest'), soft = Object.keys(st.owned).length < R.GENTLE_BELOW, L = [];
  if (d.encore) L.push('The same crew is already on its way back out, for half as much again.'); else L.push(d.sold ? `${names(d.sold.map(first))} ${d.sold.length > 1 ? 'are' : 'is'} out until tomorrow.` : restText(d.crew, soft));
  if (d.caught) L.push(`${first(d.caught)} got caught. They are out in 8 hours, or now for ${R.BAIL} coins.`); if (d.frozen) L.push('The job is on ice. The next try is 25 points easier.'); if (d.woke) L.push(`Thaddeus woke everybody up. ${d.woke} ${d.woke > 1 ? 'guests are' : 'guest is'} ready again.`); if (d.tabbed) L.push('The haul is on Azriel’s tab, and it grows by a fifth every day.'); if (d.void) L.push('Silas took all of it. The debt is settled.');
  page(`<div class="m-paid"><h2>${d.paid.length ? 'The haul' : d.tabbed ? 'Put it on the tab' : d.win ? 'Nothing to show for it' : 'Better luck next time'}</h2><div class="loot">${d.paid.map((h, i) => `<div style="--n:${i}">${h.kind === 'crewlove' ? `<span class="faces">${h.crew.map(id => face(id)).join('')}</span>` : pic(h)}<b>${h.kind === 'gift' ? M.gifts[h.id].name : h.kind === 'favorite' ? M.guests[h.id].favorite : h.kind === 'crewlove' ? `+${h.n}% affection` : h.kind === 'guest' ? 'A key' : `+${num(h.n)}`}</b><small>${h.kind === 'gift' ? M.gifts[h.id].note : h.kind === 'favorite' ? `${first(h.id)}’s favorite thing. Give it to them on their page.` : h.kind === 'guest' ? 'It fits one door. They are behind it.' : h.kind === 'crewlove' ? names(h.crew.map(first)) : h.kind}</small></div>`).join('')}</div><p>${L.join(' ')}</p><div class="row mid">${d.caught && R.canBail(st, d.caught) ? `<button class="btn quiet" id="m-bail">Bail ${first(d.caught)} out</button>` : ''}<button class="btn ${door ? 'quiet' : ''}" id="m-done">Back to the board</button>${door ? '<button class="btn rose" id="m-door">Open their door</button>' : ''}</div></div>`, 'm-paidbox');
  if (d.paid.length) { play('win', 2); d.paid.forEach((_, i) => setTimeout(() => play('item'), 200 + i * 130)); }
  $('m-done').onclick = () => { play('click'); board(); }; if ($('m-door')) $('m-door').onclick = () => { const id = st.mis.invite; close(); ui.nav.arrive(id); };
  if ($('m-bail')) $('m-bail').onclick = e => { if (!R.bail(ctx(), st, d.caught)) { play('deny'); return ui.toast(`Bail is ${R.BAIL} coins.`); } changed('coins', { n: -R.BAIL }); count('bails'); commit(); play('coin'); e.target.remove(); ui.toast(`${first(d.caught)} is out. They would like a nap.`); tick(); };
}
function restText(crew, soft) {
  const quick = crew.filter(id => st.owned[id] >= R.HEART_REST), long = soft ? 'half an hour' : 'two hours', short = soft ? '15 minutes' : 'one hour';
  return !quick.length ? `The crew rests for ${long}.` : quick.length === crew.length ? `The crew rests for only ${short}, thanks to their hearts.` : `The crew rests for ${long}, but ${names(quick.map(first))} only ${quick.length > 1 ? 'need' : 'needs'} ${short}.`;
}
const paidSheet = (title, list) => ui.sheet(`<h2>${title}</h2><div class="lots">${list.map(lot).join('')}</div>`);

// -------------------------------------------------------------- the gift bag
const KNOWN = { loved: 'Loved it', liked: 'Liked it', other: 'Polite about it' };
export function bagSheet() {
  const m = st.mis, G = Object.values(M.gifts).filter(g => m.gifts[g.id] > 0);
  const p = ui.sheet(`<h2>Gift bag</h2>${G.length || m.favorites.length ? `<p>Open a guest’s page to give them something.</p><div class="bag">${G.map(g => `<div><img src="assets/ui/gift_${g.id}.webp" alt=""><b>${g.name}</b><i>×${m.gifts[g.id]}</i><small>${g.note}</small></div>`).join('')}</div>${m.favorites.length ? `<h3>Favorite things</h3><div class="bag">${m.favorites.map(id => `<button data-to="${id}">${face(id)}<b>${M.guests[id].favorite}</b><small>For ${first(id)}</small></button>`).join('')}</div>` : ''}` : '<p>Empty. Missions like Gift Shop After Dark and Crash a Wedding bring presents home.</p>'}`);
  p.querySelectorAll('[data-to]').forEach(b => b.onclick = () => { const from = isShowing() ? 'mis' : 'hall'; ui.dropSheet(); close(true); ui.nav.showcase(b.dataset.to, from); });
}
export const giftsOpen = () => !!M && (R.isOpen(st) || Object.keys(st.mis.gifts).length > 0);
// giving something to one guest; `after` runs when the sheet closes and something was given
export function giftSheet(id, after) {
  let given = 0, last = null; const c = byId[id];
  const draw = () => {
    const m = st.mis, dated = dateState(id) === 'done', room = R.giftRoom(st, id, loveOf(id), dated), G = Object.values(M.gifts), fav = m.favorites.includes(id), seen = m.seen[id] || {}, no = room === 'full' || room === 'cap';
    const text = { love: `Presents can fill half of ${first(id)}’s bar. The rest is up to your company.`, cap: `${first(id)} has had enough presents. Now they want your time.`, full: `${first(id)} is already smitten. Take them out first.`, perk: m.perk[id] ? `${first(id)} owes you one: +${R.PERK} points on their next mission.` : `Any present puts ${first(id)} in the mood to help: +${R.PERK} points on their next mission.` }[room];
    const p = ui.sheet(`<h2>Something for ${first(id)}</h2><div class="giving"><span class="bust" style="--c:${c.color};background-image:url(assets/s/${id}.webp)"></span><div><p class="re">${last || `“${c.greet}”`}</p><p>Likes ${c.likes.replace(/\.$/, '')}.</p><i class="lb" style="--k:${loveOf(id)}"><i></i></i><p class="small">${text}</p></div></div><div class="bag">${fav ? `<button data-g="favorite" class="fav" ${no ? 'disabled' : ''}><img src="assets/ui/gift_favorite.webp" alt=""><b>${M.guests[id].favorite}</b><small>Their favorite thing</small></button>` : ''}${G.map(g => `<button data-g="${g.id}" ${no || !m.gifts[g.id] ? 'disabled' : ''}><img src="assets/ui/gift_${g.id}.webp" alt=""><b>${g.name}</b><i>×${m.gifts[g.id] || 0}</i><small class="${seen[g.id] || ''}">${seen[g.id] ? KNOWN[seen[g.id]] : 'Not tried yet'}</small></button>`).join('')}</div>`, { done: () => given && after?.() });
    p.querySelectorAll('[data-g]').forEach(b => b.onclick = () => {
      const dd = dateState(id) === 'done', r = R.giveGift(ctx(), st, id, b.dataset.g, loveOf(id), dd); if (!r) return play('deny'); given++; count('giftsGiven');
      if (r.add) fond(loveFull(id) * r.add, id); commit(); const q = b.getBoundingClientRect(); burst(q.left + q.width / 2, q.top + q.height / 2, r.how === 'favorite' || r.how === 'loved', c.color); play({ favorite: 'favour', loved: 'gift', liked: 'hello', other: 'poke' }[r.how]);
      last = { favorite: `“You remembered.” ${first(id)} holds it very carefully.`, loved: `“${c.win}” ${first(id)} loves it.`, liked: `${first(id)} likes it, and likes that it came from you.`, other: `${first(id)} thanks you politely and puts it somewhere safe.` }[r.how]; draw();
    });
  };
  draw();
}
// the line on a guest's page: their suit, and the trait if they have one
export const jobLine = id => { if (!M) return ''; const g = byId[id], t = M.traits[id]; return `<p class="rv-job">${chip(g.suit)}${t ? ` <b>${t.name}.</b> ${t.text}` : ''}</p>`; };
// what repeat visits have earned, and what comes next
export const heartLine = id => { const n = st.owned[id] || 0; return `<p class="rv-heart">${n >= R.HEART_LUCK ? `<b>Five hearts:</b> rests half as long after missions, and adds ${R.LUCK} points to the odds.` : n >= R.HEART_REST ? `<b>Three hearts:</b> rests half as long after missions. Five add ${R.LUCK} points to the odds.` : 'Meet them again for more hearts. Three mean shorter rests after missions, five mean better odds.'}</p>`; };
export const whereIs = id => { const m = st.mis; return R.outNow(st, id) ? 'Out on a mission.' : R.caughtNow(st, id) ? `Locked up for another ${clock(m.caught[id].until - Date.now())}.` : ''; };

function help() {
  const T = Object.values(M.traits).filter(t => st.owned[t.id]);      // the rest stay a surprise
  ui.sheet(`<h2>How missions work</h2><ol class="steps"><li><b>Pick a job.</b> Each poster wants three suits. Every guest has one: <span class="three">${R.SUITS.map(chip).join('')}</span></li><li><b>Pick three guests,</b> with one five-star at most. Every wanted suit you cover adds ${R.PER_SUIT} points to the odds, and ${R.MAX_CHANCE}% is as good as it gets.</li><li><b>Wait half an hour.</b> It runs while the game is closed. Guests who are out can’t stand beside you.</li><li><b>Hear how it went.</b> The crew then rests for two hours. If it goes wrong, one of them may get caught for eight.</li></ol><p>Repeat visits give a guest hearts. At three they rest half as long, and at five they add ${R.LUCK} points to the odds.</p><p>Each poster’s roll is decided when it goes up, so a better crew helps, but sending a different one doesn’t roll again. New posters go up every day.</p><h3>Five-star traits</h3>${T.length ? `<table>${T.map(t => `<tr><td>${first(t.id)}</td><td><b>${t.name}.</b> ${t.text}</td></tr>`).join('')}</table>` : ''}<p style="margin-top:10px">${T.length < 20 ? `Every five-star guest brings a trick of their own. ${T.length ? `${20 - T.length} more to meet.` : ''}` : ''}</p><p style="margin-top:12px">While you know fewer than ${R.GENTLE_BELOW} guests, rests last half an hour and nobody gets caught.</p>`);
}
onChange(k => { if (k === 'pull' || k === 'start') tick(); });
loadMissions().catch(() => {});
