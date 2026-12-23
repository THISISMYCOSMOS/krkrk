// In-memory staging store (CONTRACTS 1.3.4, FABLE-REVIEW-CONTRACTS must-fix 8): the official Level provider over one
// MemoryLevel instance, so the official export / import run on single keys and nothing reaches a disk. The official
// import reports only counts and the official view lists no ids, so states are put in (export) or read out (import)
// one id at a time here. Each use ends with invalidateEncryptionCache() (Level keeps derived keys in a module-wide
// cache) and the MemoryLevel cleared and closed, also when the work threw.
import { MemoryLevel } from 'memory-level';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';

export type Staging = ReturnType<typeof levelPrivateStateProvider<string, unknown>>;
const STAGE = 'call-guard-stage';
/** Any valid contract address: a read on it only runs Level's password policy check (validatePassword). */
const PROBE = '00'.repeat(32);
const counters = { opened: 0, invalidated: 0, closed: 0 };
/** How many staging stores were opened / had their key cache invalidated / were cleared and closed (P5 evidence). */
export const stagingCounters = () => ({ ...counters });

export async function withStaging<T>(password: string, fn: (p: Staging) => Promise<T>): Promise<T> {
  const db = new MemoryLevel<string, string>();
  const p = levelPrivateStateProvider<string, unknown>({ levelFactory: () => db as never, midnightDbName: STAGE, accountId: STAGE, privateStoragePasswordProvider: () => password });
  counters.opened++;
  try {
    await p.forContract(PROBE).get('policy'); // Level checks the password policy on every operation (1.5.2)
    return await fn(p);
  } finally {
    try { await p.invalidateEncryptionCache(); counters.invalidated++; } catch { /* nothing cached */ }
    try { if (db.status !== 'open') await db.open(); await db.clear(); await db.close(); counters.closed++; } catch { /* already gone */ }
  }
}

/** Does this password meet the policy Level asks of every store and export password (1.5.2)? For a tool that draws one. */
export async function passwordOk(password: string): Promise<boolean> {
  try { await withStaging(password, async () => {}); return true; }
  catch (err) { if ((err as { name?: unknown } | null)?.name === 'PasswordValidationError') return false; throw err; }
}
