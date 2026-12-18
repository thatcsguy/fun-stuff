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
  if (shots) await p.screenshot({ path: '/tmp/ui-review-' + seed + '.png' });
  await p.click('.modal [data-m="close"]');
  return score;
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
