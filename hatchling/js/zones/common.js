// Pieces of story every zone can use: feeding the whale, framing a moment, riding, the bridge on its back, the outdoor mood.
import * as THREE from 'three';
import { G, clamp, damp, lerp, smooth } from '../glsl.js';
import { Mover } from '../physics.js';
import { lengthOf } from '../hatchling.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0), WHALE_LIGHT = new THREE.Color(1, .62, .32);
export const aimed = (pos, look, fov = 42, push = 0) => ({ pos: pos.clone(), quat: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, look, UP)), fov, push });
export const forwardOf = (o) => { const f = o.userData.forward; if (f && Math.hypot(f[0], f[2]) > .1) return V(f[0], 0, f[2]).normalize(); const e = o.matrixWorld.elements; return V(-e[8], 0, -e[10]).normalize(); };

// the clearest place to look at c from, with `keep` (usually the robot) beside it rather than in the way
export function autoShot(z, c, { d = 2, up = .35, fov = 40, keep = null, push = .03 } = {}) {
  let best = null; for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2, x = Math.cos(a), w = Math.sin(a), h = z.col.ray(c.x, c.y + up * .5, c.z, x, .12, w, d + .3), r = Math.min(d, h ? h.d - .3 : d); let s = r / d;
    if (keep) { const k = V(keep.x - c.x, 0, keep.z - c.z).normalize(), q = k.x * x + k.z * w; s -= smooth(.55, .95, q) * .8; s += .12 * (1 - Math.abs(q)); } if (!best || s > best.s) best = { s, r, x, w };
  }
  return aimed(V(c.x + best.x * best.r, c.y + up, c.z + best.w * best.r), c, fov, push);
}
// A composed shot of something big and moving: c is its middle, r how much room it needs. see: [[point, weight]] other things that must be in the picture.
// Tries places all round, near and far, high and low, and likes to float over water, where everything shows twice. Checks the real scenery, not only the collision.
export function stageShot(z, c, r, { see = [], d = r * 2.6, push = .1, lens = 40 } = {}) {
  const pts = [[c, 3], ...see], list = [], free = (a, b) => { const v = V().subVectors(b, a), L = v.length(); v.multiplyScalar(1 / L); for (const k of [z.col, z.camCol]) if (k && k.ray(a.x, a.y, a.z, v.x, v.y, v.z, Math.max(.05, L - .35), (t) => t.g === 1)) return false; return true; };
  const low = pts.reduce((a, [p]) => Math.min(a, p.y), 1e9), wy = z.waterY; for (let i = 0; i < 36; i++) for (const k of [.8, 1, 1.3]) for (const h of [-.12, .05, .22]) { const a = i / 36 * Math.PI * 2, e = V(c.x + Math.cos(a) * d * k, c.y + h * d * k, c.z + Math.sin(a) * d * k); e.y = Math.max(e.y, low - .2, (wy ?? -1e9) + .7); if (!free(c, e)) continue; let s = 0; for (const [p, w] of pts) if (free(e, p)) s += w; const wet = wy !== undefined && !z.col.ground(e.x, e.y, e.z, Math.max(.5, e.y - wy)); s += wet ? .8 : 0; s -= Math.abs(k - 1) * .5 + Math.abs(h - .05) * 1.2;
    // things side by side read better than things in a line
    for (const [p, w] of see) { const u = V().subVectors(p, e).normalize(), v = V().subVectors(c, e).normalize(); s -= smooth(.985, 1, u.dot(v)) * w * .35 + smooth(.8, .5, u.dot(v)) * w * .6; } list.push({ e, s }); }
  if (!list.length) return null; list.sort((a, b) => b.s - a.s); 
  const seen = (e) => { let k = 0; for (const [p, w] of pts) { const L = p.distanceTo(e); if (!z.vox || L < .1 || !z.vox.blocked(e, p, 0, Math.min(r * .7, 1.2) + .3)) k += w; } return k; };
  let best = null; for (const q of list.slice(0, 24)) { const k = seen(q.e) * 2 + q.s; if (!best || k > best.k) best = { k, e: q.e }; }
  // look at the middle of it all, and open the lens just enough
  const e = best.e, m = c.clone().multiplyScalar(1.4), n = V(); let W = 1.4; for (const [p, w] of see) { m.addScaledVector(p, w * .4); W += w * .4; } m.multiplyScalar(1 / W); n.subVectors(m, e).normalize(); let need = Math.atan(r / e.distanceTo(c)) + Math.acos(clamp(n.dot(V().subVectors(c, e).normalize()), -1, 1)) * .7; for (const [p] of see) need = Math.max(need, Math.acos(clamp(n.dot(V().subVectors(p, e).normalize()), -1, 1)) * .75 + .06);
  return aimed(e, m, clamp(need * 2 * 180 / Math.PI, lens * .75, 66), push);
}
// ---- directing ---------------------------------------------------------
// Turn the camera toward something for a while and back again. The player keeps the controls, keeps walking the way they were going, and one push on the
// mouse takes the view back. hold: a held look instead, with no controls. stay: do not turn back afterwards.
// Never while the player is walking: it does not begin then, and the first step ends it where it is. always: help at a closed gate, where walking goes nowhere.
export function* glance(z, at, T = 3, hold = false, stay = hold, always = false) {
  const g = z.game, C = g.cam, f = typeof at === 'function' ? at : () => at, y0 = C.yaw, p0 = C.pitch, was = g.control, off = () => !hold && !always && g.robot.speed > .45; if (off()) return; C.focus = f; if (hold) g.control = false; else C.walk = y0; { const t0 = z.t; yield () => z.t - t0 >= T || C.focus !== f || off(); } if (off() && C.focus === f) { C.focus = C.walk = null; return; } if (C.focus !== f) { if (hold) g.control = was; return; }
  if (stay) { C.focus = null; if (hold) g.control = was; return; } const back = () => V(C.piv.x + Math.sin(y0) * 5, C.piv.y + Math.tan(p0 / .85) * 5, C.piv.z + Math.cos(y0) * 5); C.focus = back; { const t0 = z.t; yield () => z.t - t0 >= 1.5 || C.focus !== back || off(); } if (C.focus === back) { C.focus = null; if (off()) C.walk = null; }
}
// the robot turns its head to something. at: a point, or a function returning one
export function look(z, at, T = 2.5) {
  const g = z.game, f = typeof at === 'function' ? at : () => at, v = f().clone(), k = g.aimK = {}; g.aim = v; z.run((function* () { const t0 = z.t; while (z.t - t0 < T) { if (g.aimK !== k || g.aim !== v) return; v.copy(f()); yield 0; } if (g.aim === v) g.aim = null; })());
}
// a gesture, if the robot knows it. Walking off ends it. Returns its length in seconds, 0 if there is no such clip.
const VOICE = { peer: 'curious', tired_stop: 'tired', pat: 'happy', wave: 'happy' }; // the sound that goes with it; audio.say leaves long gaps by itself
export function act(z, name, T = 0, quiet = false) {
  const g = z.game, r = g.robot, D = r.m && r.m.D, c = D && D.clips && D.clips[name]; if (!c) return 0; const d = T || c.duration || 2, k = r.actK = {}; r.clipT = name; if (!quiet && VOICE[name] && g.audio.say) g.audio.say(VOICE[name], { at: .25 }); z.run((function* () { const t0 = z.t; while (z.t - t0 < d && !(g.control && r.speed > .5) && r.actK === k) yield 0; if (r.actK === k) r.clipT = null; })()); return d;
}
// can p be seen from e? Rails do not count, unless rails is set. r: how close to p counts as p
export const sees = (z, e, p, r = .35, rails = false) => { const v = V().subVectors(p, e), L = v.length(); if (L < r + .1) return true; v.multiplyScalar(1 / L); const skip = rails ? undefined : (t) => t.g === 1; for (const c of [z.col, z.camCol]) if (c && c.tris.length && c.ray(e.x, e.y, e.z, v.x, v.y, v.z, L - r, skip)) return false; return !z.vox || !z.vox.blocked(e, p, .5, r + .4); };
// Point a camera at e so that everything in pts ([point, radius]) is in the picture, and open the lens just enough. sx, sy move the subjects off centre (fractions of the frame, right and up).
export function fit(e, pts, { pad = 1.12, min = 24, max = 72, sx = 0, sy = 0, push = 0 } = {}) {
  const asp = innerWidth / innerHeight, d0 = V().subVectors(pts[0][0], e), y0 = Math.atan2(d0.x, d0.z); let a = 9, b = -9, c = 9, d = -9; for (const [p, r = .3] of pts) { const v = V().subVectors(p, e), h = Math.hypot(v.x, v.z), L = v.length(); let y = Math.atan2(v.x, v.z) - y0; y -= Math.round(y / (Math.PI * 2)) * Math.PI * 2; const t = Math.atan2(v.y, h), w = Math.asin(clamp(r / L, 0, .99)); a = Math.min(a, y - w); b = Math.max(b, y + w); c = Math.min(c, t - w); d = Math.max(d, t + w); }
  const need = Math.max(Math.tan((d - c) / 2), Math.tan(Math.min(1.4, (b - a) / 2)) * Math.cos((c + d) / 2) / asp) * pad, fov = clamp(Math.atan(need) * 360 / Math.PI, min, max), hv = Math.tan(fov * Math.PI / 360), y = y0 + (a + b) / 2 + Math.atan(sx * hv * asp), t = clamp((c + d) / 2 - Math.atan(sy * hv), -1.45, 1.45);
  const S = aimed(e, V(e.x + Math.sin(y) * Math.cos(t), e.y + Math.sin(t), e.z + Math.cos(y) * Math.cos(t)), fov, push); S.over = Math.max(0, Math.atan(need) * 360 / Math.PI - max, (b - a) * 57 - max * 1.6); return S; // over: degrees that do not fit
}
// the first of these places from which everything can be seen, or the one that sees most. pts: [point, radius, weight]
export function compose(z, pts, eyes, o = {}) { let best = null; for (const e of eyes) { let k = 0, n = 0; for (const [p, r, w = 1] of pts) { n += w; if (sees(z, e, p, Math.max(.35, r * .8), o.rails)) k += w; } if (z.col.ray(e.x, e.y - .15, e.z, 0, 1, 0, .3)) continue; if (o.avoid) k -= o.avoid(e); const S = fit(e, pts, o); k -= Math.min(n, S.over * .06); if (!best || k > best.k + .01) { best = { S, k }; if (k >= n - .01) break; } } if (!best || best.k <= 0) return null; best.S.k = best.k; return best.S; }
// the heading nearest to the wanted one from which the player's camera has a clear view of the robot
export function clearYaw(z, want) {
  const g = z.game, C = g.cam, p = g.player.p, h = V(p.x, p.y + .75, p.z), D = C.dist + C.pull * 1.9; let best = want, bs = 1e9; for (let i = 0; i < 17; i++) { const o = Math.ceil(i / 2) * (i % 2 ? 1 : -1) * .37, y = want + o, sx = Math.sin(y), cz = Math.cos(y), a = V(p.x - cz * C.side, p.y + 1.14, p.z + sx * C.side), d = C.cast(a, -sx * .993, .12, -cz * .993, D), e = V(a.x - sx * d * .95, a.y + d * .11, a.z - cz * d * .95); let s = Math.abs(o) * .34 + (1 - d / D) * 1.3; if (!sees(z, e, h, .4, true)) s += 1.5; if (s < bs - 1e-3) { bs = s; best = y; } } return best;
}
// give the picture back to the player: glide (T seconds) or cut (T 0) to a clear view behind the robot, looking toward a point or along yaw
// is the robot in the picture?
export const inView = (g) => { const c = g.cam.s.camera, p = g.player.p; c.updateMatrixWorld(); const q = V(p.x, p.y + .7, p.z).project(c); return q.z > 0 && q.z < 1 && Math.abs(q.x) < .95 && Math.abs(q.y) < .95; };
export function release(z, { T = 1.3, toward = null, yaw = null } = {}) { const g = z.game, C = g.cam, p = g.player.p; let y = yaw ?? (toward ? Math.atan2(toward.x - p.x, toward.z - p.z) : g.robot.yaw); y = clearYaw(z, y); if (T) { const f = V(0, 0, -1).applyQuaternion(C.s.camera.quaternion); if (Math.hypot(f.x, f.z) > .1 && Math.cos(Math.atan2(f.x, f.z) - y) < -.1) T = 0; } /* never swing right round */ C.focus = C.walk = C.track = null; if (T) C.ease(null, T); else C.cut(null); C.snap(p, y, !!T); C.cur = C.dist; if (toward) C.pitch = clamp(Math.atan2(toward.y - p.y - 1.1, Math.hypot(toward.x - p.x, toward.z - p.z)) * .5 - .06, -.3, .25);
  // the keys come back when the robot can be seen, not before
  if (!T || inView(g)) { g.control = true; return; } g.control = false; const k = z.handing = (z.handing || 0) + 1, t0 = g.time; z.run((function* () { yield () => k !== z.handing || C.shot || C.track || inView(g) || g.time - t0 > T + .1; if (k === z.handing && !C.shot && !C.track) g.control = true; })()); }
// hold one frame for T seconds. ease: glide in instead of cutting. keep: leave it up for the next shot
export function* hold(z, S, T, { ease = 0, keep = false, ...o } = {}) { if (!S) return false; const C = z.game.cam; z.game.control = false; C.focus = null; if (ease) C.ease(S, ease); else C.cut(S); yield T; if (!keep) release(z, o); return true; }
// thin bars, top and bottom, for as long as the game is showing something and not listening: so nobody wonders why the keys do nothing
// How the robot feels, all the time and without being told: curious near a light it could wake, pleased when the whale is, low when its lamp is, startled by a close flash.
// A zone may set z.mood = [name, amount] for a scene. Left alone it finds something to do: it sits down by a lit lamp, or shivers in the rain.
// Left by a lit lamp for long enough, the picture settles too: the robot sitting in its light, the whale by it. Any key or push of the mouse gives the view back.
function* sitting(z, L) {
  const g = z.game, r = g.robot, C = g.cam, p = g.player.p.clone(), k = r.actK; yield 2; if (r.actK !== k || r.clipT !== 'rest' || !g.control || C.shot || z.twoUp) return; const f = r.yaw, eyes = []; for (const a of [.7, -.7, 1.2, -1.2, .3, -.3, 1.8, -1.8]) for (const q of [3, 2.2]) eyes.push(V(p.x + Math.sin(f + a) * q, p.y + .75, p.z + Math.cos(f + a) * q));
  const S = compose(z, [[p.clone().add(V(0, .4, 0)), .6, 3], [L.p, .4, 1.5]], eyes, { min: 34, max: 58, pad: 1.25, push: 0, rails: true }); if (!S || S.k < 4.4 || z.def.id === 'observatory' && z.proj && Math.hypot(z.proj.x - p.x, z.proj.z - p.z) < 4) return; /* nothing across the picture, and not where the great projector swings its arms */ z.twoUp = 'rest'; { const v = V(0, 0, -1).applyQuaternion(S.quat), u = V(0, 0, -1).applyQuaternion(C.s.camera.quaternion); if (v.x * u.x + v.z * u.z < .5) C.cut(S); else C.ease(S, 3.5); } yield 1; yield () => r.clipT !== 'rest' || !g.control || C.idle < .2; if (z.twoUp === 'rest') z.twoUp = false; if (g.control && C.shot) release(z, { T: 1.1, yaw: f });
}
// Lost? Nobody should have to walk back twice for a lamp. At a gate whose lamp is still dark the Call picture comes up after five seconds; after ten the whale goes to the lamp
// by itself, the lamp stirs, and the view turns there for a moment. Walking well past a lamp gets the smaller half of this: the whale stays behind by it and the robot looks back.
function strayed(z) {
  const g = z.game, H = g.hint, p = g.player.p, S = z.stray || (z.stray = { t: 0 }), id = z.next && z.next(), L = id ? z.light[id] : null; if (!z.winks) { z.winks = true; z.flicker = () => wink(z); /* the Call wakes the one lamp that matters, not every lamp in reach */ }
  if (S.id !== id) z.stray = Object.assign(S, { id, t: 0, near: 1e9, told: false, L: null }); if (!g.control || g.riding || g.lastCall || !g.started) { H.hurry = false; return; }
  let K = null; for (const n in z.gates) { const q = z.gates[n], k = z.light[q.key]; if (k && !k.lit && !q.open && q.box.distanceToPoint(p) < 2.6) { K = L || k; break; } } if (g.humT > g.time) S.t = Math.min(S.t, 0);
  if (K && !g.pourOn) S.t += z.dt || .016; else S.t = S.t > 0 ? Math.max(0, S.t - (z.dt || .016) * 2) : 0; H.hurry = S.t > 5 && K && K.p.distanceTo(p) > 5; /* nearer than that the pour picture comes up */ if (S.t > 10) { S.t = -7; shows(z, K); }
  if (L && !L.off && !z.isLocked(L)) { const d = L.p.distanceTo(p); S.near = Math.min(S.near, d); if (!S.told && S.near < 6 && d > S.near + 6.5) { S.told = true; shows(z, L, true); } }
}
function shows(z, L, soft = false) { const g = z.game, pet = g.pet; look(z, L.p, soft ? 2.4 : 4); wink(z, L); if (pet.g.visible && /follow|orbit/.test(pet.mode)) { if (pet.mode === 'orbit') pet.set('follow'); if (!pet.guide(L)) pet.call(L.p); } if (soft) return; z.run((function* () { const still = g.idle > 4; yield* glance(z, L.p, 2.8, false, still, true); /* nobody at the controls: stay turned that way, so that forward is the right way */ act(z, pet.g.visible ? 'beckon' : 'peer', 2.2); })()); }
function wink(z, L) { L = L || z.light[z.next()]; if (!L || L.lit || L.off || z.isLocked(L)) return 0; if (!z.game.aim && L.p.distanceTo(z.game.player.p) > 4) look(z, L.p, 2.6); z.run((function* () { yield .3; for (const [a, w] of [[.5, .09], [0, .12], [.9, .16], [.2, .1], [.7, .35], [.1, .1], [.5, .3], [0, 0]]) { L.idle = a; yield w; } L.idle = undefined; })()); return 1; }

// Sitting down on the floor, not above it: the clip rests on a folded leg nobody sees, so the body comes down the last few centimetres, onto a soft shadow
function seated(z) {
  const r = z.game.robot, D = r.m && r.m.D; if (!D) return; const on = /^(sit|rest)$/.test(D.current || '') && !z.game.riding; r.seat = damp(r.seat || 0, on ? 1 : 0, on ? 5 : 9, z.dt || .016); if (r.m.root) r.m.root.position.y = -SEAT * r.seat;
  if (!r.shade) { const n = 32, a = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const d = Math.hypot(i % n - 15.5, (i / n | 0) - 15.5) / 15.5; a[i * 4 + 3] = 255 * Math.pow(Math.max(0, 1 - d), 1.3); } const t = new THREE.DataTexture(a, n, n); t.magFilter = THREE.LinearFilter; t.needsUpdate = true; r.shade = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0 })); r.shade.position.y = .012; r.shade.renderOrder = 1; r.g.add(r.shade); r.shadeN = 0; }
  r.shade.material.opacity = .85 * r.seat; r.shade.visible = r.seat > .02 || r.shadeN++ < 3; // drawn once while nobody can tell, so it is ready
}
const SEAT = .056, level = (z, p) => { for (let i = 0; i < 9; i++) { const a = i * .785, r = i < 8 ? .36 : 0, q = z.col.ground(p.x + Math.cos(a) * r, p.y + .3, p.z + Math.sin(a) * r, .6); if (!q || Math.abs(q.y - p.y) > .035 || q.n.ny < .985) return false; } return true; };
let felt = ''; function feel(z) { strayed(z); seated(z);
  const g = z.game, r = g.robot, D = r.m && r.m.D, p = g.player.p; if (!D || !D.setMood) return; const n = z.next ? z.light[z.next()] : null; let m = z.mood || null;
  if (z.outside && G.uFlash.value.w > .75 && g.control) z.jump = z.t + .9; if (!m) m = z.t < (z.jump ?? -1) ? ['scared', .6] : g.pet.excite > .35 && g.pet.g.visible ? ['happy', .8] : r.level < .3 ? ['sad', .6] : n && !n.lit && n.p.distanceTo(p) < 6 ? ['curious', .8] : ['calm', 1]; const key = m[0] + m[1]; if (key !== felt) { felt = key; D.setMood(m[0], m[1]); }
  if (!g.control || r.dark > .1 || r.clipT || !g.player.grounded || g.idle < 9 || g.pourOn || g.riding) return; const by = Object.values(z.light).find((L) => L.lit && !L.off && L.p.distanceTo(p) < 2.6); if (by) { if (g.idle > 12 && !(z.t < z.noSeat) && (level(z, p) || !(z.noSeat = z.t + 4))) { act(z, 'rest', 600); z.run(sitting(z, by)); } } else if (z.outside && !(z.dusk > .5) && z.t > (z.cold ?? 0)) { z.cold = z.t + 15; act(z, 'shiver', 3.2); }
}
let bar = null; export function bars(z) { feel(z); const g = z.game, C = g.cam; { const D = g.robot.m && g.robot.m.D; if (D && 'autoFidget' in D) D.autoFidget = g.control; } /* never leave the player holding the controls of a picture that does not follow */ z.stuck = g.control && C.shot && !z.twoUp && !g.lastCall ? (z.stuck || 0) + (z.dt || .016) : 0; if (z.stuck > 1.2) { z.stuck = 0; release(z, { T: 1 }); } const on = !g.control && !g.takeover && !g.lastCall && !g.auto && !!(C.shot || C.track || C.focus) && z.def.id && g.started; if (!bar) { bar = document.createElement('div'); bar.id = 'bars'; const s = 'position:fixed;left:0;right:0;height:5.5vh;background:#000;pointer-events:none;transition:transform .9s cubic-bezier(.4,0,.2,1);', a = document.createElement('i'), b = document.createElement('i'); a.style.cssText = s + 'top:0;transform:translateY(-97%)'; b.style.cssText = s + 'bottom:0;transform:translateY(97%)'; bar.append(a, b); document.querySelector('#gl').after(bar); /* the first time anything opaque lies over the picture costs Chrome 40 ms: a two pixel edge, once, as the place appears, instead of in the middle of the first scene */ bar.on = false; bar.t = .5; } if (bar.t > 0 && (bar.t -= z.dt || .016) <= 0 && !bar.on) { bar.children[0].style.transform = 'translateY(-101%)'; bar.children[1].style.transform = 'translateY(101%)'; } if (bar.on !== on) { bar.on = on; bar.children[0].style.transform = on ? 'none' : 'translateY(-101%)'; bar.children[1].style.transform = on ? 'none' : 'translateY(101%)'; } }

// The whale drinks a big light and grows: it circles in, goes white-hot, swells like blown glass, cools and settles. All of it on screen.
export function* feast(z, L, to, { r = 1.6, up = 1.2, cue, then, watch = true } = {}) {
  const g = z.game, pet = g.pet, at = L.p.clone(); at.y += up; pet.show(g.player.p.clone().setY(g.player.p.y + 1.4)); g.cue(cue, { then }) || g.audio.growth(); g.cam.pull = 1.2; const tall = lengthOf(to); let shot = null; if (watch) { g.control = false; const mid = at.clone(); const see = [[L.p, 1.6], [g.player.p.clone().add(V(0, .6, 0)), 1.4]]; if (L.node) { const q = new THREE.Box3().setFromObject(L.node).getCenter(V()); if (q.distanceTo(L.p) > 1.2) see.push([q, 1.2]); } shot = stageShot(z, mid, tall * .5 + r * .45, { see, d: Math.max(4.6, tall * 1.7 + r), push: .16 }); if (shot) g.cam.cut(shot); else g.cam.focus = () => pet.p; }
  pet.set('feed', { p: at, r }); pet.w.u.uFlow.value = .001; g.audio.chirp('joy', 0, pet.len); yield 2.4; pet.excite = 1; if (shot) { /* hold still for its portrait, three-quarters on, never nose first */ const a = Math.atan2(shot.pos.x - at.x, shot.pos.z - at.z); pet.clipT = 'eat'; pet.set('hover', { p: at, yaw: a + 1.0, k: 1.8 }); } g.cam.trauma = Math.max(g.cam.trauma, .2); pet.swell(to, 4.6); yield 4.9; pet.clipT = null; g.sing() || g.audio.chirp('answer', 0, Math.min(1.8, pet.len)); pet.spin = pet.len < 3 ? 1 : 0; yield 1.4;
  if (watch) { if (shot) { g.cam.cut(null); g.cam.snap(g.player.p, g.robot.yaw); } g.cam.focus = null; g.control = true; } g.cam.pull = pet.len > 3 ? .9 : .5; pet.set('follow'); z.fed = to;
}
// While it is blown the picture leans in toward the whale, and draws back again in time for the song
function* lean(z, s, at, R) { const f0 = s.fov, q0 = s.quat.clone(), T = at.clone().lerp(V(R.x, R.y + .7, R.z), .30), q1 = q0.clone().setFromRotationMatrix(new THREE.Matrix4().lookAt(s.pos, T, V(0, 1, 0))); let t = 0; while (t < 6.4 && z.game.cam.shot === s) { const k = smooth(.2, 2.6, t) * (1 - smooth(4.7, 6.4, t)); s.fov = f0 * (1 - .40 * k); s.quat = q0.clone().slerp(q1, k); yield 0; t += z.dt; } }
// The same growth, staged: robot small in the foreground, whale beside it and well clear, the light it drinks behind. at: where the whale hangs. eyes: places for the camera, best first.
// The picture is up before the whale swells and stays until it has sung. toward: where the player looks afterwards
export function* grow(z, L, to, { at, eyes, extra = [], lead = 1.4, toward = null, max = 64, sy = 0 } = {}) {
  const g = z.game, pet = g.pet, R = V().copy(g.player.p), tall = lengthOf(to); g.control = false; pet.show(R.clone().setY(R.y + 1.4)); const wide = tall * .56, spots = [].concat(at); let S = null; for (const q of spots) { const X = compose(z, [[q, wide, 3], [R.clone().add(V(0, .55, 0)), .6, 2], ...extra], eyes, { min: 36, max, pad: 1.1, push: .07, sy }); if (X && (!S || X.k > S.k + .05)) { S = X; at = q; } } if (!S) at = spots[0]; S = S || stageShot(z, at, wide, { see: [[R.clone().add(V(0, .6, 0)), 1.6]], push: .1 }); const E = S ? S.pos : g.stage.camera.position;
  const yaw = Math.atan2(E.x - at.x, E.z - at.z) + (V().subVectors(R, at).cross(V().subVectors(E, at)).y > 0 ? -1.05 : 1.05); look(z, () => pet.p, 14); if (S) g.cam.cut(S); else g.cam.focus = () => pet.p;
  if (S) { /* the cut hides it: she drifts in from the side away from the lamp, instead of flying through it */ pet.p.copy(at).addScaledVector(V().subVectors(at, L.p).setY(0).normalize(), .5 + pet.len * .5).add(V(0, .25, 0)); pet.v.set(0, 0, 0); pet.yaw = pet.lastWy = yaw; } else if (pet.p.distanceTo(at) > 7) pet.p.copy(at).addScaledVector(V().subVectors(R, at).normalize(), 3).add(V(0, 1, 0)); pet.set('hover', { p: at, yaw, k: 2.2, v: 7 }); pet.clipT = 'eat'; pet.w.u.uFlow.value = .001; g.audio.chirp('joy', 0, pet.len); yield lead;
  pet.excite = 1; g.cam.trauma = Math.max(g.cam.trauma, .2); act(z, 'startle', 1.3); pet.swell(to, 4.6); if (S && g.cam.shot) z.run(lean(z, g.cam.shot, at, R)); yield 1.6; act(z, 'awe', 3.2); yield 3.3; pet.clipT = null; g.sing() || g.audio.chirp('answer', 0, Math.min(1.8, pet.len)); pet.spin = pet.len < 3 ? 1 : 0; yield 2.3;
  g.cam.pull = pet.len > 3 ? .9 : .5; pet.set('follow'); z.fed = to; release(z, { T: S && S.pos.distanceTo(g.stage.camera.position) < 14 ? 1.5 : 0, toward }); act(z, 'wave', 1.6);
}
// a place worth a look: the robot turns its head to it as it walks in. The view stays where the player has it. Once each
export function vista(z, id, at, T = 2.6) { const g = z.game, f = 'seen_' + id; if (z.flags[f] || !g.control || g.cam.shot || g.cam.focus) return; z.flags[f] = true; look(z, at, T + .8); }
// how much snack growth is allowed before the next big light
export const nibble = (z, L, cap, step = .014) => { const p = z.game.pet; p.w.u.uFlow.value = .001; p.nibble(step, cap); z.game.audio.chirp('joy', 0, p.len); void L; };

// the whale's own light on the world around it
export function whaleLight(z) { const p = z.game.pet; if (!p.g.visible) { z.hatchL.intensity = 0; return; } const L = Math.min(p.len, 4), k = p.glow * smooth(.05, .4, p.len) * (.8 + L * .5); z.hatchL.position.copy(p.p); z.hatchL.position.y -= .3 * L / .4 * .6; z.hatchL.distance = 5 + p.len * 1.6; z.hatchL.intensity = .95 * k * (1 + L * .5); z.glows.push({ p: p.p, r: 1.7 + p.len, c: WHALE_LIGHT, k: .3 * k }); }

// Night outdoors: no hall, no projector. o: { amb, exposure, sun, wind }
export function outdoors(z, dt, o) {
  const g = z.game, S = z.sun, P = g.player.p, fl = G.uFlash.value.w; z.outside = 1; G.uAmb.value.set(o.ambIn ?? .4, o.ambIn ?? .4, o.amb ?? 1.1); G.uHallFill.value.setRGB(0, 0, 0); G.uProjOn.value.set(0, 0, 0); g.projection.on = 0; g.sky.active = true; g.sky.m.visible = true;
  g.stage.exposure = damp(g.stage.exposure, o.exposure ?? 1.15, 1.6, dt); const v = g.stage.vol; v.uAir.value.set(0, 0, 0); v.uSunCol.value.set(0, 0, 0);
  // moonlight through the cloud, its shadow map following the robot
  const D = z.def.sun; if (D) { S.color.setHex(D.color); S.intensity = D.power + fl * (D.flash ?? .9); const q = D.size / 4; z.sunAt = z.sunAt || V(1e9); const c = z.sunC || (z.sunC = V()); c.set(Math.round(P.x / q) * q, Math.round(P.y / q) * q, Math.round(P.z / q) * q); z.sunN = (z.sunN || 0) + 1; if (!c.equals(z.sunAt) || z.sunN % (g.stage.q.name === 'low' ? 30 : 6) === 0) { z.sunAt.copy(c); S.target.position.copy(c); S.position.copy(c).addScaledVector(z.sunDir, 50); S.target.updateMatrixWorld(); S.shadow.needsUpdate = true; } }
  g.audio.outside(o.wind ?? .5);
  { const R = g.robot, D = R.m && R.m.D, k = o.lean || 0; if (D && D.setWind) D.setWind(k * (.55 + .45 * smooth(-.1, .75, Math.sin(z.t * .61) * .6 + Math.sin(z.t * 1.37 + 1) * .4)), Math.atan2(-6, -2.5) - R.yaw); } // the same wind that slants the rain
}

// Pin the robot to the whale's back, or let it off.
export function* mount(z, T = 1.1) { const g = z.game, a = g.player.p.clone(), s = V(); g.robot.squashV = 2; g.audio.hop(); yield* z.tween(T, (k) => { g.pet.seat(s); g.player.p.lerpVectors(a, s, smooth(0, 1, k)); g.player.p.y += Math.sin(k * Math.PI) * .7; g.player.v.set(0, 0, 0); g.held = true; }); g.held = false; g.riding = true; g.robot.sit = 1; g.pet.carry(g.robot); g.audio.land(2); }
export function* dismount(z, to, T = 1.1, arc = .7) { const g = z.game, a = g.player.p.clone(); g.riding = false; g.held = true; g.robot.sit = 0; g.pet.carry(null); g.audio.hop(); yield* z.tween(T, (k) => { g.player.p.lerpVectors(a, to, smooth(0, 1, k)); g.player.p.y += Math.sin(k * Math.PI) * arc; }); g.held = false; g.player.place(to); g.robot.squashV = -2; g.audio.land(2.5); }
// a camera that hangs behind and beside the whale
export const chase = (g, { back = 1.9, up = .62, side = .55, fov = 58, k = 2.2 } = {}) => { const p = V(), l = V(), want = V(); let first = true; return (cam, dt) => { const w = g.pet, L = w.len, y = w.yaw; want.set(w.p.x - Math.sin(y) * L * back - Math.cos(y) * L * side, w.p.y + L * up, w.p.z - Math.cos(y) * L * back + Math.sin(y) * L * side); if (first) { p.copy(want); l.copy(w.p); first = false; } p.lerp(want, 1 - Math.exp(-dt * k)); l.lerp(want.copy(w.p).addScaledVector(V(Math.sin(y), 0, Math.cos(y)), L * .8), 1 - Math.exp(-dt * k * 1.6)); cam.position.copy(p); cam.up.set(0, 1, 0); cam.lookAt(l); cam.fov = damp(cam.fov, fov, 2, dt); }; };

// ---- the whale's back as a bridge --------------------------------------
// Works out from the collision which way the gap runs, how wide it is and how high its edges are, so the marker only has to be roughly in it.
export function fitBridge(z, b) {
  if (b.fit) return b.fit; const c = b.p, dirs = []; const f = forwardOf(b.node); for (const a of [0, Math.PI / 2]) dirs.push(f.clone().applyAxisAngle(UP, a)); for (let i = 0; i < 12; i++) dirs.push(V(Math.cos(i / 12 * Math.PI), 0, Math.sin(i / 12 * Math.PI)));
  const edge = (d, s) => { for (let r = .2; r < 5; r += .1) { const g = z.col.ground(c.x + d.x * r * s, c.y + 2.2, c.z + d.z * r * s, 4.4, (t) => t.g === 1); if (g) return { r, y: g.y }; } return null; }; let best = null;
  dirs.forEach((d, i) => { const a = edge(d, 1), e = edge(d, -1); if (!a || !e) return; const w = a.r + e.r + (i < 2 ? -.3 : 0) + Math.abs(a.y - e.y); if (!best || w < best.w) best = { w, d, a, e }; });
  if (!best) { z.warn(`${b.id}: no floor on both sides of the gap`); best = { d: f, a: { r: 1.7, y: c.y }, e: { r: 1.7, y: c.y } }; }
  const { d, a, e } = best, A = V(c.x + d.x * a.r, a.y, c.z + d.z * a.r), E = V(c.x - d.x * e.r, e.y, c.z - d.z * e.r), mid = A.clone().add(E).multiplyScalar(.5), half = A.distanceTo(E) / 2; b.fit = { d, a: A, e: E, mid, half, y: Math.max(a.y, e.y) + .04 };
  // the walkable top: level in the middle, meeting the floor a little inside each edge, with a low invisible kerb
  const M = b.mv = new Mover(), s = V(-d.z, 0, d.x), w = .62, P = [[-half - .7, e.y + .01], [-half + .1, b.fit.y], [half - .1, b.fit.y], [half + .7, a.y + .01]], pt = (i, k, dy = 0) => V(mid.x + d.x * P[i][0] + s.x * w * k, P[i][1] + dy, mid.z + d.z * P[i][0] + s.z * w * k);
  const tri = (p, q, r, g = 0, air) => { const n = V().subVectors(q, p).cross(V().subVectors(r, p)).normalize(); M.add({ ax: p.x, ay: p.y, az: p.z, bx: q.x, by: q.y, bz: q.z, cx: r.x, cy: r.y, cz: r.z, nx: n.x, ny: n.y, nz: n.z, g, on: true, air }); };
  for (let i = 0; i < 3; i++) { const p = pt(i, -1), q = pt(i + 1, -1), r = pt(i + 1, 1), t = pt(i, 1); tri(p, r, q); tri(p, t, r); if (i === 1) for (const k of [-1, 1]) { const u = pt(i, k), v = pt(i + 1, k), uu = pt(i, k, 1.6), vv = pt(i + 1, k, 1.6); tri(u, v, vv, 1, true); tri(u, vv, uu, 1, true); } }
  M.on = false; z.col.movers.push(M); return b.fit;
}
export function* bridge(z, b) {
  const g = z.game, pet = g.pet; if (b.busy || b.crossed) return; b.busy = true; const F = fitBridge(z, b), side = Math.sign(V().subVectors(g.player.p, F.mid).dot(F.d)) || -1, yaw = Math.atan2(-F.d.x * side, -F.d.z * side), at = F.mid.clone().setY(F.y - pet.backY + .02);
  pet.set('hover', { p: at, yaw, k: 3.4, v: 14 }); const t0 = z.t; yield () => (pet.p.distanceTo(at) < .45 && pet.v.length() < .8) || z.t - t0 > 7; pet.p.copy(at); b.on = true; b.mv.on = true; pet.still = true; g.audio.chirp('curious', 0, pet.len); z.event('bridge', b);
  yield () => { const q = V().subVectors(g.player.p, F.mid); return q.dot(F.d) * -side > F.half + .75 && Math.abs(q.y) < 2.5 && g.player.grounded && !g.player.mv; };
  b.crossed = true; g.audio.chirp('joy', 0, pet.len); pet.excite = 1; yield .6; b.mv.on = false; b.on = false; b.busy = false; z.event('crossed', b);
}
// wait for a promise from inside a zone script, however it ends
export const settled = (p, limit = 1e9, z = null) => { let done = false; const t0 = z ? z.t : 0; Promise.resolve(p).then(() => { done = true; }, (e) => { console.warn('[story]', e); done = true; }); return () => done || (z && z.t - t0 > limit); };
export { lerp, clamp, smooth, damp };
