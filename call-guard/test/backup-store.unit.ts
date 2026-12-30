// The example store of docs/BACKUP-STORE.md: examples/backup-store.mjs behind a real HTTP port, and the client code of the page as it is printed there.
// First the server by itself, then devices of backup-first.fixture.ts that use it through that client.      node test/backup-store.unit.ts
import './fast-kdf.ts';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
// @ts-ignore (a plain .mjs to copy)
import { backupStore } from '../examples/backup-store.mjs';
import type { BackupStore } from '../start/index.ts';
import { SPEC as DEPLOY, landed, memoryWorld, sent } from './deploy.fixture.ts';
import { Device, MARK, Person, SPEC, fresh, join, said, state, until } from './backup-first.fixture.ts';

const ok = (m: string) => console.log(`ok ${m}`), HERE = path.dirname(fileURLToPath(import.meta.url)), file = (f: string) => readFileSync(path.join(HERE, '..', f), 'utf8');
const dir = mkdtempSync(path.join(tmpdir(), 'cg-store-')); process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
const serve = async (o: object = {}, at = dir) => { const s = backupStore({ dir: at, perMinute: 1e9, ...o }); await new Promise<void>((r) => s.listen(0, '127.0.0.1', r)); return { s, url: `http://127.0.0.1:${(s.address() as AddressInfo).port}`, stop: () => { s.closeAllConnections(); s.close(); } }; };
const ID = 'a'.repeat(52), BOX = (x: unknown) => JSON.stringify({ format: 'call-guard-backup', v: 2, x });

{
  const lines = file('examples/backup-store.mjs').trimEnd().split('\n').length; assert.ok(lines <= 60, `${lines} lines`); for (const f of ['docs/BACKUP-STORE.md', 'docs/BACKUP-STORE.en.md']) assert.match(file(f), new RegExp(`\\b${lines}(줄| lines)`), `${f} says how long it is`);
  const { url, stop } = await serve(), at = `${url}/backup/${ID}`, put = (body: string, headers: Record<string, string> = {}, to = at) => fetch(to, { method: 'PUT', body, headers }), none = { 'If-None-Match': '*' };
  assert.equal((await fetch(at)).status, 404); assert.equal((await put(BOX(0))).status, 428, 'no blind write'); const a = await put(BOX(1), none); assert.equal(a.status, 201); const tag = a.headers.get('etag')!; const g = await fetch(at); assert.deepEqual([g.status, await g.text(), g.headers.get('etag'), g.headers.get('cache-control')], [200, BOX(1), tag, 'no-store']);
  assert.equal((await put(BOX(2), none)).status, 412); assert.equal((await put(BOX(2), { 'If-Match': '"another"' })).status, 412); assert.equal(await (await fetch(at)).text(), BOX(1), 'nothing was written');
  const b = await put(BOX(2), { 'If-Match': `W/${tag}` }); assert.equal(b.status, 200, 'a tag a proxy made weak'); assert.notEqual(b.headers.get('etag'), tag);
  // at once: one of them
  for (let i = 0; i < 20; i++) { const now = (await fetch(at)).headers.get('etag')!; const l = await Promise.all(Array.from({ length: 12 }, (_, n) => put(BOX([i, n]), { 'If-Match': now }).then((r) => r.status))); assert.deepEqual(l.sort(), [200, ...Array(11).fill(412)]); }
  const m = 'b'.repeat(52), l = await Promise.all(Array.from({ length: 12 }, (_, n) => put(BOX(n), none, `${url}/backup/${m}`).then((r) => r.status))); assert.deepEqual(l.sort(), [201, ...Array(11).fill(412)]);
  // names, kinds, sizes, lists
  for (const bad of ['', '/', '/backup', '/backup/', `/backup/${ID}/`, `/backup/${ID}a`, `/backup/${ID.slice(1)}`, `/backup/${ID.toUpperCase()}`, `/backup/${ID.slice(1)}u`, `/backup/..%2f${ID.slice(5)}`, `/backup/${ID}?x=1`, `/backup/${ID}.new`]) { assert.equal((await fetch(url + bad)).status, 404, bad); assert.equal((await put(BOX(1), none, url + bad)).status, 404, bad); }
  assert.equal((await put('<html>', { 'If-None-Match': '*' }, `${url}/backup/${'c'.repeat(52)}`)).status, 400); assert.equal((await fetch(at, { method: 'POST', body: 'x' })).status, 405);
  const big = await put(BOX('x'.repeat(4_300_000)), none, `${url}/backup/${'d'.repeat(52)}`).then((r) => r.status, () => 413); assert.equal(big, 413); assert.equal((await put(BOX('x'.repeat(4_000_000)), none, `${url}/backup/${'d'.repeat(52)}`)).status, 201); assert.deepEqual(readdirSync(dir).sort(), [ID, m, 'd'.repeat(52)].sort(), 'one file per id, nothing half written');
  const pre = await fetch(at, { method: 'OPTIONS' }); assert.equal(pre.status, 204); assert.match(pre.headers.get('access-control-allow-headers')!, /If-Match.*If-None-Match/); assert.equal((await fetch(at)).headers.get('access-control-expose-headers'), 'ETag');
  const now = (await fetch(at)).headers.get('etag')!; assert.equal((await fetch(at, { method: 'DELETE', headers: { 'If-Match': '"another"' } })).status, 412); assert.equal((await fetch(at)).headers.get('etag'), now, 'another device wrote it: not deleted'); assert.equal((await fetch(at, { method: 'DELETE', headers: { 'If-Match': `W/${now}` } })).status, 204); assert.equal((await fetch(at, { method: 'DELETE', headers: { 'If-Match': now } })).status, 204, 'gone already'); await put(BOX(3), none);
  assert.equal((await fetch(at, { method: 'DELETE' })).status, 204); assert.equal((await fetch(at)).status, 404); assert.equal((await fetch(at, { method: 'DELETE' })).status, 204); stop();
  const few = await serve({ perMinute: 5 }); const codes: number[] = []; for (let i = 0; i < 8; i++) codes.push((await fetch(`${few.url}/backup/${ID}`, { headers: { 'X-Forwarded-For': `10.0.0.${i}` } })).status); assert.deepEqual(codes, [404, 404, 404, 404, 404, 429, 429, 429], 'a header does not make another address'); few.stop();
  const behind = await serve({ perMinute: 1, proxied: true }); assert.deepEqual(await Promise.all(['1.1.1.1, 10.0.0.1', '1.1.1.1, 10.0.0.2'].map((x) => fetch(`${behind.url}/backup/${ID}`, { headers: { 'X-Forwarded-For': x } }).then((r) => r.status))), [404, 404]); behind.stop(); for (const f of readdirSync(dir)) rmSync(path.join(dir, f));
  { // started through a symlink it ended at once, with 0 and without a word; imported, it starts nothing
    const run = (f: string, ...more: string[]) => new Promise<string>((r) => { const c = spawn(process.execPath, [...more, f], { env: { ...process.env, PORT: '0', DIR: path.join(dir, 'x') }, stdio: ['ignore', 'pipe', 'inherit'] }); let out = ''; c.stdout.on('data', (d) => { out += d; c.kill(); }); c.on('close', () => r(out)); }), real = path.join(HERE, '../examples/backup-store.mjs'), link = path.join(dir, 'link.mjs'); symlinkSync(real, link);
    for (const f of [real, link]) assert.match(await run(f), /^backup store: /, f); assert.match(await run(link, '--preserve-symlinks-main'), /^backup store: /); const imports = path.join(dir, 'imports.mjs'); writeFileSync(imports, `import ${JSON.stringify(real)};`); assert.equal(await run(imports), ''); for (const f of readdirSync(dir)) rmSync(path.join(dir, f), { recursive: true }); }
  ok(`the server (${lines} lines): a write with another version, or without one, changes nothing, also 12 at once (20 rounds); ids of one shape, no list, size and rate limits, delete`);
}

/** The client code of the page, over a server at url. */
function client(url: string, doc = 'docs/BACKUP-STORE.md'): BackupStore {
  const code = /```ts\n([\s\S]*?)```/.exec(file(doc))![1]; assert.ok(code.split('\n').length <= 26, 'the client stays short'); const body = code.replace(/^import .*\n/, '').replace('`/backup/', `\`${url}/backup/`).replace('const cg = await startCallGuard(', 'return (');
  assert.ok(body.includes(url) && body.includes('return (')); return new Function('providers', 'wallet', 'INDEXER_GRAPHQL_URL', 'onBackupNeeded', 'onBackup', ts.transpileModule(body, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText)().backupStore;
}
for (const doc of ['docs/BACKUP-STORE.md', 'docs/BACKUP-STORE.en.md']) {
  const http = await serve(), store = client(http.url, doc), opts = { backupStore: store }, io = memoryWorld(), p = new Person(io), d = new Device(io);
  Object.defineProperty(p.shelf, 'text', { get: () => { const [f] = readdirSync(dir); return f ? readFileSync(path.join(dir, f), 'utf8') : ''; } });
  const a = await p.open(d, { opts }), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok'); assert.ok((await a.deploy(DEPLOY)).ok); assert.equal(said(await ca.vote('2')), 'ok'); assert.equal(await p.allHeld(), 3); assert.ok(p.shelf.text.length > 1_000); assert.deepEqual(readdirSync(dir).length, 1);
  for (const no of [MARK, code, code.replaceAll('-', ''), SPEC.contractAddress]) assert.ok(!p.shelf.text.includes(no));
  const b = await p.open(new Device(io), { opts }); assert.equal((await b.restoreBackup(null, code)).advice.code, 'restored'); assert.deepEqual(await state(b), await state(a)); const cb = await join(b); assert.equal(said(await cb.vote('3')), 'ok'); const n = sent(io).length; assert.equal(said(await ca.vote('4')), 'not-sent changed-elsewhere again'); assert.equal(sent(io).length, n);
  assert.ok((await a.takeOver()).ok); assert.equal(said(await (await join(a)).vote('4')), 'ok'); assert.equal((await state(a)).votes, 4); assert.equal(landed(io).length, 5); await p.allHeld();
  // the server goes away, and comes back at the same place with what it had
  const port = Number(new URL(http.url).port); http.stop(); await until('gone', async () => fetch(http.url).then(() => false, () => true)); assert.equal(said(await (await join(a)).vote('5')), 'not-sent backup-first again'); assert.equal((await b.restoreBackup(null, code)).advice.code, 'backup-store-unreachable');
  const again = backupStore({ dir, perMinute: 1e9 }); await new Promise<void>((r) => again.listen(port, '127.0.0.1', r)); assert.equal(said(await (await join(a)).vote('5')), 'ok'); await until('nothing is missing', () => a.notices.at(-1) === null, 5_000); const c = await p.open(new Device(io), { opts }); assert.ok((await c.restoreBackup(null, code)).ok); assert.equal((await state(c)).votes, 5);
  assert.equal((await c.forgetBackup()).code, 'backup-forgotten'); assert.deepEqual(readdirSync(dir), []); const e = await p.open(new Device(io), { opts }); assert.equal((await e.restoreBackup(null, code)).advice.code, 'backup-not-found'); assert.match((await b.restoreBackup(null, code)).advice.text, /There is no backup of this device in the app's store|Another device went on with this data, and its backup is not where the backups go/, 'a device that had its own there: the second when it saw meanwhile that A took over'); for (const s of [a, b, c, e]) s.stop(); again.closeAllConnections(); again.close();
  ok(`${doc}: its client over the server: requests and a deployment held before they go, the code alone on a second device, the first one is told, takes over; the server down and up again; deleted`);
}
process.exit(0);
