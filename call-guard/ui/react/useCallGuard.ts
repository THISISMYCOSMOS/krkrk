// useCallGuard: ui/core's call-state reducer (stepCall) + selectors (callView) as a React hook, over a running
// call-guard. The hook holds no rules of its own: what a screen shows and allows comes from ui/core.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { callView, type CallActionId, type CallModel, type CallView, type Lang, type ResolveChoice, type Role, type SeenView } from '../core/index.ts';
import { createCallDriver, type DriverOptions } from './driver.ts';

export interface UseCallGuardOptions extends DriverOptions {
  lang?: Lang;
  /** 5.2: true while a backup is being written (the import panel's import-applying): call buttons go away. */
  importBlocking?: boolean;
}
export interface ActOptions { role?: Role; seen?: SeenView; choice?: ResolveChoice; confirm?: boolean; reason?: string; key?: string }
export interface CallGuardScreen {
  /** This call's model (the screen's own key). */
  model: CallModel;
  /** The user's view of it (operator actions are not in it: see DecisionDialog). */
  view: CallView;
  /** Every key on screen: the own key first, then keys a reconcile() reported for this device (e.g. foreign). */
  models: readonly CallModel[];
  /** A user / operator action on a key (default the own key). The reducer refuses anything its table does not allow. */
  act(action: CallActionId, o?: ActOptions): void;
}

/**
 * Deps: a new guard / key / call (an account switch, a password entered again) starts a new driver; the old one stops.
 * Pass stable callbacks or accept that a change of them restarts nothing (they are read through the latest options).
 */
export function useCallGuard(o: UseCallGuardOptions): CallGuardScreen {
  const [latest] = useState(() => ({ o }));
  latest.o = o;
  const driver = useMemo(() => createCallDriver({
    guard: o.guard, key: o.key, call: () => latest.o.call(), events: o.events, watch: o.watch, now: o.now,
    onAskPassword: (k) => latest.o.onAskPassword?.(k), onSwitchAccount: (k) => latest.o.onSwitchAccount?.(k), onDoctorBundle: (k) => latest.o.onDoctorBundle?.(k),
  }), [o.guard, o.key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { driver.start(); return () => driver.stop(); }, [driver]);
  const models = useSyncExternalStore(driver.subscribe, driver.models, driver.models);
  const model = models[0];
  const blocking = !!o.importBlocking;
  useEffect(() => { driver.send({ type: 'importApplying', on: blocking }); }, [driver, blocking]);
  // the countdown is display only (0.8): a 1 s tick while a screen shows one
  const ticking = models.some((m) => callView(m).countdown !== undefined);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!ticking) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [ticking]);
  const view = callView(model, { lang: o.lang, nowMs: now });
  return {
    model, view, models,
    act: (action, a = {}) => driver.send({ type: 'user', action, role: a.role, seen: a.seen, choice: a.choice, confirm: a.confirm, reason: a.reason }, a.key),
  };
}
