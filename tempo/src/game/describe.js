// What each action does, for the key bindings page: a very short phrase, and for an ability its damage, movement, stagger and cooldown. No advice:
// Patrick wants the player to find out how to play by playing. Only the wording lives here; every number is read from config.js and abilities.js
// when the page asks, so retuning those retunes the text.
import { CFG } from '../core/config.js';
import { ABILITIES, COMBO, SHIFT } from './abilities.js';

const n = (v, d = 2) => (+v.toFixed(d)).toLocaleString('en-US', { maximumFractionDigits: d });
const s = (v) => `${n(v)} s`, m = (v, d = 1) => `${n(v, d)} m`, pct = (v) => `${n(v * 100, 0)}%`, P = () => CFG.player, NONE = 'none';
const each = (hits, k) => hits.map((h) => n(h[k])).join(' + '), any = (hits, k) => hits.some((h) => h[k]);

function movement({ move: k }) {
  if (!k) return NONE;
  if (k.kind === 'toward') return `${m(k.dist)} forward`;
  if (k.kind === 'away') return `${m(k.dist)} back`;
  if (k.kind === 'hop') return `${m(k.speed * k.speed / (2 * P().gravity))} up`;
  return `up to ${m(k.range)} to the target`;
}
const facts = (hits, move, cooldown) => [['Damage', any(hits, 'dmg') ? each(hits, 'dmg') : NONE], ['Movement', move], ['Stagger', any(hits, 'stagger') ? each(hits, 'stagger') : NONE], ['Cooldown', cooldown ? s(cooldown) : NONE]];
const strike = (id, what) => { const d = ABILITIES[id]; return { what, facts: facts(d.hits, movement(d), d.cooldown) }; };

const TEXT = {
  // ---- movement
  dodge: () => ({ what: 'Dash toward the cursor.', facts: [['Movement', m(CFG.dodge.distance)], ['Cooldown', s(CFG.dodge.cooldown)]] }),

  // ---- abilities
  basic: () => ({ what: 'Three-swing combo.', facts: facts(COMBO.flatMap((id) => ABILITIES[id].hits), NONE, 0) }),
  rend: () => { const x = ABILITIES.rend.expose; return strike('rend', `Double slash. The boss takes ${pct(x.more)} more damage for ${s(x.time)}.`); },
  skyline: () => strike('skyline', 'Rising slash.'),
  crescendo: () => strike('crescendo', 'Slow, heavy finisher.'),
  counter: () => { const r = ABILITIES.counterHit; return { what: 'Counters some attacks.', facts: facts(r.hits, NONE, ABILITIES.counter.cooldown) }; },
  shift: () => { const a = ABILITIES.recoil, b = ABILITIES.closeIn, both = (x, y) => `${x} / ${y}`;
    return { what: `Recoil: slash and flip away. Engage: fly in and strike, from farther out or within ${s(SHIFT.follow)} of a Recoil.`,
      facts: [['Damage', both(each(a.hits, 'dmg'), each(b.hits, 'dmg'))], ['Movement', both(movement(a), movement(b))], ['Stagger', both(each(a.hits, 'stagger'), each(b.hits, 'stagger'))], ['Cooldown', s(SHIFT.cooldown)]] }; },
  potion: () => { const p = P().potion; return { what: `Heals ${pct(p.heal)} of your health. ${n(p.charges)} a fight.`, facts: [['Cooldown', s(p.cooldown)]] }; },
  tempoBreak: () => ({ what: 'Debug only (?break=1).', facts: [['Damage', n(CFG.tempoBreak.damage)]] }),

  // ---- the rest
  restart: () => ({ what: 'Start over after a win or a defeat.' }),
  mute: () => ({ what: 'Sound off or on.' }),
};

/** What the move button does, for the Movement section of the page. */
export const describeMove = () => 'Click or hold to run.';

/** { what: a short phrase, facts: [[name, value]] } for an action id. */
export const describe = (id) => { const d = TEXT[id] ? TEXT[id]() : { what: '' }; return { what: d.what, facts: d.facts || [] }; };
