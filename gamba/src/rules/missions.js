// Missions: the board, the odds, the twenty five-star traits, and what a finished job does.
// No drawing and no page here. Everything works on a plain state object, so the same code runs in the game and in tools/sim.mjs.
// The written rules are in missions/README.md.
export const CREW = 3, OPEN_AT = 3, GENTLE_BELOW = 15, MAX_CHANCE = 95, PER_SUIT = 15, BAIL = 300;
const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;
export const AWAY = 30 * MIN, REST = 2 * HOUR, SHORT_REST = 30 * MIN, INVITE_KEYS = 3, CAUGHT = 8 * HOUR;
export const SUITS = ['H', 'S', 'D', 'C'];
export const SUIT = { H: ['♥', 'Charm'], S: ['♠', 'Nerve'], D: ['♦', 'Craft'], C: ['♣', 'Cunning'] };
// affection from gifts, as shares of a full bar, and the most that gifts can fill in total
// hearts are copies of a guest: at three they rest half as long, at five they bring luck
export const HEART_REST = 3, HEART_LUCK = 5, LUCK = 5;
const restOf = (st, id, gentle) => (gentle ? SHORT_REST : REST) * (st.owned[id] >= HEART_REST ? .5 : 1);
export const GIFT = { favorite: .25, loved: .15, liked: .07, other: .03 }, GIFT_CAP = .5, PERK = 10;

// --- content, from the text files in missions/
const rows = t => t.split(/\r?\n/).map(l => l.trim()).filter(l => l && l[0] !== '#').map(l => l.split('|').map(s => s.trim()));
export function parse({ missions, traits, guests, gifts }) {
  const by = (t, f) => Object.fromEntries(rows(t).map(r => [r[0], f(r)]));
  return {
    missions: by(missions, ([id, name, line, base, pay, w, go]) => ({ id, name, line, base: +base, w: +w, go, pay: pay.split(',').map(p => { const [kind, n] = p.trim().split(':'); return { kind, n: +n }; }) })),
    traits: by(traits, ([id, name, text, when, line]) => ({ id, name, text, when, line })),
    guests: by(guests, ([id, loves, likes, favorite, won, lost]) => ({ id, loves, likes: likes.split(',').map(s => s.trim()), favorite, won, lost })),
    gifts: by(gifts, ([id, name, note]) => ({ id, name, note })),
  };
}

export const fresh = () => ({
  board: [], extra: null, day: 0, moonAt: 0, inviteAt: 0, out: null, rest: {}, caught: {}, perk: {},
  tab: null, debt: false, crown: null, invite: null,
  gifts: {}, favorites: [], favoriteGiven: {}, gave: {}, seen: {}, uid: 1, done: 0, won: 0,
});

const pick = (rnd, a) => a[Math.floor(rnd() * a.length)];
const roll = rnd => 1 + Math.floor(rnd() * 100);
const owned = st => Object.keys(st.owned);
const gentle = st => owned(st).length < GENTLE_BELOW;
export const isOpen = st => owned(st).length >= OPEN_AT;

// c is the world around the rules: { M: content, byId, roster, rnd, now }
function poster(c, m, id) {
  const p = { uid: m.uid++, id, roll: roll(c.rnd), suits: Array.from({ length: CREW }, () => pick(c.rnd, SUITS)).sort((a, b) => SUITS.indexOf(a) - SUITS.indexOf(b)) };
  if (id === 'giftshop') { const g = Object.keys(c.M.gifts), a = pick(c.rnd, g); p.gifts = [a, pick(c.rnd, g.filter(x => x !== a))]; }
  return p;
}
function draw(c, m) {
  const on = new Set(m.board.map(p => p.id)), L = Object.values(c.M.missions).filter(x => x.w && !on.has(x.id)); let r = c.rnd() * L.reduce((a, x) => a + x.w, 0);
  return poster(c, m, (L.find(x => (r -= x.w) < 0) || L[0]).id);
}
const stranger = (c, st) => {
  const f = c.roster.filter(g => !st.owned[g.id]), five = f.filter(g => g.stars === 5), four = f.filter(g => g.stars !== 5);
  return !f.length ? null : pick(c.rnd, five.length && (!four.length || c.rnd() < .1) ? five : four).id;
};
// Brings the board up to date. Returns true if something changed.
export function refresh(c, st) {
  const m = st.mis, before = m.uid + '|' + (m.extra?.guest || '') + '|' + (m.invite || ''); let freed = false;
  for (const k of ['rest', 'caught']) for (const id in m[k]) if ((m[k][id].until ?? m[k][id]) <= c.now) { delete m[k][id]; freed = true; }
  if (!isOpen(st)) return freed;
  if (!m.day) { m.day = c.now; m.moonAt = c.now + DAY; m.inviteAt = c.now + 2 * DAY; }
  if (c.now - m.day >= DAY) { m.day = c.now; m.board = m.board.filter(p => p.id === 'moon' || p.frozen || p.uid === m.out?.poster.uid); }
  while (m.board.length < 3) m.board.push(draw(c, m));
  if (c.now >= m.moonAt && !m.board.some(p => p.id === 'moon')) {
    const i = m.board.findLastIndex(p => p.uid !== m.out?.poster.uid && !p.frozen); if (i >= 0) m.board[i] = poster(c, m, 'moon');
  }
  // the Invitation always points at somebody the player has not met
  const away = m.out?.poster.id === 'invitation';
  if (m.extra && st.owned[m.extra.guest]) m.extra.guest = stranger(c, st);
  if (away && st.owned[m.out.poster.guest]) m.out.poster.guest = stranger(c, st) || m.out.poster.guest;
  if (m.invite && st.owned[m.invite] && !(m.invite = stranger(c, st))) st.keys += INVITE_KEYS;
  if (m.extra && !m.extra.guest && !away) m.extra = null;
  if (!m.extra && !m.invite && c.now >= m.inviteAt) { const g = stranger(c, st); if (g) m.extra = { ...poster(c, m, 'invitation'), guest: g }; }
  return freed || before !== m.uid + '|' + (m.extra?.guest || '') + '|' + (m.invite || '');
}
export const posters = st => [...st.mis.board, ...(st.mis.extra ? [st.mis.extra] : [])];

// --- who can go
export const outNow = (st, id) => !!st.mis?.out?.crew.includes(id);
export const caughtNow = (st, id, now = Date.now()) => (st.mis?.caught[id]?.until || 0) > now;
export const isAway = (st, id, now = Date.now()) => outNow(st, id) || caughtNow(st, id, now);
export const resting = (st, id, now = Date.now()) => (st.mis?.rest[id] || 0) > now;
export const canGo = (st, id, now = Date.now()) => !!st.owned[id] && !isAway(st, id, now) && !resting(st, id, now);

export const starOf = (c, crew) => crew.find(id => c.byId[id].stars === 5) || null;
export const slots = (c, crew) => (crew.includes('aurelian') ? CREW + 1 : CREW);
// Is this crew allowed? One five-star at most, and Aurelian's extra seat is for a four-star.
export const crewOk = (c, crew) => crew.length === slots(c, crew) && new Set(crew).size === crew.length && crew.filter(id => c.byId[id].stars === 5).length <= 1;

const PAY_TRAITS = ['seraphine', 'haru', 'azrael', 'silas', 'ophelia', 'nyx', 'corvin', 'solenne', 'marisol', 'dante', 'minase', 'zephyr', 'leontine'];
// Why a trait does nothing on this job, or null when it works.
export function satOut(star, id) {
  if (!star) return null;
  if (id === 'invitation' && PAY_TRAITS.includes(star)) return 'An invitation can’t be split, doubled or swapped, so this trait sits out.';
  if (id === 'moon' && (star === 'haru' || star === 'ophelia')) return 'Nothing can guarantee the Moon, so this trait sits out.';
  return null;
}
// The odds for a crew on a poster, with the reasons. `base` lets Leontine's detour use another mission's odds.
export function odds(c, st, p, crew, base = c.M.missions[p.id].base) {
  const star = starOf(c, crew), want = {}, why = []; for (const s of p.suits) want[s] = (want[s] || 0) + 1;
  let filled = 0; for (const id of crew) { if (id === 'yuelan') continue; const s = c.byId[id].suit; if (want[s] > 0) { want[s]--; filled++; } }
  if (crew.includes('yuelan') && filled < CREW) { filled++; for (const s of SUITS) if (want[s] > 0) { want[s]--; break; } }
  let n = base + filled * PER_SUIT; const left = SUITS.flatMap(s => Array(want[s] || 0).fill(s));
  if (star === 'aurelian' && filled === CREW && crew.length > CREW) { n += 10; why.push(['Extra Baggage', 10]); }
  if (p.bonus) { n += p.bonus; why.push(['On Ice', p.bonus]); }
  const perks = crew.filter(id => st.mis.perk[id]).length; if (perks) { n += perks * PERK; why.push([perks > 1 ? 'Grateful guests' : 'A grateful guest', perks * PERK]); }
  const lucky = crew.filter(id => st.owned[id] >= HEART_LUCK).length; if (lucky) { n += lucky * LUCK; why.push(['Five hearts', lucky * LUCK]); }
  return { star, filled, left, base, why, chance: Math.min(MAX_CHANCE, n) };
}
export const bestOfThree = p => { const q = p / 100; return Math.round(100 * q * q * (3 - 2 * q)); };
const others = (c, id) => Object.values(c.M.missions).filter(x => x.w && x.id !== id);

// --- leaving
export function send(c, st, p, crew) {
  const m = st.mis, o = odds(c, st, p, crew), sits = satOut(o.star, p.id), pay = []; if (!crewOk(c, crew) || m.out || !crew.every(id => canGo(st, id, c.now))) return null;
  if (!sits && o.star === 'zephyr' && crew.every(id => c.byId[id].suit === c.byId[crew[0]].suit)) pay.push(['Three-Part Harmony', 1]);
  if (m.crown && crew.includes(m.crown) && p.id !== 'invitation') { pay.push(['The crown', 1]); m.crown = null; }
  for (const id of crew) delete m.perk[id];
  // every later roll of the dice is made now and saved, so reloading the page can't change anything
  m.out = { poster: p, crew, star: sits ? null : o.star, from: c.now, end: c.now + AWAY, chance: o.chance, filled: o.filled, flat: o.filled * PER_SUIT + o.why.reduce((a, [, x]) => a + x, 0), pay, luck: Array.from({ length: 24 }, () => c.rnd()), at: 'away' };
  if (m.out.star === 'leontine') m.out.goes = others(c, p.id)[Math.floor(m.out.luck[0] * others(c, p.id).length)].id;
  return m.out;
}
export const back = (st, now = Date.now()) => !!st.mis.out && st.mis.out.end <= now;

// --- the haul. Extra pay adds up, halves come last, and everything rounds down but never to nothing.
export const factor = o => (1 + o.pay.reduce((a, [, x]) => a + x, 0)) * (o.half ? .5 : 1);
export function haul(c, id, f = 1, p = {}) {
  return c.M.missions[id].pay.flatMap(({ kind, n }) => {
    if (kind === 'guest') return [{ kind, n: 1 }];
    if (kind === 'favorite') { const e = f < 1 ? 1 : Math.floor((f - 1) * 2 + 1e-9); return [...(f < 1 ? [] : [{ kind, n: 1 }]), ...(e ? [{ kind: 'gift', n: e }] : [])]; }
    return [{ kind, n: Math.max(1, Math.floor(n * f + 1e-9)), ...(kind === 'gift' && p.gifts && id === 'giftshop' ? { from: p.gifts } : {}) }];
  });
}
export const haulOf = (c, o) => haul(c, o.swap || o.goes || o.poster.id, factor(o), o.poster);

// Turns a haul into exact things: which gifts, whose favorite. Also adds the gifts to the bag.
function collect(c, st, list, crew) {
  const m = st.mis, out = [], gift = (n, from) => { for (let i = 0; i < n; i++) { const g = from && i < from.length ? from[i] : pick(c.rnd, from || Object.keys(c.M.gifts)); m.gifts[g] = (m.gifts[g] || 0) + 1; out.push({ kind: 'gift', id: g, n: 1 }); } };
  for (const h of list) {
    if (h.kind === 'gift') gift(h.n, h.from);
    else if (h.kind === 'favorite') { const L = owned(st).filter(id => c.byId[id] && !m.favoriteGiven[id] && !m.favorites.includes(id)); if (L.length) { const id = pick(c.rnd, L); m.favorites.push(id); out.push({ kind: 'favorite', id, n: 1 }); } else gift(2); }
    else if (h.kind === 'guest') { m.invite = h.id; out.push({ kind: 'guest', n: 1 }); }
    else if (h.kind === 'crewlove') out.push({ kind: 'crewlove', n: h.n, crew });
    else out.push(h);
  }
  return out;
}

// --- coming back. One small machine, saved after every step:
//   away -> fold (Haruto only) -> won or lost -> paid
// view(o) says what the player can do now; act(...) does it. act returns { paid: [...] } once there is something to hand over.
export function open(c, st) {
  const o = st.mis.out; if (!o || o.at !== 'away' || o.end > c.now) return o;
  if (o.star === 'leontine') { o.chance = Math.min(MAX_CHANCE, c.M.missions[o.goes].base + o.flat); o.pay.push(['Allergic to Maps', .5]); }
  if (o.star === 'haru') o.at = 'fold'; else settle(c, st);
  return o;
}
function settle(c, st) {
  const o = st.mis.out, ok = r => o.chance >= r;
  o.rolls = o.star === 'kirill' ? [o.poster.roll, 1 + Math.floor(o.luck[1] * 100), 1 + Math.floor(o.luck[2] * 100)] : [o.poster.roll];
  o.win = o.rolls.filter(ok).length * 2 > o.rolls.length; o.at = o.win ? 'won' : 'lost'; o.songs = 0;
  if (o.win && st.mis.debt && o.poster.id !== 'invitation') o.void = true;
}
export function view(c, st) {
  const o = st.mis.out, m = st.mis, L = []; if (!o) return null;
  const add = (id, text, big) => L.push({ id, text, big });
  if (o.at === 'fold') { add('fold', 'Fold for half'); add('see', 'See how it went', true); return L; }
  if (o.at === 'won') {
    if (!o.void && !o.used) switch (o.star) {
      case 'seraphine': add('double', 'Double or nothing'); break;
      case 'azrael': if (!m.tab) add('tab', 'Leave it on his tab'); break;
      case 'silas': if (!m.debt) add('sign', 'Sign for double'); break;
      case 'nyx': for (let i = 0; i < 3; i++) add('card' + i, 'Card'); break;
      case 'solenne': if (!o.encore) add('encore', 'Encore!'); break;
      case 'marisol': if (o.songs < 5) add('song', o.songs ? 'One more song' : 'Ask for a song'); break;
      case 'dante': add('run', 'Run off with a mystery haul'); break;
      case 'minase': if (!m.crown) for (const id of o.crew) if (id !== 'minase') add('crown:' + id, id); break;
    }
    add('take', o.void ? 'Settle the debt' : 'Take the haul', true); return L;
  }
  if (o.at === 'lost') {
    if (!o.used) {
      if (o.star === 'ophelia') add('claim', 'Cash in both crewmates');
      if (o.star === 'valkyra') add('again', 'Get up and try again');
      if (o.star === 'corvin') for (const id of o.crew) add('blame:' + id, id);
    }
    add('home', o.star === 'isolde' && !o.poster.frozen ? 'Put it on ice' : 'Bring them home', true); return L;
  }
  return L;
}
export function act(c, st, id) {
  const o = st.mis.out, m = st.mis; if (!o || !view(c, st)?.some(a => a.id === id)) return null;
  const [what, who] = id.split(':');
  switch (what) {
    case 'fold': o.win = true; o.folded = true; o.half = true; o.at = 'won'; o.used = true; if (m.debt) o.void = true; return finish(c, st);
    case 'see': settle(c, st); return {};
    case 'double': o.used = true; if (o.luck[3] < .55) { o.pay.push(['House Edge', 1]); o.note = 'doubled'; } else { o.nothing = true; o.note = 'bust'; } return {};
    case 'sign': o.used = true; o.signed = true; o.pay.push(['Fine Print', 1]); o.note = 'signed'; return {};
    case 'run': { o.used = true; const L = others(c, o.poster.id); o.swap = L[Math.floor(o.luck[4] * L.length)].id; o.note = 'ran'; return {}; }
    case 'card0': case 'card1': case 'card2': { o.used = true; const d = deck(o); o.card = +what[4]; const v = d[o.card]; if (v === 'half') o.half = true; if (v === 'triple') o.pay.push(['Dark Side Deal', 2]); o.note = 'card'; return {}; }
    case 'song': o.songs++; if (o.luck[5 + o.songs] < .2) { o.used = true; o.nothing = true; o.note = 'sunk'; } else { o.pay.push(['One More Song', .4]); o.note = 'sang'; if (o.songs === 5) o.used = true; } return {};
    case 'crown': o.used = true; m.crown = who; o.note = 'crowned'; o.crowned = who; return {};
    case 'tab': o.tabbed = true; return finish(c, st);
    case 'encore': o.again = true; return finish(c, st);
    case 'claim': o.used = true; o.win = true; o.at = 'won'; o.sold = o.crew.filter(x => x !== 'ophelia'); o.note = 'insured'; if (m.debt) o.void = true; return {};
    case 'again': o.used = true; o.rolls.push(1 + Math.floor(o.luck[12] * 100)); if (o.chance >= o.rolls.at(-1)) { o.win = true; o.at = 'won'; o.note = 'upagain'; if (m.debt && o.poster.id !== 'invitation') o.void = true; } else { o.sold = o.crew.slice(); o.note = 'kayo'; } return {};
    case 'blame': o.used = true; o.culprit = o.crew[Math.floor(o.luck[13] * o.crew.length)]; if (who === o.culprit) { o.win = true; o.half = true; o.at = 'won'; o.solved = true; o.note = 'solved'; if (m.debt) o.void = true; } else o.note = 'wrong'; o.blamed = who; return {};
    case 'take': case 'home': return finish(c, st);
  }
  return null;
}
export const deck = o => { const d = ['half', 'normal', 'triple'], a = Math.floor(o.luck[14] * 3), b = Math.floor(o.luck[15] * 2), x = d.splice(a, 1)[0], y = d.splice(b, 1)[0]; return [x, y, d[0]]; };

// Settles everything: pay, rest, arrests, the poster. Returns what to show and hand over.
function finish(c, st) {
  const m = st.mis, o = m.out, p = o.poster, res = { win: o.win, crew: o.crew, mission: o.goes || p.id, paid: [], speaker: null, caught: null, sold: o.sold || null, frozen: false, folded: !!o.folded, tabbed: false, void: !!o.void && o.win };
  const soft = gentle(st), invitation = p.id === 'invitation';
  res.speaker = o.crew[Math.floor(o.luck[16] * o.crew.length)]; m.done++; if (o.win) m.won++;
  if (!invitation) m.debt = !!o.signed;
  for (const id of o.crew) { m.rest[id] = c.now + restOf(st, id, soft); }
  for (const id of o.sold || []) { delete m.rest[id]; m.caught[id] = { until: c.now + CAUGHT, firm: true }; }
  if (o.win) {
    if (!o.void && !o.nothing) {
      if (o.tabbed) { m.tab = { id: o.swap || o.goes || p.id, pay: o.pay, half: !!o.half, gifts: p.gifts, from: c.now, crew: o.crew }; res.tabbed = true; }
      else { const list = haulOf(c, o); if (invitation) { if (st.owned[p.guest]) list[0] = { kind: 'keys', n: INVITE_KEYS }; else list[0].id = p.guest; } res.paid = collect(c, st, list, o.crew); }
    }
    if (o.star === 'thaddeus') { res.woke = Object.keys(m.rest).filter(id => !o.crew.includes(id)).length; m.rest = Object.fromEntries(Object.entries(m.rest).filter(([id]) => o.crew.includes(id))); }
  } else if (o.star === 'isolde' && !p.frozen) { res.frozen = true; }
  else if (!o.sold && !soft) { const id = o.crew[Math.floor(o.luck[17] * o.crew.length)]; delete m.rest[id]; m.caught[id] = { until: c.now + CAUGHT }; res.caught = id; }
  // the poster; after a reload the crew carries a copy, so change the one on the board
  const q = posters(st).find(x => x.uid === p.uid) || p;
  if (res.frozen) { q.frozen = true; q.bonus = 25; q.roll = roll(c.rnd); }
  else if (invitation) { if (o.win) { m.extra = null; m.inviteAt = c.now + (4 + c.rnd() * 2) * DAY; } else { q.roll = roll(c.rnd); delete q.bonus; } }
  else { m.board = m.board.filter(x => x.uid !== p.uid); if (p.id === 'moon') m.moonAt = c.now + (1.5 + c.rnd()) * DAY; }
  m.out = null;
  if (o.again) {   // the encore: same crew, same job, straight back out
    for (const id of o.crew) delete m.rest[id];
    m.out = { ...o, poster: { ...p, roll: roll(c.rnd), uid: m.uid++ }, encore: true, again: false, used: false, pay: [...o.pay, ['Encore!', .5]], from: c.now, end: c.now + AWAY, luck: Array.from({ length: 24 }, () => c.rnd()), at: 'away' }; delete m.out.note; res.encore = true;
  }
  refresh(c, st); return { done: res };
}

// --- Azrael's tab: a fifth of the haul on top for every full day, up to double
export const tabGrowth = (t, now) => Math.min(1, Math.floor((now - t.from) / DAY) * .2);
export const tabHaul = (c, t) => haul(c, t.id, factor({ pay: [...t.pay, ['Open Tab', tabGrowth(t, c.now)]], half: t.half }), { gifts: t.gifts });
export function takeTab(c, st) { const t = st.mis.tab; if (!t) return []; st.mis.tab = null; return collect(c, st, tabHaul(c, t), t.crew); }

export const canBail = (st, id) => caughtNow(st, id) && !st.mis.caught[id].firm;
export function bail(c, st, id) { const m = st.mis; if (!canBail(st, id) || st.coins < BAIL) return false; st.coins -= BAIL; delete m.caught[id]; m.rest[id] = c.now + restOf(st, id, gentle(st)); return true; }

// --- giving presents
// `what` is a gift type, or 'favorite' for the guest's own. Returns null if they can't take it now.
export const reaction = (c, id, what) => { const g = c.M.guests[id]; return what === 'favorite' ? 'favorite' : g.loves === what ? 'loved' : g.likes.includes(what) ? 'liked' : 'other'; };
export const giftRoom = (st, id, love, dated) => (dated ? 'perk' : love >= 1 ? 'full' : (st.mis.gave[id] || 0) >= GIFT_CAP - 1e-9 ? 'cap' : 'love');
export function giveGift(c, st, id, what, love, dated) {
  const m = st.mis, room = giftRoom(st, id, love, dated), fav = what === 'favorite'; if (room === 'full' || room === 'cap' || (fav ? !m.favorites.includes(id) : !(m.gifts[what] > 0))) return null;
  if (fav) { m.favorites = m.favorites.filter(x => x !== id); m.favoriteGiven[id] = 1; } else m.gifts[what]--;
  const how = reaction(c, id, what), add = room === 'love' ? Math.min(GIFT[how], GIFT_CAP - (m.gave[id] || 0)) : 0;
  if (!fav) (m.seen[id] ||= {})[what] = how; if (add) m.gave[id] = (m.gave[id] || 0) + add; if (dated) m.perk[id] = 1;
  return { how, add, perk: dated };
}
