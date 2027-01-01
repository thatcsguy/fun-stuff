// Keeps Pleasure Casino saves for playing on more than one device. One POST address, a small JSON question, a JSON answer.
//   load   { id, rev }             the save, or { same: true } when rev is still the newest
//   put    { id, base, tag, data } stores it if base is the newest rev (0: a new code). Otherwise 409 with the save that is there
//   move   { id, to }              the save gets a new code and the old one stops working
//   delete { id }
// id is a hash of the player's code, made in the browser: the code itself never comes here.
const HEX = /^[0-9a-f]{64}$/, MAX = 120000, MOST = 5000;
const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const pub = r => ({ rev: r.rev, tag: r.tag, at: r.at, data: r.data });

export default { async fetch(req, env) {
  const from = req.headers.get('origin') || '', ok = (env.ORIGINS || '').split(',').map(s => s.trim()).includes(from);
  const head = { 'content-type': 'application/json', 'cache-control': 'no-store', vary: 'origin', ...(ok && { 'access-control-allow-origin': from }) };
  const say = (code, o) => new Response(JSON.stringify(o), { status: code, headers: head });
  if (!ok) return say(403, { error: 'origin' });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...head, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' } });
  if (req.method !== 'POST') return say(405, { error: 'method' });
  const ip = req.headers.get('cf-connecting-ip') || 'local';
  if (env.LIMIT && !(await env.LIMIT.limit({ key: ip })).success) return say(429, { error: 'slow down' });
  if (+(req.headers.get('content-length') || 0) > MAX + 1000) return say(413, { error: 'too big' });
  let q; try { const t = await req.text(); if (t.length > MAX + 1000) return say(413, { error: 'too big' }); q = JSON.parse(t); } catch { return say(400, { error: 'json' }); }
  if (!q || typeof q !== 'object' || !HEX.test(q.id)) return say(400, { error: 'id' });
  const db = env.DB, key = await hash(q.id), row = () => db.prepare('SELECT rev, tag, at, data FROM saves WHERE key = ?').bind(key).first();
  try {
    if (q.op === 'load') { const r = await row(); return !r ? say(404, { error: 'none' }) : r.rev === q.rev ? say(200, { same: true, rev: r.rev, at: r.at }) : say(200, pub(r)); }
    if (q.op === 'put') {
      if (typeof q.data !== 'string' || !/^[gj]:/.test(q.data) || q.data.length > MAX || typeof q.tag !== 'string' || q.tag.length > 40 || !Number.isInteger(q.base) || q.base < 0) return say(400, { error: 'put' });
      const at = Date.now(); let done;
      if (q.base === 0) {
        if (env.LIMIT_NEW && !(await env.LIMIT_NEW.limit({ key: ip })).success) return say(429, { error: 'slow down' });
        done = await db.prepare('INSERT INTO saves (key, rev, tag, at, data) SELECT ?1, 1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM saves) < ?5 ON CONFLICT (key) DO NOTHING').bind(key, q.tag, at, q.data, MOST).run();
      } else done = await db.prepare('UPDATE saves SET rev = rev + 1, tag = ?2, at = ?3, data = ?4 WHERE key = ?1 AND rev = ?5').bind(key, q.tag, at, q.data, q.base).run();
      if (done.meta.changes === 1) return say(200, { rev: q.base + 1, at });
      const r = await row(); return r ? say(409, pub(r)) : q.base === 0 ? say(507, { error: 'full' }) : say(404, { error: 'none' });
    }
    if (q.op === 'move') {
      if (!HEX.test(q.to) || q.to === q.id) return say(400, { error: 'to' });
      const r = await db.prepare('UPDATE OR IGNORE saves SET key = ?2 WHERE key = ?1').bind(key, await hash(q.to)).run(); return r.meta.changes === 1 ? say(200, { ok: true }) : say(404, { error: 'none' });
    }
    if (q.op === 'delete') { await db.prepare('DELETE FROM saves WHERE key = ?').bind(key).run(); return say(200, { ok: true }); }
    return say(400, { error: 'op' });
  } catch { return say(500, { error: 'store' }); }
} };
