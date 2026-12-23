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
 * The operator's panel for one key (5.2.2). In sight: one sentence and at most one button, which loses nothing (`onBackup`:
 * make a backup first; 5.3 `deviceEmpty`: import one). Everything that can lose a value for good (resolve, discard) is
 * behind "자세히", says what is lost, and takes two steps. The panel keeps the `seen` it showed when the screen (state +
 * entry) appeared and sends exactly that with both steps, so a decision on a screen that changed underneath is refused by
 * the reducer (checking.stale) and by the guard (StaleDecisionError).
 */
export function DecisionDialog(p: { model: CallModel; lang?: Lang; act: (id: CallActionId, o?: ActOptions) => void; deviceEmpty?: boolean; onImportBackup?: () => void; onBackup?: () => void }) {
  const lang = p.lang ?? 'ko';
  const m = p.model;
  const view = callView(m, { role: 'operator', lang });
  const screen = `${m.key}|${m.state}|${m.reason ?? ''}|${m.entryId ?? ''}`;
  const [held, setHeld] = useState<{ screen: string; seen?: SeenView }>({ screen, seen: m.seen });
  useEffect(() => { if (held.screen !== screen) setHeld({ screen, seen: m.seen }); }, [screen]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!view.visible.operatorPanel) return null;
  const seen = held.screen === screen ? held.seen : m.seen;
  const ops = view.actions.filter((a) => a.operatorOnly);
  const canResolve = ops.some((a) => a.id === 'resolve'), canDiscard = ops.some((a) => a.id === 'discard');
  const confirm = m.confirm;
  const send = (action: 'resolve' | 'discard', choice: ResolveChoice | undefined, second: boolean) =>
    p.act(action, { key: m.key, role: 'operator', seen, choice, confirm: second, reason: action === 'discard' ? 'operator panel' : undefined });
  const what = !confirm ? '' : confirm.action === 'discard' ? 'action.discard' : typeof confirm.choice === 'object' ? 'action.resolve.set' : `action.resolve.${confirm.choice}`;
  // a double landing's key is not in a backup (portable leaves a slot with a refused call out): no backup button there
  const backup = canResolve && !p.deviceEmpty && m.reason !== 'double-landing' ? p.onBackup : undefined;
  const importFirst = p.deviceEmpty && !canDiscard && m.reason !== 'double-landing' ? p.onImportBackup : undefined;
  const say = importFirst && canResolve ? t(lang, 'operator.needs-decision.device-empty') : view.operatorMessage ?? view.message;
  return (
    <section className="cg-decision" role="group" aria-label={say} data-state={m.state} data-copy={view.copyKey}>
      {canDiscard ? null : <p className="cg-decision-message">{say}</p>}
      {importFirst ? <button type="button" data-action="import-backup" onClick={importFirst}>{t(lang, 'action.import-backup')}</button> : null}
      {backup ? <button type="button" data-action="backup-first" onClick={backup}>{t(lang, 'action.backup-first')}</button> : null}
      {canResolve || canDiscard ? (
        <details className="cg-more" data-part="more">
          <summary>{t(lang, 'action.more')}</summary>
          {view.confirming && confirm ? (
            <div className="cg-decision-confirm">
              <p data-part="confirm-what"><b>{t(lang, what)}</b></p>
              <p>{view.confirming.message}</p>
              <button type="button" data-action="cancel" onClick={() => p.act('cancel', { key: m.key, role: 'operator' })}>{view.confirming.cancelLabel}</button>
              {view.confirming.recommendLabel ? <button type="button" data-action="resolve-store-instead" onClick={() => send('resolve', 'store', false)}>{view.confirming.recommendLabel}</button> : null}
              <button type="button" data-action={`confirm-${confirm.action}`} onClick={() => send(confirm.action, confirm.choice, true)}>{t(lang, what)}</button>
            </div>
          ) : (
            <>
              {canResolve ? (['store', 'drop'] as const).map((c) => (
                <div key={c} className="cg-choice">
                  <p>{t(lang, `operator.choice.${c}`)}</p>
                  <button type="button" data-action={`resolve-${c}`} onClick={() => send('resolve', c, false)}>{t(lang, `action.resolve.${c}`)}</button>
                </div>
              )) : null}
              {canDiscard ? (
                <div className="cg-choice">
                  <p>{view.operatorMessage}</p>
                  <button type="button" data-action="discard" onClick={() => send('discard', undefined, false)}>{t(lang, 'action.discard')}</button>
                </div>
              ) : null}
            </>
          )}
          <p className="cg-decision-seen"><small><span data-part="seen-id">{seen?.id ? short(seen.id) : ''}</span>{seen?.storedHash !== undefined ? <> · <span data-part="seen-hash">{short(seen.storedHash)}</span></> : null}</small></p>
        </details>
      ) : null}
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
