// What the game reads each tick: walk x/y, look lx/ly, run, light (held), call, hop, pause.
// Keyboard + mouse (pointer lock, or drag when lock is refused) and gamepad.
export class Input {
  constructor(el) {
    this.el = el; this.k = new Set(); this.hit = new Set(); this.mx = this.my = 0; this.mouse = false; this.drag = false; this.locked = false; this.pad = null; this.padPrev = []; this.lastLook = 0; this.sens = 1; this.any = false; this.usedPad = false;
    const kd = (e) => { if (e.repeat) return; this.k.add(e.code); this.hit.add(e.code); this.any = true; this.usedPad = false; if (/^(Space|Arrow|Tab)/.test(e.code)) e.preventDefault(); };
    addEventListener('keydown', kd); addEventListener('keyup', (e) => this.k.delete(e.code)); addEventListener('blur', () => { this.k.clear(); this.mouse = false; });
    el.addEventListener('mousedown', (e) => { this.any = true; if (e.button === 0) { this.mouse = true; this.hit.add('Mouse'); } if (e.button === 2) this.hit.add('Mouse2'); this.drag = true; });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse = false; this.drag = false; });
    addEventListener('mousemove', (e) => { if (this.locked || this.drag) { this.mx += clampM(e.movementX); this.my += clampM(e.movementY); } });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; if (!this.locked && this.onUnlock) this.onUnlock(); });
  }
  // freed: the story is over, the mouse belongs to the player again and nothing may take it
  lock() { if (this.freed) return; try { const p = this.el.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch { /* drag still works */ } }
  poll(dt) {
    const o = { x: 0, y: 0, lx: 0, ly: 0, run: false, light: false, call: false, hop: false, pause: false, any: this.any }, k = this.k, h = this.hit;
    if (k.has('KeyW')) o.y += 1; if (k.has('KeyS')) o.y -= 1; if (k.has('KeyA')) o.x -= 1; if (k.has('KeyD')) o.x += 1;
    o.lx = this.mx * .0023 * this.sens; o.ly = this.my * .0021 * this.sens; const kr = 2.1 * dt; if (k.has('ArrowUp')) o.y += 1; if (k.has('ArrowDown')) o.y -= 1; if (k.has('ArrowLeft')) o.lx -= kr; if (k.has('ArrowRight')) o.lx += kr; // arrows alone are enough to walk and turn
    o.run = k.has('ShiftLeft') || k.has('ShiftRight'); o.light = this.mouse || k.has('KeyE'); o.call = h.has('KeyQ') || h.has('Mouse2'); o.hop = h.has('Space'); o.pause = h.has('Escape') || h.has('KeyP');
    const pads = navigator.getGamepads ? navigator.getGamepads() : []; let p = null; for (const q of pads) if (q && q.connected && q.axes.length >= 4) { p = q; break; }
    if (p) {
      const dz = (x, y) => { const l = Math.hypot(x, y); if (l < .16) return [0, 0]; const s = Math.min(1, (l - .16) / .8) / l; return [x * s, y * s]; }, b = (i) => !!(p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > .35)), e = (i) => b(i) && !this.padPrev[i];
      const [ax, ay] = dz(p.axes[0], p.axes[1]), [bx, by] = dz(p.axes[2], p.axes[3]); if (Math.hypot(ax, ay) > .1 || Math.hypot(bx, by) > .1 || p.buttons.some((q) => q.pressed)) { this.usedPad = true; if (p.buttons.some((q) => q.pressed)) o.any = this.any = true; }
      o.x += ax; o.y -= ay; o.lx += bx * Math.abs(bx) * 3.1 * dt; o.ly += by * Math.abs(by) * 2.1 * dt; o.run = o.run || b(6) || b(10) || b(4); o.light = o.light || b(7) || b(2); o.call = o.call || e(3) || e(5); o.hop = o.hop || e(0); o.pause = o.pause || e(9); this.padPrev = p.buttons.map((q) => q.pressed || q.value > .35);
    }
    const l = Math.hypot(o.x, o.y); if (l > 1) { o.x /= l; o.y /= l; } o.mag = Math.min(1, l);
    if (this.invert) o.ly = -o.ly; this.mx = this.my = 0; h.clear(); this.any = false; return o;
  }
}
const clampM = (v) => Math.max(-120, Math.min(120, v || 0));
