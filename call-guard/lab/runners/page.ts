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
import { decode } from '../../src/seal.ts';
import type { Backend } from '../engine/fake-chain.ts';
import type { LabSubject, SubjectDevice, Point } from '../engine/contract.ts';

export function startLabPage(extra: Record<string, LabSubject> = {}) {
  const W = window as any;
  const rpc = (op: string, args: unknown[]) => W.labRpc(op, args);
  const backend: Backend = {
    prove: (tx) => rpc('prove', [tx]), balance: (tx, account, device) => rpc('balance', [tx, account, device]), submit: (tx) => rpc('submit', [tx]),
    observe: (ids) => rpc('observe', [ids]), genesis: () => rpc('genesis', []), queryTx: (id) => rpc('queryTx', [id]),
    now: () => rpc('now', []), era: () => rpc('era', []), graphql: (body) => rpc('graphql', [body]),
  };
  const subjects: Record<string, LabSubject> = { ...browserSubjects(), ...extra };

  let dev: SubjectDevice | undefined; let probe: Probe | undefined; let endOutage = () => {}; let spec: any; let px: ReturnType<typeof makeProxy> | undefined;
  W.lab = {
    subjects: () => Object.keys(subjects),
    async open(m: any) {
      spec = m;
      const storage = browserStorage(m.storage);
      px = makeProxy({
        backend, kv: storage.kv(m.kvName ?? 'private-state'), method: m.cut?.method ?? 'block', point: m.cut?.point, waitMs: m.timing.waitMs, pollMs: m.timing.pollMs, account: m.scope, reader: m.reader, bench: m.bench, device: m.storage,
        onCut: async (point: Point) => { await W.labReached(point, structuredClone(px!.probe)); return new Promise<never>(() => {}); },
      });
      probe = px.probe; endOutage = () => px!.endOutage();
      const ctx = makeContext({ providers: px.providers, storage, scope: m.scope, marker: m.marker, genesis: m.genesis, sdk: fakeSdk({ marker: m.marker, era: m.era }), contract: m.contract, timing: m.timing, instrumentStore: px.instrumentStore });
      const s = subjects[m.subject]; if (!s) throw new Error(`lab page: no subject ${m.subject} (have: ${Object.keys(subjects).join(', ')})`);
      dev = await s.open(ctx);
      return { exportBackup: !!dev.exportBackup, importBackup: !!dev.importBackup, resolve: !!dev.resolve, labSetState: !!dev.labSetState };
    },
    call: () => { px!.beginCall(); return dev!.call(spec.contract.circuitId, []); },
    fireAfterCall: () => { px!.fireAfterCall(); return null; },
    recover: () => dev!.recover(),
    stateHash: () => dev!.stateHash(spec.contract.address, spec.contract.privateStateId),
    exportBackup: () => dev!.exportBackup!(),
    importBackup: (f: string) => dev!.importBackup!(f),
    resolve: (h: any) => dev!.resolve!(h),
    labSetState: async (s: string) => { await dev!.labSetState!(decode(s)); return null; },
    setState: async (id: string, kv: string, psid: string, s: string) => { await browserStorage(id).kv(kv).set(psid, decode(s)); return null; },
    /** Scene 26: every IndexedDB of this device but its private-state store: each string value cut in half (ids and salt kept). */
    corruptJournal: async (id: string) => {
      let n = 0;
      for (const { name } of await indexedDB.databases()) {
        if (!name || !name.startsWith(`lab-${id}-`) || name.startsWith(`lab-${id}-private-state`)) continue;
        const db: IDBDatabase = await new Promise((ok, bad) => { const r = indexedDB.open(name); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); });
        for (const st of Array.from(db.objectStoreNames)) {
          const t = db.transaction(st, 'readwrite'); const os = t.objectStore(st);
          const [keys, vals]: [IDBValidKey[], unknown[]] = await Promise.all([
            new Promise<IDBValidKey[]>((ok) => { const r = os.getAllKeys(); r.onsuccess = () => ok(r.result); }),
            new Promise<unknown[]>((ok) => { const r = os.getAll(); r.onsuccess = () => ok(r.result); }),
          ]);
          keys.forEach((k, i) => { const v = vals[i]; const ks = String(k); if (typeof v === 'string' && v.length >= 2 && ks !== 'salt' && !ks.endsWith('#id')) { os.put(v.slice(0, Math.floor(v.length / 2)), k); n++; } });
          await new Promise<void>((ok, bad) => { t.oncomplete = () => ok(); t.onerror = () => bad(t.error); });
        }
        db.close();
      }
      return n;
    },
    probe: () => structuredClone(probe),
    endOutage: () => { endOutage(); return null; },
    close: async () => { await dev?.close(); return null; },
    wipe: async (id: string) => { await browserStorage(id).kv('private-state').clear(); return null; },
  };
  console.log('[lab] ready');
}
