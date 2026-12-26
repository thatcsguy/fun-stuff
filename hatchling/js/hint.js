// Wordless button pictures. They appear only when the player has stalled at something that needs a control:
// after a few seconds the first time, and after a longer wait once that control has been used, as often as it takes.
const A = '#ffb45f', L = '#d9d2c3', D = '#0b1016cc';
const svg = (w, h, s) => `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" fill="none" stroke="${L}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${s}</svg>`;
const mouse = (side) => svg(64, 92, `<rect x="6" y="6" width="52" height="80" rx="26" fill="${D}"/><path class="hot" d="${side ? 'M34 8 C50 8 57 20 57 38 H34 Z' : 'M30 8 C14 8 7 20 7 38 H30 Z'}" fill="${A}" stroke="none"/><path d="M7 40 H57 M32 7 V40"/><rect x="28.5" y="18" width="7" height="13" rx="3.5" fill="${D}"/>`);
const key = (x, y, w, h, t, hot) => `<rect ${hot ? 'class="hot"' : ''} x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${hot ? A : D}"/>${t}`;
const arrow = (x, y, a) => `<path d="M-7 4 L0 -6 L7 4 Z" transform="translate(${x} ${y}) rotate(${a})" fill="${L}" stroke="none"/>`;
const face = (i) => svg(104, 104, [[52, 20], [84, 52], [52, 84], [20, 52]].map(([x, y], k) => `<circle ${k === i ? 'class="hot"' : ''} cx="${x}" cy="${y}" r="15" fill="${k === i ? A : D}"/>`).join(''));
export { mouse, key, arrow, svg, D, A }; // js/ui.js draws the pause screen with the same pieces
export const PIC = {
  walk: [svg(154, 104, key(55, 4, 44, 44, arrow(77, 26, 0)) + key(5, 54, 44, 44, arrow(27, 76, -90)) + key(55, 54, 44, 44, arrow(77, 76, 180)) + key(105, 54, 44, 44, arrow(127, 76, 90))), svg(104, 104, `<circle cx="52" cy="52" r="46" fill="${D}"/><circle class="hot" cx="52" cy="52" r="20" fill="${A}"/>${arrow(52, 17, 0)}${arrow(87, 52, 90)}${arrow(52, 87, 180)}${arrow(17, 52, -90)}`)],
  pour: [mouse(0), face(3)], call: [mouse(1), face(0)], hop: [svg(220, 56, key(4, 4, 212, 48, '<path d="M78 24 V34 H142 V24"/>', true)), face(2)],
};
export class Hint {
  constructor(el) { this.el = el; this.used = {}; this.t = 0; this.id = null; this.shown = null; this.log = []; }
  reset() { this.used = {}; this.t = 0; this.show(null); }
  use(id) { this.used[id] = true; if (this.id === id) this.t = 0; if (this.shown === id) this.show(null); }
  show(id, pad) { if (this.shown === id && (!id || this.pad === pad)) return; this.shown = id; this.pad = pad; if (id) { this.el.innerHTML = PIC[id][pad ? 1 : 0]; this.log.push(id); } this.el.className = id ? 'on ' + id : ''; }
  // need: the control the way forward asks for right now, or null
  // hurry (js/zones/common.js): stuck at a gate whose lamp is still dark, so show the Call now
  update(dt, need, pad) {
    if (this.hurry && (!need || need === 'walk')) need = 'call';
    if (need !== this.id) { if (need) { this.id = need; this.t = 0; } else { this.t = Math.max(0, this.t - dt * 2); if (this.t === 0) this.id = null; } } else if (need) this.t += dt;
    this.show(need && this.t > (this.hurry && need === 'call' ? .2 : this.used[need] ? 12 : 4) ? need : null, pad);
  }
}
