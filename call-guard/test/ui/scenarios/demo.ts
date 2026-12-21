// U4 (FINAL-PLAN ⑤): the demo page (left: in-memory store + plain SDK, right: vault + call-guard) in Playwright,
// three scenes: reload, close after submit, backup -> restore in a new profile. The page opens with no network: every
// request that is not to the local static server is refused and counted (must be 0).
//   PLAYWRIGHT_PATH=/opt/node-tools/node_modules/playwright/index.js node test/ui/scenarios/demo.ts
import fs from 'node:fs';
import path from 'node:path';
import { harness, waitBanner, LOGS } from './common.ts';

const h = await harness('U4-demo', ['demo']);
const { log, check } = h;
const R = '[data-side="right"]';
const BPW = 'Backup-Pass-Word-4z#';
const SHOTS = path.join(LOGS, 'ui-screens');
fs.mkdirSync(SHOTS, { recursive: true });
const num = async (p: any, w: string) => Number(await p.locator(`[data-count="${w}"]`).innerText());
const counts = async (p: any) => ({ leftMine: await num(p, 'left-mine'), leftChain: await num(p, 'left-chain'), rightMine: await num(p, 'right-mine'), rightChain: await num(p, 'right-chain') });
const settle = (p: any, want: Record<string, number>, timeout = 20_000) => p.waitForFunction((w: Record<string, number>) => Object.entries(w).every(([k, v]) => Number(document.querySelector(`[data-count="${k}"]`)?.textContent) === v), want, { timeout, polling: 200 });
const fmt = (c: Record<string, number>) => `left device ${c.leftMine} / chain ${c.leftChain}, right device ${c.rightMine} / chain ${c.rightChain}`;
async function voteBoth(p: any) {
  await p.click('[data-action="left-vote"]');
  await p.waitForSelector('[data-left-status="done"]');
  await waitBanner(p, 'idle'); await p.click(`${R} > .cg-status [data-action="call"]`); await waitBanner(p, 'done');
}

// 1. reload
{
  log('-- scene 1: reload');
  const ctx = await h.context();
  const p = await h.open(ctx, 'demo');
  await voteBoth(p);
  await settle(p, { 'left-mine': 1, 'left-chain': 1, 'right-mine': 1, 'right-chain': 1 });
  log(`   before reload: ${fmt(await counts(p))}`);
  const ready = p.waitForEvent('console', { predicate: (m: any) => /\[demo\] ready/.test(m.text()) });
  await p.reload(); await ready; await waitBanner(p, 'idle');
  await settle(p, { 'left-mine': 0, 'left-chain': 1, 'right-mine': 1, 'right-chain': 1 }).catch(() => {});
  const c = await counts(p);
  log(`   after reload:  ${fmt(c)}`);
  check(c.leftMine === 0 && c.leftChain === 1, 'left lost its vote on reload (chain 1, device 0)');
  check(c.rightMine === 1 && c.rightChain === 1, 'right kept it (chain 1 = device 1)');
  await p.screenshot({ path: path.join(SHOTS, 'U4-1-reload.png'), fullPage: true });
  await ctx.close();
}

// 2. close after submit
{
  log('-- scene 2: close after submit');
  const ctx = await h.context();
  const p = await h.open(ctx, 'demo');
  await p.click('[data-knob="slow"]');
  await p.click('[data-action="left-vote"]');
  await p.waitForFunction(() => (window as any).demoChain.stats.submits === 1, undefined, { timeout: 15_000 });
  await waitBanner(p, 'idle'); await p.click(`${R} > .cg-status [data-action="call"]`);
  await waitBanner(p, 'waiting');
  log(`   both submitted (chain submits ${await p.evaluate(() => (window as any).demoChain.stats.submits)}), right screen waiting`);
  let warned = false;
  p.on('dialog', async (d: any) => { if (d.type() === 'beforeunload') warned = true; await d.accept(); });
  await p.close({ runBeforeUnload: true });
  await new Promise((r) => setTimeout(r, 1500));
  check(warned, 'closing while the right call waits asks first (close warning)');
  const q = await h.open(ctx, 'demo');
  await q.click('[data-knob="slow"]'); await q.click('[data-knob="plus5"]');
  await waitBanner(q, 'done', 20_000);
  await settle(q, { 'left-chain': 1, 'right-mine': 1, 'right-chain': 1 }).catch(() => {});
  const c = await counts(q);
  log(`   reopened: ${fmt(c)}`);
  check(c.leftChain === 1 && c.leftMine === 0, 'left: the vote landed on the chain but the device does not have it');
  check(c.rightChain === 1 && c.rightMine === 1, 'right: reopened, call-guard settled it: chain 1 = device 1 (screen done)');
  await q.screenshot({ path: path.join(SHOTS, 'U4-2-close-after-submit.png'), fullPage: true });
  await ctx.close();
}

// 3. backup -> restore in a new profile
{
  log('-- scene 3: backup -> new profile');
  const ctx = await h.context();
  const p = await h.open(ctx, 'demo');
  await voteBoth(p);
  await settle(p, { 'left-mine': 1, 'right-mine': 1 });
  await p.fill(`${R} [data-field="export-password"]`, BPW);
  await p.click(`${R} [data-action="export"]`);
  const dl = p.waitForEvent('download');
  await p.click(`${R} [data-action="download"]`);
  const file = path.join('/tmp', `cg-ui-u4-${process.pid}.json`);
  await (await dl).saveAs(file);
  log(`   backup file ${fs.statSync(file).size} bytes`);
  await ctx.close();
  const fresh = await h.context(); // a new profile: empty IndexedDB, localStorage, journal
  const q = await h.open(fresh, 'demo');
  await waitBanner(q, 'idle');
  check(await q.locator(`${R} [data-device-state="absent"]`).count() === 1, 'new profile, right: "이 기기에는 이 계약의 값이 없어요… 백업을 가져와 주세요" (absent)');
  await q.setInputFiles(`${R} [data-field="backup-file"]`, file);
  await q.fill(`${R} [data-field="import-password"]`, BPW);
  await q.waitForSelector(`${R} [data-action="pick"]:not([disabled])`); await q.click(`${R} [data-action="pick"]`);
  await q.waitForSelector(`${R} .cg-backup-rows li[data-screen="ok"]`);
  await q.click(`${R} .cg-backup-rows li [data-action="acknowledge"]`);
  await q.click(`${R} [data-action="apply"]`);
  await q.waitForSelector(`${R} .cg-backup[data-state="import-done"]`);
  await settle(q, { 'right-mine': 1 }).catch(() => {});
  const c = await counts(q);
  log(`   new profile after restore: left device ${c.leftMine} (no backup to restore), right device ${c.rightMine}`);
  check(c.leftMine === 0, 'left: nothing to restore in the new profile (device 0)');
  check(c.rightMine === 1, 'right: the backup restored the vote (device 1)');
  await q.screenshot({ path: path.join(SHOTS, 'U4-3-new-profile-restore.png'), fullPage: true });
  await fresh.close();
}
await h.finish([`U4 demo page (C11): ${new Date().toISOString()}`]);
