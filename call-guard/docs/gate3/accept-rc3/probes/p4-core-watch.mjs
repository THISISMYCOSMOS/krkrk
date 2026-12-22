// ACCEPT probe P4: README's node path: guard.callTx + guard.watch(); refused after relay; person repeats after 2.5 s ("same guard asks first").
import { world, CALL } from './h-core.mjs';
import { wasNotSent } from '@proof-kit/call-guard';
for (const wa of [0, 2500]) { const w = world(); const honest = w.providers.midnightProvider.submitTx; const ev = []; const g = w.guard({ onEvent: (e) => ev.push(e.kind + (e.outcome ? ':' + e.outcome + (e.entry?.refused ? '(refused)' : '') : '')) }); const h = g.watch();
  w.providers.midnightProvider.submitTx = async (tx) => { w.submits++; w.landed.set(tx.id, w.landed.size + 1); throw Object.assign(new Error('x'), { type: 'DAppConnectorAPIError', code: 'Rejected' }); };
  let e, e2; try { await g.callTx(CALL); } catch (x) { e = x; } w.providers.midnightProvider.submitTx = honest; await new Promise((r) => setTimeout(r, wa));
  try { await g.callTx(CALL); } catch (x) { e2 = x; } h.stop();
  console.log(`press again after ${wa} ms: ${e.name} wasNotSent=${wasNotSent(e)} | 2nd ${e2?.name ?? 'stored'} | chain ${w.landed.size} stored ${w.state.get('ps1').votes} ${w.landed.size > 1 ? '<-- ONE INTENT LANDED TWICE' : 'ok'} | events ${ev}`); w.cleanup(); }
