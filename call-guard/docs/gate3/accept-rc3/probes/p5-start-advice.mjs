// ACCEPT probe P5: which results of the START path come WITHOUT an advice, or with a generic one that does not fit.
import { MemoryLevel } from 'memory-level';
import { startCallGuard } from '@proof-kit/call-guard/start';
import { MemoryJournalStore, nodeLiveness } from '@proof-kit/call-guard';
import { memoryLocks } from '@proof-kit/call-guard/vault';
import { ADDR, PSID, PW, memoryWorld, fakeChain, fakeProviders, fakeSdk, fakeFind } from './start.fixture.ts';
const spec = { contractAddress: ADDR, privateStateId: PSID, compiledContract: {} };
const mk = (o = {}) => { const io = memoryWorld(), db = o.db ?? new MemoryLevel(), hooks = {}; const chain = fakeChain(io);
  return { io, db, hooks, env: { journal: new MemoryJournalStore(), liveness: nodeLiveness(), locks: memoryLocks(), levelFactory: () => db, password: () => o.pw ?? PW, chain: o.offline ? new Proxy(chain, { get: (t, k) => typeof t[k] === 'function' ? async () => { throw new TypeError('fetch failed'); } : t[k] }) : chain, sdk: fakeSdk(io, hooks), find: o.find ?? fakeFind() } }; };
const start = async (label, w, p = (x) => x) => { try { return await startCallGuard({ providers: p(fakeProviders(w.io, w.hooks)), name: 'p5', indexerUri: 'http://x', lang: 'en' }, w.env); } catch (e) { console.log(label, '| startCallGuard THROWS, no advice:', `${e.name}/${e.constructor.name}: ${String(e.message).slice(0, 110)}`); return null; } };
const say = (label, j) => console.log(label, '|', j.ok ? 'joined' : `${j.advice.kind}/${j.advice.code} <- ${j.error?.constructor?.name}: ${String(j.error?.message).slice(0, 90)}`);
{ const w = mk({ offline: true }); const s = await start('first start, indexer unreachable', w); if (s) { say('  join', await s.join(spec)); s.stop(); } }
{ const w = mk(); const s = await start('store made', w); await s.joinAsNew(spec, { votes: 0, secret: 's' }); s.stop();
  const w2 = mk({ db: w.db, offline: true }); const s2 = await start('later start, indexer unreachable', w2); if (s2) { say('  join', await s2.join(spec)); s2.stop(); }
  const w3 = mk({ db: w.db, pw: 'Zq7#vXk2!mRtw9@Lp4' }); const s3 = await start('device secret changed', w3); if (s3) { say('  join', await s3.join(spec)); s3.stop(); }
  const w4 = mk({ db: w.db }); const s4 = await start('other network id', w4, (p) => ({ ...p, config: { ...p.config, networkId: 'other-net' } })); if (s4) { const j4 = await s4.join(spec); say('  join', j4); if (j4.ok) { const r = await j4.contract.callTx.vote(1); console.log('  call on other-net store |', r.ok ? 'ok' : r.status + '/' + r.advice.code + ' <- ' + String(r.error?.message).slice(0, 160), '| landed', Object.keys(w4.io.read().landed).length); } s4.stop(); }
  const w5 = mk({ db: w.db, find: async () => { throw new Error('contract not found on chain'); } }); const s5 = await start('wrong address', w5); if (s5) { say('  join', await s5.join(spec)); s5.stop(); }
  const w6 = mk({ db: w.db }); const s6 = await start('wallet not connected', w6, (p) => ({ ...p, walletProvider: { ...p.walletProvider, getCoinPublicKey: () => { throw new Error('wallet locked'); } } })); if (s6) s6.stop();
}
process.exit(0);
