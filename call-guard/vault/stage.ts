// 1.3.4 staging store: an official Level provider over ONE in-memory MemoryLevel. Nothing reaches the disk; the
// derived key is dropped from Level's module-wide cache in `finally` (Level keeps it per db/store name otherwise).
// Used by archive() (keys picked one by one; official export/import works per contract) and deviceSecret()
// (password policy check). Never used for the vault's own exportPrivateStates / importPrivateStates.
import { MemoryLevel } from 'memory-level';
import { levelPrivateStateProvider, type PrivateStoragePasswordProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';

export type Stage = ReturnType<typeof levelPrivateStateProvider<string, unknown>>;

export async function withStage<T>(accountId: string, password: PrivateStoragePasswordProvider, fn: (p: Stage) => Promise<T>): Promise<T> {
  const db = new MemoryLevel<string, string>();
  const p = levelPrivateStateProvider<string, unknown>({ levelFactory: () => db as any, midnightDbName: 'call-guard-stage', accountId, privateStoragePasswordProvider: password });
  try { return await fn(p); } finally {
    await p.invalidateEncryptionCache().catch(() => {});
    await db.close().catch(() => {});
  }
}
