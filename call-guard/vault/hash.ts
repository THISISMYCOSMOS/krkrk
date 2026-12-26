// 0.4: H(S) = 'absent' for null/undefined, stateHash(S) inside I26 (assertJournalable), 'opaque' outside it.
// 'opaque' values that came in by a way that cannot be refused are stored and counted like any other (V-I8); hashing, the journal, a backup and
// the second copy need I26, so the vault takes no new one where it can say no (V-I20).
import { stateHash, assertJournalable, JournalValueError } from '../src/browser.ts';

export const ABSENT = 'absent';
export const OPAQUE = 'opaque';

export function H(s: unknown): string {
  if (s === null || s === undefined) return ABSENT;
  return uncarried(s) ? OPAQUE : stateHash(s);
}
/** V-I20: why the journal, a backup and the second copy cannot hold this value, or null. The one place that says so: a codec that learns more changes it here. */
export function uncarried(s: unknown): JournalValueError | null {
  if (s === null || s === undefined) return null;
  try { assertJournalable(s, 'the private state'); return null; } catch (e) { if (e instanceof JournalValueError) return e; throw e; }
}

/** V-I24: a hash of a value outside I26 as the store reads it back (undefined inside it; up to 0.1.1 Map, Set, Date, NaN and others too, so they stay here: I235): each kind under a tag of its own. */
export function oddHash(s: unknown): string {
  const flat = (x: any): unknown => {
    if (x === undefined) return ['undefined']; if (typeof x === 'number') return ['n', Object.is(x, -0) ? '-0' : String(x)];
    if (x === null || typeof x !== 'object') return typeof x === 'function' || typeof x === 'symbol' ? [typeof x] : x;
    if (Array.isArray(x)) return ['a', Array.from(x, flat)]; if (x instanceof Map) return ['m', Array.from(x, ([k, v]) => [flat(k), flat(v)])]; if (x instanceof Set) return ['s', Array.from(x, flat)];
    if (x instanceof Date) return ['d', String(x.getTime())]; if (ArrayBuffer.isView(x)) return [x.constructor.name, new Uint8Array(x.buffer.slice(x.byteOffset, x.byteOffset + x.byteLength) as ArrayBuffer)];
    return [Object.prototype.toString.call(x), String(x) === '[object Object]' ? '' : String(x), Object.entries(x).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => [k, flat(v)])];
  };
  return stateHash(flat(s));
}

/** 0.10.1: SHA-256 (hex) of the sorted `key:lineage:generation:stateHash` lines, joined by '\n'. */
export async function digestOf(lines: string[]): Promise<string> {
  const text = [...lines].sort().join('\n');
  const d = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');
}
