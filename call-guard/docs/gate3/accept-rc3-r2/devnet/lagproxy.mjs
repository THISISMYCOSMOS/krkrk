// indexer proxy :7812 -> :8088; while file "hide" exists, transactions(...) lookups answer [] (a lagging / stale indexer)
import http from 'node:http'; import { existsSync } from 'node:fs';
http.createServer((q, r) => { let b = ''; q.on('data', (d) => (b += d)); q.on('end', async () => { const x = await fetch('http://127.0.0.1:18088' + q.url, { method: q.method, headers: { 'content-type': 'application/json' }, body: b || undefined }); let t = await x.text();
  if (existsSync('/home/user/acc2/dev/hide')) { try { const j = JSON.parse(t); for (const [k, v] of Object.entries(j.data ?? {})) if (Array.isArray(v) && /^t\d*$/.test(k)) j.data[k] = []; t = JSON.stringify(j); } catch {} } r.writeHead(x.status, { 'content-type': 'application/json' }).end(t); }); }).listen(7812, '127.0.0.1');
