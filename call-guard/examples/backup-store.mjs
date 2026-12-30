// A backup store for call-guard's `backupStore` (docs/BACKUP-STORE.md), to copy and change: one sealed text per id, in one folder.
//   DIR=./backups PORT=8787 ORIGIN=https://my-dapp.example node backup-store.mjs
// It never sees a recovery code, an account or a private state, and it needs no login: whoever has the 120 random bits behind an id may read and replace
// what is there, and without the code that is noise. What it does see: when each id is written, and from which address.
// ONE process only: "compare the version, then write" runs in one turn of its event loop. On a database use a conditional update instead
// (UPDATE ... SET text = $1, version = version + 1 WHERE id = $2 AND version = $3) and answer 412 when no row changed.
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ID = /^\/backup\/([0-9a-hjkmnp-tv-z]{52})$/; // nothing else has an address here, and there is no list
const tagOf = (text) => `"${createHash('sha256').update(text).digest('hex').slice(0, 32)}"`;

/** perMinute: requests of one address. proxied: the address is the last one in X-Forwarded-For (only behind a proxy of your own). */
export function backupStore({ dir, origin = '*', maxBytes = 4 * 1024 * 1024, perMinute = 120, proxied = false }) {
  mkdirSync(dir, { recursive: true });
  const read = (id) => { try { return readFileSync(path.join(dir, id), 'utf8'); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
  let seen = new Map(); setInterval(() => { seen = new Map(); }, 60_000).unref();
  return createServer(async (req, res) => {
    const end = (status, body = '', headers = {}) => { res.writeHead(status, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Expose-Headers': 'ETag', 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff', ...headers }); res.end(body); };
    try {
      if (req.method === 'OPTIONS') return end(204, '', { 'Access-Control-Allow-Methods': 'GET, PUT, DELETE', 'Access-Control-Allow-Headers': 'If-Match, If-None-Match, Content-Type', 'Access-Control-Max-Age': '86400' });
      const from = (proxied && String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1).trim()) || req.socket.remoteAddress, n = (seen.get(from) ?? 0) + 1;
      seen.set(from, n); if (n > perMinute) return end(429, 'too many requests', { 'Retry-After': '60' });
      const id = ID.exec(req.url)?.[1]; if (!id) return end(404);
      if (req.method === 'GET') { const text = read(id); return text === null ? end(404) : end(200, text, { ETag: tagOf(text) }); }
      const want = req.headers['if-match']?.replace(/^W\//, ''); // (a proxy that compresses makes tags weak)
      if (req.method === 'DELETE') { // one device never takes away what another one wrote since
        const there = read(id); if (want && there !== null && want !== tagOf(there)) return end(412);
        rmSync(path.join(dir, id), { force: true }); return end(204);
      }
      if (req.method !== 'PUT') return end(405);
      const parts = []; let size = 0;
      for await (const part of req) { size += part.length; if (size > maxBytes) return end(413, 'too large', { Connection: 'close' }); parts.push(part); }
      const text = Buffer.concat(parts).toString('utf8');
      if (!text.slice(0, 300).includes('"call-guard-backup"')) return end(400, 'not a call-guard backup'); // no free file host
      // from here to the rename nothing else runs: two devices that write at once cannot both match
      const there = read(id);
      if (!want && req.headers['if-none-match'] !== '*') return end(428, 'If-Match or If-None-Match: * is required');
      if (want ? there === null || want !== tagOf(there) : there !== null) return end(412);
      writeFileSync(path.join(dir, `${id}.new`), text, { flush: true }); renameSync(path.join(dir, `${id}.new`), path.join(dir, id));
      return end(there === null ? 201 : 200, '', { ETag: tagOf(text) });
    } catch (e) { console.error(e); if (!res.headersSent) end(500); }
  });
}

const real = (f) => (f && existsSync(f) ? realpathSync(f) : ''); // started, and not imported: also through a symlink
if (real(process.argv[1]) === real(fileURLToPath(import.meta.url))) {
  const { DIR = './backups', PORT = '8787', ORIGIN = '*', PROXIED } = process.env;
  backupStore({ dir: DIR, origin: ORIGIN, proxied: PROXIED === '1' }).listen(Number(PORT), () => console.log(`backup store: http://localhost:${PORT}/backup/<id>, files in ${DIR}`));
}
