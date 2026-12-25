// The two devices of the demo page, over one DemoChain:
//  left  = a plain DApp: the midnight-js-shaped providers of the lab proxy with an in-memory private-state store and
//          the fake SDK's submitCallTx (build, prove, balance, submit, wait, store). Nothing survives a reload.
//  right = the same DApp with the real call-guard browser entry (IndexedDB journal, Web Locks), the real vault (the
//          official Level store in IndexedDB) and real call-guard/portable backups.
import { createCallGuard, IndexedDbJournalStore, keyOf } from '../src/browser.ts';
import { createVault, type Vault } from '../vault/index.ts';
import { exportBackup, inspectBackup, importBackup, fromVault, type ImportChoice } from '../portable/index.ts';
import { makeProxy } from '../lab/engine/proxy.ts';
import { fakeSdk } from '../lab/engine/fake-sdk.ts';
import type { Kv } from '../lab/engine/contract.ts';
import { createGuardEvents } from '../ui/react/index.ts';
import { backendOf, NETWORK_ID, type DemoChain } from './chain.ts';

/** The demo's circuit has a kernel.checkpoint(): a tx recorded as failed in part may have left its first part on chain (I150), so a person decides. */
function partlySdk(o: Parameters<typeof fakeSdk>[0]) { const sdk = fakeSdk(o); return { ...sdk, inspect: (tx: any) => { const { fallibleIn: _none, ...info } = sdk.inspect(tx) as any; return info; } }; }

export const CONTRACT = 'c0'.repeat(32);
export const CIRCUIT = 'increment';
export const LEFT_ID = 'left-votes', RIGHT_ID = 'right-votes';
export const VAULT_PW = 'Demo-Vault-Word-7q!';
export const JOURNAL_PW = 'demo-journal-word-7q';
export const MARKER = 'demo';
export const TIMING = { waitMs: 3_000, pollMs: 150, ttlMarginMs: 60_000 };

export class MemoryKv implements Kv {
  private m = new Map<string, unknown>();
  async get(k: string) { return this.m.has(k) ? this.m.get(k) : null; }
  async set(k: string, v: unknown) { this.m.set(k, v); }
  async delete(k: string) { this.m.delete(k); }
  async keys() { return [...this.m.keys()]; }
  async clear() { this.m.clear(); }
}

const countOf = (s: unknown) => (s && typeof (s as any).count === 'bigint' ? Number((s as any).count) : 0);

export function leftDevice(chain: DemoChain) {
  const kv = new MemoryKv();
  const px = makeProxy({ backend: backendOf(chain), kv, method: 'block', waitMs: TIMING.waitMs, pollMs: TIMING.pollMs });
  const sdk = partlySdk({ marker: MARKER, era: chain.eraNow });
  return {
    async vote() { await sdk.submitCallTx(px.providers, { contractAddress: CONTRACT, privateStateId: LEFT_ID, circuitId: CIRCUIT, args: [] }); },
    async count() { return countOf(await kv.get(LEFT_ID)); },
  };
}

export interface RightOptions { device: string; account: string; journalPassword: string; chain: DemoChain }

export async function rightDevice(o: RightOptions) {
  const backend = backendOf(o.chain);
  const chainReader = { observe: async (ids: string[]) => { const a = await backend.observe(ids); return { time: new Date(a.time), found: a.found, network: a.network }; }, genesis: () => backend.genesis(), anchor: () => backend.anchor() };
  const vault: Vault = await createVault({
    name: `cg-demo-${o.device}-${o.account}`, accountId: o.account, password: () => VAULT_PW, networkId: NETWORK_ID,
    chain: chainReader, signingKeyDelegate: null, passwordSource: 'app',
  });
  const journalName = `cg-demo-${o.device}-journal`;
  const bus = createGuardEvents();
  const sdk = partlySdk({ marker: MARKER, era: o.chain.eraNow });
  const makeGuard = (journalPassword: string, onEvent?: (e: any) => void, waitMs = TIMING.waitMs) => {
    const px = makeProxy({ backend, kv: new MemoryKv(), method: 'block', waitMs, pollMs: TIMING.pollMs });
    return createCallGuard({ ...px.providers, privateStateProvider: vault }, {
      journal: new IndexedDbJournalStore(journalName, journalPassword), chain: px.providers.indexer, sdk, scope: o.account,
      waitMs, pollMs: TIMING.pollMs, ttlMarginMs: TIMING.ttlMarginMs, onEvent,
    });
  };
  const guard = makeGuard(o.journalPassword, bus.emit);
  const journal = new IndexedDbJournalStore(journalName, o.journalPassword);
  const port = fromVault(vault as any);
  const anchor = { read: () => backend.anchor() };
  const key = keyOf(CONTRACT, RIGHT_ID, o.account);
  const ctx = (password: string) => ({ password, vault: port, guard: guard as any, networkId: NETWORK_ID, anchor });
  return {
    vault, guard, bus, key,
    call: () => guard.callTx({ contractAddress: CONTRACT, privateStateId: RIGHT_ID, circuitId: CIRCUIT, args: [] }),
    async count() { return countOf(await vault.forContract(CONTRACT).get(RIGHT_ID)); },
    async meta() { return vault.meta(CONTRACT, RIGHT_ID); },
    /** Demo knob: another tab of this device (its own guard over the same journal and vault) sends a call and waits long. */
    otherTabCall() { return makeGuard(o.journalPassword, undefined, 120_000).callTx({ contractAddress: CONTRACT, privateStateId: RIGHT_ID, circuitId: CIRCUIT, args: [] }); },
    /** Demo knob: another tab writes this key's private state directly (a conflict for a call in flight). */
    async otherTabWrite() { const s: any = await vault.forContract(CONTRACT).get(RIGHT_ID); await vault.forContract(CONTRACT).set(RIGHT_ID, { ...(s ?? { secret: MARKER, sk: new Uint8Array([1]) }), count: BigInt(countOf(s) + 10) }); },
    backup: {
      exportBackup: (password: string) => exportBackup({ password, vault: port, journal, networkId: NETWORK_ID, anchor }),
      inspect: (file: string, password: string) => inspectBackup(file, ctx(password)),
      apply: (file: string, password: string, choices: Record<string, ImportChoice>) => importBackup(file, ctx(password), choices),
      reconcile: () => guard.reconcile(),
    },
  };
}
export type RightDevice = Awaited<ReturnType<typeof rightDevice>>;
