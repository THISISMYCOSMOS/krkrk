// call-guard/start: the wallet has forgotten this page (INVARIANTS I252).
//
// A browser stops the worker of an extension when it likes. Lace 2.5.3 then knows the page no more: once it is unlocked, everything but its status answers "No account is
// connected for this dApp. Please reconnect." for as long as the page lives. Measured on a devnet (test/lace/real/scenes.cjs worker and picked, 2026-12-27): connecting again takes a fifth of a
// second, and the object the app got at first works again: 7 of 7. No window opens when the wallet has one Midnight account (4 of 4); with two it asks which one (3 of 3), and
// the page then has the account that was picked, whichever it had before.
//   - Only for a press of a person, who looks at this page and expects the wallet: never by itself, never at a look of the watch.
//   - Once in a press. The app's own object has to work again: nothing is put in its place.
//   - Only where it is known which wallet it is: the page has one. With several, connecting would ask the wrong one: the person is told instead.
//   - Whoever connected again has asked nothing about the account: who calls this asks for it afterwards (account.ts).
/** What a person may take for the wallet's window. */
export const CONNECT_MS = 60_000;

interface Injected { rdns?: unknown; name?: unknown; connect?(networkId: string): Promise<unknown> }
/** The wallet of this page (window.midnight: one entry for each wallet, or two for the same one), or undefined where there is none or more than one. */
export function onlyWallet(all: unknown = (globalThis as { midnight?: unknown }).midnight): Injected | undefined {
  const found = all && typeof all === 'object' ? (Object.values(all) as (Injected | null | undefined)[]).filter((w): w is Injected => typeof w?.connect === 'function') : [];
  return new Set(found.map((w) => w.rdns ?? w.name ?? w)).size === 1 ? found[0] : undefined;
}
/**
 * again(): connects once more, while a press is on; true: the wallet says yes. Never throws. Two requests at once ask once.
 * press(): a person has pressed something; what it gives back says that this is over.
 */
export function connector(networkId: string, o: { wallet?: () => Injected | undefined; ms?: number } = {}): { again: () => Promise<boolean>; press: () => () => void } {
  let now: Promise<boolean> | undefined, on = 0;
  const connect = async (): Promise<boolean> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const wallet = (o.wallet ?? onlyWallet)(); if (!wallet) return false;
      return await Promise.race([Promise.resolve(wallet.connect!(networkId)).then(() => true), new Promise<false>((r) => { timer = setTimeout(() => r(false), o.ms ?? CONNECT_MS); })]);
    } catch { return false; } // (the person said no, or it is locked)
    finally { clearTimeout(timer); }
  };
  return {
    again: async () => { if (now) return now; if (!on) return false; try { return await (now = connect()); } finally { now = undefined; } },
    press: () => { let is = true; on++; return () => { if (is) { is = false; on--; } }; },
  };
}
