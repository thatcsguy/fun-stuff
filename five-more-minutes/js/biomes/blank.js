// A bare ride for trying the engine out.
import { C, sheet, shape, box as rect, poly, line } from '../ink.js';
import { box, lay, front, ramp, shade, PATH, SEG } from '../kit.js';
const T = (w, h, draw) => () => sheet(w, h, w / 2, h / 2, 60, 1, draw);
export const ART = {
  xx_floor: T(3.7, 4, (ctx) => { ctx.fillStyle = C.bone; ctx.fillRect(-2, -2, 4, 4); for (let i = 0; i < 5; i++) { line(ctx, [[-1.85, -2 + i * 0.8], [0, -2 + i * 0.8], [1.85, -2 + i * 0.8]], { w: 0.04 }); } }),
  xx_side: T(4, 2.4, (ctx) => { ctx.fillStyle = C.verm; ctx.fillRect(-2, -1.2, 4, 2.4); ctx.fillStyle = C.cream; for (let i = 0; i < 4; i++) ctx.fillRect(-2 + i, -1.2, 0.5, 2.4); }),
  xx_card: T(2, 1, (ctx) => shape(ctx, rect(-0.95, -0.45, 1.9, 0.9), C.coral, { w: 0.06 })),
  xx_tree: () => sheet(5, 8, 2.5, 0, 50, 1, (ctx) => { shape(ctx, rect(-0.2, 0, 0.4, 3), C.umber); shape(ctx, poly([[-2.2, 2.4], [2.2, 2.4], [0, 7.6]]), C.teal, { w: 0.08 }); }),
};
export default {
  id: 'blank', look: {}, sky() {}, gate(place) { front(place, 'xx_side', 0, 4, 0, 14, 2); },
  floor(place, z, len, x0, x1) { lay(place, 'xx_floor', (x0 + x1) / 2, 0, z, x1 - x0, len); },
  segment(place, k, rnd) { for (const s of [-1, 1]) place('xx_tree', s * (6 + rnd() * 2), -0.5, rnd() * SEG, { paint: 0.6 }); lay(place, 'xx_side', 0, -1.5, 0, 60, SEG, { gain: 0.3 }); },
  item(it, place, g) {
    const H = { hop: [0, 0.8], duck: [1, 2.4], bar: [0.8, 0.4], wall: [0, 3.4], sweep: [0, 0.8], slam: [0, 1.4] }[it.kind];
    if (it.kind === 'block' || it.kind === 'mover') { box(place, { front: 'xx_side', top: 'xx_floor', left: 'xx_side' }, 0, 0, 0, 2, 2.4, it.len); if (it.ramp) ramp(place, 'xx_floor', 0, 0, 2); return; }
    if (!H) return; const c = front(place, 'xx_side', 0, H[0], 0, it.kind === 'sweep' ? 1 : 2, H[1]); if (it.kind === 'slam') c.act = () => { c.y = 0.7 + g.lift; }; shade(place, 0, 0, 2);
  },
};
