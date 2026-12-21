// Real Chrome, real Level provider on IndexedDB: reload during a pending call,
// browser SIGKILL right after submit, and a move to another browser profile.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { startServer } from './server.ts';

const { chromium } = (await import('/opt/node22/lib/node_modules/playwright/index.js')).default as any;
const dist = join(import.meta.dirname, '..', '..', '.browser-dist');
let srv: Awaited<ReturnType<typeof startServer>>;
before(async () => {
  srv = await startServer(dist);
});
after(() => srv.server.close());

const open = async (userDataDir: string) => {
  const ctx = await chromium.launchPersistentContext(userDataDir, { executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  page.on('console', (m: any) => process.env['VERBOSE'] && console.log(`  [page] ${m.text()}`));
  await page.goto(srv.url);
  await page.waitForFunction(() => (window as any).dappReady === true, null, { timeout: 60_000 });
  return { ctx, page };
};
const ev = (page: any, expr: string) => page.evaluate(expr);
const automine = (on: boolean) => fetch(`${srv.url}automine?on=${on ? 1 : 0}`);
const submits = async () => (await (await fetch(`${srv.url}chain`)).json()).submits as number;
const waitSubmits = async (n: number) => {
  for (let i = 0; i < 200 && (await submits()) < n; i++) await new Promise((r) => setTimeout(r, 25));
};

test('browser: normal call, reload during pending call, browser killed after submit, device move', { timeout: 300_000 }, async () => {
  const profile1 = mkdtempSync(join(tmpdir(), 'chrome-p1-'));
  let { ctx, page } = await open(profile1);
  await ev(page, 'dapp.seed()');

  // 1. normal call
  await automine(true);
  assert.equal(await ev(page, 'dapp.call()'), 'applied');
  assert.deepEqual(await ev(page, 'dapp.state()'), { privateCounter: 1 });
  console.log('normal call -> applied, state', JSON.stringify(await ev(page, 'dapp.state()')));

  // 2. page reload while the call is pending
  await automine(false);
  let base = await submits();
  void page.evaluate('dapp.call()').catch(() => undefined);
  await waitSubmits(base + 1);
  await page.reload();
  await page.waitForFunction(() => (window as any).dappReady === true);
  const afterReload = { state: await ev(page, 'dapp.state()'), journal: await ev(page, 'dapp.pending()') };
  console.log('after reload:', JSON.stringify(afterReload));
  assert.deepEqual(afterReload.state, { privateCounter: 1 });
  assert.ok(afterReload.journal === 'submitted' || afterReload.journal === 'submitting');
  await automine(true);
  assert.equal(await ev(page, 'dapp.recover()'), 'applied');
  assert.deepEqual(await ev(page, 'dapp.state()'), { privateCounter: 2 });
  console.log('recover after reload -> applied, state', JSON.stringify(await ev(page, 'dapp.state()')));

  // 3. browser process SIGKILLed right after submit
  await automine(false);
  base = await submits();
  void page.evaluate('dapp.call()').catch(() => undefined);
  await waitSubmits(base + 1);
  const pids = execFileSync('pgrep', ['-f', `user-data-dir=${profile1}`], { encoding: 'utf8' }).trim().split('\n');
  for (const pid of pids) {
    try {
      process.kill(Number(pid), 'SIGKILL');
    } catch {}
  }
  await ctx.close().catch(() => undefined);
  console.log(`killed ${pids.length} chrome processes after submit`);
  ({ ctx, page } = await open(profile1));
  console.log('after relaunch:', JSON.stringify({ state: await ev(page, 'dapp.state()'), journal: await ev(page, 'dapp.pending()') }));
  await automine(true);
  assert.equal(await ev(page, 'dapp.recover()'), 'applied');
  assert.deepEqual(await ev(page, 'dapp.state()'), { privateCounter: 3 });
  console.log('recover after crash -> applied, state', JSON.stringify(await ev(page, 'dapp.state()')));

  // 4. move to another profile with a call still pending
  await automine(false);
  base = await submits();
  void page.evaluate('dapp.call()').catch(() => undefined);
  await waitSubmits(base + 1);
  await new Promise((r) => setTimeout(r, 300)); // let 'submitted' be journaled
  const backup = await ev(page, `dapp.exportBackup('Bq8#zT4w-Vn2kXp7')`);
  await ctx.close();
  const profile2 = mkdtempSync(join(tmpdir(), 'chrome-p2-'));
  ({ ctx, page } = await open(profile2));
  assert.equal(await ev(page, 'dapp.state()'), null);
  await automine(true);
  const status = await page.evaluate(([b, pw]: [unknown, string]) => (window as any).dapp.importBackup(b, pw), [backup, 'Bq8#zT4w-Vn2kXp7']);
  assert.equal(status, 'applied');
  assert.deepEqual(await ev(page, 'dapp.state()'), { privateCounter: 4 });
  console.log('import on new profile -> applied, state', JSON.stringify(await ev(page, 'dapp.state()')));
  await ctx.close();
});
