// U2 (FINAL-PLAN ⑤, CONTRACTS 5.2.1): in real Chromium, the 9 call results (guard outcomes stored, dropped, pending,
// offline, conflict, undecidable, busy, unreadable, foreign) and the 6 import screens (ok, carried, older, choose,
// blocked, unreadable), each produced on the demo page by the real call-guard + vault + portable over the fake chain,
// screenshotted (deviceScaleFactor 2), then resolved through the action the screen offers.
//   PLAYWRIGHT_PATH=/opt/node-tools/node_modules/playwright/index.js node test/ui/scenarios/screens.ts [name ...]
import fs from 'node:fs';
import path from 'node:path';
import { harness, waitBanner, LOGS } from './common.ts';

const SHOTS = path.join(LOGS, 'ui-screens');
fs.mkdirSync(SHOTS, { recursive: true });
const BPW = 'Backup-Pass-Word-4z#';
const JOURNAL_PW = 'demo-journal-word-7q';
const only = process.argv.slice(2);
const h = await harness('U2-screens', ['demo']);
const { log, check } = h;
const R = '[data-side="right"]';

const knob = async (p: any, name: string, on: boolean) => { const c = p.locator(`[data-knob="${name}"]`); if ((await c.isChecked()) !== on) await c.click(); };
const press = (p: any, name: string) => p.click(`[data-knob="${name}"]`);
const act = (p: any, id: string) => p.click(`${R} > .cg-status [data-action="${id}"]`);
const operator = (p: any) => p.click('[data-role="operator"]');
const count = async (p: any, which: string) => Number(await p.locator(`[data-count="${which}"]`).innerText());
const copyKey = (p: any) => p.locator(`${R} > .cg-status`).getAttribute('data-copy');
async function shot(p: any, n: number, name: string) {
  await p.waitForTimeout(150);
  const f = path.join(SHOTS, `${String(n).padStart(2, '0')}-${name}.png`);
  await p.screenshot({ path: f, fullPage: true });
  log(`   screenshot ${path.relative(process.cwd(), f)}`);
}
async function vote(p: any) { await act(p, 'call'); }
async function waitCount(p: any, which: string, n: number, timeout = 15_000) { await p.waitForFunction(([w, x]: [string, number]) => Number(document.querySelector(`[data-count="${w}"]`)?.textContent) === x, [which, n], { timeout, polling: 100 }); }
async function pendingCall(p: any) { await knob(p, 'slow', true); await vote(p); await waitBanner(p, 'pending', 15_000); await knob(p, 'slow', false); }
async function exportFile(p: any, tag: string): Promise<string> {
  await p.fill(`${R} [data-field="export-password"]`, BPW);
  await p.click(`${R} [data-action="export"]`);
  const dl = p.waitForEvent('download');
  await p.click(`${R} [data-action="download"]`);
  const f = path.join('/tmp', `cg-ui-backup-${process.pid}-${tag}.json`);
  await (await dl).saveAs(f);
  return f;
}
async function importFile(p: any, file: string, pw = BPW) {
  await p.setInputFiles(`${R} [data-field="backup-file"]`, file);
  await p.fill(`${R} [data-field="import-password"]`, pw);
  await p.waitForSelector(`${R} [data-action="pick"]:not([disabled])`);
  await p.click(`${R} [data-action="pick"]`);
}
const row = (p: any, sel: string) => p.locator(`${R} .cg-backup-rows li${sel}`);
async function idle(p: any) { await waitBanner(p, 'idle'); }

const scenarios: [string, (n: number) => Promise<void>][] = [
  ['call-done', async (n) => {
    const ctx = await h.context(); const p = await h.open(ctx, 'demo'); await idle(p);
    await vote(p); await waitBanner(p, 'done');
    await shot(p, n, 'call-done');
    check(await count(p, 'right-mine') === 1 && await count(p, 'right-chain') === 1, 'stored: done, device 1 = chain 1');
    await act(p, 'confirm'); await idle(p);
    check(true, 'done → 확인 → idle');
    await ctx.close();
  }],
  ['call-dropped', async (n) => {
    const ctx = await h.context(); const p = await h.open(ctx, 'demo'); await idle(p);
    await knob(p, 'swallow', true); await vote(p); await waitBanner(p, 'pending', 15_000);
    await knob(p, 'swallow', false); await press(p, 'past-ttl');
    await waitBanner(p, 'dropped', 15_000);
    await shot(p, n, 'call-dropped');
    check(await count(p, 'right-mine') === 0 && await count(p, 'right-chain') === 0, 'dropped: nothing on chain or device');
    check(await p.locator(`${R} > .cg-status [data-action="retry"]`).count() === 1, 'dropped offers 다시 하기');
    await act(p, 'retry'); await waitBanner(p, 'done');
    check(await count(p, 'right-chain') === 1 && (await waitCount(p, 'right-mine', 1), true), 'dropped → 다시 하기 → done, device 1 = chain 1');
    await ctx.close();
  }],
  ['call-pending', async (n) => {
    const ctx = await h.context(); const p = await h.open(ctx, 'demo'); await idle(p);
    await pendingCall(p);
    check(await p.locator(`${R} > .cg-status [data-part="countdown"]`).count() === 1, 'pending shows the remaining time');
    check(await p.locator(`${R} > .cg-status button`).count() === 0, 'pending offers no button (wait)');
    await shot(p, n, 'call-pending');
    await press(p, 'plus5');
    await waitBanner(p, 'done', 15_000);
    await waitCount(p, 'right-mine', 1);
    check(await count(p, 'right-chain') === 1, 'pending → (기다림: chain time passes, watch() asks again) → done, device 1 = chain 1');
    await ctx.close();
  }],
  ['call-offline', async (n) => {
    const ctx = await h.context(); const p = await h.open(ctx, 'demo'); await idle(p);
    await pendingCall(p);
    await knob(p, 'offline', true);
    await waitBanner(p, 'offline', 15_000);
    await shot(p, n, 'call-offline');
    await knob(p, 'offline', false); await press(p, 'plus5');
    if (await p.locator(`${R} > .cg-status[data-state="offline"] [data-action="recheck"]`).count()) await act(p, 'recheck');
    else log('   (watch() asked again before the click)');
    await waitBanner(p, 'done', 15_000); await waitCount(p, 'right-mine', 1);
    check(await count(p, 'right-chain') === 1, 'offline → 다시 확인 → done, device 1 = chain 1');
    await ctx.close();
  }],
  ['call-conflict', async (n) => {
    const ctx = await h.context(); const p = await h.open(ctx, 'demo'); await idle(p);
    await pendingCall(p);
    await press(p, 'other-write'); await waitCount(p, 'right-mine', 10);
    await press(p, 'plus5');
    await waitBanner(p, 'needs-decision', 15_000);
    check(await copyKey(p) === 'needs-decision.conflict', 'conflict: needs-decision.conflict');
    check(await p.locator(`${R} > .cg-status button`).count() === 0, 'the user sees no decision button');
    await operator(p);
    await p.waitForSelector(`${R} > .cg-decision [data-action="resolve-store"]`);
    await shot(p, n, 'call-conflict');
    // I32 (다): 'drop' over a landed call: the 2nd step says it landed, recommends 'store'; cancel changes nothing
    await p.click(`${R} > .cg-decision [data-action="resolve-drop"]`);
    await p.waitForSelector(`${R} > .cg-decision [data-action="resolve-store-instead"]`);
    check(/이미 반영됐어요/.test(await p.locator(`${R} > .cg-decision .cg-decision-confirm`).innerText()), 'conflict drop: the confirmation says the call already landed');
    await p.click(`${R} > .cg-decision [data-action="cancel"]`);
    check(await copyKey(p) === 'needs-decision.conflict', 'conflict drop cancelled: still needs-decision');
    await p.click(`${R} > .cg-decision [data-action="resolve-store"]`);
    await p.click(`${R} > .cg-decision [data-action="confirm-resolve"]`);
    await idle(p); await waitCount(p, 'right-mine', 1);
    check(await count(p, 'right-chain') === 1, 'conflict → 운영자 새 값으로 저장 (2단) → idle, device = the landed call\'s value');
    await ctx.close();
  }],
  ['call-undecidable', async (n) => {
    const ctx = await h.context(); const p = await h.open(ctx, 'demo'); await idle(p);
    await knob(p, 'partial', true); await vote(p);
    await waitBanner(p, 'needs-decision', 15_000); await knob(p, 'partial', false);
    check(await copyKey(p) === 'needs-decision.undecidable', 'FailFallible: needs-decision.undecidable');
    await operator(p);
    await p.waitForSelector(`${R} > .cg-decision [data-action="resolve-drop"]`);
    await shot(p, n, 'call-undecidable');
    await p.click(`${R} > .cg-decision [data-action="resolve-drop"]`);
    await p.click(`${R} > .cg-decision [data-action="confirm-resolve"]`);
    await idle(p);
    check(await count(p, 'right-mine') === 0, 'undecidable → 운영자 지금 값 그대로 두기 (2단) → idle, device unchanged');
    await ctx.close();
  }],
  ['call-busy', async (n) => {
    const ctx = await h.context(); const p = await h.open(ctx, 'demo'); await idle(p);
    await knob(p, 'slow', true); await press(p, 'other-tab');
    await p.waitForTimeout(800); // the other tab's call is journaled and holds the key
    await vote(p); // this tab tries the same key: PendingCallError → checking → pending (I49: the other tab waits for its block without the lock; was busy)
    await waitBanner(p, 'pending', 15_000); await knob(p, 'slow', false);
    check(await p.locator(`${R} > .cg-status button`).count() === 0, 'the other tab\'s open call: pending, no button (wait)');
    await shot(p, n, 'call-busy');
    await press(p, 'plus5');
    await idle(p); await waitCount(p, 'right-mine', 1);
    check(await count(p, 'right-chain') === 1, 'pending → (기다림: the other tab\'s call lands) → idle, device 1 = chain 1');
    await ctx.close();
  }],
  ['call-unreadable', async (n) => {
    const ctx = await h.context(); const p = await h.open(ctx, 'demo'); await idle(p);
    await pendingCall(p);
    await press(p, 'wrong-password');
    await waitBanner(p, 'locked', 20_000);
    await shot(p, n, 'call-unreadable');
    await act(p, 'reenter-password');
    await p.fill('[data-field="journal-password"]', JOURNAL_PW);
    await p.click('[data-action="journal-password-ok"]');
    await waitBanner(p, 'pending', 20_000);
    await press(p, 'plus5');
    await waitBanner(p, 'done', 15_000); await waitCount(p, 'right-mine', 1);
    check(await count(p, 'right-chain') === 1, 'unreadable (locked) → 비밀번호 다시 입력 → pending → done, device 1 = chain 1');
    await ctx.close();
  }],
  ['call-foreign', async (n) => {
    const ctx = await h.context(); const p = await h.open(ctx, 'demo'); await idle(p);
    await pendingCall(p);
    await press(p, 'switch-account');
    await p.waitForSelector('[data-account="acct-2"]');
    const other = `${R} [data-part="other-keys"] .cg-status[data-state="foreign"]`;
    await p.waitForSelector(other, { timeout: 20_000 });
    await shot(p, n, 'call-foreign');
    await p.click(`${other} [data-action="switch-account"]`);
    await p.waitForSelector('[data-account="acct-1"]');
    await press(p, 'plus5');
    await waitBanner(p, 'done', 20_000); await waitCount(p, 'right-mine', 1);
    check(await count(p, 'right-chain') === 1, 'foreign → 계정 바꾸기 → done on its own account, device 1 = chain 1');
    await ctx.close();
  }],
  ['import-ok', async (n) => {
    const ctx = await h.context(); const a = await h.open(ctx, 'demo'); await idle(a);
    await vote(a); await waitBanner(a, 'done');
    const f = await exportFile(a, 'ok'); await a.close();
    const b = await h.open(ctx, 'demo', '?dev=b'); await idle(b);
    check(await b.locator('[data-device-state="absent"]').count() === 1, 'new device: absent (원래 기기에서 열거나 백업 가져오기)');
    await importFile(b, f);
    await b.waitForSelector(`${R} .cg-backup-rows li[data-screen="ok"]`);
    await shot(b, n, 'import-ok');
    await row(b, '[data-screen="ok"]').locator('[data-action="acknowledge"]').click();
    await b.click(`${R} [data-action="apply"]`);
    await b.waitForSelector(`${R} .cg-backup[data-state="import-done"]`);
    await waitCount(b, 'right-mine', 1);
    check(true, 'ok (fresh) → 확인, 가져오기 → import-done, device B 1');
    await ctx.close();
  }],
  ['import-carried', async (n) => {
    const ctx = await h.context(); const a = await h.open(ctx, 'demo'); await idle(a);
    await vote(a); await waitBanner(a, 'done'); await act(a, 'confirm'); // the vault holds the key (a backup carries entries of its keys)
    await pendingCall(a);
    const f = await exportFile(a, 'carried'); await a.close();
    const b = await h.open(ctx, 'demo', '?dev=b'); await idle(b);
    await importFile(b, f);
    await b.waitForSelector(`${R} .cg-backup-rows li[data-screen="carried"]`);
    await shot(b, n, 'import-carried');
    await b.click(`${R} [data-action="apply"]`);
    await b.waitForSelector(`${R} .cg-backup[data-state="import-done"]`);
    log(`   carried row after apply: call state ${await row(b, '[data-screen="carried"]').getAttribute('data-call-state')}`);
    await press(b, 'plus5');
    await waitBanner(b, 'done', 20_000); await waitCount(b, 'right-mine', 2);
    check(await count(b, 'right-chain') === 2, 'carried → 가져오기 → the carried call follows on B → done, device B 2 = chain 2');
    await ctx.close();
  }],
  ['import-older', async (n) => {
    const ctx = await h.context(); const a = await h.open(ctx, 'demo'); await idle(a);
    await vote(a); await waitBanner(a, 'done');
    const f = await exportFile(a, 'older'); await a.close();
    const b = await h.open(ctx, 'demo', '?dev=b'); await idle(b);
    await importFile(b, f); await b.waitForSelector(`${R} .cg-backup-rows li[data-screen="ok"]`);
    await b.click(`${R} [data-action="apply"]`); await b.waitForSelector(`${R} .cg-backup[data-state="import-done"]`);
    await waitCount(b, 'right-mine', 1);
    await vote(b); await waitBanner(b, 'done'); await waitCount(b, 'right-mine', 2);
    await importFile(b, f);
    await b.waitForSelector(`${R} .cg-backup-rows li[data-screen="older"]`);
    await shot(b, n, 'import-older');
    await row(b, '[data-screen="older"]').locator('[data-action="keep-device"]').click();
    await b.click(`${R} [data-action="apply"]`); await b.waitForSelector(`${R} .cg-backup[data-state="import-done"]`);
    await b.waitForTimeout(500);
    check(await count(b, 'right-mine') === 2, 'older → 이 기기 값 유지, 가져오기 → device B keeps 2');
    await ctx.close();
  }],
  ['import-choose', async (n) => {
    const ctx = await h.context(); let a = await h.open(ctx, 'demo'); await idle(a);
    await vote(a); await waitBanner(a, 'done');
    const f1 = await exportFile(a, 'choose1'); await a.close(); log('   A voted, backup 1');
    let b = await h.open(ctx, 'demo', '?dev=b'); await idle(b);
    await importFile(b, f1); await b.waitForSelector(`${R} .cg-backup-rows li[data-screen="ok"]`);
    await b.click(`${R} [data-action="apply"]`); await b.waitForSelector(`${R} .cg-backup[data-state="import-done"]`);
    log('   B imported backup 1');
    await vote(b); await waitBanner(b, 'done'); await waitCount(b, 'right-mine', 2); await b.close(); log('   B voted');
    a = await h.open(ctx, 'demo'); await idle(a);
    await vote(a); await waitBanner(a, 'done'); await act(a, 'confirm'); await vote(a); await waitBanner(a, 'done'); await waitCount(a, 'right-mine', 3);
    const f2 = await exportFile(a, 'choose2'); await a.close();
    b = await h.open(ctx, 'demo', '?dev=b&role=operator'); await idle(b);
    await importFile(b, f2);
    await b.waitForSelector(`${R} .cg-backup-rows li[data-screen="choose"]`);
    check(await row(b, '[data-screen="choose"]').getAttribute('data-verdict') === 'diverged', 'both devices wrote after the copy: diverged');
    await shot(b, n, 'import-choose');
    log('   B reads backup 2: diverged');
    await row(b, '[data-screen="choose"]').locator('[data-action="take-backup"]').click();
    await row(b, '[data-screen="choose"]').locator('[data-action="confirm-take-backup"]').click();
    await b.waitForSelector(`${R} .cg-backup-rows li[data-screen="choose"] [data-part="choice"]`);
    await b.click(`${R} [data-action="apply"]`); await b.waitForSelector(`${R} .cg-backup[data-state="import-done"]`);
    await waitCount(b, 'right-mine', 3);
    check(true, 'choose (diverged) → 운영자 백업 값 남기기 (2단), 가져오기 → device B = backup (3)');
    await ctx.close();
  }],
  ['import-blocked', async (n) => {
    const ctx = await h.context(); const a = await h.open(ctx, 'demo'); await idle(a);
    await vote(a); await waitBanner(a, 'done');
    const f = await exportFile(a, 'blocked'); await a.close();
    const b = await h.open(ctx, 'demo', '?dev=b'); await idle(b);
    await pendingCall(b);
    await importFile(b, f);
    await b.waitForSelector(`${R} .cg-backup-rows li[data-screen="blocked"]`);
    check(await row(b, '[data-screen="blocked"]').getAttribute('data-verdict') === 'busy', 'an open call on the key: busy (blocked screen)');
    await shot(b, n, 'import-blocked');
    await press(b, 'plus5');
    await row(b, '[data-screen="blocked"]').locator('[data-action="acknowledge"]').click();
    await waitBanner(b, 'done', 20_000);
    await b.click(`${R} [data-action="reset"]`);
    await importFile(b, f);
    await b.waitForSelector(`${R} .cg-backup[data-state="import-review"]`);
    const v = await b.locator(`${R} .cg-backup-rows li`).first().getAttribute('data-verdict');
    check(v !== 'busy', `busy → 확인 (reconcile) → the call settles → reading again is no longer busy (${v})`);
    // the other half of the blocked screen: another account's backup (no action, only 닫기)
    await b.click(`${R} [data-action="reset"]`);
    await press(b, 'switch-account'); await b.waitForSelector('[data-account="acct-2"]'); await idle(b);
    await importFile(b, f);
    await b.waitForSelector(`${R} .cg-backup-rows li[data-screen="blocked"][data-verdict="foreign"]`);
    check(await row(b, '[data-verdict="foreign"]').locator('button').count() === 0, 'foreign (another account) is the same blocked screen with no action');
    await ctx.close();
  }],
  ['import-unreadable', async (n) => {
    const ctx = await h.context(); const a = await h.open(ctx, 'demo'); await idle(a);
    await vote(a); await waitBanner(a, 'done');
    const f = await exportFile(a, 'unreadable'); await a.close();
    const b = await h.open(ctx, 'demo', '?dev=b'); await idle(b);
    await importFile(b, f, 'Wrong-Pass-Word-8k$');
    await b.waitForSelector(`${R} .cg-backup-rows li[data-screen="unreadable"]`);
    await shot(b, n, 'import-unreadable');
    await row(b, '[data-screen="unreadable"]').locator('[data-action="reenter-password"]').click();
    await b.fill(`${R} [data-field="import-password"]`, BPW);
    await b.click(`${R} [data-action="pick"]`);
    await b.waitForSelector(`${R} .cg-backup-rows li[data-screen="ok"]`);
    await b.click(`${R} [data-action="apply"]`); await b.waitForSelector(`${R} .cg-backup[data-state="import-done"]`);
    await waitCount(b, 'right-mine', 1);
    check(true, 'unreadable → 비밀번호 다시 입력 → ok → 가져오기 → device B 1');
    await ctx.close();
  }],
  ['call-conflict-drop', async (n) => {
    const ctx = await h.context(); const p = await h.open(ctx, 'demo'); await idle(p);
    await pendingCall(p);
    await press(p, 'other-write'); await waitCount(p, 'right-mine', 10);
    await press(p, 'plus5');
    await waitBanner(p, 'needs-decision', 15_000);
    await operator(p);
    await p.waitForSelector(`${R} > .cg-decision [data-action="resolve-drop"]`);
    await p.click(`${R} > .cg-decision [data-action="resolve-drop"]`);
    await p.click(`${R} > .cg-decision [data-action="confirm-resolve"]`);
    await idle(p);
    check(await count(p, 'right-mine') === 10, 'conflict → drop after the landed warning (allowLanded) → idle, the device keeps its current value');
    await ctx.close();
  }],
];

let n = 0;
for (const [name, run] of scenarios) {
  n++;
  if (only.length && !only.includes(name)) continue;
  log(`-- ${n}. ${name}`);
  try { await run(n); } catch (e) { check(false, `${name}: ${String((e as Error)?.message ?? e).split('\n')[0].slice(0, 200)}`); }
}
await h.finish([`U2 screens (C11): ${new Date().toISOString()}`, `screenshots: test/logs/ui-screens/ (deviceScaleFactor 2)`]);
