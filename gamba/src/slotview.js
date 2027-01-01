// The slot machine you see: cabinet, five shader reels, bulbs, lever, win lines.
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../lib/three/addons/geometries/RoundedBoxGeometry.js';
import { scene, SLOT_AT } from './hall.js';
import { mats, neon, sign, Bulbs, tex } from './stage.js';
import { tween, ease, wait, clamp, damp, Shower } from './fx.js';
import { STRIPS, SYM, LINES } from './rules/slot.js';
import { play } from './audio.js';
import { st } from './state.js';

const RW = .44, GAP = .035, R = 1.02, ROW = .43, CY = 2.02, Z = .56;
export const root = new THREE.Group(); root.position.set(...SLOT_AT.slice(0, 3)); root.rotation.y = SLOT_AT[3]; scene.add(root);

// --- symbol atlas
const AC = 256, atlasCv = document.createElement('canvas'); atlasCv.width = AC * 4; atlasCv.height = AC * 3;
const atlas = new THREE.CanvasTexture(atlasCv); atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 8;
export const ready = Promise.all(SYM.map((s, i) => new Promise(done => { const im = new Image(); im.onload = () => { const g = atlasCv.getContext('2d'), k = Math.min(AC * .86 / im.width, AC * .86 / im.height); g.drawImage(im, i % 4 * AC + (AC - im.width * k) / 2, Math.floor(i / 4) * AC + (AC - im.height * k) / 2, im.width * k, im.height * k); done(); }; im.onerror = done; im.src = `assets/ui/sym_${s}.webp`; }))).then(() => { atlas.needsUpdate = true; });

// --- cabinet
const bulbPts = [];
{
  const W = 3.05, H = 3.15, plate = new THREE.Shape(), hw = W / 2;
  plate.moveTo(-hw, .1); plate.lineTo(-hw, H); plate.absarc(0, H, hw, Math.PI, 0, true); plate.lineTo(hw, .1); plate.closePath();
  const ww = 5 * RW + 4 * GAP + .1, wh = 1.3, hole = new THREE.Path(); hole.moveTo(-ww / 2, CY - wh / 2); hole.lineTo(ww / 2, CY - wh / 2); hole.lineTo(ww / 2, CY + wh / 2); hole.lineTo(-ww / 2, CY + wh / 2); hole.closePath(); plate.holes.push(hole);
  const front = new THREE.Mesh(new THREE.ExtrudeGeometry(plate, { depth: .14, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 5, curveSegments: 48 }), mats.lacquer); front.position.z = Z - .1; root.add(front);
  const side = new THREE.Shape(); side.moveTo(-hw, 0); side.lineTo(-hw, H); side.absarc(0, H, hw, Math.PI, 0, true); side.lineTo(hw, 0); side.closePath();
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(side, { depth: .5, bevelEnabled: false, curveSegments: 48 }), mats.plum); body.position.z = -.75; root.add(body);
  for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(.06, H, .8), mats.plum); b.position.set(s * (hw - .03), H / 2, .1); root.add(b); }
  const arcPts = (w, h, n, z) => { const a = []; for (let i = 0; i <= n; i++) { const t = Math.PI - i / n * Math.PI; a.push(new THREE.Vector3(Math.cos(t) * w, h + Math.sin(t) * w, z)); } return a; };
  const trim = (pts, r, m) => { const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', .02), 200, r, 8), m); root.add(t); return t; };
  trim([new THREE.Vector3(-hw - .02, .1, Z + .1), new THREE.Vector3(-hw - .02, H, Z + .1), ...arcPts(hw + .02, H, 40, Z + .1), new THREE.Vector3(hw + .02, .1, Z + .1)], .055, mats.gold);
  trim(arcPts(hw - .3, H, 40, Z + .11), .025, neon('#ff3f78', 2.4, 'a'));
  trim([new THREE.Vector3(-hw + .3, H, Z + .11), new THREE.Vector3(hw - .3, H, Z + .11)], .025, neon('#ff3f78', 2.4, 'a'));
  // window frame
  const fr = new THREE.Shape(); const a = ww / 2 + .1, b = wh / 2 + .1; fr.moveTo(-a, CY - b); fr.lineTo(a, CY - b); fr.lineTo(a, CY + b); fr.lineTo(-a, CY + b); fr.closePath(); fr.holes.push(hole);
  const frame = new THREE.Mesh(new THREE.ExtrudeGeometry(fr, { depth: .06, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 3 }), mats.gold); frame.position.z = Z + .08; root.add(frame);
  // side pillars
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.075, .075, 1.62, 20), neon('#ff9ab8', 1.3, 'a')); p.position.set(s * (hw - .13), CY, Z + .1); root.add(p); for (const y of [-.86, .86]) { const c = new THREE.Mesh(new THREE.SphereGeometry(.12, 20, 14), mats.gold); c.position.set(s * (hw - .13), CY + y, Z + .1); root.add(c); } }
  const inside = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh + .5), mats.black); inside.position.set(0, CY, -.2); root.add(inside);
  // deck, buttons, tray and belly
  const deck = new THREE.Mesh(new RoundedBoxGeometry(W - .1, .16, .62, 4, .05), mats.lacquer); deck.position.set(0, 1.13, Z + .28); deck.rotation.x = .28; root.add(deck);
  const lip = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, W - .1, 12), mats.gold); lip.rotation.z = Math.PI / 2; lip.position.set(0, 1.05, Z + .6); root.add(lip);
  for (let i = 0; i < 5; i++) { const k = new THREE.Mesh(new THREE.CylinderGeometry(.12, .13, .07, 28), i === 2 ? mats.ruby : mats.pearl); k.position.set((i - 2) * .46, 1.225, Z + .3); k.rotation.x = .28; root.add(k); const g = new THREE.Mesh(new THREE.TorusGeometry(.135, .018, 8, 32), mats.gold); g.position.copy(k.position); g.rotation.x = Math.PI / 2 + .28; root.add(g); }
  const belly = new THREE.Mesh(new RoundedBoxGeometry(W - .5, .56, .1, 4, .04), mats.black); belly.position.set(0, .66, Z + .06); root.add(belly);
  const js = sign('assets/ui/sign_jackpot.webp', 2.2, .88, 1.5); js.position.set(0, .66, Z + .13); root.add(js);
  const tray = new THREE.Mesh(new THREE.CylinderGeometry(.34, .3, 1.7, 40, 1, true, -Math.PI / 2, Math.PI), new THREE.MeshPhysicalMaterial().copy(mats.gold)); tray.material.side = THREE.DoubleSide; tray.rotation.z = Math.PI / 2; tray.rotation.y = 0; tray.position.set(0, .3, Z + .16); tray.rotation.x = Math.PI / 2; root.add(tray);
  const title = sign('assets/ui/sign_title.webp', 2.5, 1.25, 1.5); title.position.set(0, H + .7, Z + .13); root.add(title);
  for (const p of arcPts(hw - .15, H, 24, Z + .1)) bulbPts.push(p.toArray());
  const bx = a + .09, by = b + .09; for (let i = 0; i <= 14; i++) { bulbPts.push([-bx + i / 14 * bx * 2, CY + by, Z + .1]); } for (let i = 14; i >= 0; i--) bulbPts.push([-bx + i / 14 * bx * 2, CY - by, Z + .1]);
}
export const bulbs = new Bulbs(bulbPts, .036, undefined, ['b', 'a']); root.add(bulbs.m);

// jackpot read-out above the reels
const jc = document.createElement('canvas'); jc.width = 768; jc.height = 112; const jt = new THREE.CanvasTexture(jc); jt.colorSpace = THREE.SRGBColorSpace;
{ const m = new THREE.Mesh(new THREE.PlaneGeometry(2.1, .3), new THREE.MeshBasicMaterial({ map: jt, color: new THREE.Color(1.5, 1.5, 1.5) })); m.position.set(0, CY + .955, Z + .12); root.add(m); const f = new THREE.Mesh(new RoundedBoxGeometry(2.2, .38, .06, 3, .03), mats.goldDark); f.position.set(0, CY + .955, Z + .075); root.add(f); }
let shown = -1;
function drawPot(v, label = 'JACKPOT') { v = Math.floor(v); const k = label + v; if (k === shown) return; shown = k; const g = jc.getContext('2d'); g.fillStyle = '#16040b'; g.fillRect(0, 0, 768, 112); g.textBaseline = 'middle'; g.font = '46px Limelight, Georgia, serif'; g.fillStyle = '#ff7fa3'; g.textAlign = 'left'; g.fillText(label, 26, 60); g.textAlign = 'right'; g.font = '68px Limelight, Georgia, serif'; g.fillStyle = '#ffd67e'; g.fillText(v.toLocaleString('en-US'), 744, 62); jt.needsUpdate = true; }

// --- reels
const ANG = ROW / R;
const patch = (() => { const H = 26, half = ANG * 1.78, p = [], uv = [], ix = [], no = []; for (let i = 0; i <= H; i++) { const a = half - i / H * half * 2; for (const s of [-.5, .5]) { p.push(s * RW, Math.sin(a) * R, Math.cos(a) * R - R); no.push(0, Math.sin(a), Math.cos(a)); uv.push(s + .5, -a / ANG); } if (i < H) { const k = i * 2; ix.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(no, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g; })();
const N = Math.max(...STRIPS.map(s => s.length));
export const reels = STRIPS.map((strip, r) => {
  const mat = new THREE.ShaderMaterial({
    uniforms: { atlas: { value: atlas }, strip: { value: Array.from({ length: N }, (_, i) => strip[i % strip.length]) }, len: { value: strip.length }, pos: { value: Math.floor(Math.random() * strip.length) + .0 }, blur: { value: 0 }, over: { value: new THREE.Vector3(-1, -1, -1) }, hot: { value: new THREE.Vector3() }, dim: { value: 0 }, tease: { value: 0 }, time: { value: 0 }, after: { value: 0 } },
    vertexShader: 'varying vec2 u; varying vec3 n; void main(){ u=uv; n=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform sampler2D atlas; uniform float strip[${N}]; uniform int len; uniform float pos,blur,dim,tease,time,after; uniform vec3 over,hot; varying vec2 u; varying vec3 n;
    vec4 sym(float p, float x, float row, vec2 dx, vec2 dy, out float hotK){ float i=floor(p+.5), f=p-i; int k=int(mod(i+float(len)*4.,float(len))); float s=strip[k]; hotK=0.;
      if(blur<.01){ int q=int(floor(row+1.5)); if(q>=0&&q<3){ float o=q==0?over.x:q==1?over.y:over.z; if(o>-.5) s=o; hotK=q==0?hot.x:q==1?hot.y:hot.z; } }
      vec2 c=vec2(x-.5,f); float z=1.+hotK*(.1+.07*sin(time*9.)); c/=z; if(abs(c.x)>.5||abs(c.y)>.5) return vec4(0.); float col=mod(s,4.), ro=floor(s/4.+.001); vec2 t=vec2((col+c.x+.5)/4., 1.-(ro+c.y+.5)/3.); return textureGrad(atlas,t,dx,dy); }
    void main(){ vec2 dx=dFdx(u)*vec2(.25,-.3333), dy=dFdy(u)*vec2(.25,-.3333); vec3 paper=mix(vec3(.98,.9,.79),vec3(.2,.07,.32),after); paper*=.86+.14*cos((u.x-.5)*2.6); vec3 c=paper; float hk=0., q;
      if(blur<.01){ vec4 t=sym(pos+u.y,u.x,u.y,dx,dy,hk); float cell=smoothstep(.47,.5,abs(fract(u.y+.5)-.5)); c=mix(c,vec3(.82,.6,.3)*(1.-.4*after),cell*.55); c=mix(c,vec3(1.,.72,.3),hk*.6); c=mix(c,t.rgb,t.a); }
      else { vec3 a=vec3(0.); for(int i=0;i<9;i++){ vec4 t=sym(pos+u.y+(float(i)/8.-.5)*blur,u.x,9.,dx,dy*(1.+blur*4.),q); a+=mix(paper,t.rgb,t.a); } c=a/9.; }
      float e=n.z; c*=pow(clamp(e,0.,1.),1.5); c*=mix(1.,.33,dim*(1.-hk)); c+=vec3(1.,.25,.5)*tease*(.12+.12*sin(time*18.)); float ed=smoothstep(.5,.46,abs(u.x-.5)); c*=mix(.35,1.,ed); c=pow(c,vec3(1.35)); gl_FragColor=vec4(c*(1.+hk*.12),1.); }`,
  });
  const m = new THREE.Mesh(patch, mat); m.position.set((r - 2) * (RW + GAP), CY, Z + .02); m.frustumCulled = false; root.add(m);
  return { m, u: mat.uniforms, strip, spin: false, v: 0 };
});
// glass and a soft top shadow
{ const g = new THREE.Mesh(new THREE.PlaneGeometry(2.42, 1.3), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;void main(){float s=smoothstep(.75,1.,u.y)*.55+smoothstep(.22,0.,u.y)*.4;float g=smoothstep(.02,.0,abs(u.x-.2-u.y*.25)-.09)*.05;gl_FragColor=vec4(vec3(g/(g+s+.001)),s+g);}' })); g.position.set(0, CY, Z + .1); root.add(g); }

// lever
const lever = new THREE.Group(); lever.position.set(1.66, 1.6, .3); root.add(lever);
{ const hub = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, .2, 30), mats.gold); hub.rotation.z = Math.PI / 2; hub.position.x = .02; lever.add(hub); }
const arm = new THREE.Group(); lever.add(arm);
{ const rod = new THREE.Mesh(new THREE.CylinderGeometry(.035, .05, 1.15, 16), mats.chrome); rod.position.set(.16, .57, 0); const ball = new THREE.Mesh(new THREE.SphereGeometry(.15, 32, 22), mats.ruby); ball.position.set(.16, 1.22, 0); const c = new THREE.Mesh(new THREE.TorusGeometry(.06, .02, 8, 24), mats.gold); c.rotation.x = Math.PI / 2; c.position.set(.16, 1.08, 0); arm.add(rod, ball, c); arm.rotation.x = .12; }
export const leverHit = arm;
let pulled = 0;
export function setLever(k) { pulled = k; arm.rotation.x = .12 + k * 1.75; }
export const pullLever = () => { play('lever'); return tween(.17, k => setLever(k), ease.out).then(() => { tween(.55, k => setLever(1 - k), ease.back); }); };

// win lines: the line runs across all five reels, and the symbols that won each get a box in the same colour
const lineMat = () => new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
export const LC = ['#ff4f86', '#ffd257', '#45e0ff', '#7dff8a', '#c58bff', '#ff9348', '#5affd8', '#ff77e1', '#fff06a', '#7aa2ff'];
const onReel = (r, k) => { const a = (1 - k) * ANG; return new THREE.Vector3((r - 2) * (RW + GAP), CY + Math.sin(a) * R, Z + .035 + Math.cos(a) * R - R); };      // r and k may fall between reels and rows
const BX = .205 / (RW + GAP), BY = .455;      // half a box, in reels and rows
let lines = [], cycle = null;
const tube = (pts, r, mat, closed = false) => { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed, 'catmullrom', closed ? .1 : 0), closed ? 72 : 14, r, 6, closed), mat); m.renderOrder = 5; root.add(m); lines.push(m); };
function clearLines() { for (const l of lines) { l.geometry.dispose(); l.material.dispose(); l.removeFromParent(); } lines = []; }
function drawLine(i, n) {
  clearLines(); const row = LINES[i], m = lineMat(); m.color.set(LC[i]).multiplyScalar(1.7);
  const at = [[-.66, row[0]], ...row.map((k, r) => [r, k]), [4.66, row[4]]];
  for (let s = 0; s < 6; s++) {      // between two symbols; a box stops the line at its edge so the symbol stays clear
    const [r0, k0] = at[s], [r1, k1] = at[s + 1], dr = r1 - r0, dk = k1 - k0, cut = Math.min(BX / dr, dk ? BY / Math.abs(dk) : 9), a = s > 0 && s <= n ? cut : 0, b = s < n ? 1 - cut : 1;
    if (b > a) tube([0, .25, .5, .75, 1].map(q => { const u = a + (b - a) * q; return onReel(r0 + dr * u, k0 + dk * u); }), .013, m);
  }
  for (let r = 0; r < n; r++) { const k = row[r], p = []; for (const [x, y] of [[-.8, -1], [0, -1], [.8, -1], [1, -.8], [1, 0], [1, .8], [.8, 1], [0, 1], [-.8, 1], [-1, .8], [-1, 0], [-1, -.8]]) p.push(onReel(r + x * BX, k + y * BY)); tube(p, .015, m, true); }
}
// Several lines take turns, so each stays readable. light = false leaves the symbols as they are (for previews).
export function showWins(wins, { extra = [], every = .9, light = true } = {}) {
  cycle = null; clearLines(); if (!wins.length) { if (light) hot(extra); return; }
  const show = () => { const w = wins[cycle.i % wins.length]; drawLine(w.line, w.n); if (light) hot([...LINES[w.line].slice(0, w.n).map((k, r) => [r, k]), ...extra]); };
  cycle = { i: 0, t: 0, every, many: wins.length > 1, show }; show();
}
// shells, moons and doors count anywhere, so they light up without a line
export const extras = q => [...(q.pearls ? q.pearlCells : []), ...(q.free ? q.moonCells : []), ...(q.doors ? q.doorCells : [])];
export function clearWins() { cycle = null; clearLines(); hot([]); }
export function hot(cells) { for (const r of reels) r.u.hot.value.set(0, 0, 0); for (const [r, k] of cells) reels[r].u.hot.value.setComponent(k, 1); const any = cells.length ? 1 : 0; for (const r of reels) r.u.dim.value = any; }
export function setWild(r, k, s = 0) { reels[r].u.over.value.setComponent(k, s); }
export function clearWilds() { for (const r of reels) r.u.over.value.set(-1, -1, -1); }

// spinning: start everything, then land the reels one at a time
let skip = false; export const skipSpin = () => { skip = true; };
export async function spinTo(stops, grid, { fast = 1, held = [] } = {}) {
  skip = false; clearWins(); clearWilds(); play('whirr');
  reels.forEach((r, i) => { if (held[i]) return; r.spin = true; r.v = 0; r.delay = i * .05 / fast; });
  const moons = [0, 0, 0, 0, 0], pearls = [0, 0, 0, 0, 0], doors = [0, 0, 0, 0, 0]; let m = 0, p = 0, d = 0;
  grid.forEach((c, i) => { moons[i] = m; pearls[i] = p; m += c.filter(x => x === 9).length; p += c.filter(x => x === 8).length; doors[i] = d; d += c.filter(x => x === 10).length; });
  const hold = async s => { for (let t = 0; t < s && !skip; t += .03) await wait(30); };
  await hold(.5 / fast);
  for (let i = 0; i < 5; i++) {
    if (held[i]) continue;
    const r = reels[i], tease = (moons[i] === 2 && i === 4) || (doors[i] === 2 && i === 3) || (pearls[i] >= 2 && i >= 3 && m + p > 2 && fast < 1.5);
    if (tease && !skip) { bulbs.mode = 'spin'; play('tease'); r.u.tease.value = 1; await hold(1.35); r.u.tease.value = 0; } else if (i) await hold(.2 / fast);
    const target = stops[i] + 1; r.spin = false; r.u.blur.value = 0; const from = target + 2.4;
    const land = tween(.34 / fast, k => { r.u.pos.value = from + (target - from) * k; }, ease.back).then(() => { r.u.pos.value = target; });
    setTimeout(() => { play('reel', i); const c = grid[i]; if (c.includes(9)) play('special', moons[i]); else if (c.includes(10)) play('special', doors[i]); else if (c.includes(8)) play('pearl'); }, 150 / fast);
    if (!held.slice(i + 1).includes(false) && (i === 4 || held.length)) await land;
  }
  bulbs.mode = 'chase';
}
// bump one reel by a single symbol
export async function nudge(r, d, stop) { const u = reels[r].u.pos, a = stop - d + 1; clearWins(); play('nudge', d); await tween(.24, k => { u.value = a + d * k; }, ease.back); u.value = stop + 1; }
export const reelTop = (r, y) => world((r - 2) * (RW + GAP), CY + y, Z + .16);
export const buttonAt = r => world((r - 2) * .46, 1.225, Z + .36);
export const shower = new Shower(scene, new THREE.CylinderGeometry(.075, .075, .018, 20), mats.gold, 300);
const wp = new THREE.Vector3();
export const world = (x, y, z) => root.localToWorld(wp.set(x, y, z)).clone();
export function coins(n) { shower.spray(Math.min(150, n), world(0, .5, Z + .4), { up: 3.4, out: 1.3, z: 1.6 }); }
export function rain(n) { shower.spray(n, world(0, 4.6, 1), { up: 0, out: .4, z: .4, rain: 5 }); }
let pot = st.pot; export const potLabel = { text: 'JACKPOT', value: null };
let after = 0; export const mood = { after: 0 };
export function update(dt, t) {
  bulbs.update(dt); shower.update(dt); after = damp(after, mood.after, 4, dt);
  pot = Math.abs(st.pot - pot) > 2000 ? st.pot : damp(pot, st.pot, 2, dt); drawPot(potLabel.value ?? pot + .5, potLabel.text);
  for (const r of reels) { r.u.time.value = t; r.u.after.value = after; if (r.spin) { if ((r.delay -= dt) > 0) continue; r.v = Math.min(26, r.v + dt * 120); r.u.pos.value -= r.v * dt; if (r.u.pos.value < 0) r.u.pos.value += r.strip.length; r.u.blur.value = r.v * .028; } }
  if (cycle?.many && (cycle.t += dt) > cycle.every) { cycle.t = 0; cycle.i++; cycle.show(); }
  for (const l of lines) l.material.opacity = .8 + .2 * Math.sin(t * 7);
}
