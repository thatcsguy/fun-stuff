// Plain blocks that follow the glb contract, built from a compact table when a zone's glb is missing (or with ?grey=1).
// Tables use the art layouts' axes (x, y, z up); B() turns them into the game's (x, z, -y).
import * as THREE from 'three';

const rad = Math.PI / 180;
export const B = (x, y, z = 0) => new THREE.Vector3(x, z, -y);
export const pol = (r, a, z = 0) => B(r * Math.cos(a * rad), r * Math.sin(a * rad), z);

export class Grey {
  constructor(tint = {}) {
    this.root = new THREE.Group(); const std = (c, r, m = 0, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o });
    this.m = { floor: std(tint.floor || 0x59636b, .8), wall: std(tint.wall || 0x6d7880, .9), trim: std(0xb98a45, .35, 1), gate: std(0x7d6236, .45, .9), dark: std(0x1a1e24, .6, .5), bone: std(0xc9c2ae, .8), leaf: std(0x2f4a38, .95) };
    this.m.glow = std(0x221508, .4, 0, { emissive: 0xffa850, emissiveIntensity: 9 }); this.m.glow.name = 'lamp_glow'; this.m.teal = std(0x0a1412, 1, 0, { emissive: 0x2fd0a8, emissiveIntensity: 1.4 }); this.m.teal.name = 'moss_glow';
  }
  add(n, g, m, p, par = this.root) { const o = new THREE.Mesh(g, m); o.name = n; if (p) o.position.copy(p); par.add(o); return o; }
  both(n, g, m, p, par, ry = 0) { for (const q of [n, 'col_' + n]) this.add(q, g, m, p, par).rotation.y = ry; }
  empty(n, p, u = {}, par = this.root) { const o = new THREE.Object3D(); o.name = n; o.position.copy(p); Object.assign(o.userData, u); par.add(o); return o; }
  box(n, x, y, z, w, d, h, m = this.m.wall, yaw = 0, col = true) { const g = new THREE.BoxGeometry(w, h, d), p = B(x, y, z); col ? this.both(n, g, m, p, undefined, yaw * rad) : (this.add(n, g, m, p).rotation.y = yaw * rad); }
  // a walkway: centre line points, half width. The top is at the points' height.
  strip(n, pts, half, th = .4) {
    const c = pts.length > 2 ? new THREE.CatmullRomCurve3(pts.map((p) => B(...p)), false, 'centripetal') : new THREE.LineCurve3(B(...pts[0]), B(...pts[1])), N = Math.max(2, Math.ceil(c.getLength() / 1)), pos = [], idx = [];
    for (let i = 0; i <= N; i++) { const p = c.getPointAt(i / N), t = c.getTangentAt(i / N).setY(0).normalize(), s = new THREE.Vector3(-t.z, 0, t.x).multiplyScalar(half); for (const [k, y] of [[1, 0], [-1, 0], [-1, -th], [1, -th]]) pos.push(p.x + s.x * k, p.y + y, p.z + s.z * k); if (i) { const a = (i - 1) * 4, b = i * 4; for (let q = 0; q < 4; q++) { const r = (q + 1) % 4; idx.push(a + q, a + r, b + q, a + r, b + r, b + q); } } }
    idx.push(0, 3, 2, 0, 2, 1); const e = N * 4; idx.push(e, e + 1, e + 2, e, e + 2, e + 3); this.both(n, this.geo(pos, idx), this.m.floor);
  }
  geo(pos, idx) { let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g = g.toNonIndexed(); g.computeVertexNormals(); return g; }
  // a flat platform from an outline of [x, y]
  plate(n, pts, z, th = .5, m = this.m.floor) { const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, z - th, 0); this.both(n, g, m); }
  disc(n, x, y, r, z, th = .5, m) { this.plate(n, Array.from({ length: 32 }, (_, i) => [x + r * Math.cos(i / 32 * 2 * Math.PI), y + r * Math.sin(i / 32 * 2 * Math.PI)]), z, th, m); }
  // a curved slab round the origin (or cx, cy): radii, azimuths in degrees, top height at each end
  arc(n, r0, r1, a0, a1, z0, z1, th = .3, m = this.m.floor, cx = 0, cy = 0) {
    const N = Math.max(2, Math.ceil(Math.abs(a1 - a0) / 5)), pos = [], idx = []; for (let i = 0; i <= N; i++) { const k = i / N, a = a0 + (a1 - a0) * k, z = z0 + (z1 - z0) * k; for (const [r, d] of [[r0, 0], [r1, 0], [r1, th], [r0, th]]) { const p = pol(r, a, z - d); pos.push(p.x + cx, p.y, p.z - cy); } if (i) { const q = (i - 1) * 4, b = i * 4; for (let k = 0; k < 4; k++) { const r = (k + 1) % 4; idx.push(q + k, b + k, q + r, q + r, b + k, b + r); } } }
    idx.push(0, 1, 2, 0, 2, 3); const e = N * 4; idx.push(e, e + 2, e + 1, e, e + 3, e + 2); this.both(n, this.geo(pos, idx), m);
  }
  // a ring wall from z0 to z1 with openings [azimuth, half angle]
  ring(n, r0, r1, z0, z1, gaps = [], cx = 0, cy = 0) { const g = gaps.map(([a, h]) => [((a % 360) + 360) % 360, h]).sort((a, b) => a[0] - b[0]); if (!g.length) { this.arc(n, r0, r1, 0, 360, z1, z1, z1 - z0, this.m.wall, cx, cy); return; } g.forEach(([a, h], i) => { const [b, k] = g[(i + 1) % g.length]; this.arc(`${n}_${i}`, r0, r1, a + h, b - k + (i === g.length - 1 ? 360 : 0), z1, z1, z1 - z0, this.m.wall, cx, cy); }); }
  // a lantern on a post; p is where it stands, h the height of its light
  lamp(id, x, y, z, h = 1.1, s = 1, m = this.m.glow) { const L = this.empty(id, B(x, y, z + h)); this.add(id + '_bulb', new THREE.SphereGeometry(.12 * s, 16, 12), m, null, L); for (const k of [-.2, .2]) this.add(id + '_cap', new THREE.CylinderGeometry(.09 * s, .17 * s, .06 * s, 12), this.m.trim, new THREE.Vector3(0, k * s, 0), L); if (h > .3) this.both(id + '_post', new THREE.CylinderGeometry(.05 * s, .12 * s, h - .22 * s, 10), this.m.trim, new THREE.Vector3(0, -h / 2 - .1 * s, 0), L); return L; }
  // a slab that slides away, with fixed wings so nobody hops round it. yaw turns its width, in degrees.
  gate(id, x, y, z, w, h, key, slide, { time = 2.5, yaw = 0, wings = 1.4, th = .25 } = {}) { const g = this.empty(id, B(x, y, z), { key, slide, time }); this.both(id + '_slab', new THREE.BoxGeometry(w, h, th), this.m.gate, new THREE.Vector3(0, h / 2, 0), g, yaw * rad); if (wings) for (const s of [1, -1]) { const d = (w / 2 + wings / 2) * s; this.both(id + '_wing' + s, new THREE.BoxGeometry(wings, h + .3, th * 1.6), this.m.wall, B(x + Math.cos(yaw * rad) * d, y + Math.sin(yaw * rad) * d, z + h / 2), undefined, yaw * rad); } return g; }
  slab(id, x, y, z, w, d, th, key, slide, time) { const g = this.empty(id, B(x, y, z), { key, slide, time }); this.both(id + '_deck', new THREE.BoxGeometry(w, th, d), this.m.gate, new THREE.Vector3(0, -th / 2, 0), g); return g; }
  trigger(n, x, y, z, w, d, h) { this.add('trigger_' + n, new THREE.BoxGeometry(w, h, d), this.m.dark, B(x, y, z + h / 2)); }
  water(n, x, y, z, w, d) { this.add('water_' + n, new THREE.PlaneGeometry(w, d, 1, 1).rotateX(-Math.PI / 2), this.m.dark, B(x, y, z)); }
  screen(id, x, y, z, w, h, faceYaw, key, reel) { const o = this.add(id, new THREE.PlaneGeometry(w, h), this.m.wall, B(x, y, z)); o.rotation.y = faceYaw * rad; Object.assign(o.userData, { key, reel }); const b = new THREE.BoxGeometry(w + 1, h + 1, .5), q = B(x, y, z).add(new THREE.Vector3(-Math.sin(faceYaw * rad) * .3, 0, -Math.cos(faceYaw * rad) * .3)); this.both(id.replace('shadowplay', 'screen'), b, this.m.wall, q, undefined, faceYaw * rad); }
  shot(n, p, l, fov = 50) { const c = new THREE.PerspectiveCamera(fov, 16 / 9, .1, 9000); c.name = n; c.position.copy(B(...p)); c.lookAt(B(...l)); this.root.add(c); }
  tower(n, x, y, r, h, m = this.m.dark) { this.add('vista_' + n, new THREE.CylinderGeometry(r * .5, r, h, 12), m, B(x, y, h / 2)); }
  done(animations = []) { this.root.updateMatrixWorld(true); return { scene: this.root, animations, grey: true }; }
}

export function greyCity() {
  const g = new Grey(), c = (cx, cy, r) => (n, z) => g.disc(n, cx, cy, r, z);
  const sp = g.empty('spawn_player', B(-70, -224.5, 1.4), { forward: [0, 0, -1] }); void sp;
  // A causeway
  g.strip('a1', [[-70, -227, 1.4], [-70, -218, 1.4], [-69.6, -210, 1.4], [-68.9, -203, 1.4]], 2.2); c(-68.4, -199, 5.5)('layby', 1.4); g.strip('a2', [[-67.7, -194.5, 1.4], [-66.8, -188, 1.05], [-66, -183, .42], [-65.3, -177, .24], [-64.6, -171, .42], [-63.8, -166, 1.05], [-63, -160, 1.4], [-62.2, -154, 1.4], [-62, -148.5, 1.4]], 2.2);
  g.lamp('snack_01', -71.4, -212, 1.4, .8, .7); g.lamp('snack_02', -72, -198, 1.4, .8, .7); g.lamp('snack_03', -64.6, -160, 1.4, .8, .7);
  // B gatehouse: the lamp starts the shadow-play and slides the bridge out
  g.plate('court', [[-70, -149], [-54, -149], [-54, -129], [-70, -129]], 1.4); g.box('court_w', -70, -139, 3, .5, 20, 4); g.box('court_s1', -67, -149, 3, 6.4, .5, 4); g.box('court_s2', -57.4, -149, 3, 6.6, .5, 4); g.box('court_e1', -54, -146, 3, .5, 6.4, 4); g.box('court_e2', -54, -131.5, 3, .5, 5, 4);
  g.lamp('keylamp_01', -58.2, -138.4, 1.4, 1.1, 1.5); g.screen('shadowplay_01', -62, -129.2, 4.9, 10.4, 6, 0, 'keylamp_01', 'lights'); g.slab('gate_01', -58.9, -137, 1.36, 9.4, 3, .3, 'keylamp_01', [9.4, 0, 0], 4);
  // C roof gardens
  g.plate('quay', [[-45, -141], [-38, -141], [-38, -133], [-45, -133]], 1.4); g.strip('cs1', [[-38.4, -137, 1.4], [-37.2, -137, 1.4], [-30.8, -137, 4.4], [-29.6, -137, 4.4]], 1.5); g.plate('roof1', [[-30, -142], [-17, -142], [-17, -128], [-30, -128]], 4.4, 4); g.plate('roof2', [[-30, -127], [-14, -127], [-14, -111], [-30, -111]], 4.4, 4);
  g.strip('root', [[-14.5, -117, 4.4], [-11, -116.4, 4.72], [-7.5, -114.8, 5.12], [-4, -112.6, 5.38], [-.5, -111.5, 5.4]], 1.15); g.plate('roof3', [[-1, -119], [14, -119], [14, -104], [-1, -104]], 5.4, 5); g.plate('roof4', [[2, -103], [14, -103], [14, -90], [2, -90]], 5.4, 5); g.lamp('snack_04', -28, -139, 4.4, .8, .7); g.lamp('snack_05', 12, -106, 5.4, .8, .7);
  g.lamp('keylamp_02', 6.9, -93.4, 5.4, 1.1, 1.5); g.gate('gate_02', 6, -90, 5.4, 3, 2.6, 'keylamp_02', [0, -2.7, 0], { wings: 5 }); g.strip('cs2', [[6, -90.4, 5.4], [6, -87.6, 5.4], [5.4, -84, 4.2], [4.2, -80, 2.8], [2.6, -76, 1.5], [1.4, -73.4, 1], [.4, -69, 1], [0, -63, 1], [0, -53, 1]], 1.5);
  // D lamp hall
  const hall = []; for (let a = -119; a <= 104; a += 5) hall.push([23.3 * Math.cos(a * rad), -30 + 23.3 * Math.sin(a * rad)]); for (let a = 104; a >= -119; a -= 5) hall.push([18 * Math.cos(a * rad), -30 + 18 * Math.sin(a * rad)]); g.plate('hall', hall, 1); g.ring('hall_wall', 23.3, 24, -1, 6, [[-90, 3.6], [90, 3.8]], 0, -30);
  g.strip('jetty', [[0, -48.3, 1], [0, -41, 1]], 1.4); c(0, -39.2, 2.6)('jend', 1); g.lamp('biglamp_01', 0, -38, 1, 1.2, 2.2); { const L = g.root.getObjectByName('biglamp_01'); for (let i = 0; i < 14; i++) { const a = i * 2.4, r = .6 + i * .16; g.add('cluster', new THREE.SphereGeometry(.34, 14, 10), g.m.glow, new THREE.Vector3(Math.cos(a) * r, 5.4 + (i % 4) * .5, -8 + Math.sin(a) * r), L); } }
  g.gate('gate_03', 0, -5.4, 1, 3, 2.8, 'biglamp_01', [0, -2.9, 0], { wings: 2 }); g.lamp('snack_06', 21.5, -30, 1, .8, .7);
  // E sunken avenue
  g.strip('e1', [[0, -7.4, 1], [0, -3.4, 1], [0, 0, .9], [-1.6, 6, .58], [-4.4, 14, .55], [-5.6, 24, .55], [-5, 36, .55], [-2.6, 46, .55], [-.6, 52, .55], [0, 57, .55]], 1.6); c(0, 61, 5)('isle', .55); g.lamp('keylamp_03', .9, 63.2, .55, 1.1, 1.5); g.screen('shadowplay_02', -15.6, 70.5, 5.6, 13, 7.5, 90, 'keylamp_03', 'egg'); g.gate('gate_04', .1, 67, .55, 3.2, 2.6, 'keylamp_03', [0, -2.7, 0], { wings: 3 });
  for (let i = 0; i < 14; i++) { const o = g.add('bones_rib' + i, new THREE.TorusGeometry(1.2 - Math.abs(i - 6) * .1, .07, 6, 16, Math.PI), g.m.bone, B(9, 48 + i * 1.6, -3.2)); o.rotation.y = 0; } g.lamp('snack_07', -6.7, 24, .55, .8, .7); g.strip('e2', [[0, 65, .55], [.4, 71, .55], [3.2, 80, .55], [5, 90, .55], [4.6, 100, .55], [2.2, 110, .75], [.4, 117, 1.25], [0, 122, 1.3]], 1.6); g.lamp('snack_08', 6.2, 90, .55, .8, .7);
  // F pier and beacon
  g.strip('f1', [[0, 120.5, 1.3], [0, 168, 1.3]], 2); c(0, 175, 8.4)('beacon', 1.3); g.both('lighthouse', new THREE.CylinderGeometry(1.4, 2.2, 15, 20), g.m.wall, B(4.4, 178.6, 8.8)); g.lamp('biglamp_02', -.6, 174.4, 1.3, 1.2, 2.2); g.add('beacon_lamp', new THREE.SphereGeometry(1.3, 20, 14), g.m.glow, new THREE.Vector3(5, 15.4, -4.2), g.root.getObjectByName('biglamp_02'));
  g.gate('gate_05', -3.6, 184.2, 1.3, 3.6, 2.6, 'biglamp_02', [0, -2.7, 0], { wings: 3 }); g.strip('f2', [[-3.6, 182, 1.3], [-3.6, 201, 1.3]], 1.8); g.trigger('exit', -3.6, 197.6, 1.3, 3.6, 3, 2.4);
  for (let i = 0; i < 34; i++) { const y = 163 - 5 * i, n = String(i + 1).padStart(3, '0'), e = g.empty(`chain_biglamp_02_${n}`, B(0, y, 0)); for (const x of y > 120 ? [-2.9, 2.9] : [-14.6, 14.6]) g.add('chain_bulb', new THREE.SphereGeometry(.22, 10, 8), g.m.glow, new THREE.Vector3(x, y > 120 ? 3.9 : 3.4, 0), e); if (y <= 120) g.add('chain_deep', new THREE.SphereGeometry(.3, 10, 8), g.m.glow, new THREE.Vector3(i % 2 ? -9.5 : 9.5, -3.2, 1), e); }
  // the drowned blocks either side of the way, and what is far off
  let s = 5; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; for (let i = 0; i < 90; i++) { const y = -230 + rnd() * 420, side = rnd() < .5 ? -1 : 1, mid = y < -130 ? -66 : y < -90 ? -8 : 0, x = mid + side * (y > -56 && y < 0 ? 40 + rnd() * 50 : 28 + rnd() * 70), w = 7 + rnd() * 10, h = 5 + rnd() * 26; g.box('block' + i, x, y, h / 2 - 4, w, 7 + rnd() * 10, h, g.m.wall, 0, false); }
  g.water('sea', 0, 0, 0, 1600, 1600); g.tower('storm_tower', 40, 1120, 16, 90); g.tower('observatory', -70, -900, 90, 60); g.add('vista_obs_dome', new THREE.SphereGeometry(16, 20, 14), g.m.wall, B(-70, -900, 66)); g.add('vista_forest', new THREE.CylinderGeometry(160, 200, 30, 24), g.m.teal, B(-900, 260, 12));
  g.shot('cam_reveal', [7, 184, 8.5], [-1, 90, 0], 52); g.empty('whale_perch_01', B(-8, 196, 3)); return g.done();
}

export function greyTower() {
  const g = new Grey({ wall: 0x59636c, floor: 0x505a62 }); g.empty('spawn_player', B(21, -35.5, 1.6), { forward: [-1, 0, .1] });
  // A landing and the way up the rock
  g.disc('quay', 21, -35.5, 4.6, 1.6, 2); g.strip('rock_path', [[17.6, -36.2, 1.6], [15.2, -36.6, 1.65], [10, -36.4, 2.3], [4.4, -33.6, 3.1], [1, -28.6, 4.1], [.2, -23.4, 5.2], [0, -19.2, 6], [0, -16.5, 6]], 1.6); g.disc('forecourt', 0, -13.6, 5.2, 6, 1); g.lamp('snack_01', 11, -38, 2.2, .8, .7); g.lamp('snack_02', 3.4, -27, 4.6, .8, .7);
  g.lamp('keylamp_01', 1.1, -11.4, 6, 1.1, 1.5); g.gate('gate_01', 0, -8.6, 6, 2.2, 2.8, 'keylamp_01', [0, -2.9, 0], { wings: 0, th: .5 });
  // B inner spiral round the dead shaft
  g.disc('base_floor', 0, 0, 9, 6, 1); g.ring('wall_a', 8, 9, 6, 8.8, [[-90, 7.4]]); g.ring('wall_b', 8, 9, 8.8, 24); g.ring('wall_c', 8, 9, 24, 26.5, [[-30, 6.2]]); g.ring('wall_d', 8, 9, 26.5, 34.4); g.both('shaft', new THREE.CylinderGeometry(1.35, 1.35, 28, 20), g.m.dark, B(0, 0, 20)); g.arc('spiral', 5, 8.05, -60, 1040, 6, 24, .3); g.arc('spiral_top', 5, 9.1, 1039.5, 1071, 24, 24, .3); g.arc('col_rail_well', 4.9, 5, -40, 1070, 7, 25, 1, g.m.trim);
  for (const [i, a] of [[3, 200], [4, 520], [5, 860]]) { const p = pol(7.6, a, 6 + 18 * (a + 60) / 1100); g.lamp('snack_0' + i, p.x, -p.z, p.y, .8, .7); }
  // C broken outer ramp
  const zg = 24 + 11 * 160 / 260; g.arc('outer_a', 8.95, 12.2, -44, -14, 24, 24); g.arc('outer_b', 8.95, 12.2, -14.1, 146, 24, zg); const h = Math.asin(1.7 / 10.6) / rad; g.arc('outer_c', 8.95, 12.2, 145.9, 165 - h, zg, zg); g.arc('outer_d', 8.95, 12.2, 165 + h, 184, zg, zg); g.arc('outer_e', 8.95, 12.2, 183.9, 284, zg, 35); g.arc('outer_f', 8.95, 12.2, 283.9, 306, 35, 35); { const p = pol(10.6, 165, zg); g.empty('whale_bridge_01', p); }
  // D lens room and the lift
  g.arc('lens_floor', 2.02, 10, 0, 360, 35, 35, .5); g.ring('lens_wall', 9.2, 10, 35, 37.5, [[-66, 6]]); g.ring('lens_wall_b', 9.2, 10, 37.5, 42); for (let i = 0; i < 6; i++) g.arc('lens_glass' + i, 2.45, 3.3, 20 + i * 60 - 41, 20 + i * 60 - 9, 44, 44, 4, g.m.trim); g.lamp('keylamp_02', 0, -4.9, 35, 1.1, 1.5);
  { const L = g.empty('lift_01', B(0, 0, 35), { key: 'keylamp_02', slide: [0, 25, 0], time: 14 }); const q = new THREE.CylinderGeometry(2, 2, .3, 28); g.both('lift_deck', q, g.m.gate, new THREE.Vector3(0, -.15, 0), L); g.add('trigger_lift_01', new THREE.BoxGeometry(3, 2.4, 3), g.m.dark, B(0, 0, 36.2)); }
  // E last stair and the gallery
  g.arc('land', 2.03, 8.2, 0, 360, 60, 60, .4); g.ring('upper_shaft', 4.7, 5.3, 60, 62.6, [[114, 14]]); g.arc('stair', 5.6, 8.2, 126, 244.5, 60, 64, .3); g.ring('drum', 8.2, 8.8, 57.6, 63.6); g.arc('gallery_rim', 8.2, 12.6, 0, 360, 64, 64, .35); g.arc('gallery_mid', 5.4, 8.25, 244, 520, 64, 64, .35); g.disc('gallery_core', 0, 0, 5.6, 64, .35); g.arc('col_rail_gal', 12.15, 12.25, 0, 360, 65, 65, 1, g.m.trim); g.arc('col_rail_stair', 5.35, 5.45, 160, 240, 65, 65, 1, g.m.trim); g.arc('col_rail_stair_b', 8.3, 8.4, 150, 244, 65, 65, 1, g.m.trim);
  g.lamp('greatlamp', 0, -3.6, 64, 1.2, 2.2); g.add('greatlamp_globe', new THREE.SphereGeometry(3.1, 28, 18), g.m.glow, B(0, 3.6, 4.9), g.root.getObjectByName('greatlamp')); g.both('pedestal', new THREE.CylinderGeometry(2.4, 3, 3, 24), g.m.dark, B(0, 0, 65.5));
  g.empty('robot_rest', pol(9.6, -70, 64), { forward: [Math.cos(-70 * rad), 0, -Math.sin(-70 * rad)] }); g.empty('flight_start', pol(19, -60, 65.5)); g.empty('whale_perch_01', B(26, -44, 3)); g.empty('whale_perch_02', pol(17, -72, 65)); g.water('sea', 0, 0, 0, 3000, 3000); g.both('rock', new THREE.CylinderGeometry(11, 24, 8, 14), g.m.wall, B(0, 4, .9)); g.add('vista_city', new THREE.BoxGeometry(200, 20, 90), g.m.dark, B(-40, -760, 6)); return g.done();
}
