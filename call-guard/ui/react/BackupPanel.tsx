// Backup / restore panel (the fourth component): export through call-guard/portable, import through ui/core's
// import reducer (stepImport + importView), one row per key on the six verdict screens of 5.2.1. Choices that cannot
// be undone (allowRollback, take, allowDelete) are operator-only and two-step, carrying the device value shown (0.10).
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { importView, type ImportActionId, type ImportChoice, type Lang, type Role } from '../core/index.ts';
import { createImportDriver, type PortableRow } from './import-driver.ts';
import { t } from './copy.ts';

export interface BackupPort {
  /** portable exportBackup(...) with this password: the file text. */
  exportBackup(password: string): Promise<string>;
  /** portable inspectBackup(file, ctx) / importBackup(file, ctx, choices). */
  inspect(file: string, password: string): Promise<{ rows: readonly PortableRow[] }>;
  apply(file: string, password: string, choices: Record<string, ImportChoice>): Promise<{ rows: readonly PortableRow[] }>;
  /** guard.reconcile() (5.2 busy: the call screen takes over). */
  reconcile(key: string): Promise<unknown>;
}

export function BackupPanel(p: { port: BackupPort; lang?: Lang; role?: Role; onApplyingChange?: (on: boolean) => void; fileName?: string }) {
  const lang = p.lang ?? 'ko'; const role = p.role ?? 'user';
  const [exportPw, setExportPw] = useState('');
  const [exported, setExported] = useState<{ url: string } | { error: true } | undefined>();
  const [file, setFile] = useState<string | undefined>();
  const [pw, setPw] = useState('');
  const [reason, setReason] = useState('');
  const cur = useRef({ file, pw, port: p.port }); cur.current = { file, pw, port: p.port };
  const pwInput = useRef<HTMLInputElement>(null);
  const driver = useMemo(() => createImportDriver(() => ({
    inspect: () => cur.current.port.inspect(cur.current.file ?? '', cur.current.pw),
    apply: (choices) => cur.current.port.apply(cur.current.file ?? '', cur.current.pw, choices),
    reconcile: (key) => cur.current.port.reconcile(key),
    askPassword: () => { setPw(''); pwInput.current?.focus(); },
  })), []);
  const model = useSyncExternalStore(driver.subscribe, driver.model, driver.model);
  const view = importView(model, { role, lang });
  const applying = view.blocksCalls;
  useEffect(() => { p.onApplyingChange?.(applying); }, [applying]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (exported && 'url' in exported) URL.revokeObjectURL(exported.url); }, [exported]);

  const doExport = async () => {
    try { const f = await p.port.exportBackup(exportPw); setExported({ url: URL.createObjectURL(new Blob([f], { type: 'application/json' })) }); }
    catch { setExported({ error: true }); }
  };
  const pick = () => { if (file) driver.send({ type: 'user', action: 'pick' }); };
  const rowAct = (key: string | undefined, action: ImportActionId, seen: { generation: number; stateHash: string } | undefined, confirm = false) => {
    // A whole-file "unreadable" row has no key, and ui/core's reenter-password looks the row up by key: close the review
    // and ask for the password again with ui/core's own inputs (reset, then pick once it is typed). Named in the report.
    if (key === undefined && action === 'reenter-password') { driver.send({ type: 'user', action: 'reset' }); setPw(''); pwInput.current?.focus(); return; }
    driver.send({ type: 'user', action, key, role, seen, confirm, reason: action === 'allow-rollback' ? reason : undefined });
  };
  const deviceSeen = (key?: string) => model.rows.find((r) => r.key !== undefined && r.key === key)?.device;

  return (
    <section className="cg-backup" data-state={view.state}>
      <div className="cg-backup-export">
        <label>{t(lang, 'label.backup-password')} <input type="password" data-field="export-password" value={exportPw} onChange={(e) => setExportPw(e.target.value)} /></label>
        <button type="button" data-action="export" onClick={doExport}>{t(lang, 'action.export')}</button>
        {exported && 'url' in exported ? (<p data-part="export-done">{t(lang, 'export-done')} <a href={exported.url} download={p.fileName ?? 'call-guard-backup.json'} data-action="download">{t(lang, 'action.download')}</a></p>) : null}
        {exported && 'error' in exported ? <p data-part="export-error">{t(lang, 'export-error')}</p> : null}
      </div>
      <div className="cg-backup-import">
        <p className="cg-backup-message" data-part="import-message" data-state={view.state}>{view.message}</p>
        {view.state === 'import-idle' || view.state === 'import-done' || view.state === 'import-error' ? (
          <div>
            <input type="file" data-field="backup-file" accept=".json,application/json" onChange={async (e) => { const f = e.target.files?.[0]; setFile(f ? await f.text() : undefined); }} />
            <label>{t(lang, 'label.backup-password')} <input ref={pwInput} type="password" data-field="import-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
            <button type="button" data-action="pick" disabled={!file} onClick={pick}>{t(lang, 'action.pick')}</button>
          </div>
        ) : null}
        {view.rows.length ? (
          <ul className="cg-backup-rows">
            {view.rows.map((r, i) => {
              const confirming = model.confirm && model.confirm.key === r.key ? model.confirm : undefined;
              return (
                <li key={r.key ?? `file-${i}`} data-verdict={r.verdict} data-screen={r.screen} data-call-state={r.callState}>
                  <p>{r.message}</p>
                  {view.state === 'import-review' ? r.actions.map((a) => (
                    <button key={a.id} type="button" data-action={a.id} onClick={() => rowAct(r.key, a.id as ImportActionId, deviceSeen(r.key))}>{a.label}</button>
                  )) : null}
                  {view.state === 'import-review' && role === 'operator' && r.actions.some((a) => a.id === 'allow-rollback') ? (
                    <label>{t(lang, 'label.rollback-reason')} <input data-field="rollback-reason" value={reason} onChange={(e) => setReason(e.target.value)} /></label>
                  ) : null}
                  {confirming ? (
                    <div className="cg-backup-confirm">
                      <p>{t(lang, 'operator.confirm')}</p>
                      <button type="button" data-action={`confirm-${confirming.action}`} onClick={() => rowAct(r.key, confirming.action, confirming.seen, true)}>{t(lang, 'action.confirm')}</button>
                    </div>
                  ) : null}
                  {r.choice ? <p data-part="choice">{'take' in r.choice ? t(lang, `action.take-${r.choice.take}`) : 'allowRollback' in r.choice ? t(lang, 'action.allow-rollback') : t(lang, 'action.allow-delete')}</p> : null}
                </li>
              );
            })}
          </ul>
        ) : null}
        {view.state === 'import-review' ? <button type="button" data-action="apply" onClick={() => driver.send({ type: 'user', action: 'apply' })}>{t(lang, 'action.apply')}</button> : null}
        {view.state === 'import-review' || view.state === 'import-done' || view.state === 'import-error' ? <button type="button" data-action="reset" onClick={() => driver.send({ type: 'user', action: 'reset' })}>{t(lang, 'action.reset')}</button> : null}
      </div>
    </section>
  );
}
