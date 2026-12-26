// call-guard/start: what can be known before the proof (INVARIANTS I173). Proving takes seconds to minutes, and only then would the wallet say
// that it has no DUST or is not connected. So with startCallGuard({ wallet: connectedApi }) the wallet is asked first, all at once, for half a
// second at most. It stops a request only for what the wallet itself says (of "no DUST" see zeroDust()); no answer, an error, a value of another shape: it goes on.
// Nothing of a stopped request exists: no journal entry, nothing proved, nothing asked in the wallet. Pressing again asks again.
//
// Names from the official connector (@midnightntwrk/dapp-connector-api 4.0 and 4.1, WalletConnectedAPI): getConnectionStatus(),
// getDustBalance(). Not asked: whether the proof server is up. The connector's proverServerUri is deprecated and may be missing, an app may prove
// somewhere else, and a page that cannot reach an address may be kept from it by the browser alone. The proof itself says so instead, before
// any wallet window opens ('network-down', its sentence names the proof server).
import { NotSentError } from '../src/browser.ts';
import { connectorError, walletSaid } from './wallet.ts';

/** What is asked of the ConnectedAPI of the DApp connector. Every method may be missing. */
export interface WalletToAsk {
  getConnectionStatus?(): Promise<unknown>;
  getDustBalance?(): Promise<unknown>;
  /** Where the wallet's node is: asked only when the wallet cannot say why a transaction was not taken (I253). */
  getConfiguration?(): Promise<unknown>;
}
export type PrecheckStop = 'disconnected' | 'lost' | 'removed' | 'locked' | 'network' | 'no-dust' | 'indexer';
/** The request was stopped before anything of it was made; `stop` says by what. */
export class PrecheckError extends NotSentError {
  readonly stop: PrecheckStop;
  constructor(stop: PrecheckStop, why: string) { super(`call-guard/start: ${why}; nothing was made or sent`); this.name = 'PrecheckError'; this.stop = stop; }
}
export const PRECHECK_MS = 500;

/**
 * "0 DUST" is the wallet's own word, but not for certain: what Lace says while a new or a restored wallet synchronises for the first time was
 * never measured, and a wallet that says 0 for good may still pay. So it stops a press, says both, and once it has been said for this long the
 * next press goes on: the wallet itself decides then, at its window.
 */
export const ZERO_MS = 30_000;
export function zeroDust(ms = ZERO_MS, now: () => number = () => performance.now()) {
  let since: number | undefined, let1 = false, wrong = false;
  return {
    /** The wallet says 0: does that stop this press? */
    stops(): boolean { if (wrong) return false; const t = now(); since ??= t; if (t - since < ms) return true; since = undefined; return !(let1 = true); },
    /** It says there is some. */
    some(): void { since = undefined; let1 = false; },
    /** A transaction of this page goes to the node, balanced by this wallet: after such a press its 0 is not asked about any more. */
    went(): void { if (let1) wrong = true; },
  };
}

const zero = (x: unknown) => (typeof x === 'bigint' || typeof x === 'number') && Number(x) === 0;
type Said = readonly [PrecheckStop, string] | null;
const SAID: Partial<Record<string, Said>> = { locked: ['locked', 'the wallet says it is locked'], lost: ['lost', 'the wallet has forgotten this page'], removed: ['removed', 'the wallet does not know this site any more'] };

export async function precheck(d: { wallet: WalletToAsk; networkId: string; indexerUri?: string; ms?: number; fetch?: typeof globalThis.fetch; dust?: Pick<ReturnType<typeof zeroDust>, 'stops' | 'some'> }): Promise<PrecheckError | null> {
  const { wallet } = d; let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<Said>((r) => { timer = setTimeout(() => r(null), d.ms ?? PRECHECK_MS); });
  /** One question: what it proves, or nothing. The connector's own "connection lost" is proof, whichever question it answers; and so is "Wallet is locked" (Lace 2.5.3 answers getDustBalance() so, at once and without a window). */
  const ask = (run: () => Promise<Said> | undefined): Promise<Said> => Promise.race([late, (async () => run())().then((x) => x ?? null, (e): Said => (connectorError(e)?.code === 'Disconnected' ? ['disconnected', 'the connection to the wallet was lost'] : SAID[walletSaid(e) as 'locked'] ?? null))]);
  try {
    const said = await Promise.all([
      ask(() => wallet.getConnectionStatus?.().then((x): Said => {
        const s = x as { status?: unknown; networkId?: unknown } | null | undefined;
        if (s?.status === 'disconnected') return ['disconnected', 'the wallet says it is disconnected'];
        return s?.status === 'connected' && typeof s.networkId === 'string' && s.networkId.trim() !== '' && s.networkId.trim().toLowerCase() !== d.networkId.trim().toLowerCase() ? ['network', `the wallet is on network ${s.networkId.slice(0, 40)}, this app on ${d.networkId}`] : null;
      })),
      // cap: what the DUST can grow to. With some, the balance grows by itself while the proof is made: 0 now is not 0 then
      ask(() => wallet.getDustBalance?.().then((x): Said => { const s = x as { balance?: unknown; cap?: unknown } | null | undefined; if (!s || !zero(s.balance) || !zero(s.cap)) { if (s && (Number(s.balance) > 0 || Number(s.cap) > 0)) d.dust?.some(); return null; } return d.dust?.stops() ?? true ? ['no-dust', 'the wallet says it has no DUST for the fee and nothing that makes any (now: one that still synchronises may say so too)'] : null; })),
      // the very address the guard reads first, from this very page: what fails here fails there
      ask(() => { const f = d.fetch ?? globalThis.fetch; return d.indexerUri === undefined ? undefined : f(d.indexerUri, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"query":"{ __typename }"}' }).then((): Said => null, (): Said => ['indexer', 'the indexer cannot be reached']); }),
    ]);
    const first = (['disconnected', 'lost', 'removed', 'locked', 'network', 'no-dust', 'indexer'] as const).map((s) => said.find((x) => x?.[0] === s)).find((x) => x);
    return first ? new PrecheckError(...first) : null;
  } finally { clearTimeout(timer); }
}
