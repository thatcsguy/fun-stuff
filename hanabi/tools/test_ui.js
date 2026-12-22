// Browser test: plays whole games through real clicks (the human follows the
// guide's suggestion), then opens the end screen, review and history.
// Usage: node tools/test_ui.js [games=2] [--shots] [--level N]
const { chromium } = require('playwright');
const path = require('path');
const url = 'file://' + path.resolve(__dirname, '..', 'index.html');
const games = +(process.argv[2] || 2);
const shots = process.argv.includes('--shots');
const LEVEL = process.argv.includes('--level') ? +process.argv[process.argv.indexOf('--level') + 1] : 1;

async function playOne(p, seed, coach) {
  await p.goto(url + '?seed=' + seed + '&coach=' + coach + '&fast=1&level=' + LEVEL);
  const lv = await p.evaluate(() => window.__hanabi.G.st.level);
  if (lv !== LEVEL) throw new Error('game level ' + lv + ', expected ' + LEVEL);
  let guard = 0;
  while (guard++ < 200) {
    const s = await p.evaluate(() => {
      const G = window.__hanabi.G;
      return { over: G.st.over, cur: G.st.cur };
    });
    if (s.over) break;
    if (s.cur !== 0) { await p.waitForTimeout(40); guard--; continue; }
    const mv = await p.evaluate(() => {
      const G = window.__hanabi.G, H = window.__hanabi.H;
      const d = H.chooseMove(G.st, G.K, 0);
      return d.move;
    });
    if (mv.type === 'clue') {
      const o = await p.evaluate(m => window.__hanabi.H.touches(window.__hanabi.G.st, m.target, m.clue)[0], mv);
      await p.click('.slotw[data-o="' + o + '"] .card');
      await p.click('#pop [data-act="clue"][data-k="' + mv.clue.kind + '"]');
      await p.click('#pop [data-act="confirm"]');
    } else {
      await p.click('.slotw[data-o="' + mv.order + '"] .card');
      await p.click('#pop [data-act="' + mv.type + '"]');
    }
    await p.waitForFunction(() => window.__hanabi.G.st.cur !== 0 || window.__hanabi.G.st.over, null, { timeout: 5000 });
  }
  await p.waitForSelector('.modal [data-m="review"]', { timeout: 10000 });
  const score = await p.evaluate(() => window.__hanabi.H.score(window.__hanabi.G.st));
  if (shots) await p.screenshot({ path: '/tmp/ui-end-' + seed + '.png' });
  await p.click('.modal [data-m="review"]');
  await p.waitForSelector('.modal [data-m="nextturn"]');
  for (let i = 0; i < 5; i++) await p.click('.modal [data-m="nextturn"]');
  const vm = await p.$$eval('.modal .vm li', els => els.length);
  if (!vm) throw new Error('review turn shows no valid-moves list');
  // complex clues: one badge per marked turn, and the detail of a marked turn names it
  const cx = await p.evaluate(() => {
    const G = window.__hanabi.G, want = G.review.turns.map((t, i) => t.complex ? i + ':' + t.complex.name : '').filter(Boolean);
    const got = [...document.querySelectorAll('.modal .tl.cx')].map(b => b.dataset.turn + ':' + b.querySelector('.cxb').textContent.replace('◆ ', ''));
    return { want, got };
  });
  if (JSON.stringify(cx.want) !== JSON.stringify(cx.got)) throw new Error('complex-clue badges ' + cx.got + ', expected ' + cx.want);
  if (cx.want.length) {
    await p.click('.modal .tl.cx');
    const name = await p.textContent('.modal .gradebox > .cxb');
    if (name !== '◆ ' + cx.want[0].split(':')[1]) throw new Error('turn detail says ' + name + ', expected ' + cx.want[0]);
  }
  if (shots) await p.screenshot({ path: '/tmp/ui-review-' + seed + '.png' });
  await p.click('.modal [data-m="close"]');
  return score;
}

// Looking back in a live game: clicking a log entry shows the table before that
// move with only the knowledge the player had then, and Esc returns to the game.
async function lookBack(b, errs) {
  const p = await b.newPage({ viewport: { width: 1360, height: 900 } });
  p.on('pageerror', e => errs.push('lookback: ' + e.message));
  await p.goto(url + '?seed=21&coach=2&auto=1&fast=1&level=' + LEVEL);
  // record what your own hand's notes said on the live table at each log length
  await p.evaluate(() => {
    window.__seen = {};
    const rec = () => {
      const G = window.__hanabi.G;
      const notes = [...document.querySelectorAll('#table .seat.me .note:not(.mine)')].map(n => n.textContent);
      window.__seen[G.log.length] = { notes, faces: document.querySelectorAll('#table .seat.me .card.face').length };
    };
    rec();
    new MutationObserver(rec).observe(document.getElementById('table'), { childList: true, subtree: true });
  });
  await p.waitForFunction(() => window.__hanabi.G.log.length >= 14, null, { timeout: 20000 });
  const checks = [3, 8, 12];
  for (const i of checks) {
    await p.evaluate(i => document.querySelector('#entries [data-li="' + i + '"]').click(), i); // the log re-renders every few ms at this speed
    await p.waitForSelector('.modal .pv');
    const r = await p.evaluate(i => {
      const G = window.__hanabi.G, e = G.log[i];
      const me = document.querySelector('.modal [data-seatbox="0"]');
      const turnBoxes = [...document.querySelectorAll('.modal .seat.turn')].map(x => +x.dataset.seatbox);
      return {
        idx: window.__hanabi.pastIdx, seat: e.seat, turnBoxes,
        faces: me.querySelectorAll('.card.face').length,
        mateFaces: document.querySelectorAll('.modal [data-seatbox="1"] .card.face').length,
        notes: [...me.querySelectorAll('.note:not(.mine)')].map(n => n.textContent),
        title: document.querySelector('.modal .pvhead h2').textContent,
        marked: document.querySelectorAll('.modal .card.hit, .modal .card.pastmv').length,
        logLen: G.log.length
      };
    }, i);
    const seen = await p.evaluate(i => window.__seen[i], i);
    if (r.idx !== i) errs.push('lookback: opened turn index ' + r.idx + ', expected ' + i);
    if (r.faces) errs.push('lookback turn ' + i + ': your own cards are shown face up');
    if (!r.mateFaces) errs.push('lookback turn ' + i + ': teammates\' cards are not shown');
    if (r.turnBoxes.length !== 1 || r.turnBoxes[0] !== r.seat) errs.push('lookback turn ' + i + ': turn marker on ' + r.turnBoxes + ', expected seat ' + r.seat);
    if (!/^Turn \d+ · /.test(r.title)) errs.push('lookback title: ' + r.title);
    if (!r.marked) errs.push('lookback turn ' + i + ': the move is not marked on the cards');
    if (!seen) errs.push('lookback: no live record for log length ' + i);
    else if (JSON.stringify(seen.notes) !== JSON.stringify(r.notes)) errs.push('lookback turn ' + i + ': notes ' + JSON.stringify(r.notes) + ' differ from live ' + JSON.stringify(seen.notes));
    // the game waits while you look back
    await p.waitForTimeout(600);
    const after = await p.evaluate(() => window.__hanabi.G.log.length);
    if (after !== r.logLen) errs.push('lookback: the game kept going while looking back');
    // arrows step through turns
    await p.keyboard.press('ArrowRight');
    const stepped = await p.evaluate(() => window.__hanabi.pastIdx);
    if (stepped !== i + 1) errs.push('lookback: ArrowRight went to ' + stepped);
    if (shots && i === 8) await p.screenshot({ path: '/tmp/ui-lookback.png' });
    await p.keyboard.press('Escape');
    const back = await p.evaluate(() => ({ idx: window.__hanabi.pastIdx, modal: document.getElementById('modalroot').innerHTML.length }));
    if (back.idx !== -1 || back.modal) errs.push('lookback: Esc did not return to the live game');
  }
  // the Back button returns too, and the game carries on
  await p.evaluate(() => document.querySelector('#entries [data-li="2"]').click());
  await p.click('.modal .pvhead [data-m="pvlive"]');
  const n0 = await p.evaluate(() => window.__hanabi.G.log.length);
  await p.waitForFunction(n0 => window.__hanabi.G.log.length > n0 || window.__hanabi.G.st.over, n0, { timeout: 10000 });
  // phone width
  await p.setViewportSize({ width: 390, height: 844 });
  await p.evaluate(() => document.querySelector('#entries [data-li="5"]').click());
  const ov = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (ov > 2) errs.push('lookback on a phone overflows by ' + ov + 'px');
  if (shots) await p.screenshot({ path: '/tmp/ui-lookback-phone.png', fullPage: true });
  await p.close();
}

// Spoken clues, against a fake speech engine that records what it is asked to say.
async function spoken(b, errs) {
  const ctx = await b.newContext({ viewport: { width: 1360, height: 900 } });
  await ctx.addInitScript(() => {
    window.__said = []; window.__cancels = 0;
    const fake = {
      speaking: false, pending: false,
      speak(u) { if (u.text.trim()) { window.__said.push({ t: u.text, v: +u.volume.toFixed(2), review: !!document.querySelector('.modal.review') }); this.speaking = true; clearTimeout(this.end); this.end = setTimeout(() => { this.speaking = false; }, 400); } },
      cancel() { window.__cancels++; this.speaking = false; }
    };
    Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
  });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push('voice: ' + e.message));
  const said = () => p.evaluate(() => window.__said.map(x => x.t));
  const want = n => p.evaluate(n => window.__hanabi.G.moves.slice(n || 0).filter(m => m.type === 'clue')
    .map(m => m.clue.kind === 'colour' ? ['red', 'yellow', 'green', 'blue', 'purple'][m.clue.value] : ['', 'one', 'two', 'three', 'four', 'five'][m.clue.value]), n);
  const same = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) errs.push('voice ' + what + ': said ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b)); };
  // your own clue, given by clicks at coach Off: one word
  await p.goto(url + '?seed=3&coach=0&fast=1&level=' + LEVEL);
  await p.waitForFunction(() => window.__hanabi.G.st.cur === 0);
  await p.waitForTimeout(150); // a teammate's clue may still be on its way
  const n0 = await p.evaluate(() => { window.__said = []; return window.__hanabi.G.moves.length; });
  await p.click('.mates .slotw .card');
  await p.click('#pop [data-act="clue"][data-k="rank"]');
  await p.click('#pop [data-act="confirm"]');
  await p.waitForTimeout(100); // up to 60 ms when it cuts off a teammate's clue
  same((await said()).slice(0, 1), (await want(n0)).slice(0, 1), 'own clue');
  // the AIs' clues follow; plays and discards say nothing
  await p.waitForFunction(() => window.__hanabi.G.st.cur === 0, null, { timeout: 10000 });
  await p.waitForTimeout(100);
  same(await said(), await want(n0), 'round');
  // reloading replays the moves silently
  await p.goto(url);
  await p.waitForTimeout(100);
  if ((await want()).length < 1) errs.push('voice: the saved game has no clue to replay');
  same(await said(), [], 'resumed game');
  // volume and mute, kept over a reload; the slider repeats the last clue
  const last = (await want()).slice(-1);
  await p.evaluate(() => { const v = document.getElementById('vol'); v.value = 40; v.dispatchEvent(new Event('input')); v.dispatchEvent(new Event('change')); });
  same(await said(), last, 'slider');
  if (await p.evaluate(() => window.__said[0].v) !== 0.4) errs.push('voice: slider at 40 did not speak at volume 0.4');
  await p.click('#b-mute');
  await p.reload();
  const kept = await p.evaluate(() => ({ s: window.__hanabi.H.Store.settings(), silent: document.getElementById('volbox').classList.contains('silent'), v: document.getElementById('vol').value }));
  if (!kept.s.mute || kept.s.vol !== 40 || !kept.silent || kept.v !== '40') errs.push('voice: settings not kept ' + JSON.stringify(kept));
  // whole bot game: muted says nothing, unmuted says every clue once (nothing queued: each new clue cancels the last)
  await p.goto(url + '?seed=21&auto=1&fast=1&level=' + LEVEL);
  await p.waitForFunction(() => window.__hanabi.G.moves.length >= 12, null, { timeout: 20000 });
  same(await said(), [], 'muted game');
  await p.click('#b-mute');
  // looking back is silent, also for a move that was already on its way
  await p.waitForFunction(() => window.__said.length >= 2, null, { timeout: 20000 });
  await p.evaluate(() => document.querySelector('#entries [data-li="2"]').click());
  const n1 = (await said()).length;
  await p.keyboard.press('ArrowRight');
  await p.waitForTimeout(500);
  if ((await said()).length !== n1) errs.push('voice: spoke while looking back');
  const st = await p.evaluate(() => ({ rv: window.__said.some(x => x.review), c: window.__cancels }));
  if (st.rv) errs.push('voice: spoke with the review layout open');
  if (!st.c) errs.push('voice: a new clue did not cancel the one before');
  await ctx.close();
}

// Sound effects: records every sound the page starts (name, volume, start time).
async function sounds(b, errs) {
  const ctx = await b.newContext({ viewport: { width: 1360, height: 900 } });
  await ctx.addInitScript(() => {
    window.__sfx = [];
    const start = AudioBufferSourceNode.prototype.start;
    let gain = null;
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (d) { if (d instanceof AudioDestinationNode) gain = this; return connect.apply(this, arguments); };
    AudioBufferSourceNode.prototype.start = function (at) {
      const bufs = window.__hanabi.H.Sounds.bufs, name = Object.keys(bufs).find(k => bufs[k] === this.buffer);
      window.__sfx.push({ name, v: +gain.gain.value.toFixed(2), at, dur: this.buffer.duration, review: !!document.querySelector('.modal.review') });
      return start.apply(this, arguments);
    };
  });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push('sounds: ' + e.message));
  const heard = () => p.evaluate(() => window.__sfx.map(x => x.name));
  // what the moves from turn n on should sound like
  const want = n => p.evaluate(n => {
    const g = window.__hanabi.G, w = g.log.slice(n).map(l => l.act).filter(a => a.type !== 'clue').map(a => a.type === 'discard' ? 'discard' : a.success ? 'play' : 'strike');
    return g.st.over ? w.concat('end') : w;
  }, n);
  const same = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) errs.push('sounds ' + what + ': heard ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b)); };
  const over = () => p.waitForFunction(() => window.__hanabi.G.st.over, null, { timeout: 60000 });
  // your own first move of a visit (a blind play) sounds, though that click is also what unlocks the audio
  await p.goto(url + '?seed=3&coach=0&fast=1&level=' + LEVEL);
  await p.waitForFunction(() => window.__hanabi.G.st.cur === 0);
  await p.waitForTimeout(300);
  const n0 = await p.evaluate(() => { window.__sfx = []; return window.__hanabi.G.log.length; });
  await p.keyboard.press('1'); await p.keyboard.press('p');
  await p.waitForFunction(n => window.__hanabi.G.log.length > n && window.__hanabi.G.st.cur === 0, n0, { timeout: 15000 });
  await p.waitForTimeout(300);
  const first = await want(n0);
  if (!/play|strike/.test(first[0])) errs.push('sounds: the first move was not a play');
  same(await heard(), first, 'own play, then the AIs');
  // playing blindly to three strikes: the last strike, then the end sound
  for (let i = 0; i < 20 && !(await p.evaluate(() => window.__hanabi.G.st.over)); i++) {
    await p.keyboard.press('1'); await p.keyboard.press('p');
    await p.waitForFunction(() => window.__hanabi.G.st.over || window.__hanabi.G.st.cur === 0, null, { timeout: 15000 });
    await p.waitForTimeout(100);
  }
  const struck = await heard();
  same(struck, await want(n0), 'three strikes');
  if (struck.slice(-2).join() !== 'strike,end') errs.push('sounds: a strike-out ended with ' + struck.slice(-2));
  // reloading replays the moves silently
  await p.goto(url + '?seed=3&fast=1&level=' + LEVEL);
  await p.waitForFunction(() => window.__hanabi.G.st.cur === 0);
  await p.keyboard.press('1'); await p.keyboard.press('p');
  await p.waitForFunction(() => window.__hanabi.G.st.cur !== 0);
  await p.waitForFunction(() => window.__hanabi.G.st.cur === 0, null, { timeout: 15000 });
  await p.goto(url);
  await p.mouse.click(5, 895);
  await p.waitForTimeout(200);
  if (!(await want(0)).length) errs.push('sounds: the resumed game has nothing to replay');
  same(await heard(), [], 'resumed game');
  // whole bot games, from the first tap on: every play, discard and strike once, then the end sound after the last of them
  for (const seed of [21, 22]) {
    await p.goto(url + '?seed=' + seed + '&auto=1&level=' + LEVEL);
    await p.mouse.click(5, 895);
    await p.waitForFunction(() => Object.keys(window.__hanabi.H.Sounds.bufs).length === 4, null, { timeout: 5000 });
    await p.evaluate(s => { history.replaceState(0, '', '?fast=1'); window.__hanabi.startGame({ seed: s, auto: true }); window.__sfx = []; }, seed);
    await over();
    await p.waitForTimeout(100);
    same(await heard(), await want(0), 'bot game ' + seed);
    const tail = await p.evaluate(() => window.__sfx.slice(-2));
    if (tail[1].at < tail[0].at + tail[0].dur - 0.01) errs.push('sounds: the end sound overlaps the last move');
    if (tail[1].v !== 1) errs.push('sounds: full volume played at ' + tail[1].v);
  }
  // volume, looking back, review and mute
  await p.evaluate(() => { history.replaceState(0, '', '?fast=1'); const v = document.getElementById('vol'); v.value = 40; v.dispatchEvent(new Event('input')); window.__hanabi.startGame({ seed: 23, auto: true }); window.__sfx = []; });
  await p.waitForFunction(() => window.__sfx.length >= 3, null, { timeout: 20000 });
  if (await p.evaluate(() => window.__sfx.some(x => x.v !== 0.4))) errs.push('sounds: slider at 40 did not play at volume 0.4');
  await p.evaluate(() => document.querySelector('#entries [data-li="2"]').click());
  const n1 = (await heard()).length;
  for (let i = 0; i < 4; i++) await p.keyboard.press('ArrowRight');
  await p.waitForTimeout(500);
  if ((await heard()).length !== n1) errs.push('sounds: played while looking back');
  await p.keyboard.press('Escape');
  await p.click('#b-mute');
  const n2 = (await heard()).length;
  await over();
  await p.waitForTimeout(100);
  if ((await heard()).length !== n2) errs.push('sounds: played while muted');
  await p.evaluate(() => document.getElementById('b-mute').click()); // sound back on, behind the end screen
  await p.click('.modal [data-m="review"]');
  const n3 = (await heard()).length;
  for (let i = 0; i < 6; i++) await p.keyboard.press('ArrowRight');
  await p.waitForTimeout(200);
  if ((await heard()).length !== n3) errs.push('sounds: played in the review');
  if (await p.evaluate(() => window.__sfx.some(x => x.review))) errs.push('sounds: played with the review layout open');
  await ctx.close();
}

// The game stops at the maximum possible score: the end screen says why, history
// keeps the score, and a game saved before the rule (with later moves) still loads.
async function maxEnd(b, errs) {
  const ctx = await b.newContext({ viewport: { width: 1360, height: 900 } });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push('maxEnd: ' + e.message));
  await p.goto(url + '?seed=1&fast=1&level=' + LEVEL);
  // a bot game that ends this way, up to its last move, then that move is made live
  const g = await p.evaluate(level => {
    const H = window.__hanabi.H;
    for (let seed = 1; seed < 400; seed++) {
      const st = H.newGame({ seed, level }), K = H.newKnowledge(st), start = st.cur, moves = [];
      while (!st.over) { const m = H.chooseMove(st, K, st.cur).move; moves.push(m); H.interpret(st, K, H.apply(st, m)); }
      if (st.endReason === 'max') return { seed, start, level, moves, score: H.score(st), why: H.endText(st), next: st.hands[(st.cur + 1) % 4][0] };
    }
  }, LEVEL);
  await p.evaluate(g => { history.replaceState(0, '', '?fast=1'); window.__hanabi.startGame({ seed: g.seed, start: g.start, level: g.level, moves: g.moves.slice(0, -1), auto: true }); }, g);
  const ended = async what => {
    await p.waitForSelector('.modal .bigscore', { timeout: 10000 });
    const s = await p.evaluate(() => ({ score: parseInt(document.querySelector('.modal .bigscore').textContent, 10), why: (document.querySelector('.modal .endwhy') || {}).textContent, n: window.__hanabi.G.moves.length, saved: window.__hanabi.H.Store.current() }));
    if (s.score !== g.score || s.why !== g.why || s.n !== g.moves.length || s.saved) errs.push('maxEnd ' + what + ': ' + JSON.stringify(s) + ', expected score ' + g.score + ', "' + g.why + '", ' + g.moves.length + ' moves');
  };
  await ended('live');
  if (shots) await p.screenshot({ path: '/tmp/ui-end-max.png' });
  await p.click('.modal [data-m="review"]');
  await p.waitForSelector('.modal .rvsum');
  if (!/maximum possible/.test(await p.textContent('.modal .rvsum'))) errs.push('maxEnd: the review does not say the maximum was reached');
  if (shots) await p.screenshot({ path: '/tmp/ui-review-max.png' });
  // an unfinished game saved before the rule, already played past the maximum
  await p.evaluate(g => localStorage.setItem('hanabi_v1', JSON.stringify({ settings: { speed: 2 }, current: { seed: g.seed, start: g.start, level: g.level, moves: g.moves.concat([{ type: 'discard', order: g.next }]) } })), g);
  await p.goto(url);
  await ended('old save');
  const hist = await p.evaluate(() => window.__hanabi.H.Store.history().map(x => [x.score, x.endReason]));
  if (JSON.stringify(hist) !== JSON.stringify([[g.score, 'max']])) errs.push('maxEnd: history ' + JSON.stringify(hist));
  await ctx.close();
}

// The New game picker opens on the level last played, also after a refresh; coach and speed are kept too.
async function lastLevel(b, errs) {
  const ctx = await b.newContext({ viewport: { width: 1360, height: 900 } });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push('lastLevel: ' + e.message));
  const MAX = await (await p.goto(url), p.evaluate(() => window.__hanabi.H.LEVELS.MAX));
  const check = async (what, level) => {
    await p.click('#b-new');
    const on = await p.$$eval('.modal .lvb.on', a => a.map(x => +x.dataset.l));
    if (on.length !== 1 || on[0] !== level) errs.push('lastLevel ' + what + ': picker opens on ' + on + ', expected ' + level);
    const btn = await p.textContent('.modal [data-m="start"]');
    if (btn !== 'Start level ' + level + ' game') errs.push('lastLevel ' + what + ': button says "' + btn + '"');
    await p.click('.modal [data-m="close"]');
  };
  await check('first visit', 1);
  await p.click('#coachseg [data-c="2"]');
  await p.click('#speedseg [data-s="2"]');
  await p.click('#b-new');
  await p.click('.modal .lvb[data-l="3"]');
  await p.click('.modal [data-m="start"]');
  await p.reload();
  await check('after refresh', 3);
  const kept = await p.evaluate(() => { const s = window.__hanabi.H.Store.settings(); return [s.coach, s.speed, window.__hanabi.G.level]; });
  if (kept.join() !== '2,2,3') errs.push('lastLevel: coach, speed, resumed level are ' + kept + ' after a refresh, expected 2,2,3');
  // a level only looked at in the picker, not started, is not remembered
  await p.click('#b-new');
  await p.click('.modal .lvb[data-l="2"]');
  await p.click('.modal [data-m="close"]');
  await check('after picking without starting', 3);
  // replaying an old game counts as playing its level
  await p.evaluate(() => window.__hanabi.H.Store.addHistory({ date: new Date().toISOString(), seed: 5, start: 0, moves: [], score: 0, strikes: 0, level: 2, violations: 0, hints: 0 }));
  await p.click('#b-menu');
  await p.click('.modal [data-m="history"]');
  await p.click('.modal [data-m="hplay"]');
  await p.reload();
  await check('after a replay', 2);
  // stored data that makes no sense
  for (const [what, raw, level] of [['level above the highest', JSON.stringify({ settings: { level: 99 } }), MAX], ['level not a number', JSON.stringify({ settings: { level: 'x' } }), 1],
    ['no settings', '{}', 1], ['broken data', '{"settings":', 1]]) {
    await p.evaluate(r => localStorage.setItem('hanabi_v1', r), raw);
    await p.reload();
    await check(what, level);
  }
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1360, height: 900 } });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const scores = [];
  await p.goto(url + '?seed=1');
  const window_MAX = await p.evaluate(() => window.__hanabi.H.LEVELS.MAX);
  for (let g = 0; g < games; g++) scores.push(await playOne(p, 100 + g, g % 3));
  await lookBack(b, errs);
  await spoken(b, errs);
  await sounds(b, errs);
  await maxEnd(b, errs);
  await lastLevel(b, errs);
  // history
  await p.click('#b-menu');
  await p.click('.modal [data-m="history"]');
  const rows = await p.$$eval('.modal [data-m="hrev"]', a => a.length);
  if (shots) await p.screenshot({ path: '/tmp/ui-history.png' });
  await p.click('.modal [data-m="close"]');
  // new-game picker: every built level is selectable, the rest are disabled
  await p.click('#b-new');
  await p.waitForSelector('.modal .lvgrid');
  const enabled = await p.$$eval('.modal .lvb:not([disabled])', a => a.length);
  if (enabled !== window_MAX) errs.push('picker shows ' + enabled + ' selectable levels');
  await p.click('.modal .lvb[data-l="' + window_MAX + '"]');
  if (shots) await p.screenshot({ path: '/tmp/ui-newgame.png' });
  await p.click('.modal [data-m="start"]');
  const newLv = await p.evaluate(() => window.__hanabi.G.st.level);
  if (newLv !== window_MAX) errs.push('picked level ' + window_MAX + ' but game is level ' + newLv);
  // desktop sizes: on your turn everything fits one screen, and no hand spills out of its seat
  for (const [w, h] of [[1440, 900], [1180, 720]]) {
    const d = await b.newPage({ viewport: { width: w, height: h } });
    await d.goto(url + '?seed=21&coach=1&fast=1');
    await d.waitForFunction(() => window.__hanabi.G.st.cur === 0, null, { timeout: 20000 });
    const o = await d.evaluate(() => ({
      page: document.documentElement.scrollHeight - innerHeight,
      hands: Math.round(Math.max(...[...document.querySelectorAll('.hand')].map(x => x.lastElementChild.getBoundingClientRect().right - x.getBoundingClientRect().right)))
    }));
    if (o.page > 0 || o.hands > 0) errs.push('layout ' + w + 'x' + h + ': page scrolls ' + o.page + 'px, hands overflow ' + o.hands + 'px');
    await d.close();
  }
  // phone
  const ph = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  ph.on('pageerror', e => errs.push('phone: ' + e.message));
  await ph.goto(url + '?seed=7&coach=2');
  await ph.waitForFunction(() => window.__hanabi.G.st.cur === 0 || window.__hanabi.G.st.turn > 3, null, { timeout: 20000 });
  const overflow = await ph.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (shots) await ph.screenshot({ path: '/tmp/ui-phone.png', fullPage: true });
  console.log('scores', scores.join(' '), '| history rows', rows, '| phone overflow px', overflow);
  console.log('errors', errs.length ? errs : 'none');
  await b.close();
  process.exit(errs.length || overflow > 2 ? 1 : 0);
})();
