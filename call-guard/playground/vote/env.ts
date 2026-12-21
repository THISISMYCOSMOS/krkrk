// What the vote pages (U3) run on, outside the page files being compared: the official Level private-state store
// (IndexedDB), the fake SDK and the lab proxy's midnight-js-shaped providers over the in-page DemoChain.
// A real DApp has the same pieces from midnight-js (providers, contract SDK); only the chain is the demo's.
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { makeProxy } from '../../lab/engine/proxy.ts';
import { fakeSdk } from '../../lab/engine/fake-sdk.ts';
import { DemoChain, backendOf } from '../chain.ts';
import { MemoryKv, CONTRACT, CIRCUIT, VAULT_PW, TIMING } from '../stack.ts';

export const chain = new DemoChain();
(window as any).demoChain = chain;
export const ACCOUNT = 'acct-1';
export const PSID = 'votes';
export const contract = { contractAddress: CONTRACT, privateStateId: PSID, circuitId: CIRCUIT, args: [] as unknown[] };
const px = makeProxy({ backend: backendOf(chain), kv: new MemoryKv(), method: 'block', waitMs: 60_000, pollMs: TIMING.pollMs });
export const store = levelPrivateStateProvider<string, any>({ midnightDbName: 'vote-app', accountId: ACCOUNT, privateStoragePasswordProvider: () => VAULT_PW });
export const providers = { ...px.providers, privateStateProvider: store };
export const sdk = fakeSdk({ marker: 'vote', era: chain.eraNow });
export const myVotes = async () => { const s: any = await store.forContract(CONTRACT).get(PSID); return s ? Number(s.count) : 0; };
export const chainVotes = () => chain.votes(CONTRACT, PSID);
