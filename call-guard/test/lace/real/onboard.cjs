// A new wallet in a fresh Lace, on the devnet, with NIGHT from daemon.ts and DUST made from it: what the other scripts here take for granted (README.md, 준비 2 and 3).
//   DAPP=http://localhost:3100 node test/lace/real/onboard.cjs [NIGHT in its smallest unit]
const { lace, log, sleep, ask } = require('./lace.cjs');
const ID = process.env.LACE_ID ?? 'gafhhkghbfjjkeiendhlofajokpaflmk', PW = process.env.LACE_PW ?? 'Lace-Test-9431-devnet!', HOME = `chrome-extension://${ID}/expo/index.html`;
(async () => {
  const L = await lace(); let p = L.c.pages().find((x) => x.url().startsWith(HOME)); if (!p) { p = await L.c.newPage(); await p.goto(HOME); } const T = (t) => p.getByTestId(t), W = (n) => p.waitForTimeout(n); await W(3000);
  await T('onboarding-start-create-wallet-button').click({ timeout: 60_000 }); for (const f of ['new-password-input-value', 'confirm-password-input-value']) await T(f).fill(PW); await W(500); await T('next-btn').click(); await W(2500);
  await T('onboarding-create-wallet-toggle-midnight').click(); await T('onboarding-create-wallet-toggle-cardano').click(); await W(500); await T('onboarding-create-wallet-finish-button').click();
  await T('settings-tab-btn').click({ timeout: 60_000 }); await W(1500); await T('option-list-item-network').click(); await W(1500); for (const x of ['Testnet', 'Undeployed', 'Confirm']) { await p.getByText(x, { exact: true }).last().click(); await W(900); } log('a wallet on Undeployed');
  const d = await L.dapp(true), to = await d.evaluate(async () => (await window.A.getUnshieldedAddress()).unshieldedAddress); log('fund', await ask(`/fund?to=${to}&n=${process.argv[2] ?? '60000000000000'}`));
  const night = async () => d.evaluate(async () => Object.values(await window.A.getUnshieldedBalances()).reduce((a, b) => a + BigInt(b), 0n) > 0n).catch(() => false); for (let i = 0; !await night(); i++) { if (i > 90) throw new Error('the NIGHT never came'); await sleep(1000); } log('NIGHT is there');
  p = await L.c.newPage(); await p.goto(HOME); await W(3500); await T('account-card-generate-dust-button').first().click(); await W(1800); await T('designate-button').click(); await W(2500); await T('confirm-designation-button').click();
  let given = false; for (let i = 0; i < 40 && !given; i++) { await sleep(400); for (const q of L.c.pages()) { const x = q.locator('input[type=password]').first(); if (await x.isVisible().catch(() => false)) { await x.fill(PW); await x.press('Enter'); given = true; break; } } } if (!given) throw new Error('no password was asked for the DUST');
  for (let i = 0; ; i++) { const b = await d.evaluate(async () => String((await window.A.getDustBalance()).balance)).catch(() => '0'); if (BigInt(b) > 10n ** 15n) { log('DUST', b); break; } if (i > 120) throw new Error(`no DUST: ${b}`); await sleep(1500); }
  await d.close(); process.exit(0);
})().catch((e) => { console.error(String(e.stack).slice(0, 900)); process.exit(1); });
