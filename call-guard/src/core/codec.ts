// JSON that keeps bigint and Uint8Array (private states use both), and what else the official store gives back as it was. No Buffer import: works in
// Node and browsers alike, so a state hashes the same on both (a mismatch would turn every recovery into a 'conflict').
// Reads raw values with this[k]: midnight libraries patch BigInt.prototype.toJSON.
//
// I26, I235: only values this codec carries exactly are journaled or compared by hash (assertJournalable). Anything else
// (class instances, undefined inside a value, functions, ...) would encode to {} / null and be lost or confused
// silently, so the guard refuses it before anything is sent.
//
// Two forms of text (I235). Whatever versions before 0.2.0 could carry is written as they wrote it, letter for letter. A value with anything else in it
// (Map, Set, Date, other typed arrays, Buffer, URL, RegExp, NaN, an infinity, -0, a plain object whose only key is `$b` or `$u`) is written as
// `cg2:` and JSON in which an object with one key that begins with '$' is a tag, and a plain object of that look stands inside `$o`. The older
// versions cannot read that text: they say that the record is damaged and leave it, and never take `{ $m: ... }` of an app for a Map, nor the reverse.
import { NotSentError } from './errors.ts';
export const toHex = (u: Uint8Array) => Array.from(u, (b) => b.toString(16).padStart(2, '0')).join('');
export function fromHex(h: string): Uint8Array<ArrayBuffer> {
  if (h.length % 2 || /[^0-9a-fA-F]/.test(h)) throw new Error('codec: bad hex');
  const u = new Uint8Array(new ArrayBuffer(h.length / 2));
  for (let i = 0; i < u.length; i++) u[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16);
  return u;
}

type Bytes = Uint8Array & { constructor: { from(b: Uint8Array): Uint8Array; isBuffer?(x: unknown): boolean } };
type BufferClass = Bytes['constructor'] & { prototype: Uint8Array };
let BufferOf: BufferClass | undefined;
/** The Buffer of the official store, before the one of the page (./vault asks it: a store takes only its own back). */
export function useBuffer(like: unknown): void { const c = (like as Bytes | undefined)?.constructor; if (typeof c?.isBuffer === 'function' && c.isBuffer(like)) BufferOf = c as BufferClass; }
const isBuffer = (x: Uint8Array): boolean => { const p = Object.getPrototypeOf(x), c = p?.constructor; return p !== Uint8Array.prototype && typeof c?.isBuffer === 'function' && c.prototype === p && c.isBuffer(x) === true; };
/** The typed arrays the official store restores, but Uint8Array (`$u`). BigInt64Array and BigUint64Array are not among them. */
const VIEWS = new Map([Int8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array, Float32Array, Float64Array].map((c) => [c.prototype as object, c]));
const VIEW_OF = new Map([...VIEWS.values()].map((c) => [c.name, c]));
const odd = (x: number) => !Number.isFinite(x) || Object.is(x, -0), oddText = (x: number) => (Object.is(x, -0) ? '-0' : String(x));
/** By value, not by byte: the official store writes values, and gives every NaN back as the same one. */
const itemsOf = (x: object) => Array.from(x as ArrayLike<number>, oddText).join(',');
/** Only the second form carries this value itself (not what is in it). A value neither form carries: false, and it is written as ever; assertJournalable() has refused it where it matters. */
const isNew = (x: unknown): boolean => {
  if (typeof x === 'number') return odd(x);
  if (x === null || typeof x !== 'object' || Array.isArray(x)) return false;
  const p = Object.getPrototypeOf(x);
  if (p === Object.prototype || p === null) { const k = Object.keys(x); return k.length === 1 && (k[0] === '$b' || k[0] === '$u'); }
  return p === Map.prototype || p === Set.prototype || (p === Date.prototype && !Number.isNaN((x as Date).getTime())) || p === URL.prototype || p === RegExp.prototype || VIEWS.has(p) || (x instanceof Uint8Array && isBuffer(x));
};
const NEW = 'cg2:';

export function encode(value: unknown): string {
  let more = false;
  const text = JSON.stringify(value, function (this: Record<string, unknown>, k: string) {
    const x = this[k];
    if (typeof x === 'bigint') return { $b: x.toString() };
    if (isNew(x)) { more = true; return null; }
    if (x instanceof Uint8Array) return { $u: toHex(x) };
    return x;
  });
  return more ? `${NEW}${JSON.stringify(tagged(value))}` : text;
}
/** The second form, before it is text. */
function tagged(x: unknown): unknown {
  if (typeof x === 'bigint') return { $b: x.toString() };
  if (typeof x === 'number') return odd(x) ? { $n: oddText(x) } : x;
  if (x === null || typeof x !== 'object') return x;
  if (Array.isArray(x)) return x.map((v) => (v === undefined ? null : tagged(v)));
  if (x instanceof Uint8Array) return isBuffer(x) ? { $f: toHex(x) } : { $u: toHex(x) };
  if (isNew(x)) {
    if (x instanceof Map) return { $m: Array.from(x, ([k, v]) => [tagged(k), tagged(v)]) };
    if (x instanceof Set) return { $s: Array.from(x, tagged) };
    if (x instanceof Date) return { $d: x.getTime() };
    if (x instanceof URL) return { $l: x.href };
    if (x instanceof RegExp) return { $r: [x.source, x.flags] };
    if (ArrayBuffer.isView(x)) return { $t: [VIEWS.get(Object.getPrototypeOf(x))!.name, itemsOf(x)] };
  }
  const o = Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined).map(([k, v]) => [k, tagged(v)])), names = Object.keys(o);
  return names.length === 1 && names[0].startsWith('$') ? { $o: o } : o;
}
function untagged(x: unknown): unknown {
  if (x === null || typeof x !== 'object') return x;
  if (Array.isArray(x)) return x.map(untagged);
  const names = Object.keys(x), only = names.length === 1 && names[0].startsWith('$') ? names[0] : undefined, v = only === undefined ? undefined : (x as Record<string, any>)[only];
  const plain = (o: object) => Object.fromEntries(Object.entries(o).map(([k, y]) => [k, untagged(y)]));
  switch (only) {
    case undefined: return plain(x);
    case '$o': return plain(v);
    case '$b': return BigInt(v);
    case '$n': return Number(v);
    case '$u': return fromHex(v);
    case '$f': { const u = fromHex(v), c = BufferOf ?? (globalThis as { Buffer?: BufferClass }).Buffer; return c ? c.from(u) : u; }
    case '$m': return new Map(v.map(([k, y]: [unknown, unknown]) => [untagged(k), untagged(y)]));
    case '$s': return new Set(v.map(untagged));
    case '$d': return new Date(v);
    case '$l': return new URL(v);
    case '$r': return new RegExp(v[0], v[1]);
    case '$t': { const c = VIEW_OF.get(v[0]); if (c) return (c as typeof Float64Array).from(v[1] === '' ? [] : v[1].split(',').map(Number)); }
  }
  throw new Error('codec: written by a later version'); // (a tag this one does not know)
}
export function decode<T = unknown>(text: string): T {
  if (text.startsWith(NEW)) return untagged(JSON.parse(text.slice(NEW.length))) as T;
  return JSON.parse(text, (_k, x) => {
    if (x && typeof x === 'object' && typeof x.$b === 'string' && Object.keys(x).length === 1) return BigInt(x.$b);
    if (x && typeof x === 'object' && typeof x.$u === 'string' && Object.keys(x).length === 1) return fromHex(x.$u);
    return x;
  }) as T;
}

/**
 * A private state (or part of one) the journal cannot carry exactly (I26). `path` says where the first bad value sits.
 * V-I16: never an object's key names, which can be secrets themselves (a code or an address used as a key), only their
 * place: `state{#3}[0]` is the first item of the array under the object's third key (Object.keys(state)[2]).
 */
export class JournalValueError extends NotSentError { // I35: thrown before anything is journaled or sent
  path: string; kind: string;
  constructor(path: string, kind: string) {
    super(`call-guard: private state value at ${path} is ${kind}, which the journal cannot store exactly (I26; {#n} is the n-th key of that object, its name is left out because it may be secret). Allowed: null, boolean, string, number, bigint, Map, Set, Date, URL, RegExp, Uint8Array and the other typed arrays (not the two of bigints), Buffer, arrays and plain objects of these: what the official private state store gives back as it was, but undefined inside a value (leave the key out, or use null). Convert class instances to plain objects. Nothing was sent.`);
    this.name = 'JournalValueError'; this.path = path; this.kind = kind;
  }
}

const kindOf = (x: unknown): string => {
  if (x === undefined) return 'undefined';
  if (typeof x !== 'object') return `a ${typeof x}`;
  if (x instanceof Date && Number.isNaN(x.getTime())) return 'an invalid Date';
  const name = (Object.getPrototypeOf(x) as any)?.constructor?.name;
  return `a ${typeof name === 'string' && name ? name : 'non-plain object'}`;
};
const nth = (path: string, i: number) => `${path}{#${i + 1}}`;

/**
 * I26: throw JournalValueError unless decode(encode(value)) equals value and stateHash tells it apart from every other
 * allowed value. Allowed: null, boolean, string, number, bigint, Uint8Array and the other typed arrays the official store
 * restores, Buffer, Map, Set, a valid Date, URL, RegExp (I235; each exactly, no subclass and nothing hung on it), arrays without holes or extra
 * properties, plain objects (prototype Object.prototype or null) whose own properties are all enumerable string-keyed
 * data properties. Refused also: cycles, and undefined anywhere but at the top (the top level may be undefined or null:
 * "no private state yet"; inside, it cannot be told from a field of the journal's own that is not there).
 */
export function assertJournalable(value: unknown, path = 'state'): void {
  if (value === undefined) return;
  walk(value, path, new Set());
}
function walk(x: unknown, path: string, seen: Set<object>): void {
  if (x === null || typeof x === 'boolean' || typeof x === 'string' || typeof x === 'bigint' || typeof x === 'number') return;
  if (typeof x !== 'object') throw new JournalValueError(path, kindOf(x));
  const proto = Object.getPrototypeOf(x);
  if (ArrayBuffer.isView(x)) { if (proto === Uint8Array.prototype || VIEWS.has(proto) || (x instanceof Uint8Array && isBuffer(x))) return; throw new JournalValueError(path, kindOf(x)); }
  if (seen.has(x)) throw new JournalValueError(path, 'a cycle');
  seen.add(x);
  try {
    if (Array.isArray(x)) {
      if (proto !== Array.prototype) throw new JournalValueError(path, kindOf(x));
      const names = Object.getOwnPropertyNames(x);
      if (names.length !== x.length + 1 || Object.getOwnPropertySymbols(x).length) throw new JournalValueError(path, 'an array with holes or extra properties');
      for (let i = 0; i < x.length; i++) {
        const d = Object.getOwnPropertyDescriptor(x, i);
        if (!d || !('value' in d)) throw new JournalValueError(`${path}[${i}]`, 'a hole or an accessor');
        if (d.value === undefined) throw new JournalValueError(`${path}[${i}]`, 'undefined');
        walk(d.value, `${path}[${i}]`, seen);
      }
      return;
    }
    if (proto !== Object.prototype && proto !== null) {
      if (!isNew(x)) throw new JournalValueError(path, kindOf(x));
      if (Reflect.ownKeys(x).length !== (x instanceof RegExp ? 1 : 0) || (x instanceof RegExp && x.lastIndex !== 0)) throw new JournalValueError(path, `${kindOf(x)} with properties of its own`);
      if (x instanceof Map || x instanceof Set) { let i = 0; for (const y of x) { const at = nth(path, i++); for (const z of x instanceof Map ? (y as [unknown, unknown]) : [y]) walk(z, at, seen); } }
      return;
    }
    if (Object.getOwnPropertySymbols(x).length) throw new JournalValueError(path, 'an object with symbol keys');
    const names = Object.getOwnPropertyNames(x);
    for (let i = 0; i < names.length; i++) {
      const k = names[i], at = nth(path, i);
      const d = Object.getOwnPropertyDescriptor(x, k)!;
      if (!d.enumerable || !('value' in d)) throw new JournalValueError(at, 'a non-enumerable or accessor property');
      if (d.value === undefined) throw new JournalValueError(at, 'undefined (drop the key or use null)');
      walk(d.value, at, seen);
    }
  } finally { seen.delete(x); }
}

/**
 * Canonical text of an allowed value for hashing: like encode(), but object keys sorted (code-unit order), so two
 * stores that give the keys back in another order still hash the same (Fable recommendation 5). Not used for the
 * journal itself (its format is unchanged).
 * I235: what only the second form of text carries stands here in marks that are no JSON (`Map[...]`), so no value hashes as another one, and the text of
 * all the others is what it was. The order of a Map or a Set is part of it. A Buffer is its bytes: whoever has no Buffer goes on with a Uint8Array.
 */
export function canonical(x: unknown): string {
  if (x === null || x === undefined) return 'null';
  if (typeof x === 'bigint') return `{"$b":${JSON.stringify(x.toString())}}`;
  if (typeof x === 'number' && odd(x)) return `Number(${oddText(x)})`;
  if (x instanceof Uint8Array) return `{"$u":"${toHex(x)}"}`;
  if (Array.isArray(x)) return `[${x.map(canonical).join(',')}]`;
  if (typeof x === 'object' && isNew(x)) {
    if (x instanceof Map) return `Map[${Array.from(x, ([k, v]) => `[${canonical(k)},${canonical(v)}]`).join(',')}]`;
    if (x instanceof Set) return `Set[${Array.from(x, canonical).join(',')}]`;
    if (x instanceof Date) return `Date(${x.getTime()})`;
    if (x instanceof URL) return `URL(${JSON.stringify(x.href)})`;
    if (x instanceof RegExp) return `RegExp(${JSON.stringify([x.source, x.flags])})`;
    if (ArrayBuffer.isView(x)) return `${VIEWS.get(Object.getPrototypeOf(x))!.name}(${itemsOf(x)})`;
    const [[k, v]] = Object.entries(x); return `Object({${JSON.stringify(k)}:${canonical(v)}})`;
  }
  if (typeof x === 'object') return `{${Object.keys(x).sort().map((k) => `${JSON.stringify(k)}:${canonical((x as any)[k])}`).join(',')}}`;
  return JSON.stringify(x);
}
