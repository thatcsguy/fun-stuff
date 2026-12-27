// Floating combat text: DOM elements pinned to world positions, drifting up and fading. Pooled.
import * as THREE from 'three';

export function createFloaters(camera) {
  const host = document.getElementById('floaters');
  const pool = [], live = [], v = new THREE.Vector3();
  for (let i = 0; i < 48; i++) { const el = document.createElement('div'); el.className = 'floater'; el.style.display = 'none'; host.appendChild(el); pool.push(el); }

  const api = {
    spawn(pos, text, cls = '') {
      let el = pool.pop();
      if (!el) { const old = live.shift(); el = old.el; }
      el.className = 'floater ' + cls; el.textContent = text; el.style.display = 'block';
      const big = cls === 'big', life = big ? 1.8 : cls === 'crit' ? 1.0 : 0.8;
      live.push({ el, x: pos.x, y: pos.y, z: pos.z, t: 0, life, dx: (Math.random() - 0.5) * 70, rise: big ? 50 : 80 + Math.random() * 40, pop: big || cls === 'crit' });
    },
    note(pos, text) { api.spawn({ x: pos.x, y: pos.y + 2.2, z: pos.z }, text, 'note'); },
    // real dt: numbers keep moving during hit-stop
    update(dt) {
      const w = window.innerWidth, h = window.innerHeight;
      for (let i = live.length - 1; i >= 0; i--) {
        const f = live[i]; f.t += dt; const u = f.t / f.life;
        if (u >= 1) { f.el.style.display = 'none'; pool.push(f.el); live.splice(i, 1); continue; }
        v.set(f.x, f.y, f.z).project(camera);
        if (v.z > 1 || v.z < -1) { f.el.style.opacity = '0'; continue; }
        const sx = (v.x * 0.5 + 0.5) * w + f.dx * u, sy = (-v.y * 0.5 + 0.5) * h - f.rise * (1 - (1 - u) * (1 - u));
        const scale = f.pop ? 1 + 0.9 * Math.max(0, 1 - u * 7) : 1 + 0.4 * Math.max(0, 1 - u * 8);
        f.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
        f.el.style.opacity = (u < 0.6 ? 1 : 1 - (u - 0.6) / 0.4).toFixed(2);
      }
    },
    // paint one of each style once, nearly invisible, so the first real number does not stall (see hud.warm)
    warm(on) {
      if (on) { api._warm = ['', 'crit', 'big', 'hurt', 'heal', 'note'].map((cls, i) => { const el = pool.pop(); el.className = 'floater ' + cls; el.textContent = '1234'; el.style.display = 'block'; el.style.opacity = '0.02'; el.style.transform = `translate(${60 + i * 90}px, 200px) scale(1.5)`; return el; }); }
      else if (api._warm) { for (const el of api._warm) { el.style.display = 'none'; pool.push(el); } api._warm = null; }
    },
    clear() { for (const f of live) { f.el.style.display = 'none'; pool.push(f.el); } live.length = 0; },
    get count() { return live.length; },
  };
  return api;
}
