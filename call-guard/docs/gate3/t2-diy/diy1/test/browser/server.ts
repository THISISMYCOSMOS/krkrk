// Serves the bundled page and a fake node/indexer whose state lives in this process.
import { createServer, type Server } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, normalize } from 'node:path';

export function startServer(distDir: string, port = 0): Promise<{ server: Server; url: string; chain: any }> {
  const chain = { pool: [] as string[], included: {} as Record<string, string>, autoMine: false, submits: 0 };
  const server = createServer(async (req, res) => {
    const send = (code: number, body: unknown, type = 'application/json') => {
      res.writeHead(code, { 'content-type': type });
      res.end(typeof body === 'string' ? body : JSON.stringify(body));
    };
    let body = '';
    for await (const c of req) body += c;
    const url = new URL(req.url!, 'http://x');
    if (url.pathname === '/mine') {
      mine();
      return send(200, {});
    }
    if (url.pathname === '/automine') {
      chain.autoMine = url.searchParams.get('on') === '1';
      if (chain.autoMine) mine();
      return send(200, {});
    }
    if (url.pathname === '/chain') return send(200, chain);
    const file = normalize(join(distDir, url.pathname === '/' ? 'index.html' : url.pathname));
    if (file.startsWith(distDir) && existsSync(file)) {
      const type = file.endsWith('.html') ? 'text/html' : file.endsWith('.wasm') ? 'application/wasm' : 'text/javascript';
      res.writeHead(200, { 'content-type': type });
      return res.end(readFileSync(file));
    }
    if (url.pathname === '/submit') {
      const { id } = JSON.parse(body);
      chain.submits++;
      if (chain.pool.includes(id) || id in chain.included) return send(400, { error: `1010: already known` });
      chain.pool.push(id);
      if (chain.autoMine) setTimeout(() => mine(), 100);
      return send(200, { id });
    }
    if (url.pathname.startsWith('/tx/')) return send(200, { status: chain.included[url.pathname.slice(4)] ?? null });
    send(404, { error: 'no' });
  });
  const mine = () => {
    for (const id of chain.pool) chain.included[id] = 'SucceedEntirely';
    chain.pool = [];
  };
  (chain as any).mine = mine;
  return new Promise((r) => server.listen(port, '127.0.0.1', () => r({ server, url: `http://127.0.0.1:${(server.address() as any).port}/`, chain })));
}
