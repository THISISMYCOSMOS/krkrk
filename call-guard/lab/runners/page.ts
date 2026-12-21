// lab Chromium runner, page side: one device per tab, on the browser entry of call-guard (IndexedDB journal, Web
// Locks) and an IndexedDB private-state store. The chain, proof server, wallet and indexer are the lab's (Node),
// reached through the same providers proxy over the labRpc binding; at the injection point the page calls
// labReached(point) and the lab closes the tab. Bundled by runners/chromium.ts (with the wasm loader of
// test/browser-devnet/build.ts: official-best and vault-guard-portable pull midnight-js packages that load wasm).
// Subjects: the six of lab/subjects/browser.ts, plus those of a --subject-page module (chromium.ts writes a small
// entry that imports this file and that module and calls startLabPage).
import { makeProxy, type Probe } from '../engine/proxy.ts';
import { fakeSdk } from '../engine/fake-sdk.ts';
import { browserStorage } from '../engine/kv-browser.ts';
import { makeContext } from '../engine/host.ts';
import { browserSubjects } from '../subjects/browser.ts';
import type { Backend } from '../engine/fake-chain.ts';
import type { LabSubject, SubjectDevice, Point } from '../engine/contract.ts';

export function startLabPage(extra: Record<string, LabSubject> = {}) {
  const W = window as any;
  const rpc = (op: string, args: unknown[]) => W.labRpc(op, args);
  const backend: Backend = {
    prove: (tx) => rpc('prove', [tx]), balance: (tx) => rpc('balance', [tx]), submit: (tx) => rpc('submit', [tx]),
    observe: (ids) => rpc('observe', [ids]), genesis: () => rpc('genesis', []), queryTx: (id) => rpc('queryTx', [id]),
    now: () => rpc('now', []), era: () => rpc('era', []),
  };
  const subjects: Record<string, LabSubject> = { ...browserSubjects(), ...extra };

  let dev: SubjectDevice | undefined; let probe: Probe | undefined; let endOutage = () => {}; let spec: any;
  W.lab = {
    subjects: () => Object.keys(subjects),
    async open(m: any) {
      spec = m;
      const storage = browserStorage(m.storage);
      const px = makeProxy({
        backend, kv: storage.kv('private-state'), method: m.cut?.method ?? 'block', point: m.cut?.point, waitMs: m.timing.waitMs, pollMs: m.timing.pollMs,
        onCut: async (point: Point) => { await W.labReached(point); return new Promise<never>(() => {}); },
      });
      probe = px.probe; endOutage = () => px.endOutage();
      const ctx = makeContext({ providers: px.providers, storage, scope: m.scope, marker: m.marker, genesis: m.genesis, sdk: fakeSdk({ marker: m.marker, era: m.era }), contract: m.contract, timing: m.timing, instrumentStore: px.instrumentStore });
      const s = subjects[m.subject]; if (!s) throw new Error(`lab page: no subject ${m.subject} (have: ${Object.keys(subjects).join(', ')})`);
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
}
