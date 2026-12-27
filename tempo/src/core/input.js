// Keyboard and mouse. The game asks about actions (core/binds.js), never about keys. Held keys are read as state; presses are queued so
// that abilities can be buffered. The left and right mouse buttons are keys like any other here: one is bound to 'move', the other to
// nothing. The cursor is always free: nothing in the game captures it.
import { binds, FIXED } from './binds.js';

const SWALLOW = new Set(['Space', 'Tab', 'Backquote', 'Quote', 'Slash', 'F1']);   // the page must never act on these; bound keys are kept from it too
const CODES = { 0: 'Mouse1', 1: 'Mouse3', 2: 'Mouse2', 3: 'Mouse4', 4: 'Mouse5' };   // by MouseEvent.button: left, middle, right, back, forward
const BITS = [['Mouse1', 1], ['Mouse2', 2], ['Mouse3', 4], ['Mouse4', 8], ['Mouse5', 16]];

export function createInput(canvas) {
  const down = new Set();          // keys and buttons held, by code
  const presses = [];              // { action, t } oldest first
  const ui = [];                   // actions pressed this frame that are not part of the fight (menu, fps, mute, restart)
  const mouse = { x: 0, y: 0, moved: false };   // the cursor on the screen, -1 to 1, y up. moved: it has been seen at least once
  let now = 0;

  const press = (code) => {
    if (api.shut) return;          // and it is not held either: it has to be pressed again
    down.add(code);
    const action = binds.actionOf(code) || FIXED[code]; if (!action) return;
    if (FIXED[code] || binds.isUi(action)) ui.push(action); else presses.push({ action, t: performance.now() / 1000 });
  };

  const onKeyDown = (e) => {
    binds.learn(e);
    if (api.capture) { api.capture('keydown', e.code, e); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return; // leave browser shortcuts alone
    if (SWALLOW.has(e.code) || binds.actionOf(e.code)) e.preventDefault();
    if (!e.repeat) press(e.code);
  };
  const onKeyUp = (e) => { down.delete(e.code); if (api.capture) api.capture('keyup', e.code, e); };

  const point = (e) => { mouse.x = (e.clientX / window.innerWidth) * 2 - 1; mouse.y = 1 - (e.clientY / window.innerHeight) * 2; mouse.moved = true; };
  // Left and right count only on the game itself, not on a button of the HUD. Preventing the default stops text selection, autoscroll (on
  // press of the middle button) and going back or forward a page (on release of the side ones).
  window.addEventListener('mousedown', (e) => {
    const code = CODES[e.button]; if (!code) return; const main = e.button === 0 || e.button === 2;
    if (!main) e.preventDefault();
    if (api.capture) { api.capture('mousedown', code, e); return; }
    if (main && e.target !== canvas) return;
    point(e); e.preventDefault(); canvas.focus({ preventScroll: true }); press(code);
  }, true);
  window.addEventListener('mouseup', (e) => { const code = CODES[e.button]; if (!code) return; if (e.button !== 0) e.preventDefault(); down.delete(code); });
  window.addEventListener('auxclick', (e) => e.preventDefault());
  window.addEventListener('mousemove', (e) => { point(e); for (const [code, bit] of BITS) if (!(e.buttons & bit)) down.delete(code); });   // a release that happened outside the window
  canvas.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
  window.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('dragstart', (e) => e.preventDefault());
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  const release = () => { down.clear(); presses.length = 0; };
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });

  const held = (action) => { for (const c of down) if (binds.actionOf(c) === action) return true; return false; };
  const api = {
    mouse, down, presses, ui,
    capture: null,                 // while set, the game gets no input: (type, code, event) receives it all (the key bindings page)
    shut: true,                    // nothing pressed counts: from the start until the game is on the screen and the opening shot has handed over (main.js)
    release,                       // let go of everything held
    held,
    // Called once per frame before the game reads input.
    begin(time) { now = time; },
    // Called once per frame after the game has read it.
    end() { ui.length = 0; },
    // The oldest press of `action` not older than `maxAge` seconds; removes it and anything older of that action.
    take(action, maxAge) {
      for (let i = presses.length - 1; i >= 0; i--) if (now - presses[i].t > maxAge) presses.splice(i, 1);
      const i = presses.findIndex((p) => p.action === action);
      if (i < 0) return false;
      presses.splice(i, 1); return true;
    },
    // The oldest buffered press among `actions`, without removing it.
    peek(actions, maxAge) {
      for (let i = presses.length - 1; i >= 0; i--) if (now - presses[i].t > maxAge) presses.splice(i, 1);
      const p = presses.find((q) => actions.includes(q.action));
      return p ? p.action : '';
    },
    /** The oldest buffered press of `action` itself, or undefined. */
    find(action) { return presses.find((p) => p.action === action); },
    drop(action) { for (let i = presses.length - 1; i >= 0; i--) if (presses[i].action === action) presses.splice(i, 1); },
    clear() { presses.length = 0; },
    /** Keep what is buffered fresh for so many more seconds: presses made while the fight stands still are not lost when it goes on. */
    /** Forget all buffered presses but the last one of the fight's own actions and the last click to move. */
    last() { const seen = {}; for (let i = presses.length - 1; i >= 0; i--) { const k = presses[i].action === 'move' ? 'move' : 'act'; if (seen[k]) presses.splice(i, 1); seen[k] = true; } },
    keep(seconds) { for (const p of presses) p.t += seconds; },
  };
  return api;
}
