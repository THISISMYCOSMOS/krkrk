// lab in-process runner (chain 'fake', method 'block'): the device runs in this process; at the point the proxy
// cuts it off (that provider call and every later one throw). Scenes 10–18 also run here. A device's storage is a
// folder (NodeKv + whatever the subject keeps under storage.dir), so "same storage" really is the same files.
import { mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { corruptJournalFiles } from './corrupt.ts';
import { makeProxy } from '../engine/proxy.ts';
import { fakeSdk } from '../engine/fake-sdk.ts';
import { nodeStorage } from '../engine/kv-node.ts';
import { makeContext, stateKv, type Dev, type DeviceSpec, type Host, type LabRun } from '../engine/host.ts';
import type { LabSubject } from '../engine/contract.ts';

export class InProcessHost implements Host {
  readonly name = 'fake';
  readonly method = 'block' as const;
  private n = 0;
  readonly subject: LabSubject; readonly lab: LabRun; readonly root: string;
  /** lab is shared and read at every open (the grid swaps its chain and contract per cell). */
  constructor(subject: LabSubject, lab: LabRun, root = path.join(lab.root, 'block')) { this.subject = subject; this.lab = lab; this.root = root; mkdirSync(root, { recursive: true }); }
  newStorage(tag: string) { return path.join(this.root, `${this.subject.name.replace(/[^\w.-]/g, '_')}-${tag}-${++this.n}`); }
  async open(spec: DeviceSpec): Promise<Dev> {
    const lab = this.lab; const chain = lab.chain;
    const storage = nodeStorage(spec.storage); const scope = spec.scope ?? lab.scope;
    const px = makeProxy({ backend: chain, kv: storage.kv(stateKv(scope, lab.scope)), method: spec.cut?.method ?? 'block', point: spec.cut?.point, waitMs: lab.timing.waitMs, pollMs: lab.timing.pollMs, account: scope, reader: spec.reader, bench: spec.bench, device: spec.storage });
    const ctx = makeContext({ providers: px.providers, storage, scope, marker: lab.marker, genesis: chain.genesisHash, sdk: fakeSdk({ marker: lab.marker, era: chain.eraNow }), contract: lab.contract, timing: lab.timing, instrumentStore: px.instrumentStore });
    const d = await this.subject.open(ctx);
    const { address, privateStateId, circuitId } = lab.contract;
    return {
      call: () => { px.beginCall(); return d.call(circuitId, []); },
      recover: () => d.recover(),
      stateHash: () => d.stateHash(address, privateStateId),
      ...(d.exportBackup ? { exportBackup: () => d.exportBackup!() } : {}),
      ...(d.importBackup ? { importBackup: (f: string) => d.importBackup!(f) } : {}),
      ...(d.resolve ? { resolve: (h) => d.resolve!(h) } : {}),
      ...(d.labSetState ? { labSetState: (s: unknown) => d.labSetState!(s) } : {}),
      ...(d.join ? { join: (o) => d.join!(o) } : {}),
      close: () => d.close(),
      kill: async () => { /* abandoned: no close(), nothing flushed */ },
      probe: async () => structuredClone(px.probe),
      endOutage: async () => px.endOutage(),
      fireAfterCall: async () => px.fireAfterCall(),
      has: { exportBackup: !!d.exportBackup, importBackup: !!d.importBackup, resolve: !!d.resolve, labSetState: !!d.labSetState, join: !!d.join },
    };
  }
  async wipe(storage: string) { await nodeStorage(storage).kv('private-state').clear(); }
  async setState(storage: string, scope: string, state: unknown) { await nodeStorage(storage).kv(stateKv(scope, this.lab.scope)).set(this.lab.contract.privateStateId, state); }
  async corruptJournal(storage: string) { return corruptJournalFiles(storage); }
  async dispose() { rmSync(this.root, { recursive: true, force: true }); }
}
