// Serves test/lace/dist on http://localhost:8080 (localhost = secure context: WebCrypto, Web Locks, IndexedDB).
//   node call-guard/test/lace/serve.mjs            (PORT=9000 to change the port)
// No dependencies: Node 18+ only. Any static server works if it sends .wasm as application/wasm.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm' };
export function serve(port = Number(process.env.PORT ?? 8080), host = '127.0.0.1') {
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    const rel = u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname).replace(/^\/+/, '');
    const file = path.resolve(dist, rel);
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.statusCode = 404; return res.end('not found'); }
    res.setHeader('content-type', types[path.extname(file)] ?? 'application/octet-stream');
    res.setHeader('cache-control', 'no-store');
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(port, host, () => ok(server)));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!fs.existsSync(path.join(dist, 'index.html'))) { console.error('dist/ is missing: run node test/lace/build.ts'); process.exit(1); }
  const s = await serve();
  console.log(`call-guard Lace test page: http://localhost:${s.address().port}/   (Ctrl+C to stop)`);
}
