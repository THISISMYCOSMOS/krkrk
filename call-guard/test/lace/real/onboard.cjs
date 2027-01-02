// A new wallet in a fresh Lace, on the devnet, with NIGHT from daemon.ts and DUST made from it: what the other scripts here take for granted (README.md, 준비 2 and 3).
//   DAPP=http://localhost:3100 node test/lace/real/onboard.cjs [full | empty | contract]
// empty: no NIGHT and no DUST (for start.cjs nodust, on a second browser: CDP=http://127.0.0.1:9336).   contract: deploys the contract of page.ts and prints its address.
// The NIGHT comes in four pieces, and twelve more once DUST is on: two requests at a time need two DUST coins, and what was approved and never sent (the tab was closed) keeps its coin for hours.
const { lace, log, sleep, ask } = require('./lace.cjs');
const ID = process.env.LACE_ID ?? 'gafhhkghbfjjkeiendhlofajokpaflmk', PW = process.env.LACE_PW ?? 'Lace-Test-9431-devnet!', HOME = `chrome-extension://${ID}/expo/index.html`;
(async () => {
  const L = await lace(), what = process.argv[2] ?? 'full';
  if (what === 'contract') { const p = await L.dapp(true); await p.waitForFunction(() => !!window.T); const person = setInterval(() => { const w = L.windows()[0]; if (w) void L.waitWindow(200).then((x) => x && L.approve(x)).catch(() => {}); }, 1500); await p.evaluate(() => window.T.start({})); let r = await p.evaluate(() => window.T.deploy()); if (r.status === 'already-done') r = await p.evaluate(() => window.T.deploy()); clearInterval(person); console.log(`ADDRESS ${r.address}`); await p.close(); process.exit(r.ok ? 0 : 1); }
  let p = L.c.pages().find((x) => x.url().startsWith(HOME)); if (!p) { p = await L.c.newPage(); await p.goto(HOME); } const T = (t) => p.getByTestId(t), W = (n) => p.waitForTimeout(n); await W(3000);
  await T('onboarding-start-create-wallet-button').click({ timeout: 60_000 }); for (const f of ['new-password-input-value', 'confirm-password-input-value']) await T(f).fill(PW); await W(500); await T('next-btn').click(); await W(2500);
  await T('onboarding-create-wallet-toggle-midnight').click(); await T('onboarding-create-wallet-toggle-cardano').click(); await W(500); await T('onboarding-create-wallet-finish-button').click();
  await T('settings-tab-btn').click({ timeout: 60_000 }); await W(1500); await T('option-list-item-network').click(); await W(1500); for (const x of ['Testnet', 'Undeployed', 'Confirm']) { await p.getByText(x, { exact: true }).last().click(); await W(900); } log('a wallet on Undeployed'); if (what === 'empty') { const d = await L.dapp(true); await d.close(); process.exit(0); }
  const d = await L.dapp(true), to = await d.evaluate(async () => (await window.A.getUnshieldedAddress()).unshieldedAddress); PART = 15_000_000_000_000n;
  const night = async (n) => d.evaluate(async (n) => Object.values(await window.A.getUnshieldedBalances()).reduce((a, b) => a + BigInt(b), 0n) >= BigInt(n), String(n)).catch(() => false);
  for (let k = 1n; k <= 4n; k++) { const f = await ask(`/fund?to=${to}&n=${PART}`); if (!f.id) throw new Error(`fund: ${JSON.stringify(f)}`); for (let i = 0; !await night(PART * k); i++) { if (i > 90) throw new Error('the NIGHT never came'); await sleep(1000); } } log('NIGHT is there, in four pieces');
  p = await L.c.newPage(); await p.goto(HOME); await W(3500); await T('account-card-generate-dust-button').first().click(); await W(1800); await T('designate-button').click(); await W(2500); await T('confirm-designation-button').click();
  let given = false; for (let i = 0; i < 40 && !given; i++) { await sleep(400); for (const q of L.c.pages()) { const x = q.locator('input[type=password]').first(); if (await x.isVisible().catch(() => false)) { await x.fill(PW); await x.press('Enter'); given = true; break; } } } if (!given) throw new Error('no password was asked for the DUST');
  for (let i = 0; ; i++) { const b = await d.evaluate(async () => String((await window.A.getDustBalance()).balance)).catch(() => '0'); if (BigInt(b) > 10n ** 15n) { log('DUST', b); break; } if (i > 120) throw new Error(`no DUST: ${b}`); await sleep(1500); }
  for (let k = 5n; k <= 16n; k++) { const f = await ask(`/fund?to=${to}&n=${PART}`); if (!f.id) { log(`piece ${k}: ${JSON.stringify(f)}`); break; } for (let i = 0; !await night(PART * k) && i < 90; i++) await sleep(1000); } await sleep(30_000); log('more pieces, after DUST was on');
  await d.close(); process.exit(0);
})().catch((e) => { console.error(String(e.stack).slice(0, 900)); process.exit(1); });
