// The title. It covers everything, fully opaque, until the game behind it is loaded, warmed up and running evenly. Then it says "Click to start", and only
// a click of the left button on it does (which is also what the browser wants before it lets a page sound). main.js decides when each of these happens.
//
// Its background is a gradient that would turn transparent below the bottom of the window. Every pixel is opaque, but Chrome does not count the layer as
// opaque, and so goes on painting the HUD underneath, which is being warmed up there (hud.js). Under a plain colour it skips that work, and the first dodge pays for it.
const SHARE = { renderer: 6, arena: 6, effects: 1, hero: 4, boss: 5, sounds: 22, music: 6, warm: 38, opening: 12 };      // of the bar: about how long each takes

export function createTitle() {
  const root = document.getElementById('loading'), word = root.querySelector('p'), fill = root.querySelector('i'), done = {}, whole = Object.values(SHARE).reduce((a, b) => a + b, 0);
  const title = {
    /** What the page is doing: 'loading' | 'ready' (it waits for the click) | 'gone'. */
    state: 'loading',
    at: {},                        // when each part was done, ms since the page opened
    /** This part is done, or this share of it. */
    part(name, share = 1) {
      done[name] = Math.max(done[name] || 0, share); if (share >= 1) title.at[name] = Math.round(performance.now());
      let sum = 0; for (const k in done) sum += SHARE[k] * done[k]; fill.style.transform = `scaleX(${(sum / whole).toFixed(4)})`;
    },
    /** What it says over the bar while it loads. */
    say(text) { if (title.state === 'loading' && word.textContent !== text) word.textContent = text; },
    /** Ask for the click. Resolves on the press itself, inside the browser's own handling of it. */
    ask() {
      title.state = 'ready'; title.at.ready = Math.round(performance.now()); word.textContent = 'CLICK TO START'; root.classList.add('ready');
      return new Promise((go) => { const press = (e) => { if (e.button !== 0) return; root.removeEventListener('mousedown', press); go(); }; root.addEventListener('mousedown', press); });
    },
    /** The words go at once, the black with them a little slower. */
    leave() { title.state = 'gone'; root.classList.add('done'); setTimeout(() => root.remove(), 900); },
  };
  return title;
}
