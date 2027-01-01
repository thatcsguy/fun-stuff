// What the player has chosen to look at: the neon color, the click effect and the title.
import { st } from './state.js';
import { setNeon } from './stage.js';

export const SHAPES = {
  petals: '<path d="M12 2c6 5 7 12 0 20C5 14 6 7 12 2Z"/>', stars: '<path d="m12 1.500 3.200 6.900 7.500.9-5.500 5.200 1.400 7.400L12 18.200l-6.600 3.700 1.400-7.400L1.300 9.300l7.500-.9Z"/>',
  coins: '<circle cx="12" cy="12" r="10.500"/><circle cx="12" cy="12" r="7.500" fill="none" stroke="#7a4a00" stroke-opacity=".6" stroke-width="1.600"/><path d="M12 16.500c-4.500-3-4.500-7-2-7 1 0 1.700.6 2 1.500.3-.9 1-1.500 2-1.500 2.500 0 2.500 4-2 7Z" fill="#7a4a00" fill-opacity=".7"/>',
  lanterns: '<path d="M8 3h8v2H8zM8 19h8v2H8zM11 21h2v3h-2zM11 0h2v3h-2z" fill="#ffe08a"/><ellipse cx="12" cy="12" rx="9" ry="7.500"/><path d="M8 5.500c-2 4-2 9 0 13M16 5.500c2 4 2 9 0 13" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.300"/>',
  keys: '<path d="M7.500 1.500a5.500 5.500 0 0 1 1.800 10.700V21l-1.800 2-1.800-2v-1.500h-3v-3h3v-4.300A5.500 5.500 0 0 1 7.500 1.500Zm0 3a2.400 2.400 0 1 0 0 4.800 2.400 2.400 0 0 0 0-4.800Z" transform="rotate(25 12 12) translate(3 0)"/>',
  crowns: '<path d="m2 7 5 4 5-8 5 8 5-4-2 12H4ZM4 20.500h16V23H4z"/>', hearts: '<path d="M12 21.500C3 14.500 2 10.500 2 8a5.200 5.200 0 0 1 10-2A5.200 5.200 0 0 1 22 8c0 2.500-1 6.500-10 13.500Z"/>',
  kisses: '<path d="M1 11c4-1 6-6 8.500-6 1 0 1.800.6 2.500 1.400C12.700 5.600 13.500 5 14.500 5 17 5 19 10 23 11c-3 1-6 .6-11 .6S4 12 1 11Zm1.500 2.200C6 14 9 13.800 12 13.800s6 .2 9.500-.6C19 17 16 20 12 20s-7-3-9.500-6.800Z"/>',
  bows: '<path d="M12 10C8 3 1 3 1.500 8S6 15 12 12c6 3 10 1 10.500-4S16 3 12 10Z"/><path d="m11 12-4 10 4-2 1 2 1-2 4 2-4-10Z"/><circle cx="12" cy="11" r="2.600" fill="#fff" fill-opacity=".6"/>',
  sparks: '<path d="M14 0 4 13h6L8 24l12-15h-7Z"/>', lips: '<path d="M0 11C5 9 7 5 9.500 5c1 0 1.800.5 2.500 1.200C12.700 5.500 13.500 5 14.500 5 17 5 19 9 24 11c-3 5-7 9-12 9S3 16 0 11Z"/><path d="M4 11.300c5 1.400 11 1.400 16 0-5-1.300-11-1.300-16 0Z" fill="#fff"/>',
  moons: '<path d="M16 1.500A11 11 0 1 0 22.500 17 9 9 0 0 1 16 1.500Z"/>', smoke: '<ellipse cx="12" cy="12" rx="9" ry="6.500" fill="none" stroke="currentColor" stroke-width="4" stroke-opacity=".75"/>',
  comets: '<path d="M22 2 9 9.500a5.500 5.500 0 1 0 5.500 5.500Z" fill-opacity=".55"/><circle cx="8.500" cy="15.500" r="4.600"/>',
  winks: '<circle cx="12" cy="12" r="10.500"/><circle cx="8" cy="9.500" r="1.700" fill="#4a2410"/><path d="M13.500 9.800q2.300-2 4.500 0M6.500 14.500q5.500 5 11 0" fill="none" stroke="#4a2410" stroke-width="1.900" stroke-linecap="round"/>',
  confetti: '<rect x="6" y="3" width="11" height="18" rx="1.500"/>',
};
export const shape = (id, color) => `<svg viewBox="0 0 24 24" aria-hidden="true" style="color:${color}" fill="currentColor">${SHAPES[id]}</svg>`;
const PARTY = ['#ff5f8f', '#ffcf4a', '#4ff5e2', '#9a7bff', '#8dff9a'];
let A = null; export const content = a => { A = a; paint(); };
// the pieces that fly out of a click: null means the usual hearts and sparkles
export function bits(i) { const c = A?.click.find(x => x.id === st.looks.on.click); return !c || c.id === 'default' ? null : shape(c.id, c.color === 'cycle' ? PARTY[i % PARTY.length] : c.color); }
// Prism goes round once a minute, and keeps still when the player asked for softer flashes
let prism = false;
export function paint() { const n = A?.neon.find(x => x.id === st.looks.on.neon); prism = n?.a === 'cycle'; if (!n || n.id === 'rose') setNeon(null); else if (prism) step(0); else setNeon(n.a, n.b); }
let t = 0, last = -1;
export function step(dt) { if (!prism) return; if (!st.calm) t += dt; const h = Math.round(t * 6) % 360; if (h === last && dt) return; last = h; setNeon(`hsl(${h},95%,62%)`, `hsl(${(h + 150) % 360},90%,66%)`); }
export const swatch = n => n.a === 'cycle' ? 'conic-gradient(#ff5f8f,#ffcf4a,#7dff8a,#4ff5e2,#7b8cff,#ff5fe0,#ff5f8f)' : `linear-gradient(135deg,${n.a} 50%,${n.b} 50%)`;
