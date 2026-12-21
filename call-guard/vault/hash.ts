// 0.4: H(S) = 'absent' for null/undefined, stateHash(S) inside I26 (assertJournalable), 'opaque' outside it.
// 'opaque' values are stored and counted like any other (V-I8); only hashing, backup and judgement need I26.
import { stateHash, assertJournalable, JournalValueError } from '../src/browser.ts';

export const ABSENT = 'absent';
export const OPAQUE = 'opaque';

export function H(s: unknown): string {
  if (s === null || s === undefined) return ABSENT;
  try { assertJournalable(s); } catch (e) { if (e instanceof JournalValueError) return OPAQUE; throw e; }
  return stateHash(s);
}

/** 0.10.1: SHA-256 (hex) of the sorted `key:lineage:generation:stateHash` lines, joined by '\n'. */
export async function digestOf(lines: string[]): Promise<string> {
  const text = [...lines].sort().join('\n');
  const d = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');
}
