// call-guard/start: which account the wallet has now (INVARIANTS I199).
//
// A page is opened with one account: its data, its journal and its backups are that account's. The wallet can be switched to another one at any time,
// and nothing tells the page (the DApp connector has no event for it). So the wallet is asked: before a request reads the state it is made from, in its
// turn at the wallet right before the balancing, and last of all right before the hand-over.
//   - Two are asked: providers.walletProvider.getCoinPublicKey(), and StartOptions.wallet.getShieldedAddresses() where there is one. Most apps ask the
//     wallet for its keys once and keep them: such a provider names the old account for ever, and only the wallet itself can tell.
//   - Another account: not sent, and the person reads which account is needed. The page stays the old account's: what is already on its way is settled
//     and stored there, whatever the wallet has now ('store' is never asked: the vault is bound to its account).
//   - No answer: a press goes on at its start (a wallet may be silent while a window of it is open), but nothing is balanced or handed over without one.
import { NotSentError, type ScopeWhen } from '../src/browser.ts';

export interface AccountToAsk { getShieldedAddresses?(): Promise<{ shieldedCoinPublicKey: string }> }
/** needed: what a person sees of the account this page is for, the beginning of its shielded address. */
export class AccountChangedError extends NotSentError {
  readonly needed: string;
  constructor(needed: string) { super(`call-guard/start: the wallet is on another account than the one this page was opened with (${needed}...); not sent`); this.name = 'AccountChangedError'; this.needed = needed; }
}
export class WalletSilentError extends NotSentError { constructor() { super('call-guard/start: the wallet did not say which account it has; not sent'); this.name = 'WalletSilentError'; } }

const FIVE = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'; // (bech32)
/** The 32 bytes of a coin public key, given as hex or bech32m (its checksum is not looked at: the wallet made it). */
function keyHex(k: string): string | undefined {
  const s = k.trim().toLowerCase().replace(/^0x/, ''); if (/^[0-9a-f]{64}$/.test(s)) return s;
  const five = [...s.slice(s.lastIndexOf('1') + 1, -6)].map((c) => FIVE.indexOf(c)); if (!s.includes('1') || five.includes(-1)) return undefined;
  let bits = 0, n = 0, out = ''; for (const v of five) { bits = ((bits << 5) | v) & 0xfff; n += 5; if (n >= 8) { n -= 8; out += ((bits >> n) & 0xff).toString(16).padStart(2, '0'); } }
  return out.length === 64 ? out : undefined;
}
/** Two coin public keys, hex or bech32m. undefined: not to be told. */
export function sameAccount(a: string, b: string): boolean | undefined { const x = keyHex(a), y = keyHex(b); return x === undefined || y === undefined ? undefined : x === y; }
/** A shielded address is the coin public key and then the encryption key (wallet-sdk-address-format): its beginning is known from the first alone. */
export function addressBegins(coinPublicKey: string, networkId: string): string {
  const hex = keyHex(coinPublicKey); if (hex === undefined) return coinPublicKey.slice(0, 16);
  const bits = BigInt(`0x${hex.slice(0, 10)}`); let out = ''; for (let i = 7; i >= 0; i--) out += FIVE[Number((bits >> BigInt(i * 5)) & 31n)];
  return `mn_shield-addr${networkId === 'mainnet' ? '' : `_${networkId}`}1${out}`;
}

/** What a press waits at its start for a wallet that does not answer, and what it waits before the balancing and the hand-over. */
export const FIRST_MS = 1_000, ANSWER_MS = 10_000;

/** Gives the account of this page when the wallet has it (GuardOptions.scopeNow); throws AccountChangedError, WalletSilentError, or a NotSentError with what the wallet threw. */
export function accountNow(d: { scope: string; networkId: string; provider: { getCoinPublicKey(): unknown }; wallet?: AccountToAsk | undefined; same?: (a: string, b: string) => boolean | undefined; ms?: number }): (when: ScopeWhen) => Promise<string> {
  const same = d.same ?? sameAccount, ms = d.ms ?? ANSWER_MS, other = () => new AccountChangedError(addressBegins(d.scope, d.networkId));
  let quiet = false;
  const ask = async (): Promise<void> => {
    const own = await d.provider.getCoinPublicKey(); if (own === undefined || own === null || String(own).trim() === '') throw new WalletSilentError();
    if (String(own) !== d.scope && same(String(own), d.scope) !== true) throw other();
    const now = (await d.wallet?.getShieldedAddresses?.())?.shieldedCoinPublicKey;
    if (typeof now === 'string' && same(now, d.scope) === false) throw other();
  };
  return async (when) => {
    const first = when === 'start'; if (when === 'store' || (first && quiet)) return d.scope; // (asked in this very press, and silent: it is not waited for twice)
    let timer: ReturnType<typeof setTimeout> | undefined;
    const answer = ask().finally(() => { quiet = false; });
    try { await Promise.race([answer, new Promise<never>((_, no) => { timer = setTimeout(() => { quiet = true; no(new WalletSilentError()); }, first ? Math.min(FIRST_MS, ms) : ms); })]); }
    catch (error) {
      if (error instanceof AccountChangedError) throw error;
      if (!first) throw error instanceof NotSentError ? error : new NotSentError(`call-guard/start: the wallet did not say which account it has (${String((error as Error | undefined)?.message ?? error).slice(0, 80)}); not sent`, { cause: error });
    } finally { clearTimeout(timer); }
    return d.scope;
  };
}
