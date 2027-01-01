// The two machines as games: both are free, and both pay keys and gold.
import * as SR from './rules/slot.js';
import * as PR from './rules/pachinko.js';
import { fond, FOND } from './love.js';
import * as SV from './slotview.js';
import * as PV from './pachiview.js';
import { st, cast, give, changed, count, peak, played, DUST } from './state.js';
import { play, duckMusic } from './audio.js';
import { wait } from './fx.js';
import * as ui from './ui.js';
import * as hall from './hall.js';
import { fade } from './stage.js';

// ---------------------------------------------------------------- slots
export const slot = {
  busy: false, auto: 0, turbo: false, active: false, free: 0, offer: null,
  // what the big button, the space bar and the lever do: on auto they stop it, and the reels that are turning come to rest
  press() {
    if (!this.auto && !this.next) return this.spin();
    this.auto = 0; this.next = false; play('back'); if (this.busy && !this.offer) SV.skipSpin(); ui.slotBar();
  },
  async spin() {
    if (this.busy) { if (this.offer) this.offer.go(); else SV.skipSpin(); return; }
    if (!this.active) return;
    this.busy = true; ui.slotBar();
    try { await this.round(); } finally { this.busy = false; ui.slotBar(); }
    if (this.auto > 0 && this.active) { this.next = true; await wait(this.turbo ? 600 : 380); if (this.next && this.auto > 0 && this.active) { this.auto--; this.next = false; this.spin(); } this.next = false; }
  },
  async round() {
    const pass = st.passOn; played(); st.pot += SR.JACKPOT_GROW; st.stats.spins++;
    ui.win(0); SV.pullLever(); await wait(130);
    const s = SR.spin(Math.random, { favour: Object.keys(st.owned).length > 0 }); let r = await this.one(s, 1);
    if (!r.any && !s.wilds) { const o = SR.offer(Math.random, s.stops); if (o && this.auto) this.passed(); else if (o) { r = await (o.kind === 'hold' ? this.holds(s) : this.nudges(s, o.n)); if (r.any) { count(o.kind === 'hold' ? 'holdWins' : 'nudgeWins'); if (Math.random() < SR.OFFER_KEY) this.key('A key fell out too!'); } } }
    st.stats.dry = r.any ? 0 : (st.stats.dry || 0) + 1; peak('dryBest', st.stats.dry);
    const auto = this.auto > 0, t = this.tier(r); fond((auto ? FOND.autoSpin : FOND.spin) + FOND.big[t > 1 ? t : 0] + (r.free ? FOND.after : 0));
    let doors = r.doors ? 1 : 0; if (r.free) doors += await this.after();
    while (doors-- > 0) await this.doors();
    if (pass && st.passOn) await this.doors(true);
    if (!r.any) { ui.quip('lose', .1); }
  },
  // how big a win is: 0 nothing much, 1 a nice one, 2 a whole key or more, 3 two keys or more, 4 the jackpot
  tier: r => r.jackpot ? 4 : r.dust >= SR.MEGA ? 3 : r.dust >= SR.BIG ? 2 : r.dust >= SR.SMALL ? 1 : 0,
  key(text) { give('keys', 1); ui.fly('keys', 1, SV.world(0, 2, .7)); play('gate', 2); ui.toast(text); },
  // Auto lets holds and nudges go by; the player hears about it once
  passed() { if (!st.tips.passed) { st.tips.passed = true; changed('tips'); ui.toast('Auto passes on holds and nudges. Spin by hand to use them, they pay well.', null, null, 7000); } },
  // wait for the player to press the big button; the dock and the buttons on the reels are drawn from this.offer
  ask(o) { return new Promise(done => { this.offer = { ...o, go: v => { this.offer = null; SV.clearWins(); ui.slotBar(); done(v); } }; ui.slotBar(); }); },
  // holds, nudges and doors wait if the player has walked off to another room
  async here() { while (!this.active) await wait(250); },
  async holds(s) {
    await this.here();     play('offer'); SV.bulbs.mode = 'party'; ui.badge('HOLD!'); const held = [false, false, false, false, false]; await this.ask({ kind: 'hold', held }); SV.bulbs.mode = 'chase';
    fond(FOND.offer); if (held.every(Boolean)) held.fill(false);
    return this.one(SR.respin(Math.random, s.stops, held), SR.OFFER_MULT, held);
  },
  async nudges(s, n) {
    await this.here();     play('offer'); SV.bulbs.mode = 'party'; ui.badge(n > 1 ? `${n} NUDGES!` : 'NUDGE!'); let stops = s.stops, res = SR.worth(stops, SR.OFFER_MULT);
    while (n > 0) {
      const m = await this.ask({ kind: 'nudge', n, stops, res }); if (!m) break;
      fond(FOND.offer);
      stops = SR.bump(stops, m[0], m[1]); n--; await SV.nudge(m[0], m[1], stops[m[0]]); res = SR.worth(stops, SR.OFFER_MULT);
      if (n) SV.showWins(res.wins, { extra: SV.extras(res) });
    }
    SV.bulbs.mode = 'chase'; return this.settle({ stops, grid: SR.windowAt(stops), wilds: null }, SR.OFFER_MULT);
  },
  // Nine doors, two bouncers. Everything is banked before the first door opens.
  async doors(pass) {
    this.auto = 0; const d = SR.doors(Math.random); if (pass) st.passOn = false; const made = cast(d.dust); st.keys += d.keys; ui.hold(d.dust + d.keys * DUST); changed('quiet'); count('doors'); { const out = d.deck[d.picks - 1], thrown = out.kind === 'bouncer' && !out.bribed; if (thrown) count('bounced'); peak('doorsDeep', d.picks - (thrown ? 1 : 0)); }
    await this.here(); play('after'); SV.bulbs.mode = 'party'; hall.cheer(10); await wait(500); SV.clearWins(); await ui.velvetDoors(d); fond(FOND.doors); SV.bulbs.mode = 'chase'; SV.hot([]);
    if (d.dust) SV.coins(Math.min(140, 10 + d.dust)); ui.release(); if (d.keys) { ui.fly('keys', d.keys, SV.world(0, 2, .7)); play('gate', 3); } if (made) ui.cast(made); ui.win(d.dust); changed('keys', { n: d.keys + made }); if (d.keys > 1 || d.dust >= 60) { play('big'); ui.quip('win'); }
    await wait(500);
  },
  async one(s, mult, held) {
    const res = this.bank(s, mult);
    await SV.spinTo(s.stops, s.grid, { fast: this.turbo ? 2 : 1, held });
    return this.show(s, res);
  },
  settle(s, mult) { return this.show(s, this.bank(s, mult)); },
  // the prize is safe before the show starts, so closing the tab mid-spin loses nothing
  bank(s, mult) {
    const res = SR.score(s, mult, st.pot);
    if (res.jackpot) { st.pot = SR.JACKPOT_SEED; st.keys += res.jackpot; count('jackpots'); } if (res.dust >= SR.MEGA) count('megaWins');
    res.made = cast(res.dust); ui.hold(res.dust + res.jackpot * DUST); changed('quiet'); return res;
  },
  async show(s, res) {
    if (s.wilds) {
      const who = ui.favour(); play('favour'); await wait(this.turbo ? 350 : 800);
      for (const [a, b] of s.wilds) { SV.setWild(a, b); play('wild'); hall.cheer(2); await wait(170); }
      await wait(180); ui.favour(null, who);
    }
    const any = res.dust || res.jackpot || res.free || res.doors;
    if (any) await this.pay(res, s);
    else ui.release();
    return { ...res, any };
  },
  async pay(res) {
    const f = this.turbo ? .55 : 1, tier = this.tier(res);
    const hurry = this.auto || this.free;      // by hand the lines keep taking turns until the next spin, so there is nothing to wait for
    SV.showWins(res.wins, { extra: SV.extras(res), every: hurry ? .45 : .9 });
    if (res.dust) { play('win', tier); ui.win(res.dust, res.wins); SV.coins(Math.min(140, 3 + res.dust * .7)); for (let i = 0; i < Math.min(14, 2 + res.dust / 4); i++) setTimeout(() => play('coin'), i * 45); }
    if (res.shells) { play('pearl'); PV.shower.spray(Math.min(60, res.shells), SV.world(0, 1.7, .7), { up: 3, out: 1.2, z: 1.2 }); }
    if (tier >= 1 || res.shells) hall.cheer(2 + tier * 5);
    ui.release(); if (res.made) { ui.cast(res.made); changed('keys', { n: res.made }); } if (res.jackpot) { ui.fly('keys', res.jackpot, SV.world(0, 2, .7)); changed('keys', { n: res.jackpot }); }
    st.stats.best = Math.max(st.stats.best, res.dust + res.jackpot * DUST);
    if (tier >= 2) { SV.bulbs.mode = 'party'; play(tier === 4 ? 'jackpot' : 'big'); SV.rain(60 + tier * 60); ui.quip('win'); await ui.bigWin(tier === 4 ? 'jackpot' : tier === 3 ? 'megawin' : 'bigwin', res, tier); SV.bulbs.mode = 'chase'; } else {
      if (tier === 1 && Math.random() < .25) ui.quip('win');
      await wait((res.free ? 900 : 620) * f);
      if (!this.turbo && hurry) await wait(Math.max(0, Math.min(4, res.wins.length) * 450 - 620));
    }
    if (!this.turbo || res.free) await wait(120);
    if (hurry) SV.clearWins();
  },
  // After Hours: free spins where every win raises the multiplier
  async after() {
    count('after'); this.free = SR.FREE_SPINS; let mult = 1, total = 0, added = 0, pot = 0, doors = 0; play('after'); SV.mood.after = 1; SV.bulbs.mode = 'party';
    await ui.banner('after', `${SR.FREE_SPINS} free spins. Every win turns the heat up.`, 2300);
    while (this.free > 0) {
      this.free--; SV.potLabel.text = `FREE ${this.free}   HEAT`; SV.potLabel.value = mult; ui.slotBar(); st.stats.spins++;
      const r = await this.one(SR.spin(Math.random, { free: true }), mult); total += r.dust; pot += r.jackpot; if (r.doors) doors++;
      if (r.dust) { const was = mult; mult = Math.min(8, mult + 1); play('special', mult / 2); if (mult > was && SR.HEAT_KEYS.includes(mult)) this.key(`Heat ${mult}! That’s worth a key.`); }
      if (r.free && added < 12) { this.free += 4; added += 4; ui.toast('4 more free spins'); play('after'); }
      await wait(260);
    }
    SV.potLabel.text = 'JACKPOT'; SV.potLabel.value = null; SV.mood.after = 0; this.free = 0; SV.clearWins();
    await ui.banner('after', `${total.toLocaleString('en-US')} gold${pot ? ` and ${pot} keys` : ''} from After Hours`, 2300);
    return doors;
  },
};

// ------------------------------------------------------------- pachinko
export const pachi = {
  active: false, firing: false, lock: false, cool: 0, busy: false, charge: null, shot: 0,          // firing: the button is down; charge: how long the strength meter has been filling
  board: new PR.Board(Math.random, (e, b, x, i) => pachi.on(e, b, x, i)),
  on(e, b, x, i) {
    const loud = this.active;
    switch (e) {
      case 'pin': if (loud) play('pin', x, b.x); PV.pinHit(i); break;
      case 'wall': if (loud) play('wood', x); break;
      case 'mill': if (loud) play('mill'); break;
      case 'return': break;
      case 'drain': if (loud) play('drain'); break;
      case 'pocket': { PV.cupHot(x.id); const [k, n] = Object.entries(x.pay)[0]; if (k === 'heat') { this.heat(n, b); break; } if (loud) { play('pocket'); ui.pop(PV.at(b.x, b.y), `+${n}`, k); } give(k, n); break; }
      case 'lantern':
        PV.lanternHot(x.id); st.lit = { ...this.board.lit }; changed('lit');
        if (i === 'lit') { fond(FOND.lantern); this.heat(PR.LANTERN_HEAT, b); const n = Object.values(st.lit).filter(Boolean).length; if (loud) { play('lantern', n); if (n === 3) { play('favour'); ui.toast('All three lanterns are lit! The next wheel spin is gold.'); PV.shower.spray(30, PV.at(5, 6), { up: 2.5, out: 1.4, z: 1 }); } } }
        else if (i === 'split') { count('splits'); if (loud) { play('split'); ui.pop(PV.at(b.x, b.y), 'Split!', 'split'); } }
        else if (loud) play('pocket');
        break;
      case 'wheel': PV.cupHot('wheel'); if (x) { fond(FOND.gold); count('goldWheels'); } if (loud) play('start'); st.stats.wheels = (st.stats.wheels || 0) + 1; st.lit = { ...this.board.lit }; st.spins.push({ gold: x, i: PR.spinWheel(Math.random, x, st.stats.wheels === 1 && !st.unlocked.keys) }); changed('spins'); this.run(); break;
      case 'gate': PV.cupHot('gate'); play('gate', Math.min(7, x.caught)); give('keys', PR.GATE_KEYS); fond(FOND.feverKey); ui.fly('keys', 1, PV.at(b.x, b.y)); PV.shower.spray(14, PV.at(b.x, b.y), { up: 2.5, out: 1, z: 1 }); hall.cheer(4); break;
      case 'lid': count('lidHits'); if (loud) { play('wood', 6); PV.cupHot('gate'); if (!st.tips.gate2 && !st.stats.fevers) { st.tips.gate2 = true; changed('tips'); ui.toast('The fever gate is shut. It opens when the red tube is full.', null, null, 6000); } } break;
      case 'gateClose': this.endFever(b); break;
    }
  },
  heat(n, b) {
    if (st.fever) return; st.heat = Math.min(PR.HEAT_FULL, st.heat + n); changed('heat'); PV.tubeSplash(); if (this.active) { play('glug', st.heat / PR.HEAT_FULL); ui.pop(b ? PV.at(b.x, b.y) : PV.tubeAt(), `+${n}`, 'heat'); }
    if (st.heat >= PR.HEAT_FULL) this.run();
  },
  // Wheel spins and fevers happen one after another, and wait while the player is in another room.
  async run() {
    if (this.busy) return; this.busy = true;
    try {
      while (this.active && (st.spins.length || st.fever || st.heat >= PR.HEAT_FULL)) {
        if (st.fever || st.heat >= PR.HEAT_FULL) { await this.feverTime(); continue; }
        const s = st.spins[0], d = await PV.runWheel(s.gold, s.i, st.spins.length > 1);
        st.spins.shift(); await this.prize(d, s.gold); await PV.wheelHome(s.gold ? 1500 : st.spins.length ? 350 : 800); PV.bulbs.mode = 'chase';
      }
    } finally { this.busy = false; }
  },
  async prize(d, gold) {
    if (gold && d.kind === 'keys' && d.n === 10) count('tenWedge');
    const big = d.kind === 'fever' || (d.kind === 'keys' && d.n >= 3); if (this.active) play(big ? 'big' : 'win', gold ? 2 : 1);
    if (d.kind === 'heat') this.heat(d.n); else if (d.kind === 'fever') this.heat(PR.HEAT_FULL); else { give(d.kind, d.n); ui.fly(d.kind, d.n, PV.wheelAt()); }
    if (d.kind === 'keys' || big) { PV.shower.spray(big ? 90 : 30, PV.wheelAt(), { up: 3, out: 1.6, z: 1.4 }); ui.quip('win'); hall.cheer(big ? 20 : 6); }
  },
  async feverTime() {
    const held = this.lock; if (!st.fever) { st.fever = PR.GATE_TIME; st.stats.fevers++; fond(FOND.fever); } st.heat = 0; changed('heat');
    this.lock = false; this.charge = null; this.wait = true; play('fever'); PV.bulbs.mode = 'party'; hall.cheer(20); fade.flash = .7; ui.quip('win');
    ui.pachiBar(); await ui.banner('fever', `Hold the button! Balls are free for ${Math.ceil(st.fever)} seconds, and every ball in the gate is a key.`, 2600);
    this.wait = false; this.board.openGate(st.fever); ui.pachiBar();
    await new Promise(r => { this.done = r; });
    if (st.aim) { st.power = st.aim; st.aim = 0; }                  // a save from when fevers borrowed the slider
    this.lock = held && this.active; ui.pachiBar();
  },
  endFever(g) {
    PV.bulbs.mode = 'chase'; st.fever = 0; changed('fever'); peak('feverBest', g.caught); if (g.caught >= 5) play('big');
    ui.toast(g.caught ? `Fever over: ${g.caught} ${g.caught > 1 ? 'keys' : 'key'} won` : 'The gate closed'); this.done?.();
  },
  // By hand: hold to fill the meter, let go to shoot. In a fever holding sprays balls at full power.
  press() {
    if (this.lock) { this.lock = false; play('click'); return ui.pachiBar(); }
    this.firing = true; if (this.board.gate || this.wait || PV.wheel.zoom) return;
    this.charge = 0; this.step = -1;
  },
  release() { const t = this.charge; this.charge = null; this.firing = false; if (t === null || !this.active) return; const p = PR.meterAt(t); this.last = p; if (!PV.wheel.zoom) this.fire(p); },
  stop() { this.firing = this.lock = false; this.charge = null; },
  fire(power = st.power) {
    const g = this.board.gate, now = performance.now(), gap = g ? PR.FEVER_RATE : PR.HAND_RATE; if (this.wait || (g && g.time <= 0) || now - this.shot < gap * 800) return;       // a button that is hammered shoots no faster
    this.shot = now; if (!g) played();
    st.stats.balls++; if (!g) fond(this.lock ? FOND.autoBall : FOND.ball); this.board.launch(g ? PR.GATE_POWER : power).free = !!g; play('shoot');
  },
  update(dt) {
    this.cool -= dt; const g = this.board.gate;
    // balls wait while the gold wheel is out in front of the board
    if (this.charge !== null) { if (!PV.wheel.zoom) this.charge += dt; const n = Math.floor(this.charge / PR.FILL * 10); if (n !== this.step) { this.step = n; play('count', PR.meterAt(this.charge)); } }
    if (this.active) { const p = this.charge !== null ? PR.meterAt(this.charge) : g || this.wait ? (this.firing ? PR.GATE_POWER : 0) : null; PV.pull.v = p ?? (this.lock ? st.power : .15); ui.meter(p, this.last, !!(g || this.wait)); }
    if (this.active && ((this.firing && g) || this.lock) && this.cool <= 0 && !PV.wheel.zoom) { this.cool = g ? PR.FEVER_RATE : PR.AUTO_RATE; this.fire(); }
    if (g && !this.active) return;               // a fever waits for the player to come back
    if (g?.run && g.time > 0) st.fever = Math.max(.01, g.time);
    if (this.board.balls.length || g) this.board.step(Math.min(dt, .05)); else for (const m of this.board.mills) { m.a += m.w * dt; }
  },
};
Object.assign(pachi.board.lit, st.lit);
