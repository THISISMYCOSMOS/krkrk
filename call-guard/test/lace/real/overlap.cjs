// A(1): two approval requests that overlap, on the real Lace. For each gap: how many windows come up, what each request is answered.
//   node test/lace/real/overlap.cjs [gap ms ...]    how the shown windows are answered: approve (default) or HOW=deny
const { lace, log, ask, sleep } = require('./lace.cjs');
(async () => {
  const L = await lace(), gaps = process.argv.slice(2).map(Number), how = process.env.HOW ?? 'approve', twoTabs = process.env.TABS === '2';
  const p1 = await L.dapp(), p2 = twoTabs ? await L.dapp(true) : p1;
  for (const w of L.windows()) await w.close();
  for (const [n, gap] of (gaps.length ? gaps : [100]).entries()) {
    const [a, b] = [await ask('/call'), await ask('/call')]; const k = `${Date.now()}`;
    await L.start(p1, `a${k}`, 'balanceUnsealedTransaction', a.hex); await sleep(gap); await L.start(p2, `b${k}`, 'balanceUnsealedTransaction', b.hex);
    let shown = 0; const how1 = [];
    for (let i = 0; i < 4; i++) { // answer every window that comes up
      const w = await L.waitWindow(i === 0 ? 15_000 : 6_000); if (!w) break; shown++;
      const open = L.windows().length; await sleep(1200); const at = Date.now();
      try { if (how === 'approve') await L.approve(w); else await L.deny(w); } catch (e) { how1.push(`window ${shown} vanished (${String(e.message).slice(0, 60)})`); continue; }
      for (let j = 0; j < 200 && L.windows().includes(w); j++) await sleep(100);
      how1.push(`window ${shown} (${open} open) ${how}: 1st ${L.brief(await L.get(p1, `a${k}`))} | 2nd ${L.brief(await L.get(p2, `b${k}`))}, closed after ${Date.now() - at} ms`);
    }
    const [ra, rb] = [await L.answer(p1, `a${k}`, 8000), await L.answer(p2, `b${k}`, 8000)];
    log(`#${n + 1} gap ${gap} ms${twoTabs ? ', two tabs' : ''}: ${shown} window(s); 1st -> ${L.brief(ra)}; 2nd -> ${L.brief(rb)}`); for (const h of how1) log(`     ${h}`);
    // what was approved is submitted, or the DUST it booked stays booked and the next balancing fails for want of it
    for (const [p, k1, o] of [[p1, `a${k}`, ra], [p2, `b${k}`, rb]]) if (o.ok) { await L.start(p, `s${k1}`, 'submitTransaction', o.v.tx); log(`     submitted: ${L.brief(await L.answer(p, `s${k1}`, 60_000))}`); }
    for (const w of L.windows()) await w.close();
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
