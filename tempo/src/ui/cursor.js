// The in-game cursor: the browser draws it (CSS), so it never lags behind the mouse and lies over every effect. Pale, with a dark edge,
// so that it reads on glare and on black. Over an enemy it turns red: that is the target now.
const svg = (fill, edge, extra = '') => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40"><g stroke-linejoin="round"><path d="M3 3 L30 15 L18.5 18.5 L15 30 Z" fill="${edge}" stroke="${edge}" stroke-width="5"/><path d="M3 3 L30 15 L18.5 18.5 L15 30 Z" fill="${fill}"/><path d="M3 3 L18.5 18.5 L15 30 Z" fill="#000" fill-opacity="0.22"/>${extra}</g></svg>`)}") 3 3, crosshair`;
const LOOK = {
  floor: svg('#f4fbff', '#04080c'),
  boss: svg('#ff5a46', '#1a0303', '<circle cx="29" cy="29" r="5.5" fill="none" stroke="#1a0303" stroke-width="5"/><circle cx="29" cy="29" r="5.5" fill="none" stroke="#ffd9d2" stroke-width="2.2"/>'),
  none: 'none',
};
export function createCursor(canvas) {
  let now = '';
  return { look: LOOK, get name() { return now; }, set(name) { if (name !== now) { now = name; canvas.style.cursor = LOOK[name]; } } };
}
