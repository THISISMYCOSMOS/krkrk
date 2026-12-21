// lab @tab page for the six subjects (LAB-CONTRACT 1.2): runners/page.ts binds only the two reference subjects, so this
// page binds all six to call-guard's BROWSER entry (IndexedDB journals, Web Locks) and IndexedDB device storage, with the
// same window.lab surface and the same providers proxy. Bundled by test/lab/subjects.tab.ts with
// test/browser-devnet/build.ts (the official Level provider pulls midnight-js packages that runners/chromium.ts leaves
// external). Not meant to be opened by hand.
import * as cg from '../../src/browser.ts';
import { makeProxy, type Probe } from '../../lab/engine/proxy.ts';
import { fakeSdk } from '../../lab/engine/fake-sdk.ts';
import { browserStorage } from '../../lab/engine/kv-browser.ts';
import { makeContext } from '../../lab/engine/host.ts';
import { plainSdkSubject } from '../../lab/engine/reference/plain-sdk.ts';
import { callGuardSubject } from '../../lab/engine/reference/call-guard.ts';
import { memorySdkSubject } from '../../lab/subjects/memory-sdk.ts';
import { journalCSubject } from '../../lab/subjects/journal-c.ts';
import { officialBestSubject } from '../../lab/subjects/official-best/index.ts';
import { vaultGuardPortableSubject } from '../../lab/subjects/vault-guard-portable.ts';
import type { Backend } from '../../lab/engine/fake-chain.ts';
import type { LabSubject, SubjectDevice, Point } from '../../lab/engine/contract.ts';

const W = window as any;
const PW = 'lab-journal-password-not-secret'; // = LAB_JOURNAL_PASSWORD (engine/reference/node.ts, Node-only module)
const rpc = (op: string, args: unknown[]) => W.labRpc(op, args);
const backend: Backend = {
  prove: (tx) => rpc('prove', [tx]), balance: (tx) => rpc('balance', [tx]), submit: (tx) => rpc('submit', [tx]),
  observe: (ids) => rpc('observe', [ids]), genesis: () => rpc('genesis', []), queryTx: (id) => rpc('queryTx', [id]),
  now: () => rpc('now', []), era: () => rpc('era', []),
};
const subjects: Record<string, LabSubject> = {
  'plain-sdk': plainSdkSubject(cg.stateHash),
  'memory-sdk': memorySdkSubject(cg.stateHash),
  'journal-c': journalCSubject(cg.stateHash),
  'official-best': officialBestSubject(cg.stateHash),
  'call-guard': callGuardSubject({ createCallGuard: cg.createCallGuard, stateHash: cg.stateHash, journalFor: (s) => new cg.IndexedDbJournalStore(`${s.dir}-journal`, PW) }),
  'vault-guard-portable': vaultGuardPortableSubject({ createCallGuard: cg.createCallGuard, stateHash: cg.stateHash, journalFor: (s) => new cg.IndexedDbJournalStore(`${s.dir}-journal`, PW), locksFor: () => undefined }),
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
