// 1.3.4 staging store: an official Level provider over ONE in-memory MemoryLevel. Nothing reaches the disk; the
// derived key is dropped from Level's module-wide cache in `finally` (Level keeps it per db/store name otherwise).
// Used by archive() (keys picked one by one; official export/import works per contract), deviceSecret()
// (password policy check) and importedInto(): which names an official export would write (I750).
import { MemoryLevel } from 'memory-level';
import { levelPrivateStateProvider, type PrivateStoragePasswordProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';

export type Stage = ReturnType<typeof levelPrivateStateProvider<string, unknown>>;

/** names: what is stored by now, as the official provider names it: `<address>:<id>` of a state, `<address>` of a signing key. */
export async function withStage<T>(accountId: string, password: PrivateStoragePasswordProvider, fn: (p: Stage, names: () => Promise<string[]>) => Promise<T>): Promise<T> {
  const db = new MemoryLevel<string, string>();
  const p = levelPrivateStateProvider<string, unknown>({ levelFactory: () => db as any, midnightDbName: 'call-guard-stage', accountId, privateStoragePasswordProvider: password });
  try { return await fn(p, async () => { if (db.status !== 'open') await db.open(); return (await db.keys().all()).map((k) => k.slice(k.indexOf('!', 1) + 1)).filter((k) => /^[0-9a-f]{64}(?::|$)/.test(k)); /* (a sublevel's key: `!<its name>!<key>`) */ }); } finally {
    await p.invalidateEncryptionCache().catch(() => {});
    await db.close().catch(() => {});
  }
}
