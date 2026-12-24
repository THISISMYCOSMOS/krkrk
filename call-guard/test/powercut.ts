// What is on the disk when the power goes (LIMITS 7, 21; I80, I81). SIGKILL does not show it: the kernel still writes out what a
// dead browser gave it. Here the browser profile lives on an ext4 image behind a loop device, and a "power cut" is a copy of
// that image file: only what reached the block device is in it. The copy is mounted, a browser opens it, and what the page
// had told the person ("on chain and saved") must be there. The same rounds without the copies show whether the cut loses anything.
// Needs root (mount). Not part of npm test.
//   PLAYWRIGHT_PATH=... node test/powercut.ts [--rounds 10] [--log FILE]
import http from 'node:http';
import fs from 'node:fs';
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { bundle } from './browser-devnet/build.ts';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? '/opt/node-tools/node_modules/playwright/index.js');
const opt = (n: string) => { const i = process.argv.indexOf(n); return i < 0 ? undefined : process.argv[i + 1]; };
const ROUNDS = Number(opt('--rounds') ?? 10), LOG = opt('--log'), lines: string[] = [];
const say = (s: string) => { console.log(s); lines.push(s); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)), sh = (c: string, ...a: string[]) => execFileSync(c, a, { stdio: ['ignore', 'pipe', 'pipe'] }).toString();
const root = fs.mkdtempSync(path.join(tmpdir(), 'cg-powercut-')), b = await bundle(path.join(path.dirname(new URL(import.meta.url).pathname), 'powercut.page.ts'));

const landed = new Map<string, number>(); let height = 100;
const server = http.createServer(async (req, res) => {
  let body = ''; for await (const c of req) body += c;
  const u = new URL(req.url!, 'http://x'); res.setHeader('cache-control', 'no-store');
  if (u.pathname === '/') { res.setHeader('content-type', 'text/html'); return res.end('<!doctype html><title>app</title><script type="module" src="/loader.js"></script>'); }
  if (u.pathname === '/loader.js' || u.pathname === '/page.js') { res.setHeader('content-type', 'text/javascript'); return res.end(u.pathname === '/page.js' ? b.js : b.loader); }
  if (u.pathname.startsWith('/wasm/') && b.wasm.has(u.pathname.slice(6))) { res.setHeader('content-type', 'application/wasm'); return fs.createReadStream(b.wasm.get(u.pathname.slice(6))!).pipe(res); }
  if (u.pathname === '/submit') { landed.set(JSON.parse(body).id, ++height); return res.end('{}'); }
  if (u.pathname === '/graphql') {
    const { query, variables } = JSON.parse(body), data: any = {}; res.setHeader('content-type', 'application/json');
    for (const m of query.matchAll(/(?:(\w+)\s*:\s*)?block\s*(\(offset: \{ height: \d+ \}\))?\s*\{/g)) { const n = /height: (\d+)/.exec(m[2] ?? ''), h = n ? Number(n[1]) : height; data[m[1] ?? 'block'] = { height: h, hash: h.toString(16).padStart(64, 'a'), timestamp: h === 1 ? 1_700_000_000_000 : Date.now() }; }
    for (const [k, id] of Object.entries(variables ?? {})) { const h = landed.get(id as string); data[`t${k.slice(1)}`] = h ? [{ block: { height: h }, transactionResult: { status: 'SUCCESS' } }] : []; }
    return res.end(JSON.stringify({ data }));
  }
  res.statusCode = 404; res.end();
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r)); const origin = `http://localhost:${(server.address() as any).port}/`;

const mounts = new Set<string>(), groups = new Set<number>();
const signal = (g: number, s: NodeJS.Signals) => { try { process.kill(-g, s); } catch { /* gone */ } };
const umount = async (m: string) => { for (let i = 0; ; i++) { try { sh('umount', m); mounts.delete(m); return; } catch (e) { if (i > 40) throw e; await sleep(100); } } };
const mount = (img: string) => { const m = `${img}.d`; fs.mkdirSync(m, { recursive: true }); sh('mount', '-o', 'loop', img, m); mounts.add(m); return m; };
async function boot(dir: string, query: string) {
  const proc = spawn(chromium.executablePath(), ['--headless=new', '--no-sandbox', `--user-data-dir=${path.join(dir, 'p')}`, '--remote-debugging-port=0', '--disable-background-networking', '--disable-component-update', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'], detached: true }); groups.add(proc.pid!);
  const ws = await new Promise<string>((yes, no) => { let e = ''; proc.stderr!.on('data', (d) => { e += d; const m = /DevTools listening on (ws:\S+)/.exec(e); if (m) yes(m[1]); }); proc.on('exit', () => no(new Error(e.slice(-300)))); });
  const p = await (await chromium.connectOverCDP(ws)).contexts()[0].newPage(); const errors: string[] = []; p.on('pageerror', (e: Error) => errors.push(e.message));
  await p.goto(origin + query); await p.waitForFunction(() => (window as any).t?.ready, undefined, { timeout: 30_000 }).catch((e: Error) => { throw new Error(`${e.message} ${errors.join(' | ')}`); });
  return { p, g: proc.pid!, kill: async () => { const gone = new Promise((r) => proc.once('exit', r)); signal(proc.pid!, 'SIGKILL'); await gone; groups.delete(proc.pid!); } };
}
/** The image as the device holds it, at one moment: the browser is stopped, and it is copied until two copies are the same. */
function cut(img: string, to: string) {
  const h = (f: string) => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
  let last = ''; for (let i = 0; i < 10; i++) { fs.copyFileSync(img, to); const now = h(to); if (now === last) return; last = now; } throw new Error('the image did not hold still');
}
const run = (p: any, f: string, ...a: unknown[]) => p.evaluate(([f, a]: [string, unknown[]]) => (window as any).t[f](...a), [f, a]);

let bad = 0;
try {
  for (const copies of [true, false]) {
    const got = { kept: 0, behind: 0, gone: 0 };
    for (let r = 1; r <= ROUNDS; r++) {
      const img = path.join(root, `${copies ? 'c' : 'n'}${r}`), then = `${img}-cut`, query = copies ? '' : '?copies=no';
      fs.writeFileSync(img, ''); fs.truncateSync(img, 160 << 20); sh('mkfs.ext4', '-q', '-F', img);
      const dir = mount(img), A = await boot(dir, query); await run(A.p, 'begin'); sh('sync', '-f', dir);
      const votes = 1 + (r % 3); for (let i = 0; i < votes; i++) assert.equal(await run(A.p, 'vote', i), true, 'told: on chain and saved');
      await sleep([0, 50, 300, 1500][r % 4]);
      signal(A.g, 'SIGSTOP'); cut(img, then); await A.kill(); await umount(dir); fs.rmSync(img);
      const back = mount(then), B = await boot(back, query), h = await run(B.p, 'held'); await B.kill(); await umount(back); fs.rmSync(then);
      const what = h.votes === votes ? 'kept' : h.votes === null ? 'gone' : 'behind'; got[what]++;
      say(`${copies ? 'with copies   ' : 'without copies'} round ${r}: told ${votes} saved, after the cut the device holds ${h.votes ?? `nothing (${h.code})`}: ${what}`);
    }
    say(`${copies ? 'WITH COPIES' : 'WITHOUT (control)'}: ${ROUNDS} power cuts, kept ${got.kept}, behind ${got.behind}, gone ${got.gone}`);
    if (copies) bad = got.behind + got.gone; else if (got.kept === ROUNDS) say('The control lost nothing: these rounds do not show that the copies are needed here.');
  }
} finally {
  for (const g of groups) signal(g, 'SIGKILL'); await sleep(300); for (const m of [...mounts]) await umount(m).catch(() => {});
  server.close(); fs.rmSync(root, { recursive: true, force: true }); if (LOG) fs.writeFileSync(LOG, lines.join('\n') + '\n');
}
process.exit(bad ? 1 : 0);
