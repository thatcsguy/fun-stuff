// Boss attack shapes: the floor telegraph, the moment of the hit, and what stays behind (pillars).
// Each hazard is built from a pattern in patterns.js. Timing and hit tests live here. The pictures come from world.fx
// (the VFX library); where fx returns null because the library is missing, a plain flat-mesh telegraph is drawn instead.
import * as THREE from 'three';
import { CFG } from '../core/config.js';
import { bus } from '../core/bus.js';
import { wrapAngle } from '../render/camera.js';
import { COL } from '../render/fx.js';
import { createDropMarks } from '../render/dropMark.js';

const WARN = new THREE.Color(1.0, 0.2, 0.04), WARN_EDGE = new THREE.Color(3.4, 1.15, 0.3), COUNTER = new THREE.Color(0.1, 0.38, 1.25), COUNTER_EDGE = new THREE.Color(0.6, 1.8, 5.0), HOT = new THREE.Color(3.2, 1.6, 0.6);
const CHECK = new THREE.Color(0.5, 0.2, 1.1), CHECK_EDGE = new THREE.Color(2.2, 1.1, 4.5);

const flat = (color, opacity, order = 1) => { const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.FrontSide, fog: false }); m.userData.order = order; return m; };
const glow = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });

// unit shapes lying on the floor, facing up
const G = {
  disc: new THREE.CircleGeometry(1, 56).rotateX(-Math.PI / 2),
  edge: new THREE.RingGeometry(0.965, 1, 72).rotateX(-Math.PI / 2),
  rect: new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0).rotateX(-Math.PI / 2),          // starts at the origin, runs along +X
  box: new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0, 0),
  wall: new THREE.CylinderGeometry(1, 1, 1, 96, 1, true).translate(0, 0.5, 0),
  tower: new THREE.CylinderGeometry(1, 1.08, 1, 6).translate(0, 0.5, 0),
  band: new THREE.CylinderGeometry(1.03, 1.03, 0.03, 6, 1, true),
  cones: new Map(),
};
const coneGeo = (angle) => { const k = angle.toFixed(3); if (!G.cones.has(k)) G.cones.set(k, { fill: new THREE.CircleGeometry(1, 48, -angle / 2, angle).rotateX(-Math.PI / 2), edge: new THREE.RingGeometry(0.985, 1, 48, 1, -angle / 2, angle).rotateX(-Math.PI / 2) }); return G.cones.get(k); };
const towerMat = new THREE.MeshStandardMaterial({ color: 0x23262f, roughness: 0.6, metalness: 0.5 });
const towerBandMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.9, 0.25) });
const PATTERN_CONE = (110 * Math.PI) / 180;

export function createHazards(world) {
  const { scene, fx } = world;
  const group = new THREE.Group(); group.name = 'hazards'; scene.add(group);
  const live = [], drops = createDropMarks(scene);
  const pillars = []; // { x, z, r, h, mesh, sink, held }   sink: s since it began to go. held: the boss has it in hand
  world.pillars = pillars;

  const mesh = (geo, mat, y, order) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.renderOrder = order; m.frustumCulled = false; group.add(m); return m; };
  // done with a hazard: its meshes go, and any effect still running is told to stop (a no-op for ones that have finished)
  const kill = (h) => {
    for (const m of h.meshes) { group.remove(m); m.material.dispose(); } h.meshes.length = 0;
    for (const f of h.fxs) { if (f.cancel) f.cancel(); else if (f.stop) f.stop(); } h.fxs.length = 0;
    h.done = true;
  };
  const yawOf = (dx, dz) => Math.atan2(dx, dz);
  const playerXZ = () => world.player.pos;

  // Give the hit to the player. Returns 'hit' | 'dodged' | 'immune' | 'miss'.
  const strike = (h, inside) => {
    if (!inside) return 'miss';
    return world.player.receive({ damage: h.def.damage, source: h.id, name: h.def.name });
  };

  // ---------- circle, cone, rect: warn, then one hit
  function staticShape(h, s) {
    const counter = !!h.def.counterable, check = !!h.def.check;
    const tg = fx.telegraph({ shape: s.type, x: h.x, z: h.z, yaw: h.yaw, radius: s.type === 'cone' ? s.range : s.radius, angle: s.angle, length: s.length, width: s.width, warn: h.telegraph, counter, color: check ? COL.check : undefined, intensity: s.burst ? 0.3 : 1 });
    if (tg) h.fxs.push(tg);
    if (s.type === 'circle' && s.at === 'player') { const sky = fx.skyStrike({ x: h.x, z: h.z, radius: s.radius, delay: h.telegraph }); if (sky) { h.fxs.push(sky); h.sky = true; } }
    const plain = tg ? null : plainStatic(h, s, counter ? COUNTER : check ? CHECK : WARN, counter ? COUNTER_EDGE : check ? CHECK_EDGE : WARN_EDGE);

    h.contains = (p) => {
      const dx = p.x - h.x, dz = p.z - h.z, pad = CFG.player.radius * 0.5;
      if (s.type === 'circle') return dx * dx + dz * dz <= (s.radius + pad) ** 2;
      if (s.type === 'cone') return dx * dx + dz * dz <= (s.range + pad) ** 2 && (Math.abs(wrapAngle(yawOf(dx, dz) - h.yaw)) <= s.angle / 2 || dx * dx + dz * dz < 1);
      const along = dx * Math.sin(h.yaw) + dz * Math.cos(h.yaw), across = dx * Math.cos(h.yaw) - dz * Math.sin(h.yaw);
      return along >= -pad && along <= s.length + pad && Math.abs(across) <= s.width / 2 + pad;
    };
    h.update = () => {
      if (!h.fired) {
        if (plain) plain.warn(Math.min(1, h.t / h.telegraph));
        if (h.t < h.telegraph) return;
        h.fired = true; h.result = strike(h, h.contains(playerXZ()));
        bus.emit('boss:fire', { id: h.id, shape: s.type, x: h.x, z: h.z, yaw: h.yaw, result: h.result });
        if (plain) plain.fire();
        if (s.burst) { fx.burst({ x: h.x, z: h.z, radius: s.radius }); world.cam.shake(1); }
        else if (s.type === 'circle') { fx.circleFire({ x: h.x, z: h.z, radius: s.radius, sky: h.sky }); world.cam.shake(0.25); }
        else if (s.type === 'cone') { fx.coneFire({ x: h.x, z: h.z, yaw: h.yaw, range: s.range, angle: s.angle }); world.cam.shake(0.45); }
        else { fx.rectFire({ x: h.x, z: h.z, yaw: h.yaw, length: s.length, width: s.width }); world.cam.shake(0.6); }
      } else {
        const a = 1 - (h.t - h.telegraph) / 0.28;
        if (a <= 0) return kill(h);
        if (plain) plain.fade(a);
      }
    };
  }

  // the plain telegraph: a faint base, a fill that grows to the full shape as the hit approaches, a bright outline
  function plainStatic(h, s, base, edgeC) {
    let fillGeo, edgeGeo = null, sx, sz;
    if (s.type === 'circle') { fillGeo = G.disc; edgeGeo = G.edge; sx = sz = s.radius; }
    else if (s.type === 'cone') { const g = coneGeo(s.angle); fillGeo = g.fill; edgeGeo = g.edge; sx = sz = s.range; }
    else { fillGeo = G.rect; sx = s.length; sz = s.width; }
    const dim = s.burst ? 0.45 : 1;
    const rotY = s.type === 'circle' ? 0 : h.yaw - Math.PI / 2;
    const baseM = mesh(fillGeo, flat(base, 0.16 * dim), 0.03, 2), fillM = mesh(fillGeo, flat(base, 0.3 * dim), 0.04, 3);
    h.meshes.push(baseM, fillM);
    for (const m of [baseM, fillM]) { m.position.x = h.x; m.position.z = h.z; m.rotation.y = rotY; m.scale.set(sx, 1, sz); }
    if (edgeGeo) { const edgeM = mesh(edgeGeo, flat(edgeC, 0.9), 0.05, 4); edgeM.position.x = h.x; edgeM.position.z = h.z; edgeM.rotation.y = rotY; edgeM.scale.set(sx, 1, sz); h.meshes.push(edgeM); }
    else { // rect outline: four thin strips
      const strip = (ox, oz, lx, lz) => { const m = mesh(G.rect, flat(edgeC, 0.9), 0.05, 4); const c = Math.sin(h.yaw), d = Math.cos(h.yaw); m.position.x = h.x + c * ox - d * oz; m.position.z = h.z + d * ox + c * oz; m.rotation.y = rotY; m.scale.set(lx, 1, lz); h.meshes.push(m); };
      strip(0, s.width / 2, s.length, 0.12); strip(0, -s.width / 2, s.length, 0.12); strip(s.length - 0.06, 0, 0.12, s.width); strip(0, 0, 0.12, s.width);
    }
    return {
      warn(u) {
        const f = s.type === 'rect' ? u : Math.sqrt(u);
        if (s.type === 'rect') fillM.scale.set(sx * f, 1, sz); else fillM.scale.set(sx * f, 1, sz * f);
        fillM.material.opacity = (0.2 + 0.28 * u) * dim; baseM.material.opacity = (0.13 + 0.04 * Math.sin(h.t * 14)) * dim;
      },
      fire() { for (const m of h.meshes) { m.material.color.copy(HOT); m.material.blending = THREE.AdditiveBlending; m.material.opacity = 0.8; } fillM.scale.set(sx, 1, sz); },
      fade(a) { for (const m of h.meshes) m.material.opacity = 0.95 * a * a; },
    };
  }

  // ---------- ring: a wall of force rolling outward. Dash through it: the first touch decides, so a dodge that meets it is past it.
  // The low wall and the band on the floor are the truth of where it hurts: they move exactly as the hit test does.
  function ring(h, s) {
    const r0 = h.from || CFG.boss.radius + 0.5;      // from: where a tower's ring begins. It has no warning of its own: the tower's landing is that
    const wall = mesh(G.wall, glow(WARN_EDGE, 0.0), 0, 5), floorBand = mesh(G.edge, flat(WARN_EDGE, 0.0), 0.035, 2);
    const tg = !h.telegraph ? null : fx.telegraph({ shape: s.ahead ? 'circle' : 'ring', x: h.x, z: h.z, radius: r0 + 0.9, inner: r0 - 0.4, warn: h.telegraph });
    const warn = tg || !h.telegraph ? null : mesh(G.edge, flat(WARN_EDGE, 0.9), 0.05, 4);
    h.meshes.push(wall, floorBand); if (warn) h.meshes.push(warn); if (tg) h.fxs.push(tg);
    for (const m of h.meshes) { m.position.x = h.x; m.position.z = h.z; }
    h.radius = r0;
    // He is dashing out from under the hammer as it lands. Every way out leads away from the ring, which would catch him after the dash: the blow counts as dodged.
    const out = () => { const p = world.player, q = p.dodge.from; return p.t < p.dodge.iframeUntil && Math.hypot(q.x - h.x, q.z - h.z) < r0 + 0.9; };
    h.update = () => {
      if (h.t < h.telegraph) {
        const u = h.t / h.telegraph, pulse = 1 + 0.25 * Math.sin(h.t * 22) * (1 - u);
        if (warn) { warn.scale.set(r0 * pulse, 1, r0 * pulse); warn.material.opacity = 0.4 + 0.6 * u; }
        wall.scale.set(r0, 0.05 + u * 0.4, r0); wall.material.opacity = 0.5 * u; floorBand.visible = false;
        return;
      }
      const first = !h.fired;      // the frame of the blow: whoever stands under the hammer is hit as well
      if (!h.fired) { h.fired = true; if (warn) warn.visible = false; floorBand.visible = true; world.cam.shake(0.4); fx.ringLaunch({ x: h.x, z: h.z, radius: h.telegraph ? r0 + 0.9 : 0 }); bus.emit('boss:fire', { id: h.id, shape: 'ring', x: h.x, z: h.z }); }
      const R = r0 + s.speed * (h.t - h.telegraph);
      fx.ringFront({ x: h.x, z: h.z, r0: h.radius, r1: R, speed: s.speed }); h.radius = R;
      const fade = Math.min(1, (s.maxRadius - R) / 4);
      wall.scale.set(R, 0.75, R); wall.material.opacity = 0.45 * fade;
      floorBand.scale.set(R + s.width / 2, 1, R + s.width / 2); floorBand.material.opacity = 0.8 * fade; floorBand.material.color.copy(WARN_EDGE);
      if (!h.spent) {
        const p = world.player.pos, d = Math.hypot(p.x - h.x, p.z - h.z);
        if (Math.abs(d - R) < s.width / 2 + 0.25 || (first && s.ahead && (d < R || out()))) { const r = world.player.receive({ damage: h.def.damage, source: h.id, name: h.def.name }); if (r !== 'immune') { h.spent = true; h.result = r; } }
        else if (R > d + s.width && !h.result) { h.result = 'miss'; h.spent = true; }
      }
      if (R >= s.maxRadius) kill(h);
    };
  }

  // ---------- beam: lasers from the boss's sides, a bar that spins round the arena with him. Towers block it.
  // Is p behind a tower, as seen from (x, z)? Exactly what the pillar hides from there, no more: what one sees is what protects.
  const lee = (x, z, p) => { const dx = p.x - x, dz = p.z - z, far = Math.hypot(dx, dz) || 1; return pillars.some((q) => { if (q.sink) return false; const qx = q.x - x, qz = q.z - z, on = (qx * dx + qz * dz) / far; return on > 0 && on < far && Math.abs(qx * dz - qz * dx) / far < q.r; }); };

  function beam(h, s) {
    const dir = h.dir, a0 = h.yaw, reach = Math.min(s.range, CFG.arena.radius - 0.8), arms = [];
    // The beams themselves run low, from the boss's base out to the floor at the far end, so their light sits where it hurts
    const ends = (b, a, len) => { const sn = Math.sin(a), cs = Math.cos(a); world.boss.beamOrigin(a, b.from); b.to.set(h.x + sn * Math.min(len, reach), 0.22, h.z + cs * Math.min(len, reach)); };
    const place = (m, a, len, wid, hgt = 1) => { m.rotation.y = a - Math.PI / 2; m.scale.set(len, hgt, wid); }, add = (geo, mat, y, order) => { const m = mesh(geo, mat, y, order); m.position.x = h.x; m.position.z = h.z; h.meshes.push(m); return m; };
    for (let k = 0; k < s.beams; k++) {
      const off = k * 2 * Math.PI / s.beams, b = { off, from: new THREE.Vector3(), to: new THREE.Vector3(), nextHit: 0, near: false }; arms.push(b); ends(b, a0 + off, s.range);
      const tg = fx.telegraph({ shape: 'rect', x: h.x, z: h.z, yaw: a0 + off, length: reach, width: s.width, warn: h.telegraph }); if (tg) h.fxs.push(tg);
      b.warn = tg ? null : add(G.rect, flat(WARN, 0.18), 0.03, 2); b.fill = tg ? null : add(G.rect, flat(WARN, 0.3), 0.04, 3);
      b.laser = fx.laser({ from: b.from, to: b.to, width: s.width * 0.42, charge: h.telegraph }); if (b.laser) h.fxs.push(b.laser);
      b.core = b.laser ? null : add(G.box, glow(new THREE.Color(2.6, 1.3, 0.55), 0), s.height, 6); b.halo = b.laser ? null : add(G.box, glow(new THREE.Color(1.0, 0.2, 0.05), 0), s.height, 5);
      b.scorch = add(G.rect, flat(WARN_EDGE, 0), 0.045, 3); b.scorch.visible = false;
      b.ahead = add(G.rect, flat(WARN, 0.1), 0.03, 2);      // which way it will turn: a second, fainter line 12 degrees ahead
    }
    // the floor at his feet burns too: there one could run round with the bar and never be touched
    const hubTg = s.hub ? fx.telegraph({ shape: 'circle', x: h.x, z: h.z, radius: s.hub, warn: h.telegraph }) : null; if (hubTg) h.fxs.push(hubTg);
    const hub = s.hub ? add(G.disc, flat(WARN, 0), 0.04, 3) : null, rim = s.hub ? add(G.edge, flat(WARN_EDGE, 0), 0.05, 4) : null; for (const m of [hub, rim]) if (m) m.scale.set(s.hub, 1, s.hub); let hubHit = 0;
    h.angle = a0; h.length = s.range; h.passes = 0; const rate = s.sweep / (s.duration - 0.25);
    h.update = (dt) => {
      if (h.t < h.telegraph) {
        const u = h.t / h.telegraph;
        for (const b of arms) {
          const a = a0 + b.off; if (b.warn) { place(b.warn, a, s.range, s.width); place(b.fill, a, s.range * u, s.width); b.fill.material.opacity = 0.2 + 0.35 * u; }
          place(b.ahead, a + dir * 0.22, s.range, s.width * 0.5); b.ahead.material.opacity = 0.06 + 0.1 * Math.abs(Math.sin(h.t * 9));
          if (b.core) { place(b.core, a, s.range, 0.08 + 0.1 * u, 0.08); b.core.material.opacity = 0.5 * u; b.halo.visible = false; }
          if (b.laser) b.laser.set(b.from, b.to);
        }
        return;
      }
      const ta = h.t - h.telegraph, end = Math.min(1, (s.duration - ta) / 0.3), p = world.player.pos, dx = p.x - h.x, dz = p.z - h.z, covered = lee(h.x, h.z, p);
      if (!h.fired) { h.fired = true; for (const b of arms) { if (b.warn) b.warn.visible = b.fill.visible = false; b.ahead.visible = false; b.scorch.visible = true; if (b.halo) b.halo.visible = true; } world.cam.shake(0.5); bus.emit('boss:fire', { id: h.id, shape: 'beam', x: h.x, z: h.z, yaw: a0 }); }
      const hurt = () => { const r = world.player.receive({ damage: h.def.damage, source: h.id, name: h.def.name }); if (r !== 'immune') h.result = r; return r !== 'immune'; };
      // ease in over the first 0.5 s, then constant angular speed
      h.angle = a0 + dir * Math.min(ta < 0.5 ? rate * ta * ta : rate * (ta - 0.25), s.sweep);
      for (const b of arms) {
        const a = h.angle + b.off, sn = Math.sin(a), cs = Math.cos(a), along = dx * sn + dz * cs, across = dx * cs - dz * sn;
        // it breaks on a tower
        let len = s.range; for (const q of pillars) { if (q.sink) continue; const qx = q.x - h.x, qz = q.z - h.z, on = qx * sn + qz * cs, off = Math.abs(qx * cs - qz * sn); if (on > 0 && off < q.r) len = Math.min(len, on - Math.sqrt(q.r * q.r - off * off)); }
        if (b.off === 0) h.length = len;
        const flick = 1 + 0.12 * Math.sin(h.t * 60 + b.off); ends(b, a, len);
        if (b.laser) b.laser.set(b.from, b.to);
        else {
          place(b.core, a, len, s.width * 0.28 * flick * end, 0.75 * flick * end); b.core.material.opacity = 1; place(b.halo, a, len, s.width * 0.6 * end, 1.1 * end); b.halo.material.opacity = 0.2;
          if (len < s.range - 0.5 && Math.random() < dt * 30) fx.impact({ x: h.x + sn * len, y: s.height, z: h.z + cs * len, size: 0.8, color: HOT, streaks: 3 });
        }
        place(b.scorch, a, len, s.width * 0.9); b.scorch.material.opacity = (b.laser ? 0.22 : 0.55) * end;
        const soon = Math.abs(wrapAngle(yawOf(dx, dz) - a - dir * rate * 0.3)) < 0.12; if (soon && !b.near) h.passes++; b.near = soon;      // about to reach him: for the sound
        if (h.t >= b.nextHit && !covered && along > CFG.boss.radius * 0.5 && along < reach + 0.6 && Math.abs(across) < s.width / 2 + 0.2 && hurt()) b.nextHit = h.t + 1.0;      // one hit, or one dodge, for each pass of each beam
      }
      if (hub) { hub.material.opacity = (0.34 + 0.08 * Math.sin(h.t * 23)) * end; rim.material.opacity = 0.9 * end; if (h.t >= hubHit && Math.hypot(dx, dz) < s.hub && hurt()) hubHit = h.t + 1.0; }
      world.cam.shake(dt * 0.9);
      if (ta >= s.duration) kill(h);
    };
  }

  // ---------- room: nothing on the floor (the boss's own light is the warning), then a blow that reaches everyone and that nothing avoids
  function room(h) {
    h.update = () => {
      if (h.t < h.telegraph) return;
      h.fired = true; h.result = world.player.receive({ damage: h.def.share * world.player.maxHp, source: h.id, name: h.def.name, unavoidable: true });
      bus.emit('boss:fire', { id: h.id, shape: 'room', x: h.x, z: h.z, result: h.result }); fx.roomPulse({ x: h.x, z: h.z, radius: CFG.arena.radius + 1 }); if (h.shape.doom) { fx.bigImpact({ x: h.x, z: h.z, radius: 9, color: COL.hot }); world.hud.flash(0.7); } world.cam.shake(1); kill(h);
    };
  }

  const sinkPillar = (p) => { p.sink = 0.0001; world.boss.view.event('sink', { x: p.x, z: p.z }); };
  // ---------- a tower: a shadow on the floor, then the tower lands on it, sends out a ring and stays as a pillar. One hazard for each tower of a cast
  function towers(h, s) {
    const own = world.boss.view.towers || null, pr = CFG.tower.radius, ph = own ? own.height : s.height, most = own ? Math.min(own.max, s.maxStanding) : s.maxStanding;   // own: the boss's picture draws the towers
    if (own) { const st = pillars.filter((p) => !p.sink); for (let i = 0; !h.nth && i < st.length + h.plan.length - most; i++) sinkPillar(st[i]); }   // it has only so many: with the first of a cast, the oldest go to make room for all of it
    const parts = h.spots.map((spot) => {
      const shadow = mesh(G.disc, flat(new THREE.Color(0, 0, 0), 0.0), 0.025, 2); h.meshes.push(shadow);
      const tg = fx.telegraph({ shape: 'circle', x: spot.x, z: spot.z, radius: pr, warn: h.telegraph });
      if (tg) h.fxs.push(tg);
      const mark = drops.take(spot.x, spot.z); if (mark) h.fxs.push(mark);      // the ring that closes in on it from afar
      const fill = tg ? null : mesh(G.disc, flat(WARN, 0.3), 0.04, 3), edge = tg ? null : mesh(G.edge, flat(WARN_EDGE, 0.9), 0.05, 4);
      for (const m of [shadow, fill, edge]) if (m) { m.position.x = spot.x; m.position.z = spot.z; m.scale.set(pr, 1, pr); if (m !== shadow) h.meshes.push(m); }
      if (own) return { spot, shadow, fill, edge, mark, tower: null };
      const tower = new THREE.Mesh(G.tower, towerMat); tower.castShadow = true; tower.receiveShadow = true; tower.scale.set(pr, s.height, pr); tower.position.set(spot.x, 90, spot.z); tower.rotation.y = Math.random() * 3; group.add(tower);
      const band1 = new THREE.Mesh(G.band, towerBandMat), band2 = new THREE.Mesh(G.band, towerBandMat); band1.position.y = 0.25; band2.position.y = 0.8; tower.add(band1, band2);
      return { spot, shadow, fill, edge, mark, tower };
    });
    h.update = () => {
      const u = Math.min(1, h.t / h.telegraph);
      if (!h.fired) {
        for (const p of parts) {
          if (p.mark) { if (world.player.state === 'dead') p.mark.cancel(); else p.mark.set(h.t, h.telegraph); }      // it is for him to dodge by: nothing for the dead
          if (p.fill) { p.fill.scale.set(pr * Math.sqrt(u), 1, pr * Math.sqrt(u)); p.fill.material.opacity = 0.2 + 0.35 * u; }
          p.shadow.material.opacity = 0.75 * u;
          p.shadow.scale.set(pr * (2.2 - 1.2 * u), 1, pr * (2.2 - 1.2 * u));
          if (p.tower) p.tower.position.y = 85 * (1 - u * u);
        }
        if (h.t >= h.telegraph) {
          h.fired = true; let res = 'miss';
          for (const p of parts) {
            if (p.tower) p.tower.position.y = 0; if (p.mark) p.mark.cancel();
            const pl = world.player.pos, d = Math.hypot(pl.x - p.spot.x, pl.z - p.spot.z);
            const r = strike(h, d <= pr + CFG.player.radius * 0.5); if (r !== 'miss') res = r;
            pillars.push({ x: p.spot.x, z: p.spot.z, r: pr, h: ph, mesh: p.tower, sink: 0 });
            fx.towerLand({ x: p.spot.x, z: p.spot.z, radius: pr });
            bus.emit('tower:land', { x: p.spot.x, z: p.spot.z, radius: pr, height: ph });
            world.cam.shake(Math.max(0.25, 0.9 - d * 0.03));
            if (s.ring) { const o = { id: h.id, def: { name: h.def.name, damage: s.ring.damage }, shape: { type: 'ring', ...s.ring }, from: pr + 0.5, t: 0, telegraph: 0, meshes: [], fxs: [], done: false, fired: false, result: '', x: p.spot.x, z: p.spot.z, yaw: 0 }; ring(o, o.shape); live.push(o); o.update(0); }
          }
          h.result = res;
          bus.emit('boss:fire', { id: h.id, shape: 'towers', result: res });
          const standing = pillars.filter((p) => !p.sink); // the oldest pillars sink away so the floor never fills up
          for (let i = 0; i < standing.length - most; i++) sinkPillar(standing[i]);
          for (const p of parts) { p.shadow.visible = false; for (const m of [p.fill, p.edge]) if (m) { m.material.color.copy(HOT); m.material.blending = THREE.AdditiveBlending; } }
        }
      } else {
        const a = 1 - (h.t - h.telegraph) / 0.3;
        if (a <= 0) return kill(h);
        for (const p of parts) for (const m of [p.fill, p.edge]) if (m) m.material.opacity = 0.9 * a * a;
      }
    };
    h.cancel = () => { for (const p of parts) if (!h.fired && p.tower) group.remove(p.tower); };
  }

  // Where the n towers of a cast fall, in the order they land: anywhere in a band round the middle of the arena, but all round it (patterns.js: apart, spread), with those that still stand.
  // Where standing towers leave no room for that the angles are asked for less and less strictly.
  function towerSpots(def, n) {
    const s = def.shape, full = Math.PI * 2, old = pillars.filter((q) => !q.sink), was = old.map((q) => Math.atan2(q.x, q.z)), need = (s.spread[old.length + n] ?? 0) / 360 * full;
    for (let k = 0; ; k++) {
      const ease = k < 3000 ? 1 : Math.max(0, 1 - (k - 3000) / 3000), at = Array.from({ length: n }, () => Math.random() * full), all = [...was, ...at].map((q) => (q + full) % full).sort((p, q) => p - q);
      const gaps = all.map((q, i) => (i ? q - all[i - 1] : q - all[all.length - 1] + full)); if (all.length > 1 && (Math.min(...gaps) < s.apart / 360 * full * ease || full - Math.max(...gaps) < need * ease)) continue;
      const spots = at.map((q) => { const r = Math.sqrt(s.near ** 2 + Math.random() * (s.far ** 2 - s.near ** 2)); return { x: Math.sin(q) * r, z: Math.cos(q) * r }; });
      if (old.length && k < 6500 && spots.some((p) => old.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < CFG.tower.radius * 3))) continue; return spots;
    }
  }

  // One mesh of every shape and material variant, drawn out of sight at start-up and then kept (hidden), so the first telegraph
  // of a fight does not stall on building shaders. Measured before this: 200 ms on the first telegraph and again when it fired.
  let warmGroup = null;
  const warm = (on) => {
    drops.warm(on);
    if (!on) { if (warmGroup) warmGroup.visible = false; return; }
    if (warmGroup) { warmGroup.visible = true; return; }
    warmGroup = new THREE.Group(); warmGroup.position.y = -40; group.add(warmGroup);
    const cone = coneGeo(PATTERN_CONE);
    for (const geo of [G.disc, G.edge, G.rect, G.box, G.wall, cone.fill, cone.edge]) {
      const a = flat(WARN, 0.01), b = flat(WARN, 0.01), c = glow(WARN, 0.01); b.blending = THREE.AdditiveBlending;
      for (const mat of [a, b, c]) { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 2; warmGroup.add(m); }
    }
    const tower = new THREE.Mesh(G.tower, towerMat); tower.castShadow = true; tower.receiveShadow = true; tower.frustumCulled = false; tower.add(new THREE.Mesh(G.band, towerBandMat)); warmGroup.add(tower);
  };

  const api = {
    live, pillars, group, warm, drops, towerSpots, sink: sinkPillar,
    /** The towers that stand. */
    standing: () => pillars.filter((p) => !p.sink && !p.held),
    /** All towers go at once, also one the boss holds. Returns where they stood. */
    shatter() { const all = pillars.filter((p) => !p.sink); for (const p of all) sinkPillar(p); return all.map((p) => ({ x: p.x, z: p.z })); },
    // Start one cast of a pattern. origin = where the boss stands, yaw = where it faces.
    // plan, nth: for towers, the spots of the whole cast and which of them this one is.
    spawn(def, id, origin, yaw, plan, nth = 0) {
      const s = def.shape;
      const h = { id, def, shape: s, t: 0, telegraph: def.telegraph, meshes: [], fxs: [], done: false, fired: false, result: '', x: origin.x, z: origin.z, yaw };
      if (s.type === 'circle') { if (s.at === 'player') { h.x = world.player.pos.x; h.z = world.player.pos.z; } staticShape(h, s); }
      else if (s.type === 'cone' || s.type === 'rect') staticShape(h, s);
      else if (s.type === 'ring') { if (s.ahead) { h.x += Math.sin(yaw) * s.ahead; h.z += Math.cos(yaw) * s.ahead; } ring(h, s); }      // ahead: where the boss strikes the floor
      else if (s.type === 'room') room(h);
      else if (s.type === 'beam') { h.dir = Math.random() < 0.5 ? -1 : 1; const p = world.player.pos; h.yaw = wrapAngle(yawOf(p.x - h.x, p.z - h.z) + Math.PI / 2); beam(h, s); }
      else if (s.type === 'towers') { h.plan = plan || api.towerSpots(def, 1); h.nth = nth; h.spots = [h.plan[nth]]; h.x = h.spots[0].x; h.z = h.spots[0].z; towers(h, s); }
      else throw new Error(`unknown hazard shape "${s.type}"`);
      live.push(h); h.update(0);
      bus.emit('boss:telegraph', { id, name: def.name, shape: s.type, x: h.x, z: h.z, yaw: h.yaw, telegraph: def.telegraph, counterable: !!def.counterable, spots: h.spots });
      return h;
    },
    // Remove a hazard before it fires (the boss was countered or stunned).
    cancel(h) { if (h.done) return; if (h.cancel) h.cancel(); kill(h); const i = live.indexOf(h); if (i >= 0) live.splice(i, 1); },
    cancelPending() { for (const h of [...live]) if (!h.fired || h.shape.type === 'beam') api.cancel(h); },
    // everything in flight goes, fired or not; standing pillars stay
    cancelAll() { for (const h of [...live]) api.cancel(h); },
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) { const h = live[i]; h.t += dt; h.update(dt); if (h.done) live.splice(i, 1); }
      for (let i = pillars.length - 1; i >= 0; i--) { const p = pillars[i]; if (!p.sink) continue; p.sink += dt; if (p.mesh) p.mesh.position.y = -p.h * Math.min(1, p.sink / 1.2) ** 2; if (p.sink >= 1.2) { if (p.mesh) group.remove(p.mesh); pillars.splice(i, 1); } }
    },
    clear() { for (const h of [...live]) api.cancel(h); live.length = 0; for (const p of pillars) if (p.mesh) group.remove(p.mesh); pillars.length = 0; },
  };
  return api;
}
