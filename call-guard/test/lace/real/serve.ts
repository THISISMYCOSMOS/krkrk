// Bundles page.ts (this checkout's src/ and start/) and serves it on http://localhost:3100 with the compiled contract at /zk.
//   node test/lace/real/serve.ts            CG_PKG: an unpacked package, whose dist/start is used instead
import http from 'node:http'; import { existsSync, readFileSync } from 'node:fs'; import path from 'node:path';
import { bundle } from '../../browser-devnet/build.ts';
const here = path.dirname(new URL(import.meta.url).pathname), zk = path.join(here, '../contract/rolling'), b = await bundle(path.join(here, 'page.ts'), process.env.CG_PKG ? { pkg: process.env.CG_PKG } : {}), PORT = Number(process.env.PORT ?? 3100);
http.createServer((q, r) => {
  const p = new URL(q.url!, 'http://x').pathname, send = (type: string, body: string | Buffer) => { r.setHeader('content-type', type); r.setHeader('cache-control', 'no-store'); r.end(body); };
  if (p === '/') return send('text/html', '<!doctype html><meta charset="utf-8"><title>loading</title><link rel="icon" href="data:,"><script type="module" src="/loader.js"></script>');
  if (p === '/loader.js') return send('text/javascript', b.loader); if (p === '/page.js') return send('text/javascript', b.js);
  if (p.startsWith('/wasm/') && b.wasm.has(p.slice(6))) return send('application/wasm', readFileSync(b.wasm.get(p.slice(6))!));
  const f = path.resolve(zk, `.${p.slice(3)}`); if (p.startsWith('/zk/') && f.startsWith(zk + path.sep) && existsSync(f)) return send(f.endsWith('.json') ? 'application/json' : 'application/octet-stream', readFileSync(f));
  r.writeHead(404).end();
}).listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}`));
