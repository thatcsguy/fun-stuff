// The pachinko machine you see. Physics lives in rules/pachinko.js; this draws it.
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../lib/three/addons/geometries/RoundedBoxGeometry.js';
import { scene, PACHI_AT, env } from './hall.js';
import { mats, neon, sign, Bulbs, tex } from './stage.js';
import { Shower, clamp, damp, wait, ease, tween, lerp } from './fx.js';
import * as P from './rules/pachinko.js';
import { play } from './audio.js';
import { st } from './state.js';

const K = .19, BX = -5 * K, BY = 1.08, Z = .5;
export const root = new THREE.Group(); root.position.set(...PACHI_AT.slice(0, 3)); root.rotation.y = PACHI_AT[3]; scene.add(root);
const X = x => BX + x * K, Y = y => BY + y * K;
export const boardMid = Y(6.4);
const arcPts = (cx, cy, r, a0, a1, n, z) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return new THREE.Vector3(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z); });
const trim = (pts, r, m, seg = 160) => { const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', .02), seg, r, 8), m); root.add(t); return t; };
const bulbPts = [];
{ // cabinet
  const W = 2.5, H = 4.0, hw = W / 2, s = new THREE.Shape(); s.moveTo(-hw, 0); s.lineTo(-hw, H - .5); s.quadraticCurveTo(-hw, H, -hw + .5, H); s.lineTo(hw - .5, H); s.quadraticCurveTo(hw, H, hw, H - .5); s.lineTo(hw, 0); s.closePath();
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: .9, bevelEnabled: true, bevelSize: .04, bevelThickness: .04, bevelSegments: 4, curveSegments: 24 }), mats.teal); body.position.z = -.6; root.add(body);
  const plate = s.clone(), hole = new THREE.Path(), r = 5.12 * K; hole.moveTo(-r, Y(-.1)); hole.lineTo(r, Y(-.1)); hole.lineTo(r, Y(8)); hole.absarc(0, Y(8), r, 0, Math.PI, false); hole.lineTo(-r, Y(-.1)); plate.holes.push(hole);
  const f = new THREE.Mesh(new THREE.ExtrudeGeometry(plate, { depth: .14, bevelEnabled: true, bevelSize: .035, bevelThickness: .035, bevelSegments: 4, curveSegments: 60 }), mats.teal); f.position.z = Z - .1; root.add(f);
  const ring = [new THREE.Vector3(-r, Y(-.1), Z + .08), new THREE.Vector3(-r, Y(8), Z + .08), ...arcPts(0, Y(8), r, Math.PI, 0, 60, Z + .08), new THREE.Vector3(r, Y(-.1), Z + .08), new THREE.Vector3(-r, Y(-.1), Z + .08)];
  trim(ring, .035, mats.gold, 260); const nr = r + .075; trim([new THREE.Vector3(-nr, Y(0), Z + .07), new THREE.Vector3(-nr, Y(8), Z + .07), ...arcPts(0, Y(8), nr, Math.PI, 0, 60, Z + .07), new THREE.Vector3(nr, Y(0), Z + .07)], .016, neon('#2ff0dc', 2.2, 'b'), 260);
  for (const p of arcPts(0, Y(8), r + .17, Math.PI, 0, 22, Z + .1)) bulbPts.push(p.toArray()); for (let i = 1; i < 11; i++) for (const q of [-1, 1]) bulbPts.push([q * (r + .17), Y(8) - i * .15, Z + .1]);
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(10.3 * K, 13.4 * K), new THREE.MeshBasicMaterial({ color: '#0b2a33' })); bg.position.set(0, Y(6.5), Z - .13); root.add(bg);
  tex('assets/ui/board.webp').then(t => { bg.material.map = t; bg.material.color.set('#b4bcc4'); bg.material.needsUpdate = true; }).catch(() => {});
  const tray = new THREE.Mesh(new RoundedBoxGeometry(1.9, .3, .5, 5, .08), mats.lacquer); tray.position.set(-.1, .74, Z + .2); root.add(tray); const lip = new THREE.Mesh(new RoundedBoxGeometry(1.7, .06, .34, 4, .03), mats.gold); lip.position.set(-.1, .885, Z + .24); root.add(lip);
  for (let i = 0; i < 46; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(.028, 12, 8), mats.pearl); b.position.set(-.1 + (Math.random() - .5) * 1.5, .92 + Math.random() * .02, Z + .24 + (Math.random() - .5) * .24); root.add(b); }
  const base = new THREE.Mesh(new RoundedBoxGeometry(2.3, .12, 1.1, 4, .04), mats.gold); base.position.set(0, .06, -.05); root.add(base);
  const t = sign('assets/ui/sign_moonlight.webp', 2.4, .96, 1.6, 'b'); t.position.set(0, 4.42, .1); root.add(t); const tb = new THREE.Mesh(new RoundedBoxGeometry(2.3, .8, .16, 6, .08), mats.black); tb.position.set(0, 4.42, 0); root.add(tb);
  const tf = new THREE.Mesh(new RoundedBoxGeometry(2.38, .88, .12, 6, .1), mats.gold); tf.position.set(0, 4.42, -.02); root.add(tf);
}
export const bulbs = new Bulbs(bulbPts, .028, ['#ff7fae', '#4ff5e2'], ['a', 'b']); root.add(bulbs.m);

// dial: turns with the strength of the shot
export const pull = { v: .15, show: .15 };
export const dial = new THREE.Group(); dial.position.set(.98, .74, Z + .34); root.add(dial);
{ const b = new THREE.Mesh(new THREE.CylinderGeometry(.2, .22, .14, 36), mats.chrome); b.rotation.x = Math.PI / 2; const c = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, .16, 36), mats.ruby); c.rotation.x = Math.PI / 2; dial.add(b, c); for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new RoundedBoxGeometry(.07, .12, .1, 3, .025), mats.gold); const a = i * .5 + .4; f.position.set(Math.cos(a) * .23, Math.sin(a) * .23, 0); f.rotation.z = a - Math.PI / 2; dial.add(f); } }

const paint = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), m = new THREE.CanvasTexture(c); m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 8; const go = () => { g.clearRect(0, 0, w, h); f(g, w, h); m.needsUpdate = true; }; go(); document.fonts?.ready.then(go); return m; };
// pins, in brass
const o = new THREE.Object3D();
const pins = new THREE.InstancedMesh(new THREE.CylinderGeometry(P.PIN * K * .95, P.PIN * K * .8, .17, 8), mats.gold, P.PINS.length); const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(P.PIN * K * 1.45, 10, 8), new THREE.MeshPhysicalMaterial().copy(mats.gold), P.PINS.length);
P.PINS.forEach(([x, y], i) => { o.position.set(X(x), Y(y), Z - .04); o.rotation.set(Math.PI / 2, 0, 0); o.updateMatrix(); pins.setMatrixAt(i, o.matrix); o.position.z = Z + .045; o.updateMatrix(); heads.setMatrixAt(i, o.matrix); heads.setColorAt(i, new THREE.Color('#f0b650')); });
root.add(pins, heads); const pinHot = new Map(), cA = new THREE.Color('#f0b650'), cB = new THREE.Color('#fff2c0').multiplyScalar(1.7), cT = new THREE.Color(), cGlow = new THREE.Color('#ffcf7a');
// a struck pin lights up and rings like a tuning fork: it leans away from the ball, then shivers back
export const pinHit = (i, v = 3, nx = 0, ny = 0) => pinHot.set(i, { t: 0, lit: clamp(.25 + v / 9), dx: -nx * Math.min(.085, v * .011), dy: -ny * Math.min(.085, v * .011) });
function pinAt(i, dx, dy) { const [x, y] = P.PINS[i]; o.scale.setScalar(1); o.rotation.set(Math.PI / 2, 0, 0); o.position.set(X(x + dx / 2), Y(y + dy / 2), Z - .04); o.updateMatrix(); pins.setMatrixAt(i, o.matrix); o.rotation.set(0, 0, 0); o.position.set(X(x + dx), Y(y + dy), Z + .045); o.updateMatrix(); heads.setMatrixAt(i, o.matrix); }
function pinsStep(dt) {
  if (!pinHot.size) return;
  for (const [i, p] of pinHot) { p.t += dt; const k = Math.exp(-p.t * 8), w = k * Math.cos(p.t * 62); heads.setColorAt(i, cT.lerpColors(cA, cB, p.lit * Math.max(0, 1 - p.t * 4))); if (p.t > .5) { pinHot.delete(i); pinAt(i, 0, 0); heads.setColorAt(i, cA); } else pinAt(i, p.dx * w, p.dy * w); }
  heads.instanceColor.needsUpdate = pins.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true;
}
// launch rail, and the flap on top of it that only opens outwards
trim([new THREE.Vector3(X(P.LANE.x), Y(0), Z), new THREE.Vector3(X(P.LANE.x), Y(P.LANE.top), Z)], .012, mats.chrome, 4);
const flap = new THREE.Group(); flap.position.set(X(P.LANE.x), Y(P.LANE.top), Z); { const m = new THREE.Mesh(new RoundedBoxGeometry(.008, P.LANE.flap * K, .1, 2, .003), mats.ruby); m.position.y = P.LANE.flap * K / 2; flap.add(m); } root.add(flap);
const leaf = { a: 0, v: 0 }; export const flapHit = () => { leaf.v = -16; };
// the rubber stop at the end of the rail
const stop = new THREE.Mesh(new THREE.CylinderGeometry(P.STOP.r * K, P.STOP.r * K, .15, 28), mats.ruby); stop.rotation.x = Math.PI / 2; stop.position.set(X(P.STOP.x), Y(P.STOP.y), Z - .01); const stopCap = new THREE.Mesh(new THREE.SphereGeometry(P.STOP.r * K * .5, 18, 12), mats.gold); stopCap.position.set(X(P.STOP.x), Y(P.STOP.y), Z + .065); root.add(stop, stopCap);
let squash = 0; export const stopHit = v => { squash = clamp(v / 9, .2, 1); };
// the plunger: a spring under the waiting ball. It draws back while the meter fills and snaps when the button is let go
const plunger = new THREE.Group(); plunger.position.set(X(P.LANE.x / 2), Y(-.12), Z - .01); root.add(plunger);
const coil = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 73 }, (_, i) => new THREE.Vector3(Math.cos(i * Math.PI / 6) * .026, i / 72, Math.sin(i * Math.PI / 6) * .026))), 160, .0055, 6), mats.chrome), cap = new THREE.Mesh(new THREE.CylinderGeometry(.037, .032, .024, 24), mats.ruby); plunger.add(coil, cap);
const spring = { x: 0, v: 0, hold: 0, wait: 0 };
// how far back the plunger is held, 0 to 1
export const draw = k => { spring.hold = k; };
export const fired = k => { spring.hold = 0; spring.x = k * P.LANE.pull; spring.v = -14 - k * 16; spring.wait = .16; jolt(0, .006 + k * .01); ring(P.LANE.x / 2, P.LANE.foot, .5 + k * .5, '#8ff6ea'); };
function springStep(dt) {
  if (spring.hold > 0) { spring.x = damp(spring.x, spring.hold * P.LANE.pull, 30, dt); spring.v = 0; }
  else for (let n = Math.ceil(dt / .004), h = dt / n; n > 0; n--) { spring.v += (-2600 * spring.x - 26 * spring.v) * h; spring.x = clamp(spring.x + spring.v * h, -.2, P.LANE.pull); }
  spring.wait = Math.max(0, spring.wait - dt); const len = (P.LANE.foot - P.R + .12 - spring.x) * K - .024; coil.scale.y = len; cap.position.y = len + .012;
}
// balls: pearls with two darker caps, so that their spin can be seen
const MAX = 90, ballMat = mats.pearl.clone(); ballMat.map = paint(64, 64, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#e58aa6'; g.fillRect(0, 0, w, h * .17); g.fillRect(0, h * .83, w, h * .17); });
const balls = new THREE.InstancedMesh(new THREE.SphereGeometry(P.R * K, 20, 14), ballMat, MAX * 2); balls.frustumCulled = false; balls.count = 0; root.add(balls);

// --- light in motion: streaks behind fast balls, sparks where steel meets brass, and rings where something counts
const lightTex = f => { const c = document.createElement('canvas'); c.width = c.height = 64; f(c.getContext('2d')); return new THREE.CanvasTexture(c); };
const lights = (map, n, z) => { const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), n); m.position.z = z; m.frustumCulled = false; m.count = 0; m.renderOrder = 2; m.setColorAt(0, cT); root.add(m); return { m, n }; };
const dots = lights(lightTex(g => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, '#fff'); q.addColorStop(.25, 'rgba(255,255,255,.6)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }), 320, Z + .07);
const streaks = lights(lightTex(g => { const q = g.createLinearGradient(0, 0, 0, 64); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(.5, '#fff'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }), 640, Z - .03);
const rings = lights(lightTex(g => { const q = g.createRadialGradient(32, 32, 18, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(.7, '#fff'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }), 40, Z + .075);
const shine = (l, x, y, w, h, a, c, k) => { if (l.m.count >= l.n) return; o.position.set(x, y, 0); o.rotation.set(0, 0, a); o.scale.set(w, h, 1); o.updateMatrix(); l.m.setMatrixAt(l.m.count, o.matrix); l.m.setColorAt(l.m.count++, cT.copy(c).multiplyScalar(k)); };
const sparks = [], hoops = [], tint = new Map(), col = c => tint.get(c) || tint.set(c, new THREE.Color(c)).get(c);
// sparks fly off along the normal, in board units
export function spark(x, y, nx, ny, v, n, c = '#ffd98a') { if (st.calm) n = Math.ceil(n / 3); for (let i = 0; i < n && sparks.length < 260; i++) { const a = Math.atan2(ny, nx) + (Math.random() - .5) * 2.4, s = v * (.3 + Math.random() * .7); sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: .18 + Math.random() * .28, s: .02 + Math.random() * .022, c: col(c) }); } }
export function ring(x, y, size = 1, c = '#ffd98a') { if (hoops.length < 36) hoops.push({ x, y, size, t: 0, c: col(c) }); }
// the whole machine gives a little under a hard knock
const shove = { x: 0, y: 0, vx: 0, vy: 0 }, stand = root.position.clone();
export const jolt = (x, y) => { if (!st.calm) { shove.vx += x * 40; shove.vy += y * 40; } };
// what the camera leans towards on a close call: how much, and where on the board
export const focus = { k: 0, want: 0, x: 5, y: 6 };
// balls that have gone in keep falling for a moment, inside the cup that took them
const sunk = [];
export function sink(b, c) { sunk.push({ x: b.x, y: b.y, vx: b.vx * .5, vy: Math.max(b.vy, -9), w: b.w, a: b.a, lo: c.x - c.w / 2 + P.R * .6, hi: c.x + c.w / 2 - P.R * .6, floor: c.floor, t: 0 }); }
const drawBall = (x, y, a) => { if (balls.count >= MAX * 2) return; o.position.set(X(x), Y(y), Z - .01); o.rotation.set(0, 0, a); o.scale.setScalar(1); o.updateMatrix(); balls.setMatrixAt(balls.count++, o.matrix); };
function ballsStep(dt, B) {
  const k = B.between, slow = dt * (B.rate ?? 1), hue = col(B.gate ? '#ff9a3c' : B.allLit ? '#ffc94a' : '#ff9fc0'); balls.count = dots.m.count = streaks.m.count = rings.m.count = 0; let ready = spring.wait <= 0;
  for (const b of B.balls) {
    const x = lerp(b.ox, b.x, k), y = lerp(b.oy, b.y, k); if (b.lane && y < 1.3) ready = false; drawBall(x, y, b.a);
    const tr = b.trail ||= []; tr.unshift(x, y); if (tr.length > 14) tr.length = 14;
    const v = Math.hypot(b.vx, b.vy), hot = clamp((v - 6) / 12) * (st.calm ? .5 : 1); if (hot > 0) for (let i = 0; i + 3 < tr.length; i += 2) { const dx = tr[i] - tr[i + 2], dy = tr[i + 1] - tr[i + 3], d = Math.hypot(dx, dy), f = 1 - i / 14; if (d > .01 && d < 2) shine(streaks, X((tr[i] + tr[i + 2]) / 2), Y((tr[i + 1] + tr[i + 3]) / 2), d * K * 1.04, P.R * 1.9 * K * f, Math.atan2(dy, dx), hue, hot * f * f * .75); }
  }
  for (let i = sunk.length - 1; i >= 0; i--) { const s = sunk[i]; s.t += slow; s.vy -= P.G * slow; s.x += s.vx * slow; s.y += s.vy * slow; s.a += s.w * slow; if (s.x < s.lo || s.x > s.hi) { s.x = clamp(s.x, s.lo, s.hi); s.vx *= -.5; } if (s.y < s.floor || s.t > 1) { sunk.splice(i, 1); continue; } drawBall(s.x, s.y, s.a); }
  if (ready) drawBall(P.LANE.x / 2, P.LANE.foot - spring.x, 0);          // the next ball, waiting on the plunger
  for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i]; s.t += slow; if (s.t > s.life) { sparks.splice(i, 1); continue; } s.vy -= 14 * slow; s.x += s.vx * slow; s.y += s.vy * slow; const f = 1 - s.t / s.life; shine(dots, X(s.x), Y(s.y), s.s * (1.2 + Math.hypot(s.vx, s.vy) * .3) * f, s.s * (.4 + .6 * f), Math.atan2(s.vy, s.vx), s.c, 3.2 * f); }
  for (const [i, p] of pinHot) if (p.t < .22) { const f = (1 - p.t / .22) * p.lit, d = .05 + .07 * p.lit; shine(dots, X(P.PINS[i][0]), Y(P.PINS[i][1]), d, d, 0, cGlow, 1.5 * f); }
  for (let i = hoops.length - 1; i >= 0; i--) { const h = hoops[i]; h.t += dt * 2.6; if (h.t > 1) { hoops.splice(i, 1); continue; } const e = ease.out(h.t), d = (.3 + e * 1.5) * h.size * K; shine(rings, X(h.x), Y(h.y), d, d, 0, h.c, (1 - h.t) ** 2 * 1.5); }
  for (const { m } of [dots, streaks, rings]) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
  balls.instanceMatrix.needsUpdate = true; o.scale.setScalar(1);
}
function bodyStep(dt) {
  for (let n = Math.ceil(dt / .008), h = dt / n; n > 0; n--) { for (const c of 'xy') { shove['v' + c] += (-900 * shove[c] - 24 * shove['v' + c]) * h; shove[c] += shove['v' + c] * h; } leaf.v += (-700 * leaf.a - 14 * leaf.v) * h; leaf.a += leaf.v * h; }
  root.position.set(stand.x + shove.x, stand.y + shove.y, stand.z); flap.rotation.z = Math.min(0, leaf.a); squash = damp(squash, 0, 9, dt); const q = 1 + squash * .35 * Math.cos(squash * 30); stop.scale.set(q, 1, q); stopCap.scale.setScalar(1 + squash * .5); focus.k = damp(focus.k, focus.want, focus.want ? 9 : 5, dt);
}
// windmills
const mills = P.MILLS.map((m, k) => { const g = new THREE.Group(); g.position.set(X(m.x), Y(m.y), Z - .02); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, b = new THREE.Mesh(new RoundedBoxGeometry(m.r * K, .02, .11, 2, .008), i % 2 ? mats.ruby : mats.gold); b.position.set(Math.cos(a) * m.r * K / 2, Math.sin(a) * m.r * K / 2, 0); b.rotation.z = a; const p = new THREE.Mesh(new THREE.SphereGeometry(.022, 12, 8), mats.pearl); p.position.set(Math.cos(a) * m.r * K, Math.sin(a) * m.r * K, .03); g.add(b, p); } const c = new THREE.Mesh(new THREE.SphereGeometry(.03, 16, 10), mats.gold); c.position.z = .05; g.add(c); root.add(g); return g; });
// pockets: a cup with a lit rim and a label
const label = (txt, col, w = 128, h = 48, fs = 30) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.font = `700 ${fs}px "Josefin Sans", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(12,4,14,.82)'; g.beginPath(); g.roundRect(2, 2, w - 4, h - 4, 14); g.fill(); g.fillStyle = col; g.fillText(txt, w / 2, h / 2 + 3); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.Mesh(new THREE.PlaneGeometry(w / 128 * .2, h / 128 * .2), new THREE.MeshBasicMaterial({ map: t, transparent: true })); };
const cups = {};
const word = (g, s, x, y, size, col, edge) => { g.font = `700 ${size}px "Josefin Sans", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; if (edge) { g.lineWidth = size * .16; g.strokeStyle = edge; g.strokeText(s, x, y); } g.fillStyle = col; g.fillText(s, x, y); };
// the bottom row: a lit panel for each cup, with brass dividers between them
{
  const row = P.POCKETS, w = row[0].w * K, h = P.SLOT_IN * K, top = P.SLOT_TOP * K;
  for (const p of row) {
    const heat = p.pay?.heat, big = p.pay?.dust >= 20, look = !p.pay ? ['#1d2436', '#0c101c', '#75809c'] : heat ? ['#ff4a5c', '#a80018', '#fff'] : big ? ['#fff3b0', '#f0a81c', '#7a1034'] : ['#ffcf5e', '#c47a0c', '#3a1002'];
    const map = paint(256, 136, (g, W, H) => { const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, look[0]); q.addColorStop(1, look[1]); g.fillStyle = q; g.fillRect(0, 0, W, H); word(g, !p.pay ? '0' : heat ? 'FEVER' : `+${p.pay.dust}`, W / 2, H / 2 + 7, heat ? 66 : 92, look[2]); });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map })); face.position.set(X(p.x), Y(0) + h / 2, Z + .055); root.add(face);
    cups[p.id] = { face, hot: 0, lit: p.pay ? .95 : .8 };
  }
  for (let k = 0; k <= row.length; k++) { const x = P.LANE.x + k * row[0].w, m = new THREE.Mesh(new RoundedBoxGeometry(.016, top, .17, 2, .006), mats.gold); m.position.set(X(Math.min(x, 9.98)), Y(0) + top / 2, Z - .01); root.add(m); }
}
// the wheel cup: a marquee standing on the wheel, with the word on its front
{
  const q = P.SIGN, hw = (P.WCUP.w / 2 + P.RIM) * K, sw = q.w / 2 * K, y = v => (v - P.WCUP.y) * K, g = new THREE.Group(); g.position.set(X(P.WCUP.x), Y(P.WCUP.y), Z - .03); root.add(g);
  const shape = k => { const s = new THREE.Shape(); s.moveTo(-hw + k, -k); s.lineTo(-sw + k, y(q.top) - k * .6); s.lineTo(-sw + k, y(q.foot) + k); s.lineTo(sw - k, y(q.foot) + k); s.lineTo(sw - k, y(q.top) - k * .6); s.lineTo(hw - k, -k); s.closePath(); return s; };
  g.add(new THREE.Mesh(new THREE.ExtrudeGeometry(shape(0), { depth: .1, bevelEnabled: true, bevelSize: .005, bevelThickness: .006, bevelSegments: 2 }), mats.gold));
  const inner = new THREE.Mesh(new THREE.ShapeGeometry(shape(.011)), new THREE.MeshBasicMaterial({ color: '#053b42' })); inner.position.z = .108; g.add(inner);
  const map = paint(512, 200, (c, W, H) => word(c, 'WHEEL', W / 2, H / 2 + 10, 128, '#fff', '#04272c')), face = new THREE.Mesh(new THREE.PlaneGeometry(sw * 1.84, sw * 1.84 * 200 / 512), new THREE.MeshBasicMaterial({ map, transparent: true })); face.position.set(0, (y(q.top) + y(q.foot)) / 2 + .004, .112); g.add(face);
  const mouth = new THREE.Mesh(new RoundedBoxGeometry(hw * 2 - .012, .014, .1, 2, .005), new THREE.MeshBasicMaterial({ color: '#46f0dc' })); mouth.position.set(0, -.004, .056); g.add(mouth);
  cups.wheel = { face: mouth, tint: inner, base: new THREE.Color('#46f0dc'), back: new THREE.Color('#06505a'), hot: 0 };
}
// The fever gate: two lacquered doors held by a heart-shaped lock. For a fever the heart splits, the doors swing out and the light inside gets loose.
const gate = new THREE.Group(); gate.position.set(X(P.GATE.x), Y(P.GATE.y), Z); root.add(gate);
const GW = P.GATE.w / 2 * K, GH = P.GATE.deep * K, GP = .052;            // half width, height, and the height of the name plate
const lidW = P.GATE.w / 2 + P.RIM, lidA = Math.atan2(P.LID, lidW);
const box = (w, h, d, m, x, y, z, on = gate) => { const b = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * .3), m); b.position.set(x, y, z); on.add(b); return b; };
for (const s of [-1, 1]) { box(.02, GH + .03, .14, mats.gold, s * (GW + P.RIM * K), -GH / 2, 0); const j = new THREE.Mesh(new THREE.SphereGeometry(.019, 18, 12), mats.ruby); j.position.set(s * (GW + P.RIM * K), .018, .05); gate.add(j); }
box(GW * 2 + .05, .016, .15, mats.gold, 0, -GH, 0);
const inside = new THREE.Mesh(new THREE.PlaneGeometry(GW * 2, GH), new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, on: { value: 0 }, hit: { value: 0 } }, vertexShader: 'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform float t,on,hit;varying vec2 q;float heart(vec2 p){p.y-=.1;p.x=abs(p.x);float y=p.y-p.x*(1.15-p.x*.75);return sqrt(p.x*p.x*1.05+y*y*1.25);}
    void main(){vec2 p=(q-vec2(.5,.6))*vec2(2.,1.05);float h=heart(p*1.25),a=atan(p.y,p.x);
      float ring=fract(h*3.2-t*1.5),edge=smoothstep(.0,.12,ring)*smoothstep(.55,.3,ring),ray=.5+.5*sin(a*12.+t*2.);
      vec3 c=mix(vec3(.16,0.,.05),vec3(.3,.0,.09),ray);c=mix(c,vec3(.95,.06,.2),edge*.85);c+=vec3(1.,.5,.12)*smoothstep(.1,.0,abs(ring-.14))*.55;
      c=mix(c,vec3(1.,.72,.3),smoothstep(.3,.0,h)*.85);c+=hit*vec3(.5,.3,.12);
    gl_FragColor=vec4(c*(.04+on*.72),1.);
    #include <colorspace_fragment>
  }` })); inside.position.set(0, -GH / 2, -.045); gate.add(inside);
// light spilling out behind it
const rays = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: paint(512, 512, g => { g.translate(256, 256); for (let i = 0; i < 16; i++) { const q = g.createRadialGradient(0, 0, 20, 0, 0, 250); q.addColorStop(0, 'rgba(255,120,110,.8)'); q.addColorStop(1, 'rgba(255,30,80,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 250, i * Math.PI / 8, i * Math.PI / 8 + (i % 2 ? .12 : .22)); g.fill(); } g.setTransform(1, 0, 0, 1, 0, 0); }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); rays.position.set(0, -GH * .35, -.1); rays.visible = false; gate.add(rays);
const heartPath = (g, x, y, r) => { g.beginPath(); g.moveTo(x, y + r); g.bezierCurveTo(x - r * 1.9, y - r * .2, x - r * .95, y - r * 1.25, x, y - r * .45); g.bezierCurveTo(x + r * .95, y - r * 1.25, x + r * 1.9, y - r * .2, x, y + r); g.closePath(); };
const DH = GH - GP, doorArt = paint(1024, Math.round(1024 * DH / (GW * 2)), (g, W, H) => {
  const q = g.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, W * .55); q.addColorStop(0, '#a30f38'); q.addColorStop(1, '#3c0418'); g.fillStyle = q; g.fillRect(0, 0, W, H);
  const gold = '#f2bd55'; g.strokeStyle = gold; g.lineCap = 'round';
  for (const s of [-1, 1]) { g.save(); g.translate(W / 2, 0); g.scale(s, 1);
    g.lineWidth = 9; g.strokeRect(18, 18, W / 2 - 36, H - 36); g.lineWidth = 3; g.strokeRect(34, 34, W / 2 - 68, H - 68);
    g.lineWidth = 7; for (const v of [-1, 1]) { g.save(); g.translate(0, H / 2); g.scale(1, v); g.beginPath(); g.moveTo(190, 12); g.bezierCurveTo(250, 130, 400, 120, 420, 50); g.bezierCurveTo(430, 5, 360, 5, 362, 46); g.stroke(); g.beginPath(); g.moveTo(270, 88); g.bezierCurveTo(290, 40, 335, 30, 322, 66); g.stroke(); g.restore(); }
    for (const [x, y] of [[62, 62], [W / 2 - 62, 62], [62, H - 62], [W / 2 - 62, H - 62]]) { g.beginPath(); g.arc(x, y, 11, 0, 7); g.fillStyle = gold; g.fill(); } g.restore(); }
  const R = H * .36; heartPath(g, W / 2, H / 2, R * 1.13); g.fillStyle = gold; g.fill(); g.lineWidth = 6; g.strokeStyle = '#7a3a08'; g.stroke(); heartPath(g, W / 2, H / 2 - 2, R * .9); const h = g.createRadialGradient(W / 2 - R * .4, H / 2 - R * .5, 4, W / 2, H / 2, R * 1.3); h.addColorStop(0, '#ff9db4'); h.addColorStop(.35, '#ff2f5e'); h.addColorStop(1, '#8e0026'); g.fillStyle = h; g.fill();
  g.fillStyle = '#2a0210'; g.beginPath(); g.arc(W / 2, H / 2 - 12, 19, 0, 7); g.fill(); g.beginPath(); g.moveTo(W / 2 - 9, H / 2 - 4); g.lineTo(W / 2 + 9, H / 2 - 4); g.lineTo(W / 2 + 16, H / 2 + 40); g.lineTo(W / 2 - 16, H / 2 + 40); g.fill();
  g.fillStyle = '#1c020c'; g.fillRect(W / 2 - 2.5, 0, 5, H);
});
const doors = [-1, 1].map(s => { const g = new THREE.Group(); g.position.set(s * GW, -DH / 2, .058); const geo = new THREE.PlaneGeometry(GW, DH), uv = geo.attributes.uv; for (let i = 0; i < 4; i++) uv.setX(i, uv.getX(i) / 2 + (s > 0 ? .5 : 0)); const f = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: doorArt })); f.position.set(-s * GW / 2, 0, .007); const b = new THREE.Mesh(new THREE.BoxGeometry(GW, DH, .012), mats.gold); b.position.x = -s * GW / 2; g.add(b, f); gate.add(g); return { g, f }; });
const plates = ['FEVER GATE', 'SHOOT HERE!'].map((s, k) => { const map = paint(1024, 128, (g, W, H) => { const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, k ? '#fff0a0' : '#4a0a22'); q.addColorStop(1, k ? '#ffb01e' : '#1c020c'); g.fillStyle = q; g.fillRect(0, 0, W, H); word(g, s, W / 2, H / 2 + 9, 100, k ? '#8a0028' : '#ffd98a'); }); const m = new THREE.Mesh(new THREE.PlaneGeometry(GW * 2, GP), new THREE.MeshBasicMaterial({ map })); m.position.set(0, -GH + GP / 2 + .006, .076); gate.add(m); return m; });
box(GW * 2 + .02, GP + .008, .1, mats.gold, 0, -GH + GP / 2 + .005, .022);
const gBulbs = new Bulbs([...Array.from({ length: 13 }, (_, i) => [-GW + GW * 2 * i / 12, -GH - .002, .082]), ...[-1, 1].flatMap(s => Array.from({ length: 5 }, (_, i) => [s * (GW + P.RIM * K), -GH * (.14 + i * .17), .076]))], .0075, ['#fff0c0', '#ff4f7c']); gate.add(gBulbs.m);
// the peaked roof is solid while the gate is shut; its halves swing down out of the way for a fever
const lids = [-1, 1].map(s => { const g = new THREE.Group(); g.position.set(X(P.GATE.x + s * lidW), Y(P.GATE.y), Z + .01); const L = Math.hypot(lidW, P.LID) * K, m = new THREE.Mesh(new RoundedBoxGeometry(L, P.RIM * 2 * K, .13, 3, .008), mats.ruby); m.position.x = -s * L / 2; g.add(m); for (let i = 1; i < 6; i++) { const r = new THREE.Mesh(new RoundedBoxGeometry(.007, .026, .137, 2, .003), mats.gold); r.position.x = -s * L * i / 6; g.add(r); } root.add(g); return g; });
const knob = new THREE.Mesh(new THREE.SphereGeometry(.02, 18, 12), mats.gold); knob.position.set(0, P.LID * K + .014, .02); gate.add(knob);
cups.gate = { hot: 0 };
let lidOpen = 0, doorOpen = 0;
export const cupHot = id => { if (cups[id]) cups[id].hot = 1; };
// lanterns: the cup is the open top of a paper lantern that glows once a ball has dropped in
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), q = g.createRadialGradient(64, 64, 2, 64, 64, 64); q.addColorStop(0, 'rgba(255,190,90,.95)'); q.addColorStop(.35, 'rgba(255,90,40,.4)'); q.addColorStop(1, 'rgba(255,40,30,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
const paper = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 128); g.strokeStyle = 'rgba(60,0,10,.5)'; g.lineWidth = 3; for (let y = 8; y < 128; y += 15) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const lanterns = Object.fromEntries(P.LANTERNS.map(p => {
  const g = new THREE.Group(); g.position.set(X(p.x), Y(p.y), Z); root.add(g); const hw = p.w / 2 * K, d = P.CUP_DEEP * K;
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), new THREE.MeshBasicMaterial({ map: paper })); m.scale.set(hw + .034, d * .74, .06); m.position.y = -d * .62; g.add(m);
  for (const y of [0, -d * 1.27]) { const r = new THREE.Mesh(new RoundedBoxGeometry(y ? hw * 1.2 : hw * 2 + P.RIM * 2 * K + .012, .017, .1, 2, .006), mats.gold); r.position.y = y - (y ? 0 : .012); g.add(r); }
  const tas = new THREE.Mesh(new THREE.CylinderGeometry(.006, .014, .055, 8), mats.ruby); tas.position.y = -d * 1.27 - .035; g.add(tas);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(.62, .62), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); halo.position.set(0, -d * .6, .07); g.add(halo);
  return [p.id, { g, m, halo, on: 0, hot: 0, aim: 0, a: 0, v: 0 }];
}));
export const lanternHot = id => { lanterns[id].hot = 1; };
// a knock on the rim sets a lantern swinging
export const swing = (id, k) => { if (lanterns[id]) lanterns[id].v += k; };
// while the meter fills, whatever the shot would reach glows
let aimed = null; export const aimAt = id => { aimed = id; };

// --- the fever tube: a big glass of red on the right-hand side
const TX = 1.43, TY = 1.0, TH = 1.95, TR = .115;
const liquid = new THREE.Mesh(new THREE.CylinderGeometry(TR * .8, TR * .8, TH, 32, 1), new THREE.ShaderMaterial({ uniforms: { lv: { value: 0 }, t: { value: 0 }, hot: { value: 0 } },
  vertexShader: 'varying vec3 p;varying vec3 n;void main(){p=position;n=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform float lv,t,hot;varying vec3 p;varying vec3 n;
    float h(vec2 v){return fract(sin(dot(v,vec2(41.3,289.1)))*43758.5);}
    void main(){float y=p.y/${TH.toFixed(3)}+.5,sp=1.+hot*3.;float top=lv+(.0045+hot*.006)*sin(p.x*60.+t*5.*sp)+.003*sin(p.x*113.-t*7.*sp);
      if(lv<.002||y>top)discard;
      vec3 c=mix(vec3(.16,0.,.008),vec3(.34,0.,.008),y*.6+.4*max(n.z,0.));c*=.5+.75*max(n.z,0.);
      vec2 q=vec2(p.x*22.,y*34.-t*(.9+hot*2.4));vec2 id=floor(q);vec2 fq=fract(q)-.5;float r=h(id);float b=smoothstep(.34*r,.34*r-.09,length(fq-vec2(h(id+3.)-.5,h(id+7.)-.5)*.4))*step(.62-hot*.2,r);
      c+=b*vec3(.45,.05,.05);float e=smoothstep(.022,0.,top-y);c+=e*vec3(.8,.12,.1);c*=1.+hot*(.3+.3*sin(t*11.));gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }` }));
liquid.position.set(TX, TY + TH / 2, Z); root.add(liquid);
{ const glass = new THREE.Mesh(new THREE.CylinderGeometry(TR, TR, TH + .02, 32, 1, true), new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: .09, roughness: .04, metalness: 0, clearcoat: 1, envMap: env, envMapIntensity: .7, depthWrite: false })); glass.position.copy(liquid.position); glass.renderOrder = 3; root.add(glass);
  const back = new THREE.Mesh(new RoundedBoxGeometry(TR * 2.3, TH + .1, .05, 4, .02), mats.black); back.position.set(TX, TY + TH / 2, Z - TR - .04); root.add(back);
  const shine = new THREE.Mesh(new THREE.PlaneGeometry(.014, TH * .94), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .5, depthWrite: false })); shine.position.set(TX - TR * .52, TY + TH / 2, Z + TR + .005); shine.renderOrder = 4; root.add(shine);
  for (const y of [TY - .05, TY + TH + .05]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(TR * 1.22, TR * 1.34, .13, 36), mats.gold); c.position.set(TX, y, Z); root.add(c); const j = new THREE.Mesh(new THREE.SphereGeometry(TR * .62, 24, 14), mats.ruby); j.position.set(TX, y + (y > 2 ? .1 : -.09), Z); root.add(j); }
  for (const y of [TY + TH * .25, TY + TH * .5, TY + TH * .75]) { const c = new THREE.Mesh(new THREE.TorusGeometry(TR * 1.05, .011, 8, 40), mats.gold); c.rotation.x = Math.PI / 2; c.position.set(TX, y, Z); root.add(c); }
  for (const y of [TY + .1, TY + TH - .1]) { const a = new THREE.Mesh(new RoundedBoxGeometry(.3, .07, .1, 3, .02), mats.gold); a.position.set(TX - .17, y, Z - .1); root.add(a); }
  const pl = label('FEVER', '#ffb0b8', 150, 48, 34); pl.position.set(TX, TY + TH + .3, Z + .05); pl.scale.setScalar(1.15); root.add(pl); }
const tube = { lv: 0, hot: 0, splash: 0 }; export const tubeAt = () => world(TX, TY + TH * Math.max(.05, tube.lv), Z + .15);
export const tubeSplash = () => { tube.splash = 1; };

// --- the prize wheels
const pics = {}; for (const [k, u] of Object.entries({ keys: 'ico_key', dust: 'ico_coin' })) { const i = new Image(); i.src = `assets/ui/${u}.webp`; pics[k] = i; }
const wedgeText = d => d.kind === 'fever' ? 'FEVER' : d.kind === 'heat' ? `+${d.n}` : `${d.n}`;
function faceTex(kind) {
  const L = P.WHEELS[kind], c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'), gold = kind === 'gold', t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const draw = () => { g.clearRect(0, 0, 1024, 1024); let a = -Math.PI / 2; const tot = L.reduce((x, d) => x + d.w, 0);
    L.forEach((d, i) => { const da = d.w / tot * Math.PI * 2, m = a + da / 2; const q = g.createRadialGradient(512, 512, 120, 512, 512, 505);
      const col = d.kind === 'fever' ? ['#ff5a2e', '#e2002e'] : d.kind === 'heat' ? ['#8c0018', '#d10a2c'] : d.kind === 'keys' ? (d.n >= 10 ? ['#fff', '#ffe14a'] : gold ? (i % 4 < 2 ? ['#fff0a8', '#f3b21c'] : ['#ffe58a', '#e0980c']) : ['#ffe58a', '#f3b21c']) : gold ? ['#7c2348', '#4c0f2c'] : i % 2 ? ['#1f6d78', '#0c3f4c'] : ['#2f3a86', '#1a1f55'];
      q.addColorStop(0, col[0]); q.addColorStop(1, col[1]); g.beginPath(); g.moveTo(512, 512); g.arc(512, 512, 505, a, a + da); g.closePath(); g.fillStyle = q; g.fill(); g.lineWidth = Math.min(7, da * 150); g.strokeStyle = gold ? '#fff3c0' : '#f0b650'; g.stroke();
      g.save(); g.translate(512, 512); g.rotate(m); const key = d.kind === 'keys', wide = da * 400, ic = pics[d.kind], tx = wedgeText(d), dark = key;
      const z = Math.min(96, wide * .78); if (ic?.complete && ic.naturalWidth) { g.save(); g.translate(330, 0); g.rotate(Math.PI / 2); const h = z * 1.15, w = h * ic.naturalWidth / ic.naturalHeight, k = Math.min(1, z * 1.25 / w); g.drawImage(ic, -w * k / 2, -h * k / 2, w * k, h * k); g.restore(); }
      else if (d.kind === 'heat') { g.save(); g.translate(330, 0); g.rotate(Math.PI / 2); const r = z * .36; g.beginPath(); g.moveTo(0, -r * 1.7); g.bezierCurveTo(r * .3, -r * .8, r, -r * .3, r, r * .25); g.arc(0, r * .25, r, 0, Math.PI); g.bezierCurveTo(-r, -r * .3, -r * .3, -r * .8, 0, -r * 1.7); g.fillStyle = '#ff5a6c'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#ffd0d4'; g.stroke(); g.restore(); }
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; const long = tx.length > 3; g.font = `700 ${long ? Math.min(74, wide * .8) : Math.min(104, wide * .86)}px "Josefin Sans", sans-serif`; g.translate(long ? 395 : 440, 0); if (!long) g.rotate(Math.PI / 2); g.lineWidth = 12; g.strokeStyle = dark ? 'rgba(255,250,220,.95)' : 'rgba(20,0,14,.85)'; g.strokeText(tx, 0, 5); g.fillStyle = dark ? '#7a1034' : '#fff'; g.fillText(tx, 0, 5); g.restore(); a += da; });
    t.needsUpdate = true; };
  draw(); Promise.all([...Object.values(pics).map(i => i.decode().catch(() => {})), document.fonts?.ready]).then(draw); return t;
}
const WR = P.WHEEL.r * K, wg = new THREE.Group(), home = new THREE.Vector3(X(P.WHEEL.x), Y(P.WHEEL.y), Z + .015); wg.position.copy(home); root.add(wg);
const faces = { plain: faceTex('plain'), gold: faceTex('gold') };
const disc = new THREE.Mesh(new THREE.CircleGeometry(WR * .93, 96), new THREE.MeshBasicMaterial({ map: faces.plain })); disc.position.z = .03; wg.add(disc);
const wb = new THREE.Mesh(new THREE.CylinderGeometry(WR * .97, WR * .97, .05, 72), mats.black); wb.rotation.x = Math.PI / 2; wg.add(wb);
const rim = new THREE.Mesh(new THREE.TorusGeometry(WR * .95, WR * .05, 14, 96), mats.gold); rim.position.z = .03; wg.add(rim);
const wBulbs = new Bulbs(Array.from({ length: 28 }, (_, i) => { const a = i / 28 * Math.PI * 2; return [Math.cos(a) * WR * .95, Math.sin(a) * WR * .95, .03 + WR * .05]; }), WR * .024, ['#fff0c0', '#ff5f8f']); wg.add(wBulbs.m);
const point = new THREE.Mesh(new THREE.ConeGeometry(WR * .1, WR * .24, 4), mats.ruby); point.rotation.z = Math.PI; point.scale.z = .5; point.position.set(0, WR * .9, .065); wg.add(point);
const hc = document.createElement('canvas'); hc.width = hc.height = 256; const hg = hc.getContext('2d'), ht = new THREE.CanvasTexture(hc); ht.colorSpace = THREE.SRGBColorSpace;
const hub = new THREE.Mesh(new THREE.CircleGeometry(WR * .36, 48), new THREE.MeshBasicMaterial({ map: ht })); hub.position.z = .042; const hr = new THREE.Mesh(new THREE.TorusGeometry(WR * .36, WR * .03, 10, 60), mats.gold); hr.position.z = .042; wg.add(hub, hr);
let hubKey = ''; function drawHub(big, small, col) { const k = big + small + col; if (k === hubKey) return; hubKey = k; const g = hg, q = g.createRadialGradient(128, 90, 10, 128, 128, 128); q.addColorStop(0, col === 'hot' ? '#c0102c' : col === 'gold' ? '#fff2b0' : '#5a1640'); q.addColorStop(1, col === 'hot' ? '#4a0010' : col === 'gold' ? '#d8920a' : '#1c0618'); g.fillStyle = q; g.fillRect(0, 0, 256, 256); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = col === 'gold' ? '#6a0f30' : '#fff'; g.font = `${big.length > 3 ? 74 : 112}px Limelight, Georgia, serif`; g.fillText(big, 128, 108); g.font = '700 34px "Josefin Sans", sans-serif'; g.fillText(small, 128, 186); ht.needsUpdate = true; }
document.fonts?.ready.then(() => { hubKey = ''; });
const veil = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial({ color: '#12020c', transparent: true, opacity: 0, depthWrite: false })); veil.position.set(0, 2.2, Z + .3); veil.visible = false; root.add(veil);
// rush: the player has pressed for this spin to hurry up
export const wheel = { busy: false, zoom: 0, gold: false, say: null, rush: false };
const pace = () => wheel.rush ? 5 : 1;
export const rest = sec => tween(sec, () => {}, t => t, pace);       // a pause that hurries along with the wheel
// Spin to wedge i. The plain wheel turns where it stands. The gold one swings out in front of the machine and stays there, spin after spin, until wheelHome.
// turn: which spin of the gold wheel this is, and out of how many. The first has to get going, the middle ones come quickly, and the last takes its time.
export async function runWheel(gold, i, fast, [n, of] = [1, 1]) {
  const L = P.WHEELS[gold ? 'gold' : 'plain'], tot = L.reduce((a, d) => a + d.w, 0); let a = 0; for (let k = 0; k < i; k++) a += L[k].w;
  const aim = (a + L[i].w * (.16 + Math.random() * .68)) / tot * Math.PI * 2, edge = L.map((d, k) => L.slice(0, k).reduce((x, e) => x + e.w, 0) / tot);
  wheel.busy = true; wheel.gold = gold; wheel.turn = [n, of]; wheel.say = null; disc.material.map = faces[gold ? 'gold' : 'plain']; wBulbs.mode = 'spin'; wheel.rush = false; if (gold && !wheel.zoom) { bulbs.mode = 'party'; play('goldwheel'); await tween(.55, k => { wheel.zoom = k; }, ease.back); wheel.zoom = 1; }
  const last = n === of, from = disc.rotation.z % (Math.PI * 2), [T, turns, late] = !gold ? [fast ? 1 : 2, fast ? 2 : 3, 2.6] : last ? [3.3, 5, 3.8] : n === 1 ? [2.2, 4, 3] : [1.45, 3, 2.6], to = Math.PI * 2 * turns + aim; let seen = -1;
  await tween(T, k => { disc.rotation.z = from + (to - from) * k; const u = ((disc.rotation.z / Math.PI / 2) % 1 + 1) % 1; let w = 0; while (w < L.length - 1 && edge[w + 1] <= u) w++; if (w !== seen) { seen = w; if (gold || pachiOn) play('wtick', gold, n); point.rotation.z = Math.PI - .42; } }, k => 1 - (1 - k) ** late, pace);
  const d = L[i]; wBulbs.mode = 'party'; wheel.say = d.kind === 'fever' ? ['FEVER', '', 'hot'] : d.kind === 'heat' ? [`+${d.n}`, 'fever', 'hot'] : [`+${d.n}`, d.kind === 'dust' ? 'gold' : d.n === 1 ? 'key' : 'keys', 'gold'];
  return d;
}
export async function wheelHome(hold) { await wait(hold); wheel.rush = false; if (wheel.zoom) await tween(.4, k => { wheel.zoom = 1 - k; }, ease.inOut); wheel.zoom = 0; wheel.busy = false; wheel.say = null; wBulbs.mode = 'chase'; }
export const wheelAt = () => root.localToWorld(wg.position.clone());
// a spot under the gold wheel, for the row of prizes
export const underWheel = () => world(0, boardMid - .04 - WR * 2.75 - .13, Z + .75);
let pachiOn = false, drumV = 0; export const drumHit = v => { drumV = clamp(drumV + v, -5, 5); };
export const shower = new Shower(scene, new THREE.SphereGeometry(.032, 14, 10), mats.pearl, 220);
const wp = new THREE.Vector3(); export const world = (x, y, z) => root.localToWorld(wp.set(x, y, z)).clone();
export const at = (x, y) => world(X(x), Y(y), Z + .1);
export function update(dt, t, B, active) {
  bulbs.update(dt); shower.update(dt); pull.show = damp(pull.show, pull.v, 24, dt); dial.rotation.z = -pull.show * 2.6 + .4;
  springStep(dt); ballsStep(dt, B); bodyStep(dt); pinsStep(dt);
  mills.forEach((m, i) => { m.rotation.z = B.mills[i].a; });
  for (const id in cups) { const c = cups[id]; c.hot = Math.max(0, c.hot - dt * 2); if (c.lit) c.face.material.color.setScalar(c.lit + c.hot * 3); }
  { const c = cups.wheel, on = .8 + .3 * Math.sin(t * 5) + (B.allLit ? 1 : 0) + (aimed === 'wheel' ? .8 : 0) + c.hot * 3; c.face.material.color.copy(c.base).multiplyScalar(on); c.tint.material.color.copy(c.back).multiplyScalar(.55 + on * .35); }
  const go = B.gate ? 1 : 0, was = doorOpen; lidOpen = damp(lidOpen, go, 12, dt); doorOpen = damp(doorOpen, go, go ? 5 : 9, dt); if (go && was < .04 && doorOpen >= .04) shower.spray(70, world(gate.position.x, gate.position.y, Z + .15), { up: 2.6, out: 1.5, z: 1.6 });
  lids.forEach((g, i) => { const s = i ? 1 : -1; g.rotation.z = -s * (lidA - lidOpen * (lidA + 1.5)); g.scale.z = 1 - lidOpen * .7; g.position.z = Z + .01 - lidOpen * .09; }); knob.visible = lidOpen < .1;
  doors.forEach((d, i) => { const s = i ? 1 : -1; d.g.rotation.y = s * (doorOpen * 1.9 + (go ? 0 : cups.gate.hot * .05 * Math.sin(t * 40))); d.f.material.color.setScalar(.92 + .1 * Math.sin(t * 2.2) + cups.gate.hot * (go ? 0 : .8)); });
  inside.material.uniforms.t.value = t; inside.material.uniforms.on.value = doorOpen; inside.material.uniforms.hit.value = go * cups.gate.hot; rays.visible = doorOpen > .02; rays.material.opacity = Math.min(1, doorOpen) * (.5 + .12 * Math.sin(t * 9) + cups.gate.hot * .2); rays.rotation.z = t * .5; rays.scale.setScalar(.35 + doorOpen * .55);
  plates[0].visible = !go; plates[1].visible = !!go; plates[1].material.color.setScalar(.62 + .2 * Math.abs(Math.sin(t * 6)) + cups.gate.hot * .25); gBulbs.mode = go ? 'party' : 'chase'; gBulbs.update(dt);
  pachiOn = active;
  for (const id in lanterns) { const l = lanterns[id]; l.on = damp(l.on, B.lit[id] ? 1 : 0, 9, dt); l.hot = Math.max(0, l.hot - dt * 1.8); l.aim = damp(l.aim, aimed === id && !B.lit[id] ? 1 : 0, 20, dt); l.v += (-210 * l.a - 3.2 * l.v) * Math.min(dt, .03); l.a = clamp(l.a + l.v * Math.min(dt, .03), -.5, .5); l.g.rotation.z = l.a; const f = 1 + .08 * Math.sin(t * 7 + l.g.position.x * 9); l.m.material.color.setRGB(.42 + l.on * 1.25 * f + l.hot * .9, .03 + l.on * .19 * f + l.hot * .35, .018 + l.on * .015 + l.hot * .1); l.halo.material.opacity = Math.min(1, .16 + .1 * Math.sin(t * 2.4 + l.g.position.x * 3) + l.on * .36 * f + l.hot * .7 + l.aim * .55); l.halo.scale.setScalar(.8 + l.on * .25 + l.hot * .7 + l.aim * .35); l.g.scale.setScalar(1 + l.hot * .22); }
  // the tube holds the heat; during a fever it runs down with the clock
  const g = B.gate, want = g ? clamp(g.time / P.GATE_TIME) : clamp(st.heat / P.HEAT_FULL); tube.lv = damp(tube.lv, want, g?.run ? 12 : 3.5, dt); tube.splash = Math.max(0, tube.splash - dt * 1.4); tube.hot = damp(tube.hot, g ? 1 : tube.lv > .8 ? .45 : 0, 4, dt);
  liquid.material.uniforms.lv.value = clamp(tube.lv + tube.splash * .012 * Math.sin(t * 26)); liquid.material.uniforms.t.value = t; liquid.material.uniforms.hot.value = Math.min(1, tube.hot + tube.splash * .6);
  // wheel: which face shows, what the middle says, and how far it has swung out
  if (!wheel.busy) { disc.material.map = faces[B.allLit ? 'gold' : 'plain']; disc.rotation.z += dt * ((B.allLit ? .5 : .12) + drumV); drumV = damp(drumV, 0, 1.6, dt); wBulbs.mode = B.allLit ? 'party' : 'chase'; }
  const n = B.lit.ll + B.lit.lc + B.lit.lr; if (wheel.say) drawHub(...wheel.say); else if (g) drawHub(String(g.caught), g.time > 0 ? `keys · ${Math.ceil(g.time)}s` : 'keys', 'hot'); else if (wheel.busy) drawHub(wheel.gold ? `${wheel.turn[0]}/${wheel.turn[1]}` : '?', wheel.gold ? 'gold spin' : '', wheel.gold ? 'gold' : ''); else if (B.allLit) drawHub('GOLD', `${P.GOLD_SPINS} spins ready`, 'gold'); else drawHub(`${n}/3`, 'lanterns', '');
  const z = wheel.zoom; wg.position.set(lerp(home.x, 0, z), lerp(home.y, boardMid - .04, z), lerp(home.z, Z + .75, z)); wg.scale.setScalar(1 + z * 1.75 + (wheel.say && !z ? .1 * Math.abs(Math.sin(t * 9)) : 0)); veil.visible = z > .01; veil.material.opacity = clamp(z) * .62; wBulbs.update(dt); point.rotation.z = damp(point.rotation.z, Math.PI, 16, dt);
}
