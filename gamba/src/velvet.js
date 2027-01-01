// The Velvet Floor: the key, the lamps, the doors, and the full-screen reveals.
import * as THREE from 'three';
import * as hall from './hall.js';
import { camera, tex, dropTex, mats, view, pointer, setScene, fade, bloom, onResize, neon, renderer, grade } from './stage.js';
import { Drift, tween, ease, clamp, damp, lerp, wait } from './fx.js';
import { play, duckMusic } from './audio.js';
import { byId } from './roster.js';
import { st } from './state.js';

export const RC = { 3: '#58b8ff', 4: '#c47bff', 5: '#ffc94d' };
const $ = id => document.getElementById(id);
let hurry = false; export const skip = () => { hurry = true; };
const W = async ms => { const e = performance.now() + ms; while (performance.now() < e && !hurry) await wait(16); };
const tw = (s, f, e) => tween(hurry ? .06 : s, f, e);

// ------------------------------------------------------------ the door
const keyM = new THREE.Group(); keyM.visible = false; hall.door.add(keyM);
{ const s = new THREE.Shape(); s.moveTo(0, -.12); s.bezierCurveTo(-.24, .03, -.13, .2, 0, .08); s.bezierCurveTo(.13, .2, .24, .03, 0, -.12); const h = new THREE.Path(); h.moveTo(0, -.06); h.bezierCurveTo(-.13, .03, -.07, .11, 0, .04); h.bezierCurveTo(.07, .11, .13, .03, 0, -.06); s.holes.push(h);
  const b = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: .03, bevelEnabled: true, bevelSize: .01, bevelThickness: .01, bevelSegments: 3 }), mats.gold); b.rotation.y = Math.PI / 2; b.rotation.order = 'YXZ'; b.position.z = .42; b.rotation.set(Math.PI / 2, 0, 0); b.position.set(0, .015, .5);
  const r = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .42, 14), mats.gold); r.rotation.x = Math.PI / 2; r.position.z = .2; const t1 = new THREE.Mesh(new THREE.BoxGeometry(.018, .08, .03), mats.gold); t1.position.set(0, -.045, .04); const t2 = t1.clone(); t2.position.z = .09; t2.scale.y = .7; const j = new THREE.Mesh(new THREE.SphereGeometry(.03, 16, 12), mats.ruby); j.position.z = .4; keyM.add(b, r, t1, t2, j); }
const setLamp = (i, c, k = 2.6) => hall.lamps[i].material.color.set(c).multiplyScalar(k);
export function resetDoor() { hall.leaves.forEach(l => { l.rotation.y = 0; }); hall.lamps.forEach(l => l.material.color.set('#3a2024')); hall.doorGlow.material.color.set('#000'); hall.crack.scale.x = 1; hall.crack.material.uniforms.c.value.set('#ffd27a'); hall.doorL.color.set('#ffb35c'); hall.doorL.intensity = 8; hall.lock.visible = true; hall.lock.rotation.z = 0; keyM.visible = false; }
export async function openDoor(results, golden) {
  hurry = false; const best = Math.max(...results.map(r => r.stars)), n = results.length, k = keyM; resetDoor();
  const lockP = new THREE.Vector3(0, hall.lock.position.y + .06, .2); k.visible = true; k.scale.setScalar(golden ? 2.3 : 1.9);
  await tw(.75, t => { k.position.set(lerp(1.5, 0, t), lerp(-.4, lockP.y, t) + Math.sin(t * Math.PI) * .7, lerp(4.4, .5, t)); k.rotation.set(.62 * t, (1 - t) * 7, (1 - t) * 3); }, ease.out);
  await tw(.18, t => { k.position.z = lerp(.5, lockP.z - .1, t); }, ease.in); play('keyIn'); await W(160);
  play('keyTurn'); await tw(.34, t => { k.rotation.z = -t * Math.PI / 2; hall.lock.rotation.z = -t * Math.PI / 2; }, ease.back);
  // lamps, one a pull; a gold one sometimes hides as violet until the last moment
  const slots = n === 1 ? [4, 5] : results.map((_, i) => i), sneaky = best === 5 && Math.random() < .45;
  await W(150);
  for (let i = 0; i < n; i++) { const s = results[i].stars, show = s === 5 && sneaky ? 4 : s; (n === 1 ? slots : [i]).forEach(l => setLamp(l, RC[show])); play('lamp', show); if (show === 5) { fade.flash = .35; hall.cheer(10); } await W(show === 5 ? 520 : show === 4 ? 230 : 120); }
  const u = hall.crack.material.uniforms; const seen = sneaky ? 4 : best; u.c.value.set(RC[seen]); hall.doorL.color.set(RC[seen]);
  play('riser', hurry ? .3 : 1.5); const shake = best === 5 ? .03 : .012;
  await tw(1.35, t => { u.a.value = .4 + t * 2.4; hall.crack.scale.x = 1 + t * 2; hall.doorL.intensity = 8 + t * 60; hall.door.position.x = (Math.random() - .5) * shake * t; }, ease.in);
  if (sneaky && !hurry) { play('slash'); fade.flash = .9; fade.ab = .03; u.c.value.set(RC[5]); hall.doorL.color.set(RC[5]); results.forEach((r, i) => r.stars === 5 && (n === 1 ? slots : [i]).forEach(l => setLamp(l, RC[5], 4))); play('lamp', 5); hall.cheer(30); await W(750); }
  hall.door.position.x = 0; hall.lock.visible = false; k.visible = false; play('doors'); const gc = new THREE.Color(RC[best]), cz = camera.position.z, cy = camera.position.y; driving = true;
  await tw(1.15, t => { hall.leaves[0].rotation.y = -t * 1.75; hall.leaves[1].rotation.y = t * 1.75; u.a.value = 2.8 * (1 - t); hall.doorGlow.material.color.copy(gc).lerp(new THREE.Color('#fff'), t * .7).multiplyScalar(.6 + t * 2.6); camera.position.z = lerp(cz, hall.DOOR_AT[2] + .9, ease.in(t)); camera.position.y = lerp(cy, hall.DOOR_AT[1] + 2, t); fade.flash = clamp((t - .55) * 2.4); }, ease.inOut);
  play('flash'); fade.flash = 1; driving = false; await W(120);
}
export let driving = false;

// ------------------------------------------------------- reveal scene
const S = new THREE.Scene(); S.background = new THREE.Color('#07030a');
const cam = new THREE.PerspectiveCamera(30, 1, .1, 60); cam.position.z = 10; const VH = 2 * 10 * Math.tan(Math.PI / 12);
const MASK = `uniform float rev, mode; uniform vec2 res; uniform vec3 color;
 float hs(vec2 p){ return fract(sin(dot(p,vec2(27.1,61.7)))*43758.5); }
 float mk(){ vec2 s=gl_FragCoord.xy/res; vec2 p=(s-.5)*vec2(res.x/res.y,1.); if(mode<.5){ vec2 q=p*1.15; q.y+=.05; q.y-=sqrt(abs(q.x))*.36; return clamp(length(q)*.92,0.,1.); }
  if(mode<1.5){ float b=floor((s.x*.8+s.y*.55)*7.); float along=s.y*.6+(1.-s.x)*.4; return clamp(abs(mod(b,2.)-along)*.55+hs(vec2(b,1.))*.45,0.,1.); }
  if(mode<2.5){ vec2 g=p*9.; g=vec2(g.x+g.y,g.x-g.y); vec2 i=floor(g); return clamp(length(i/9.)*.42+hs(i)*.4,0.,1.); }
  float a=atan(p.x,p.y)/6.2832+.5; return clamp(fract(a+length(p)*.45)*.8+length(p)*.18,0.,1.); }
 vec4 reveal(vec4 c){ float m=mk(), e=rev*1.12-m; if(e<0.) return vec4(0.); float g=smoothstep(.1,0.,e)*step(rev,.985); return vec4(mix(c.rgb,color*2.4+.4,g),c.a); }`;
const uni = o => ({ map: { value: null }, rev: { value: 1 }, mode: { value: 0 }, res: { value: new THREE.Vector2(1, 1) }, color: { value: new THREE.Color() }, time: { value: 0 }, ...o });
const bgM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: uni({ dim: { value: 0 }, off: { value: new THREE.Vector4(1, 1, 0, 0) } }), vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: MASK + `uniform sampler2D map; uniform float dim,time; uniform vec4 off; varying vec2 u; void main(){ vec2 q=u*off.xy+off.zw; vec3 c=texture2D(map,q).rgb; vec3 b=vec3(0.); for(int i=0;i<8;i++){ float a=float(i)*.785; b+=texture2D(map,q+vec2(cos(a),sin(a))*vec2(.004,.007)).rgb; } c=mix(c,b/8.,.75); float v=smoothstep(1.05,.25,length(u-.5)); c*=mix(.5,1.,v)*(1.-dim); c+=c*color*.12; gl_FragColor=reveal(vec4(c,1.)); if(gl_FragColor.a<.01) discard; }` });
const bg = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), bgM); bg.position.z = -4; bg.renderOrder = 0; S.add(bg);
const rayM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { color: { value: new THREE.Color() }, a: { value: 0 }, time: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform vec3 color; uniform float a,time; varying vec2 u; void main(){ float r=length(u)*2., t=atan(u.y,u.x); float k=pow(.5+.5*sin(t*11.+time*.35),3.)*.6+pow(.5+.5*sin(t*17.-time*.5+1.),5.)*.7; float f=k*smoothstep(1.,.12,r)*smoothstep(.0,.2,r)+exp(-r*5.)*1.1; gl_FragColor=vec4(color*f*a,1.); }` });
const rays = new THREE.Mesh(new THREE.PlaneGeometry(13, 13), rayM); rays.position.z = -1.4; rays.renderOrder = 1; S.add(rays);
// the suit emblem ring
const EM = {}; const SUIT = { H: '♥', S: '♠', D: '♦', C: '♣' };
function emblem(s) { if (EM[s]) return EM[s]; const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); g.translate(512, 512); g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 3; for (const [r, w] of [[490, 3], [474, 8], [400, 2], [388, 2], [262, 2]]) { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
  for (let i = 0; i < 72; i++) { g.save(); g.rotate(i / 72 * 6.2832); g.lineWidth = i % 6 ? 2 : 6; g.beginPath(); g.moveTo(0, -400); g.lineTo(0, i % 6 ? -414 : -436); g.stroke(); g.restore(); } g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '52px serif'; for (let i = 0; i < 12; i++) { g.save(); g.rotate((i + .5) / 12 * 6.2832); g.fillText(SUIT[s], 0, -440); g.restore(); } for (let i = 0; i < 8; i++) { g.save(); g.rotate(i / 8 * 6.2832); g.lineWidth = 2; g.beginPath(); g.moveTo(-60, -262); g.lineTo(0, -386); g.lineTo(60, -262); g.stroke(); g.restore(); } g.font = '330px serif'; g.globalAlpha = .9; g.fillText(SUIT[s], 0, 14); return EM[s] = new THREE.CanvasTexture(c); }
const emM = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, opacity: 0 }); const em = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), emM); em.position.z = -1; em.renderOrder = 2; S.add(em);
// the character, with two ghosts that slide into place on a five-star
const charVS = `uniform float time, live; varying vec2 u; void main(){ u=uv; vec3 p=position; float e=abs(uv.x-.5)*2.; float up=uv.y; float w=live*(e*e*.9+.1)*(.35+.65*sin(up*3.1416)); p.x+=(sin(time*1.15+up*5.)*.006+sin(time*2.1+up*9.)*.0022)*w; p.y+=sin(time*1.5)*.0035*live*smoothstep(.35,.85,up); p.x+=sin(time*.8)*.0025*live*up; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`;
const charM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: uni({ live: { value: 1 }, sil: { value: 0 }, shine: { value: -1 }, foil: { value: 0 }, glow: { value: 0 }, op: { value: 1 } }), vertexShader: charVS,
  fragmentShader: MASK + `uniform sampler2D map; uniform float sil,shine,foil,glow,op,time; varying vec2 u; void main(){ vec4 t=texture2D(map,u); float a=t.a; vec3 c=t.rgb;
   if(glow>.01){ float o=0.; for(int i=0;i<12;i++){ float q=float(i)*.5236; o+=texture2D(map,u+vec2(cos(q)*.011,sin(q)*.0075)).a; } o/=12.; c=mix(color*1.7+.15,c,a); a=max(a,o*glow*.85); }
   float d=u.x*.55+u.y; float s=exp(-pow((d-shine)*9.,2.)); c+=(vec3(.9)+color*.3)*s*.75*t.a; if(foil>.01){ float h=d*3.2+time*.18; vec3 r=.5+.5*cos(6.2832*(h+vec3(0.,.33,.67))); float l=dot(c,vec3(.3,.6,.1)); c+=r*foil*.13*smoothstep(.35,.9,l)*t.a; }
   c=mix(c,color*.0+vec3(.025,.008,.03),sil); gl_FragColor=reveal(vec4(c,a*op)); if(gl_FragColor.a<.004) discard; }` });
const cg = new THREE.PlaneGeometry(1, 1, 16, 40), ch = new THREE.Mesh(cg, charM); ch.renderOrder = 5; S.add(ch);
const ghosts = [-1, 1].map(s => { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { map: { value: null }, color: { value: new THREE.Color() }, a: { value: 0 }, time: { value: 0 }, live: { value: 0 } }, vertexShader: charVS, fragmentShader: 'uniform sampler2D map;uniform vec3 color;uniform float a;varying vec2 u;void main(){vec4 t=texture2D(map,u);gl_FragColor=vec4((color*.8+t.rgb*.5)*t.a*a,1.);}' }); const g = new THREE.Mesh(cg, m); g.renderOrder = 4; g.position.z = -.3; S.add(g); return { g, m, s }; });
// eyes cut-in
const eyeM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { map: { value: null }, color: { value: new THREE.Color() }, open: { value: 0 }, slide: { value: 0 }, time: { value: 0 }, ar: { value: 3 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform sampler2D map; uniform vec3 color; uniform float open,slide,time,ar; varying vec2 u; float hs(float p){return fract(sin(p*91.7)*43758.5);} void main(){ float y=(u.y-.5)*2.; float edge=open*(.82+.0*u.x)-abs(y+ (u.x-.5)*.18); if(edge<0.) discard; vec2 q=vec2((u.x-.5)*min(1.,ar/3.)*.9+.5+slide*.05,(u.y-.5)*.9+.5); vec3 c=texture2D(map,q).rgb; float l=floor(u.y*70.), s=step(.86,hs(l+floor(time*26.)))*smoothstep(.25,.5,abs(u.x-.5)); c+=color*s*.9; c=mix(color*2.2+.3,c,smoothstep(0.,.045,edge)); gl_FragColor=vec4(c,1.); }` });
const eye = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), eyeM); eye.position.z = 1; eye.renderOrder = 20; eye.visible = false; S.add(eye);

let cur = null, back = null, front = null, t0 = 0, zoom = { v: 1 }, showing = false;
export const isShowing = () => showing;
function layout() {
  if (!cur) return; cam.aspect = view.aspect; cam.updateProjectionMatrix(); const vw = VH * view.aspect; const pr = renderer.getPixelRatio(); for (const m of [bgM, charM]) m.uniforms.res.value.set(view.w * pr, view.h * pr);
  const bh = VH * 1.4 * 1.14, bw = bh * view.aspect; bg.scale.set(bw, bh, 1); const ia = 16 / 9, a = bw / bh; if (a > ia) bgM.uniforms.off.value.set(1, ia / a, 0, (1 - ia / a) / 2); else bgM.uniforms.off.value.set(a / ia, 1, (1 - a / ia) / 2, 0);
  const im = charM.uniforms.map.value?.image; if (im) { const ar = im.width / im.height, five = cur.stars === 5; let h = VH * (view.portrait ? .98 : five ? 1.34 : 1.26); if (view.portrait) h = Math.min(h, vw * 1.5 / ar); cur.h = h; cur.x = view.portrait ? 0 : vw * .13; cur.y = view.portrait ? VH * (view.aspect > .52 ? -.04 : -.01) : VH / 2 - h / 2 - VH * .035; ch.scale.set(h * ar, h, 1); ch.position.set(cur.x, cur.y, 0); em.position.x = rays.position.x = cur.x; em.position.y = rays.position.y = view.portrait ? .5 : .2; em.scale.setScalar(VH * (view.portrait ? .72 : 1.02)); }
  eye.scale.set(vw * 1.02 * .9, VH * (view.portrait ? .26 : .5), 1); eyeM.uniforms.ar.value = eye.scale.x / eye.scale.y;
}
onResize.add(layout);
const urls = c => [`assets/c/${c.id}.webp`, `assets/b/${c.id}.webp`, ...(c.stars === 5 ? [`assets/e/${c.id}.webp`] : [])];
export const preload = ids => Promise.all(ids.flatMap(id => urls(byId[id])).map(u => tex(u).then(t => renderer.initTexture(t)).catch(() => {})));
export const unload = ids => ids.forEach(id => urls(byId[id]).forEach(dropTex));
async function mount(c) {
  const [t, b, e] = await Promise.all(urls(c).map(u => tex(u).catch(() => null))); cur = c; const col = new THREE.Color(c.color);
  charM.uniforms.map.value = t; bgM.uniforms.map.value = b; for (const m of [charM, bgM, rayM, eyeM]) m.uniforms.color.value.copy(col); emM.map = emblem(c.suit); emM.color.copy(col).multiplyScalar(1.3); emM.needsUpdate = true;
  ghosts.forEach(g => { g.m.uniforms.map.value = t; g.m.uniforms.color.value.copy(col); g.m.uniforms.a.value = 0; }); eyeM.uniforms.map.value = e; eye.visible = false;
  back?.dispose(); front?.dispose(); const five = c.stars === 5, vw = VH * view.aspect;
  back = new Drift(c.fx, c.color, five ? 90 : 46, [vw * 1.35, VH * 1.4, 3], five ? .3 : .24); back.mesh.position.z = -1.8; back.mesh.renderOrder = 3; S.add(back.mesh); front = new Drift(c.fx, c.color, five ? 26 : 10, [vw * .9, VH * .5, 2], .42); front.mesh.position.set(0, -VH * .3, 3); front.mesh.renderOrder = 10; S.add(front.mesh); for (const d of [back, front]) d.mat.depthTest = false; front.mat.uniforms.alpha.value = .85;
  const mode = { H: 0, S: 1, D: 2, C: 3 }[c.suit]; charM.uniforms.mode.value = bgM.uniforms.mode.value = mode; charM.uniforms.foil.value = 0; charM.uniforms.shine.value = -1; charM.uniforms.sil.value = 0; charM.uniforms.glow.value = five ? .75 : .45; charM.uniforms.op.value = 1; bgM.uniforms.dim.value = 0; layout(); zoom.v = 1;
}
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
function words(c, { isNew, copies, showcase }) {
  const el = $('rv'); el.className = `on s${c.stars}${showcase ? ' full' : ''}`; el.style.setProperty('--c', c.color);
  const ps = c.sex; el.innerHTML = `<div class="rv-panel"><div class="rv-stars">${'<i>★</i>'.repeat(c.stars)}</div><h2 class="rv-name">${c.name.split(' ').map(w => `<span class="w">${[...w].map(l => `<b>${esc(l)}</b>`).join('')}</span>`).join(' ')}</h2><p class="rv-title"><em class="${c.suit}">${SUIT[c.suit]}</em> ${esc(c.title)}</p><div class="rv-card"><p class="rv-vibe">${esc(c.vibe)}</p><p class="rv-bio">${esc(c.bio)}</p><p class="rv-likes"><span>Likes</span> ${esc(c.likes)}</p></div><p class="rv-quote">${esc(c.greet)}</p><div class="rv-tags">${showcase ? '' : isNew ? '<span class="new">New guest</span>' : ''}<span class="hearts" title="Hearts grow when the same guest visits again">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= copies ? 'on' : ''}">♥</i>`).join('')}</span></div></div>`;
}
const uiStep = k => $('rv').classList.add(k);
export async function showcase(c) { hurry = true; bloom.threshold = 1; bloom.strength = .3; await mount(c); setScene(S, cam); showing = true; charM.uniforms.rev.value = bgM.uniforms.rev.value = 1; rayM.uniforms.a.value = c.stars === 5 ? .3 : .12; emM.opacity = c.stars === 5 ? .16 : 0; charM.uniforms.foil.value = (st.owned[c.id] || 0) >= 5 ? 1.6 : c.stars === 5 ? 1 : 0; words(c, { copies: st.owned[c.id] || 0, showcase: true }); ['p1', 'p2', 'p3'].forEach(uiStep); hurry = false; }
export async function reveal(c, info) { hurry = false; bloom.threshold = 1; bloom.strength = .3; await mount(c); setScene(S, cam); showing = true; words(c, info); return c.stars === 5 ? five(c) : four(c); }
async function four(c) {
  const u = charM.uniforms, b = bgM.uniforms; u.rev.value = b.rev.value = 0; rayM.uniforms.a.value = 0; emM.opacity = 0; fade.flash = 0; play('four');
  tw(.7, t => { b.rev.value = t; }, ease.out); await W(140); tw(.5, t => { u.rev.value = t; rayM.uniforms.a.value = t * .16; zoom.v = lerp(1.13, 1, t); }, ease.out); back.explode(7); uiStep('p1'); await W(330); uiStep('p2'); tw(1, t => { u.shine.value = -.3 + t * 2; }); await W(500); u.rev.value = b.rev.value = 1; uiStep('p3'); hurry = false;
}
async function five(c) {
  const u = charM.uniforms, b = bgM.uniforms; u.rev.value = b.rev.value = 0; u.sil.value = 1; rayM.uniforms.a.value = 0; emM.opacity = 0; zoom.v = 1; back.mesh.visible = front.mesh.visible = false;
  // 1. dark, and the suit's emblem draws itself
  play('riser', hurry ? .3 : 1.5); await tw(.5, t => { fade.flash = 1 - t; }, ease.out); fade.flash = 0;
  tw(1.3, t => { emM.opacity = t * .85; em.rotation.z = (1 - t) * 3.2; em.scale.setScalar(VH * (view.portrait ? .72 : 1.02) * (1.9 - .9 * t)); }, ease.out); await W(1150); play('heart'); await W(380);
  // 2. the eyes
  if (eyeM.uniforms.map.value) { eye.visible = true; play('slash'); fade.ab = .02; tw(1.35, (_, k) => { eyeM.uniforms.slide.value = k * 2 - 1; }); emM.opacity = .15; await tw(.16, t => { eyeM.uniforms.open.value = t; }, ease.out); await W(980); await tw(.13, t => { eyeM.uniforms.open.value = 1 - t; }, ease.in); eye.visible = false; }
  // 3. silhouette against the light
  play('slash'); fade.flash = 1; b.rev.value = u.rev.value = 0; await W(40); u.mode.value = 0; u.rev.value = 1; u.glow.value = 1; tw(.4, t => { fade.flash = 1 - t; }, ease.out);
  tw(1.15, t => { zoom.v = 1.65 - .25 * t; rayM.uniforms.a.value = .5 + t * .9; }, ease.out); emM.opacity = .35; await W(960);
  // 4. everything at once
  play('five'); fade.flash = 1; fade.ab = .035; u.mode.value = b.mode.value; u.rev.value = 0; u.sil.value = 0; back.mesh.visible = front.mesh.visible = true; back.explode(16); front.explode(11); bloom.strength = .8;
  tw(.55, t => { fade.flash = 1 - t; }, ease.out); tw(1, t => { b.rev.value = t; }, ease.out); tw(.85, t => { u.rev.value = t; }, ease.out);
  tw(1.3, t => { zoom.v = lerp(1.32, 1, t); rayM.uniforms.a.value = lerp(1.4, .34, t); emM.opacity = lerp(.8, .16, t); bloom.strength = lerp(.8, .3, t); ghosts.forEach(g => { g.m.uniforms.a.value = (1 - t) * .75; g.off = (1 - t) * 3.4 * g.s; }); }, ease.out);
  await W(620); uiStep('p1'); if (!hurry) for (let i = 0; i < 5; i++) setTimeout(() => play('star', i), i * 130); await W(500); uiStep('p2'); u.foil.value = 1; tw(1.3, t => { u.shine.value = -.3 + t * 2; }); await W(900); u.rev.value = b.rev.value = 1; u.sil.value = 0; back.mesh.visible = front.mesh.visible = true; eye.visible = false; uiStep('p3'); hurry = false;
}
export function hide() { showing = false; cur = null; setScene(hall.scene); $('rv').className = ''; $('rv').innerHTML = ''; back?.dispose(); front?.dispose(); back = front = null; bloom.strength = .4; bloom.threshold = .86; }
let shineT = 4;
export function update(dt, t) {
  fade.ab = damp(fade.ab, 0, 5, dt); if (!showing || !cur) return;
  for (const m of [bgM, charM, rayM, eyeM]) m.uniforms.time.value = t; back?.update(dt); front?.update(dt); if (front) front.mesh.visible = back.mesh.visible;
  const px = pointer.sx, py = pointer.sy; cam.position.x = px * .28; cam.position.y = py * .16; cam.lookAt(0, 0, -1.5); const z = zoom.v; ch.position.x = cur.x * (2 - z) + px * -.05; ch.position.y = cur.y - (z - 1) * cur.h * .36; ch.scale.y = cur.h * z; const im = charM.uniforms.map.value?.image; if (im) ch.scale.x = ch.scale.y * im.width / im.height;
  ghosts.forEach(g => { g.g.position.set(ch.position.x + (g.off || 0), ch.position.y, -.3); g.g.scale.copy(ch.scale); g.g.visible = g.m.uniforms.a.value > .01; }); em.rotation.z += dt * .05;
  if ((shineT -= dt) < 0 && cur.stars === 5) { shineT = 6; tween(1.4, k => { charM.uniforms.shine.value = -.3 + k * 2; }); }
}
