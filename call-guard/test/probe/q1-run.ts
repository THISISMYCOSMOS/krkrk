// Q1 probe driver (scratch): official PrivateStateProvider export/import on the Level provider in Chromium. Infrastructure copied from run.ts.
import http from 'node:http';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { bundle } from '../browser-devnet/build.ts';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? '/opt/node-tools/node_modules/playwright/index.js');

const MODE = process.argv[2] ?? 'mem';
const here = path.dirname(new URL(import.meta.url).pathname);
const T0 = Date.now();
const log = (...a: unknown[]) => console.log(`${((Date.now() - T0) / 1000).toFixed(1).padStart(6)}s`, ...a);
const b = await bundle(path.join(here, 'q1-page.ts'));
const LANDING_MS = 1500;
const landed = new Map<string, number>();
let height = 100;
const GENESIS = 'ab'.repeat(32);
const server = http.createServer(async (req, res) => {
  let body = ''; for await (const c of req) body += c;
  const u = new URL(req.url!, 'http://x');
  if (u.pathname === '/') { res.setHeader('content-type', 'text/html'); return res.end('<!doctype html><title>probe</title><script type="module" src="/loader.js"></script>'); }
  if (u.pathname === '/favicon.ico') { res.statusCode = 204; return res.end(); }
  if (u.pathname === '/loader.js') { res.setHeader('content-type', 'text/javascript'); return res.end(b.loader); }
  if (u.pathname === '/page.js') { res.setHeader('content-type', 'text/javascript'); return res.end(b.js); }
  if (u.pathname.startsWith('/wasm/') && b.wasm.has(u.pathname.slice(6))) { res.setHeader('content-type', 'application/wasm'); return fs.createReadStream(b.wasm.get(u.pathname.slice(6))!).pipe(res); }
  if (u.pathname === '/submit') { const { id } = JSON.parse(body); setTimeout(() => landed.set(id, ++height), LANDING_MS); return res.end('{}'); }
  if (u.pathname === '/graphql') {
    const { query, variables } = JSON.parse(body);
    res.setHeader('content-type', 'application/json');
    if (/^\s*\{\s*block\(offset: \{ height: 0 \}\)/.test(query)) return res.end(JSON.stringify({ data: { block: { hash: GENESIS } } }));
    const hash = (h: number) => h.toString(16).padStart(64, '0');
    if (/^\s*\{\s*block\s*\{/.test(query)) return res.end(JSON.stringify({ data: { block: { height, timestamp: Date.now(), hash: hash(height) } } }));
    const data: any = { head: { height }, at: { hash: hash(Number(/offset: \{ height: (\d+) \}/.exec(query)?.[1] ?? height)) }, g: { hash: GENESIS } };
    for (const [k, id] of Object.entries(variables ?? {})) { const h = landed.get(id as string); data[`t${k.slice(1)}`] = h ? [{ block: { height: h }, transactionResult: { status: 'SUCCESS' } }] : []; }
    return res.end(JSON.stringify({ data }));
  }
  res.statusCode = 404; res.end();
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://localhost:${(server.address() as any).port}/`;

type B = { proc: ReturnType<typeof spawn>; browser: any; ctx: any; profile: string };
async function startBrowser(profile = mkdtempSync(path.join(tmpdir(), 'p0-prof-'))): Promise<B> {
  const proc = spawn(chromium.executablePath(), ['--headless=new', '--no-sandbox', `--user-data-dir=${profile}`, '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  process.on('exit', () => { try { proc.kill('SIGKILL'); } catch { /* gone */ } });
  const ws = await new Promise<string>((ok, bad) => { let err = ''; proc.stderr!.on('data', (d) => { err += d; const m = /DevTools listening on (ws:\S+)/.exec(err); if (m) ok(m[1]); }); proc.on('exit', () => bad(new Error('chromium exited: ' + err.slice(-300)))); });
  const browser = await chromium.connectOverCDP(ws);
  return { proc, browser, ctx: browser.contexts()[0], profile };
}
async function kill(x: B) { if (x.proc.exitCode === null) { const gone = new Promise((r) => x.proc.once('exit', r)); x.proc.kill('SIGKILL'); await gone; } }
async function done(x: B) { await kill(x); try { rmSync(x.profile, { recursive: true, force: true, maxRetries: 5 }); } catch { /* temp */ } }
const ready = (page: any) => new Promise<void>((r) => { const h = (m: any) => { if (m.text().includes('[page] ready')) { page.off('console', h); r(); } }; page.on('console', h); });
async function open(x: B, qs: string) {
  const page = await x.ctx.newPage();
  page.on('console', (m: any) => { const t = m.text(); if (/MIDNIGHT|error|Error/.test(t) && !t.startsWith('[page]')) log('   [console]', t.split('\n')[0].slice(0, 160)); });
  const r = ready(page); await page.goto(origin + '?' + qs); await r; return page;
}
async function reload(page: any) { const r = ready(page); await page.reload(); await r; }
const submitted = (page: any) => new Promise<void>((r) => { const h = (m: any) => { if (/event submitted/.test(m.text())) { page.off('console', h); r(); } }; page.on('console', h); });
const ev = (page: any, f: string, ...a: unknown[]) => page.evaluate(([f, a]: any) => { const path = f.split('.'); let o: any = (window as any).cg; for (const p of path.slice(0, -1)) o = o[p]; return o[path.at(-1)](...a); }, [f, a]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Cut after submit (tab reload before the tx lands), then run the DApp's restart path `init`, then reconcile. */
async function cutAfterSubmit(name: string, qs: string, init: 'none' | 'random' | 'fixed', opts: { reconcileBeforeLanding?: boolean; thenResolve?: 'store' } = {}) {
  log(`--- ${name}`);
  const x = await startBrowser();
  const page = await open(x, qs);
  log(`  start: init(${init === 'none' ? 'random' : init}) -> ${await ev(page, 'init', init === 'none' ? 'random' : init)}`);
  const sub = submitted(page); ev(page, 'call').catch(() => {}); await sub;
  log('  call(): event submitted -> reload the tab now (tx not landed yet)');
  await reload(page);
  log(`  after reload: store has ${await ev(page, 'state')}; journal [${await ev(page, 'pending')}]`);
  log(`  DApp restart path init(${init}) -> ${await ev(page, 'init', init)}`);
  if (opts.reconcileBeforeLanding) log(`  reconcile() before landing -> ${await ev(page, 'reconcile')}`);
  await sleep(LANDING_MS + 400);
  log(`  reconcile() after landing -> ${await ev(page, 'reconcile')}`);
  log(`  store now ${await ev(page, 'state')}; journal [${await ev(page, 'pending')}]`);
  if (opts.thenResolve) { log(`  resolve('${opts.thenResolve}') -> ${await ev(page, 'resolve', opts.thenResolve)}; store now ${await ev(page, 'state')}; journal [${await ev(page, 'pending')}]`); }
  await reload(page);
  log(`  one more plain reload: store has ${await ev(page, 'state')}`);
  await done(x);
}


const PW = 'Tq7#vLm9!pXr2&Wz';        // storage password A
const PW_B = 'Hk4$nBv8@qZc5%Ld';      // a different storage password
const EXPW = 'Xe9&rTy3#mUo6!Pa';      // custom export password
const A1 = 'c1'.repeat(32), A2 = 'd2'.repeat(32);
const SK1 = { tag: 'schnorr', value: 'ab'.repeat(32) };
const SK2 = { tag: 'schnorr', value: 'cd'.repeat(32) };
const J = (v: unknown) => JSON.stringify(v);
const q = async (page: any, f: string, ...a: unknown[]) => { await page.waitForFunction(() => (window as any).q1); return page.evaluate(([f, a]: any) => (window as any).q1[f](...a), [f, a]); };
const short = (r: any, n = 230) => J(r).slice(0, n);
const verdict = (r: any) => (r.ok ? 'OK' : `${r.name}${r.code ? '[' + r.code + ']' : ''}: ${r.message}`);
const isRaw = (x: B) => x;

{
  log(`Q1: official PrivateStateProvider export/import (midnight-js 6.0.0 Level provider) in Chromium ${chromium.executablePath().split('/').slice(-3, -2)}`);
  log('--- X1 members of the provider and of forContract(addr) (runtime, not .d.ts)');
  let x = await startBrowser(); let page = await open(x, 'store=level&db=X-boot');
  await q(page, 'mk', 'X1', 'acct-A', PW);
  const m = await q(page, 'members');
  log(`  provider: ${m.provider.join(', ')}`);
  log(`  forContract view: ${m.view.join(', ')}`);

  log('--- X2 seed store A (2 contracts: A1 with ids s1,s2; A2 with id t1) + signing keys for A1 and A2, then export');
  log(`  seed A1 -> ${short(await q(page, 'seed', A1, ['s1', 's2'], SK1))}; seed A2 -> ${short(await q(page, 'seed', A2, ['t1'], SK2))}`);
  log(`  dump A1 -> ${J(await q(page, 'dump', A1, ['s1', 's2']))}`);
  const e1 = await q(page, 'export', A1);
  log(`  exportPrivateStates(A1) default password -> ${e1.ok ? 'OK' : verdict(e1)}; keys ${e1.ok ? Object.keys(e1.value).join(',') : ''}; format ${e1.value?.format}; salt len ${e1.value?.salt.length}; payload len ${e1.value?.encryptedPayload.length}`);
  const e1c = await q(page, 'export', A1, { password: EXPW });
  const eA2 = await q(page, 'export', A2);
  const eSK = await q(page, 'exportSK');
  log(`  exportPrivateStates(A1,{password: custom}) -> ${verdict(e1c)}; exportPrivateStates(A2) -> ${verdict(eA2)}; exportSigningKeys() -> ${verdict(eSK)} format ${eSK.value?.format}`);
  const needles = ['0102030405', 'bboard', 's1', 'votes', 'secretKey', 'abababab', 'schnorr', 'abab'.repeat(8)];
  log(`  X2a inspect state export (storage pw), needles [${needles.join(' | ')}]: ${J((await q(page, 'inspect', e1.value, PW, needles)).value)}`);
  log(`  X2b inspect state export with custom pw: ${short((await q(page, 'inspect', e1c.value, EXPW, needles)).value, 400)}`);
  log(`  X2c inspect state export decrypted WITH THE WRONG pw -> ${verdict(await q(page, 'inspect', e1.value, PW_B, []))}`);
  log(`  X2d inspect signing-key export (storage pw): ${J((await q(page, 'inspect', eSK.value, PW, needles)).value)}`);
  log(`  X2e does the state export contain a signing key? payload sample above has keys: secretKey/votes/... ; signing key value 'abab…' in state-export plaintext: ${J((await q(page, 'inspect', e1.value, PW, ['abab'.repeat(8), 'schnorr'])).value.needlesInPlainJson)}`);
  log(`  X2f the same export called twice: salt/payload differ? ${(await q(page, 'export', A1)).value.salt !== e1.value.salt}`);
  await q(page, 'stash', 'e1', e1.value); await q(page, 'stash', 'e1c', e1c.value); await q(page, 'stash', 'eA2', eA2.value); await q(page, 'stash', 'eSK', eSK.value);

  log('--- X3 export while a call is pending (call-guard journal has an entry; nothing landed yet)');
  await q(page, 'mk', 'X3', 'acct-A', PW);
  log(`  init(fixed) -> ${await ev(page, 'init', 'fixed')}`);
  const sub = submitted(page); ev(page, 'call').catch(() => {}); await sub;
  log(`  submitted; store has ${await ev(page, 'state')}; journal [${await ev(page, 'pending')}]`);
  const ePend = await q(page, 'export', 'c1'.repeat(32));
  const insPend = await q(page, 'inspect', ePend.value, PW, ['pending', 'nextPrivateState', 'unprovenTx', 'ttl', 'journal']);
  log(`  export during pending -> ${verdict(ePend)}; stateIds ${J(insPend.value.stateIds)}; needles [pending, nextPrivateState, unprovenTx, ttl, journal] in plaintext ${J(insPend.value.needlesInPlainJson)}; sample ${short(insPend.value.sample, 200)}`);
  await sleep(LANDING_MS + 400);
  log(`  after landing: reconcile() ${await ev(page, 'reconcile')}; store ${await ev(page, 'state')}; journal [${await ev(page, 'pending')}]`);
  const eLanded = await q(page, 'export', 'c1'.repeat(32));
  await q(page, 'stash', 'ePend', ePend.value); await q(page, 'stash', 'eLanded', eLanded.value);
  const pendExport = ePend.value, landedExport = eLanded.value;
  const [E1, E1C, EA2, ESK] = [e1.value, e1c.value, eA2.value, eSK.value];
  await done(x);

  log('--- X4 import into a FRESH store in a FRESH browser profile (the exports travelled as JSON through this driver)');
  x = await startBrowser(); page = await open(x, 'store=level&db=X-boot');
  await q(page, 'mk', 'X4', 'acct-A', PW);
  log(`  empty store: dump A1 -> ${J(await q(page, 'dump', A1, ['s1', 's2']))}`);
  log(`  import state export (storage pw, default strategy) -> ${J(await q(page, 'import', A1, E1))}`);
  log(`  dump A1 after state import -> ${J(await q(page, 'dump', A1, ['s1', 's2']))}`);
  log(`  X4b signing key restored by the STATE import alone? getSigningKey(A1) above = see signingKey field`);
  log(`  import signing-key export -> ${J(await q(page, 'importSK', ESK))}`);
  log(`  dump A1, A2 after signing-key import -> ${J(await q(page, 'dump', A1, ['s1']))} / ${J(await q(page, 'dump', A2, ['t1']))}`);
  log(`  X4c different STORAGE password B + custom export password: new store (acct-A, db X4b, pw B) imports e1c with {password: custom}`);
  await q(page, 'mk', 'X4b', 'acct-A', PW_B);
  log(`    import e1c {password: custom} -> ${J(await q(page, 'import', A1, E1C, { password: EXPW }))}; dump -> ${short(await q(page, 'dump', A1, ['s1']), 160)}`);
  log(`    import E1 (made under storage pw A) into a store whose storage pw is B, without password option -> ${verdict(await q(page, 'import', A1, E1, { conflictStrategy: 'overwrite' }))}`);
  log(`    same with {password: A} -> ${J(await q(page, 'import', A1, E1, { password: PW, conflictStrategy: 'overwrite' }))}`);
  log(`  X4d importing under another accountId (acct-B, same db X4, pw A) -> import E1; then read as acct-A`);
  await q(page, 'mk', 'X4', 'acct-B', PW);
  log(`    acct-B dump (before) -> ${short(await q(page, 'dump', A1, ['s1']), 120)}`);
  log(`    acct-B import -> ${J(await q(page, 'import', A1, E1))}; acct-B dump -> ${short(await q(page, 'dump', A1, ['s1']), 120)}`);
  await q(page, 'mk', 'X4', 'acct-A', PW);
  log(`    acct-A dump (still its own) -> ${short(await q(page, 'dump', A1, ['s1']), 120)}`);

  log('--- X5 import over EXISTING state (store X5 seeded: A1/s1 votes 9 (different secretKey), A1/s3 votes 1)');
  await q(page, 'mk', 'X5', 'acct-A', PW);
  const seedX5 = async () => { await q(page, 'clearAll'); await q(page, 'setState', A1, 's1', 9); await q(page, 'setState', A1, 's3', 1); };
  for (const strat of [undefined, 'error', 'skip', 'overwrite']) {
    await seedX5();
    const r = await q(page, 'import', A1, E1, strat ? { conflictStrategy: strat } : undefined);
    const d: any = (await q(page, 'dump', A1, ['s1', 's2', 's3'])).value;
    const has = (v: any) => (v && v !== 'null' ? true : false);
    const votes = (v: any) => (has(v) ? String(v.votes) : 'absent');
    log(`  strategy ${strat ?? '(default)'}: ${r.ok ? 'OK ' + J(r.value) : verdict(r)}; after: s1 ${votes(d.states.s1)}, ${has(d.states.s1) ? (d.states.s1.secretKey.startsWith('Uint8Array:0102') ? 'secretKey IMPORTED' : 'secretKey LOCAL') : ''}; s2 ${has(d.states.s2) ? 'present (written by the import)' : 'absent'}; s3 ${has(d.states.s3) ? 'present (local only)' : 'absent'}`);
  }
  log('  X5b under error (and default), a conflict on s1 leaves s2 (no conflict) unwritten when the row above says s2 absent: the conflict check runs before any write');
  log('  X5c importSigningKeys over an existing, DIFFERENT signing key for A1 (local key SK2-like):');
  for (const strat of [undefined, 'skip', 'overwrite']) {
    await q(page, 'clearSK'); await q(page, 'seed', A1, [], { tag: 'schnorr', value: '99'.repeat(32) });
    const r = await q(page, 'importSK', ESK, strat ? { conflictStrategy: strat } : undefined);
    const d: any = (await q(page, 'dump', A1, [])).value;
    log(`    strategy ${strat ?? '(default)'}: ${r.ok ? 'OK ' + J(r.value) : verdict(r)}; signing key A1 now ${J(d.signingKey)}`);
  }

  log('--- X6 wrong / weak password, tampering, wrong format');
  await q(page, 'mk', 'X6', 'acct-A', PW); await q(page, 'clearAll');
  log(`  wrong password (valid policy) -> ${verdict(await q(page, 'import', A1, E1, { password: PW_B }))}`);
  log(`  weak password -> ${verdict(await q(page, 'import', A1, E1, { password: 'short' }))}`);
  log(`  custom-password export imported WITHOUT password (storage pw A) -> ${verdict(await q(page, 'import', A1, E1C))}`);
  const flip = { ...E1, encryptedPayload: E1.encryptedPayload.slice(0, 40) + (E1.encryptedPayload[40] === 'A' ? 'B' : 'A') + E1.encryptedPayload.slice(41) };
  log(`  one base64 char changed -> ${verdict(await q(page, 'import', A1, flip))}`);
  log(`  wrong salt -> ${verdict(await q(page, 'import', A1, { ...E1, salt: '00'.repeat(32) }))}`);
  log(`  format of the signing-key export given to importPrivateStates -> ${verdict(await q(page, 'import', A1, ESK))}`);
  log(`  state export given to importSigningKeys -> ${verdict(await q(page, 'importSK', E1))}`);
  log(`  after all failures the store is still empty: ${short((await q(page, 'dump', A1, ['s1', 's2'])).value, 160)}`);
  await q(page, 'mk', 'X6b', 'acct-A', PW);
  log(`  export from an EMPTY store -> ${verdict(await q(page, 'export', A1))}; exportSigningKeys from empty -> ${verdict(await q(page, 'exportSK'))}`);
  log(`  export with weak custom password -> ${verdict(await q(page, 'export', A1, { password: 'short' }))}`);
  log(`  storage password that fails policy at export (store pw 'short') -> mk then export`);
  await q(page, 'mk', 'X6c', 'acct-A', 'short');
  log(`    ${verdict(await q(page, 'export', A1))}`);

  log('--- X7 other contract: the export does not record its contract');
  await q(page, 'mk', 'X7', 'acct-A', PW);
  log(`  import the A1 export into the view of contract A2 -> ${J(await q(page, 'import', A2, E1))}; A2 ids -> ${short((await q(page, 'dump', A2, ['s1', 's2'])).value.states, 200)}; A1 ids -> ${short((await q(page, 'dump', A1, ['s1'])).value.states, 100)}`);
  log(`  the A2-only export (eA2) into A1's view: ${J(await q(page, 'import', A1, EA2))}`);
  log(`  signing keys keep their addresses: import ESK -> ${J(await q(page, 'importSK', ESK))}; A1 key ${J((await q(page, 'dump', A1, [])).value.signingKey)}; A2 key ${J((await q(page, 'dump', A2, [])).value.signingKey)}`);
  log('  other network: payload has no network/genesis/address field (see X2a hasNetworkOrAddressField); nothing in the file can tell testnet from devnet, so import cannot refuse it');

  log('--- X8 restore the export taken while a call was pending, then the landed export (fresh store; journal NOT in the file)');
  await q(page, 'mk', 'X8', 'acct-A', PW);
  log(`  import pending-time export -> ${J(await q(page, 'import', 'c1'.repeat(32), pendExport))}; store votes ${J((await q(page, 'dump', 'c1'.repeat(32), ['bboard'])).value.states.bboard.votes)}`);
  log(`  import landed export with overwrite -> ${J(await q(page, 'import', 'c1'.repeat(32), landedExport, { conflictStrategy: 'overwrite' }))}; store votes ${J((await q(page, 'dump', 'c1'.repeat(32), ['bboard'])).value.states.bboard.votes)}`);
  await done(x);
}
server.close();
log('end');
process.exit(0);
