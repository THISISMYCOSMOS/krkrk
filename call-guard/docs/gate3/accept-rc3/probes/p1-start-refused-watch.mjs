// ACCEPT probe P1: the START.md path exactly (watch left at its defaults), wallet relays then answers Rejected (popup closed).
// The person presses the same button again after waitS seconds because the advice says so. One intent; how often does it land?
import { MemoryLevel } from 'memory-level';
import { startCallGuard } from '@proof-kit/call-guard/start';
import { MemoryJournalStore, nodeLiveness } from '@proof-kit/call-guard';
import { memoryLocks } from '@proof-kit/call-guard/vault';
import { ADDR, PSID, PW, memoryWorld, fakeChain, fakeProviders, fakeSdk, fakeFind } from './start.fixture.ts';
for (const [waitS, onChange] of [[0, false], [3, false], [3, true]]) {
  const io = memoryWorld(), db = new MemoryLevel(), hooks = {}, seen = [];
  const env = { journal: new MemoryJournalStore(), liveness: nodeLiveness(), locks: memoryLocks(), levelFactory: () => db, password: () => PW, chain: fakeChain(io), sdk: fakeSdk(io, hooks), find: fakeFind() };
  const s = await startCallGuard({ providers: fakeProviders(io, hooks), name: 'p1', indexerUri: 'http://x', lang: 'en', ...(onChange ? { onChange: (rs) => seen.push(...rs.map((r) => `${r.outcome}/${r.advice.code}`)) } : {}) }, env);
  const j = await s.joinAsNew({ contractAddress: ADDR, privateStateId: PSID, compiledContract: {} }, { votes: 0, secret: 's' });
  hooks.refuse = 'after-relay'; const r = await j.contract.callTx.vote(1); delete hooks.refuse;
  await new Promise((x) => setTimeout(x, waitS * 1000));
  const r2 = r.sendAgain ? await j.contract.callTx.vote(1) : null;
  const votes = (await s.vault.open(ADDR, PSID)).votes, landed = Object.keys(io.read().landed).length;
  console.log(`press again after ${waitS}s onChange=${onChange}: 1st ${r.status}/${r.advice.code} sendAgain=${r.sendAgain} | 2nd ${r2?.ok ? 'ok (sent)' : `${r2?.status}/${r2?.advice.code}`} | onChange saw [${seen}] | chain ${landed} stored ${votes} ${landed > 1 ? '<-- ONE INTENT LANDED TWICE' : 'ok'}`);
  if (waitS === 0) console.log('  advice text:', r.advice.text);
  s.stop();
}
process.exit(0);
