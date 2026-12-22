// ACCEPT probe P2: the [flow] block of d1 (d1 stops at case c on rc3), alone, plus the same with reconcile()/watch() between.
import { world, CALL } from './h-core.mjs';
import { createFlow, MemoryIntentStore } from '@proof-kit/call-guard/flow';
const E = (code, msg) => Object.assign(new Error(msg), { type: 'DAppConnectorAPIError', code });
for (const between of ['nothing', 'reconcile', 'watch 2.5s']) for (const events of [true, false]) {
  const w = world(); const honest = w.providers.midnightProvider.submitTx; let flow;
  const g = w.guard(events ? { onEvent: (e) => flow?.onEvent?.(e) } : {}); let n = 0;
  w.providers.midnightProvider.submitTx = async (tx) => { w.submits++; w.landed.set(tx.id, w.landed.size + 1); throw E('Rejected', 'User rejected'); };
  flow = createFlow({ guard: g, readState: async (_a, id) => w.state.get(id) ?? null, intents: new MemoryIntentStore(), sleep: async () => {} });
  const r = await flow.call(CALL); const it = await flow.pending(r.key); w.providers.midnightProvider.submitTx = honest;
  if (between === 'reconcile') await g.reconcile(); if (between === 'watch 2.5s') { const h = g.watch(); await new Promise((x) => setTimeout(x, 2500)); h.stop(); }
  const r2 = await flow.retry(r.key);
  console.log(`[flow events=${events} between=${between}] call -> ${r.status} ${r.decision?.row} sent=${it?.sent} | retry -> ${r2.status} ${r2.decision?.row ?? ''} | chain ${w.landed.size} stored ${w.state.get('ps1')?.votes ?? 0} ${w.landed.size > 1 ? '<-- ONE INTENT LANDED TWICE' : 'ok'}`); w.cleanup();
}
