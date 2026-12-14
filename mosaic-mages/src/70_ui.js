/* ==========================================================================
 * Mosaic Mages - 70_ui.js : screens, input, saving, undo / hint / jam, hooks.
 * The logic is a stack of MM states: stack[0] is the fresh puzzle, the top is
 * the state after every send so far (including sends still being animated).
 * ========================================================================== */
(function (MM) {
  'use strict';
  var UI = MM.UI = {};
  var St = MM.Stage, Sfx = MM.Sfx;
  var KEY = 'mosaicmages_v1';
  var LEVELS = MM.LEVELS || [];
  var byId = {}, TRACKS = { calm: [], tricky: [] };
  LEVELS.forEach(function (lv) { byId[lv.id] = lv; (TRACKS[lv.track] || (TRACKS[lv.track] = [])).push(lv); });
  TRACKS.calm.sort(function (a, b) { return a.number - b.number; });
  TRACKS.tricky.sort(function (a, b) { return a.number - b.number; });
  var CHAP_OF = { calm: ['study', 'garden', 'feast', 'menagerie'], tricky: ['nightsky', 'castle'] };

  function $(id) { return document.getElementById(id); }
  function qs(sel, el) { return (el || document).querySelector(sel); }

  /* ------------------------------------------------------------ storage */
  var DEFAULTS = { sound: true, haptics: true, runes: 'auto', targets: false, speed: 1 };
  var store = { solved: {}, cur: null, settings: copy(DEFAULTS) };
  function copy(o) { var r = {}; for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) r[k] = o[k]; return r; }
  function loadStore() {
    var d = null;
    try { d = JSON.parse(window.localStorage.getItem(KEY) || 'null'); } catch (e) { d = null; }
    var s = { solved: {}, cur: null, settings: copy(DEFAULTS) };
    if (d && typeof d === 'object') {
      if (Array.isArray(d.solved)) d.solved.forEach(function (id) { if (typeof id === 'string' && byId[id]) s.solved[id] = true; });
      if (d.cur && typeof d.cur === 'object' && typeof d.cur.id === 'string' && byId[d.cur.id] && Array.isArray(d.cur.moves)) {
        s.cur = { id: d.cur.id, moves: d.cur.moves.filter(function (t) { return typeof t === 'string' && /^[ca]\d{1,2}$/.test(t); }) };
      }
      var st = d.settings;
      if (st && typeof st === 'object') {
        if (typeof st.sound === 'boolean') s.settings.sound = st.sound;
        if (typeof st.haptics === 'boolean') s.settings.haptics = st.haptics;
        if (st.runes === 'auto' || st.runes === 'on' || st.runes === 'off') s.settings.runes = st.runes;
        if (typeof st.targets === 'boolean') s.settings.targets = st.targets;
        if (st.speed === 1 || st.speed === 2) s.settings.speed = st.speed;
      }
    }
    return s;
  }
  function save() {
    try {
      window.localStorage.setItem(KEY, JSON.stringify({ v: 1, solved: Object.keys(store.solved), cur: store.cur, settings: store.settings }));
    } catch (e) { /* private mode or full: play on without saving */ }
  }

  /* ------------------------------------------------------------ game state */
  var G = { level: null, stack: [], ended: false, hintTok: 0, screen: 'home', tab: 'calm', panel: null, press: null, holdTimer: 0 };
  function top() { return G.stack[G.stack.length - 1]; }
  function saveCur() {
    if (!G.level) return;
    var s = top();
    store.cur = s.won ? null : { id: G.level.id, moves: s.moves.slice() };
    save();
  }
  function trickyOpen() { return !!store.solved['calm-10']; }
  function trackIndex(lv) { return TRACKS[lv.track].indexOf(lv); }
  function firstUnsolved(track) {
    var list = TRACKS[track];
    for (var i = 0; i < list.length; i++) if (!store.solved[list[i].id]) return i;
    return list.length;
  }
  function playable(lv) {
    if (lv.track === 'tricky' && !trickyOpen()) return false;
    return store.solved[lv.id] || trackIndex(lv) <= firstUnsolved(lv.track);
  }
  function nextLevelAfter(lv) {
    var list = TRACKS[lv.track], i = trackIndex(lv);
    if (i + 1 < list.length) return list[i + 1];
    if (lv.track === 'calm' && trickyOpen() && TRACKS.tricky.length) return TRACKS.tricky[firstUnsolved('tricky')] || TRACKS.tricky[0];
    return null;
  }
  function trackLabel(lv) { return (lv.track === 'calm' ? 'Calm ' : 'Tricky ') + lv.number; }

  /* ------------------------------------------------------------ settings */
  function applySettings() {
    var s = store.settings;
    Sfx.setEnabled(s.sound); Sfx.haptics = s.haptics;
    var runesBefore = St.opt.runes;
    St.opt.runes = s.runes; St.opt.speed = s.speed; St.opt.targets = s.targets;
    if (runesBefore !== s.runes && G.level) St.redrawMosaic();
    $('btnSpeed').classList.toggle('lit', s.speed === 2);
    $('btnSpeed').setAttribute('aria-pressed', s.speed === 2 ? 'true' : 'false');
    $('setSound').setAttribute('aria-pressed', String(s.sound));
    $('setHaptics').setAttribute('aria-pressed', String(s.haptics));
    $('setTargets').setAttribute('aria-pressed', String(s.targets));
    [].forEach.call($('setRunes').children, function (b) { b.classList.toggle('on', b.getAttribute('data-v') === s.runes); });
    [].forEach.call($('setSpeed').children, function (b) { b.classList.toggle('on', +b.getAttribute('data-v') === s.speed); });
    updateBadges();
  }

  /* ------------------------------------------------------------ screens & panels */
  var VEILS = ['winVeil', 'jamVeil', 'nowinVeil', 'menuVeil', 'setVeil', 'confirmVeil', 'lightVeil'];
  function showScreen(name) {
    G.screen = name;
    ['home', 'level', 'gallery'].forEach(function (n) { $(n).classList.toggle('on', n === name); });
    if (name === 'level') St.start(); else St.stop();
    if (name === 'home') startLogo(); else stopLogo();
  }
  function openVeil(id) { $(id).classList.add('on'); G.panel = id; }
  function closeVeil(id) { $(id).classList.remove('on'); if (G.panel === id) G.panel = null; refreshPanel(); }
  function refreshPanel() {
    G.panel = null;
    for (var i = 0; i < VEILS.length; i++) if ($(VEILS[i]).classList.contains('on')) G.panel = VEILS[i];
  }
  function closeGamePanels() { ['winVeil', 'jamVeil', 'nowinVeil', 'menuVeil'].forEach(function (id) { $(id).classList.remove('on'); }); refreshPanel(); }
  var toastTimer = 0;
  function toast(msg, ms) {
    var t = $('toast');
    t.textContent = msg; t.classList.add('on');
    clearTimeout(toastTimer);
    if (ms !== 0) toastTimer = setTimeout(function () { t.classList.remove('on'); }, ms || 1600);
  }
  function hideToast() { clearTimeout(toastTimer); $('toast').classList.remove('on'); }

  /* ------------------------------------------------------------ level */
  function openLevel(id, moves) {
    var lv = byId[id];
    if (!lv) return false;
    closeGamePanels(); hideToast();
    G.level = lv; G.ended = false; G.hintTok++;
    var s = MM.newState(lv);
    G.stack = [s];
    if (moves && moves.length) {
      for (var i = 0; i < moves.length; i++) {
        var cur = top();
        if (cur.won || cur.jammed || !MM.isLegal(cur, moves[i])) break;
        G.stack.push(MM.send(cur, moves[i]).state);
      }
      if (top().won) G.stack = [s];
    }
    $('lvName').textContent = lv.name;
    var th = St.THEMES[lv.chapter];
    $('lvSub').textContent = trackLabel(lv) + (th ? ' · ' + th.title : '');
    var tip = $('tip');
    if (lv.tip && lv.track === 'calm' && lv.number <= 3) { tip.textContent = lv.tip; tip.classList.add('on'); }
    else tip.classList.remove('on');
    $('level').style.background = th ? th.b : '';
    showScreen('level');
    St.setLevel(lv, top());
    St.setHint(null);
    saveCur();
    afterSettle(false);
    return true;
  }
  UI.openLevel = openLevel;

  /* What to show once nothing is moving. */
  function afterSettle(allowWin) {
    if (!G.level) return;
    var s = top();
    if (s.won) { if (allowWin !== false || !G.ended) winSequence(); return; }
    if (s.jammed) { showJam(true); return; }
    if (MM.isSoftJam(s)) { showJam(false); return; }
    updateBadges();
  }
  St.on.idle = function () { afterSettle(true); };

  function send(mv) {
    if (!G.level || G.ended || G.panel) return false;
    var s = top();
    if (s.won || s.jammed) return false;
    mv = MM.normMove(mv);
    if (!MM.isLegal(s, mv)) return false;
    if (St.waiting() >= 3) { Sfx.nope(); return false; }
    var res = MM.send(s, mv);
    G.stack.push(res.state);
    G.hintTok++;
    St.setHint(null); St.setBadges(null); St.setPreview(null);
    St.launch(res);
    Sfx.buzz(6);
    saveCur();
    return true;
  }
  UI.send = send;

  function undo() {
    if (!G.level || G.ended) return;
    G.hintTok++; hideToast();
    if (G.stack.length > 1) G.stack.pop();
    St.snap(top()); St.setHint(null);
    closeGamePanels();
    saveCur();
    Sfx.tick();
    afterSettle(false);
  }
  function restart() {
    if (!G.level) return;
    G.hintTok++; hideToast();
    G.ended = false;
    G.stack = [G.stack[0]];
    St.snap(top()); St.setHint(null);
    closeGamePanels();
    saveCur();
    afterSettle(false);
  }

  function showJam(hard) {
    $('jamTitle').textContent = hard ? 'Jammed' : 'Stuck';
    $('jamText').textContent = hard ? 'Every alcove is full, so this wizard has nowhere to land. Undo and try another order.'
      : 'Nobody can make progress from here: every wizard would jam. Undo and try another order.';
    openVeil('jamVeil');
    if (!hard) Sfx.uhoh();
  }

  function winSequence() {
    if (G.ended) return;
    G.ended = true;
    var lv = G.level;
    store.solved[lv.id] = true;
    store.cur = null; save();
    St.setBadges(null); St.setHint(null);
    St.playWin(function () {
      Sfx.fanfare(); Sfx.buzz([20, 40, 20, 40, 60]);
      var nx = nextLevelAfter(lv);
      $('winText').textContent = lv.name + ' is restored' + (lv.track === 'calm' && lv.number === 10 ? '. Tricky levels are now open!' : '.');
      $('winNext').textContent = nx ? 'Next: ' + nx.name : 'Back to levels';
      setTimeout(function () { if (G.level === lv && G.ended) openVeil('winVeil'); }, St.opt.fast < 0.5 ? 0 : 450);
    });
  }

  /* ------------------------------------------------------------ hint */
  function runHint(s, tok, maxMs, cb) {
    var t0 = Date.now(), r = MM.hint(s, 25);
    function step() {
      if (tok !== G.hintTok) return;
      if (r.unknown) {
        if (Date.now() - t0 > maxMs) { cb({ unknown: true }); return; }
        r = MM.hintContinue(r.search, 25);
        setTimeout(step, 10);
        return;
      }
      cb(r);
    }
    setTimeout(step, 0);
  }
  function hintPress() {
    if (!G.level || G.ended || G.panel) return;
    if (St.busy()) St.snap(top());
    var s = top();
    if (s.won) return;
    if (s.jammed) { showJam(true); return; }
    var tok = ++G.hintTok;
    toast('Thinking…', 0);
    runHint(s, tok, 12000, function (r) {
      if (r.move) { St.setHint(r.move); toast('Try this wizard next', 1800); }
      else if (r.noWin) { hideToast(); openVeil('nowinVeil'); }
      else toast('No hint found in time. Try Undo.', 2200);
    });
  }
  function backToWinnable() {
    closeVeil('nowinVeil');
    var tok = ++G.hintTok, k = G.stack.length - 2;
    toast('Looking back…', 0);
    function tryK() {
      if (tok !== G.hintTok) return;
      if (k <= 0) { restart(); toast('Back to the start', 1600); return; }
      runHint(G.stack[k], tok, 2500, function (r) {
        if (r.move) {
          G.stack.length = k + 1;
          St.snap(top()); saveCur();
          St.setHint(r.move);
          toast('Back ' + (G.stack.length > 1 ? 'to a winnable spot' : 'to the start') + '. Try this wizard', 2200);
          afterSettle(false);
        } else { k--; tryK(); }
      });
    }
    tryK();
  }

  /* ------------------------------------------------------------ targets */
  function shotsOf(s, mv) {
    if (!MM.isLegal(s, mv)) return null;
    var ev = MM.send(s, mv).events, out = [];
    for (var i = 0; i < ev.length; i++) if (ev[i].type === 'shot') out.push(ev[i].y * s.ctx.w + ev[i].x);
    return out;
  }
  function updateBadges() {
    if (!G.level || !store.settings.targets || G.ended || St.busy()) { St.setBadges(null); return; }
    var s = top();
    if (s.won || s.jammed) { St.setBadges(null); return; }
    var col = [], alc = [], k, r;
    for (k = 0; k < s.ctx.ncol; k++) { r = shotsOf(s, { from: 'col', i: k }); col.push(r ? r.length : null); }
    for (k = 0; k < s.ctx.A; k++) { r = shotsOf(s, { from: 'alcove', i: k }); alc.push(r ? r.length : null); }
    St.setBadges({ col: col, alc: alc });
  }

  /* ------------------------------------------------------------ input */
  function canvasPoint(e) {
    var r = $('cv').getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function onDown(e) {
    e.preventDefault();
    Sfx.unlock();
    if (G.panel || G.ended || !G.level) return;
    var p = canvasPoint(e), h = St.hit(p.x, p.y);
    if (!h) return;
    if (G.press) cancelPress();
    G.press = { h: h, x: p.x, y: p.y, id: e.pointerId, held: false };
    St.setPressed(h);
    try { $('cv').setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
    if (store.settings.targets) showPreview(h);
    G.holdTimer = setTimeout(function () {
      if (!G.press) return;
      G.press.held = true;
      showPreview(G.press.h);
      Sfx.buzz(4);
    }, 300);
  }
  function showPreview(h) {
    var cells = shotsOf(top(), h);
    St.setPreview(cells && cells.length ? cells : null);
  }
  function onMove(e) {
    var pr = G.press;
    if (!pr || e.pointerId !== pr.id) return;
    var p = canvasPoint(e);
    if (Math.abs(p.x - pr.x) + Math.abs(p.y - pr.y) > 28) cancelPress();
  }
  function cancelPress() {
    clearTimeout(G.holdTimer);
    G.press = null; St.setPressed(null); St.setPreview(null);
  }
  function onUp(e) {
    var pr = G.press;
    if (!pr || e.pointerId !== pr.id) return;
    e.preventDefault();
    var held = pr.held;
    cancelPress();
    if (!held) send(pr.h);
  }

  /* ------------------------------------------------------------ home */
  var SVG_LOCK = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  var SVG_CHECK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  function chapterBg(th) { return 'linear-gradient(165deg, ' + th.a + ' 0%, ' + th.b + ' 100%)'; }
  function renderHome() {
    var cc = TRACKS.calm.filter(function (l) { return store.solved[l.id]; }).length;
    var ct = TRACKS.tricky.filter(function (l) { return store.solved[l.id]; }).length;
    $('cntCalm').textContent = cc + '/' + TRACKS.calm.length;
    $('cntTricky').textContent = trickyOpen() ? ct + '/' + TRACKS.tricky.length : '';
    $('trickyLock').style.display = trickyOpen() ? 'none' : '';
    $('tabCalm').classList.toggle('on', G.tab === 'calm');
    $('tabTricky').classList.toggle('on', G.tab === 'tricky');
    var tr = $('track');
    tr.innerHTML = '';
    var locked = G.tab === 'tricky' && !trickyOpen();
    if (locked) {
      var lc = document.createElement('div'); lc.className = 'lockcard';
      lc.innerHTML = SVG_LOCK + '<h3>Tricky levels</h3><p>Solve Calm level 10, the Cauldron, to open the Night Sky and the Castle.</p>';
      tr.appendChild(lc);
    }
    var nextTile = null, fu = firstUnsolved(G.tab);
    CHAP_OF[G.tab].forEach(function (ch) {
      var th = St.THEMES[ch], list = TRACKS[G.tab].filter(function (l) { return l.chapter === ch; });
      if (!list.length) return;
      var sec = document.createElement('section'); sec.className = 'chap'; sec.style.background = chapterBg(th);
      var solvedN = list.filter(function (l) { return store.solved[l.id]; }).length;
      sec.innerHTML = '<h2></h2><p></p><span class="prog"></span>';
      sec.querySelector('h2').textContent = th.title; sec.querySelector('p').textContent = th.line;
      sec.querySelector('.prog').textContent = solvedN + '/' + list.length;
      var path = document.createElement('div'); path.className = 'path';
      var rows = Math.ceil(list.length / 4), RH = 80;
      var pts = [];
      var tiles = document.createElement('div'); tiles.className = 'tiles';
      list.forEach(function (lv, j) {
        var r = Math.floor(j / 4), c = j % 4; if (r & 1) c = 3 - c;
        pts.push(((c + 0.5) * 100) + ',' + (r * RH + 33));
        var b = document.createElement('button'); b.className = 'tile';
        b.style.gridRow = String(r + 1); b.style.gridColumn = String(c + 1);
        b.setAttribute('data-id', lv.id);
        var idx = trackIndex(lv);
        if (store.solved[lv.id]) {
          b.classList.add('solved');
          b.appendChild(St.pictureCanvas(lv));
          var ck = document.createElement('span'); ck.className = 'chk'; ck.innerHTML = SVG_CHECK; b.appendChild(ck);
          b.setAttribute('aria-label', trackLabel(lv) + ', ' + lv.name + ', solved');
        } else if (!locked && idx === fu) {
          b.classList.add('next'); b.textContent = String(lv.number); nextTile = b;
          b.setAttribute('aria-label', trackLabel(lv) + ', play');
        } else {
          b.classList.add('locked'); b.innerHTML = String(lv.number) + SVG_LOCK; b.disabled = false;
          b.setAttribute('aria-label', trackLabel(lv) + ', locked');
        }
        b.addEventListener('click', function () {
          Sfx.unlock();
          if (!playable(lv)) { toast(locked ? 'Solve Calm 10 first' : 'Solve the glowing level first', 1500); return; }
          var cur = store.cur && store.cur.id === lv.id ? store.cur.moves : null;
          openLevel(lv.id, cur);
        });
        tiles.appendChild(b);
      });
      var H = rows * RH - 14;
      path.innerHTML = '<svg class="line" viewBox="0 0 400 ' + H + '" preserveAspectRatio="none"><polyline points="' + pts.join(' ') +
        '" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="3" stroke-dasharray="2 7" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>';
      path.appendChild(tiles);
      sec.appendChild(path);
      tr.appendChild(sec);
    });
    if (!locked && fu >= TRACKS[G.tab].length) {
      var d = document.createElement('div'); d.className = 'done-all'; d.textContent = 'Every picture in this track is restored. Lovely work!';
      tr.appendChild(d);
    }
    if (nextTile) setTimeout(function () {
      var r = nextTile.getBoundingClientRect(), tr2 = $('track').getBoundingClientRect();
      if (r.bottom > tr2.bottom - 20 || r.top < tr2.top) $('track').scrollTop += r.top - tr2.top - tr2.height / 2 + r.height / 2;
    }, 0);
  }
  function goHome(tab) {
    G.level = null; G.ended = false; G.hintTok++;
    closeGamePanels(); hideToast();
    if (tab) G.tab = tab;
    showScreen('home');
    renderHome();
  }
  UI.goHome = goHome;

  var logoRaf = 0, logoT0 = 0;
  function startLogo() {
    if (logoRaf) return;
    logoT0 = performance.now();
    var c = $('logoWiz');
    (function loop(ts) {
      St.drawMenuWizard(c, '#8b5cf6', true, (ts - logoT0) / 1000);
      logoRaf = requestAnimationFrame(loop);
    })(logoT0);
  }
  function stopLogo() { if (logoRaf) cancelAnimationFrame(logoRaf); logoRaf = 0; }

  /* ------------------------------------------------------------ gallery */
  function renderGallery() {
    var g = $('gal'); g.innerHTML = '';
    var total = 0;
    St.CHAPTERS.forEach(function (ch) {
      var th = St.THEMES[ch], list = LEVELS.filter(function (l) { return l.chapter === ch; });
      if (!list.length) return;
      list.sort(function (a, b) { return a.number - b.number; });
      var sec = document.createElement('div'); sec.className = 'gchap';
      var n = list.filter(function (l) { return store.solved[l.id]; }).length; total += n;
      sec.innerHTML = '<h2><b></b><span></span></h2>';
      sec.querySelector('b').textContent = th.title; sec.querySelector('span').textContent = n + '/' + list.length;
      var grid = document.createElement('div'); grid.className = 'ggrid';
      list.forEach(function (lv) {
        var b = document.createElement('button'); b.className = 'gpic';
        if (store.solved[lv.id]) {
          b.appendChild(St.pictureCanvas(lv));
          var sp = document.createElement('span'); sp.textContent = lv.name; b.appendChild(sp);
          b.addEventListener('click', function () { openLight(lv); });
        } else {
          b.classList.add('empty'); b.innerHTML = '<i>?</i><span></span>';
          b.querySelector('span').textContent = trackLabel(lv);
        }
        grid.appendChild(b);
      });
      sec.appendChild(grid); g.appendChild(sec);
    });
    $('galCount').textContent = total + ' of ' + LEVELS.length;
  }
  function openGallery() { G.level = null; closeGamePanels(); showScreen('gallery'); renderGallery(); $('gal').scrollTop = 0; }
  function openLight(lv) {
    var c = St.pictureCanvas(lv), old = $('lightPic');
    c.id = 'lightPic'; old.parentNode.replaceChild(c, old);
    $('lightName').textContent = lv.name;
    $('lightSub').textContent = trackLabel(lv) + ' · ' + St.THEMES[lv.chapter].title;
    openVeil('lightVeil');
  }

  /* ------------------------------------------------------------ PWA bits */
  function drawIcon(c) {
    var g = c.getContext('2d'), s = c.width;
    var gr = g.createLinearGradient(0, 0, 0, s); gr.addColorStop(0, '#3a2a66'); gr.addColorStop(1, '#150f24');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    var cols = ['#ff6fb5', '#89e0ff', '#ffd66b', '#8ee6a8'], u = s / 9;
    for (var y = 0; y < 3; y++) for (var x = 0; x < 7; x++) {
      g.fillStyle = cols[(x * 3 + y * 5) % 4]; g.fillRect(u + x * u, s - u * 4 + y * u, u - 2, u - 2);
    }
    g.save(); g.translate(s * 0.52, s * 0.66);
    St.figure(g, s * 0.58, St.colourInfo('#8b5cf6', 3), 0, 0);
    g.restore();
  }
  function setupPWA() {
    var proto = location.protocol;
    if (proto !== 'http:' && proto !== 'https:') return;
    try {
      var l = document.createElement('link'); l.rel = 'manifest'; l.href = 'manifest.webmanifest'; document.head.appendChild(l);
      var c = document.createElement('canvas'); c.width = c.height = 180; drawIcon(c);
      var a = document.createElement('link'); a.rel = 'apple-touch-icon'; a.href = c.toDataURL('image/png'); document.head.appendChild(a);
    } catch (e) { /* ignore */ }
    if (!('serviceWorker' in navigator)) return;
    var host = location.hostname;
    if (proto !== 'https:' && host !== 'localhost' && host !== '127.0.0.1') return;
    try { navigator.serviceWorker.register('sw.js').catch(function () { /* offline cache is optional */ }); } catch (e) { /* ignore */ }
  }

  /* ------------------------------------------------------------ hooks for tests */
  function nextFrame() { return new Promise(function (r) { requestAnimationFrame(function () { r(); }); }); }
  function waitIdle() {
    return new Promise(function (resolve) {
      (function poll() { if (!St.busy()) resolve(); else requestAnimationFrame(poll); })();
    });
  }
  function summary() {
    var s = top();
    if (!G.level || !s) return { screen: G.screen, panel: G.panel };
    var alc = [];
    for (var k = 0; k < s.ctx.A; k++) alc.push(s.alcC[k] >= 0 ? { c: s.alcC[k], m: s.alcM[k] } : null);
    return {
      screen: G.screen, panel: G.panel, id: G.level.id, moves: s.moves.slice(), won: s.won, jammed: s.jammed,
      softJam: MM.isSoftJam(s), cellsLeft: MM.cellsLeft(s), colPos: Array.prototype.slice.call(s.colPos), alcoves: alc,
      busy: St.busy(), ended: G.ended, hint: St.getHint()
    };
  }
  function installHooks() {
    window.__mm = {
      state: summary,
      level: function () {
        var l = G.level; if (!l) return null;
        return { id: l.id, name: l.name, track: l.track, number: l.number, chapter: l.chapter, w: l.w, h: l.h,
          columns: l.columns.length, alcoves: l.alcoves, solution: typeof l.solution === 'string' ? l.solution : MM.parseMoves(l.solution).map(MM.moveToken).join(' ') };
      },
      levels: function () { return LEVELS.map(function (l) { return { id: l.id, solution: l.solution }; }); },
      goto: function (id) { return openLevel(id, null); },
      playMoves: function (tokens, opts) {
        opts = opts || {};
        var list = MM.parseMoves(tokens).map(MM.moveToken);
        if (opts.instant) {
          var n = 0;
          for (var i = 0; i < list.length; i++) {
            var s = top();
            if (s.won || s.jammed || !MM.isLegal(s, list[i])) break;
            G.stack.push(MM.send(s, list[i]).state); n++;
          }
          G.hintTok++;
          St.snap(top()); saveCur(); afterSettle(true);
          return Promise.resolve({ sent: n });
        }
        var idx = 0;
        return new Promise(function (resolve) {
          (function pump() {
            while (idx < list.length) {
              var s2 = top();
              if (s2.won || s2.jammed || !MM.isLegal(s2, list[idx])) { idx = list.length; break; }
              if (!send(list[idx])) break;
              idx++;
            }
            if (idx < list.length) { requestAnimationFrame(pump); return; }
            waitIdle().then(function () { resolve({ sent: idx }); });
          })();
        });
      },
      solved: function () { return Object.keys(store.solved); },
      markSolved: function (ids) { (ids || []).forEach(function (id) { if (byId[id]) store.solved[id] = true; }); save(); if (G.screen === 'home') renderHome(); },
      resetProgress: function () { store.solved = {}; store.cur = null; save(); if (G.screen === 'home') renderHome(); },
      setSpeed: function (n) {
        if (n === 1 || n === 2) { store.settings.speed = n; St.opt.fast = 1; save(); applySettings(); }
        else if (n > 2) { St.opt.fast = 1 / n; }
      },
      layout: function () {
        var info = St.layoutInfo(); if (!info) return null;
        var r = $('cv').getBoundingClientRect();
        return {
          cols: info.cols.map(function (p) { return { x: r.left + p.x, y: r.top + p.y }; }),
          alcoves: info.alcoves.map(function (p) { return { x: r.left + p.x, y: r.top + p.y }; }),
          cs: info.cs
        };
      },
      hint: function () { return St.getHint(); },
      busy: function () { return St.busy(); },
      idle: waitIdle,
      frame: nextFrame,
      debug: function () { return St.debug(); },
      home: function (tab) { goHome(tab); }
    };
  }

  /* ------------------------------------------------------------ wiring */
  function on(id, ev, fn) { $(id).addEventListener(ev, fn); }
  function wire() {
    var cv = $('cv');
    St.init(cv);
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', function () { cancelPress(); });
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
    document.addEventListener('dblclick', function (e) { e.preventDefault(); });
    document.addEventListener('pointerdown', function () { Sfx.unlock(); }, { passive: true });

    on('btnUndo', 'click', undo);
    on('btnHint', 'click', hintPress);
    on('btnSpeed', 'click', function () { store.settings.speed = store.settings.speed === 2 ? 1 : 2; save(); applySettings(); toast(store.settings.speed === 2 ? 'Double speed' : 'Normal speed', 900); });
    on('btnMenu', 'click', function () {
      if (!G.level) return;
      $('menuTitle').textContent = G.level.name;
      $('menuSub').textContent = trackLabel(G.level) + ' · ' + (top().moves.length) + ' sends so far';
      openVeil('menuVeil');
    });
    on('menuResume', 'click', function () { closeVeil('menuVeil'); });
    on('menuRestart', 'click', function () { restart(); });
    on('menuSettings', 'click', function () { closeVeil('menuVeil'); openVeil('setVeil'); });
    on('menuHome', 'click', function () { goHome(G.level ? G.level.track : null); });
    on('jamUndo', 'click', undo);
    on('jamRestart', 'click', restart);
    on('nowinBack', 'click', backToWinnable);
    on('nowinRestart', 'click', restart);
    on('nowinClose', 'click', function () { closeVeil('nowinVeil'); });
    on('winNext', 'click', function () {
      var lv = G.level, nx = lv && nextLevelAfter(lv);
      if (nx) openLevel(nx.id, null); else goHome(lv ? lv.track : null);
    });
    on('winReplay', 'click', function () { if (G.level) openLevel(G.level.id, null); });
    on('winGallery', 'click', openGallery);
    on('btnGallery', 'click', openGallery);
    on('galBack', 'click', function () { goHome(); });
    on('btnSettings', 'click', function () { openVeil('setVeil'); });
    on('setClose', 'click', function () { closeVeil('setVeil'); });
    on('lightClose', 'click', function () { closeVeil('lightVeil'); });
    on('lightVeil', 'click', function (e) { if (e.target === $('lightVeil')) closeVeil('lightVeil'); });
    on('setVeil', 'click', function (e) { if (e.target === $('setVeil')) closeVeil('setVeil'); });
    on('menuVeil', 'click', function (e) { if (e.target === $('menuVeil')) closeVeil('menuVeil'); });
    on('setSound', 'click', function () { store.settings.sound = !store.settings.sound; save(); applySettings(); Sfx.unlock(); Sfx.tick(); });
    on('setHaptics', 'click', function () { store.settings.haptics = !store.settings.haptics; save(); applySettings(); Sfx.buzz(10); });
    on('setTargets', 'click', function () { store.settings.targets = !store.settings.targets; save(); applySettings(); });
    [].forEach.call($('setRunes').children, function (b) {
      b.addEventListener('click', function () { store.settings.runes = b.getAttribute('data-v'); save(); applySettings(); });
    });
    [].forEach.call($('setSpeed').children, function (b) {
      b.addEventListener('click', function () { store.settings.speed = +b.getAttribute('data-v'); save(); applySettings(); });
    });
    on('setReset', 'click', function () { openVeil('confirmVeil'); });
    on('confirmNo', 'click', function () { closeVeil('confirmVeil'); });
    on('confirmYes', 'click', function () {
      store.solved = {}; store.cur = null; save();
      closeVeil('confirmVeil'); closeVeil('setVeil');
      toast('Progress reset', 1400);
      if (G.screen === 'home') { G.tab = 'calm'; renderHome(); }
    });
    on('tabCalm', 'click', function () { G.tab = 'calm'; $('track').scrollTop = 0; renderHome(); });
    on('tabTricky', 'click', function () { G.tab = 'tricky'; $('track').scrollTop = 0; renderHome(); });

    document.addEventListener('keydown', function (e) {
      if (G.screen !== 'level' || e.metaKey || e.ctrlKey || e.altKey) return;
      var k = e.key;
      if (k === 'z' || k === 'Backspace') { undo(); e.preventDefault(); }
      else if (k === 'h') hintPress();
      else if (k === 'Escape') { if (G.panel === 'menuVeil') closeVeil('menuVeil'); else $('btnMenu').click(); }
      else if (/^[1-5]$/.test(k)) send({ from: 'col', i: +k - 1 });
      else if ('qwert'.indexOf(k) >= 0 && k.length === 1) send({ from: 'alcove', i: 'qwert'.indexOf(k) });
    });

    var inner = $('stageInner');
    if (window.ResizeObserver) new ResizeObserver(function () { St.resize(); }).observe(inner);
    else window.addEventListener('resize', function () { St.resize(); });
  }

  UI.boot = function () {
    store = loadStore();
    wire();
    applySettings();
    installHooks();
    var params = new URLSearchParams(location.search);
    if (params.get('fast') === '1') St.opt.fast = 0.01;
    var want = params.get('level');
    if (want && byId[want]) {
      var cur = store.cur && store.cur.id === want ? store.cur.moves : null;
      openLevel(want, cur);
    } else if (store.cur && store.cur.moves.length && byId[store.cur.id]) {
      openLevel(store.cur.id, store.cur.moves);
    } else {
      goHome(trickyOpen() && firstUnsolved('calm') >= TRACKS.calm.length ? 'tricky' : 'calm');
    }
    setupPWA();
  };
})(typeof globalThis !== 'undefined' ? globalThis.MM : window.MM);
