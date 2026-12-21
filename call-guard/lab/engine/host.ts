// lab hosts: where a device runs. The scene scripts (scenes.ts) only talk to a Host, so the same script runs a
// device in this process (runners/fake.ts), in a child process that is SIGKILLed at the point (runners/node-kill.ts)
// or in a Chromium tab that is closed at the point (runners/chromium.ts). The chain always lives here, in the lab.
import type { FakeChain } from './fake-chain.ts';
import type { Method, Point, LabContext, LabProviders, LabStorage, LabSdk, PrivateStateLike, PersonHint, JoinOptions } from './contract.ts';
import type { Probe, BenchCut } from './proxy.ts';

export interface DeviceSpec {
  /** Storage id (same id = same device). */
  storage: string;
  /** point: a scene injection point (scenes 1–9); a bench device gives only the method (its cut is `bench`). */
  cut?: { point?: Point; method: Method };
  /** Another account (scene 16#scope, 19). */
  scope?: string;
  /** 'graphql': the E3 indexer is call-guard's own indexerChain over the lab's fake GraphQL indexer (scene 24). */
  reader?: 'graphql';
  /** LAB4 bench cut (proxy.ts header); the device's method is `cut.method` if given, else the host's. */
  bench?: BenchCut;
}

/** E11: the lab stand-in store is per account (the official Level store is): the lab's own account keeps the old name. */
export const stateKv = (scope: string, labScope: string) => (scope === labScope ? 'private-state' : `private-state~${scope}`);

export interface Dev {
  call(): Promise<{ ok: boolean; error?: string }>;
  recover(): Promise<{ outcomes: string[] }>;
  stateHash(): Promise<string | null>;
  exportBackup?(): Promise<string>;
  importBackup?(file: string): Promise<{ verdicts: string[]; outcomes?: string[] }>;
  /** E9: the person's way out (only if the subject has one). */
  resolve?(hint: PersonHint): Promise<{ actions: string[] }>;
  /** E12: the subject's own store, written as another program would (scene 25). */
  labSetState?(state: unknown): Promise<void>;
  /** E13 (scene 28, in-process host only): the app's join. */
  join?(o?: JoinOptions): Promise<{ ok: boolean; error?: string; word?: string }>;
  close(): Promise<void>;
  /** Gone without close() (scene 13): in-process the device is abandoned, a child is SIGKILLed, a tab closed. */
  kill(): Promise<void>;
  probe(): Promise<Probe>;
  endOutage(): Promise<void>;
  /** LAB4: the bench point after-call fired (the call returned ok); the bench script then kills a dead-kind device. */
  fireAfterCall(): Promise<void>;
  readonly has: { exportBackup: boolean; importBackup: boolean; resolve: boolean; labSetState: boolean; join?: boolean };
}

/** What every host reads at open time (the cell's chain and contract change per cell). */
export interface LabRun {
  chain: FakeChain;
  marker: string;
  scope: string;
  timing: { waitMs: number; pollMs: number; ttlMarginMs: number };
  contract: { address: string; privateStateId: string; circuitId: string };
  /** Folder for this run's device storages (Node hosts). */
  root: string;
}

export interface Host {
  readonly name: string;
  readonly method: Method | 'none';
  newStorage(tag: string): string;
  open(spec: DeviceSpec): Promise<Dev>;
  /** Wipe only the device's private-state store (scene 11). */
  wipe(storage: string): Promise<void>;
  /** Scene 25: write `state` into the lab stand-in store of that account (E11), as another program would. */
  setState(storage: string, scope: string, state: unknown): Promise<void>;
  /** Scene 26: cut every journal record of the device in half (everything but the private-state store, lock and salt files). Returns how many. */
  corruptJournal(storage: string): Promise<number>;
  dispose(): Promise<void>;
}

export function makeContext(o: { providers: LabProviders; storage: LabStorage; scope: string; marker: string; genesis: string; sdk: LabSdk; contract: LabRun['contract']; timing: LabRun['timing']; instrumentStore: (p: PrivateStateLike) => PrivateStateLike }): LabContext {
  return { providers: o.providers, chain: 'fake', storage: o.storage, scope: o.scope, network: { networkId: 'lab-fake', genesis: o.genesis }, marker: o.marker, sdk: o.sdk, contract: o.contract, instrumentStore: o.instrumentStore, timing: o.timing };
}
