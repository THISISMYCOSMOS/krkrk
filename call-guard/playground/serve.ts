// A static server for playground/dist on localhost (a secure context: WebCrypto, Web Locks). Serves files only.
//   node playground/build.ts && node playground/serve.ts [port]   -> http://localhost:<port>/demo/
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json' };

export function serve(root = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist'), port = 0): Promise<{ url: string; close(): Promise<void>; requests: string[] }> {
  const requests: string[] = [];
  const server = http.createServer((req, res) => {
    const u = new URL(req.url ?? '/', 'http://x');
    requests.push(u.pathname);
    let f = path.normalize(path.join(root, decodeURIComponent(u.pathname)));
    if (!f.startsWith(root)) { res.statusCode = 403; return res.end(); }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!fs.existsSync(f)) { res.statusCode = 404; return res.end(); }
    res.setHeader('content-type', TYPES[path.extname(f)] ?? 'application/octet-stream');
    res.setHeader('cache-control', 'no-store');
    fs.createReadStream(f).pipe(res);
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok({
    url: `http://localhost:${(server.address() as any).port}`,
    requests,
    close: () => new Promise<void>((r) => { server.closeAllConnections?.(); server.close(() => r()); }),
  })));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const s = await serve(undefined, Number(process.argv[2] ?? 8080));
  console.log(`playground: ${s.url}/demo/`);
}
