// lab kill runner (method 'kill'): each device is a child Node process (runners/node-child.ts) on the device's
// storage folder; at the injection point the child is SIGKILLed (it kills itself right after the parent acked
// "reached", so the parent knows the point was reached, R-6). The next open of the same storage is a new process.
import { fork, type ChildProcess } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { nodeStorage } from '../engine/kv-node.ts';
import { stateKv, type Dev, type DeviceSpec, type Host, type LabRun } from '../engine/host.ts';
import { BACKEND_OPS } from '../engine/fake-chain.ts';
import type { Probe } from '../engine/proxy.ts';
import { corruptJournalFiles } from './corrupt.ts';

// .ts from the source tree, .js from a built dist/ (same folder, same extension as this file)
const CHILD = path.join(path.dirname(fileURLToPath(import.meta.url)), `node-child${path.extname(fileURLToPath(import.meta.url))}`);
const OPS = new Set<string>(BACKEND_OPS);

export class NodeKillHost implements Host {
  readonly name = 'node-kill';
  readonly method = 'kill' as const;
  readonly subjectName: string; readonly lab: LabRun; readonly root: string; readonly subjectModule?: string;
  private n = 0;
  private live = new Set<ChildProcess>();
  constructor(subjectName: string, lab: LabRun, o: { subjectModule?: string; root?: string } = {}) {
    this.subjectName = subjectName; this.lab = lab; this.subjectModule = o.subjectModule; this.root = o.root ?? path.join(lab.root, 'kill');
    mkdirSync(this.root, { recursive: true });
  }
  newStorage(tag: string) { return path.join(this.root, `${this.subjectName.replace(/[^\w.-]/g, '_')}-${tag}-${++this.n}`); }

  async open(spec: DeviceSpec): Promise<Dev> {
    const lab = this.lab;
    const child = fork(CHILD, [], { serialization: 'advanced', stdio: ['ignore', 'ignore', 'pipe', 'ipc'], execArgv: ['--no-warnings'] });
    this.live.add(child);
    let stderr = ''; child.stderr!.on('data', (d) => { stderr = (stderr + d).slice(-2000); });
    let reached = false; let last: Probe | undefined; let dead = false; let seq = 0;
    const pending = new Map<number, { op: string; ok: (v: any) => void; bad: (e: Error) => void }>();
    const exited = new Promise<void>((r) => child.once('exit', (code, sig) => {
      dead = true; this.live.delete(child);
      for (const [, w] of pending) {
        if (w.op === 'call') w.ok({ ok: false, error: `lab: device process ended (${sig ?? code})` });
        else if (w.op === 'close') w.ok(null);
        else w.bad(new Error(`lab: device process ended (${sig ?? code}) during ${w.op}${stderr ? `: ${stderr.slice(-300)}` : ''}`));
      }
      pending.clear(); r();
    }));
    const ready = new Promise<void>((r) => child.once('message', () => r()));
    child.on('message', async (m: any) => {
      if (m.t === 'reply') { const w = pending.get(m.id); pending.delete(m.id); if (!w) return; if (m.ok) w.ok(m.value); else w.bad(new Error(m.error)); return; }
      if (m.t === 'rpc') {
        if (m.op === 'reached') { reached = true; last = m.args?.[1] ?? last; // the probe at the cut: the process is gone after this
          if (!dead) child.send({ t: 'rpc-reply', id: m.id, ok: true, value: null }); return; }
        try {
          if (!OPS.has(m.op)) throw new Error(`no backend op ${m.op}`);
          const value = await (lab.chain as any)[m.op](...m.args);
          if (!dead) child.send({ t: 'rpc-reply', id: m.id, ok: true, value });
        } catch (e: any) { if (!dead) child.send({ t: 'rpc-reply', id: m.id, ok: false, error: String(e?.message ?? e) }); }
      }
    });
    const cmd = (op: string, ...args: unknown[]): Promise<any> => {
      if (dead) return op === 'call' ? Promise.resolve({ ok: false, error: 'lab: device process ended' }) : op === 'close' ? Promise.resolve(null) : Promise.reject(new Error(`lab: device process ended before ${op}`));
      const id = ++seq;
      return new Promise((ok, bad) => { pending.set(id, { op, ok, bad }); child.send({ t: 'cmd', id, op, args }); });
    };
    await ready;
    const scope = spec.scope ?? lab.scope;
    const has = await cmd('open', { subject: this.subjectName, subjectModule: this.subjectModule, storage: spec.storage, scope, kvName: stateKv(scope, lab.scope), reader: spec.reader, marker: lab.marker, genesis: lab.chain.genesisHash, era: lab.chain.eraNow, contract: lab.contract, timing: lab.timing, cut: spec.cut, bench: spec.bench });
    return {
      call: () => cmd('call'),
      recover: () => cmd('recover'),
      stateHash: () => cmd('stateHash'),
      ...(has.exportBackup ? { exportBackup: () => cmd('export') } : {}),
      ...(has.importBackup ? { importBackup: (f: string) => cmd('import', f) } : {}),
      ...(has.resolve ? { resolve: (h) => cmd('resolve', h) } : {}),
      ...(has.labSetState ? { labSetState: (s: unknown) => cmd('labSetState', s) } : {}),
      close: async () => { await cmd('close'); await exited; },
      kill: async () => { if (!dead) last = await cmd('probe').catch(() => last); child.kill('SIGKILL'); await exited; }, // (what it did is asked first: nobody can later)
      probe: async () => { if (!dead) last = await cmd('probe'); const p = last ?? { reached: false, counts: { prove: 0, balance: 0, submit: 0, get: 0, set: 0, indexer: 0 }, sets: 0, outage: false }; return { ...p, reached: p.reached || reached }; },
      endOutage: async () => { if (!dead) await cmd('endOutage'); },
      fireAfterCall: async () => { if (!dead) await cmd('fireAfterCall'); },
      has,
    };
  }
  async wipe(storage: string) { await nodeStorage(storage).kv('private-state').clear(); }
  async setState(storage: string, scope: string, state: unknown) { await nodeStorage(storage).kv(stateKv(scope, this.lab.scope)).set(this.lab.contract.privateStateId, state); }
  async corruptJournal(storage: string) { return corruptJournalFiles(storage); }
  async dispose() { for (const c of this.live) c.kill('SIGKILL'); this.live.clear(); rmSync(this.root, { recursive: true, force: true }); }
}
