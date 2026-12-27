// Which key does what. ACTIONS is the one table of everything a key can do in the game and its default keys; the rest of the code asks
// about actions and never about keys. Binds are physical keys (KeyboardEvent.code, so they sit in the same place on every layout) plus
// Mouse3 to Mouse5, two per action. Of the left and right mouse buttons one moves the hero (binds.move says which) and the other does
// nothing: abilities belong on the keyboard, and neither of the two can be bound. All of it is kept in localStorage. The page that edits it is src/ui/bindsPage.js.
import { DEBUG } from './config.js';

//   keys  [main, second]. ui: true  = not part of the fight; main.js handles it
// S, D and the numbers are free. Last Light has no way in for now (it is to come back from a pickup in the last phase): only ?break=1 gives it a key.
export const ACTIONS = [
  { id: 'dodge', name: 'Dodge', group: 'move', keys: ['Space', ''] },
  { id: 'basic', name: 'Flurry', group: 'ability', keys: ['KeyQ', ''] },
  { id: 'rend', name: 'Rend', group: 'ability', keys: ['KeyW', ''] },
  { id: 'skyline', name: 'Skyline', group: 'ability', keys: ['KeyE', ''] },
  { id: 'crescendo', name: 'Zenith', group: 'ability', keys: ['KeyR', ''] },
  { id: 'counter', name: 'Counter', group: 'ability', keys: ['KeyA', ''] },
  { id: 'shift', name: 'Recoil / Engage', group: 'ability', keys: ['KeyF', ''] },
  { id: 'potion', name: 'Potion', group: 'ability', keys: ['KeyG', ''] },
  ...(DEBUG.break ? [{ id: 'tempoBreak', name: 'Last Light', group: 'ability', keys: ['KeyV', ''] }] : []),
  { id: 'restart', name: 'Restart', group: 'other', keys: ['Enter', ''], ui: true },
  { id: 'mute', name: 'Mute', group: 'other', keys: ['KeyM', ''], ui: true },
];
// Keys that always do the same thing and cannot be given away.
export const FIXED = { Escape: 'menu', Backquote: 'fps' };

/** The mouse button that moves the hero: Mouse1 (left) or Mouse2 (right). The other one does nothing. */
export const MOVE_DEFAULT = 'Mouse1';

const STORE = 'tempo.binds', VERSION = 4;   // 2: click to move. 3: the default keys changed (2026-12-25). 4: F is Recoil and Engage, the potion is on G (2026-12-26). An older save is ignored: it holds the old defaults
const BY_ID = new Map(ACTIONS.map((a) => [a.id, a]));

/** Why a key cannot be bound, or ''. Single keys only: Ctrl, Alt and Windows combinations belong to the browser and the system. */
export function refusal(code) {
  if (!code || code === 'Unidentified') return 'The browser cannot tell which key that is.';
  if (code === 'Mouse1' || code === 'Mouse2') return 'The left and right mouse buttons are kept for movement. Which one moves you is set under Movement.';
  if (code === 'Escape') return 'Escape opens and closes this page.';
  if (code === 'Backquote') return `${label(code)} is the fps counter.`;
  if (/^Control/.test(code)) return 'Ctrl cannot be used: with it held, some of your other keys would act on the browser.';
  if (/^(Alt|Meta|OS|ContextMenu)/.test(code)) return `${label(code)} cannot be used: Windows and the browser act on it.`;
  if (/^F(5|6|7|10|11|12)$/.test(code)) return `${code} cannot be used: the browser acts on it.`;
  if (/^(PrintScreen|NumLock|ScrollLock|Pause|Fn|FnLock|Power|Sleep|WakeUp|Convert|NonConvert|KanaMode|Lang\d)$|^(Browser|Media|Audio|Launch)/.test(code)) return 'That key cannot be used: Windows or the browser acts on it.';
  return '';
}

// ---- what a key is called. The browser's layout map (Chrome, Edge) knows what the player's keyboard prints on a key; elsewhere the letter
// is picked up the first time the key is pressed, and until then the US name is shown.
const NAMES = {   // [full, short enough for the ability bar]
  Space: ['Space', 'Space'], ShiftLeft: ['Left Shift', 'Shift'], ShiftRight: ['Right Shift', 'RShift'], Enter: ['Enter', 'Enter'], Tab: ['Tab', 'Tab'], CapsLock: ['Caps Lock', 'Caps'],
  Backspace: ['Backspace', 'Bksp'], Delete: ['Delete', 'Del'], Insert: ['Insert', 'Ins'], Home: ['Home', 'Home'], End: ['End', 'End'], PageUp: ['Page Up', 'PgUp'], PageDown: ['Page Down', 'PgDn'],
  ArrowUp: ['Up arrow', '\u2191'], ArrowDown: ['Down arrow', '\u2193'], ArrowLeft: ['Left arrow', '\u2190'], ArrowRight: ['Right arrow', '\u2192'], Escape: ['Escape', 'Esc'],
  Mouse1: ['Left mouse', 'LMB'], Mouse2: ['Right mouse', 'RMB'], Mouse3: ['Middle mouse', 'M3'], Mouse4: ['Mouse back', 'M4'], Mouse5: ['Mouse forward', 'M5'],
  AltLeft: ['Alt', 'Alt'], AltRight: ['Alt', 'Alt'], MetaLeft: ['The Windows key', 'Win'], MetaRight: ['The Windows key', 'Win'], ContextMenu: ['The menu key', 'Menu'],
  NumpadAdd: ['Num +', 'N+'], NumpadSubtract: ['Num -', 'N-'], NumpadMultiply: ['Num *', 'N*'], NumpadDivide: ['Num /', 'N/'], NumpadDecimal: ['Num .', 'N.'], NumpadEnter: ['Num Enter', 'NEnt'],
};
const US = { Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backquote: '`', IntlBackslash: '\\' };
let layout = null; const learned = {};
export function label(code, short = false) {
  if (!code) return '';
  if (NAMES[code]) return NAMES[code][short ? 1 : 0];
  let m = /^Numpad(\d)$/.exec(code); if (m) return (short ? 'N' : 'Num ') + m[1];
  m = /^Digit(\d)$/.exec(code); if (m) return m[1];   // the number is printed on the key even where it types a symbol (French)
  const printed = (layout && layout.get(code)) || learned[code] || US[code] || (/^Key[A-Z]$/.test(code) ? code[3] : '');
  if (!printed) return code;
  const up = printed.toUpperCase(); return up.length === printed.length ? up : printed;
}

function createBinds() {
  let map = {}, move = MOVE_DEFAULT, byCode = new Map(); const listeners = new Set();
  const defaults = () => Object.fromEntries(ACTIONS.map((a) => [a.id, [...a.keys]]));
  const index = () => { byCode = new Map(); for (const a of ACTIONS) for (const c of map[a.id]) if (c) byCode.set(c, a.id); byCode.set(move, 'move'); };   // the other mouse button does nothing: Patrick wants abilities on the keyboard (2026-12-25)
  const changed = () => { index(); for (const fn of listeners) fn(); };
  const isDefault = () => move === MOVE_DEFAULT && ACTIONS.every((a) => a.keys.every((c, i) => map[a.id][i] === c));
  const save = () => { try { if (isDefault()) localStorage.removeItem(STORE); else localStorage.setItem(STORE, JSON.stringify({ version: VERSION, move, keys: map })); api.saveFailed = false; } catch { api.saveFailed = true; } };

  // Anything odd in what was saved (an action that no longer exists, a key that is refused, one key twice) is dropped, never fatal.
  const load = () => {
    map = defaults(); move = MOVE_DEFAULT; let saved = null;
    if (!DEBUG.ignoreBinds) try { saved = JSON.parse(localStorage.getItem(STORE)); } catch { /* unreadable: defaults */ }
    if (!saved || saved.version !== VERSION || !saved.keys || typeof saved.keys !== 'object') { index(); return; }
    if (saved.move === 'Mouse2') move = 'Mouse2';
    const used = new Set(), take = (c) => { if (typeof c !== 'string' || !c || refusal(c) || used.has(c)) return ''; used.add(c); return c; };
    const known = (a) => Array.isArray(saved.keys[a.id]);
    for (const a of ACTIONS) if (known(a)) map[a.id] = [take(saved.keys[a.id][0]), take(saved.keys[a.id][1])];
    for (const a of ACTIONS) if (!known(a)) map[a.id] = a.keys.map(take);   // an action newer than the saved layout: its default keys, where they are free
    index();
  };

  const api = {
    ignored: DEBUG.ignoreBinds, saveFailed: false,
    name: (id) => BY_ID.get(id).name,
    keys: (id) => [...map[id]],
    all: () => JSON.parse(JSON.stringify(map)),
    actionOf: (code) => byCode.get(code) || '',
    isUi: (id) => !!(BY_ID.get(id) && BY_ID.get(id).ui),
    /** The mouse button that moves the hero. */
    get move() { return move; },
    setMove(code) { if (code !== 'Mouse1' && code !== 'Mouse2') return false; if (code !== move) { move = code; save(); changed(); } return true; },
    /** The key to show for an action: its main one, else its second, else ''. */
    keyOf: (id, short = false) => label(map[id][0] || map[id][1], short),
    unbound: () => ACTIONS.filter((a) => !map[a.id][0] && !map[a.id][1]).map((a) => a.id),
    isDefault,
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    /**
     * Give `code` to slot 0 or 1 of an action. A key does one thing only: whoever had it loses it, and the result says who.
     * Returns { ok, why } or { ok, from (action id that lost the key, or ''), replaced (the key this slot had before, or '') }.
     */
    set(id, slot, code) {
      const why = refusal(code); if (why) return { ok: false, why };
      const mine = map[id], replaced = mine[slot], owner = byCode.get(code) || '';
      if (replaced === code) return { ok: true, from: '', replaced: '' };
      if (owner === id) { mine[1 - slot] = replaced; mine[slot] = code; save(); changed(); return { ok: true, from: '', replaced: '' }; }   // main and second change places
      if (owner) map[owner] = map[owner].map((c) => (c === code ? '' : c));
      mine[slot] = code; save(); changed();
      return { ok: true, from: owner, replaced };
    },
    clear(id, slot) { const was = map[id][slot]; map[id][slot] = ''; save(); changed(); return was; },
    reset() { map = defaults(); move = MOVE_DEFAULT; save(); changed(); },
    /** Ask the browser what the keyboard prints. Called at the start and each time the page opens, in case the layout was switched. */
    async readLayout() { try { layout = await navigator.keyboard.getLayoutMap(); changed(); } catch { /* not offered here: see learn() */ } },
    learn(e) { if (layout || !e.key || e.key.length !== 1 || e.shiftKey || learned[e.code] === e.key || !(US[e.code] || /^Key/.test(e.code))) return; learned[e.code] = e.key; changed(); },
  };
  load(); api.readLayout();
  return api;
}

export const binds = createBinds();
