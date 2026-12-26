// Drives the built comparison page in Chromium: a cut while waiting for the block, a cut while proving, no cut.
//   node playground/compare/build.ts && node playground/compare/check.ts [folder for screenshots]
import path from 'node:path';
import { createRequire } from 'node:module';
import { serve } from '../serve.ts';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? '/opt/node-tools/node_modules/playwright/index.js');
const shots = process.argv[2];
const server = await serve();
const browser = await chromium.launch({ args: ['--no-sandbox'] });
let failed = 0;
const errors: string[] = [];
const check = (ok: boolean, what: string) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) failed++; };

async function open(viewport = { width: 1280, height: 860 }) {
  const p = await browser.newPage({ viewport });
  p.on('pageerror', (e: Error) => errors.push(e.message));
  await p.goto(`${server.url}/compare/`);
  await p.waitForSelector('#yes', { timeout: 20_000 });
  const cell = (side: string, c: string) => p.textContent(`[data-side=${side}] [data-cell=${c}]`);
  const app = (side: string) => p.frameLocator(`[data-side=${side}] iframe`);
  const shot = async (n: string) => { if (shots) await p.screenshot({ path: path.join(shots, `${n}.png`), fullPage: true }); };
  const verdict = (side: string) => p.textContent(`[data-side=${side}] .verdict`);
  return { p, cell, app, shot, verdict };
}

async function cutInBlock(viewport?: { width: number; height: number }, tag = '') {
  const { p, cell, app, shot, verdict } = await open(viewport);
  await shot(`${tag}1-start`);
  await p.click('#yes');
  await p.waitForSelector('.control[data-hot]');
  await p.waitForTimeout(800);
  await shot(`${tag}2-block`);
  await p.click('#off');
  await shot(`${tag}3-off`);
  check(await cell('guarded', 'journal') === '진행 중 1건', `${tag}off in the block wait: the journal holds the call`);
  await p.click('#on');
  await p.waitForSelector('#reveal', { timeout: 30_000 });
  check(await cell('plain', 'mine') === '없음' && await cell('guarded', 'mine') === '찬성', `${tag}back on: plain has no ballot, call-guard has it`);
  check(await cell('plain', 'chain') === '봉인된 표 1건' && await cell('guarded', 'chain') === '봉인된 표 1건', `${tag}both votes are on the chain, once`);
  await shot(`${tag}4-back`);
  if (!tag) {
    await app('plain').locator('[data-act=yes]').click();
    await app('plain').locator('[data-tone=bad]').waitFor();
    check((await app('plain').locator('.says').innerText()).includes('이미 투표한 사람'), 'plain: voting again is refused by the contract');
  }
  await p.click('#reveal');
  await p.waitForSelector('#again', { timeout: 30_000 });
  check((await verdict('plain'))!.trim() === '공개 불가, 집계 제외' && (await verdict('guarded'))!.trim() === '집계 포함', `${tag}reveal: plain cannot, call-guard can`);
  await shot(`${tag}5-reveal`);
  const wide = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  check(!wide, `${tag}no sideways scroll`);
  await p.click('#again');
  await p.waitForSelector('#yes', { timeout: 20_000 });
  check(await cell('guarded', 'mine') === '없음' && await cell('guarded', 'chain') === '없음', `${tag}start over: empty again`);
  await p.close();
}
async function cutInProof() {
  const { p, cell, shot } = await open();
  await p.click('#no'); await p.waitForTimeout(1200); await p.click('#off'); await p.waitForTimeout(3500);
  await p.click('#on');
  await p.waitForSelector('#no', { timeout: 30_000 });
  await p.waitForTimeout(1500);
  check(await cell('plain', 'chain') === '없음' && await cell('guarded', 'chain') === '없음' && await cell('guarded', 'journal') === '비어 있음', 'off while proving: nothing sent by either, journal empty');
  await shot('6-proof-cut');
  await p.click('#no');
  await p.waitForSelector('#reveal', { timeout: 30_000 });
  check(await cell('plain', 'mine') === '반대' && await cell('guarded', 'mine') === '반대', 'voting again without a cut: both keep the ballot');
  await p.click('#reveal'); await p.waitForSelector('#again', { timeout: 30_000 });
  check((await p.locator('.verdict').allTextContents()).every((t: string) => t.trim() === '집계 포함'), 'no cut: both are counted');
  await p.close();
}
async function lateBack() {
  const { p, cell } = await open();
  await p.click('#yes'); await p.waitForSelector('.control[data-hot]'); await p.click('#off');
  await p.waitForTimeout(9000);
  check((await p.textContent('#note'))!.includes('체인에 포함됨'), 'off: the chain goes on and takes the block');
  await p.click('#on'); await p.waitForSelector('#reveal', { timeout: 20_000 });
  check(await cell('guarded', 'mine') === '찬성' && await cell('plain', 'mine') === '없음', 'back on after the block: same difference');
  await p.close();
}
async function voteAgainAtOnce() {
  const { p, cell, app, verdict } = await open();
  await p.click('#yes'); await p.waitForSelector('.control[data-hot]'); await p.click('#off'); await p.click('#on');
  await app('plain').locator('[data-act=no]').click();
  await app('plain').locator('[data-tone=bad]').waitFor({ timeout: 30_000 });
  check(await cell('plain', 'mine') === '없음' && (await verdict('plain')) === '체인에는 투표, 기기에는 없음', 'plain: voting again before the block is refused on chain, the ballot stays lost');
  await p.close();
}
await Promise.all([voteAgainAtOnce(), cutInBlock(), cutInBlock({ width: 360, height: 740 }, 'phone-'), cutInProof(), lateBack()].map((x) => x.catch((e) => check(false, String(e).slice(0, 400)))));
check(errors.length === 0, `no page error ${errors.slice(0, 2).join(' | ')}`);
await browser.close(); await server.close();
process.exit(failed ? 1 : 0);
