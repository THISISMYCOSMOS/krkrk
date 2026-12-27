let said = false;
/** I262: once in a program. A guard made without scopeNow has nobody to ask which account is the current one; the app that follows the wallet has to hear that before it matters. */
export function sayNoScopeNow(opts: { scopeNow?: unknown } | undefined): void {
  if (said || !opts || opts.scopeNow !== undefined) return; said = true;
  const text = 'call-guard: createCallGuard was given no scopeNow, so it cannot notice that the wallet was changed to another account. If an account can be changed while this guard lives (a browser wallet), give scope (the account it is made for) and scopeNow: () => the current one; else a request is made with the private state of the account before. A program with one fixed account has nothing to do. startCallGuard does this by itself.';
  const emit = (globalThis as any).process?.emitWarning;
  if (typeof emit === 'function') emit.call((globalThis as any).process, text, { code: 'CALL_GUARD_NO_SCOPE_NOW' }); else console.warn(text);
}
