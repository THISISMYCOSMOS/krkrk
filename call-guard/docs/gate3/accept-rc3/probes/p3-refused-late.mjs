// ACCEPT probe P3: s4-refusal-shapes rows that still send twice on rc3, printing what the guard says afterwards.
import { world, call } from './core-h.mjs';
import { wasNotSent, NotSentError } from '@proof-kit/call-guard';
const E = (m, p) => Object.assign(new Error(m), p);
for (const [n, mk] of [['connector Rejected', () => E('x', { type: 'DAppConnectorAPIError', code: 'Rejected' })], ['app NotSentError', () => new NotSentError('x')]])
for (const when of ['before-press', 'after-press', 'after-TTL-never-visible']) {
  const w = world(); const g = w.guard({ waitMs: 60, pollMs: 20 }); const ok = w.submitBehaviour; let first = true, late;
  w.submitBehaviour = async (tx) => { if (!first) return ok(tx); first = false; late = tx.id; throw mk(); };
  let e, e2; try { await call(g); } catch (x) { e = x; }
  if (when === 'before-press') w.landed.set(late, { status: 'SucceedEntirely', blockHeight: 9 });
  try { await call(g); } catch (x) { e2 = x; }
  if (when === 'after-press') w.landed.set(late, { status: 'SucceedEntirely', blockHeight: 9 });
  if (when === 'after-TTL-never-visible') w.chainNow += 900_000;
  const rec = (await g.reconcile()).map((r) => `${r.outcome}/${r.reason ?? '-'}/${r.journal}`);
  console.log(`${n} | landed ${when} | ${e?.constructor.name} wasNotSent=${wasNotSent(e)} | 2nd: ${e2?.constructor.name ?? 'stored'} | chain ${w.landed.size} stored ${w.state.get('ps1')?.votes ?? 0} | reconcile [${rec}] entries ${(await g.pending()).entries.length}`);
}
