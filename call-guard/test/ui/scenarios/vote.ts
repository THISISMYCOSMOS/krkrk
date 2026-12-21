// U3 (FINAL-PLAN ⑤): the diff that puts call-guard's screen into a vote DApp page is at most 12 lines, and the same
// scenario passes with React (playground/vote/guarded.tsx) and without React (playground/vanilla.ts). The plain page
// (playground/vote/plain.tsx, the diff's base) runs the same scenario as the comparison.
// Scenario: vote, the bytes reach the chain, close the tab while waiting (the close warning must ask), the block comes,
// open the page again: the vote is on this device (device = chain).
//   PLAYWRIGHT_PATH=/opt/node-tools/node_modules/playwright/index.js node test/ui/scenarios/vote.ts
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from './common.ts';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const h = await harness('U3-vote', ['vote-plain', 'vote-guarded', 'vanilla']);
const { log, check } = h;

let numstat = '', diff = '';
try { execFileSync('git', ['diff', '--no-index', '--numstat', 'playground/vote/plain.tsx', 'playground/vote/guarded.tsx'], { cwd: root }); }
catch (e: any) { numstat = String(e.stdout); } // git diff --no-index exits 1 when the files differ
try { execFileSync('git', ['diff', '--no-index', '-U0', 'playground/vote/plain.tsx', 'playground/vote/guarded.tsx'], { cwd: root }); }
catch (e: any) { diff = String(e.stdout); }
const [add, del] = numstat.trim().split(/\s+/).map(Number);
log(`diff plain.tsx -> guarded.tsx: +${add} -${del}`);
for (const l of diff.split('\n').filter((x) => /^[+-](?![+-])/.test(x))) log(`   ${l}`);
check(add + del <= 12, `the diff is at most 12 lines (${add + del}: +${add} -${del})`);

async function scenario(page: string, guarded: boolean) {
  log(`-- ${page}`);
  const ctx = await h.context();
  const p = await h.open(ctx, page);
  await p.evaluate(() => (window as any).demoChain.set({ slow: true }));
  if (guarded) await p.waitForSelector('.cg-status[data-state="idle"]');
  await p.click(guarded ? '[data-action="call"]' : '[data-action="vote"]');
  await p.waitForFunction(() => (window as any).demoChain.stats.submits === 1, undefined, { timeout: 15_000 });
  if (guarded) await p.waitForSelector('.cg-status[data-state="waiting"]');
  let asked = false;
  p.on('dialog', async (d: any) => { if (d.type() === 'beforeunload') asked = true; await d.accept(); });
  await p.close({ runBeforeUnload: true });
  await new Promise((r) => setTimeout(r, 1500));
  check(asked === guarded, `${page}: closing while waiting ${guarded ? 'asks first (close warning)' : 'does not ask (no warning in the plain page)'}`);
  const q = await h.open(ctx, page);
  await q.evaluate(() => { const c = (window as any).demoChain; c.set({ slow: false }); c.advance(5 * 60_000); });
  const ok = await q.waitForFunction(() => Number(document.querySelector('[data-count="mine"]')?.textContent) === 1 && Number(document.querySelector('[data-count="chain"]')?.textContent) === 1, undefined, { timeout: 20_000, polling: 200 }).then(() => true, () => false);
  const mine = await q.locator('[data-count="mine"]').innerText(), onChain = await q.locator('[data-count="chain"]').innerText();
  const state = guarded ? await q.locator('.cg-status').getAttribute('data-state') : '-';
  if (guarded) check(ok && state === 'done', `${page}: reopened, the call settled: device ${mine} = chain ${onChain}, screen ${state}`);
  else { check(!ok && onChain === '1' && mine === '0', `${page} (comparison): reopened, the chain has the vote (${onChain}) and the device lost it (${mine})`); }
  await ctx.close();
}
await scenario('vote-plain', false);
await scenario('vote-guarded', true);
await scenario('vanilla', true);
await h.finish([`U3 vote page (C11): ${new Date().toISOString()}`]);
