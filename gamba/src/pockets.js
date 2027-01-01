// Two pages from the menu: achievements, and Your Pockets (money, items, gifts, keepsakes and looks).
// The rules live in rules/achievements.js, the content in achievements/*.txt.
import { st, save, changed, give, onChange, count, secondsToFull, COIN_CAP } from './state.js';
import { roster, byId } from './roster.js';
import { loadDate, pairOf } from './love.js';
import { FIZZ_FULL } from './rules/gacha.js';
import { HEAT_FULL } from './rules/pachinko.js';
import * as A from './rules/achievements.js';
import * as R from './rules/missions.js';
import * as MS from './missions.js';
import * as ui from './ui.js';
import * as looks from './looks.js';
import { slot, pachi } from './games.js';
import { burst } from './clicks.js';
import { play } from './audio.js';

const $ = id => document.getElementById(id), num = n => Math.floor(n).toLocaleString('en-US'), first = id => ui.firstName(byId[id]), many = (n, a, b = a + 's') => `${num(n)} ${n === 1 ? a : b}`;
export let C = null;
const ready = Promise.all([...['achievements', 'items', 'looks'].map(f => fetch(`achievements/${f}.txt`).then(r => { if (!r.ok) throw Error(f); return r.text(); })), MS.loadMissions()]).then(([achievements, items, l]) => { C = A.parse({ achievements, items, looks: l }); looks.content(C); ui.nav.redock?.(); });
ready.catch(() => {});
export const ctx = () => ({ A: C, M: MS.M, byId, roster, rnd: Math.random, now: Date.now() });
const commit = () => { changed('mis'); save(); };
const open = async f => { try { await ready; } catch { return ui.toast('This page could not be loaded. Try again in a moment.'); } f(); };
const face = id => `<span class="face" style="--c:${byId[id].color}"><i style="background-image:url(assets/s/${id}.webp)"></i></span>`;

// --- one reward as a small tag
const RIBBON = '<svg class="rb" viewBox="0 0 24 24" aria-hidden="true"><path d="M1 6h22l-4 6 4 6H1l4-6Z" fill="#efbd62"/><path d="M6 6h12v12H6Z" fill="#ffe3a0"/></svg>';
const icon = r => r.kind === 'neon' ? `<i class="sw" style="background:${looks.swatch(C.neon.find(n => n.id === r.id))}"></i>` : r.kind === 'click' ? `<i class="sh">${looks.shape(r.id, clickColor(r.id))}</i>` : r.kind === 'title' ? RIBBON : `<img src="assets/ui/${A.ITEMS.includes(r.kind) ? 'item_' + r.kind : r.kind === 'gift' ? 'gift_' + (r.id || 'favorite') : 'ico_' + { coins: 'coin', pearls: 'pearl', fizz: 'fizz', gold: 'goldkey' }[r.kind]}.webp" alt="">`;
const clickColor = id => { const c = C.click.find(x => x.id === id).color; return c === 'cycle' ? '#4ff5e2' : c; };
const label = r => r.kind === 'neon' ? `Neon: ${C.neon.find(n => n.id === r.id).name}` : r.kind === 'click' ? `Clicks: ${C.click.find(n => n.id === r.id).name}` : r.kind === 'title' ? `“${r.id}”` : A.ITEMS.includes(r.kind) ? (r.n > 1 ? `${r.n} × ` : '') + C.items[r.kind].name : r.kind === 'gift' ? (r.id ? `${r.n > 1 ? r.n + ' × ' : ''}${MS.M.gifts[r.id].name}` : many(r.n, 'gift')) : r.kind === 'fizz' ? `${r.n} fizz` : r.kind === 'gold' ? many(r.n, 'diamond key') : many(r.n, r.kind.slice(0, -1));
const tag = r => `<span class="lot">${icon(r)}${label(r)}</span>`;
const rewards = a => [...a.reward, ...(a.title ? [{ kind: 'title', id: a.title }] : [])];

// ------------------------------------------------- noticing what is done
let queue = [];
const QUICK = 1800;                            // just a glance: the menu keeps a dot until the reward is claimed
const calm = () => !ui.nav.hush?.();
// called twice a second once the player is in
export function notice() {
  if (!C) return; const c = ctx(), foils = A.checkFoil(c, st), news = A.check(c, st);
  if (!st.ach.begun) { st.ach.begun = true; commit(); if (news.length) { const n = A.waiting(c, st).length; queue.push({ old: n }); } }
  else if (news.length) { commit(); queue.push(...news); }
  if (foils.length) { commit(); queue.push(...foils.map(id => ({ foil: id }))); }
  if (!st.ach.got.welcome && !st.tips.welcome && st.stats.spins && calm()) { st.tips.welcome = true; changed('tips'); ui.toast('A present for newcomers: spin 20 times and shoot 20 balls, and the house gives you five diamond keys.', null, null, 7000); }
  if (!queue.length || !calm()) return;
  const Q = queue, old = Q.find(q => q.old), gold = Q.filter(q => q.foil), gift = Q.some(q => q.id === 'welcome'), L = Q.filter(q => q.name && q.id !== 'welcome'); queue = [];
  if (gift) { play('win', 3); ui.toast('A present from the house: five diamond keys! Each one finds somebody new.', 'Open them', () => { if (A.waiting(ctx(), st).some(a => a.id === 'welcome')) collect(['welcome']); MS.close(true); ui.closeSheet(); ui.nav.home?.('door'); }, 20000); }
  if (old) ui.toast(`${many(old.old, 'achievement')} to claim`, null, null, QUICK);
  if (L.length) { play('star'); ui.toast(L.length === 1 ? L[0].name : `${L[0].name} and ${L.length - 1} more`, null, null, QUICK).classList.add('won'); }
  for (const g of gold) { play('favour'); ui.toast(`${first(g.foil)}’s card turned to gold. There’s an Espresso in your pockets.`, 'Look', () => ui.nav.showcase(g.foil, 'hall')); }
}
export const unclaimed = () => C ? A.waiting(ctx(), st).length : 0;
export const doneText = () => { if (!C) return ''; const L = A.all(ctx(), st), n = unclaimed(); return n ? `${n} to claim` : `${L.filter(a => st.ach.got[a.id]).length} of ${L.length}`; };
export const itemCount = () => A.ITEMS.reduce((a, i) => a + st.items[i], 0);
export const fullCards = () => A.stamps(st).full;

// ------------------------------------------------------------ achievements
let tab = 'all';
function collect(ids) {
  const c = ctx(), got = []; for (const id of ids) got.push(...(A.claim(c, st, id) || [])); for (const r of got) if (['coins', 'pearls', 'fizz', 'gold'].includes(r.kind)) give(r.kind, r.n);
  const sum = {}; for (const r of got) { const k = r.kind + (r.id || ''); (sum[k] ||= { ...r, n: 0 }).n += r.n || 1; } commit(); return Object.values(sum);
}
export const achievements = () => open(() => {
  MS.close(true); $('toasts').replaceChildren(); A.check(ctx(), st); let top = 0, said = '';
  const draw = () => {
    const c = ctx(), L = A.all(c, st), got = L.filter(a => st.ach.got[a.id]).length, wait = A.waiting(c, st), fam = {};
    if (tab === 'claim' && !wait.length) tab = 'all';
    for (const a of L) (fam[a.family] ||= []).push(a);
    const shown = Object.values(fam).filter(f => tab === 'all' || (tab === 'claim' ? f.some(a => wait.includes(a)) : f[0].group === tab)).map(f => {
      const a = f.find(x => wait.includes(x)) || f.find(x => !st.ach.got[x.id]) || f.at(-1), done = !!st.ach.got[a.id], can = wait.includes(a), hid = a.hide === 'secret' && !done, v = Math.min(a.target, A.value(c, st, a.counter));
      return { rank: can ? 0 : done ? 2 : 1, html: `<div class="ach ${can ? 'can' : done ? 'done' : ''}">${f.length > 1 ? `<span class="tiers" aria-label="${f.filter(x => st.ach.got[x.id]).length} of ${f.length} steps done">${f.map(x => `<i class="${st.ach.got[x.id] ? 'on' : ''}"></i>`).join('')}</span>` : ''}<b>${hid ? '???' : a.name}</b><p>${hid ? 'You’ll know it when you’ve done it.' : a.text}</p>${hid || done ? '' : `<span class="pg"><i style="width:${v / a.target * 100}%"></i><em>${num(v)} / ${num(a.target)}</em></span>`}<span class="lots">${hid ? '' : rewards(a).map(tag).join('')}</span>${can ? `<button class="btn" data-claim="${a.id}">Claim</button>` : done ? '<small class="ok">Claimed</small>' : ''}</div>` };
    }).sort((x, y) => x.rank - y.rank);
    const T = { all: 'All', ...(wait.length ? { claim: `To claim (${wait.length})` } : {}), ...A.GROUPS };
    const p = ui.sheet(`<div class="achtop"><h2>Achievements</h2><p>${got} of ${L.length} done.${wait.length ? '' : ' Nothing to claim right now.'}</p>${wait.length > 1 ? `<button class="btn rose" id="a-all">Claim all ${wait.length}</button>` : ''}</div><p class="got" role="status">${said}</p><div class="tabs one">${Object.entries(T).map(([k, t]) => `<button class="tog ${k === tab ? 'on' : ''}" data-t="${k}">${t}${k === 'claim' ? '<i class="dot"></i>' : ''}</button>`).join('')}</div><div class="achs">${shown.map(s => s.html).join('')}</div>`, { wide: true, page: true });
    p.scrollTop = top; said = '';
    p.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; top = 0; play('click'); draw(); });
    p.querySelectorAll('[data-claim]').forEach(b => b.onclick = () => { const r = b.getBoundingClientRect(), g = collect([b.dataset.claim]); if (!g.length) return; burst(r.left + r.width / 2, r.top + r.height / 2, true, '#ffd257'); play('gift'); top = p.scrollTop; said = `You got ${g.map(tag).join('')}`; draw(); });
    if ($('a-all')) $('a-all').onclick = () => { const g = collect(wait.map(a => a.id)); play('win', 3); tab = 'all'; const q = ui.sheet(`<h2>All yours</h2><div class="lots big">${g.map(tag).join('')}</div><p>Items, gifts and looks are in your pockets.</p><div class="row"><button class="btn" id="a-ok">Lovely</button></div>`, { done: achievements }); q.querySelector('#a-ok').onclick = ui.closeSheet; };
  };
  draw();
});

// ------------------------------------------------------------------- items
const reason = (item, who) => A.cantUse(st, item, who) || (item === 'shot' && (pachi.board.gate || pachi.wait) ? 'A fever is already on' : null);
// Asks once, then uses it. `after` runs when it has been used or the player thinks better of it.
export function useItem(item, who, after) {
  const why = reason(item, who); if (why) { play('deny'); ui.toast(`${why}.`); return; }
  if (item === 'espresso') {
    if (who) { if (!A.use(st, item, who)) return; commit(); MS.tick(); play('glug', .9); ui.toast(`${first(who)} is wide awake and ready to go.`); return after?.(); }
    const L = roster.filter(g => !A.cantUse(st, 'espresso', g.id)), p = ui.sheet(`<h2>Who needs an Espresso?</h2><p>You have ${st.items.espresso}. Each one wakes one guest.</p><div class="bag">${L.map(g => `<button data-who="${g.id}">${face(g.id)}<b>${first(g.id)}</b><small>${Math.ceil((st.mis.rest[g.id] - Date.now()) / 60e3)} min left</small></button>`).join('')}</div>`, { done: after });
    p.querySelectorAll('[data-who]').forEach(b => b.onclick = () => { if (!A.use(st, item, b.dataset.who)) return; commit(); MS.tick(); play('glug', .9); ui.toast(`${first(b.dataset.who)} is wide awake and ready to go.`); ui.closeSheet(); }); return;
  }
  const I = C.items[item], say = { comp: () => `This fills your purse to ${num(COIN_CAP)} coins. That’s ${num(COIN_CAP - st.coins)} more than you have now.`, car: () => 'The crew that’s out comes straight home, and you can hear how it went.', shot: () => `This fills the red tube and starts a fever.${st.heat > HEAT_FULL / 2 ? ' The tube is already more than half full, so a shot goes further after your next fever.' : ''}`, pass: () => `After your next paid spin the velvet doors open too. They always pay as if you had bet ${A.PASS_BET}.` }[item]();
  let used = false; const p = ui.sheet(`<div class="askuse"><img src="assets/ui/item_${item}.webp" alt=""><div><h2>${I.name}</h2><p>${say}</p><p class="small">You have ${st.items[item]}.</p></div></div><div class="row"><button class="btn rose" id="u-yes">Use it</button><button class="btn quiet" id="u-no">Keep it</button></div>`, { done: () => { if (!used || item === 'comp') after?.(); } });
  p.querySelector('#u-no').onclick = ui.closeSheet;
  p.querySelector('#u-yes').onclick = () => {
    if (reason(item) || !A.use(st, item)) { ui.closeSheet(); return play('deny'); } used = true; commit(); play({ comp: 'big', car: 'crew', shot: 'glug', pass: 'favour' }[item]);
    if (item === 'comp') { changed('coins', { n: 0 }); ui.closeSheet(); return ui.toast('Your purse is full again. On the house.'); }
    ui.dropSheet();
    if (item === 'car') { MS.tick(); return MS.show(); }
    if (item === 'shot') { changed('heat'); MS.close(true); ui.nav.home?.('pachi'); pachi.run(); return; }
    MS.close(true); ui.nav.home?.('slot'); ui.slotBar(); ui.toast('The pass is on. Your next spin opens the velvet doors.');
  };
}
// a small button for the places where an item helps; nothing when the player has none
ui.nav.itemButton = (item, cls = 'ghost itm') => !C || (!st.items[item] && !(item === 'pass' && st.passOn)) ? '' : item === 'pass' && st.passOn ? '<span class="ghost itm on"><img src="assets/ui/item_pass.webp" alt=""><span>Pass is on</span></span>' : `<button class="${cls}" data-use="${item}" aria-label="Use ${C.items[item].name}, you have ${st.items[item]}">${cls.startsWith('btn') ? `Use a ${C.items[item].name}` : `<img src="assets/ui/item_${item}.webp" alt=""><b>${st.items[item]}</b>`}</button>`;
ui.nav.itemWire = () => document.querySelectorAll('#dock [data-use],#sheet [data-use]').forEach(b => b.onclick = () => { if (b.closest('#dock') && (slot.busy || slot.offer || pachi.busy)) { play('deny'); return ui.toast('Finish this round first.'); } play('click'); useItem(b.dataset.use); });
ui.nav.useItem = useItem;
// on a guest's page: how close their card is to gold
export const foilLine = id => { if (!C) return ''; const n = A.foilWins(st, id); return `<p class="rv-heart">${st.ach.foil[id] ? '<b class="au">Gold card.</b> You earned it together.' : `<b class="au">Gold card:</b> date ${st.dates[id] ? 'done' : 'still to come'}, ${n} of ${A.FOIL_WINS} missions won.`}</p>`; };

// ------------------------------------------------------------ your pockets
const hm = s => { const h = Math.floor(s / 3600), m = Math.ceil((s % 3600) / 60); return h ? `${h} h ${m} min` : `${m} min`; };
let drawer = false, val = null;
export const pockets = at => open(() => {
  MS.close(true); $('toasts').replaceChildren(); let top = 0;
  const draw = () => {
    const m = st.mis, S = A.stamps(st), G = Object.values(MS.M.gifts).filter(g => m.gifts[g.id] > 0), kept = Object.keys(st.dates), on = st.looks.on, c = ctx();
    const V = {
      coins: ['ico_coin', num(st.coins), 'Coins', `Coins play the slots. ${st.coins >= COIN_CAP ? 'Your purse is full.' : `The house tops you up on its own: full in ${hm(secondsToFull())}.`}`, 'slot', 'Go to the slots'],
      pearls: ['ico_pearl', num(st.pearls), 'Pearls', 'Pearls are your pachinko balls. The slots pay them out.', 'pachi', 'Go to pachinko'],
      keys: ['ico_key', num(st.keys), 'Keys', 'Each key opens one door on the Velvet Floor. Pachinko pays them out.', 'door', 'Go to the doors'],
      gold: ['ico_goldkey', num(st.gold), 'Diamond keys', 'A diamond key always finds someone you haven’t met.', 'door', 'Go to the doors'],
      fizz: ['ico_fizz', `${Math.floor(st.fizz)} / ${FIZZ_FULL}`, 'Champagne tower', 'Repeat guests and small prizes fill the tower. When it’s full, it becomes a diamond key.', 'door', 'Go to the doors'],
    };
    const lockText = (kind, id) => { const a = C.list.find(x => x.reward.some(r => r.kind === kind && r.id === id)); return !a || (a.hide && !st.ach.got[a.id]) ? '???' : a.name; };
    const has = (k, id) => id === 'rose' || id === 'default' || st.looks[k].includes(id);
    const wait = [m.tab && `<div class="note">${face('azrael')}<span><b>On Azriel’s tab</b>${R.tabGrowth(m.tab, Date.now()) < 1 ? 'It grows every day, up to double.' : 'As big as it gets.'}</span><button class="btn quiet" data-go="mis">Go and collect</button></div>`, m.invite && '<div class="note hot"><span><b>An invitation</b>Someone is waiting behind their door.</span><button class="btn" data-go="invite">Open it</button></div>', m.crown && `<div class="note">${face(m.crown)}<span><b>${first(m.crown)} wears the crown</b>Their next mission pays double.</span></div>`, st.passOn && '<div class="note"><span><b>A Backstage Pass is on</b>Your next paid spin opens the velvet doors.</span></div>'].filter(Boolean);
    const p = ui.sheet(`<h2>Your Pockets</h2>${on.title ? `<p class="mytitle">${on.title}</p>` : ''}
      <div class="pk-top"><div class="stampcard"><div><b>Stamp card</b><p>${S.full ? 'A full card! Pick your treat.' : 'One stamp for every day you play. Ten stamps buy a treat.'}</p></div><span class="stamps" aria-label="${S.full ? 10 : S.n} of 10 stamps">${Array.from({ length: A.CARD }, (_, i) => `<i class="${S.full || i < S.n ? 'on' : ''}">♥</i>`).join('')}</span>${S.full ? `<button class="btn rose" id="k-card">Pick a treat${S.full > 1 ? ` (${S.full})` : ''}</button>` : ''}</div><button class="ghost" id="k-ach">Achievements<br><small>${doneText()}</small></button></div>
      ${wait.length ? `<h3>Waiting for you</h3><div class="strip left">${wait.join('')}</div>` : ''}
      <h3>Valuables</h3><div class="vals">${Object.entries(V).map(([k, v]) => `<button data-v="${k}" class="${val === k ? 'on' : ''}"><img src="assets/ui/${v[0]}.webp" alt=""><b>${v[1]}</b><small>${v[2]}</small></button>`).join('')}</div>${val ? `<div class="valsay"><p>${V[val][3]}</p><button class="btn quiet" data-room="${V[val][4]}">${V[val][5]}</button></div>` : ''}
      <h3 id="k-items">Items</h3><div class="items">${A.ITEMS.map(i => { const I = C.items[i], n = st.items[i], why = reason(i); return `<div class="itemcard ${n ? '' : 'none'}"><img src="assets/ui/item_${i}.webp" alt=""><div><b>${I.name}<i>×${n}</i></b><p>${I.text}</p><p class="fl">${I.flavor}</p>${n ? `<button class="btn ${why ? 'quiet' : 'rose'}" data-i="${i}" ${why ? 'disabled' : ''}>${why || 'Use'}</button>` : `<small>Comes from achievements${A.STAMP_PICKS[i] ? ' and stamp cards' : ''}.</small>`}</div></div>`; }).join('')}</div>
      <h3>Gifts</h3>${G.length || m.favorites.length ? `<div class="bag">${G.map(g => `<button data-go="book"><img src="assets/ui/gift_${g.id}.webp" alt=""><b>${g.name}</b><i>×${m.gifts[g.id]}</i><small>${g.note}</small></button>`).join('')}${m.favorites.map(id => `<button data-to="${id}">${face(id)}<b>${MS.M.guests[id].favorite}</b><small>For ${first(id)}</small></button>`).join('')}</div><p class="small">To give one, open a guest’s page and choose “Give a present”.</p>` : '<p>No presents yet. Missions and achievements bring them home.</p>'}
      <h3>Keepsakes</h3>${kept.length ? drawer ? '<div class="keeps"><p>Opening the drawer…</p></div>' : `<p>${many(kept.length, 'keepsake')} from your dates.</p><button class="btn quiet" id="k-open">Open the drawer</button>` : '<p>Go on a date, and you’ll come home with something to remember it by.</p>'}
      <h3>Neon color</h3><div class="sws">${C.neon.map(n => { const h = has('neon', n.id); return `<button data-l="neon" data-id="${n.id}" class="${on.neon === n.id ? 'on' : ''}" ${h ? '' : 'disabled'}><i style="background:${h ? looks.swatch(n) : '#1a0a12'}"></i><b>${h ? n.name : 'Locked'}</b>${h ? '' : `<small>${lockText('neon', n.id)}</small>`}</button>`; }).join('')}</div>
      <h3>When you click a guest</h3><div class="sws">${C.click.map(n => { const h = has('click', n.id); return `<button data-l="click" data-id="${n.id}" class="${on.click === n.id ? 'on' : ''}" ${h ? '' : 'disabled'}><i class="sh">${n.id === 'default' ? '<u>♥</u>' : looks.shape(n.id, h ? clickColor(n.id) : '#4a2434')}</i><b>${h ? n.name : 'Locked'}</b>${h ? '' : `<small>${lockText('click', n.id)}</small>`}</button>`; }).join('')}</div>
      <h3>Your title</h3>${st.looks.title.length ? `<div class="tabs">${['', ...st.looks.title].map(t => `<button class="tog ${on.title === t ? 'on' : ''}" data-title="${t.replace(/"/g, '&quot;')}">${t || 'None'}</button>`).join('')}</div>` : '<p>Some achievements come with a title. You can wear one here.</p>'}`, { wide: true, page: true });
    p.scrollTop = top; const again = () => { top = p.scrollTop; draw(); }, back = () => pockets(top);
    if (at === 'items') { p.querySelector('#k-items').scrollIntoView(); at = null; } else if (at > 0) { p.scrollTop = at; at = 0; }
    p.querySelector('#k-ach').onclick = () => { play('click'); achievements(); };
    if ($('k-card')) $('k-card').onclick = () => { top = p.scrollTop; const q = ui.sheet(`<h2>Ten stamps</h2><p>Pick one.</p><div class="bag">${Object.entries(A.STAMP_PICKS).map(([i, n]) => `<button data-p="${i}"><img src="assets/ui/item_${i}.webp" alt=""><b>${C.items[i].name}</b><i>×${n}</i><small>${C.items[i].text}</small></button>`).join('')}</div>`, { done: back }); q.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { if (A.pickStamp(st, b.dataset.p)) { commit(); play('big'); } ui.closeSheet(); }); };
    p.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { val = val === b.dataset.v ? null : b.dataset.v; play('click'); again(); });
    p.querySelectorAll('[data-room]').forEach(b => b.onclick = () => { ui.dropSheet(); ui.nav.go(b.dataset.room); });
    p.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { top = p.scrollTop; play('click'); useItem(b.dataset.i, null, back); });
    p.querySelectorAll('[data-to]').forEach(b => b.onclick = () => { ui.dropSheet(); ui.nav.showcase(b.dataset.to, 'pockets'); });
    p.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { play('click'); const g = b.dataset.go; if (g === 'book') return ui.book(); ui.dropSheet(); if (g === 'mis') return MS.show(); ui.nav.arrive(st.mis.invite); });
    p.querySelectorAll('[data-l]').forEach(b => b.onclick = e => { const k = b.dataset.l, id = b.dataset.id; if (on[k] === id) return; on[k] = id; if (k === 'neon') { count('neonChanged'); looks.paint(); play('flash'); } else { const r = b.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + 40, true, '#ff5f8f'); play('poke'); } commit(); again(); });
    p.querySelectorAll('[data-title]').forEach(b => b.onclick = () => { on.title = b.dataset.title; play('click'); commit(); again(); });
    if ($('k-open')) $('k-open').onclick = () => { drawer = true; play('click'); again(); }; const box = p.querySelector('.keeps');
    if (box) Promise.all(kept.map(id => loadDate(id).then(d => ({ id, d })).catch(() => null))).then(L => { box.innerHTML = L.filter(Boolean).map(({ id, d }) => { const who = id.startsWith('duo-') ? id.split('-').slice(1) : [id]; return `<button data-k="${who[0]}"><span class="fs">${who.map(face).join('')}</span><span><b>${d.keepsake.name}</b><small>${d.keepsake.note}</small><em>${who.map(first).join(' and ')}</em></span></button>`; }).join(''); box.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { ui.dropSheet(); ui.nav.showcase(b.dataset.k, 'pockets'); }); });
  };
  draw();
});
onChange(k => { if (k === 'wipe') drawer = false; });
