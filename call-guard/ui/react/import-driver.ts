// The glue between ui/core's import reducer (stepImport) and call-guard/portable's inspectBackup / importBackup.
// Framework-free, like driver.ts. The portable row -> ui/core row mapping (fromPortableRow) lives in ui/core.
import {
  stepImport, initialImport, fromPortableRow, type ImportEffect, type ImportInput, type ImportModel, type ImportChoice, type PortableRow,
} from '../core/index.ts';

/** What the backup panel runs (the app binds file + password + vault + guard + chain). */
export interface ImportPort {
  inspect(): Promise<{ rows: readonly PortableRow[] }>;
  apply(choices: Record<string, ImportChoice>): Promise<{ rows: readonly PortableRow[]; applied?: 'all' | 'none' | 'partial' }>;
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
        p.apply(e.choices).then((rep) => send({ type: 'applied', rows: rep.rows.map(fromPortableRow), ...(rep.applied ? { applied: rep.applied } : {}) }), (error) => send({ type: 'applyFailed', error }));
        return;
      case 'reconcile': p.reconcile(e.key).catch(() => { /* the call screen shows what reconcile found */ }); return;
      case 'askPassword': p.askPassword(); return;
    }
  }
  return { model: () => m, send, subscribe(fn) { subs.add(fn); return () => { subs.delete(fn); }; } };
}
