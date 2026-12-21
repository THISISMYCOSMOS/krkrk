// The glue between ui/core's import reducer (stepImport) and call-guard/portable's inspectBackup / importBackup.
// Framework-free, like driver.ts. Also maps a portable report row onto the row shape ui/core reads (fromPortableRow).
import {
  stepImport, initialImport, OUTCOMES, type ImportEffect, type ImportInput, type ImportModel, type ImportRow, type ImportChoice, type Outcome,
} from '../core/index.ts';

/** The fields of a call-guard/portable ImportRow (portable/import.ts) this screen reads. Structural: no import of portable. */
export interface PortableRow {
  key?: string;
  verdict: ImportRow['verdict'];
  seen?: { generation: number; stateHash: string } | null;
  device?: { generation: number; stateHash: string } | null;
  outcome?: string;
  needs?: 'allowDelete' | 'allowRollback' | 'take';
  sourceMayContinue?: true;
  detail: string;
}

/**
 * portable row -> ui/core row. `network` (a whole-file foreign verdict caused by the network, not the account) is read
 * from portable's developer `detail`, the only place portable says it (named in the C11 report as a request: a field).
 */
export function fromPortableRow(r: PortableRow): ImportRow {
  const out: ImportRow = { verdict: r.verdict };
  if (r.key !== undefined) out.key = r.key;
  const d = r.seen ?? r.device;
  if (d) out.device = { generation: d.generation, stateHash: d.stateHash };
  if (r.sourceMayContinue) out.sourceMayContinue = true;
  if (r.needs === 'allowDelete') out.tombstone = true;
  if (r.verdict === 'carried' && typeof r.outcome === 'string' && (OUTCOMES as readonly string[]).includes(r.outcome)) out.outcome = { outcome: r.outcome as Outcome };
  if (r.verdict === 'foreign' && /network/i.test(r.detail)) out.network = true;
  return out;
}

/** What the backup panel runs (the app binds file + password + vault + guard + chain). */
export interface ImportPort {
  inspect(): Promise<{ rows: readonly PortableRow[] }>;
  apply(choices: Record<string, ImportChoice>): Promise<{ rows: readonly PortableRow[] }>;
  /** 5.2 busy: "확인 → checking": the call screen of that key takes over. */
  reconcile(key: string): Promise<unknown>;
  askPassword(): void;
}

export interface ImportDriver {
  model(): ImportModel;
  send(input: ImportInput): void;
  subscribe(fn: () => void): () => void;
}

export function createImportDriver(port: () => ImportPort): ImportDriver {
  let m = initialImport();
  const subs = new Set<() => void>();
  function send(input: ImportInput) {
    const r = stepImport(m, input);
    if (r.model !== m) { m = r.model; for (const f of [...subs]) f(); }
    for (const e of r.effects) run(e);
  }
  function run(e: ImportEffect) {
    const p = port();
    switch (e.kind) {
      case 'inspect':
        p.inspect().then((rep) => send({ type: 'inspected', rows: rep.rows.map(fromPortableRow) }), (error) => send({ type: 'inspectFailed', error }));
        return;
      case 'importBackup':
        p.apply(e.choices).then((rep) => send({ type: 'applied', rows: rep.rows.map(fromPortableRow) }), (error) => send({ type: 'applyFailed', error }));
        return;
      case 'reconcile': p.reconcile(e.key).catch(() => { /* the call screen shows what reconcile found */ }); return;
      case 'askPassword': p.askPassword(); return;
    }
  }
  return { model: () => m, send, subscribe(fn) { subs.add(fn); return () => { subs.delete(fn); }; } };
}
