// lab kill runner, child side: one device in its own Node process. The chain, proof server, wallet and indexer are
// the lab's (parent) and reached over IPC through the same providers proxy; at the injection point the child tells
// the parent "reached <point>" with its probe (counts, whether and when the bench cut fired: it cannot be asked later),
// waits for the ack, then SIGKILLs itself (no finally, no flush, no close).
//   started by runners/node-kill.ts with fork(); not meant to be run by hand.
import { makeProxy, type Probe } from '../engine/proxy.ts';
import { fakeSdk } from '../engine/fake-sdk.ts';
import { nodeStorage } from '../engine/kv-node.ts';
import { makeContext } from '../engine/host.ts';
import { builtinSubjects } from '../engine/reference/node.ts';
import type { Backend } from '../engine/fake-chain.ts';
import type { LabSubject, SubjectDevice, Point } from '../engine/contract.ts';

const send = (m: unknown) => process.send!(m);
let seq = 0;
const waiting = new Map<number, { ok: (v: any) => void; bad: (e: Error) => void }>();
function rpc(op: string, args: unknown[]): Promise<any> {
  const id = ++seq;
  return new Promise((ok, bad) => { waiting.set(id, { ok, bad }); send({ t: 'rpc', id, op, args }); });
}
const backend: Backend = {
  prove: (tx) => rpc('prove', [tx]), balance: (tx, account, device) => rpc('balance', [tx, account, device]), submit: (tx) => rpc('submit', [tx]),
  observe: (ids) => rpc('observe', [ids]), genesis: () => rpc('genesis', []), queryTx: (id) => rpc('queryTx', [id]),
  now: () => rpc('now', []), era: () => rpc('era', []), graphql: (body) => rpc('graphql', [body]),
};

let dev: SubjectDevice | undefined; let probe: Probe | undefined; let endOutage = () => {}; let px: ReturnType<typeof makeProxy> | undefined;
let spec: any;

async function loadSubject(name: string, mod?: string): Promise<LabSubject> {
  if (mod) { const m = await import(mod); const s = m.default ?? m.subjects?.[name] ?? m[name]; if (s?.open) return s; throw new Error(`lab child: ${mod} has no subject ${name}`); }
  const s = builtinSubjects()[name] ?? (await import('../subjects/index.ts')).subjects[name]; if (!s) throw new Error(`lab child: no built-in or registered subject ${name}`); return s;
}

async function open(m: any) {
  spec = m;
  const storage = nodeStorage(m.storage);
  px = makeProxy({
    backend, kv: storage.kv(m.kvName ?? 'private-state'), method: m.cut?.method ?? 'block', point: m.cut?.point, waitMs: m.timing.waitMs, pollMs: m.timing.pollMs, account: m.scope, reader: m.reader, bench: m.bench, device: m.storage,
    onCut: async (point: Point) => { await rpc('reached', [point, structuredClone(px!.probe)]); process.kill(process.pid, 'SIGKILL'); return new Promise<never>(() => {}); },
  });
  probe = px.probe; endOutage = () => px!.endOutage();
  const ctx = makeContext({ providers: px.providers, storage, scope: m.scope, marker: m.marker, genesis: m.genesis, sdk: fakeSdk({ marker: m.marker, era: m.era }), contract: m.contract, timing: m.timing, instrumentStore: px.instrumentStore });
  dev = await (await loadSubject(m.subject, m.subjectModule)).open(ctx);
  return { exportBackup: !!dev.exportBackup, importBackup: !!dev.importBackup, resolve: !!dev.resolve, labSetState: !!dev.labSetState };
}

async function cmd(op: string, args: any[]): Promise<unknown> {
  const { address, privateStateId, circuitId } = spec?.contract ?? {};
  switch (op) {
    case 'open': return open(args[0]);
    case 'call': px!.beginCall(); return dev!.call(circuitId, []);
    case 'fireAfterCall': px!.fireAfterCall(); return null;
    case 'recover': return dev!.recover();
    case 'stateHash': return dev!.stateHash(address, privateStateId);
    case 'export': return dev!.exportBackup!();
    case 'import': return dev!.importBackup!(args[0]);
    case 'resolve': return dev!.resolve!(args[0]);
    case 'labSetState': await dev!.labSetState!(args[0]); return null;
    case 'probe': return structuredClone(probe);
    case 'endOutage': endOutage(); return null;
    case 'close': await dev?.close(); setImmediate(() => process.exit(0)); return null;
  }
  throw new Error(`lab child: unknown command ${op}`);
}

process.on('message', (m: any) => {
  if (m.t === 'rpc-reply') { const w = waiting.get(m.id); waiting.delete(m.id); if (!w) return; if (m.ok) w.ok(m.value); else w.bad(new Error(m.error)); return; }
  if (m.t === 'cmd') cmd(m.op, m.args ?? []).then((value) => send({ t: 'reply', id: m.id, ok: true, value }), (e) => send({ t: 'reply', id: m.id, ok: false, error: String(e?.stack ?? e) }));
});
send({ t: 'ready' });
