// The same progress on more than one device, by a private code. Off until the player asks for it in Settings. The other half is sync/worker.js.
// This browser's save always comes first: the online copy is a second one, sent about once a minute and when the game is put away.
import { st, save, replace, parse, isFrozen, onChange, TEST, KEY } from './state.js';
import { roster } from './roster.js';
import * as ui from './ui.js';
import { play } from './audio.js';

const LIVE = '';          // the Worker's address. Empty: the whole feature stays hidden
const META = 'pleasure-casino-sync', ASIDE = 'pleasure-casino-aside', BACK = 'pleasure-casino-synced', EVERY = 60000;
const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set = (k, v) => { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); return true; } catch { return false; } };
const API = TEST ? '' : location.hostname === 'localhost' && get('pleasure-casino-sync-url') || LIVE;
export const available = !!API;

// --- the code: 16 letters and digits that cannot be mistaken for each other. Only a hash of it is ever sent.
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => { let c = ''; while (c.length < 16) for (const b of crypto.getRandomValues(new Uint8Array(24))) if (b < 248 && c.length < 16) c += ABC[b % 31]; return c; };
export const clean = s => s.toUpperCase().split('').filter(x => ABC.includes(x)).join('');
const pretty = c => c.match(/.{4}/g).join('-');
const idOf = async c => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('pleasure-casino:' + c)))].map(b => b.toString(16).padStart(2, '0')).join('');

// --- the save as text
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
const through = async (bytes, s) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(s)).arrayBuffer());
const pack = async t => typeof CompressionStream === 'undefined' ? 'j:' + t : 'g:' + b64(await through(new TextEncoder().encode(t), new CompressionStream('gzip')));
const unpack = async d => { const t = d.startsWith('j:') ? d.slice(2) : new TextDecoder().decode(await through(Uint8Array.from(atob(d.slice(2)), c => c.charCodeAt(0)), new DecompressionStream('gzip'))); if (!parse(t)) throw new Error('not a save'); return t; };

// A print of everything the player did, without what moves by itself (coins trickling in, the clock, the board). Empty things count as absent, so a game update that adds some changes nothing.
const QUIET = ['playMs', 'idleBest', 'brokeOnce', 'niceOnce'];
const bare = v => { if (!v || v !== v) return undefined; if (typeof v !== 'object') return v; if (Array.isArray(v)) return v.length ? v.map(x => bare(x) ?? 0) : undefined; const o = {}; let n = 0; for (const k of Object.keys(v).sort()) { const x = bare(v[k]); if (x !== undefined) { o[k] = x; n++; } } return n ? o : undefined; };
export const print = (s = st) => { const stats = { ...s.stats }; for (const k of QUIET) delete stats[k]; const m = s.mis || {};
  const t = JSON.stringify(bare({ stats, a: [s.owned, s.love, s.dates, s.pearls, s.keys, s.gold, s.fizz, s.host, s.items, s.passOn, s.ach?.claimed, s.ach?.foil, s.looks?.on, s.stamps], m: [m.out, m.gifts, m.done, m.gave, m.favorites] }));
  let a = 5381, b = 52711; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = a * 33 ^ c; b = b * 31 ^ c; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };

// --- what this browser remembers: code, rev (the online copy it last agreed with), print (of the save at that time), sent (uploads not yet answered)
let meta = available ? get(META) : null, id = null, note = '', busy = null, asking = false, stop = false;
const keep = () => set(META, meta), changedHere = () => print() !== meta.print;
const ask = async (o, keepalive) => { const r = await fetch(API, { method: 'POST', body: JSON.stringify(o), keepalive: !!keepalive, credentials: 'omit', signal: keepalive ? undefined : AbortSignal.timeout?.(12000) }); return { code: r.status, ...await r.json().catch(() => ({})) }; };
const say = t => { note = t; draw(); };
const agreed = (rev, p, at) => { meta.rev = rev; meta.print = p; meta.at = at || Date.now(); meta.sent = {}; meta.dead = false; keep(); say(''); };

// Another device's save takes this one's place. Sound settings belong to the device, so they stay.
async function take(row, aside) {
  const t = await unpack(row.data), o = JSON.parse(t); for (const k of ['sound', 'music', 'calm']) o[k] = st[k];
  if (isFrozen()) return; save(); if (aside && !set(ASIDE, { at: Date.now(), save: localStorage.getItem(KEY) })) throw new Error('no room to keep the other save');
  replace(JSON.stringify(o)); stop = true;          // the save first: if that fails, this browser still counts as not having it
  meta.rev = row.rev; meta.at = row.at; meta.print = null; meta.sent = {}; meta.dead = false; keep(); try { sessionStorage.setItem(BACK, '1'); } catch { /* no message then */ } location.reload();
}
async function met(row) {          // the online copy is not the one this browser last agreed with
  if (meta.sent?.[row.tag]) { agreed(row.rev, meta.sent[row.tag], row.at); return; }          // it is: the answer to that upload never arrived
  if (!changedHere()) return take(row);
  conflict(row);
}
async function push(leaving) {
  if (stop || isFrozen() || asking || !meta || meta.dead || !id || !changedHere()) return;
  const t = JSON.stringify(st), p = print(), tag = Math.random().toString(36).slice(2), sent = Object.entries(meta.sent || {}).slice(-4);
  const quick = leaving && t.length < 55000, m = meta; meta.sent = { ...Object.fromEntries(sent), [tag]: p }; keep();
  const r = await ask({ op: 'put', id, base: meta.rev, tag, data: quick ? 'j:' + t : await pack(t) }, leaving);
  if (meta !== m || stop) return;
  if (r.code === 200) { if (r.rev >= meta.rev) agreed(r.rev, p, r.at); } else if (r.code === 409) await met(r); else if (r.code === 404) await lost(); else say('away');
}
async function lost() {          // no save under this code: replaced on another device, or this browser's own change of code went unanswered
  if (meta.next) { const c = meta.next; const r = await ask({ op: 'load', id: await idOf(c), rev: meta.rev }); if (r.code === 200) { meta.code = c; id = await idOf(c); delete meta.next; keep(); return; } }
  meta.dead = true; keep(); draw(); if (ui.nav.entered?.()) ui.toast('Your save code no longer works. Settings has the details.');
}
async function look() {
  if (stop || isFrozen() || asking || !meta || meta.dead) return; const m = meta; id = await idOf(meta.code);
  const r = await ask({ op: 'load', id, rev: meta.rev }); if (meta !== m || stop) return;
  if (r.code === 404) return lost(); if (r.code !== 200) return say('away');
  if (!r.same) await met(r); else { meta.at = r.at; say(''); } if (!asking) await push();
}
// one thing at a time; no connection is not an error, the next minute tries again
const go = f => busy ||= f().catch(() => say('away')).finally(() => { busy = null; });

// --- both devices have moved on: the player decides, and the other save is set aside here
const facts = (s, where) => `<button class="syncpick" data-w="${where}"><b>${where === 'here' ? 'This device' : 'Your other device'}</b><span>${Object.keys(s.owned || {}).length} of ${roster.length} guests met</span><span>${(s.stats?.pulls || 0).toLocaleString('en-US')} doors opened, ${(s.stats?.spins || 0).toLocaleString('en-US')} spins</span><small>Last played ${new Date(s.seen).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</small></button>`;
async function conflict(row) {
  const other = JSON.parse(await unpack(row.data)); if (asking || stop) return; asking = true;
  const open = () => { if (stop || isFrozen()) return; if (!ui.nav.entered?.() || ui.nav.hush?.()) return setTimeout(open, 800);
    const p = ui.sheet(`<h2>Which save do you want?</h2><p>You played on two devices since they last agreed. Pick the one to go on with. The other is set aside on this device, so you can change your mind.</p><div class="syncpicks">${facts(st, 'here')}${facts(other, 'there')}</div><p class="syncnote" role="status"></p>`, { close: false });
    p.querySelectorAll('.syncpick').forEach(b => b.onclick = async () => { play('click'); p.querySelectorAll('.syncpick').forEach(x => x.disabled = true);
      try { if (b.dataset.w === 'there') await take(row, true); else { const t = await unpack(row.data); if (!set(ASIDE, { at: Date.now(), save: t })) throw 0; meta.rev = row.rev; meta.print = ''; meta.sent = {}; keep(); asking = false; ui.closeSheet(); go(push); } }
      catch { p.querySelectorAll('.syncpick').forEach(x => x.disabled = false); p.querySelector('.syncnote').textContent = 'That did not work, and nothing was changed. Try again.'; } }); };
  open();
}

// --- Settings
let box = null;
const ago = t => { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : `on ${new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`; };
export function panel(el) { box = el; draw(); }
function draw() {
  if (!box?.isConnected || !available) return; const a = get(ASIDE), n = a && parse(a.save);
  const back = n ? `<p>A save with ${Object.keys(n.owned).length} guests is set aside on this device. <button class="ghost" id="y-back">Swap it in</button></p>` : '';
  box.innerHTML = !meta ? `<h3>Play on your other devices</h3><p>Get a private code here and enter it on your other phone or computer. There is no account. While this is on, a copy of your save is kept online.</p><div class="row"><button class="btn" id="y-new">Get a code</button><button class="btn quiet" id="y-have">I have a code</button></div>${back}`
    : meta.dead ? `<h3>Play on your other devices</h3><p>This code no longer works. It was probably replaced or deleted on another device. Your progress here is safe.</p><div class="row"><button class="btn" id="y-have">Enter the new code</button><button class="btn quiet" id="y-off">Stop syncing here</button></div>${back}`
    : `<h3>Play on your other devices</h3><p>Enter this code in Settings on your other device. Anyone who has it can open your save, so keep it to yourself.</p><p class="synccode">${pretty(meta.code)}</p><p role="status">${note === 'away' ? 'No connection right now. Your progress is saved here and goes online when it can.' : `Saved online ${ago(meta.at)}.`}</p><div class="row"><button class="btn" id="y-copy">Copy the code</button><button class="btn quiet" id="y-move">Change the code</button><button class="btn quiet" id="y-off">Stop syncing</button></div>${back}`;
  const on = (k, f) => { const b = box.querySelector('#y-' + k); if (b) b.onclick = () => { play('click'); f(b); }; };
  on('new', async b => { b.disabled = true; try { const code = newCode(), i = await idOf(code), p = print(), t = JSON.stringify(st), r = await ask({ op: 'put', id: i, base: 0, tag: 'first', data: await pack(t) }); if (r.code !== 200) throw 0; meta = { code }; id = i; agreed(r.rev, p, r.at); } catch { b.disabled = false; ui.toast('The code could not be made. Check your connection and try again.'); } });
  on('have', enter); on('move', move); on('off', off);
  on('copy', async b => { try { await navigator.clipboard.writeText(pretty(meta.code)); b.textContent = 'Copied'; } catch { const r = document.createRange(); r.selectNodeContents(box.querySelector('.synccode')); getSelection().removeAllRanges(); getSelection().addRange(r); } });
  on('back', () => { const q = ui.sheet(`<h2>Swap saves?</h2><p>The save with ${Object.keys(n.owned).length} guests takes over, and the one you have now is set aside in its place.${meta && !meta.dead ? ' Your other devices follow.' : ''}</p><div class="row"><button class="btn" id="go">Swap them</button><button class="btn quiet" id="no">Leave it</button></div>`); q.querySelector('#no').onclick = ui.closeSheet;
    q.querySelector('#go').onclick = () => { if (isFrozen()) return; save(); const mine = localStorage.getItem(KEY); stop = true; if (!set(ASIDE, { at: Date.now(), save: mine })) { stop = false; return ui.toast('This browser has no room for that.'); } replace(a.save); if (meta) { meta.print = ''; keep(); } location.reload(); }; });
}
function enter() {
  const p = ui.sheet('<h2>Enter your code</h2><p>It is in Settings on the device you already play on.</p><input class="syncin" id="y-in" maxlength="24" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Your code" placeholder="XXXX-XXXX-XXXX-XXXX"><p class="syncnote" role="status"></p><div class="row"><button class="btn" id="y-ok">Continue</button></div>');
  const inp = p.querySelector('#y-in'), b = p.querySelector('#y-ok'), tell = t => { p.querySelector('.syncnote').textContent = t; b.disabled = false; }; inp.focus();
  inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') b.click(); };
  b.onclick = async () => { const code = clean(inp.value); if (code.length !== 16) return tell('A code has 16 letters and digits.'); b.disabled = true;
    let r; try { r = await ask({ op: 'load', id: await idOf(code), rev: 0 }); } catch { return tell('No connection. Try again in a moment.'); }
    if (r.code === 404) return tell('There is no save with that code. Check it and try again.'); if (r.code !== 200) return tell('That did not work. Try again in a minute.');
    if (!inp.isConnected) return; const was = meta, begun = st.stats.spins || st.stats.pulls || st.stats.balls || Object.keys(st.owned).length; let other; try { other = await unpack(r.data); } catch { return tell('That save could not be read. Update this browser and try again.'); }
    const join = () => { meta = { code, rev: r.rev, at: r.at, print: '', sent: {} }; };
    if (!begun) { join(); try { return await take(r); } catch { meta = was; stop = false; keep(); return tell('This browser would not store the save.'); } }
    const q = ui.sheet(`<h2>Which save do you want?</h2><p>This device already has progress. Pick the save to play on both devices. The other is set aside here, so you can change your mind.</p><div class="syncpicks">${facts(st, 'here')}${facts(JSON.parse(other), 'there')}</div><p class="syncnote" role="status"></p>`);
    q.querySelectorAll('.syncpick').forEach(x => x.onclick = async () => { play('click'); q.querySelectorAll('.syncpick').forEach(y => y.disabled = true); join();
      try { if (x.dataset.w === 'there') await take(r, true); else { if (!set(ASIDE, { at: Date.now(), save: other })) throw 0; keep(); id = await idOf(code); await go(push); ui.settings(); } }
      catch { meta = was; stop = false; set(META, meta); q.querySelectorAll('.syncpick').forEach(y => y.disabled = false); q.querySelector('.syncnote').textContent = 'That did not work, and nothing was changed. Try again.'; } }); };
}
function move() {
  const p = ui.sheet('<h2>Change the code?</h2><p>The old code stops working everywhere. Your other devices need the new one. Nothing in your save changes.</p><p class="syncnote" role="status"></p><div class="row"><button class="btn" id="go">Get a new code</button><button class="btn quiet" id="no">Keep this one</button></div>');
  p.querySelector('#no').onclick = ui.closeSheet; p.querySelector('#go').onclick = async e => { e.target.disabled = true; const code = newCode(), i = await idOf(code); meta.next = code; keep();
    try { const r = await ask({ op: 'move', id, to: i }); if (r.code !== 200) throw 0; meta.code = code; id = i; delete meta.next; keep(); ui.settings(); } catch { e.target.disabled = false; p.querySelector('.syncnote').textContent = 'That did not work. Try again in a moment.'; } };
}
function off() {
  const p = ui.sheet(`<h2>Stop syncing?</h2><p>Your progress stays on this device either way.${meta.dead ? '' : ' You can keep the online copy, and come back to it with the same code, or delete it for good.'}</p><p class="syncnote" role="status"></p><div class="row"><button class="btn" id="go">Stop syncing here</button>${meta.dead ? '' : '<button class="btn quiet" id="del">Stop and delete the online copy</button>'}</div>`);
  const end = () => { meta = null; id = null; note = ''; keep(); ui.settings(); }; p.querySelector('#go').onclick = end;
  const d = p.querySelector('#del'); if (d) d.onclick = async () => { d.disabled = true; try { const r = await ask({ op: 'delete', id }); if (r.code !== 200) throw 0; end(); } catch { d.disabled = false; p.querySelector('.syncnote').textContent = 'The online copy could not be deleted. Try again in a moment.'; } };
}
export const on = () => !!meta && !meta.dead;

// --- start: settles before the player walks in, if the connection is quick
export async function begin() {
  if (!available) return; if (meta && meta.print === null) { meta.print = print(); keep(); }
  onChange(k => { if (k === 'othertab') stop = true; if (k !== 'start') return; let b; try { b = sessionStorage.getItem(BACK); sessionStorage.removeItem(BACK); } catch { /* fine */ } if (b) setTimeout(() => ui.toast('Your progress from your other device is here.'), 1300); });
  setInterval(() => { if (!document.hidden && meta) go(push); }, EVERY);
  document.addEventListener('visibilitychange', () => { if (!meta) return; if (document.hidden) { save(); push(true).catch(() => {}); } else go(look); });
  addEventListener('pagehide', () => { if (meta && !document.hidden) push(true).catch(() => {}); }); addEventListener('online', () => meta && go(look));
  if (meta) await Promise.race([go(look), new Promise(r => setTimeout(r, 2500))]); if (stop) await new Promise(() => {});          // the page is about to load again
}
export const state = () => ({ meta, id, note, asking, stop });
