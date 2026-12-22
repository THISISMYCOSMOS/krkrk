// ACCEPT probe P6: reopened START session, an earlier call pending; does the built-in watch make the app's own recover()/callTx say busy, and for how long (wall ms)?
import { MemoryLevel } from 'memory-level';
import { startCallGuard } from '@proof-kit/call-guard/start';
import { MemoryJournalStore, nodeLiveness } from '@proof-kit/call-guard';
import { memoryLocks } from '@proof-kit/call-guard/vault';
import { ADDR, PSID, PW, memoryWorld, fakeChain, fakeProviders, fakeSdk, fakeFind } from './start.fixture.ts';
const spec = { contractAddress: ADDR, privateStateId: PSID, compiledContract: {} };
const LAT = Number(process.env.LAT ?? 0);
const tally = {}; let resent = 0;
for (let i = 0; i < 8; i++) {
  const io = memoryWorld(), db = new MemoryLevel(), hooks = {}, journal = new MemoryJournalStore(), locks = memoryLocks();
  const raw = fakeChain(io); let hide = true;
  const chain = new Proxy(raw, { get: (t, k) => typeof t[k] !== 'function' ? t[k] : async (...a) => { if (LAT) await new Promise((r) => setTimeout(r, LAT)); const v = await t[k](...a); return v; } });
  const env = () => ({ journal, liveness: nodeLiveness(), locks, levelFactory: () => db, password: () => PW, chain, sdk: fakeSdk(io, hooks), find: fakeFind(), timing: { waitMs: 50, pollMs: 10 } });
  const o = { providers: fakeProviders(io, hooks), name: 'p6', indexerUri: 'http://x', lang: 'en' };
  const a = await startCallGuard(o, env()); const j = await a.joinAsNew(spec, { votes: 0, secret: 's' });
  io.read().landOnSubmit = false; // in the mempool, no block yet: the earlier call stays pending
  const r = await j.contract.callTx.vote(1); a.stop();
  const S = Number(process.env.SUBMIT_MS ?? 0); if (S) { const f = o.providers.midnightProvider.submitTx; o.providers.midnightProvider.submitTx = async (tx) => { resent++; const r = await f(tx); await new Promise((x) => setTimeout(x, S)); return r; }; }
  const b = await startCallGuard(o, env()); const words = [];
  for (let k = 0; k < 120; k++) { const rs = await b.recover(); words.push(rs.map((x) => x.outcome).join('+') || '-'); await new Promise((r) => setTimeout(r, 25)); }
  const busy = words.filter((w) => w.includes('busy')).length; const last = words.lastIndexOf('busy');
  tally[`${r.ok ? 'ok' : r.advice.code} busy ${busy}/120`] = (tally[`${r.ok ? 'ok' : r.advice.code} busy ${busy}/120`] ?? 0) + 1; b.stop();
}
console.log('LAT', LAT, 'SUBMIT_MS', process.env.SUBMIT_MS ?? 0, tally, 'resent', resent); process.exit(0);
