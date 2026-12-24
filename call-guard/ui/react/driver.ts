// The glue between ui/core's pure reducer (stepCall) and a running call-guard: feeds guard events, reconcile() /
// watch() results and callTx / resolve / discard outcomes into stepCall, and runs the effects stepCall returns.
// Framework-free (no React, no DOM): useCallGuard (React) and the React-less page (playground/vanilla.ts) share it,
// so there is one copy of this logic. Every decision stays in ui/core: this file only moves inputs and effects.
import {
  stepCall, initialCall, type CallEffect, type CallInput, type CallModel, type GuardEvent, type ResolveChoice, type SettleResult,
} from '../core/index.ts';

/** The part of a call-guard instance (createCallGuard) the screen needs. */
export interface GuardPort {
  reconcile(): Promise<readonly SettleResult[]>;
  resolve(key: string, action: ResolveChoice, seen: { id: string; storedHash: string }, opts?: { allowLanded?: true }): Promise<unknown>;
  discard(key: string, opts: { id?: string; reason?: string }): Promise<unknown>;
  /** Clears the marker of a refused call that landed, once the person confirmed it (ACCEPTANCE-RC3 #1). */
  acknowledge?(key: string, seen: { id: string }): Promise<unknown>;
  watch?(o: { onChange?: (results: SettleResult[]) => void; onError?: (err: unknown) => void; minMs?: number; maxMs?: number; offlineMs?: number }): { stop(): void; check?(): Promise<readonly SettleResult[]> };
}
export type Subscribe = (listener: (e: GuardEvent) => void) => () => void;

/** guard events -> any number of screens. Pass `emit` as createCallGuard's onEvent and `subscribe` to the driver. */
export function createGuardEvents(): { emit: (e: GuardEvent) => void; subscribe: Subscribe } {
  const ls = new Set<(e: GuardEvent) => void>();
  return {
    emit: (e) => { for (const l of [...ls]) { try { l(e); } catch { /* a screen's listener never breaks the guard */ } } },
    subscribe: (l) => { ls.add(l); return () => { ls.delete(l); }; },
  };
}

const ASKED_AGAIN: readonly CallModel['state'][] = ['pending', 'offline', 'busy'];

export interface DriverOptions {
  guard: GuardPort;
  /** The call's journal key: keyOf(contractAddress.toLowerCase(), privateStateId, scope). */
  key: string;
  /** Runs this screen's call (guard.callTx(...)); its value / throw goes back into the reducer. */
  call: () => Promise<unknown>;
  events?: Subscribe;
  /** guard.watch() options; false = no watch (then pending / busy screens only move on events or "다시 확인"). */
  watch?: false | { minMs?: number; maxMs?: number; offlineMs?: number };
  onAskPassword?: (key: string) => void;
  onSwitchAccount?: (key: string) => void;
  onDoctorBundle?: (key: string) => void;
  /** Device clock for the countdown (display only). */
  now?: () => number;
}

export interface CallDriver {
  /** This screen's own key first, then other keys a reconcile() reported (e.g. another account's entry: foreign). */
  models(): readonly CallModel[];
  main(): CallModel;
  /** One input to one key's model (default: the screen's own key). */
  send(input: CallInput, key?: string): void;
  start(): void;
  stop(): void;
  /** Called after every model change. */
  subscribe(fn: () => void): () => void;
}

export function createCallDriver(o: DriverOptions): CallDriver {
  const now = o.now ?? (() => Date.now());
  let map = new Map<string, CallModel>([[o.key, initialCall(o.key)]]);
  let list: readonly CallModel[] = [map.get(o.key)!];
  const subs = new Set<() => void>();
  let stopped = false;
  const unsubs: (() => void)[] = [];
  /** Confirmed calls being cleared, by key: the next call of that key waits for it, else the two meet in the guard and it is refused. */
  const clearing = new Map<string, Promise<unknown>>();
  let watching: { check?(): Promise<readonly SettleResult[]> } | undefined;

  const publish = () => {
    // Other keys are shown only while they have something to say (idle = nothing left in the journal for them).
    for (const [k, m] of map) if (k !== o.key && m.state === 'idle') map.delete(k);
    list = [...map.values()];
    for (const f of [...subs]) f();
  };
  function feed(key: string, input: CallInput) {
    if (stopped) return;
    const m = map.get(key) ?? initialCall(key);
    const r = stepCall(m, input);
    if (r.model !== m || !map.has(key)) { map = new Map(map); map.set(key, r.model); publish(); }
    // A screen that waits for the guard to ask again (pending / offline / busy) reached from an event or an effect
    // outcome, not from a watch pass (e.g. portable's import ran reconcile(), or callTx threw CallNotStoredError):
    // have the watch look now, which also schedules its next ask.
    if (input.type !== 'reconciled' && r.model.state !== m.state && ASKED_AGAIN.includes(r.model.state)) void watching?.check?.().then(reconciled, () => {});
    for (const e of r.effects) run(e);
  }
  function feedAll(input: CallInput) {
    for (const k of [...map.keys()]) feed(k, input);
  }
  function reconciled(results: readonly SettleResult[]) {
    const input: CallInput = { type: 'reconciled', results, at: now() };
    for (const r of results) if (!map.has(r.key)) map.set(r.key, initialCall(r.key));
    feedAll(input);
  }
  function runReconcile() {
    // Through the watch when there is one: its pass also schedules the next ask (a busy / pending screen asked from
    // here, e.g. after PendingCallError, is then asked again by the watch, not left waiting for an event).
    (watching?.check ? watching.check() : o.guard.reconcile()).then(reconciled, (err) => {
      // Only an InvariantError stops the screen (halted); anything else (the journal could not list) is asked again
      // by watch(): never "not sent", never a retry.
      if ((err as { name?: string })?.name === 'InvariantError') feed(o.key, { type: 'decisionFailed', error: err, at: now() });
    });
  }
  function run(e: CallEffect) {
    switch (e.kind) {
      case 'callTx':
        (clearing.get(e.key) ?? Promise.resolve()).then(() => o.call()).then((value) => feed(e.key, { type: 'callSettled', value, at: now() }), (error) => feed(e.key, { type: 'callFailed', error, at: now() }));
        return;
      case 'reconcile': runReconcile(); return;
      case 'resolve':
        (e.allowLanded ? o.guard.resolve(e.key, e.action, e.seen, { allowLanded: true }) : o.guard.resolve(e.key, e.action, e.seen)).then(runReconcile, (error) => feed(e.key, { type: 'decisionFailed', error, at: now() }));
        return;
      case 'discard':
        o.guard.discard(e.key, e.opts).then(runReconcile, (error) => feed(e.key, { type: 'decisionFailed', error, at: now() }));
        return;
      case 'acknowledge':
        // a failure (another tab holds it) leaves the marker: the next press is stopped by it once, never sent twice
        if (o.guard.acknowledge) {
          const p: Promise<unknown> = o.guard.acknowledge(e.key, { id: e.id }).catch(() => {}).finally(() => { if (clearing.get(e.key) === p) clearing.delete(e.key); });
          clearing.set(e.key, p);
        }
        return;
      case 'askPassword': o.onAskPassword?.(e.key); return;
      case 'switchAccount': o.onSwitchAccount?.(e.key); return;
      case 'doctorBundle': o.onDoctorBundle?.(e.key); return;
    }
  }

  return {
    models: () => list,
    main: () => map.get(o.key)!,
    send: (input, key = o.key) => feed(key, input),
    start() {
      if (o.events) unsubs.push(o.events((event) => feedAll({ type: 'event', event, at: now() })));
      feed(o.key, { type: 'start', at: now() });
      if (o.watch !== false && o.guard.watch) {
        const w = o.guard.watch({ ...(o.watch ?? {}), onChange: (results) => reconciled(results) });
        watching = w;
        unsubs.push(() => w.stop());
      }
    },
    stop() { stopped = true; for (const u of unsubs.splice(0)) u(); },
    subscribe(fn) { subs.add(fn); return () => { subs.delete(fn); }; },
  };
}
