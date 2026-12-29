// The boy and his parents, as the run needs them.
import { ANIM } from './cast.js';
import { Group } from './stage.js';

const clipOf = (who, name) => ANIM[who]?.[name];
/** A figure that plays clips; its full-colour part, if a sheet has one, goes along. */
export class Figure {
  constructor(stage, who, order = 2) { this.stage = stage; this.who = who; this.g = stage.group(); this.name = ''; this.t = 0; this.order = order; this.parts = new Map(); this.x = this.y = this.z = 0; this.roll = 0; this.scale = 1; this.sx = 1; this.sy = 1; this.on = true; this.shadow = this.g.place('shadow', 0, 0.02, 0, { kind: 'soft', tilt: -Math.PI / 2, order: 46 }); }
  play(name, again = false) { if (this.name === name && !again) return; if (!clipOf(this.who, name)) return; this.name = name; this.t = 0; this.ended = false; }
  get clip() { return clipOf(this.who, this.name); }
  part(sheet) { let p = this.parts.get(sheet); if (!p) { const pop = this.stage.sheets.has(sheet + '_pop') ? this.g.place(sheet + '_pop', 0, 0, 0, { kind: 'pop' }) : null; p = [this.g.place(sheet, 0, 0, 0, sheet.endsWith('_pop') ? { kind: 'pop' } : {}), pop]; this.parts.set(sheet, p); } return p; }
  /** floor: height of the ground under it, for the shadow. */
  pose(now, dt, floor = 0, rate = 1) {
    this.t += dt * rate; let c = this.clip; if (!c) return;
    let i = Math.floor(this.t * c.fps); if (i >= c.count) { if (c.loop) i %= c.count; else { this.ended = true; if (c.next) { this.play(c.next); c = this.clip; i = 0; } else i = c.count - 1; } }
    for (const p of this.parts.values()) for (const q of p) if (q) q.on = false;
    this.g.s = now.s + this.z; this.g.x = this.x; this.g.y = 0; this.g.on = this.on;
    if (this.pickCell) i = this.pickCell(this.name, i, c.count);
    for (const q of [...this.part(c.sheet), ...(c.over ? this.part(c.over).slice(0, 1) : [])]) if (q) { q.on = true; q.cell = c.from + i; q.y = this.y; q.roll = this.roll; q.sx = this.scale * this.sx; q.sy = this.scale * this.sy; }
    const s = this.shadow, up = Math.max(0, this.y - floor), k = Math.max(0.35, 1 - up * 0.2), z = s.batch.sheet; s.y = floor + 0.03; s.sx = 1.15 * k / z.w * this.scale; s.sy = 0.42 * k / z.h * this.scale; s.gain = 1; s.on = floor > -2;
  }
  gone() { this.stage.remove(this.g); }
}
void Group;
