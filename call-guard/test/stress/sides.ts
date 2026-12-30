// For test/stress/story.ts: did two sides part? Read off what each of them holds and off the ledger; nothing of start/sides.ts, start/steps.ts or portable/relation.ts is asked. The
// definition is the one of docs/INVARIANTS.md I399: at one place (a private state, a key, a record of steps or of a payment) each of the two has something that the other one lacks,
// and it counts: a value, a request that landed or still can, a signing key, a step or a payment that is done. What no device can send any more is nothing that anybody has.
import { openBox } from '../../portable/index.ts';
import { keyring, readSigningKeys, readStates } from '../../portable/official.ts';
import { rawVault } from '../start.fixture.ts';
import { bare, here, nameOf, type Tab, type World } from './world.ts';
import type { Tx } from './chain.ts';

/** What one side has. states: "<address> <private state id>"; open: ids of the transactions its journal carries for that place. */
interface Side { states: Map<string, any>; open: Map<string, string[]>; /** Those of them that lead on from the state it has: one that was refused, and that another went past, does not (I414). */ leads: Map<string, string[]>; keys: Map<string, string> }
const MARGIN = 11 * 60_000;
const place = (e: any) => `${e.contractAddress.toLowerCase()} ${e.privateStateId ?? ''}`;
const opens = (l: readonly any[], of?: Map<string, string>) => { const out = new Map<string, string[]>(); for (const e of l) if (e.landed === undefined && e.txIds?.length && (!of || e.prevHash === undefined || e.prevHash === of.get(place(e)))) out.set(place(e), [...out.get(place(e)) ?? [], ...e.txIds]); return out; };

export async function deviceSide(tab: Tab): Promise<Side> {
  const was = tab.world.healed; tab.world.healed = true; try { return await here.run({ tab }, async () => {
    const v = rawVault(tab.s!.vault), out: Side = { states: new Map(), open: new Map(), leads: new Map(), keys: new Map() }, at = new Map<string, string>(), l = (await tab.s!.guard.pending()).entries;
    for (const e of (await tab.s!.vault.list()).entries) { const m = await tab.s!.vault.meta(e.contractAddress, e.privateStateId); if (m) at.set(place(e), m.stateHash); out.states.set(place(e), await v.forContract(e.contractAddress as any).get(e.privateStateId)); const k = await v.getSigningKey(e.contractAddress as any); if (k) out.keys.set(e.contractAddress.toLowerCase(), nameOf(k as any)); }
    out.open = opens(l); out.leads = opens(l, at); return out;
  }); } finally { tab.world.healed = was; }
}
/** null: none of these codes opens it. */
export async function backupSide(text: string, codes: string[]): Promise<Side | null> {
  const keys = keyring(); for (const code of codes) { let o: any; try { o = await openBox(text, code); } catch { continue; }
    const { payload: p, password } = o, l = [...p.journal, ...p.deployments ?? [], ...p.requests ?? []], at = new Map<string, string>(p.contracts.flatMap((c: any) => c.points.map((m: any) => [place({ contractAddress: c.contractAddress, privateStateId: m.privateStateId }), m.stateHash]))), out: Side = { states: new Map(), open: opens(l), leads: opens(l, at), keys: new Map() };
    for (const c of p.contracts) if (c.export) for (const [id, v] of (await readStates(c.export, password, keys))!) out.states.set(place({ contractAddress: c.contractAddress, privateStateId: id }), v);
    if (p.signingKeys) for (const [at, k] of (await readSigningKeys(p.signingKeys.export, password, keys))!) out.keys.set(at.toLowerCase(), nameOf(k as any));
    return out; }
  return null;
}

/** It landed, or a device can still have it land. One that its maker stopped before it went, and that nobody handed over, is over. */
const counts = (w: World, id: string): boolean => { const t = w.chain.txs.get(id) as Tx | undefined; if (!t) return false; w.chain.live(t); if (t.height !== undefined) return true; if (t.ttl + MARGIN < w.chain.now()) return false; return t.handed.length > 0 || (w.presses[t.press] as any)?.over === undefined; };
/** It landed, and that is in the state y: as often as the chain has the same thing (two devices can each have done it). */
const inState = (w: World, id: string, y: any): boolean => { const t = w.chain.txs.get(id)!; return t.status === 'SUCCESS' && t.labels.every((l) => w.chain.landed((z) => z.who === t.who && z.at === t.at && z.labels.includes(l)).length <= (y?.log ?? []).filter((m: string) => m === l).length); };
const labels = (w: World, id: string): string[] => w.chain.txs.get(id)?.labels ?? [];
/** Everything `a` has at this place that `b` lacks. */
function lacks(w: World, at: string, a: Side, b: Side): string[] {
  const x = a.states.get(at), y = b.states.get(at), out: string[] = [], own = at.split(' ')[1].startsWith('('), more = (l: string[], m: string[]) => { const left = [...m]; for (const v of l) { const i = left.indexOf(v); if (i < 0) out.push(v); else left.splice(i, 1); } };
  if (own) { // a record of the start path: what is done, and what is on its way
    if (x?.v === 1 && Array.isArray(x.done)) { const ids = [...y?.done ?? [], ...y?.going ?? []].flatMap((g: any) => [g.txId, ...g.txIds ?? []]); more(x.done.map((d: any) => `step ${d.step}`), (y?.done ?? []).map((d: any) => `step ${d.step}`)); for (const g of x.going) for (const t of g.txIds ?? []) if (counts(w, t) && !ids.includes(t)) out.push(`on its way: ${t.slice(0, 6)}`); }
    else if (x?.v === 1 && ('paymentId' in x || 'going' in x || 'done' in x)) { if (x.done !== undefined && y?.done !== x.done) out.push(`paid ${x.done.slice(0, 6)}`); for (const t of x.going?.txIds ?? []) if (counts(w, t) && y?.done !== t && !y?.going?.txIds?.includes(t)) out.push(`on its way: ${t.slice(0, 6)}`); }
    else if (x && JSON.stringify(x, big) !== JSON.stringify(y, big)) out.push('another note');
  } else if (x) {
    const next = b.leads.get(at) ?? [], /* I437: two of them landed on the one value b has, and it can take only one: that a has just one of the two is a side of its own */ two = next.some((t) => w.chain.txs.get(t)?.status === 'SUCCESS' && !inState(w, t, x)), held = two ? [] : next.filter((t) => inState(w, t, x)), after = [...y?.log ?? [], ...((x.note ?? '') === (y?.note ?? '') ? held : []).flatMap((t) => labels(w, t))]; /* (a call that was built before the app wrote its note leads to a state without it: L20) */ more(x.log ?? [], after); /* the same thing done by two transactions is in each of the two once, and it is two values (I414) */ for (const t of x.ids ?? []) if (!y?.ids?.includes(t) && !held.includes(t) && !out.length) out.push(`${labels(w, t)} by ${t.slice(0, 6)}`);
    if (x.amount && (x.log.includes(`patched(${bare(x.amount)})`) ? bare(x.amount) !== bare(y?.amount) && !after.includes(`patched(${bare(x.amount)})`) : x.amount !== y?.amount || `${x.log}` !== `${y.log}`) /* (put there for a request that did not go, I231: which of two histories it belongs to nobody can tell from the outside) */) out.push(`the value ${x.amount}`); if (x.note && x.note !== y?.note) out.push(x.note); if (x.secret !== y?.secret) out.push('a secret');
  }
  // I426: b has it as well, but wrote something else meanwhile, so what it did to the chain can never come into b's value by itself (L20), while it does into a's: that is one side's only
  const only = (t: string) => !own && w.chain.txs.get(t)?.status === 'SUCCESS' && !!a.leads.get(at)?.includes(t) && !b.leads.get(at)?.includes(t);
  for (const t of a.open.get(at) ?? []) if (counts(w, t) && (!b.open.get(at)?.includes(t) || only(t)) && !inState(w, t, y)) out.push(`open ${labels(w, t)} ${t.slice(0, 6)}`);
  return out;
}
const big = (_: string, v: unknown) => (typeof v === 'bigint' ? `${v}` : v);
/** Why the two are apart, place by place; none: they are not. */
export function apart(w: World, a: Side, b: Side): string[] {
  const out: string[] = []; for (const at of new Set([...a.states.keys(), ...a.open.keys()])) { const x = lacks(w, at, a, b), y = lacks(w, at, b, a); if (x.length && y.length) out.push(`${at.slice(0, 4)} ${at.split(' ')[1]}: ${x} / ${y}`); }
  for (const [at, k] of a.keys) if (b.keys.has(at) && b.keys.get(at) !== k) out.push(`${at.slice(0, 4)}: another key`); return out;
}
/**
 * I414: nothing is apart as far as the data shows, and yet the ledger has the same thing twice while each of the two has it once: each device did it by itself, and came to an equal value. The
 * product sees two requests and one value, and cannot know whether that is one too few: it asks. The place; undefined: there is no such reason.
 */
export function twiceAlike(w: World, a: Side, b: Side): string | undefined {
  for (const [at, x] of a.states) { const y = b.states.get(at), n = (s: any, l: string) => (s?.log ?? []).filter((m: string) => m === l).length, [addr, id] = at.split(' '); if (id.startsWith('(')) continue;
    for (const l of new Set<string>(x?.log ?? [])) if (n(y, l) && w.chain.landed((t) => t.at.toLowerCase() === addr && t.labels.includes(l)).length > Math.max(n(x, l), n(y, l))) return `${addr.slice(0, 4)}: ${l} is there twice, and each side has it once`; }
  return undefined;
}
/**
 * I420: a payment that is made here, while the backup says that another transaction for it is on its way: its maker was stopped before that one went, and only the maker knows. The product
 * cannot tell it from a second payment, and says so. The place; undefined: there is no such payment. I422: the same for a step that is done here, by another call than one that the backup has
 * under way: this device stopped that one itself, but whether the other device sent it since only that one knows.
 */
export function neverWent(w: World, a: Side, b: Side): string | undefined {
  const still = (t: string) => w.chain.txs.has(t) && !w.chain.txs.get(t)!.handed.length;
  for (const [at, x] of a.states) { const y = b.states.get(at); if (!at.includes(' (steps)') || !x?.done || !y?.done) continue;
    for (const [one, other] of [[x, y], [y, x]]) { const left = (other.going ?? []).flatMap((g: any) => g.txIds ?? []).filter((t: string) => !one.done.some((d: any) => d.txId === t)); if (one.done.length > other.done.length && left.length && left.every(still)) return `${at.slice(0, 4)}: a step that never went`; } }
  for (const [at, x] of a.states) { const y = b.states.get(at); if (!at.endsWith(' (payment)') || !x || !y) continue;
    for (const [one, other] of [[x, y], [y, x]]) if (one.done !== undefined && other.done === undefined && other.going?.txIds?.length && other.going.txIds.every((t: string) => t !== one.done && w.chain.txs.has(t) && !w.chain.txs.get(t)!.handed.length)) return `${at.slice(0, 4)}: a payment that never went`; }
  return undefined;
}
/**
 * I703: the backup carries a request that landed in part, on the value that this device went on from. What of it took effect the chain does not say (P26), so the product cannot know whether this device lacks
 * something, and asks. Only one that this device does not have in its own journal, and that did land in part. The place; undefined: there is no such request.
 */
export function inPart(w: World, a: Side, b: Side): string | undefined {
  for (const [at, ids] of b.leads) { if (at.split(' ')[1]?.startsWith('(') || !a.states.get(at)) continue; for (const t of ids) if (w.chain.txs.get(t)?.status === 'PARTIAL_SUCCESS' && !a.open.get(at)?.includes(t)) return `${at.slice(0, 4)}: ${labels(w, t)} landed in part`; }
  return undefined;
}
/**
 * I423: midnight-js makes a signing key of its own on a device that has none for a contract it joins. Whether another device has the right one it can only hear from a backup: here is one of `texts` that has it.
 * Without one a wrong key is nothing that the product did, or could know.
 */
export async function toldOfKey(texts: string[], codes: string[], at: string, key: string): Promise<boolean> { for (const t of texts) if ((await backupSide(t, codes))?.keys.get(at.toLowerCase()) === key) return true; return false; }
/** What was in the state of `was` and is nowhere now: not in the state, not in a request under way, not among what was put aside. */
export const gone = (w: World, was: Side, now: Side, aside: readonly any[]): string[] => [...was.states].flatMap(([at, x]) => { if (at.split(' ')[1].startsWith('(') || !x) return []; const has = (v: any) => (x.log ?? []).every((l: string) => v?.log?.includes(l)) && (!x.amount || v?.amount === x.amount || v?.log?.length > x.log.length) && (!x.note || v?.note === x.note);
  const y = now.states.get(at), led = (now.open.get(at) ?? []).flatMap((t) => labels(w, t)); return has(y) || has({ ...y, log: [...y?.log ?? [], ...led] }) || aside.some(has) ? [] : [`${at.slice(0, 4)}: ${x.log} ${x.amount} ${x.note}`]; });
