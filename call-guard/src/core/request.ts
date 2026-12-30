// I50: which request a journal entry was, without the request itself. Pure; no node: or browser APIs.
// After a reload the guard must tell "the same request pressed again" from "another one" to not do one wish twice, and the
// arguments of a circuit can be private. So the entry carries a random key of its own and the SHA-256 keyed with it:
//   - never the arguments: not in the journal, an event, an error, a backup or the support bundle (an open call in a backup keeps
//     this fingerprint, sealed with it, so that the restored device knows the request again: I144);
//   - a new key per entry: two entries (or two devices) never show that their requests were equal;
//   - what it does not hide: whoever can open the entry can try guesses against it (a yes / no is guessed at once). The same
//     person reads the call's private state and its transaction there, and all of it is encrypted by the journal store.
import { addressOf, sha256hex } from './hash.ts';
import { toHex } from './codec.ts';

class NoText extends Error {}
/** How the text in the arguments is taken: as one Unicode form, or as it was given. */
type Form = (s: string) => string;
const NFC: Form = (s) => s.normalize('NFC'), NFD: Form = (s) => s.normalize('NFD'), GIVEN: Form = (s) => s, ASCII = /^[\0-\x7f]*$/;
/**
 * I540: a name the app gives one piece of work, in every way it may have been typed; the first is the one that counts from here on (NFC), the others are where a record from before that
 * can lie. One and the same text has two Unicode forms (typed on one keyboard, pasted from another place), and nobody can see which one it is.
 */
export const spellings = (s: string): string[] => (ASCII.test(s) ? [s] : [...new Set([NFC(s), s, NFD(s)])]);
/** I540: these two are one name. */
export const sameName = (a: string | undefined, b: string | undefined): boolean => a === b || (a !== undefined && b !== undefined && NFC(a) === NFC(b));
/** I572: a value (inside I26: plain) with every text in it, the names of its fields too, in NFC, as it was given and in NFD, as text() below takes them; one alone where they do not differ. For whoever has another hash of it. */
export function inForms<T>(x: T): T[] {
  let odd = false; const walk = (v: unknown, as: Form): unknown => {
    if (typeof v === 'string') { const s = as(v); if (s !== v) odd = true; return s; }
    if (typeof v !== 'object' || v === null || ArrayBuffer.isView(v)) return v;
    if (Array.isArray(v)) return v.map((y) => walk(y, as));
    const keys = Object.keys(v), one = new Set(keys.map(as)).size === keys.length ? as : GIVEN; return Object.fromEntries(keys.map((k) => { const n = one(k); if (n !== k) odd = true; return [n, walk((v as Record<string, unknown>)[k], as)]; }));
  };
  const c = walk(x, NFC) as T, d = walk(x, NFD) as T; return odd ? [c, x, d] : [x];
}
/** Arguments as text: equal exactly for equal values. Throws for what it cannot tell apart (a function, a class instance, a cycle). */
function text(x: unknown, seen: Set<object>, as: Form): string {
  switch (typeof x) {
    case 'undefined': return 'u';
    case 'boolean': return x ? 't' : 'f';
    case 'number': return `d${Object.is(x, -0) ? '-0' : String(x)}`;
    case 'bigint': return `i${x.toString()}`;
    case 'string': return `s${JSON.stringify(as(x))}`;
    case 'object': break;
    default: throw new NoText();
  }
  if (x === null) return 'n';
  if (ArrayBuffer.isView(x)) return `b${x instanceof Uint8Array ? '' : x.constructor.name}:${toHex(new Uint8Array(x.buffer, x.byteOffset, x.byteLength))}`; // a Buffer is a Uint8Array
  if (seen.has(x) || seen.size > 200) throw new NoText();
  seen.add(x);
  try {
    if (Array.isArray(x)) return `[${Array.from(x, (v) => text(v, seen, as)).join(',')}]`;
    // plain objects only: a class instance can hold its value out of sight (a wasm handle is a pointer that differs every time)
    const proto = Object.getPrototypeOf(x);
    if (proto !== null && Object.getPrototypeOf(proto) !== null) throw new NoText();
    const keys = Object.keys(x), one = new Set(keys.map(as)).size === keys.length ? as : GIVEN; // (two keys that are one text: they are two all the same)
    return `{${keys.map((k) => [one(k), k]).sort(([a], [b]) => (a < b ? -1 : 1)).map(([n, k]) => `${JSON.stringify(n)}:${text((x as Record<string, unknown>)[k], seen, as)}`).join(',')}}`;
  } finally { seen.delete(x); }
}

/**
 * I313: the arguments as they are at the press. The call is built, proved and journaled later, and an app may go on with its objects meanwhile: what
 * goes has to be what the journal names. Lists, plain objects and bytes are copied, and what a private state may hold beside them (Map, Set, Date, URL: I342); anything else stays what the app gave.
 */
export function asPressed<T>(x: T, seen = new Map<object, unknown>()): T {
  if (typeof x !== 'object' || x === null) return x;
  const had = seen.get(x); if (had !== undefined) return had as T;
  const keep = <C extends object>(c: C): C => { seen.set(x, c); return c; };
  if (ArrayBuffer.isView(x)) return (x instanceof Uint8Array ? keep(Uint8Array.prototype.slice.call(x)) : 'BYTES_PER_ELEMENT' in x ? keep((x as any).slice()) : x) as T; // (Buffer's own slice() is no copy)
  if (Reflect.ownKeys(x).length !== (Array.isArray(x) ? x.length + 1 : Object.keys(x).length)) return x; // (a hole, a symbol, a hidden property: what a copy would leave out in silence, and assertJournalable() refuses)
  if (Array.isArray(x)) { const c = keep([] as unknown[]); for (const v of Array.from(x)) c.push(asPressed(v, seen)); return c as T; }
  const proto = Object.getPrototypeOf(x);
  if (proto === Map.prototype) { const c = keep(new Map()); for (const [k, v] of x as unknown as Map<unknown, unknown>) c.set(asPressed(k, seen), asPressed(v, seen)); return c as T; }
  if (proto === Set.prototype) { const c = keep(new Set()); for (const v of x as unknown as Set<unknown>) c.add(asPressed(v, seen)); return c as T; }
  if (proto === Date.prototype) return keep(new Date((x as unknown as Date).getTime())) as T;
  if (proto === URL.prototype) return keep(new URL((x as unknown as URL).href)) as T;
  if (proto !== null && Object.getPrototypeOf(proto) !== null) return x;
  const c = keep(Object.create(proto)); for (const k of Object.keys(x)) c[k] = asPressed((x as Record<string, unknown>)[k], seen); return c;
}

/**
 * One request on a private state: its circuit, and the text of circuit and arguments (null: they cannot be told apart, or are not known). I540: with every text in it in NFC, so that the
 * same word typed in either Unicode form is one request. before: the text as an entry from before that has it (as it was given, or all in NFD). What the circuit gets is what the app gave.
 */
export interface Request { circuitId: string; text: string | null; before?: readonly string[]; /** I640: of a request with a name: its arguments. */ args?: string; /** I640: this press puts a value of its own into the private state (patchState). */ patched?: true }
/**
 * I230: requestId, the app's own name for the request, stands in the place of the arguments: an argument that is new at every press (a random
 * nonce, the time) would make every press another request. The '#' keeps a name apart from every list of arguments. Never journaled in clear, as they are not.
 */
export function requestOf(circuitId: string, args: unknown, requestId?: string, patches = false): Request {
  if (patches) return { ...requestOf(circuitId, args, requestId), patched: true };
  if (requestId !== undefined) { const its = Array.isArray(args) ? requestOf(circuitId, args).text : null; return { circuitId, text: `#${text([circuitId, requestId], new Set(), NFC)}`, ...(its === null ? {} : { args: its }) }; }
  if (args !== undefined && !Array.isArray(args)) return { circuitId, text: null };
  try {
    const of = (as: Form) => text([circuitId, ...(args ?? [])], new Set(), as), given = of(GIVEN); if (ASCII.test(given)) return { circuitId, text: given };
    const t = of(NFC), before = [...new Set([given, of(NFD)])].filter((x) => x !== t); return { circuitId, text: t, ...(before.length ? { before } : {}) };
  } catch { return { circuitId, text: null }; }
}
/** I230: why this is no name for a request, or null. */
export const badRequestId = (x: unknown): string | null => (x === undefined || (typeof x === 'string' && x.trim() !== '' && x.length <= 200) ? null : 'requestId must be a text of 1 to 200 characters, the same at every press of the same request');
/**
 * I56: what names the slot of a call without private state: account, contract, circuit and arguments (or requestId: I230). null arguments (they
 * cannot be told apart): one slot for the circuit. For JournalStore.tag(), never journaled or shown.
 */
export const slotText = (scope: string | undefined, contractAddress: string, r: Request, perRequest: boolean): string =>
  `call-guard request ${JSON.stringify([scope ?? null, addressOf(contractAddress).toLowerCase(), r.circuitId, perRequest ? r.text : null])}`;
const mac = (key: string, t: string) => sha256hex(`${key}${sha256hex(`${key}${t}`)}`);
/** JournalEntry.req for a new entry; undefined when there is no text. I640: a request with a name has a third part, the same of its arguments: they say nothing about which request it is, only whether what went is what was put in now. */
export function fingerprint(r: Request): string | undefined {
  if (r.text === null) return undefined;
  const key = toHex(globalThis.crypto.getRandomValues(new Uint8Array(32)));
  return `${key}.${mac(key, r.text)}${r.args === undefined ? '' : `.${mac(key, r.args)}`}`;
}
const FORM = /^([0-9a-f]{64})\.([0-9a-f]{64})(?:\.([0-9a-f]{64}))?$/;
export const isFingerprint = (x: unknown): x is string => typeof x === 'string' && FORM.test(x);
/** Was the entry this very request? undefined: the same circuit, but its arguments (or these) are not known. */
export function sameRequest(e: { circuitId?: string; req?: string }, r: Request): boolean | undefined {
  if (e.circuitId !== r.circuitId) return false;
  const m = FORM.exec(e.req ?? '');
  return !m || r.text === null ? undefined : [r.text, ...(r.before ?? [])].some((t) => mac(m[1], t) === m[2]);
}
/**
 * I640: this same request, pressed with other input than the entry was made with: whatever becomes of the entry, what was put in now was not sent. patched: a patchState of this press
 * counts as other input, for what it made at the first press is not known any more (whoever still has that compares it and says so). Arguments that cannot be compared: false.
 */
export function otherInput(e: { circuitId?: string; req?: string }, r: Request, patched = !!r.patched): boolean {
  const m = FORM.exec(e.req ?? ''); return sameRequest(e, r) === true && (patched || (m![3] !== undefined && r.args !== undefined && mac(m![1], r.args) !== m![3]));
}
