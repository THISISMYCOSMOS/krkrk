// What was still unseen on the real Lace (docs/status/not-done.ts, M4 and M11 until 2026-12-28). Needs test/measure/lace.ts up.
//   DAPP=http://localhost:3100 node test/lace/real/last.cjs <scene> [times]
//   time       N calls, approved: from the hand-over to "saved", and from Lace's answer to "saved"
//   midproof   the person approves, and while Lace makes its own proof refuses (the button when it is there, else the window is closed); then presses again
//   little     (CDP of a browser whose wallet has nothing: node test/measure/lace.ts empty) one piece of NIGHT, and after GROW ms DUST switched on: a deployment is
//              pressed at once and again until it lands, then a call on it. PIECE: how much NIGHT; 5 NIGHT (5000000) make too little to pay even for the switch itself
const { lace, log, sleep, ask } = require('./lace.cjs');
const ID = process.env.LACE_ID ?? 'gafhhkghbfjjkeiendhlofajokpaflmk', PW = process.env.LACE_PW ?? 'Lace-Test-9431-devnet!', HOME = `chrome-extension://${ID}/expo/index.html`;
const med = (x) => [...x].sort((a, b) => a - b)[Math.floor(x.length / 2)], s = (x) => (x / 1000).toFixed(1);
(async () => {
  const L = await lace(), [, , scene, times = '5'] = process.argv, N = Number(times); let bad = 0; const fail = (...a) => { bad++; log('NOT OK', ...a); };
  const T = (p, k, ...a) => p.evaluate(([k, a]) => (typeof window.T[k] === 'function' ? window.T[k](...a) : window.T[k]), [k, a]), at = (r, k) => r.log.find((m) => m.kind === k)?.t;
  const me = { how: 'approve', stop: false, did: [] };
  const person = (async () => { while (!me.stop) { const w = await L.waitWindow(300); if (!w || /authorize/i.test(w.url())) { await sleep(60); continue; } const how = me.how; me.how = 'approve';
    try { await L.approve(w); if (how === 'late') { await sleep(Number(process.env.AFTER ?? 400)); const b = w.getByTestId('dapp-connector-secondary-button'), there = await b.isVisible().catch(() => false), on = there && await b.isEnabled().catch(() => false); if (on) await b.click({ timeout: 1000 }).then(() => me.did.push('refuse button'), async () => { await w.close(); me.did.push('window closed (the button did not take it)'); }); else { me.did.push(`window closed (refuse button ${there ? 'off' : 'not there'})`); await w.close(); } } } catch (e) { me.did.push(`window: ${String(e.message).slice(0, 80)}`); } await sleep(300); } })();
  for (const w of L.windows()) await w.close();
  const p = await L.dapp(true); await p.waitForFunction(() => !!window.T);
  if (scene === 'little') {
    const dust = () => p.evaluate(async () => { const d = await window.A.getDustBalance(); return [String(d.balance), String(d.cap)]; }).catch((e) => [String(e.message).slice(0, 80)]); log('DUST before anything', await dust());
    const to = await p.evaluate(async () => (await window.A.getUnshieldedAddress()).unshieldedAddress), piece = process.env.PIECE ?? '2000000000', f = await ask(`/fund?to=${to}&n=${piece}`); if (!f.id) throw new Error(JSON.stringify(f));
    for (let i = 0; i < 90; i++) { const b = await p.evaluate(async () => Object.values(await window.A.getUnshieldedBalances()).map(String)); if (b.some((x) => BigInt(x) > 0n)) { log('NIGHT', b); break; } await sleep(1000); } await sleep(Number(process.env.GROW ?? 60_000));
    const h = await L.c.newPage(), W = (n) => h.waitForTimeout(n); await h.goto(HOME); await W(3500); await h.getByTestId('account-card-generate-dust-button').first().click(); await W(1800); await h.getByTestId('designate-button').click(); await W(2500); await h.getByTestId('confirm-designation-button').click();
    for (let i = 0, given = false; i < 40 && !given; i++) { await sleep(400); for (const q of L.c.pages()) { const x = q.locator('input[type=password]').first(); if (await x.isVisible().catch(() => false)) { await x.fill(PW); await x.press('Enter'); given = true; break; } } } log('DUST switched on'); await h.close();
    await T(p, 'start', { check: true }); const seen = {}, t0 = Date.now(); let a;
    for (let i = 0; i < N; i++) { const d = await dust(), t = Date.now(), r = await T(p, 'deploy'), k = r.ok ? 'landed' : `${r.status} ${r.code}`; seen[k] = (seen[k] ?? 0) + 1; log(`#${i + 1} ${s(t - t0)} s after the switch, DUST [balance, cap] ${d}: ${k}, ${s(Date.now() - t)} s | ${r.text ?? ''}`); if (r.ok || r.status === 'already-done') { a = r.address; break; } await sleep(Number(process.env.PAUSE ?? 3_000)); }
    log(`little: ${JSON.stringify(seen)}`); if (!a) fail('it never landed'); else { let j; for (let i = 0; i < N; i++) { j = await T(p, 'press'); log(`a call on it, DUST ${await dust()}: ${j.ok ? 'landed' : `${j.status} ${j.code}`}`); if (j.ok || at(j, 'handed')) break; await sleep(Number(process.env.PAUSE ?? 3_000)); } const b = await T(p, 'books', a); log(`chain ${b.chain}, device ${b.device}`); if (!j.ok || b.chain !== 1 || b.device !== 1) fail(j, b); }
  } else {
    await T(p, 'start', {}); let d = await T(p, 'deploy'); if (d.status === 'already-done') d = await T(p, 'deploy'); if (!d.ok) throw new Error(JSON.stringify(d)); const a = d.address; let uses = 0; const all = [], after = [], said = {};
    for (let i = 0; i < N; i++) {
      if (scene === 'midproof') { me.how = 'late'; const r = await T(p, 'press'), k = r.ok ? 'landed' : `${r.status} ${r.code}`; said[k] = (said[k] ?? 0) + 1; if (r.ok) uses++; else if (at(r, 'handed')) fail('handed', r); await sleep(2000); const b = await T(p, 'books', a); if (b.chain !== uses || b.device !== uses || b.open.length) fail('books', b); log(`#${i + 1} ${me.did.at(-1)}: ${k} in ${s(r.ms)} s; the wallet said ${JSON.stringify(r.log.find((m) => m.kind === 'no') ?? null)} | ${r.text ?? ''}`); }
      const y = await T(p, 'press'); if (!y.ok) { fail('press', y); continue; } uses++; all.push(at(y, 'end') - at(y, 'handed') || y.ms - (at(y, 'handed') - at(y, 'press'))); after.push(at(y, 'submitted') ? y.ms + at(y, 'press') - at(y, 'submitted') : NaN);
    }
    for (let i = 0; i < 60; i++) { const b = await T(p, 'books', a); if (b.chain === uses && b.device === uses && !b.open.length) break; if (i === 59) fail('books', b, uses); await sleep(500); }
    if (Object.keys(said).length) log('midproof:', JSON.stringify(said)); const ok = after.filter(Number.isFinite); log(`${scene}: ${all.length} calls saved, chain = device = ${uses}; hand-over to saved: median ${s(med(all))} s, ${s(Math.min(...all))} to ${s(Math.max(...all))} s; Lace's answer to saved: ${ok.length ? `median ${s(med(ok))} s, most ${s(Math.max(...ok))} s` : '-'} (${ok.length})`);
  }
  me.stop = true; await person; await p.close(); log(bad ? `${bad} NOT OK` : 'all right'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
