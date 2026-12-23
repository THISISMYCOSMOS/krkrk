// D3: fastDrop + a transport error whose text merely contains 1010 (after the node took the tx).
import { world, CALL } from './h-core.mjs';
import { wasNotSent } from '@proof-kit/call-guard';
for (const msg of ['request timed out after 1010 ms', 'gateway 504 (request id 1010)', 'disconnected at block 1010', '1010: Invalid Transaction', 'ECONNRESET 1010'])
for (const fastDrop of ["removed"]) {
  const w = world(); const g = w.guard();
  w.providers.midnightProvider.submitTx = async (tx) => { w.landed.set(tx.id, 1); throw new Error(msg); };
  let e, ok; try { ok = await g.callTx(CALL); } catch (x) { e = x; }
  await g.reconcile();
  console.log(`fastDrop=${fastDrop} "${msg}" -> ${ok ? 'stored' : e.name} notSent=${wasNotSent(e)} saved=${JSON.stringify(w.state.get('ps1') ?? null)}`); w.cleanup();
}
