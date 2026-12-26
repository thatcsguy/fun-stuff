// Everything round the game: the title picture, the lamp that fills while a place loads, pause and settings, progress, the end, and what to say when
// something goes wrong. A plain script that runs before the game's modules, so the picture is up long before they are. The game itself only switches
// #load, #start, #pause and #again on and off; this watches those and draws. ?nomenu=1, or a ?beat=, leaves the picture out. See README, "Menus".
(() => {
  const $ = (s) => document.querySelector(s), Q = new URLSearchParams(location.search), B = document.body, on = (n, f, o) => addEventListener(n, f, o), off = (s) => $(s).classList.contains('off');
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('hatchling.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { v === null ? localStorage.removeItem('hatchling.' + k) : localStorage.setItem('hatchling.' + k, JSON.stringify(v)); } catch { /* private window */ } } };
  const test = ['beat', 'zone', 'grey', 'room', 'nomenu'].some((k) => Q.has(k)), plain = Q.has('beat') || Q.has('nomenu'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const G = () => window.game, live = () => { const g = G(); return !!(g && g.ready && g.started && !g.loading && !g.ended); };
  let lost = null; try { lost = JSON.parse(sessionStorage.getItem('hatchling.resume')); if (!(lost && lost.zone && Date.now() - lost.at < 9e5)) lost = null; } catch { /* nothing kept */ }

  // ---- how far the player has come: the place, no finer
  const place = test ? null : store.get('place', null), later = place && /^(city|tower)$/.test(place.zone) ? place : null;
  const keep = () => { if (test || !live()) return; const z = G().zone && G().zone.def.id; if (z && (!keep.z || keep.z !== z)) { keep.z = z; store.set('place', { zone: z, at: Date.now() }); } };
  window.ui = { saved: () => (later ? later.zone : null) };

  // ---- the picture
  let pic = null; const focus = () => (innerWidth > innerHeight * 1.1 ? [.06, .8] : [.27, .6]);
  function picture() {
    if (plain) return; stopPicture(); const cv = document.createElement('canvas'); cv.className = 'moving'; const k = Math.min(devicePixelRatio || 1, 1.5), size = () => [innerWidth * k, innerHeight * k], m = { base: new URL('ui/', location.href).href, size: size(), focus: focus(), calm }, T = { size }; pic = T; $('#title').append(cv);
    const say = (e) => { if (pic !== T) return; if (e === 'shown') cv.classList.add('on'); else { T.send = () => {}; cv.remove(); $('.still').src = 'ui/title-1.webp'; } };
    try { const w = new Worker('js/title.js'), o = cv.transferControlToOffscreen(); w.onmessage = (e) => say(e.data); w.onerror = () => say('none'); w.postMessage({ ...m, canvas: o }, [o]); T.send = (d) => { w.postMessage(d); if (d.stop) setTimeout(() => w.terminate(), 200); }; }
    catch { T.send = () => {}; const s = document.createElement('script'); s.src = 'js/title.js'; s.onload = () => { if (pic !== T) return; const f = titlePicture({ ...m, canvas: cv }, say); if (f) { T.send = f; f({ fill: shown }); } }; document.head.append(s); }
    T.send({ fill: shown }); T.cv = cv;
  }
  function stopPicture() { const p = pic; pic = null; if (p) { p.send({ stop: true }); p.cv.remove(); } }
  on('resize', () => pic && pic.send({ size: pic.size(), focus: focus() }));
  on('mousemove', (e) => { if (!pic) return; const x = e.clientX / innerWidth, y = e.clientY / innerHeight; pic.send({ look: (x - .36) / .42, at: [x * 2 - 1, y * 2 - 1] }); });

  // ---- light running into the lamp. What has really arrived and been made ready, never a guess
  let shown = 0; const fill = (k) => { if (k <= shown && k) return; shown = k; B.style.setProperty('--k', k.toFixed(3)); if (pic) pic.send({ fill: k }); };
  on('hatchling:load', (e) => { fill(e.detail); }); // the whole load, 0 to 1, bytes and all: js/slice.js counts it

  // ---- which screen this is. The game switches the elements; the rest follows from them
  let was = '', ending = false, begun = false;
  function look() {
    const loading = !off('#load'), start = !off('#start'), paused = !off('#pause'), s = !off('#again') ? 'trouble' : ending ? 'end' : !begun ? 'title' : loading ? 'between' : paused ? 'paused' : 'play';
    B.classList.toggle('ready', start); B.classList.toggle('first', !begun && !ending); $('#fresh').hidden = !(start && s === 'title' && later && !lost); if (s === was && !(start && !look.start)) { look.start = start; return; } look.start = start; const old = was; was = s; B.dataset.at = s;
    if (s === 'between') { if (old !== 'trouble') { shown = 0; fill(0); } } else if (start) fill(1);
    if (s === 'paused') openPause(); if (s === 'play') { sound(); if (!document.hasFocus() && !Q.has('beat')) setTimeout(away, 0); } menu.at = 0;
    if ((s === 'title' || s === 'end') && start) for (const t of [0, 60, 700]) setTimeout(() => { if (!off('#start') && document.activeElement !== $('#fresh')) $('#start').focus({ preventScroll: true }); }, t); // it cannot take the keys until it has begun to show
  }
  const left = () => { // the start lamp was pressed
    if (begun && !ending) return; begun = true; const p = pic; if (p) { p.send({ out: true }); setTimeout(() => { if (pic === p) stopPicture(); }, 1900); } if (ending) { B.classList.add('leaving'); setTimeout(() => B.classList.remove('leaving'), 1300); } ending = false; $('#start span').textContent = 'Begin'; sound();
  };
  const W = new MutationObserver(() => { const g = G(); if (g && g.started && off('#start') && !(ending && g.ended && !g.leaving)) left(); look(); }); for (const s of ['#load', '#start', '#pause', '#again']) W.observe($(s), { attributes: true, attributeFilter: ['class'] });
  on('hatchling:end', () => { store.set('place', null); keep.z = null; stopPicture(); ending = true; $('#start span').textContent = 'Play again'; look(); }); // the picture behind the name is the game itself: js/closing.js
  if (lost || later) { $('#start span').textContent = 'Continue'; }
  // the still is up already; it starts to move once the game has timed the graphics card, so as not to spoil that measurement
  if (plain) B.classList.add('plain'); else { const t0 = performance.now(), go = () => { if (begun || ending) return; if ((G() && G().pick) || performance.now() - t0 > 3000) picture(); else setTimeout(go, 30); }; go(); }

  // start over instead of going on
  const anew = (zone) => { const g = G(); try { g.audio.calm = 1; g.stage.bloom = 1; g.music.silence(.6); if (g.audio.quiet) g.audio.quiet = 0; } catch { /* no sound */ } if (zone === 'observatory') { g.hint.reset(); g.calls = undefined; } g.back = null; g.pet.setGrowth(0); g.robot.goDark && (g.robot.dark = g.robot.darkT = 0); g.goto(zone); };
  $('#fresh').addEventListener('click', () => { const g = G(); if (!g || !g.ready || g.loading) return; store.set('place', null); g.started = true; g.audio.start(); g.input.lock(); $('#start').classList.add('off'); left(); anew('observatory'); });

  // ---- pause and settings
  const vol = { mus: store.get('music', 1), fx: store.get('effects', 1) };
  function sound() { const g = G(), a = g && g.audio; if (!a || !a.ok) return; try { g.music.bus().gain.value = vol.mus * vol.mus; if (a.fx) a.fx.gain.value = vol.fx * vol.fx; } catch { /* no sound */ } }
  for (const k of ['mus', 'fx']) { const e = $('#' + k); e.value = vol[k]; e.addEventListener('input', () => { vol[k] = +e.value; store.set(k === 'mus' ? 'music' : 'effects', vol[k]); sound(); paint(e); }); }
  const paint = (e) => e.style.setProperty('--v', (e.value - e.min) / (e.max - e.min)); $('#sens').addEventListener('input', (e) => paint(e.target));
  const NAME = { low: 'low', med: 'medium', high: 'high' }; let builtWith = null;
  function tiers() { const g = G(), q = g && g.quality; if (!q) return; for (const b of $('#tiers').children) { const me = b.dataset.q === q.choice; b.setAttribute('aria-checked', me); b.tabIndex = me ? 0 : -1; if (b.dataset.q === 'auto') b.textContent = q.choice === 'auto' ? `Auto (${NAME[q.now]})` : 'Auto'; } $('#later').textContent = builtWith && builtWith !== q.now ? 'Some of it changes at the next place.' : ''; }
  $('#tiers').addEventListener('click', (e) => { const n = e.target.dataset.q; if (!n) return; if (!builtWith) builtWith = G().quality.now; G().quality = n; tiers(); if (G().stage) { const g = G(); g.stage.render(); } });
  on('hatchling:load', (e) => { if (e.detail >= 1) builtWith = G() && G().qName; });
  let inv = store.get('invert', false); $('#inv').addEventListener('click', () => { inv = !inv; store.set('invert', inv); switches(); });
  const switches = () => { $('#inv').setAttribute('aria-checked', inv); $('#full').setAttribute('aria-checked', !!document.fullscreenElement); if (G() && G().input) G().input.invert = inv; };
  $('#full').addEventListener('click', async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else { await document.documentElement.requestFullscreen(); if (navigator.keyboard && navigator.keyboard.lock) await navigator.keyboard.lock(['Escape']); } } catch { /* not allowed here */ } switches(); }); on('fullscreenchange', switches);
  let sure = 0; const calmOver = () => { sure = 0; $('#over').textContent = 'Start from the beginning'; }; $('#over').addEventListener('blur', calmOver);
  $('#redo').addEventListener('click', () => { const g = G(), z = g.zone.def.id; g.pause(false); anew(z); }); $('#over').addEventListener('click', () => { if (!sure) { sure = 1; $('#over').textContent = 'Press again to start over'; return; } calmOver(); G().pause(false); anew('observatory'); });
  let H = null; import(new URL('js/hint.js', location.href).href).then((m) => { H = m; keys(); }, () => {});
  function keys() {
    if (!H) return; const { PIC, svg, mouse, key, arrow, D, A } = H, i = B.classList.contains('pad') ? 1 : 0, L = '#d9d2c3', wave = (x, a) => arrow(x, 46, a), stick = PIC.walk[1];
    const lookPic = [svg(104, 92, `<g transform="translate(20 0)">${mouse(0).replace(/<\/?svg[^>]*>/g, '').replace(/<path class="hot"[^>]*>/, '')}</g>${wave(8, -90)}${wave(96, 90)}`), stick], runPic = [svg(116, 56, key(4, 4, 108, 48, `<path d="M58 16 L72 30 H64 V40 H52 V30 H44 Z" fill="#2a1806" stroke="none"/>`, true)), svg(104, 72, `<path d="M20 60 V34 C20 14 34 8 52 8 S84 14 84 34 V60 Z" fill="${D}"/><path class="hot" d="M34 60 V38 C34 28 42 24 52 24 S70 28 70 38 V60 Z" fill="${A}" stroke="none"/>`)];
    $('#keys').innerHTML = [['Walk', PIC.walk[i]], ['Look', lookPic[i]], ['Run', runPic[i]], ['Hop', PIC.hop[i].replace('d="M78', 'stroke="#2a1806" d="M78')], ['Pour light', PIC.pour[i]], ['Call', PIC.call[i]]].map(([n, p]) => `<figure>${p.replace(/class="hot"/g, '').replace(/^<svg/, `<svg style="--w:${+/width="(\d+)"/.exec(p)[1]}"`)}<figcaption>${n}</figcaption></figure>`).join('');
  }
  function openPause() { G().pb = true; /* the press that stopped the game must not start it again */ calmOver(); keys(); tiers(); switches(); for (const e of document.querySelectorAll('.sheet input[type=range]')) paint(e); $('#resume').focus({ preventScroll: true }); }
  // the browser refuses the mouse for a second after Esc: ask again until it agrees, or at the next key
  let again = 0; const relock = () => { const g = G(); if (!again || !live() || g.paused || g.input.locked || g.input.usedPad || Q.has('nolock')) { again = 0; return; } if (performance.now() > again) return; g.input.lock(); setTimeout(relock, 350); };
  let resumedAt = false;
  on('keydown', (e) => { const g = G(); if (resumedAt && live() && !g.paused && e.code !== 'Escape' && !e.repeat) { if (g.input.locked || Q.has('nolock')) resumedAt = false; else g.input.lock(); } if (g && g.audio && g.audio.ok && g.audio.c.state === 'suspended') g.audio.c.resume(); });
  new MutationObserver(() => { if (off('#pause') && live()) { resumedAt = true; again = performance.now() + 2600; setTimeout(relock, 350); /* however it was resumed: button, Esc, P or pad */ const g = G(); g.input.padPrev = Array(20).fill(true); } }).observe($('#pause'), { attributes: true, attributeFilter: ['class'] });

  // looking away stops the game and its sound
  const away = () => { const g = G(); if (live() && !g.paused && !Q.has('beat') && !Q.has('nomenu')) g.pause(true); }; on('blur', () => { if (document.activeElement && document.activeElement.tagName === 'IFRAME') return; away(); });
  document.addEventListener('visibilitychange', () => { const g = G(); if (!g || !g.audio || !g.audio.ok) return; if (document.hidden) g.audio.c.suspend(); else if (!g.paused) g.audio.c.resume(); /* paused: the sound clock waits for the player too */ });

  // ---- the menus by keys and by pad: up and down between things, left and right to change one
  const menu = { at: 0, items() { const s = was; return [...(s === 'paused' ? document.querySelectorAll('#resume, #redo, #over, .sheet input[type=range], #tiers [aria-checked=true], #inv, #full') : s === 'trouble' ? [$('#again')] : B.classList.contains('ready') ? [$('#start'), $('#fresh')] : [])].filter((e) => !e.hidden && e.offsetParent !== null || e.id === 'start').sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left); },
    move(d) { const L = this.items(); if (!L.length) return; const y = (e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; }, rows = []; for (const e of L) { const r = rows.find((q) => Math.abs(y(q[0]) - y(e)) < 14); r ? r.push(e) : rows.push([e]); } const i = rows.findIndex((r) => r.includes(document.activeElement)); rows[i < 0 ? 0 : (i + d + rows.length) % rows.length][0].focus(); },
    along(d) { const L = this.items(), i = L.indexOf(document.activeElement); if (i >= 0 && L[i + d]) { const a = L[i].getBoundingClientRect(), b = L[i + d].getBoundingClientRect(); if (Math.abs(a.top + a.height / 2 - b.top - b.height / 2) < 14) L[i + d].focus(); } },
    side(d) { const e = document.activeElement; if (!e) return; if (e.type === 'range') { e.value = +e.value + d * (e.id === 'sens' ? .1 : .05); e.dispatchEvent(new Event('input')); } else if (e.dataset.q) { const T = [...$('#tiers').children], n = T[Math.max(0, Math.min(3, T.indexOf(e) + d))]; if (n !== e) { n.click(); n.focus(); } } else this.along(d); } };
  const nav = (e) => { const c = e.code, k = { ArrowUp: ['move', -1], ArrowDown: ['move', 1], ArrowLeft: ['side', -1], ArrowRight: ['side', 1] }[c]; B.classList.remove('pad'); if (k) { menu[k[0]](k[1]); e.preventDefault(); } if (c !== 'Escape' && !(c === 'KeyP' && was === 'paused')) e.stopPropagation(); };
  $('#pause').addEventListener('keydown', nav); $('#fresh').addEventListener('keydown', nav); $('#start').addEventListener('keydown', (e) => { if (/^Arrow/.test(e.code)) nav(e); });
  on('keydown', (e) => { if (was === 'paused' && !$('#pause').contains(document.activeElement) && /^(Arrow|Tab)/.test(e.code)) { $('#resume').focus(); e.preventDefault(); } if (e.key.length || e.code) usePad(false); }); on('mousemove', (e) => { if (Math.hypot(e.movementX, e.movementY) > 3) usePad(false); });
  function usePad(v) { if (B.classList.contains('pad') === v) return; B.classList.toggle('pad', v); if (was === 'paused') keys(); }
  let pp = [], rep = 0; const pads = () => { try { return [...(navigator.getGamepads ? navigator.getGamepads() : [])].find((p) => p && p.connected && p.axes.length >= 2) || null; } catch { return null; } };
  function padLoop(now) {
    requestAnimationFrame(padLoop); const p = pads(); if (!p) return; const b = p.buttons.map((q) => q.pressed || q.value > .5), x = p.axes[0] || 0, y = p.axes[1] || 0, any = b.some(Boolean) || Math.hypot(x, y) > .3; if (any) { usePad(true); note(); } const old = pp, hit = (i) => b[i] && !old[i]; pp = b; if (was === 'play' || was === 'between' || !old.length) return;
    const dy = b[12] || y < -.55 ? -1 : b[13] || y > .55 ? 1 : 0, dx = b[14] || x < -.55 ? -1 : b[15] || x > .55 ? 1 : 0; if (!dx && !dy) rep = 0; else if (!rep || now > rep) { rep = now + (rep ? 130 : 380); dy ? menu.move(dy) : menu.side(dx); }
    if (hit(0) || (was !== 'paused' && hit(9))) { const L = menu.items(), e = L.includes(document.activeElement) ? document.activeElement : L[0]; if (e) e.click(); } if (was === 'paused' && hit(1)) $('#resume').click();
  } requestAnimationFrame(padLoop);

  // ---- when something goes wrong: one path, from js/load.js
  const SAY = { load: 'Part of Hatchling did not arrive. Check your connection, then press to try again.', webgl: 'This browser could not start 3D graphics. Try a recent Chrome, Edge or Firefox, and check that hardware acceleration is on in its settings.', lost: 'The graphics card stopped answering. Closing other heavy programs may help. Press to go on from where you were.', error: 'Something went wrong while getting ready. Press to try again.' };
  on('hatchling:trouble', (e) => { const { kind, message, again: go } = e.detail; e.preventDefault(); if (kind === 'wait') { $('#load .say').textContent = 'The graphics card is having a rest. Hatchling goes on by itself, in about two minutes.'; return; } if (kind === 'lost' && ending) try { sessionStorage.removeItem('hatchling.resume'); } catch { /* it is over: nothing to go back to */ } if (kind === 'lost' && !message && $('#again').classList.contains('off')) { $('#load .say').textContent = 'The graphics card stopped for a moment. Going back to where you were.'; if (!lostMany()) return; } const b = $('#again'); b.querySelector('.say').textContent = SAY[kind] || SAY.error; b.title = message || ''; const load = !off('#load'); $('#load').classList.add('off'); b.classList.remove('off'); b.focus({ preventScroll: true }); b.onclick = () => { b.onclick = null; b.classList.add('off'); if (load) $('#load').classList.remove('off'); go(); }; });
  const lostMany = () => { try { return ((JSON.parse(sessionStorage.getItem('hatchling.resume')) || {}).falls || []).length > 3; } catch { return false; } };

  // ---- a word when the window or the device will not do
  function note() { const n = $('#note'), small = innerWidth < 560 || innerHeight < 320, touch = !matchMedia('(any-pointer: fine)').matches && (navigator.maxTouchPoints || 0) > 0 && !pads(), t = touch ? 'Hatchling needs a keyboard and mouse, or a gamepad.' : small ? 'Hatchling needs a little more room. Make the window larger.' : ''; n.textContent = t; n.hidden = !t; if (t && small) away(); }
  if (!Q.has('nomenu')) { on('resize', note); on('gamepadconnected', note); note(); }
  document.addEventListener('contextmenu', (e) => e.preventDefault()); document.addEventListener('dragstart', (e) => e.preventDefault()); document.addEventListener('selectstart', (e) => e.preventDefault());
  setInterval(() => { keep(); if (G() && G().input) G().input.invert = inv; if (was === 'paused') tiers(); }, 1000); look();
})();
