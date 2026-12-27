// Second set of effects: the limit-break kit (speed lines, impact frame, cross
// slash, aura), sigils, beam rain and the phase-transition burst.
// Same conventions as effects.js: metres, seconds, floor at y = 0, positions are copied.
import * as THREE from 'three';

const V = () => new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0), ZP = new THREE.Vector3(0, 0, 1);
const _a = V(), _b = V(), _c = V(), _d = V(), _m = new THREE.Matrix4();
const mul = (v, s) => [v.x * s, v.y * s, v.z * s];
const hotter = (v, s, w) => [v.x * s * 0.55 + w * 0.35, v.y * s * 0.55 + w * 0.35, v.z * s * 0.55 + w * 0.35];
const cooled = (v, s = 1) => [v.x * 1.1 * s, v.y * 0.45 * s, v.z * 0.3 * s];
const easeOut = (k) => 1 - (1 - k) ** 3;

// Colour grades for phaseBurst (and anything else that wants a matched set): main body colour, white-hot colour, deep shadow colour.
export const GRADES = {
  gold: { main: 0xffb030, hot: 0xfff0c0, deep: 0xff5a10 },
  crimson: { main: 0xff2a22, hot: 0xffc4a8, deep: 0x9a0018 },
  violet: { main: 0xb69cff, hot: 0xffffff, deep: 0x6a3cff },
};

export function installEffects2(api, ctx) {
  const { pools, fx, release, flash, holdLight, run, after, stream, updaters, hdr, rng, camera, screen } = ctx;
  const { sparks, glow, smoke, debris } = pools;
  const SU = screen.uniforms;
  const faceFloor = (m) => m.quaternion.setFromUnitVectors(ZP, UP);
  const faceDir = (m, n) => m.quaternion.setFromUnitVectors(ZP, n);
  const posOf = (t, out) => (t && t.isObject3D ? t.getWorldPosition(out) : out.copy(t || _a.set(0, 0, 0)));

  // =========================================================================
  // speedLines: screen-space streaks (needs vfx.screenFx in the post chain). Returns a handle:  stop()  done
  //   direction  omit for radial lines converging on the screen centre.
  //              Vector2: a screen direction (x right, y up). Vector3: a world direction, projected each frame.
  //   duration   seconds (default 0.6; Infinity = until stop())   fade seconds in and out (default 0.08)
  //   strength (default 1)   color (default white)   density (default 1)   speed (default 1)
  //   center Vector2 uv of the radial focus (default 0.5, 0.5)   clear: radius of the untouched middle, in screen heights (default 0.32)
  // =========================================================================
  let linesToken = 0;
  api.speedLines = (o = {}) => {
    const token = ++linesToken, dur = o.duration ?? 0.6, fade = o.fade ?? 0.08, st = o.strength ?? 1, t0 = ctx.time;
    hdr(o.color ?? 0xffffff, 1, SU.linesColor.value); SU.linesDensity.value = o.density ?? 1; SU.linesSpeed.value = o.speed ?? 1; SU.linesClear.value = o.clear ?? 0.32;
    if (o.center) SU.linesCenter.value.copy(o.center); else SU.linesCenter.value.set(0.5, 0.5);
    const h = { done: false, tStop: isFinite(dur) ? t0 + dur : Infinity, stop() { h.tStop = Math.min(h.tStop, ctx.time); } };
    const dir = o.direction;
    updaters.push(() => {
      if (token !== linesToken) { h.done = true; return false; }             // a newer call took over
      const now = ctx.time;
      if (dir && dir.isVector3) { _a.copy(dir).transformDirection(camera.matrixWorldInverse); SU.linesDir.value.set(_a.x, _a.y); if (SU.linesDir.value.lengthSq() < 1e-4) SU.linesDir.value.set(0, 0); }
      else if (dir && dir.isVector2) SU.linesDir.value.copy(dir); else SU.linesDir.value.set(0, 0);
      const k = Math.min(1, (now - t0) / Math.max(fade, 1e-3)) * Math.max(0, 1 - Math.max(0, now - h.tStop) / Math.max(fade, 1e-3));
      SU.lines.value = st * k;
      if (now > h.tStop + fade) { SU.lines.value = 0; h.done = true; return false; }
    });
    return h;
  };

  // =========================================================================
  // impactFrame: the picture snaps to two flat tones for a frame or three (needs vfx.screenFx in the post chain).
  //   duration seconds (default 0.07, about 2 frames at 30 fps; it always shows for at least one rendered frame)
  //   invert   false: bright things become `paper` on an `ink` field. true: ink shapes on a paper field.
  //            'alternate': flips every frame.   (default true)
  //   paper (default white)   ink (default black)   threshold: linear luminance that splits the tones (default 0.12)
  // =========================================================================
  let impactToken = 0;
  api.impactFrame = (o = {}) => {
    const token = ++impactToken, dur = o.duration ?? 0.07, inv = o.invert ?? true, t0 = ctx.time; let frames = 0;
    hdr(o.paper ?? 0xffffff, 1.0, SU.paper.value); hdr(o.ink ?? 0x000000, 1, SU.ink.value); SU.threshold.value = o.threshold ?? 0.12;   // paper stays at 1.0: under the bloom threshold, so the frame is crisp
    SU.impact.value = 1; SU.invert.value = inv === 'alternate' ? 1 : inv ? 1 : 0;
    updaters.push(() => {
      if (token !== impactToken) return false;
      frames++;
      if (inv === 'alternate') SU.invert.value = frames % 2 ? 0 : 1;
      if (ctx.time - t0 >= dur && frames >= 1) { SU.impact.value = 0; return false; }
    });
  };

  // screen dimmer used by the big set pieces (0 = normal, 1 = black)
  let dimToken = 0;
  const dimTo = (target, seconds) => { const token = ++dimToken, from = SU.dim.value; run(Math.max(seconds, 1e-3), (k) => { if (token === dimToken) SU.dim.value = from + (target - from) * k; }); };
  api.dim = (amount = 0.5, seconds = 0.2) => dimTo(amount, seconds);

  // =========================================================================
  // crossSlash: a flurry of giant slash arcs cutting through a target from every side, then one detonation.
  //   position Vector3 (the target's centre)   count (default 9)   scale (default 1; arcs are 7 to 12 m x scale)   spread metres the cuts wander off the centre (default 2.4 x scale)
  //   Every cut leaves a thin glowing scar hanging in the air; the scars all flare on the detonation.
  //   interval seconds between cuts (default 0.07)   color (default 0x7fd4ff)   finisher color (default 0xffe9b0)
  //   impactFrame: flash a two-tone frame on the detonation (default true)   onDetonate()
  // Returns { detonateAt (seconds from now), done }.
  // =========================================================================
  api.crossSlash = (o = {}) => {
    const P = (o.position || _a.set(0, 4, 0)).clone(), n = o.count ?? 9, sc = o.scale ?? 1, gap = o.interval ?? 0.07;
    const col = hdr(o.color ?? 0x7fd4ff), fin = hdr(o.finisher ?? 0xffe9b0), h = { done: false, detonateAt: n * gap + 0.28 };
    const toCam = camera.position.clone().sub(P).normalize(), P0 = P.clone(), spread = o.spread ?? 2.4 * sc, tDet = ctx.time + h.detonateAt;
    const cut = (i) => {
      P.copy(P0).add(_b.set(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(i === 0 ? 0 : 2 * spread));
      // a random cut plane that mostly faces the camera, so the arc reads as a line across the target
      const nrm = toCam.clone().add(_b.set(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(1.1)).normalize();
      const u = _c.set(rng() - 0.5, rng() - 0.5, rng() - 0.5).cross(nrm).normalize().clone(), w = V().crossVectors(u, nrm).normalize();
      const R = (7 + rng() * 5) * sc, arc = 1.5 + rng() * 0.7, dir = rng() < 0.5 ? 1 : -1, dur = 0.08, seed = rng() * 10;
      const C = P.clone().addScaledVector(u, -R * 0.985).addScaledVector(nrm, (rng() - 0.5) * 0.8 * sc);
      const quat = new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(w, nrm, u.clone().negate()));   // local -Z = u: the arc's middle passes through the target
      const cres = (rIn, rOut, intensity, cone, linger, cs) => { const m = fx('crescent', dur * (1 + linger)); m.position.copy(C); m.quaternion.copy(quat); const d = m.userData; d.uA.set(ctx.time, dur, intensity, linger); d.uB.set(arc, rIn, rOut, dir); d.uC.copy(col).multiplyScalar(cs); d.uD.set(cone, 0, 0, seed + rIn); };
      cres(R * 0.84, R, 1.5, 0, 5.5, 1.6); cres(R * 0.94, R * 1.005, 1.0, 0.5, 4.2, 1.3); cres(R * 0.94, R * 1.005, 1.0, -0.5, 4.2, 1.3);
      // the cut line itself: a thin white stroke straight across, which stays as a scar and flares when everything goes off
      const L = R * 0.95, ln = fx('beam'), tCut = ctx.time; ln.userData.uP0.copy(P).addScaledVector(w, -L * dir); ln.userData.uP1.copy(P).addScaledVector(w, L * dir);
      ln.userData.uC.copy(col).multiplyScalar(1.5); ln.userData.uB.set(0.4 * sc, 0, 0, seed); ln.userData.uA.set(ctx.time, 0.04 * sc, 1, 240);
      updaters.push(() => {
        const a = ctx.time - tCut, b = ctx.time - tDet, d = ln.userData;
        if (b > 0.16) { release(ln); return false; }
        const hit = Math.max(0, 1 - a / 0.2) ** 2, flare = b > 0 ? 1 - b / 0.16 : Math.max(0, 1 + b / 0.1) ** 2;
        d.uA.z = 0.28 + 0.9 * hit + 1.6 * flare; d.uA.y = sc * (0.012 + 0.03 * hit + 0.03 * flare);
      });
      const base = { shape: 'line', position: ln.userData.uP0, position2: ln.userData.uP1 };
      sparks.emit({ ...base, count: 260, radius: [0, 0.2], axial: [-4, 30 * dir], speed: [0, 6], life: [0.18, 0.6], size: [0.02, 0.05], color: hotter(col, 6, 1.4), colorEnd: mul(col, 1.2), drag: 2.4, gravity: 0.4 });
      glow.emit({ ...base, count: 120, radius: [0, 0.4], speed: [0, 2], life: [0.4, 1.2], size: [0.03, 0.09], sizeEnd: 0.3, color: mul(col, 3), colorEnd: mul(col, 0.8), drag: 2, turbulence: 7 });
      sparks.emit({ count: 90, position: P, radius: [0, 0.6 * sc], dir: w.clone().multiplyScalar(dir), spread: 0.5, speed: [8, 40], life: [0.15, 0.5], size: [0.025, 0.06], color: hotter(col, 7, 2), colorEnd: mul(col, 1.5), drag: 2.5 });
      flash(P, col, 120, 0.12);
      if (i % 3 === 0) { const m = fx('distRing', 0.25); m.position.copy(P); m.quaternion.copy(camera.quaternion); m.scale.setScalar(9 * sc); m.userData.uA.z = 0.9; m.userData.uB.x = 0.12; }
    };
    for (let i = 0; i < n; i++) after(i * gap, () => cut(i));
    after(h.detonateAt, () => {
      if (o.impactFrame !== false) api.impactFrame({ duration: 0.06, invert: 'alternate' });
      let m = fx('flare', 0.5); m.position.copy(P0); m.scale.setScalar(34 * sc); m.userData.uC.copy(fin); m.userData.uB.set(1.8, 1.4, 1.2, 0); m.userData.uA.z = 3;
      P.copy(P0); m = fx('dome', 0.55); m.position.copy(P); m.userData.uA.set(ctx.time, 0.55, 2.6, rng() * 9); m.userData.uB.set(11 * sc, 0.5, 40, 0); m.userData.uC.copy(fin);
      for (const [d, s2, th] of [[0.35, 26, 0.1], [0.55, 40, 0.05]]) { m = fx('ring', d); m.position.copy(P); m.quaternion.copy(camera.quaternion); m.scale.setScalar(s2 * sc); m.userData.uC.copy(fin).multiplyScalar(2.6); m.userData.uB.set(th, 0.05, 0.5, 0); }
      m = fx('distRing', 0.5); m.position.copy(P); m.quaternion.copy(camera.quaternion); m.scale.setScalar(44 * sc); m.userData.uA.z = 3; m.userData.uB.x = 0.1;
      sparks.emit({ count: 3200, position: P, radius: [0, 1.2 * sc], speed: [6, 60], speedPow: 1.8, life: [0.3, 1.5], size: [0.02, 0.06], color: hotter(fin, 7, 1.5), colorEnd: cooled(fin, 1.4), gravity: 0.8, drag: 1.5, colorVar: 0.6 });
      sparks.emit({ count: 60, position: P, speed: [70, 130], life: [0.08, 0.18], size: [0.08, 0.16], color: hotter(fin, 7, 3), drag: 4 });           // long hit lines
      glow.emit({ count: 1400, position: P, radius: [0, 3 * sc], speed: [1, 14], life: [0.8, 3.2], size: [0.03, 0.1], sizeEnd: 0.3, color: mul(fin, 4), colorEnd: cooled(fin), drag: 1.4, turbulence: 7, gravity: -0.05 });
      glow.emit({ count: 5, position: P, radius: [0, 0.5], life: [0.2, 0.35], size: [9 * sc, 14 * sc], sizeEnd: 1.4, color: mul(fin, 0.25), colorVar: 0.1 });
      smoke.emit({ count: 14, position: P, radius: [0, 2 * sc], speed: [2, 9], life: [0.9, 2.0], size: [1.4 * sc, 2.6 * sc], sizeEnd: 2.2, color: mul(fin, 0.14), colorEnd: [0.04, 0.04, 0.045], drag: 2.2 });
      flash(P, fin, 3200, 0.5);
      if (o.onDetonate) o.onDetonate();
      after(0.6, () => { h.done = true; });
    });
    return h;
  };

  // =========================================================================
  // aura: the charged state. Energy rises around a character and a sigil turns under their feet. Returns a handle:
  //   stop()   intensity (settable, 0..1+)   done
  //   target Object3D (followed every frame) or Vector3 (feet)   color (default 0x7fd4ff)   radius (default 1.1)   height (default 2.6)
  // =========================================================================
  api.aura = (o = {}) => {
    const col = hdr(o.color ?? 0x7fd4ff), R = o.radius ?? 1.1, H = o.height ?? 2.6, P = V(), top = V(), seed = rng() * 10; posOf(o.target, P);
    const h = { done: false, intensity: 1, stop() { live = false; } }; let live = true, k = 0;
    const sig = api.sigil({ position: P, radius: R * 1.9, color: o.color ?? 0x7fd4ff, spin: 1.1, layers: 1, motes: false, fadeIn: 0.35 });
    const shell = fx('shell'), shell2 = fx('shell'), pool = fx('glowDecal'), light = holdLight();
    shell.userData.uC.copy(col); shell2.userData.uC.copy(col); pool.userData.uC.copy(col);
    if (light) light.l.color.setRGB(col.x, col.y, col.z).multiplyScalar(1 / Math.max(col.x, col.y, col.z, 1e-3));
    const rise = stream('glow', { rate: 0, shape: 'ring', position: P, axis: UP, radius: [R * 0.3, R], height: 0.3, axial: [1.2, 4.5], tangent: [0.5, 2.5], life: [0.5, 1.3], size: [0.03, 0.09], sizeEnd: 0.2, color: mul(col, 3.5), colorEnd: mul(col, 1), drag: 0.6, turbulence: 4 });
    const streaks = stream('sparks', { rate: 0, shape: 'ring', position: P, axis: UP, radius: [R * 0.5, R * 1.05], axial: [5, 13], tangent: [1, 4], life: [0.25, 0.6], size: [0.02, 0.045], color: hotter(col, 5, 1.2), colorEnd: mul(col, 1.2), drag: 0.8 });
    const wisps = stream('glow', { rate: 0, shape: 'ring', position: P, axis: UP, radius: [0, R * 0.7], height: 0.2, axial: [1.5, 3.5], life: [0.35, 0.7], size: [0.5, 0.9], sizeEnd: 0.5, color: mul(col, 0.05), colorVar: 0.3 });
    updaters.push((dt) => {
      posOf(o.target, P); k = Math.min(1, Math.max(0, k + (live ? dt / 0.35 : -dt / 0.3))); const I = k * h.intensity;
      sig.set(P); top.copy(P).setY(P.y + H * 0.5);
      shell.position.copy(P); shell2.position.copy(P); shell.scale.set(R * 0.75, H, R * 0.75); shell2.scale.set(R * 1.05, H * 0.8, R * 1.05);
      shell.userData.uB.set(H, 3.2, 0.75, seed); shell2.userData.uB.set(H * 0.8, -2.1, 0.8, seed + 3); shell.userData.uA.set(0, 0, 0.2 * I, 5); shell2.userData.uA.set(0, 0, 0.14 * I, 3.5);
      pool.position.set(P.x, P.y + 0.03, P.z); pool.scale.set(R * 6, 1, R * 6); pool.userData.uA.set(0, 0, 0.3 * I, 0);
      if (light) { light.l.position.copy(top); light.l.intensity = 22 * I; }
      rise.rate = 260 * I; streaks.rate = 150 * I; wisps.rate = 26 * I;
      if (!live && k <= 0) { release(shell); release(shell2); release(pool); if (light) light.release(); rise.stop(); streaks.stop(); wisps.stop(); h.done = true; return false; }
    });
    const stop0 = h.stop; h.stop = () => { stop0(); sig.stop(); };
    // ignition pop
    let m = fx('ring', 0.4); m.position.copy(P).setY(P.y + 0.05); faceFloor(m); m.scale.setScalar(R * 9); m.userData.uC.copy(col).multiplyScalar(2); m.userData.uB.set(0.08, 0.1, 0.5, 0);
    sparks.emit({ count: 300, shape: 'ring', position: P, axis: UP, radius: [0.2, R], radial: [2, 9], axial: [2, 12], life: [0.25, 0.8], size: [0.02, 0.045], color: hotter(col, 6, 1.4), colorEnd: mul(col, 1.2), drag: 2, gravity: 0.3 });
    flash(top, col, 120, 0.3);
    return h;
  };

  api.limitBreak = { speedLines: api.speedLines, impactFrame: api.impactFrame, crossSlash: api.crossSlash, aura: api.aura };

  // =========================================================================
  // sigil: a large glowing rune circle made of layered rings that turn at different rates. Returns a handle:
  //   stop() (fades out)   set(position)   done
  //   position Vector3   radius metres (default 6)   color (default 0xffb347)   spin rad/s (default 0.35; the rings turn at multiples of it, some backwards)
  //   normal   Vector3: omit for flat on the floor; give a direction for an upright one (e.g. towards the arena, behind the boss)
  //   layers   extra smaller circles stacked on it, counter-rotating, each lifted a little along the normal (default 1)
  //   duration seconds (default Infinity: until stop())   fadeIn (default 0.7: the rings draw themselves)   fadeOut (default 0.5)
  //   intensity (default 1)   motes: drifting sparks along the rim (default true)   seed: number that picks the glyphs (default random)
  // =========================================================================
  api.sigil = (o = {}) => {
    const P = (o.position || _a.set(0, 0, 0)).clone(), R = o.radius ?? 6, col = hdr(o.color ?? 0xffb347), spin = o.spin ?? 0.35, fadeOut = o.fadeOut ?? 0.5, I = o.intensity ?? 1;
    const up = !!o.normal, N = up ? o.normal.clone().normalize() : UP.clone(), layers = o.layers ?? 1, meshes = [], lift = up ? 0.35 : 0.012;
    for (let i = 0; i <= layers; i++) {
      const m = fx(up ? 'sigilUp' : 'sigil'), s = i === 0 ? 1 : 0.58 / i, u = m.userData;
      faceDir(m, N); m.scale.setScalar(R * 2 * s);
      u.uA.set(ctx.time + i * 0.12, o.fadeIn ?? 0.7, I * (i === 0 ? 1 : 0.8), rng() * 6.28); u.uB.set(spin * (i % 2 ? -1.7 : 1), 0, fadeOut, o.seed != null ? o.seed + i * 7.3 : rng() * 50); u.uC.copy(col);
      m.userData.lift = (up ? 0 : 0.035) + i * lift; meshes.push(m);
    }
    const place = () => { for (const m of meshes) m.position.copy(P).addScaledVector(N, m.userData.lift); };
    place();
    const ref = Math.abs(N.y) < 0.9 ? UP : ZP;
    const motes = o.motes === false ? null : stream('glow', { rate: R * 9, shape: 'ring', position: P, axis: N, ref, radius: [R * 0.9, R * 0.98], height: 0.1, axial: [0.2, 1.4], tangent: [0.3, 1.6], life: [0.8, 2.2], size: [0.03, 0.08], sizeEnd: 0.3, color: mul(col, 3), colorEnd: mul(col, 0.6), drag: 0.5, turbulence: 2 });
    const h = {
      done: false, meshes,
      set(p) { P.copy(p); place(); },
      stop() { if (h.stopped) return; h.stopped = true; for (const m of meshes) m.userData.uB.y = ctx.time; if (motes) motes.stop(); after(fadeOut, () => { for (const m of meshes) release(m); h.done = true; }); },
    };
    if (isFinite(o.duration ?? Infinity)) after(o.duration, () => h.stop());
    return h;
  };

  // =========================================================================
  // beamRain: orbital strikes. At each position: a thin targeting line from the sky and a floor marker, then a
  // column of light with a ground burst. Returns { done, cancel() (stops strikes that have not landed) }.
  //   positions  array of Vector3 (on the floor)   delay: seconds of warning before each strike (default 1.0)
  //   stagger    seconds between one position starting and the next (default 0.09)
  //   radius     of each strike (default 2.2)   color (default 0x7fd4ff)   height the beams come from (default 45)
  //   marker     draw the floor telegraph (default true: turn it off if the game draws its own)
  //   onStrike(position, index)  called as each column lands
  // =========================================================================
  api.beamRain = (o = {}) => {
    const list = (o.positions || [new THREE.Vector3()]).map((p) => p.clone()), warn = o.delay ?? 1.0, stag = o.stagger ?? 0.09, R = o.radius ?? 2.2, Hh = o.height ?? 45;
    const colHex = o.color ?? 0x7fd4ff, col = hdr(colHex), h = { done: false, cancelled: false, cancel() { h.cancelled = true; } };
    const strike = (P, i) => {
      const seed = rng() * 10, top = P.clone().setY(P.y + Hh).add(_b.set((rng() - 0.5) * 3, 0, (rng() - 0.5) * 3)), axis = P.clone().sub(top).normalize();
      const aim = fx('beam'); aim.userData.uP0.copy(top); aim.userData.uP1.copy(P); aim.userData.uC.copy(col); aim.userData.uB.set(0.25, 0.5, 0, seed); aim.userData.uA.set(ctx.time, 0.02, 0, 120);
      const tele = o.marker === false ? null : api.telegraph({ shape: 'circle', position: P, radius: R, warn, flash: 0.25, color: colHex });
      const gather = stream('glow', { rate: 260, shape: 'ring', position: P.clone().setY(P.y + 0.15), axis: UP, radius: [R * 0.85, R * 1.1], radial: [-R / 0.5, -R / 0.6], axial: [0.3, 2], life: [0.4, 0.5], size: [0.03, 0.08], sizeEnd: 0.4, color: mul(col, 3), colorEnd: hotter(col, 4, 1.5), turbulence: 2 });
      run(warn, (k) => { aim.userData.uA.z = 0.12 + 0.5 * k * k; aim.userData.uA.y = 0.015 + 0.03 * k; gather.rate = 120 + 500 * k; });
      after(warn, () => {
        release(aim); gather.stop();
        if (h.cancelled) { if (tele) tele.cancel(); return; }
        // the column
        const beam = fx('beam'), shell = fx('shell'), dB = fx('distBeam'), q = new THREE.Quaternion().setFromUnitVectors(UP, axis), len = Hh;
        for (const m of [beam, dB]) { m.userData.uP0.copy(top); m.userData.uP1.copy(P); }
        beam.userData.uC.copy(col); dB.userData.uB.set(R * 1.6, 0, 0, seed); dB.userData.uA.w = 80;
        shell.position.copy(top); shell.quaternion.copy(q); shell.userData.uC.copy(col).multiplyScalar(1.2); shell.userData.uB.set(len, 0.9, 0, seed);
        const L = holdLight(); if (L) { L.l.color.setRGB(col.x + 0.3, col.y + 0.3, col.z + 0.3); L.l.position.copy(P).setY(P.y + 2); }
        run(0.5, (k) => {
          const open = Math.min(1, k / 0.08), I = open * (1 - k) ** 1.6, w = R * (0.25 + 0.75 * open) * (1 - k * 0.75);
          beam.userData.uB.set(Math.max(w * 1.7, 0.3), 0.1, 0, seed + 1); beam.userData.uA.set(0, w * 0.16, 0.55 * I, 110);
          shell.scale.set(w * 0.62, len, w * 0.62); shell.userData.uA.set(0, 0, 0.7 * I, 60); dB.userData.uA.z = 1.4 * I;
          if (L) L.l.intensity = 110 * I;
          if (k >= 1) { release(beam); release(shell); release(dB); if (L) L.release(); }
        });
        // ground burst
        const g = P.clone().setY(P.y + 0.06), ring = { shape: 'ring', position: g, axis: UP };
        let m = fx('flare', 0.35); m.position.copy(P).setY(P.y + 0.8); m.scale.setScalar(R * 3.4); m.userData.uC.copy(col); m.userData.uB.set(1.4, 0.8, 1.2, 0); m.userData.uA.z = 1.3;
        m = fx('ring', 0.4); m.position.copy(g); faceFloor(m); m.scale.setScalar(R * 6); m.userData.uC.copy(col).multiplyScalar(1.7); m.userData.uB.set(0.05, 0.25, 0.5, 0);
        m = fx('ring', 0.6); m.position.copy(g); faceFloor(m); m.scale.setScalar(R * 9); m.userData.uC.copy(col).multiplyScalar(0.4); m.userData.uB.set(0.12, 0.2, 0.8, 0);
        m = fx('glowDecal', 0.8); m.position.copy(P).setY(P.y + 0.03); m.scale.set(R * 6, 1, R * 6); m.userData.uC.copy(col).multiplyScalar(0.3);
        m = fx('distRing', 0.45); m.position.copy(P).setY(P.y + 0.2); faceFloor(m); m.scale.setScalar(R * 9); m.userData.uA.z = 1.6; m.userData.uB.x = 0.1;
        m = fx('crack', ctx.stays(8)); m.position.copy(P).setY(P.y + 0.012); m.rotation.y = rng() * 6.28; m.scale.set(R * 3.6, 1, R * 3.6); m.userData.uC.copy(col); m.userData.uA.set(ctx.time, ctx.stays(8), ctx.cools(1.6), 1.0); m.userData.uB.set(rng() * 20, 7, 0, 0);
        sparks.emit({ ...ring, count: 700, radius: [R * 0.2, R * 0.9], radial: [3, 22], axial: [1, 14], life: [0.3, 1.2], size: [0.02, 0.05], color: hotter(col, 6, 1.4), colorEnd: mul(col, 0.9), gravity: 1, drag: 1.3, colorVar: 0.5 });
        sparks.emit({ count: 380, position: g, radius: [0, R * 0.5], dir: UP, spread: 0.35, speed: [8, 34], life: [0.3, 1.1], size: [0.02, 0.05], color: hotter(col, 7, 2), colorEnd: mul(col, 1.1), gravity: 0.7, drag: 0.9 });
        glow.emit({ ...ring, count: 320, radius: [0, R], height: 0.4, axial: [1, 9], life: [0.8, 2.6], size: [0.03, 0.09], sizeEnd: 0.3, color: mul(col, 4), colorEnd: mul(col, 0.7), drag: 1.0, turbulence: 5, gravity: -0.08 });
        glow.emit({ count: 3, position: P.clone().setY(P.y + 1), life: [0.14, 0.22], size: [R * 2.4, R * 3.2], sizeEnd: 1.4, color: mul(col, 0.05), colorVar: 0.1 });
        smoke.emit({ ...ring, count: 16, radius: [0, R * 0.8], height: 0.4, radial: [1, 6], axial: [0.5, 3], life: [0.9, 2.0], size: [1.0, 2.0], sizeEnd: 2.2, color: [0.07, 0.075, 0.085], colorEnd: [0.03, 0.032, 0.036], drag: 2.2, gravity: -0.03 });
        debris.emit({ ...ring, count: 26, radius: [R * 0.2, R * 0.8], dir: UP, spread: 0.7, speed: [4, 13], radial: [1, 6], life: [1.6, 3], size: [0.05, 0.22], color: mul(col, 1.2), gravity: 1, drag: 0.1 });
        if (o.onStrike) o.onStrike(P, i);
      });
    };
    list.forEach((p, i) => after(i * stag, () => { if (!h.cancelled) strike(p, i); }));
    after((list.length - 1) * stag + warn + 0.6, () => { h.done = true; });
    return h;
  };

  // =========================================================================
  // phaseBurst: the phase-transition blast. Everything in the arena is drawn in to one point (the picture darkens),
  // there is a held beat, then a dome of light blows out across the arena with a shockwave and leaves motes hanging.
  //   position Vector3 (the boss's core)   color 'gold' | 'crimson' | 'violet' or { main, hot, deep } (default 'gold')
  //   radius: how far the dome and shockwave reach (default 32)   gather seconds (default 1.3)   hold seconds (default 0.3)
  //   sigil: draw a floor sigil under it while it gathers (default true)   impactFrame (default true)   onBurst()
  // Returns { burstAt (seconds from now), done }.
  // =========================================================================
  api.phaseBurst = (o = {}) => {
    const P = (o.position || _a.set(0, 5, 0)).clone(), G = typeof o.color === 'object' && o.color ? o.color : (GRADES[o.color] || GRADES.gold);
    const main = hdr(G.main), hot = hdr(G.hot), deep = hdr(G.deep), R = o.radius ?? 32, tg = o.gather ?? 1.3, th = o.hold ?? 0.3, seed = rng() * 10;
    const h = { done: false, burstAt: tg + th }, floorP = P.clone().setY(0), R0 = Math.min(R * 0.6, 20);
    // ---- gather ----
    const sig = o.sigil === false ? null : api.sigil({ position: floorP, radius: Math.min(R * 0.3, 9), color: G.main, spin: 1.4, fadeIn: tg * 0.6, motes: false });
    const flare = fx('flare'), puff = fx('distPuff'), light = holdLight();
    flare.position.copy(P); flare.userData.uC.copy(main); flare.userData.uB.set(1.2, 1.0, 1, 0.3); puff.position.copy(P); puff.userData.uA.w = seed;
    if (light) { light.l.color.setRGB(hot.x, hot.y, hot.z); light.l.position.copy(P); }
    const life = 0.62;
    const inGlow = stream('glow', { rate: 0, position: P, radius: [R0 * 0.75, R0], radial: [-R0 / life, -R0 * 0.8 / life], tangent: [2, 9], axis: UP, life: [life * 0.92, life], size: [0.05, 0.16], sizeEnd: 0.3, color: mul(deep, 3), colorEnd: hotter(main, 5, 1.5), turbulence: 4 });
    const inSpark = stream('sparks', { rate: 0, position: P, radius: [R0 * 0.8, R0 * 1.3], radial: [-R0 * 1.1 / 0.45, -R0 * 0.85 / 0.45], tangent: [3, 12], axis: UP, life: [0.4, 0.45], size: [0.03, 0.06], color: mul(main, 3), colorEnd: hotter(hot, 6, 2) });
    const inDust = stream('smoke', { rate: 0, shape: 'ring', position: floorP.clone().setY(0.4), axis: UP, radius: [R0 * 0.5, R0 * 0.9], radial: [-R0 * 0.8, -R0 * 0.5], life: [0.8, 1.1], size: [1.2, 2.4], sizeEnd: 0.6, color: [0.06, 0.06, 0.07], colorEnd: mul(main, 0.3), drag: 0.3 });
    dimTo(0.45, tg);
    run(tg, (k) => {
      const k2 = k * k;
      inGlow.rate = 900 + 6500 * k2; inSpark.rate = 300 + 3200 * k2; inDust.rate = 20 + 60 * k;
      flare.scale.setScalar(4 + 22 * k2); flare.userData.uA.set(0, 0, 0.3 + 1.9 * k2, 0); puff.scale.setScalar(10 + 26 * k); puff.userData.uA.set(0, 0, 1 + 2.5 * k, seed);
      if (light) light.l.intensity = 160 * k2;
      if (k >= 1) { inGlow.stop(); inSpark.stop(); inDust.stop(); }
    });
    // rings collapsing inward as it gathers
    for (let i = 0; i < 4; i++) after(tg * (0.15 + i * 0.2), () => {
      const m = fx('ring'); m.position.copy(P); m.quaternion.copy(camera.quaternion); m.userData.uC.copy(main).multiplyScalar(1.4); const t0 = ctx.time, d = 0.42;
      run(d, (k) => { m.scale.setScalar(R0 * 1.7 * (1 - easeOut(k)) + 0.6); m.userData.uA.set(t0 - 0.2, 1, 0.9 * Math.sin(k * Math.PI), 0); m.userData.uB.set(0.05, 0.9, 0.3, 0); if (k >= 1) release(m); });
    });
    // ---- hold: everything goes quiet and dark around one white point ----
    after(tg, () => {
      dimTo(0.72, th * 0.5);
      run(th, (k) => { flare.scale.setScalar(9 - 5 * k); flare.userData.uA.set(0, 0, 2.4 + 1.6 * k, 0); flare.userData.uC.copy(main).lerp(hot, k); puff.userData.uA.z = 3.5 * (1 - k); if (light) light.l.intensity = 160 + 200 * k; });
    });
    // ---- burst ----
    after(tg + th, () => {
      release(flare); release(puff); if (light) light.release(); if (sig) sig.stop();
      dimTo(0, 0.05);
      if (o.impactFrame !== false) api.impactFrame({ duration: 0.07, invert: 'alternate', paper: G.hot });
      let m = fx('flare', 0.45); m.position.copy(P); m.scale.setScalar(60); m.userData.uC.copy(hot); m.userData.uB.set(2.2, 1.6, 1.4, 0); m.userData.uA.z = 2.8;
      const dome = (dur, rad, I, c, bands) => { const d = fx('dome', dur); d.position.copy(P); d.userData.uA.set(ctx.time, dur, I, rng() * 9); d.userData.uB.set(rad, 1, bands, 0); d.userData.uC.copy(c); };
      dome(0.75, R * 1.05, 3.0, hot, 60); dome(1.25, R * 0.9, 2.2, main, 34); dome(1.9, R * 0.7, 1.6, deep, 18);
      api.shockwave({ position: floorP, radius: R, duration: 1.0, strength: 1.7, color: G.main });
      for (const [d, s2, t2, c] of [[0.5, 60, 0.07, hot], [0.9, 90, 0.04, main]]) { m = fx('ring', d); m.position.copy(P); m.quaternion.copy(camera.quaternion); m.scale.setScalar(s2); m.userData.uC.copy(c).multiplyScalar(2.4); m.userData.uB.set(t2, 0.03, 0.5, 0); }
      m = fx('distRing', 0.8); m.position.copy(P); m.quaternion.copy(camera.quaternion); m.scale.setScalar(90); m.userData.uA.z = 3.5; m.userData.uB.x = 0.1;
      m = fx('glowDecal', 2.2); m.position.copy(floorP).setY(0.03); m.scale.set(R * 1.6, 1, R * 1.6); m.userData.uC.copy(main).multiplyScalar(0.7);
      m = fx('crack', ctx.stays(12)); m.position.copy(floorP).setY(0.012); m.rotation.y = rng() * 6.28; m.scale.set(R * 0.9, 1, R * 0.9); m.userData.uC.copy(main); m.userData.uA.set(ctx.time, ctx.stays(12), ctx.cools(3.2), 1.0); m.userData.uB.set(rng() * 20, 9, 0, 0);
      sparks.emit({ count: 7000, position: P, radius: [0, 2], speed: [8, 70], speedPow: 1.7, life: [0.4, 2.0], size: [0.02, 0.06], color: hotter(hot, 7, 1.5), colorEnd: cooled(main, 1.5), gravity: 0.7, drag: 1.2, colorVar: 0.6 });
      sparks.emit({ count: 90, position: P, speed: [90, 160], life: [0.1, 0.22], size: [0.1, 0.2], color: hotter(hot, 8, 3), drag: 3.5 });
      glow.emit({ count: 6, position: P, radius: [0, 1], life: [0.2, 0.35], size: [16, 26], sizeEnd: 1.5, color: mul(hot, 0.14), colorVar: 0.1 });
      // lingering motes: thrown out with the dome, then they hang and drift
      glow.emit({ count: 6000, position: P, radius: [0, 3], speed: [4, 46], speedPow: 0.8, life: [2.5, 7], size: [0.03, 0.11], sizeEnd: 0.3, color: mul(main, 4.5), colorEnd: mul(deep, 1.2), drag: 1.9, turbulence: 3.5, gravity: -0.012, colorVar: 0.7 });
      glow.emit({ count: 500, position: P, radius: [0, 4], speed: [3, 30], life: [3, 7], size: [0.14, 0.3], sizeEnd: 0.4, color: mul(main, 1.6), colorEnd: mul(deep, 0.5), drag: 1.7, turbulence: 2.2, colorVar: 0.6 });
      smoke.emit({ count: 40, position: P, radius: [0, 3], speed: [4, 16], life: [1.2, 2.8], size: [2.5, 5], sizeEnd: 2.2, color: mul(main, 0.5), colorEnd: [0.035, 0.035, 0.04], drag: 1.8 });
      flash(P, hot, 5000, 0.6); flash(_c.copy(P).setY(P.y + 6), main, 1800, 1.6);
      if (o.onBurst) o.onBurst();
      after(2.2, () => { h.done = true; });
    });
    return h;
  };
}
