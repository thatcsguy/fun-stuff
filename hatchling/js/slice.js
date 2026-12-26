// Long work in small pieces. While a place loads the page has to stay alive: the lamp moves, the browser never offers to close the tab.
//   await breathe()        between two steps: goes on at once while this turn is still short, otherwise lets the page draw first
//   await run(steps())     drives a generator that says `yield` wherever it can be interrupted, and `yield GPU` where the graphics card should catch up first
//   now(steps())           the same work in one go, for callers that cannot wait
//   await idle(gl)         until the graphics card has done everything asked so far, without holding up the page. Always before anything that needs an answer from it
//                          (a shader's uniforms, readPixels): asked while it is busy, the page stands still until it is through with all the rest
//   bar                    how far the loading is, 0 to 1: sends `hatchling:load`, never goes back
export const GPU = 'gpu', LIMIT = 7; // ms of work in one turn
let t0 = 0, seen = 0, waiting = []; const T = () => performance.now(), line = [], ch = new MessageChannel();
ch.port1.onmessage = () => { const f = line.shift(); if (f) f(); };
const turn = () => new Promise((ok) => { line.push(ok); ch.port2.postMessage(0); });
const painted = () => { seen = T(); for (const f of waiting.splice(0)) f(); requestAnimationFrame(painted); }; requestAnimationFrame(painted);
// the browser draws between two turns by itself. If it has not for a while, wait for it; a page in the background is not drawn at all
async function next() { await turn(); if (!document.hidden && T() - seen > 34) { await Promise.race([new Promise((ok) => waiting.push(ok)), new Promise((ok) => setTimeout(ok, 120))]); await turn(); } t0 = T(); }
export const breathe = () => (T() - t0 < LIMIT ? undefined : next());
// one after another: many things waiting for the same turn would otherwise all run in it
let queue = Promise.resolve(); export const inLine = () => (queue = queue.then(breathe));
export async function idle(gl, most = 20000) {
  if (gl.isContextLost()) return; const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), from = T(); gl.flush(); if (!s) return next();
  for (;;) { await (document.hidden ? turn() : new Promise((ok) => setTimeout(ok, 1))); const r = gl.clientWaitSync(s, 0, 0); if (r !== gl.TIMEOUT_EXPIRED || gl.isContextLost() || T() - from > most) break; } gl.deleteSync(s); await next();
}
export async function run(steps, gl) { for (;;) { const r = steps.next(); if (r.done) return r.value; if (r.value === GPU && gl) await idle(gl); else if (T() - t0 >= LIMIT) await next(); } }
export function now(steps) { for (;;) { const r = steps.next(); if (r.done) return r.value; } }

// parts: { name: how long it usually takes, in any unit }. bar.at('name', .4) is called as often as one likes
export const bar = {
  k: 0, parts: null, begin(parts) { this.parts = {}; let n = 0; for (const k in parts) n += parts[k]; for (const k in parts) this.parts[k] = { w: parts[k] / n, k: 0 }; this.k = 0; this.tell(0); },
  at(name, k = 1) { const p = this.parts && this.parts[name]; if (!p || !(k > p.k)) return; p.k = Math.min(1, k); let s = 0; for (const n in this.parts) s += this.parts[n].w * this.parts[n].k; s = Math.min(.99, s); if (s >= this.k + .004) this.tell(s); },
  end() { this.parts = null; this.tell(1); }, tell(k) { this.k = k; dispatchEvent(new CustomEvent('hatchling:load', { detail: k })); },
};
