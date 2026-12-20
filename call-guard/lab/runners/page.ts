// lab Chromium runner, page side: one device per tab, on the browser entry of call-guard (IndexedDB journal, Web
// Locks) and an IndexedDB private-state store. The chain, proof server, wallet and indexer are the lab's (Node),
// reached through the same providers proxy over the labRpc binding; at the injection point the page calls
// labReached(point) and the lab closes the tab. Bundled by runners/chromium.ts with esbuild.
import * as cg from '../../src/browser.ts';
import { makeProxy, type Probe } from '../engine/proxy.ts';
import { fakeSdk } from '../engine/fake-sdk.ts';
import { browserStorage } from '../engine/kv-browser.ts';
import { makeContext } from '../engine/host.ts';
import { plainSdkSubject } from '../engine/reference/plain-sdk.ts';
import { callGuardSubject } from '../engine/reference/call-guard.ts';
import type { Backend } from '../engine/fake-chain.ts';
import type { LabSubject, SubjectDevice, Point } from '../engine/contract.ts';

const W = window as any;
const PW = 'lab-journal-password-not-secret';
const rpc = (op: string, args: unknown[]) => W.labRpc(op, args);
const backend: Backend = {
  prove: (tx) => rpc('prove', [tx]), balance: (tx) => rpc('balance', [tx]), submit: (tx) => rpc('submit', [tx]),
  observe: (ids) => rpc('observe', [ids]), genesis: () => rpc('genesis', []), queryTx: (id) => rpc('queryTx', [id]),
  now: () => rpc('now', []), era: () => rpc('era', []),
};
const subjects: Record<string, LabSubject> = {
  'plain-sdk': plainSdkSubject(cg.stateHash),
  'call-guard': callGuardSubject({ createCallGuard: cg.createCallGuard, stateHash: cg.stateHash, journalFor: (s) => new cg.IndexedDbJournalStore(`${s.dir}-journal`, PW) }),
};

let dev: SubjectDevice | undefined; let probe: Probe | undefined; let endOutage = () => {}; let spec: any;
W.lab = {
  async open(m: any) {
    spec = m;
    const storage = browserStorage(m.storage);
    const px = makeProxy({
      backend, kv: storage.kv('private-state'), method: m.cut?.method ?? 'block', point: m.cut?.point, waitMs: m.timing.waitMs, pollMs: m.timing.pollMs,
      onCut: async (point: Point) => { await W.labReached(point); return new Promise<never>(() => {}); },
    });
    probe = px.probe; endOutage = () => px.endOutage();
    const ctx = makeContext({ providers: px.providers, storage, scope: m.scope, marker: m.marker, genesis: m.genesis, sdk: fakeSdk({ marker: m.marker, era: m.era }), contract: m.contract, timing: m.timing, instrumentStore: px.instrumentStore });
    const s = subjects[m.subject]; if (!s) throw new Error(`lab page: no subject ${m.subject}`);
    dev = await s.open(ctx);
    return { exportBackup: !!dev.exportBackup, importBackup: !!dev.importBackup };
  },
  call: () => dev!.call(spec.contract.circuitId, []),
  recover: () => dev!.recover(),
  stateHash: () => dev!.stateHash(spec.contract.address, spec.contract.privateStateId),
  exportBackup: () => dev!.exportBackup!(),
  importBackup: (f: string) => dev!.importBackup!(f),
  probe: () => structuredClone(probe),
  endOutage: () => { endOutage(); return null; },
  close: async () => { await dev?.close(); return null; },
  wipe: async (id: string) => { await browserStorage(id).kv('private-state').clear(); return null; },
};
console.log('[lab] ready');
