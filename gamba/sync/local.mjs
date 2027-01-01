// The Worker on this PC, for testing: node gamba/sync/local.mjs [port] [origins]. Node's own SQLite stands in for D1. Nothing is kept unless FILE is set.
import http from 'node:http'; import fs from 'node:fs'; import { DatabaseSync } from 'node:sqlite'; import worker from './worker.js';
const db = new DatabaseSync(process.env.FILE || ':memory:'); db.exec(fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
const DB = { prepare: sql => { let a = []; const s = db.prepare(sql), o = { bind: (...v) => (a = v, o), first: async () => s.get(...a) ?? null, run: async () => { const r = s.run(...a); return { meta: { changes: Number(r.changes) } }; } }; return o; } };
const limiter = n => { const seen = {}; return { limit: async ({ key }) => { const k = key + Math.floor(Date.now() / 60000); seen[k] = (seen[k] || 0) + 1; return { success: seen[k] <= n }; } }; };
export const env = { DB, ORIGINS: process.argv[3] || 'http://localhost:8137', LIMIT: limiter(+process.env.LIMIT || 60), LIMIT_NEW: limiter(+process.env.LIMIT_NEW || 5) };
http.createServer(async (q, r) => {
  const b = []; for await (const c of q) b.push(c); const a = await worker.fetch(new Request('http://x' + q.url, { method: q.method, headers: q.headers, body: q.method === 'POST' ? Buffer.concat(b) : undefined }), env);
  r.writeHead(a.status, Object.fromEntries(a.headers)); r.end(await a.text());
}).listen(+process.argv[2] || 8139, '127.0.0.1');
