// ---------------------------------------------------------------------------
// 70_ui.js: the table, input, log, coach aids, review and history screens.
// ---------------------------------------------------------------------------
(function (H) {
  'use strict';
  var HUMAN = 0;
  var GLYPH = ['♥', '★', '♣', '♠', '♦'];
  var SPEEDS = [1700, 950, 380];
  var $ = function (id) { return document.getElementById(id); };
  var G = null;           // the game in progress
  var S = H.Store.settings();
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  function sl(i) { return H.SUITS[H.idSuit(i)]; }

  // ------------------------------------------------------------------ game flow
  function startGame(opts) {
    opts = opts || {};
    clearTimeout(G && G.timer);
    H.Voice.stop(); H.Sounds.stop();
    var seed = opts.seed != null ? (opts.seed >>> 0) : ((Math.random() * 1e9) >>> 0);
    var level = H.clampLevel(opts.level != null ? opts.level : S.level);
    var st = H.newGame({ seed: seed, start: opts.start, players: 4, level: level });
    if (!opts.auto && S.level !== level) H.Store.setSetting('level', level); // the New game picker opens on the level last played
    H.humanSeat = HUMAN;
    G = {
      st: st, K: H.newKnowledge(st), seed: seed, start: st.startSeat, moves: [], log: [], userNotes: opts.userNotes || {},
      level: level,
      lastClue: null, sel: null, usedHint: false, suggestion: null, auto: !!opts.auto, timer: 0, empathy: {}, waitingNext: false,
      ended: false, actFlash: null
    };
    // (a game saved before the maximum-score ending existed may have moves past the end)
    (opts.moves || []).forEach(function (m) { if (!st.over) applyMove(m, { replay: true, hint: m.hint }); });
    closePop();
    renderAll();
    persist();
    schedule();
  }

  function applyMove(m, meta) {
    var st = G.st, seat = st.cur;
    var mv = { type: m.type, seat: seat, order: m.order, target: m.target, clue: m.clue };
    var d = meta.d || null;
    var act = H.apply(st, mv);
    var info = H.interpret(st, G.K, act, { human: HUMAN });
    var rec = { type: m.type, order: m.order, target: m.target, clue: m.clue };
    if (meta.hint) rec.hint = true;
    G.moves.push(rec);
    G.log.push({ act: act, info: info, d: d, seat: seat });
    G.lastClue = act.type === 'clue' ? { touched: act.touched, fresh: info.fresh, focus: info.focus, target: act.target } : null;
    if (!meta.replay) {
      if (!document.querySelector('.modal.review')) { // silent while looking back or reviewing
        if (act.type === 'clue') H.Voice.clue(act.clue);
        else H.Sounds.play(act.type === 'discard' ? 'discard' : act.success ? 'play' : 'strike');
      }
      if (act.type === 'play' && act.success && H.idRank(act.id) === 5) FX.burst(sl(act.id), 1);
      if (act.type === 'play' && !act.success) flashStrike();
    }
    return act;
  }

  function doMove(m, meta) {
    meta = meta || {};
    closePop();
    G.sel = null; G.suggestion = null; G.validMoves = null;
    if (G.st.cur === HUMAN) { meta.hint = G.usedHint; G.usedHint = false; }
    applyMove(m, meta);
    if (G.st.over) H.Sounds.play('end', 0.5); // after the last move's own sound; the end screen opens now
    persist();
    renderAll();
    schedule();
  }

  function schedule() {
    clearTimeout(G.timer);
    if (G.st.over) { endGame(); return; }
    var human = G.st.cur === HUMAN && !G.auto;
    $('b-next').style.display = (!human && S.speed === 3) ? '' : 'none';
    if (human) { renderStatus(); return; }
    if (S.speed === 3 && !G.auto) { G.waitingNext = true; renderStatus(); return; }
    var delay = G.auto && /fast=1/.test(location.search) ? 30 : SPEEDS[Math.min(S.speed, 2)];
    G.timer = setTimeout(aiStep, delay * 0.55);
  }
  function aiStep() {
    if (!G || G.st.over) return;
    if (PV.idx >= 0) { G.timer = setTimeout(aiStep, 300); return; } // the table waits while you look back
    G.waitingNext = false;
    var seat = G.st.cur;
    var d = H.chooseMove(G.st, G.K, seat);
    // show what is about to happen
    var fast = G.auto && /fast=1/.test(location.search);
    var delay = fast ? 20 : SPEEDS[Math.min(S.speed, 2)] * 0.45;
    if (d.move.type === 'clue') G.actFlash = { orders: H.touches(G.st, d.move.target, d.move.clue), cls: 'hit' };
    else G.actFlash = { orders: [d.move.order], cls: 'act' };
    renderTable();
    G.timer = setTimeout(function () { G.actFlash = null; doMove(d.move, { d: d }); }, delay);
  }

  function persist() {
    H.Store.setCurrent(G.st.over ? null : { seed: G.seed, start: G.start, moves: G.moves, userNotes: G.userNotes, level: G.level });
  }

  function endGame() {
    if (G.ended) return;
    G.ended = true;
    renderAll();
    var rv = null;
    try { rv = H.review(G.seed, G.start, G.moves, HUMAN, 4, gameOpts(G)); } catch (e) { console.error(e); }
    var sc = H.score(G.st);
    if (!G.auto) H.Store.addHistory({
      date: new Date().toISOString(), seed: G.seed, start: G.start, moves: G.moves, score: sc, strikes: G.st.strikes,
      endReason: G.st.endReason, level: G.level, violations: rv ? rv.summary.violations.length : 0, hints: rv ? rv.summary.hints : 0
    });
    G.review = rv;
    if (sc >= 20 && G.st.endReason !== 'strikes') FX.show(sc === 25 ? 3 : 2);
    showEnd();
  }

  // ------------------------------------------------------------------ rendering
  function gameOpts(g) { return { level: g.level || 1 }; }

  function renderAll() { renderHeader(); renderTable(); renderLog(); }

  function renderHeader() {
    $('seedlbl').textContent = 'Level ' + G.level + ' · deal #' + G.seed;
    [].forEach.call($('coachseg').children, function (b) { b.classList.toggle('on', +b.dataset.c === S.coach); });
    [].forEach.call($('speedseg').children, function (b) { b.classList.toggle('on', +b.dataset.s === S.speed); });
    renderVoice();
  }

  function soundOff() { return S.mute || !(S.vol > 0); }
  function renderVoice() {
    var off = soundOff(), b = $('b-mute');
    $('volbox').style.display = H.Voice.ok || H.Sounds.ok ? '' : 'none';
    $('volbox').classList.toggle('silent', off);
    $('vol').value = S.vol;
    b.title = off ? 'Sound is off: click to turn on' : 'Mute spoken clues and sound effects';
    b.setAttribute('aria-label', 'Mute sound');
    b.setAttribute('aria-pressed', String(off));
  }
  function setVoice(vol, mute) {
    S.vol = vol; S.mute = mute;
    H.Store.setSetting('vol', vol); H.Store.setSetting('mute', mute);
    H.Sounds.level();
    if (soundOff()) { H.Voice.stop(); H.Sounds.stop(); }
    renderVoice();
  }

  function cardFace(id, extra) {
    var s = sl(id);
    return '<div class="card face s-' + s + ' ' + (extra || '') + '"><span class="corner">' + s.toUpperCase() + '</span><span class="rank">' + H.idRank(id) + '</span><span class="glyph">' + GLYPH[H.idSuit(id)] + '</span></div>';
  }
  // what the holder knows from clues: tint if colour known, number if rank known, pips otherwise
  function cardBack(n, extra) {
    var ps = H.bits(n.ps << 0), suits = [], ranks = [];
    for (var s = 0; s < 5; s++) if (n.ps & (1 << s)) suits.push(s);
    for (var r = 1; r <= 5; r++) if (n.pr & (1 << (r - 1))) ranks.push(r);
    var cls = 'card back ' + (suits.length === 1 ? 'kc s-' + H.SUITS[suits[0]] + ' ' : '') + (extra || '');
    var h = '<div class="' + cls + '">';
    var pips = n.clued && (suits.length > 1 || ranks.length > 1) && (suits.length < 5 || ranks.length < 5);
    // the corner glyph would sit on top of the pip rows, so it is left out when pips show
    if (suits.length === 1) h += '<span class="corner">' + H.SUITS[suits[0]].toUpperCase() + '</span>' + (pips ? '' : '<span class="glyph">' + GLYPH[suits[0]] + '</span>');
    h += ranks.length === 1 ? '<span class="rank">' + ranks[0] + '</span>' : '<span class="rank unk">?</span>';
    if (pips) {
      h += '<div class="pips"><div class="row">';
      for (var s2 = 0; s2 < 5; s2++) h += '<i class="' + (suits.indexOf(s2) < 0 ? 'off' : '') + '" style="--pc:var(--' + H.SUITS[s2] + ')"></i>';
      h += '</div><div class="row">';
      for (var r2 = 1; r2 <= 5; r2++) h += '<b class="' + (ranks.indexOf(r2) < 0 ? 'off' : '') + '">' + r2 + '</b>';
      h += '</div></div>';
    }
    return h + '</div>';
  }

  // One card slot. ctx: {st, K, seat, i, faceUp, coach, review}
  function slotHTML(ctx) {
    var st = ctx.st, K = ctx.K, o = st.hands[ctx.seat][ctx.i], n = K.notes[o];
    var cls = [];
    if (n.clued) cls.push('clued');
    var showFin = n.finessed && (ctx.review || (ctx.seat !== HUMAN ? ctx.coach >= 1 : ctx.coach >= 2)); // spotting finesses is the skill: coach off shows none
    if (showFin) cls.push('finessed');
    var live = !ctx.review && !ctx.past && G;
    if (live && G.sel === o) cls.push('sel');
    if (live && G.suggestion && G.suggestion.orders.indexOf(o) >= 0) cls.push('suggest');
    if (live && G.actFlash && G.actFlash.orders.indexOf(o) >= 0) cls.push(G.actFlash.cls);
    if (live && G.previewTouch && G.previewTouch.indexOf(o) >= 0) cls.push('hit');
    if (ctx.mark && ctx.mark.orders.indexOf(o) >= 0) cls.push(ctx.mark.cls);
    var h = '<div class="slotw" data-o="' + o + '" data-seat="' + ctx.seat + '"><div class="cardbox">';
    var lc = ctx.review || ctx.past ? ctx.lastClue : G && G.lastClue;
    var arrow = lc && lc.touched.indexOf(o) >= 0 ? '<span class="arrow' + (lc.fresh.indexOf(o) >= 0 ? '' : ' re') + '">▼</span>' : '';
    h += ctx.faceUp ? cardFace(st.cards[o].id, cls.join(' ')) : cardBack(n, cls.join(' '));
    h += arrow + '</div>';
    var tags = '';
    var chop = H.chopOf(st, K, ctx.seat);
    if (o === chop && ctx.coach >= 1) tags += '<span class="tag chop">chop</span>';
    if (n.cm && (ctx.coach >= 1 || ctx.review)) tags += '<span class="tag cm" title="Chop Moved: treated as clued, never discarded">cm</span>';
    if (lc && lc.focus === o && ctx.coach >= 1) tags += '<span class="tag focus">focus</span>';
    h += '<div class="tags">' + tags + '</div>';
    var note = '', ncls = 'note';
    if (ctx.coach >= 1 || ctx.review) {
      if (ctx.seat === HUMAN && !ctx.review) {
        if (H.touched(n) && !(n.finessed && ctx.coach < 2)) {
          note = n.trash ? 'trash' : H.compactIds(H.bits(H.belief(st, K, HUMAN, o)));
          if (n.trash) ncls += ' trash';
          if (ctx.coach >= 2 && n.promise) note += ' → ' + H.compactIds(H.bits(n.promise));
          if (ctx.coach >= 2 && n.finessed) note = 'blind-play ' + note;
        }
      } else {
        note = H.noteLabel(st, K, o, ctx.review ? -1 : HUMAN);
        if (n.trash) ncls += ' trash';
        if (n.promise && (ctx.coach >= 2 || ctx.review)) note += ' → ' + H.compactIds(H.bits(n.promise));
      }
    }
    var mine = live && G.userNotes[o];
    if (mine) h += '<div class="note mine">' + esc(mine) + '</div>';
    h += '<div class="' + ncls + '">' + esc(note) + '</div>';
    return h + '</div>';
  }

  function handHTML(ctx) {
    var out = '';
    for (var i = 0; i < ctx.st.hands[ctx.seat].length; i++) out += slotHTML(Object.assign({}, ctx, { i: i }));
    return '<div class="hand">' + out + '</div>';
  }

  function seatHTML(st, K, seat, opts) {
    opts = opts || {};
    var turn = st.cur === seat && !st.over;
    var emp = !opts.review && !opts.past && G.empathy[seat];
    var status = '';
    if (!opts.review) {
      var nF = st.hands[seat].filter(function (o) { return K.notes[o].finessed; }).length;
      if (turn) status = opts.past ? 'this turn' : 'thinking…';
      if (S.coach >= 1 && nF && seat !== HUMAN) status = (status ? status + ' · ' : '') + 'finessed';
    }
    var h = '<div class="seat' + (turn ? ' turn' : '') + '" data-seatbox="' + seat + '">';
    h += '<div class="seat-h"><span class="turnpip"></span><span class="nm">' + (seat === HUMAN ? 'You' : H.NAMES[seat]) + '</span><span class="st">' + status + '</span>';
    if (!opts.review && !opts.past && seat !== HUMAN) h += '<button class="eye' + (emp ? ' on' : '') + '" data-emp="' + seat + '" title="See this hand the way ' + H.NAMES[seat] + ' sees it">' + (emp ? 'Their view' : 'Empathy') + '</button>';
    h += '</div>';
    h += handHTML({ st: st, K: K, seat: seat, faceUp: opts.review ? true : (seat !== HUMAN && !emp), coach: opts.review ? 2 : S.coach, review: !!opts.review, past: !!opts.past, lastClue: opts.lastClue, mark: opts.mark });
    h += '</div>';
    return h;
  }

  function boardHTML(st, K) {
    var h = '<div class="board"><div class="stacks">';
    for (var s = 0; s < 5; s++) {
      var top = st.stacks[s];
      h += '<div class="pile s-' + H.SUITS[s] + '">';
      h += top ? cardFace(H.ID(s, top), '') : '<div class="empty">' + H.SUITS[s].toUpperCase() + '</div>';
      h += '<div class="ht">';
      for (var r = 1; r <= 5; r++) h += '<i class="' + (r <= top ? 'on' : '') + '"></i>';
      h += '</div></div>';
    }
    h += '</div><div class="info"><div class="counters">';
    var cnt = function (k, v, tip) { return '<div class="cnt"' + (tip ? ' title="' + tip + '"' : '') + '><div class="lbl">' + k + '</div><div class="val">' + v + '</div></div>'; };
    var tok = '', str = '';
    for (var c = 0; c < 8; c++) tok += '<i class="' + (c < st.clues ? 'on' : '') + '"></i>';
    for (var k = 0; k < 3; k++) str += '<i class="' + (k < st.strikes ? 'on' : '') + '">✕</i>';
    h += cnt('Clues', '<div class="tokens">' + tok + '</div>' + st.clues) + cnt('Strikes', '<div class="strikes">' + str + '</div>') +
      cnt('Deck', st.deck.length) + cnt('Score', H.score(st) + '<small>/ 25</small>') +
      (st.finalTurns >= 0 ? cnt('Final round', st.finalTurns + (st.finalTurns === 1 ? ' turn' : ' turns') + ' left') :
        cnt('Phase', st.earlyGame ? 'Early Game' : 'Mid-Game', 'The Early Game lasts until someone discards'));
    h += '</div><div><div class="lbl">Discards</div><div class="discards">';
    var bySuit = [[], [], [], [], []];
    st.discard.forEach(function (o) { var id = st.cards[o].id; bySuit[H.idSuit(id)].push(id); });
    var any = false;
    bySuit.forEach(function (arr, s) {
      if (!arr.length) return;
      any = true;
      arr.sort(function (a, b) { return a - b; });
      h += '<div class="dcol">' + arr.map(function (id) {
        var crit = !H.isTrash(st, id) && H.discardCount(st, id) >= H.COPIES[H.idRank(id)] - 1 && H.idRank(id) < 5;
        return '<span class="mini s-' + H.SUITS[s] + (crit ? ' crit' : '') + '" title="' + H.idName(id) + (crit ? ' (the other copy is now critical)' : '') + '">' + H.idRank(id) + '</span>';
      }).join('') + '</div>';
    });
    if (!any) h += 'None yet';
    h += '</div></div></div></div>';
    return h;
  }

  function renderTable() {
    var st = G.st, K = G.K;
    var h = '<div class="mates">';
    for (var d = 1; d < st.nP; d++) h += seatHTML(st, K, (HUMAN + d) % st.nP);
    h += '</div>' + boardHTML(st, K);
    h += '<div class="seat me' + (st.cur === HUMAN && !st.over ? ' turn' : '') + (st.cur === HUMAN && !G.auto && !st.over ? ' clickable' : '') + '" data-seatbox="0">';
    h += '<div class="seat-h"><span class="turnpip"></span><span class="nm">You</span><div class="status" id="status"></div></div>';
    h += handHTML({ st: st, K: K, seat: HUMAN, faceUp: false, coach: S.coach });
    h += '<div class="actions"><button class="btn" id="b-hint" title="Shortcut: H">What would the guide do?</button>' +
      ' <button class="btn" id="b-valid" title="Shortcut: V">' + (G.validMoves ? 'Hide valid moves' : 'Show valid moves') + '</button></div>';
    if (G.suggestion) h += '<div class="suggestion">' + G.suggestion.html + '</div>';
    if (G.validMoves) h += G.validMoves;
    h += '</div>';
    $('table').innerHTML = h;
    // teammates are clickable on your turn
    if (st.cur === HUMAN && !G.auto && !st.over) [].forEach.call(document.querySelectorAll('.mates .seat'), function (e) { e.classList.add('clickable'); });
    renderStatus();
  }

  function renderStatus() {
    var el = $('status'); if (!el) return;
    var st = G.st;
    var hb = $('b-hint'); if (hb) hb.disabled = !(st.cur === HUMAN && !st.over && !G.auto);
    var vb = $('b-valid'); if (vb) vb.disabled = !(st.cur === HUMAN && !st.over && !G.auto);
    if (st.over) { el.innerHTML = 'Game over: <b>' + H.score(st) + '</b> points.'; return; }
    if (st.cur === HUMAN && !G.auto) {
      el.innerHTML = '<b>Your turn.</b> Click your card to play or discard it, or a teammate\'s to clue it.';
      return;
    }
    el.innerHTML = G.waitingNext ? H.NAMES[st.cur] + ' is ready. Press <b>Next</b> (or Space).' : H.NAMES[st.cur] + ' is thinking…';
  }

  // ------------------------------------------------------------------ log
  function renderLog() {
    var box = $('entries');
    // stay where you scrolled to look back; follow new entries only from the bottom
    var follow = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
    var html = '';
    G.log.forEach(function (e, i) { html += logEntry(e, i); });
    if (!G.log.length) html = '<div class="ent">' + (G.st.startSeat === HUMAN ? 'You go first.' : H.NAMES[G.st.startSeat] + ' goes first.') + ' Deal #' + G.seed + '.</div>';
    box.innerHTML = html;
    if (follow) box.scrollTop = box.scrollHeight;
  }

  function logEntry(e, li) {
    var a = e.act, coach = S.coach;
    var me = e.seat === HUMAN;
    var cls = 'ent' + (me ? ' me-ent' : '') + (li != null ? ' pick' : '');
    var h = '<span class="t">' + (a.turn + 1) + '</span>';
    if (a.type === 'clue') {
      var ex = H.explainClue(stateAt(e), e.info, HUMAN, coach);
      if (ex.involves && coach >= 1 && e.seat !== HUMAN) cls += ' inv';
      h += esc(ex.head);
      if (coach >= 1 && e.info.urgency) H.revealLines(stateAt(e), e.info).forEach(function (l) { h += '<div class="why">' + esc(l) + '</div>'; });
      if (ex.tag) {
        var tc = /Save/.test(ex.tag) ? ' save' : /Finesse|Prompt|involves/.test(ex.tag) ? ' fin' : /Unclear|Unconventional/.test(ex.tag) ? ' bad' : '';
        h += '<span class="ctag' + tc + '">' + esc(ex.tag) + '</span>';
      }
      if (coach >= 2) {
        h += '<div class="why">' + ex.lines.map(function (l) { return '<div>' + esc(l) + '</div>'; }).join('');
        ex.links.forEach(function (l) { h += '<div><a href="' + l + '" target="_blank" rel="noopener">guide page ↗</a></div>'; });
        if (e.d && e.d.house) h += '<div class="house">House rule (not from the guide): ' + esc(e.d.text) + '</div>';
        h += '</div>';
      }
    } else {
      if (a.type === 'play' && !a.success) cls += ' miss';
      h += esc(H.moveText(stateAt(e), a)).replace(/\S+$/, function (w) { return '<span class="nw">' + w + ' <span class="dot s-' + sl(a.id) + '"></span></span>'; });
      if (a.gainedClue) h += ' <span class="ctag">+1 clue</span>';
      if (e.info.ignoredFinesse && coach >= 1) h += '<div class="why">' + esc(H.Nm(e.seat)) + ' did not blind-play a finessed card, so the team drops that reading.</div>';
      if (e.d && coach >= 2 && e.seat !== HUMAN) h += '<div class="why' + (e.d.house ? ' house' : '') + '">' + (e.d.house ? 'House rule (not from the guide): ' : '') + esc(e.d.text) + '</div>';
      if (e.info.sarcastic != null && coach >= 1) h += '<div class="why">Sarcastic Discard: ' + esc(H.Nm(e.seat)) + ' saw that another player already has the ' + esc(H.idName(e.info.sarcastic)) + ' clued' + (e.info.sarcasticTo != null ? ' (' + esc(H.nm(e.info.sarcasticTo)) + ')' : '') + ', so the discarded copy was not needed.</div>';
      if (coach >= 1) H.revealLines(stateAt(e), e.info).forEach(function (l) { h += '<div class="why">' + esc(l) + '</div>'; });
      if (e.info.contradiction && coach >= 1) h += '<div class="why">That card was not what its note said, so ' + esc(H.poss(e.seat)) + ' notes are reset to the clues alone.</div>';
    }
    return '<div class="' + cls + '"' + (li != null ? ' data-li="' + li + '" title="Click to see the table as it was on this turn"' : '') + '>' + h + '</div>';
  }
  // the state at the time of a log entry is only needed for names; the live state is close enough
  function stateAt() { return G.st; }

  // ------------------------------------------------------------------ input
  function myTurn() { return G && G.st.cur === HUMAN && !G.st.over && !G.auto; }

  function closePop() { var p = $('pop'); p.style.display = 'none'; p.innerHTML = ''; if (G) { G.previewTouch = null; } }
  function openPop(anchor, html) {
    var p = $('pop');
    p.innerHTML = html; p.style.display = 'block';
    var r = anchor.getBoundingClientRect(), pw = p.offsetWidth, ph = p.offsetHeight;
    var x = Math.min(Math.max(8, r.left + r.width / 2 - pw / 2), window.innerWidth - pw - 8);
    var y = r.bottom + 10;
    if (y + ph > window.innerHeight - 8) y = Math.max(8, r.top - ph - 10);
    p.style.left = x + 'px'; p.style.top = y + 'px';
  }

  function ownCardPop(o) {
    G.sel = o; renderTable();
    var el = document.querySelector('.slotw[data-o="' + o + '"]');
    var slot = G.st.hands[HUMAN].indexOf(o) + 1;
    var canDiscard = G.st.clues < 8;
    var html = '<h4>Your slot ' + slot + '</h4><div class="row">' +
      '<button class="bigbtn" data-act="play" data-o="' + o + '">Play <kbd>P</kbd></button>' +
      '<button class="bigbtn" data-act="discard" data-o="' + o + '"' + (canDiscard ? '' : ' disabled title="8 clue tokens: you cannot discard"') + '>Discard <kbd>D</kbd></button></div>' +
      '<input id="unote" class="txt" placeholder="Your own note on this card…" value="' + esc(G.userNotes[o] || '') + '">';
    openPop(el, html);
  }

  function matePop(o, seat) {
    G.sel = o; renderTable();
    var c = G.st.cards[o];
    var el = document.querySelector('.slotw[data-o="' + o + '"]');
    var html = '<h4>Clue ' + H.NAMES[seat] + '</h4><div class="row">' +
      '<button class="bigbtn s s-' + H.SUITS[c.suit] + '" data-act="clue" data-t="' + seat + '" data-k="colour" data-v="' + c.suit + '">' + H.SUIT_NAMES[c.suit] + '</button>' +
      '<button class="bigbtn" data-act="clue" data-t="' + seat + '" data-k="rank" data-v="' + c.rank + '">' + c.rank + '</button></div>' +
      (G.st.clues === 0 ? '<div class="verdict bad">No clue tokens left.</div>' : '');
    openPop(el, html);
  }

  function cluePreview(target, clue) {
    var st = G.st;
    if (st.clues === 0) return;
    var ev = H.evalClue(st, G.K, HUMAN, target, clue);
    G.previewTouch = ev.touched;
    renderTable();
    var slots = ev.touched.map(function (o) { return st.hands[target].indexOf(o) + 1; });
    var h = '<h4>' + H.clueStr(clue) + ' to ' + H.NAMES[target] + '</h4><div class="preview">';
    h += '<div>Touches slot' + (slots.length > 1 ? 's ' : ' ') + '<b>' + slots.join(', ') + '</b>' + (S.coach >= 1 ? '; focus <b>slot ' + ev.info.focusSlot + '</b>' + (ev.info.chop ? ' (chop)' : '') : '') + '.</div>';
    if (S.coach >= 1) {
      var info = ev.info;
      h += '<div>' + H.NAMES[target] + ' will read it as a <b>' + H.kindLabel(info.kind) + '</b>: ' + (info.legalReading ? '<b>' + esc(H.compactIds(H.bits(info.cands))) + '</b>' : 'no reading fits') + '.</div>';
      info.reactions.forEach(function (r) {
        var sl2 = st.hands[r.seat].indexOf(r.order) + 1;
        if (r.self && r.type !== 'finesse') return;
        h += '<div>' + H.NAMES[r.seat] + ' will ' + (r.type === 'finesse' ? 'blind-play slot ' + sl2 + (r.self ? ' (Self-Finesse)' : ' (Finesse)') : 'play the clued card in slot ' + sl2 + ' (Prompt)') + '.</div>';
      });
      H.pendingText(st, info).forEach(function (t) { h += '<div>' + esc(t) + '</div>'; });
      h += '</div>';
      if (ev.legal) h += '<div class="verdict ok">Legal: <b>' + esc(ev.name) + '</b> on the ' + H.idName(ev.trueId) + (ev.cardsPlayed > 1 ? ', gets ' + ev.cardsPlayed + ' cards played' : '') + '.</div>';
      else {
        var probs = ev.problems.length ? ev.problems : ['Not a Play Clue or Save Clue by the guide'];
        if (ev.kind === 'tempo' && st.clues === 8 && ev.sound) probs = ['A Tempo Clue: allowed only because you cannot discard (8 clues).'];
        h += '<div class="verdict bad">' + probs.map(function (p) { return '<div>' + esc(p) + '</div>'; }).join('') + '<small>The AIs will still read it by the book.</small></div>';
      }
    } else h += '</div>';
    h += '<div class="row"><button class="bigbtn" data-act="back">Back</button><button class="bigbtn primary" data-act="confirm" data-t="' + target + '" data-k="' + clue.kind + '" data-v="' + clue.value + '">Give clue <kbd>⏎</kbd></button></div>';
    var el = document.querySelector('.slotw[data-o="' + ev.touched[0] + '"]');
    G.pendingClue = { target: target, clue: clue };
    openPop(el || $('table'), h);
  }

  function showHint() {
    if (!myTurn()) return;
    var d = H.chooseMove(G.st, G.K, HUMAN);
    G.usedHint = true;
    var orders = d.move.type === 'clue' ? H.touches(G.st, d.move.target, d.move.clue) : [d.move.order];
    var what = d.move.type === 'clue' ? 'clue <b>' + H.clueStr(d.move.clue) + '</b> to ' + H.NAMES[d.move.target] :
      '<b>' + d.move.type + '</b> your slot ' + (G.st.hands[HUMAN].indexOf(d.move.order) + 1);
    G.suggestion = { orders: orders, html: 'The guide would ' + what + '. <span class="soft">' + esc(d.text) + (d.house ? ' (house rule, not from the guide)' : '') + '</span>' };
    renderTable();
  }

  // Your valid moves this turn, from what you can see and know (any coach setting, by Patrick's choice).
  // Same list and order as the review; a required move leaves only itself.
  function showValid() {
    if (!myTurn()) return;
    if (G.validMoves) { G.validMoves = null; renderTable(); return; }
    var list;
    try { list = H.rankedMoves(H.clone(G.st), H.cloneK(G.K), HUMAN); } catch (e) { console.error(e); return; }
    G.usedHint = true;
    var h = '<div class="vm vm-live"><div class="vm-h">Your valid moves, best first</div>' +
      (list.must ? '<div class="vm-must">' + esc(list.must) + '</div>' : '') + '<ol>';
    list.forEach(function (o) { h += '<li>' + esc(o.label) + '<div class="vm-why">' + esc(o.why || '') + '</div></li>'; });
    G.validMoves = h + '</ol></div>';
    renderTable();
  }

  function onTableClick(ev) {
    var t = ev.target;
    var emp = t.closest('[data-emp]');
    if (emp) { var s = +emp.dataset.emp; G.empathy[s] = !G.empathy[s]; renderTable(); return; }
    if (t.closest('#b-hint')) { showHint(); return; }
    if (t.closest('#b-valid')) { showValid(); return; }
    var sw = t.closest('.slotw');
    if (!sw || !myTurn()) return;
    var o = +sw.dataset.o, seat = +sw.dataset.seat;
    if (seat === HUMAN) ownCardPop(o); else matePop(o, seat);
  }

  function onPopClick(ev) {
    var b = ev.target.closest('[data-act]');
    if (!b || b.disabled) return;
    var act = b.dataset.act;
    if (act === 'play' || act === 'discard') { saveUserNote(); doMove({ type: act, order: +b.dataset.o }); }
    else if (act === 'clue') cluePreview(+b.dataset.t, { kind: b.dataset.k, value: +b.dataset.v });
    else if (act === 'confirm') doMove({ type: 'clue', target: +b.dataset.t, clue: { kind: b.dataset.k, value: +b.dataset.v } });
    else if (act === 'back') { closePop(); G.sel = null; renderTable(); }
  }
  function saveUserNote() {
    var inp = $('unote');
    if (inp && G.sel != null) { var v = inp.value.trim(); if (v) G.userNotes[G.sel] = v; else delete G.userNotes[G.sel]; persist(); }
  }

  var keyState = { mate: -1 };
  function onKey(e) {
    if (e.target.type === 'range') { if (/^(Arrow|Page|Home|End)/.test(e.key)) return; } // the slider keeps its own keys, shortcuts still work
    else if (e.target.tagName === 'INPUT') {
      if (e.key === 'Enter') { saveUserNote(); closePop(); G.sel = null; renderTable(); }
      return;
    }
    if ($('modalroot').innerHTML && e.key === 'Escape') { closeModal(); return; }
    if ($('modalroot').innerHTML) {
      if (PV.idx >= 0 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault();
        showPast(PV.idx + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1));
        return;
      }
      if (RV.data && document.querySelector('.modal.review') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault();
        var dir = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
        RV.idx = Math.max(0, Math.min(RV.data.turns.length - 1, RV.idx + dir)); renderReview();
      }
      return;
    }
    var k = e.key.toLowerCase();
    if (k === ' ' && G.waitingNext) { e.preventDefault(); aiStep(); return; }
    if (k === 'escape') { closePop(); G.sel = null; keyState.mate = -1; renderTable(); return; }
    if (!myTurn()) return;
    if (k === 'h') { showHint(); return; }
    if (k === 'v') { showValid(); return; }
    if (k === 'enter' && G.pendingClue && $('pop').style.display !== 'none') { doMove({ type: 'clue', target: G.pendingClue.target, clue: G.pendingClue.clue }); return; }
    var hand = G.st.hands[HUMAN];
    if (/^[1-5]$/.test(k) && keyState.mate < 0 && +k <= hand.length) { ownCardPop(hand[+k - 1]); return; }
    if ((k === 'p' || k === 'd') && G.sel != null && hand.indexOf(G.sel) >= 0) {
      if (k === 'd' && G.st.clues >= 8) return;
      doMove({ type: k === 'p' ? 'play' : 'discard', order: G.sel }); return;
    }
    if ((k === 'b' && !(keyState.mate > 0)) || k === 'c' || k === 'd') { if (G.sel == null || hand.indexOf(G.sel) < 0) { keyState.mate = { b: 1, c: 2, d: 3 }[k]; return; } }
    if (keyState.mate > 0) {
      var m = keyState.mate; keyState.mate = -1;
      var clue = /^[1-5]$/.test(k) ? { kind: 'rank', value: +k } : H.SUITS.indexOf(k) >= 0 ? { kind: 'colour', value: H.SUITS.indexOf(k) } : null;
      if (clue && H.touches(G.st, m, clue).length) cluePreview(m, clue);
    }
  }

  // ------------------------------------------------------------------ modals
  var CLOSE = '<button class="btn icon" data-m="close" title="Close (Esc)" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
  function modalHead(title, cls) { return '<div class="mh' + (cls ? ' ' + cls : '') + '"><h2>' + title + '</h2>' + CLOSE + '</div>'; }
  function openModal(html, kind) {
    PV.idx = -1; // any other modal (end screen, menu) ends looking back
    if (kind === 'review') { H.Voice.stop(); H.Sounds.stop(); }
    $('modalroot').innerHTML = '<div class="modal-bg"><div class="modal' + (kind === 'review' ? ' review' : kind ? ' ' + kind : '') + '">' + html + '</div></div>';
  }
  function closeModal() { $('modalroot').innerHTML = ''; PV.idx = -1; }

  // ------------------------------------------------------------------ looking back (live game)
  // Clicking a game log entry shows the table just before that move, with only
  // what you knew then: your own cards stay face down with that moment's notes,
  // and the coach setting gates the aids exactly as it does on the live table.
  var PV = { idx: -1 };
  function pastAt(i) {
    var st = H.newGame({ seed: G.seed, start: G.start, players: 4, level: G.level });
    var K = H.newKnowledge(st);
    for (var j = 0; j < i; j++) {
      var m = G.moves[j];
      H.interpret(st, K, H.apply(st, { type: m.type, seat: st.cur, order: m.order, target: m.target, clue: m.clue }), { human: HUMAN });
    }
    return { st: st, K: K };
  }
  function pastLabel(e) {
    var a = e.act, who = e.seat === HUMAN ? 'You' : H.NAMES[e.seat];
    return who + ': ' + (a.type === 'clue' ? H.clueStr(a.clue) + ' → ' + (a.target === HUMAN ? 'you' : H.NAMES[a.target]) :
      a.type + ' ' + H.idStr(a.id) + (a.type === 'play' && !a.success ? ' ✕' : ''));
  }
  function showPast(i, fromClick) {
    if (!G || !G.log.length) return;
    closePop();
    PV.idx = Math.max(0, Math.min(G.log.length - 1, i));
    var e = G.log[PV.idx], a = e.act, p = pastAt(PV.idx), st = p.st, K = p.K;
    var whose = e.seat === HUMAN ? 'Your turn' : H.NAMES[e.seat] + '\'s turn';
    var verb = a.type === 'clue' ? 'gave a clue' : a.type === 'play' ? (a.success ? 'played' : 'misplayed') : 'discarded';
    var h = '<div class="rvhead pvhead"><h2>Turn ' + (a.turn + 1) + ' · ' + whose + '</h2>' +
      '<div class="rvsum">Looking back: the table as it was, with only what you knew then</div>' +
      '<div class="rvacts"><button class="btn primary" data-m="pvlive" title="Esc">Back to live game</button></div></div>';
    h += '<div class="rv pv"><div class="turnlist">';
    G.log.forEach(function (le, k) {
      h += '<button class="tl' + (k === PV.idx ? ' on' : '') + '" data-pv="' + k + '"><span class="n">' + (le.act.turn + 1) + '</span> ' + esc(pastLabel(le)) + '</button>';
    });
    h += '<button class="tl live" data-m="pvlive"><span class="n">now</span> Live game</button>';
    h += '</div><div class="rvmain">';
    h += '<div class="rvnav"><div><button class="btn" data-m="pvprev" title="Left arrow"' + (PV.idx ? '' : ' disabled') + '>◂ Prev</button>' +
      '<button class="btn" data-m="pvnext" title="Right arrow"' + (PV.idx < G.log.length - 1 ? '' : ' disabled') + '>Next ▸</button></div></div>';
    h += '<div class="gradebox pvmove"><div class="pvwho"><b>' + (e.seat === HUMAN ? 'You' : H.NAMES[e.seat]) + '</b> ' + verb + '. Before the move:</div>' + logEntry(e) + '</div>';
    h += '<div class="snap">' + boardHTML(st, K) + '</div></div>';
    var lc = a.type === 'clue' ? { touched: a.touched, fresh: e.info.fresh, focus: e.info.focus } : null;
    var mark = a.type === 'clue' ? { orders: a.touched, cls: 'hit' } : { orders: [a.order], cls: 'pastmv' };
    h += '<div class="rvhands snap">';
    for (var d = 0; d < st.nP; d++) h += seatHTML(st, K, d, { past: true, lastClue: lc, mark: mark });
    h += '</div></div>';
    var oldList = document.querySelector('.modal.review .turnlist');
    var keepTop = oldList ? oldList.scrollTop : null;
    openModal(h, 'review');
    PV.idx = Math.max(0, Math.min(G.log.length - 1, i)); // openModal clears it
    var list = document.querySelector('.modal .turnlist'), on = document.querySelector('.modal .tl.on');
    if (list && keepTop != null) list.scrollTop = keepTop;
    if (list && on && !fromClick) {
      var lr = list.getBoundingClientRect(), r = on.getBoundingClientRect();
      if (r.top < lr.top || r.bottom > lr.bottom) list.scrollTop += r.top - lr.top - lr.height / 2;
    }
  }

  function verdictLine(sc, st) {
    if (st.endReason === 'strikes') return 'Three strikes: the fireworks went off early.';
    if (sc === 25) return 'A perfect display!';
    if (sc >= 22) return 'A wonderful show.';
    if (sc >= 18) return 'A good show.';
    if (sc >= 12) return 'Some fireworks, some smoke.';
    return 'A quiet night.';
  }

  function showEnd() {
    var st = G.st, sc = H.score(st), rv = G.review;
    var s = rv ? rv.summary : null;
    var h = modalHead('') + '<div class="mb end"><div class="bigscore">' + sc + '<small> / 25</small></div><div class="endht">';
    for (var i = 0; i < 5; i++) {
      h += '<div class="ht s-' + H.SUITS[i] + '" title="' + H.SUIT_NAMES[i] + ' ' + st.stacks[i] + '">';
      for (var r = 1; r <= 5; r++) h += '<i class="' + (r <= st.stacks[i] ? 'on' : '') + '"></i>';
      h += '</div>';
    }
    h += '</div><p class="sub">' + verdictLine(sc, st) + '</p>' + (st.endReason === 'max' ? '<p class="sub endwhy">' + esc(H.endText(st)) + '</p>' : '');
    if (s) {
      h += '<div class="stats">' + stat('Strikes', st.strikes) + stat('Your turns', s.humanTurns) + stat('Same as the guide', s.matches) +
        stat('Other legal moves', s.ok) + stat('Convention slips', s.violations.length) + stat('Hints used', s.hints) + (s.unsure ? stat('Engine unsure', s.unsure) : '') + '</div>';
    }
    h += '<div class="endbtns"><button class="btn primary" data-m="review">Review the game</button><button class="btn" data-m="new">New game</button>' +
      '<button class="btn" data-m="replay">Replay this deal</button><button class="btn" data-m="copy">Copy game for Claude</button></div></div>';
    openModal(h, 'small');
  }
  function stat(k, v) { return '<div class="stat"><div class="k">' + k + '</div><div class="v">' + v + '</div></div>'; }

  var RV = { idx: 0, data: null, meta: null };
  function showReview(data, meta) {
    RV.data = data; RV.meta = meta;
    var first = data.turns.findIndex(function (t) { return t.grade === 'violation'; });
    RV.idx = first >= 0 ? first : 0;
    renderReview();
  }
  function renderReview(fromClick) {
    var data = RV.data, s = data.summary, t = data.turns[RV.idx];
    var chip = function (txt, cls) { return '<span' + (cls ? ' class="' + cls + '"' : '') + '>' + txt + '</span>'; };
    var strikeTxt = s.strikes.length ? s.strikes.length + ' strike' + (s.strikes.length > 1 ? 's' : '') + ' (turn ' + s.strikes.map(function (x) { return x.turn + 1; }).join(', ') + ')' : 'no strikes';
    var h = '<div class="rvhead"><h2>Review · deal #' + RV.meta.seed + '</h2><div class="rvsum">' +
      chip('<b>' + s.score + '/25</b>' + (s.endReason === 'strikes' ? ' struck out' : s.endReason === 'max' ? ' maximum possible' : '')) + chip(strikeTxt, s.strikes.length ? 'bad' : '') +
      chip('same as the guide ' + s.matches + '/' + s.humanTurns) + chip(s.violations.length + ' slip' + (s.violations.length === 1 ? '' : 's'), s.violations.length ? 'bad' : '') +
      (s.hints ? chip(s.hints + ' hint' + (s.hints > 1 ? 's' : '')) : '') +
      '</div><div class="rvacts"><button class="btn" data-m="copyrv" title="Copies the whole game as text, to paste to Claude with a question">Copy game for Claude</button><button class="btn" data-m="replay">Replay deal</button>' + CLOSE + '</div></div>';
    h += '<div class="rv"><div class="turnlist">';
    data.turns.forEach(function (tt, i) {
      var who = tt.seat === HUMAN ? 'You' : H.NAMES[tt.seat];
      var what = tt.act.type === 'clue' ? H.clueStr(tt.act.clue) + ' → ' + (tt.act.target === HUMAN ? 'you' : H.NAMES[tt.act.target]) : tt.act.type + ' ' + H.idStr(tt.act.id) + (tt.act.type === 'play' && !tt.act.success ? ' ✕' : '');
      var cx = tt.complex;
      h += '<button class="tl' + (i === RV.idx ? ' on' : '') + (cx ? ' cx' : '') + '"' + (cx ? ' title="' + esc(cx.name + ': ' + cx.text) + '"' : '') + ' data-turn="' + i + '"><span class="n">' + (tt.turn + 1) + '</span> ' + who + ': ' + esc(what) +
        (tt.grade ? '<span class="g ' + tt.grade + '">' + (tt.grade === 'match' ? 'guide' : tt.grade === 'ok' ? 'ok' : tt.grade === 'unsure' ? 'unsure' : 'slip') + '</span>' : '') +
        (cx ? '<span class="cxb"><i>◆</i> ' + esc(cx.name) + '</span>' : '') + '</button>';
    });
    h += '</div><div class="rvmain">';
    h += '<div class="rvnav"><div><button class="btn" data-m="prev" title="Left arrow">◂ Prev</button><button class="btn" data-m="nextturn" title="Right arrow">Next ▸</button></div>' +
      '<button class="btn" data-m="from">Play from this turn</button></div>';
    var parts = reviewTurnHTML(t);
    h += parts.info + '</div><div class="rvhands snap">' + parts.hands + '</div></div>';
    // keep the turn list where it was: re-rendering would reset it to the top
    var oldList = document.querySelector('.modal.review .turnlist');
    var keepTop = oldList ? oldList.scrollTop : null;
    var oldModal = document.querySelector('.modal.review');
    var keepModal = oldModal ? oldModal.scrollTop : 0;
    var oldHands = document.querySelector('.modal.review .rvhands');
    var keepHands = oldHands ? oldHands.scrollTop : 0;
    openModal(h, 'review');
    var list = document.querySelector('.turnlist'), on = document.querySelector('.tl.on');
    if (list && keepTop != null) list.scrollTop = keepTop;
    document.querySelector('.modal.review').scrollTop = keepModal;
    var hands = document.querySelector('.rvhands'); if (hands) hands.scrollTop = keepHands;
    // a click never moves the list; arrow keys, Prev/Next and first open scroll only if the turn is out of view
    if (list && on && !fromClick) {
      var lr = list.getBoundingClientRect(), r = on.getBoundingClientRect();
      if (r.top < lr.top) list.scrollTop -= lr.top - r.top + 4;
      else if (r.bottom > lr.bottom) list.scrollTop += r.bottom - lr.bottom + 4;
    }
  }
  function reviewTurnHTML(t) {
    var st = t.before.st, K = t.before.K;
    var h = '<div class="gradebox">';
    if (t.grade) h += '<span class="g grade ' + t.grade + '">' +
      (t.grade === 'match' ? 'Same as the guide' : t.grade === 'ok' ? 'A different legal move' : t.grade === 'unsure' ? 'Engine unsure' : 'Convention slip') + (t.hint ? ' · hint used' : '') + '</span>';
    h += '<b>Turn ' + (t.turn + 1) + ':</b> ' + esc(H.moveText(st, t.act));
    if (t.act.type === 'clue') {
      var ex = H.explainClue(st, t.info, HUMAN, 2);
      var cx = t.complex;
      h += ' ' + (cx ? '<span class="cxb"><i>◆</i> ' + esc(cx.name) + '</span>' : '<span class="ctag">' + esc(H.trueName(t.info, st)) + '</span>');
      // the numbered lines keep to what you could see; for a clue to you, add how it really worked
      if (cx) h += '<div class="para">' + esc(cx.text) + (cx.how && t.act.target === HUMAN ? ' ' + esc(cx.how) : '') + ' <a href="' + cx.link + '" target="_blank" rel="noopener">guide ↗</a></div>';
      h += '<div class="para soft">' + ex.lines.map(esc).join('<br>') + '</div>';
    } else if (t.decision) h += '<div class="para soft">' + esc(t.decision.text) + '</div>';
    if (t.grade) {
      if (t.grade !== 'match') h += '<div class="para">The guide would: ' + esc(describeMove(st, t.guide.move)) + '. <span class="soft">' + esc(t.guide.text) + '</span></div>';
      if (t.grade === 'unsure') h += '<div class="para g unsure">Engine unsure: the engine refuses this clue for the reason below, but played forward two rounds it works with no misplay and scores at least as well as the engine\'s pick. That usually means a gap in the engine, not a mistake by you, so it is not counted as a slip.</div>';
      if (t.problems.length) h += '<ul>' + t.problems.map(function (p) { return '<li>' + esc(p.text) + ' <a href="' + p.link + '" target="_blank" rel="noopener">guide ↗</a></li>'; }).join('') + '</ul>';
    }
    h += movesHTML(t);
    h += '</div><div class="snap">' + boardHTML(st, K) + '</div>';
    // markers for the clue given on THIS turn, shown on the hands before it lands
    var lc = t.act.type === 'clue' ? { touched: t.act.touched, fresh: t.info.fresh, focus: t.info.focus } : null;
    var hands = '';
    for (var d = 0; d < st.nP; d++) hands += seatHTML(st, K, d, { review: true, lastClue: lc });
    return { info: h, hands: hands };
  }
  // Every valid move on this turn, in the engine's order; marks what was played.
  function movesHTML(t) {
    var st = t.before.st, K = t.before.K, list;
    if (!t.options) { try { t.options = H.rankedMoves(H.clone(st), H.cloneK(K), t.seat); } catch (e) { console.error(e); t.options = []; } }
    list = t.options;
    if (!list.length) return '';
    var who = t.seat === HUMAN ? 'your' : H.poss(t.seat);
    var played = -1;
    list.forEach(function (o, i) { if (played < 0 && H.sameMove(o.move, t.act)) played = i; });
    var h = '<div class="vm"><div class="vm-h">Valid moves for ' + esc(who === 'your' ? 'you' : H.NAMES[t.seat]) + ', in the engine\'s order' +
      (played < 0 ? ' <span class="vm-off">(the move made is not on this list)</span>' : '') + '</div>' +
      (list.must ? '<div class="vm-must">' + esc(list.must) + '</div>' : '') + '<ol>';
    list.forEach(function (o, i) {
      h += '<li class="' + (o.pick ? 'vm-pick' : '') + (i === played ? ' vm-played' : '') + '">' + esc(o.label) +
        (o.pick ? ' <span class="ctag">engine pick</span>' : '') + (i === played ? ' <span class="ctag save">played</span>' : '') +
        '<div class="vm-why">' + esc(o.why || '') + '</div></li>';
    });
    return h + '</ol></div>';
  }

  function describeMove(st, m) {
    if (m.type === 'clue') return 'clue ' + H.clueStr(m.clue) + ' to ' + (m.target === HUMAN ? 'you' : H.NAMES[m.target]);
    return m.type + ' slot ' + (st.hands[st.cur].indexOf(m.order) + 1);
  }

  var HL = 0; // history filter: 0 = all levels
  function showHistory() {
    var all = H.Store.history();
    var lv = function (g) { return g.level || 1; };
    var list = all.map(function (g, i) { return { g: g, i: i }; }).filter(function (x) { return !HL || lv(x.g) === HL; });
    var h = modalHead('History') + '<div class="mb">';
    var levels = [];
    all.forEach(function (g) { if (levels.indexOf(lv(g)) < 0) levels.push(lv(g)); });
    levels.sort(function (a, b) { return a - b; });
    if (levels.length) {
      h += '<div class="lvtabs"><button class="btn' + (!HL ? ' on' : '') + '" data-m="hlevel" data-l="all">All</button>' + levels.map(function (l) {
        var gs = all.filter(function (g) { return lv(g) === l; });
        var a = gs.reduce(function (s, g) { return s + g.score; }, 0) / gs.length;
        return '<button class="btn' + (HL === l ? ' on' : '') + '" data-m="hlevel" data-l="' + l + '">Level ' + l + ' · ' + gs.length + ' game' + (gs.length > 1 ? 's' : '') + ' · avg ' + a.toFixed(1) + '</button>';
      }).join('') + '</div>';
    }
    if (!list.length) h += '<p class="sub">No finished games yet.</p>';
    else {
      var avg = list.reduce(function (a, x) { return a + x.g.score; }, 0) / list.length;
      var slips = list.reduce(function (a, x) { return a + x.g.violations; }, 0) / list.length;
      h += '<p class="sub">' + list.length + (list.length === 1 ? ' game' : ' games') + ' · average ' + avg.toFixed(1) + ' · ' + slips.toFixed(1) + ' slips per game</p><table class="hist"><tr><th>Date</th><th>Level</th><th>Deal</th><th>Score</th><th>Strikes</th><th>Slips</th><th>Hints</th><th></th></tr>';
      list.forEach(function (x) {
        var g = x.g, i = x.i;
        h += '<tr><td>' + new Date(g.date).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) + '</td><td data-k="Level">' + lv(g) + '</td><td data-k="Deal">#' + g.seed + '</td><td class="sc"><b>' + g.score + '</b>' + (g.endReason === 'strikes' ? ' ✕' : '') + '</td><td data-k="Strikes">' + g.strikes + '</td><td data-k="Slips">' + g.violations + '</td><td data-k="Hints">' + (g.hints || 0) + '</td>' +
          '<td><button class="btn" data-m="hrev" data-i="' + i + '">Review</button> <button class="btn" data-m="hplay" data-i="' + i + '">Replay</button></td></tr>';
      });
      h += '</table>';
    }
    openModal(h + '</div>');
  }

  // New game: pick the table level (H-Group learning path).
  var NG = { level: 1 };
  function showNewGame() {
    if (!$('modalroot').querySelector('.ngpick')) NG.level = H.clampLevel(S.level); // just opened, not a pick inside it
    var LV = H.LEVELS;
    var h = modalHead('New game', 'ngpick') + '<div class="mb">' +
      '<p class="sub">Pick the table level. Bob, Cathy and Donald play the whole game with exactly the conventions up to that level of the <a href="https://hanabi.github.io/learning-path" target="_blank" rel="noopener">H-Group learning path ↗</a>, read your clues at that level, and the coach and review grade at that level.</p>' +
      '<div class="lvgrid">';
    for (var l = 1; l <= 10; l++) {
      var ok = l <= LV.MAX;
      h += '<button class="btn lvb' + (NG.level === l ? ' on' : '') + '"' + (ok ? ' data-m="pick" data-l="' + l + '"' : ' disabled title="Not built yet"') + '><b>' + l + '</b><span>' + LV.NAMES[l] + (ok ? '' : ' · soon') + '</span></button>';
    }
    h += '</div>';
    var adds = NG.level > 1 ? H.newAt(NG.level) : [];
    h += '<div class="lvnew"><h3>' + (NG.level === 1 ? 'Level 1 is the beginner\'s guide' : 'New at level ' + NG.level + ': ' + LV.NAMES[NG.level]) + '</h3>';
    if (NG.level === 1) h += '<div class="sub">Play Clues, Save Clues, chop, focus, Good Touch, Prompts and Finesses. <a href="https://hanabi.github.io/beginner" target="_blank" rel="noopener">Guide ↗</a></div>';
    else h += '<ul>' + adds.map(function (c) { return '<li><a href="' + c.link + '" target="_blank" rel="noopener">' + esc(c.name) + '</a>' + (c.kind === 'strategy' ? ' (strategy)' : '') + (c.blurb ? ': ' + esc(c.blurb) : '') + '</li>'; }).join('') + '</ul>';
    h += '</div></div><div class="mf"><button class="btn primary" data-m="start">Start level ' + NG.level + ' game</button></div>';
    openModal(h, 'mid');
  }

  // Copy the whole game as text for pasting to an assistant (65_export.js).
  function copyGame(btn, meta, opts) {
    var text;
    try { text = H.exportGame(meta.seed, meta.start, meta.moves, HUMAN, { level: meta.level || 1, live: opts.live, viewTurn: opts.viewTurn }); }
    catch (e) { console.error(e); btn.textContent = 'Could not build the export'; return; }
    window.__hanabiExport = text;
    function done(ok) { btn.textContent = ok ? 'Copied ✓ (' + Math.round(text.length / 1000) + ' KB) · paste it to Claude' : 'Copy failed'; }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta); done(ok);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
    else fallback();
  }

  function showMenu() {
    var h = modalHead('Menu') + '<div class="mb">' +
      '<div class="menu">' +
      '<label class="mvol"><span>Volume</span><input type="range" class="vols" id="mvol" min="0" max="100" step="5" value="' + S.vol + '"></label>' +
      '<button class="btn" data-m="copy" title="Copies the whole game so far as text, to paste to Claude with a question">Copy game for Claude</button>' +
      '<button class="btn" data-m="history">History and past reviews</button>' +
      (G.st.over ? '<button class="btn" data-m="review">Review this game</button>' : '') +
      '<div class="deal"><input id="seedin" class="txt" placeholder="Deal number" inputmode="numeric"><button class="btn" data-m="seed">Play this deal</button></div>' +
      '<button class="btn" data-m="help">How to play and shortcuts</button>' +
      '<a class="btn" href="https://hanabi.github.io/beginner" target="_blank" rel="noopener">Open the beginner\'s guide ↗</a></div></div>';
    openModal(h, 'small');
  }

  function showHelp() {
    var h = modalHead('How to play') + '<div class="mb">' +
      '<p class="sub">You play with Bob, Cathy and Donald. They follow the H-Group conventions exactly, up to the table level you pick under New game (level 1 is the beginner\'s guide), and read your clues the same way, so this is a place to practise those conventions.</p>' +
      '<ul class="helplist"><li>Your cards are face down. The clues on them show as a colour tint, a number, and small pips for what is still possible.</li>' +
      '<li>Newest cards are on the left (slot 1). Your <b>chop</b> is your rightmost unclued card.</li>' +
      '<li><b>Coach</b>: Off is a plain table. Hints writes the convention notes on every card and names each clue, but only says when a clue involves your hand. Full explains every clue with the guide\'s three questions.</li>' +
      '<li>Before you give a clue you see a preview: what it touches, where the focus is, how the receiver will read it, and whether it is legal.</li>' +
      '<li><b>Empathy</b> on a teammate shows their hand the way they see it.</li>' +
      '<li><b>Show valid moves</b> lists every move the conventions allow this turn, best first, from what you can see and know. If a move is required, such as blind-playing a Finesse, it is the only one listed. It counts as a hint.</li>' +
      '<li><b>Copy game for Claude</b> (More menu, end screen and review) copies the whole game as text: every turn, hand, note and the engine\'s reasons. Paste it to Claude with your question. In a game still going, your own unseen cards are kept in a marked block at the end.</li>' +
      '<li>Click any <b>game log</b> entry to look back at the table as it was on that turn: whose turn it was, their move, and only what you knew then. The game waits until you press <b>Back to live game</b> (or Esc); arrow keys step through turns.</li>' +
      '<li><b>Spoken clues</b>: every clue is said out loud, just the number or the colour. The speaker button at the top mutes all sound and the slider sets the volume.</li>' +
      '<li><b>Sound effects</b>: a discard, a card played correctly, a strike and the end of the game each have their own sound, for every player.</li>' +
      '<li>The game ends as soon as no more points are possible: if both green 4s are gone, the most anyone can score is 23, and the game stops at 23.</li>' +
      '<li>After the game, the review grades each of your turns against the guide, and marks with ◆ every clue that was more than a plain Play Clue, Save Clue or 5 Stall.</li></ul>' +
      '<div class="helpgrid"><kbd>1</kbd><span>…<kbd>4</kbd> select your card, then <kbd>P</kbd> play or <kbd>D</kbd> discard</span>' +
      '<kbd>B</kbd><span><kbd>C</kbd> <kbd>D</kbd> pick Bob, Cathy or Donald, then <kbd>R</kbd><kbd>Y</kbd><kbd>G</kbd><kbd>B</kbd><kbd>P</kbd> or <kbd>1</kbd>–<kbd>5</kbd> for a clue preview</span>' +
      '<kbd>Enter</kbd><span>give the previewed clue</span><kbd>H</kbd><span>what would the guide do?</span><kbd>V</kbd><span>show your valid moves</span><kbd>Space</kbd><span>next AI move in Step mode</span><kbd>Esc</kbd><span>cancel</span></div></div>';
    openModal(h, 'mid');
  }

  function onModalClick(ev) {
    var b = ev.target.closest('[data-m]');
    if (ev.target.classList.contains('modal-bg')) { closeModal(); return; }
    var pv = ev.target.closest('[data-pv]');
    if (pv) { showPast(+pv.dataset.pv, true); return; }
    var tl = ev.target.closest('[data-turn]');
    if (tl) { RV.idx = +tl.dataset.turn; renderReview(true); return; }
    if (!b) return;
    var m = b.dataset.m;
    if (m === 'close' || m === 'pvlive') closeModal();
    else if (m === 'pvprev') showPast(PV.idx - 1);
    else if (m === 'pvnext') showPast(PV.idx + 1);
    else if (m === 'new') { closeModal(); startGame({}); }
    else if (m === 'newgame') showNewGame();
    else if (m === 'pick') { NG.level = +b.dataset.l; showNewGame(); }
    else if (m === 'start') { closeModal(); startGame({ level: NG.level }); }
    else if (m === 'hlevel') { HL = b.dataset.l === 'all' ? 0 : +b.dataset.l; showHistory(); }
    else if (m === 'replay') { var meta = RV.meta || G; closeModal(); startGame({ seed: meta.seed, start: meta.start, level: meta.level }); }
    else if (m === 'review') { if (!G.review) G.review = H.review(G.seed, G.start, G.moves, HUMAN, 4, gameOpts(G)); showReview(G.review, { seed: G.seed, start: G.start, moves: G.moves, level: G.level }); }
    else if (m === 'prev') { RV.idx = Math.max(0, RV.idx - 1); renderReview(); }
    else if (m === 'nextturn') { RV.idx = Math.min(RV.data.turns.length - 1, RV.idx + 1); renderReview(); }
    else if (m === 'from') { var mm = RV.meta; closeModal(); startGame({ seed: mm.seed, start: mm.start, level: mm.level, moves: mm.moves.slice(0, RV.data.turns[RV.idx].turn) }); }
    else if (m === 'history') showHistory();
    else if (m === 'copy') copyGame(b, { seed: G.seed, start: G.start, moves: G.moves, level: G.level }, { live: !G.st.over });
    else if (m === 'copyrv') copyGame(b, RV.meta, { viewTurn: RV.data.turns[RV.idx] ? RV.data.turns[RV.idx].turn : null });
    else if (m === 'help') showHelp();
    else if (m === 'seed') { var v = parseInt(($('seedin').value || '').replace(/\D/g, ''), 10); if (!isNaN(v)) { closeModal(); startGame({ seed: v }); } }
    else if (m === 'hrev' || m === 'hplay') {
      var g = H.Store.history()[+b.dataset.i];
      if (m === 'hplay') { closeModal(); startGame({ seed: g.seed, start: g.start, level: g.level || 1 }); }
      else showReview(H.review(g.seed, g.start, g.moves, HUMAN, 4, gameOpts(g)), { seed: g.seed, start: g.start, moves: g.moves, level: g.level || 1 });
    }
  }

  function flashStrike() {
    var t = $('table'); t.animate && t.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 300 });
  }

  // ------------------------------------------------------------------ fireworks
  var FX = (function () {
    var cv = null, ctx = null, parts = [], running = false;
    var COLORS = { r: '#ff5a5f', y: '#ffd400', g: '#3ddc84', b: '#4f8bff', p: '#b47cff' };
    var reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    function ensure() {
      if (cv) return;
      cv = document.createElement('canvas'); cv.className = 'fx'; document.body.appendChild(cv); ctx = cv.getContext('2d');
      var rs = function () { cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio; }; rs(); addEventListener('resize', rs);
    }
    function burst(s, scale, x, y) {
      if (reduce) return;
      ensure();
      x = x != null ? x : innerWidth * (0.25 + Math.random() * 0.5); y = y != null ? y : innerHeight * (0.2 + Math.random() * 0.25);
      var n = 70 * (scale || 1);
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2, sp = (1.5 + Math.random() * 4) * (scale || 1) * 0.8;
        parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 60 + Math.random() * 40, c: COLORS[s] || '#fff' });
      }
      if (!running) { running = true; requestAnimationFrame(tick); }
    }
    function tick() {
      var d = devicePixelRatio;
      ctx.clearRect(0, 0, cv.width, cv.height);
      parts = parts.filter(function (p) { return p.life > 0; });
      parts.forEach(function (p) {
        p.x += p.vx; p.y += p.vy; p.vy += 0.05; p.vx *= 0.985; p.life--;
        ctx.globalAlpha = Math.min(1, p.life / 40); ctx.fillStyle = p.c;
        ctx.beginPath(); ctx.arc(p.x * d, p.y * d, 2.2 * d, 0, 7); ctx.fill();
      });
      if (parts.length) requestAnimationFrame(tick); else { running = false; ctx.clearRect(0, 0, cv.width, cv.height); }
    }
    function show(level) {
      var k = 0, n = level * 4;
      (function next() { if (k++ >= n) return; burst(H.SUITS[k % 5], 1.1); setTimeout(next, 260); })();
    }
    return { burst: burst, show: show };
  })();

  // ------------------------------------------------------------------ boot
  function init() {
    var q = new URLSearchParams(location.search);
    if (q.has('coach')) S.coach = Math.max(0, Math.min(2, +q.get('coach') || 0));
    if (q.has('fast')) S.speed = 2;
    if (q.has('level')) S.level = H.clampLevel(q.get('level'));
    $('coachseg').addEventListener('click', function (e) { var b = e.target.closest('[data-c]'); if (!b) return; S.coach = +b.dataset.c; H.Store.setSetting('coach', S.coach); closePop(); renderAll(); });
    $('speedseg').addEventListener('click', function (e) { var b = e.target.closest('[data-s]'); if (!b) return; S.speed = +b.dataset.s; H.Store.setSetting('speed', S.speed); renderHeader(); schedule(); });
    $('b-mute').addEventListener('click', function (e) {
      if (soundOff()) setVoice(S.vol || 50, false); else setVoice(S.vol, true);
      if (e.detail) this.blur(); // after a mouse click, Enter must give a clue, not press this again
    });
    $('vol').addEventListener('input', function () { setVoice(+this.value, false); });
    // letting go of the slider repeats the last clue (or plays a sound if there is none), so you can hear the new volume
    $('vol').addEventListener('change', function () {
      if (H.Voice.ok) for (var i = G.moves.length - 1; i >= 0; i--) if (G.moves[i].type === 'clue') { H.Voice.clue(G.moves[i].clue); return; }
      H.Sounds.play('play');
    });
    ['click', 'keydown'].forEach(function (t) { document.addEventListener(t, function () { H.Voice.prime(); H.Sounds.prime(); }, true); });
    // phones have the slider in the More menu, next to the mute button's setting
    $('modalroot').addEventListener('input', function (e) { if (e.target.id === 'mvol') setVoice(+e.target.value, false); });
    $('modalroot').addEventListener('change', function (e) { if (e.target.id === 'mvol') $('vol').dispatchEvent(new Event('change')); });
    var top = document.querySelector('header.top');
    var fit = function () { document.documentElement.style.setProperty('--hh', Math.ceil(top.getBoundingClientRect().height) + 'px'); };
    fit(); if (window.ResizeObserver) new ResizeObserver(fit).observe(top); else addEventListener('resize', fit);
    $('b-new').addEventListener('click', function () { showNewGame(); });
    $('b-menu').addEventListener('click', showMenu);
    $('b-next').addEventListener('click', function () { if (G.waitingNext) aiStep(); });
    $('table').addEventListener('click', onTableClick);
    $('pop').addEventListener('click', onPopClick);
    $('entries').addEventListener('click', function (e) {
      if (e.target.closest('a')) return; // guide links still open
      var ent = e.target.closest('[data-li]');
      if (ent) showPast(+ent.dataset.li);
    });
    $('modalroot').addEventListener('click', onModalClick);
    document.addEventListener('keydown', onKey);
    document.addEventListener('click', function (e) {
      if ($('pop').style.display === 'none' || !e.target.isConnected) return;
      if (!e.target.closest('#pop') && !e.target.closest('.slotw')) { saveUserNote(); closePop(); if (G) { G.sel = null; renderTable(); } }
    });
    var auto = q.get('auto') === '1';
    var cur = H.Store.current();
    if (q.has('seed')) startGame({ seed: +q.get('seed'), auto: auto });
    else if (cur && !auto && !q.has('level')) startGame({ seed: cur.seed, start: cur.start, moves: cur.moves, userNotes: cur.userNotes, level: cur.level || 1 });
    else startGame({ auto: auto });
    window.__hanabi = { get G() { return G; }, H: H, startGame: startGame, showPast: showPast, showReview: showReview, get pastIdx() { return PV.idx; } };
  }

  H.UI = { init: init, startGame: startGame };
})(globalThis.H);
