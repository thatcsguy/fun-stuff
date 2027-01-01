// Affection: guests warm to you while you play with them at your side, and a full bar earns a date.
import { st, changed } from './state.js';
import { byId } from './roster.js';
import { isAway } from './rules/missions.js';

// guests who are out on a mission can't stand beside the player, so the next one steps in until they are back
export const hostId = () => (st.host && st.owned[st.host] && !isAway(st, st.host) ? st.host : st.met.find(id => st.owned[id] && !isAway(st, id))) || null;
export const loveFull = id => (byId[id]?.stars === 5 ? 140 : 100);
export const loveOf = id => Math.min(1, (st.love[id] || 0) / loveFull(id));
// What moves the bar. Playing by hand counts for much more than leaving the machine to it.
export const FOND = { spin: .4, autoSpin: .1, offer: 1, big: [0, 0, 3, 6, 20], after: 5, doors: 6, ball: .1, autoBall: .04, lantern: .4, gold: 3, fever: 8, feverKey: .5, again: 15 };
export function fond(n, id = hostId()) {
  if (!id || !n) return; const full = loveFull(id), was = st.love[id] || 0; if (was >= full) return;
  st.love[id] = Math.min(full, was + n); changed('love', { id, was: was / full, now: st.love[id] / full });
}

// Dates that have been written, one text file each in dates/. Everyone else's bar still fills and keeps.
export const written = new Set(['seraphine', 'idris', 'valkyra', 'kirill', 'minase', 'corvin', 'solenne', 'azrael', 'yuelan', 'leontine', 'thaddeus', 'isolde', 'dante', 'nyx', 'haru', 'marisol', 'silas', 'aurelian', 'ophelia', 'zephyr', 'bram', 'caspian', 'dashiell', 'elliot', 'freya', 'greta', 'hiroshi', 'jasper', 'kaori', 'lucien', 'lulu', 'matteo', 'mirabel', 'noor', 'osric', 'pilar', 'roxanne', 'saffron', 'tomas', 'vesper', 'ambrose', 'bastien', 'bianca', 'castor', 'celeste', 'declan', 'emrys', 'finnian', 'hollis', 'imani', 'jolie', 'kenji', 'odette', 'priya', 'rafferty', 'soren', 'sunniva', 'theodora', 'viktor', 'ximena', 'zhenya', 'akemi', 'benedikt', 'cassius', 'coralie', 'delphine', 'electra', 'ezekiel', 'gideon', 'hana', 'ignatius', 'leopold', 'malik', 'momoka', 'orion', 'ronan', 'safiya', 'tatiana', 'wilhelmina', 'yasmin', 'aleksei', 'amaya', 'augustin', 'balthazar', 'beatrix', 'carmilla', 'emil', 'ingrid', 'juno', 'kieran', 'lavinia', 'marguerite', 'nadira', 'percival', 'rhett', 'rosalind', 'shion', 'sigrid', 'tavi', 'thorne']);
// 'none' until the bar is full, then 'soon' (not written yet), 'ready' or 'done'
export const dateState = id => (loveOf(id) < 1 ? 'none' : !written.has(id) ? 'soon' : st.dates[id] ? 'done' : 'ready');
// Double dates: a pair shares one scene, open as soon as the player has met them both. The bar plays no part.
export const PAIRS = [['valkyra', 'ximena'], ['ophelia', 'nadira'], ['kirill', 'thorne'], ['corvin', 'kieran']], PAIR_KEYS = 3;
export const pairOf = id => PAIRS.find(p => p.includes(id)) || null;
export const partnerOf = id => pairOf(id)?.find(x => x !== id) || null;
export const pairId = id => { const p = pairOf(id); return p && `duo-${p.join('-')}`; };
export const pairState = id => (!pairOf(id) ? 'none' : !pairOf(id).every(x => st.owned[x]) ? 'apart' : st.dates[pairId(id)] ? 'done' : 'ready');
export const DATE_KEYS = c => (c.stars === 5 ? 3 : 1);

const files = {};
export const loadDate = id => (files[id] ||= fetch(`dates/${id}.txt`).then(r => { if (!r.ok) throw Error(`no date for ${id}`); return r.text(); }).then(parseDate).catch(e => { delete files[id]; throw e; }));

// The script format is explained in dates/README.md.
export function parseDate(text) {
  const d = { steps: [] }; let ask = null, opt = null;
  const line = s => {
    const o = { say: s }; let m;
    if ((m = /^([?!])(\d+)\s+/.exec(o.say))) { o.when = m[1] === '?' ? 1 : -1; o.spark = +m[2]; o.say = o.say.slice(m[0].length); }
    if ((m = /^\[([a-z ]+)\]\s*/.exec(o.say))) { for (const t of m[1].split(' ')) if (t === 'beat' || t === 'dim') o[t] = true; else if (t === 'a' || t === 'b') o.who = t === 'b' ? 1 : 0; else o.shot = t; o.say = o.say.slice(m[0].length); }
    if (o.say.startsWith('~')) { o.tell = true; o.say = o.say.slice(1).trim(); }
    return o;
  };
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim()) continue; let m;
    if (!d.steps.length && (m = /^(pair|place|ask|after|keepsake) (.+)$/.exec(raw))) { d[m[1]] = m[2]; continue; }
    if (raw[0] === '>') { if (!ask) d.steps.push({ ask: ask = [] }); m = /^>(\*?)\s*(.+)$/.exec(raw); ask.push(opt = { hot: !!m[1], text: m[2], then: [] }); continue; }
    if (/^\s/.test(raw) && opt) { opt.then.push(line(raw.trim())); continue; }
    ask = opt = null; d.steps.push(line(raw.trim()));
  }
  const [name, note] = (d.keepsake || '').split('|').map(s => s.trim()); d.keepsake = { name, note };
  return d;
}
