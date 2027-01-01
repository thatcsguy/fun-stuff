// A date: one guest (or a pair, on a double date), one shared place, a short conversation and a fade to black.
// Everything moves, but the guest is always the same single picture: camera, light and breath do the acting.
import { st, changed, save, give } from './state.js';
import { byId } from './roster.js';
import { loadDate, DATE_KEYS, PAIR_KEYS } from './love.js';
import { play, duckMusic } from './audio.js';
import { pointer } from './stage.js';
import { firstName } from './ui.js';
import { clamp } from './fx.js';

// Where each face is in the picture (share of width and height), and how much to enlarge smaller figures.
const FACE = { seraphine: [.51, .135], idris: [.475, .11], kirill: [.57, .115], minase: [.455, .105], corvin: [.45, .125, 1.05], solenne: [.45, .19], azrael: [.465, .075], yuelan: [.5, .26, 1.25], leontine: [.515, .13], thaddeus: [.49, .135], isolde: [.475, .14], dante: [.475, .1], nyx: [.49, .155, 1.1], haru: [.5, .115], marisol: [.54, .175, 1.15], silas: [.49, .155, 1.1], valkyra: [.485, .105], aurelian: [.525, .225, 1.3], ophelia: [.575, .175, 1.15], zephyr: [.56, .15, 1.05],
  bram: [.506, .08], lulu: [.48, .12], matteo: [.51, .12], noor: [.52, .1], jasper: [.48, .15, 1.05], freya: [.58, .12], elliot: [.43, .13], kaori: [.487, .11], osric: [.59, .115], pilar: [.62, .24, 1.25], dashiell: [.506, .09], mirabel: [.53, .125], tomas: [.53, .09], vesper: [.5, .105], hiroshi: [.58, .095], saffron: [.5, .2, 1.15], lucien: [.43, .1], greta: [.48, .155, 1.1], caspian: [.56, .105], roxanne: [.38, .115], emrys: [.66, .2, 1.15], celeste: [.575, .12], viktor: [.5, .1], imani: [.53, .09], finnian: [.69, .19, 1.15], zhenya: [.5, .12], rafferty: [.49, .12], odette: [.5, .115], kenji: [.49, .12], theodora: [.41, .105], bastien: [.57, .1], ximena: [.535, .14], soren: [.405, .165, 1.1], bianca: [.34, .175, 1.1], castor: [.545, .105], jolie: [.48, .105], ambrose: [.59, .095], sunniva: [.67, .23, 1.2], declan: [.64, .135], priya: [.53, .12], hollis: [.58, .185, 1.15], akemi: [.49, .1], ignatius: [.46, .125], wilhelmina: [.585, .115], malik: [.446, .09], tatiana: [.516, .095], leopold: [.47, .09], yasmin: [.37, .17, 1.1], orion: [.506, .105], coralie: [.5, .125], ezekiel: [.585, .105], momoka: [.42, .115], gideon: [.5, .085], delphine: [.44, .12], ronan: [.545, .095], safiya: [.51, .155, 1.1], benedikt: [.49, .095], electra: [.47, .155, 1.1], cassius: [.506, .1], hana: [.465, .115], augustin: [.46, .1], thorne: [.49, .15, 1.05], aleksei: [.38, .11], kieran: [.52, .105], shion: [.35, .12], percival: [.49, .135], balthazar: [.47, .095], rhett: [.516, .105], ingrid: [.516, .105], carmilla: [.487, .105], tavi: [.6, .11], nadira: [.67, .13], beatrix: [.5, .115], marguerite: [.475, .105], rosalind: [.487, .11], amaya: [.595, .13], lavinia: [.55, .105], juno: [.484, .16], sigrid: [.516, .115], emil: [.47, .105] };
// picture height and where the face goes, as shares of the screen; z is how far the background leans in
const SHOT = { wide: { h: 1.02, x: .5, y: .17, z: 1.04 }, mid: { h: 1.62, x: .5, y: .25, z: 1.12 }, near: { h: 2.25, x: .5, y: .31, z: 1.22 }, face: { h: 2.95, x: .5, y: .35, z: 1.34 } };
SHOT.eyes = SHOT.near;
// Two people: the one talking steps forward, the other stays close. x is measured from the middle, out to each one's own side.
const DUO = { wide: { h: 1.0, y: .17, z: 1.04, on: .15, off: .17, back: .97 }, mid: { h: 1.4, y: .22, z: 1.12, on: .125, off: .19, back: .92 }, near: { h: 1.85, y: .27, z: 1.2, on: .1, off: .22, back: .88 }, face: { h: 2.3, y: .3, z: 1.3, on: .075, off: .23, back: .88 } };
DUO.eyes = DUO.near;
// light colour, how it flickers, and what drifts through the air
const PLACE = {
  rooftop: ['#ff5fd0', 'neon', 'rain'], study: ['#ffab52', 'fire', 'ember'], harbor: ['#7fb8ff', 'water', 'glint'], garden: ['#ffc9dc', 'candle', 'petal'], stage: ['#ffd9a0', 'still', 'dust'],
  ballroom: ['#ff7a5c', 'candle', 'petal2'], onsen: ['#ffb08a', 'water', 'steam'], terrace: ['#ffc27a', 'still', 'petal'], suite: ['#ff8fb4', 'fire', 'dust'],
};
const DRIFT = { rain: ['#ff9be8', 70, 900, 40, 1.4, 16], ember: ['#ffb45a', 26, -60, 30, 2.2, 0], glint: ['#dff1ff', 30, -16, 14, 2, 0], petal: ['#ffc2d6', 24, 60, 46, 6, 0], petal2: ['#c2183c', 22, 60, 40, 6, 0], dust: ['#ffe9bd', 36, -12, 14, 1.7, 0], steam: ['#ffffff', 16, -46, 24, 90, 0] };
const $ = id => document.getElementById(id), esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const img = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(Error(src)); i.src = src; });

export let on = false; let cur = null;
export const leave = () => cur?.leave();
export const tapOn = () => cur?.tap();

// Resolves 'done' when the evening ran its course, 'left' if the player went home early.
export async function date(id) {
  if (on) return 'left'; on = true; const duo = id.startsWith('duo-'), e = $('date'), first = !st.dates[id];
  e.className = ''; e.innerHTML = '<div class="d-black on"></div>'; e.hidden = false; await sleep(30); let d, cast;
  try { d = await loadDate(id); const ids = duo ? d.pair.split(' ') : [id], pics = await Promise.all([...ids.map(i => img(`assets/c/${i}.webp`)), img(`assets/ui/place_${d.place}.webp`)]);
    cast = ids.map((i, k) => ({ id: i, c: byId[i], pic: pics[k], face: FACE[i] || [.5, .13], grow: (FACE[i] || [])[2] || 1, side: duo ? k * 2 - 1 : 0, now: { x: duo ? k : .5, s: 1, up: 1 }, talk: 0, voice: (byId[i].sex === 'm' ? 150 : 270) * (1 + ([...i].reduce((a, l) => a + l.charCodeAt(0), 0) % 9 - 4) * .03) })); } catch (err) { console.warn('date', err.message); e.hidden = true; on = false; throw err; }
  const [light, flick, drift] = PLACE[d.place], c = cast[0].c; let star = 0;
  e.style.setProperty('--c', c.color); e.style.setProperty('--l', light);
  e.innerHTML = `<div class="d-bg" style="background-image:url(assets/ui/place_${d.place}.webp)"></div><div class="d-glow"></div><div class="d-cast">${cast.map(p => `<div class="d-who"><img src="assets/c/${p.id}.webp" alt="${p.c.name}"></div>`).join('')}</div><canvas class="d-air"></canvas><div class="d-light"></div><div class="d-vig"></div><div class="d-eyes">${!duo && c.stars === 5 ? `<i style="background-image:url(assets/e/${id}.webp)"></i>` : '<i></i>'}</div>
    <div class="d-bar"><div class="d-spark" aria-hidden="true"></div><button class="ghost" id="dleave">Slip away</button></div><div class="d-pick" id="dpick"></div><button class="d-box" id="dbox"><b class="d-name">${firstName(c)}</b><span class="d-say" aria-live="polite"></span><i class="d-more">▼</i></button><div class="d-black on"></div><div class="d-end"></div>`;
  const q = s => e.querySelector(s), bg = q('.d-bg'), box = q('.d-box'), say = q('.d-say'), pick = q('.d-pick'), lit = q('.d-light'), glow = q('.d-glow'), black = q('.d-black'), eyes = q('.d-eyes'), name = q('.d-name'); e.querySelectorAll('.d-who').forEach((w, i) => { cast[i].el = w; });
  let over = false, spark = 0, S = duo ? DUO : SHOT, shot = S.wide, dim = 0, dimTo = 0, beat = 0, t = 0, last = performance.now(), wake = null, pressed = false;
  const now = { h: .94, y: .2, z: 1 };
  const air = q('.d-air'), g = air.getContext('2d'); let W = 0, H = 0; const size = () => { W = air.width = innerWidth; H = air.height = innerHeight; }; size(); addEventListener('resize', size);
  const [dc, dn, dv, ds, dr, slant] = DRIFT[drift], bits = Array.from({ length: st.calm ? Math.ceil(dn / 3) : dn }, () => ({ x: Math.random(), y: Math.random(), k: .4 + Math.random() * .9, p: Math.random() * 7 })), hearts = [];
  // --- every frame: lean the camera, breathe, sway, flicker
  const frame = n => {
    if (!on || cur !== self) return; requestAnimationFrame(frame); const dt = Math.min(.05, (n - last) / 1000); last = n; t += dt;
    const k = 1 - Math.exp(-2.6 * dt); for (const p of ['h', 'y', 'z']) now[p] += (shot[p] - now[p]) * k; dim += (dimTo - dim) * k * .6; beat = Math.max(0, beat - dt * 1.1);
    const still = st.calm ? .25 : 1, px = pointer.sx * still, py = pointer.sy * still, close = clamp((now.h - 1) / 2, 0, 1);
    const tall = Math.max(0, 1 - W / H);      // on a phone held upright the pair spreads out over the narrow screen
    cast.forEach((p, i) => {
      const lead = !duo || i === star, to = duo ? { x: .5 + p.side * (lead ? shot.on : shot.off) * (1 + tall * .7), s: lead ? 1 : shot.back, up: lead ? 1 : shot === S.wide ? .86 : .6 } : { x: shot.x, s: 1, up: 1 };
      for (const q in to) p.now[q] += (to[q] - p.now[q]) * k; p.talk = Math.max(0, p.talk - dt * 2.2);
      const o = i * 2.3, h = now.h * p.now.s * p.grow * H * (1 + .05 * Math.max(0, Math.sin(beat * Math.PI * 2)) * beat * still) * (1 - (duo ? tall * .22 : 0)), w = h * p.pic.width / p.pic.height, breath = Math.sin(t * 1.5 + o) * .0045 * still;
      const sx = Math.sin(t * .5 + o) * 5 * (1 + close) * still, sy = Math.sin(t * .83 + o) * 3 * still - Math.sin(p.talk * Math.PI) * 9 * still, X = p.now.x * W - p.face[0] * w + sx - px * 18 * (1 + close), Y = now.y * H - p.face[1] * h + sy + py * 9;
      p.el.style.width = p.pic.width + 'px'; p.el.style.transform = `translate(${X.toFixed(2)}px,${Y.toFixed(2)}px) rotate(${(Math.sin(t * .41 + o) * .45 * still).toFixed(3)}deg) scale(${(w / p.pic.width).toFixed(5)},${(h / p.pic.height * (1 + breath)).toFixed(5)})`;
      if (duo) { p.el.style.zIndex = lead ? 1 : 0; p.el.style.setProperty('--up', p.now.up.toFixed(3)); }
    });
    bg.style.transform = `translate(${(-px * 8).toFixed(2)}px,${(py * 4).toFixed(2)}px) scale(${(now.z + Math.sin(t * .2) * .008).toFixed(4)})`;
    const f = flick === 'fire' ? .78 + .13 * Math.sin(t * 9) * Math.sin(t * 5.3) + .09 * Math.sin(t * 2.1) : flick === 'candle' ? .84 + .09 * Math.sin(t * 6.1) * Math.sin(t * 2.7) : flick === 'neon' ? .8 + .2 * Math.sin(t * .9) : flick === 'water' ? .85 + .1 * Math.sin(t * 1.7) + .05 * Math.sin(t * 3.1) : .92;
    lit.style.opacity = ((st.calm ? .85 : f) * (1 - dim * .35)).toFixed(3); glow.style.opacity = (.55 * f + spark * .06).toFixed(3); e.style.setProperty('--dim', dim.toFixed(3)); e.style.setProperty('--beat', (beat * .6 + spark * .05).toFixed(3));
    g.clearRect(0, 0, W, H); const big = Math.min(1.4, H / 800);
    for (const b of bits) { b.y += dv * b.k * dt / H; b.x += (Math.sin(t * .7 + b.p) * ds + slant * 6) * dt / W; if (b.y > 1.1) { b.y = -.1; b.x = Math.random(); } if (b.y < -.15) { b.y = 1.1; b.x = Math.random(); } const x = (b.x % 1.1) * W, y = b.y * H, r = dr * b.k * big;
      g.fillStyle = g.strokeStyle = dc; if (drift === 'rain') { g.globalAlpha = .32 * b.k; g.lineWidth = r; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 3, y + 26 * b.k); g.stroke(); } else if (drift === 'steam') { const s = g.createRadialGradient(x, y, 0, x, y, r * 2); s.addColorStop(0, '#ffffff22'); s.addColorStop(1, '#ffffff00'); g.globalAlpha = .8; g.fillStyle = s; g.fillRect(x - r * 2, y - r * 2, r * 4, r * 4); } else if (drift[0] === 'p') { g.globalAlpha = .8; g.save(); g.translate(x, y); g.rotate(t * b.k + b.p); g.scale(1, .45 + .4 * Math.sin(t * 2 * b.k + b.p)); g.beginPath(); g.ellipse(0, 0, r, r * .62, 0, 0, 7); g.fill(); g.restore(); } else { g.globalAlpha = (.35 + .35 * Math.sin(t * 2 + b.p * 3)) * b.k; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } }
    for (let i = hearts.length; i--;) { const o = hearts[i]; o.a -= dt * .5; if (o.a <= 0) { hearts.splice(i, 1); continue; } o.y -= 130 * o.k * dt; g.globalAlpha = Math.min(1, o.a * 1.5); g.fillStyle = '#ff5f8f'; g.font = `${24 * o.k * big}px serif`; g.fillText('♥', o.x + Math.sin(t * 3 + o.p) * 12, o.y); }
  };
  const burst = n => { for (let i = 0; i < n; i++) hearts.push({ x: W * (.3 + Math.random() * .4), y: H * (.5 + Math.random() * .3), k: .6 + Math.random(), a: 1 + Math.random() * .6, p: Math.random() * 7 }); };
  const drawSpark = () => { q('.d-spark').innerHTML = '♥'.repeat(spark); };
  const press = () => { pressed = true; wake?.(); }, until = () => over ? null : new Promise(r => { wake = r; });
  const self = cur = { leave() { if (!over) { over = 'left'; wake?.(); } }, tap() { if (!pick.childElementCount) press(); } };
  box.onclick = () => self.tap(); q('#dleave').onclick = self.leave;

  async function speak(l) {
    if (over || (l.when && (spark >= l.spark) !== (l.when > 0))) return;
    if (l.who != null && l.who !== star) { star = l.who; e.style.setProperty('--c', cast[star].c.color); name.textContent = firstName(cast[star].c); } const me = cast[star];
    if (l.shot) { shot = S[l.shot] || shot; eyes.classList.toggle('on', l.shot === 'eyes'); } else eyes.classList.remove('on');
    if (l.dim) dimTo = 1; if (l.beat) { beat = 1; play('heart'); duckMusic(1.6, .35); burst(4); }
    box.classList.toggle('tell', !!l.tell); box.classList.remove('wait'); me.talk = l.tell ? 0 : 1; pressed = false; say.innerHTML = ''; const text = [...l.say], a = document.createElement('span'), b = document.createElement('span'); b.className = 'un'; say.append(a, b);
    if (l.shot === 'eyes') await Promise.race([sleep(500), until()]);
    for (let i = 1; i <= text.length && !over; i++) {
      if (pressed) i = text.length; a.textContent = text.slice(0, i).join(''); b.textContent = text.slice(i).join(''); const ch = text[i - 1];
      if (!l.tell && i % 3 === 1 && /\w/.test(ch)) play('murmur', me.voice * (.94 + Math.random() * .12)); if (i < text.length) await sleep(/[.!?…]/.test(ch) && text[i] === ' ' ? 190 : ch === ',' ? 90 : l.tell ? 20 : 26);
    }
    pressed = false; box.classList.add('wait'); await until(); box.classList.remove('wait');
  }
  async function choose(list) {
    if (over) return; let got = null; pick.innerHTML = ''; eyes.classList.remove('on');
    list.forEach((o, i) => { const b = document.createElement('button'); b.style.setProperty('--n', i); b.className = o.hot ? 'hot' : ''; b.innerHTML = `${esc(o.text)}${o.hot ? '<i>♥</i>' : ''}`; b.onclick = () => { got = o; wake?.(); }; pick.append(b); }); pick.firstChild.focus({ focusVisible: false });
    while (!got && !over) await until(); pick.innerHTML = ''; if (over) return; play('click');
    if (got.hot) { spark++; drawSpark(); burst(14); beat = 1; play('heart'); }
    for (const l of got.then) await speak(l);
  }
  requestAnimationFrame(frame);
  try {
    play('after'); await sleep(350); black.classList.remove('on'); await sleep(900); box.classList.add('on');
    for (const s of d.steps) { if (over) break; if (s.ask) await choose(s.ask); else await speak(s); }
    box.classList.remove('on'); pick.innerHTML = ''; eyes.classList.remove('on');
    if (over) { black.classList.add('on'); await sleep(700); return 'left'; }
    // --- fade to black
    q('.d-bar').classList.add('off'); shot = { ...S.face, h: S.face.h * 1.25 }; dimTo = 1; beat = 1; play('heart'); duckMusic(6, .12); await sleep(900); play('heart'); black.classList.add('slow', 'on'); await sleep(1500); play('heart'); await sleep(1500);
    const n = first ? (duo ? PAIR_KEYS : DATE_KEYS(c)) : 0; st.dates[id] = (st.dates[id] || 0) + 1; if (n) give('keys', n); if (!first) count('relived'); changed('dated', id); save();
    const end = q('.d-end'); end.innerHTML = `<div><small>The next morning</small><p>${esc(d.after)}</p>${first ? `<section><small>Keepsake</small><b>${esc(d.keepsake.name)}</b><span>${esc(d.keepsake.note)}</span></section><em><img src="assets/ui/ico_key.webp" alt="">${n} ${n > 1 ? 'keys' : 'key'}, left on ${duo ? 'the middle' : 'your'} pillow</em>` : ''}<button class="go rose" id="dhome">Back to the casino</button></div>`; end.classList.add('on'); play(first ? 'favour' : 'hello');
    const b = end.querySelector('#dhome'); b.focus({ focusVisible: false }); await new Promise(r => { b.onclick = r; self.leave = r; self.tap = () => {}; }); play('click'); return 'done';
  } finally { removeEventListener('resize', size); cur = null; on = false; e.classList.add('out'); await sleep(450); e.hidden = true; e.innerHTML = ''; }
}
