// Getting files and modules over a bad connection: a few quiet tries, then a picture of a round arrow to press. Never a black screen.
const $ = (s) => document.querySelector(s), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let asking = null;
// The one place where anything going wrong is reported. Sends `hatchling:trouble` on window with { kind, message, again }; a listener that calls
// preventDefault() shows it in its own way and calls again() when the player wants another try. Otherwise the round arrow is shown.
// kind: 'load' a file or part of the program did not arrive, 'webgl' the browser has no WebGL2, 'lost' the graphics card dropped out, 'error' anything else
export function trouble(kind, message = '', silent = false) {
  let again; const p = new Promise((ok) => { again = ok; }), mine = dispatchEvent(new CustomEvent('hatchling:trouble', { cancelable: true, detail: { kind, message, again } })); if (mine && !silent) askAgain().then(again); return p;
}
// the loading lamp becomes a round arrow; goes on when it is pressed
export function askAgain() {
  return asking || (asking = new Promise((ok) => { const b = $('#again'), l = $('#load'), was = l.classList.contains('off'); l.classList.add('off'); b.classList.remove('off'); b.focus({ preventScroll: true }); const go = () => { b.removeEventListener('click', go); b.classList.add('off'); if (!was) l.classList.remove('off'); asking = null; ok(); }; b.addEventListener('click', go); }));
}
// read a body in pieces, so that a connection which has gone quiet is noticed
async function body(r, stall = 20000) {
  if (!r.body) return r.arrayBuffer(); const rd = r.body.getReader(), a = []; let n = 0;
  for (;;) { let t; const { done, value } = await Promise.race([rd.read(), new Promise((_, no) => { t = setTimeout(() => { rd.cancel().catch(() => {}); no(new Error('stalled')); }, stall); })]).finally(() => clearTimeout(t)); if (done) break; a.push(value); n += value.length; dispatchEvent(new CustomEvent('hatchling:bytes', { detail: { url: r.url, got: n, of: +r.headers.get('content-length') || 0 } })); }
  const o = new Uint8Array(n); n = 0; for (const p of a) { o.set(p, n); n += p.length; } return o.buffer;
}
// A file that is not there is null, so optional files can be missing. `need`: ask the player and go on trying when the connection fails.
export async function fetchGlb(url, need = false, cache = 'no-cache') {
  for (let i = 0; ; i++) {
    try { const c = new AbortController(), t = setTimeout(() => c.abort(), 20000), r = await fetch(url, { cache, signal: c.signal }); clearTimeout(t); if (r.status === 404 || r.status === 410 || (r.ok && /text\/html/.test(r.headers.get('content-type') || ''))) return null; if (!r.ok) throw new Error('status ' + r.status); const b = await body(r); if (b.byteLength < 100) throw new Error('empty'); return b; }
    catch (e) { console.info(`[load] ${url}: ${e.message}, try ${i + 1}`); if (i < 3) { await wait([400, 1200, 3000][i]); continue; } if (!need) return null; await trouble('load', `${url}: ${e.message}`); i = -1; }
  }
}
// A module another part of the project may not have delivered. Kept, because a second try has to use a new address and would be a second copy.
const mods = new Map();
async function get(path) { const bare = !/^[./]/.test(path); for (let i = 0; ; i++) { try { return await import(i && !bare ? new URL(`${path}?try=${i}`, import.meta.url).href : path); } catch (e) { if (i > 1 || !/fetch|load|import/i.test(e.message)) throw e; await wait(500 * (i + 1)); } } }
export async function optional(path, name) { if (!mods.has(path)) mods.set(path, get(path)); try { const m = await mods.get(path); if (!m[name]) throw new Error(`no ${name}`); return m[name]; } catch (e) { console.warn(`[module] ${path} ${name}: using the stand-in (${e.message.slice(0, 120)})`); return null; } }

// how long each step of loading took: see performance.getEntriesByType('measure')
let at = 0;
export function lap(name, fresh) { const t = performance.now(); try { performance.measure(name, { start: fresh ? t : at, end: t }); } catch { /* only for looking at */ } at = t; }
