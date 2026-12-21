// Three of the four components (the fourth, BackupPanel, is in its own file): the status banner, the operator's
// decision dialog (it holds the `seen` it showed, I32 / CONTRACTS 0.10) and the close warning (5.1.1: only while a
// call is submitting / waiting). Plain markup, no styling of their own: class names and data-* attributes only.
import { useEffect, useState } from 'react';
import { callView, closeWarning, type CallActionId, type CallModel, type CallView, type Lang, type ResolveChoice, type SeenView } from '../core/index.ts';
import type { ActOptions } from './useCallGuard.ts';
import { t } from './copy.ts';

/** What the person sees about one call, with the actions a user may take (never an operator-only action). */
export function StatusBanner(p: { view: CallView; onAction: (id: CallActionId) => void; label?: string }) {
  const v = p.view;
  return (
    <div className="cg-status" role="status" aria-live="polite" data-state={v.state} data-copy={v.copyKey} aria-busy={v.visible.spinner || undefined}>
      {p.label ? <div className="cg-status-label">{p.label}</div> : null}
      <p className="cg-status-message">{v.message}</p>
      {v.countdown ? <p className="cg-status-countdown" data-part="countdown">{v.countdown}</p> : null}
      {v.feeNote ? <p className="cg-status-note" data-part="fee-note">{v.feeNote}</p> : null}
      {v.actions.filter((a) => !a.operatorOnly).map((a) => (
        <button key={a.id} type="button" data-action={a.id} onClick={() => p.onAction(a.id)}>{a.label}</button>
      ))}
    </div>
  );
}

const short = (h?: string) => (h ? h.slice(0, 12) : '—');

/**
 * The operator's panel for one key (5.2.2): two-step, irreversible actions only here. It keeps the `seen` it showed
 * when the screen (state + entry) appeared and sends exactly that with both steps, so a decision on a screen that
 * changed underneath is refused by the reducer (checking.stale) and by the guard (StaleDecisionError).
 * 5.3: `deviceEmpty` (the vault has no state for this key) puts "백업 가져오기" before resolve.
 */
export function DecisionDialog(p: { model: CallModel; lang?: Lang; act: (id: CallActionId, o?: ActOptions) => void; deviceEmpty?: boolean; onImportBackup?: () => void }) {
  const lang = p.lang ?? 'ko';
  const m = p.model;
  const view = callView(m, { role: 'operator', lang });
  const screen = `${m.key}|${m.state}|${m.reason ?? ''}|${m.entryId ?? ''}`;
  const [held, setHeld] = useState<{ screen: string; seen?: SeenView }>({ screen, seen: m.seen });
  useEffect(() => { if (held.screen !== screen) setHeld({ screen, seen: m.seen }); }, [screen]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!view.visible.operatorPanel) return null;
  const seen = held.screen === screen ? held.seen : m.seen;
  const ops = view.actions.filter((a) => a.operatorOnly);
  const confirm = m.confirm;
  const send = (action: 'resolve' | 'discard', choice: ResolveChoice | undefined, second: boolean) =>
    p.act(action, { key: m.key, role: 'operator', seen, choice, confirm: second, reason: action === 'discard' ? 'operator panel' : undefined });
  return (
    <section className="cg-decision" role="dialog" aria-label={view.operatorMessage ?? view.message} data-state={m.state} data-copy={view.copyKey}>
      <p className="cg-decision-message">{view.operatorMessage ?? view.message}</p>
      <dl className="cg-decision-seen">
        <dt>id</dt><dd data-part="seen-id">{short(seen?.id)}</dd>
        {seen?.storedHash !== undefined ? (<><dt>stored</dt><dd data-part="seen-hash">{short(seen.storedHash)}</dd></>) : null}
      </dl>
      {p.deviceEmpty && p.onImportBackup ? <button type="button" data-action="import-backup" onClick={p.onImportBackup}>{t(lang, 'action.import-backup')}</button> : null}
      {view.confirming && confirm ? (
        <div className="cg-decision-confirm">
          <p>{view.confirming.message}</p>
          {view.confirming.landed ? <button type="button" data-action="resolve-store-instead" onClick={() => send('resolve', 'store', false)}>{view.confirming.recommendLabel}</button> : null}
          <p data-part="confirm-what">{confirm.action === 'resolve' ? t(lang, `action.resolve.${typeof confirm.choice === 'object' ? 'set' : confirm.choice}`) : t(lang, 'action.discard')}</p>
          <button type="button" data-action={`confirm-${confirm.action}`} onClick={() => send(confirm.action, confirm.choice, true)}>{t(lang, 'action.confirm')}</button>
          <button type="button" data-action="cancel" onClick={() => p.act('cancel', { key: m.key, role: 'operator' })}>{view.confirming.cancelLabel}</button>
        </div>
      ) : null}
      {ops.map((a) => a.id === 'resolve'
        ? (['store', 'drop'] as const).map((c) => (
          <button key={`resolve-${c}`} type="button" data-action={`resolve-${c}`} onClick={() => send('resolve', c, false)}>{t(lang, `action.resolve.${c}`)}</button>
        ))
        : a.id === 'discard'
          ? <button key="discard" type="button" data-action="discard" onClick={() => send('discard', undefined, false)}>{a.label}</button>
          : null)}
    </section>
  );
}

/**
 * 5.1.1: the browser asks before closing only while a call is submitting / waiting (or the app says a deploy runs).
 * Returns the copy key in force (undefined = no warning).
 */
export function useCloseWarning(models: readonly CallModel[], o: { deploying?: boolean; lang?: Lang } = {}): string | undefined {
  const key = closeWarning(models, { deploying: o.deploying });
  const message = key ? t(o.lang ?? 'ko', key) : undefined;
  useEffect(() => {
    if (!message) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = message; return message; };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [message]);
  return key;
}
