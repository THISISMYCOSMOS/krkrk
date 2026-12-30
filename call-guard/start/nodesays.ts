// call-guard/start: why the wallet could not hand a transaction over (INVARIANTS I253).
//
// Lace 2.5.3 drops what the node answered: a transaction the node refuses and a connection that broke both come back as "Transaction submission failed" (test/lace/real/shapes.json).
// From these words nothing follows, and only the chain could tell, after the TTL: 12 minutes. But the node itself can be asked what it thinks of these very bytes: its runtime checks
// a transaction without taking it (state_call, TaggedTransactionQueue_validate_transaction: what its pool calls for each one that comes in). Nothing is sent by this, and
// the wallet names its node (getConfiguration().substrateNodeUri). The devnet answers in 5 ms.
//
// What counts is an explicit "Invalid: Custom error n" alone, and then the request is what it is when the app talks to the node itself: refused by the node (I110), kept, asked about on
// the chain before anything new goes. Whatever else comes back changes nothing: no answer, "valid" (it may be on its way), 244 (it is on the chain), any other shape. And
//   - the node must have the newest block that the indexer shows: one that is behind does not know what the transaction was made from;
//   - one block for all of it, by its hash: a node behind the same address that does not have it says so;
//   - a question to which the answer is known goes with it: a transaction that is none must get another error than ours. Otherwise the node does not read what is asked as this package
//     writes it (a newer runtime), and its answer is about something else.
import { isNodeRejection, wasNotSent } from '../src/browser.ts';
import { connectorError, walletSaid } from './wallet.ts';

/** What a press waits for this at most, all together. */
export const NODE_MS = 5_000;
/** It is in a block already (IntentAlreadyExists). */
const THERE = 244;

const hexOf = (b: Uint8Array) => { let s = ''; for (const x of b) s += x.toString(16).padStart(2, '0'); return s; };
/** SCALE: a length. */
const compact = (n: number) => { const [v, bytes] = n < 64 ? [n * 4, 1] : n < 16_384 ? [n * 4 + 1, 2] : [n * 4 + 2, 4]; let s = ''; for (let i = 0, x = v; i < bytes; i++, x = Math.floor(x / 256)) s += (x % 256).toString(16).padStart(2, '0'); return s; };
/** The unsigned extrinsic midnight.send_mn_transaction(tx), as the wallet SDK builds it (runtime 2001100): version 4, pallet 5, call 0. */
export const extrinsic = (tx: string): string => { const inner = `040500${compact(tx.length / 2)}${tx}`; return compact(inner.length / 2) + inner; };

/** The number of the node's refusal of these bytes (hex or bytes). undefined: it does not refuse them for certain. Never throws. */
export async function nodeRefuses(d: { uri: unknown; tx: unknown; /** The newest block the indexer shows. */ height: () => Promise<number | undefined>; fetch?: typeof globalThis.fetch; ms?: number }): Promise<number | undefined> {
  const tx = d.tx instanceof Uint8Array ? hexOf(d.tx) : typeof d.tx === 'string' ? d.tx.toLowerCase().replace(/^0x/, '') : ''; if (typeof d.uri !== 'string' || !/^(ws|http)s?:\/\//i.test(d.uri) || !/^(?:[0-9a-f]{2})+$/.test(tx)) return undefined;
  const uri = d.uri.replace(/^ws/i, 'http'), ask = d.fetch ?? globalThis.fetch, stop = new AbortController(); let timer: ReturnType<typeof setTimeout> | undefined;
  const rpc = async (method: string, ...params: unknown[]): Promise<any> => { const r = await ask(uri, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: stop.signal }), j: any = await r.json(); if (j?.result === undefined || j.result === null) throw new Error('no answer'); return j.result; };
  const late = new Promise<undefined>((r) => { timer = setTimeout(() => r(undefined), d.ms ?? NODE_MS); });
  const look = async (): Promise<number | undefined> => {
    const [height, at] = await Promise.all([d.height(), rpc('chain_getBlockHash')]); if (height === undefined || !/^0x[0-9a-f]{64}$/.test(at)) return undefined;
    // 02: it comes from outside; behind the transaction the block it is checked on
    const check = async (x: string) => /^0x010007([0-9a-f]{2})$/.exec(await rpc('state_call', 'TaggedTransactionQueue_validate_transaction', `0x02${extrinsic(x)}${at.slice(2)}`, at))?.[1];
    const [head, ours, none] = await Promise.all([rpc('chain_getHeader', at), check(tx), check('00')]);
    return Number(head.number) >= height && ours !== undefined && none !== undefined && ours !== none && parseInt(ours, 16) !== THERE ? parseInt(ours, 16) : undefined;
  };
  try { return await Promise.race([look().catch(() => undefined), late]); } finally { clearTimeout(timer); stop.abort(); }
}
/** The error of a hand-over that the node refuses, in the node's own words, so that every reader knows it (isNodeRejection). */
export const nodeRefused = (n: number, cause: unknown): Error => Object.assign(new Error(`1010: Invalid Transaction: Custom error: ${n}`, { cause }), { name: 'NodeRefusedError', code: 1010 });

/** send hands the bytes over, tx gives them. */
export type HandOver = <T>(send: () => Promise<T>, tx: () => unknown) => Promise<T>;
/**
 * Every hand-over of a page goes through this. A wallet that has forgotten the page is connected again, asked which account it has now (another one may have been
 * picked in that window: then it throws, and nothing is handed over, I285), and gets the same bytes once more (I252): they can land once only. One that does not say why it failed: its node is asked. What the wallet did say ("no", locked, not allowed) and what the node said through it stand as they are.
 */
export function handsOver(d: { wallet?: { getConfiguration?(): Promise<unknown> } | undefined; connect: () => Promise<boolean>; account: () => Promise<unknown>; height: () => Promise<number | undefined> }): HandOver {
  const why = async (e: unknown, tx: () => unknown): Promise<never> => {
    if (typeof d.wallet?.getConfiguration !== 'function' || isNodeRejection(e) || wasNotSent(e) || /^(Permission)?Rejected$/.test(connectorError(e)?.code ?? '')) throw e;
    let timer: ReturnType<typeof setTimeout> | undefined; const end = performance.now() + NODE_MS, late = new Promise<undefined>((r) => { timer = setTimeout(() => r(undefined), NODE_MS); });
    const n = await (async () => { const conf: any = await Promise.race([d.wallet!.getConfiguration!(), late]); return nodeRefuses({ uri: conf?.substrateNodeUri, tx: tx(), height: d.height, ms: Math.max(0, end - performance.now()) /* (I504: what the wallet took is part of it) */ }); })().catch(() => undefined).finally(() => clearTimeout(timer));
    throw n === undefined ? e : nodeRefused(n, e);
  };
  return async (send, tx) => {
    try { return await send(); } catch (e) { if (walletSaid(e) !== 'lost' || !await d.connect()) return why(e, tx); }
    await d.account(); return send().catch((x) => why(x, tx));
  };
}
