// A "page" that starts a call and dies (SIGKILL, like a closed tab or crash) at a journal phase.
import { durablePrivateState } from '../src/index.ts';
import { fakeWorld, ADDR, PSID } from './fake-chain.ts';

const [dir, killAt, delay] = process.argv.slice(2);
const w = fakeWorld(dir, { inclusionDelayMs: Number(delay ?? 1500) });
const d = durablePrivateState<any>({
  providers: w.providers, contracts: w.contracts, txIdsOf: w.txIdsOf, graceMs: 500, watchMs: 200,
  onJournal: (phase) => { if (phase === killAt) { console.log(`child: killed at ${phase}`); process.kill(process.pid, 'SIGKILL'); } },
});
await d.ensure(ADDR, PSID, () => ({ privateCounter: 0 }));
const r = await d.call({ compiledContract: null, contractAddress: ADDR, privateStateId: PSID, circuitId: 'increment' });
console.log(`child: finished ${JSON.stringify(r.privateState)}`);
