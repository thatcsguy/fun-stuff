// A tiny event bus. Game code announces what happened; VFX, sound and the HUD listen. Nothing in src/game/ imports them.
// Events are listed in docs/notes/foundation.md.
const listeners = new Map();
const recent = []; // the last few events, for tests and debugging

export const bus = {
  on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
  emit(type, data = {}) {
    recent.push({ type, t: performance.now(), data }); if (recent.length > 200) recent.shift();
    const set = listeners.get(type);
    if (set) for (const fn of set) { try { fn(data); } catch (e) { console.error(`bus listener for "${type}" threw`, e); } }
    const any = listeners.get('*');
    if (any) for (const fn of any) { try { fn(type, data); } catch (e) { console.error('bus * listener threw', e); } }
  },
  recent,
  count(type) { let n = 0; for (const e of recent) if (e.type === type) n++; return n; },
};
