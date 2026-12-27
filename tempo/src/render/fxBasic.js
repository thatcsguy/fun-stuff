// Plain mesh effects: slash arcs, impact flashes, ground rings, dash ghosts. Pooled meshes, no particles.
// These were the greybox stand-ins. fx.js now uses the VFX library (src/vfx) and falls back to these only if that library fails to load.
import * as THREE from 'three';

const additive = (color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });

function arcGeometry(arc = 2.7, n = 28, r0 = 0.5) {
  // a ring sector lying flat, centred on +Z, brightest at its leading end
  const pos = [], col = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n, a = -arc / 2 + arc * f, s = Math.sin(a), c = Math.cos(a), inner = r0 + 0.25 * (1 - f);
    pos.push(s * inner, 0, c * inner, s, 0, c);
    const head = Math.pow(f, 1.6), tail = Math.sin(f * Math.PI) * 0.25;
    col.push(head * 0.25, head * 0.25, head * 0.25, head + tail, head + tail, head + tail);
    if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return g;
}

export function createBasicFx(scene) {
  const group = new THREE.Group(); group.name = 'fx(stand-in)'; scene.add(group);
  const live = [];
  const pool = (n, make) => { const items = []; for (let i = 0; i < n; i++) { const m = make(); m.visible = false; m.frustumCulled = false; group.add(m); items.push(m); } let k = 0; return () => { const m = items[k]; k = (k + 1) % n; return m; }; };

  const arcGeo = arcGeometry();
  const nextArc = pool(10, () => { const mat = additive(0xffffff); mat.vertexColors = true; return new THREE.Mesh(arcGeo, mat); });
  const ringGeo = new THREE.RingGeometry(0.82, 1, 56); ringGeo.rotateX(-Math.PI / 2);
  const nextRing = pool(16, () => new THREE.Mesh(ringGeo, additive(0xffffff)));
  const ballGeo = new THREE.SphereGeometry(1, 16, 10);
  const nextBall = pool(12, () => new THREE.Mesh(ballGeo, additive(0xffffff)));
  const streakGeo = new THREE.BoxGeometry(1, 0.035, 0.035);
  const nextStreak = pool(24, () => new THREE.Mesh(streakGeo, additive(0xffffff)));
  const ghostGeo = new THREE.CapsuleGeometry(0.3, 1.0, 4, 10);
  const nextGhost = pool(10, () => new THREE.Mesh(ghostGeo, additive(0xffffff)));
  const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true);
  const nextBeam = pool(6, () => new THREE.Mesh(beamGeo, additive(0xffffff)));

  const start = (mesh, life, color, opacity, tick) => {
    mesh.visible = true; mesh.material.color.copy(color); mesh.material.opacity = opacity;
    const e = { mesh, life, t: 0, opacity, tick }; const i = live.findIndex((x) => x.mesh === mesh); if (i >= 0) live.splice(i, 1); live.push(e); tick(e, 0); return e;
  };

  const fx = {
    group,
    // A blade arc. yaw = facing, tilt = roll of the swing plane around the facing axis (0 flat, pi/2 vertical), dir = +1 right-to-left
    slash({ x, y = 1.15, z, yaw, tilt = 0, dir = 1, radius = 2.9, color = new THREE.Color(0.6, 1.7, 2.6), life = 0.2, forward = 0.2 }) {
      const m = nextArc();
      m.position.set(x + Math.sin(yaw) * forward, y, z + Math.cos(yaw) * forward); m.rotation.set(0, yaw, tilt, 'YXZ');
      start(m, life, color, 1, (e, u) => { const s = radius * (0.9 + 0.22 * u); m.scale.set(-dir * s, s, s); m.material.opacity = (1 - u) * (1 - u); });
    },
    // A flat ring growing on the floor.
    ring({ x, y = 0.06, z, from = 0.5, to = 6, life = 0.4, color = new THREE.Color(2.5, 1.2, 0.4), opacity = 0.9 }) {
      const m = nextRing(); m.position.set(x, y, z); m.rotation.set(0, 0, 0);
      start(m, life, color, opacity, (e, u) => { const s = from + (to - from) * (1 - Math.pow(1 - u, 3)); m.scale.set(s, 1, s); m.material.opacity = opacity * (1 - u); });
    },
    // A flash where a hit lands: a ball, and a few streaks flying out.
    impact({ x, y, z, size = 1, color = new THREE.Color(1.2, 2.2, 3.0), streaks = 5 }) {
      const b = nextBall(); b.position.set(x, y, z);
      start(b, 0.14, color, 0.9, (e, u) => { const s = size * (0.25 + 0.75 * u); b.scale.setScalar(s); b.material.opacity = 0.9 * (1 - u); });
      for (let i = 0; i < streaks; i++) {
        const s = nextStreak(); s.position.set(x, y, z); s.rotation.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
        const len = size * (1.5 + Math.random() * 2.5);
        start(s, 0.16 + Math.random() * 0.1, color, 1, (e, u) => { s.scale.set(len * (0.2 + u), 1 + size, 1 + size); s.material.opacity = 1 - u; });
      }
    },
    // An afterimage of the character.
    ghost({ x, y, z, yaw, lean = 0.6, color = new THREE.Color(0.25, 0.8, 1.3), life = 0.28 }) {
      const m = nextGhost(); m.position.set(x, y + 0.9, z); m.rotation.set(lean, yaw, 0, 'YXZ');
      start(m, life, color, 0.2, (e, u) => { m.scale.set(0.75 - u * 0.3, 1, 0.75 + u * 0.9); m.material.opacity = 0.2 * (1 - u); });
    },
    // A vertical pillar of light (tower impacts, counters, the Last Light strike).
    pillar({ x, z, radius = 2, height = 30, color = new THREE.Color(2.4, 1.4, 0.6), life = 0.5 }) {
      const m = nextBeam(); m.position.set(x, height / 2, z); m.rotation.set(0, 0, 0);
      start(m, life, color, 0.3, (e, u) => { const r = radius * (1 - u * 0.7); m.scale.set(r, height, r); m.material.opacity = 0.3 * (1 - u) * (1 - u); });
    },
    // A straight line of light between two points (the Last Light cut).
    line({ a, b, width = 0.4, color = new THREE.Color(3, 4, 5), life = 0.5 }) {
      const m = nextBeam(); m.position.copy(a).add(b).multiplyScalar(0.5);
      const d = new THREE.Vector3().subVectors(b, a), len = d.length(); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      start(m, life, color, 1, (e, u) => { const r = width * (1 - u); m.scale.set(r, len, r); m.material.opacity = 1 - u * u; });
    },
    // Draw every pooled mesh once, out of sight, so its shaders are built before the first hit rather than during it.
    warm(on) {
      for (const m of group.children) {
        if (on) { m.userData.warm = true; m.visible = true; m.material.opacity = 0.01; m.position.set(0, -40, 0); m.scale.setScalar(1); }
        else if (m.userData.warm) { m.userData.warm = false; if (!live.some((e) => e.mesh === m)) m.visible = false; }
      }
    },
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        const e = live[i]; e.t += dt; const u = e.t / e.life;
        if (u >= 1) { e.mesh.visible = false; live.splice(i, 1); continue; }
        e.tick(e, u);
      }
    },
    clear() { for (const e of live) e.mesh.visible = false; live.length = 0; },
    get count() { return live.length; },
  };
  return fx;
}
