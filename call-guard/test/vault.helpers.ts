// Shared Node helpers for test/vault.*.ts: an in-memory Level that can "die" before its N-th write, a fake chain whose
// genesis can change, a bare official Level provider over the same db (the "app without vault" and the out-of-band
// writer), raw row access, and an instrumented lock manager (V-I17).
import { AsyncLocalStorage } from 'node:async_hooks';
import { MemoryLevel } from 'memory-level';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { createVault, memoryLocks, META, type Vault, type VaultOptions, type LockManagerLike, type VaultEvent } from '../vault/index.ts';

export const PW = 'Vault-Test-Pass!x9Q';
export const ADDR_A = 'a1'.repeat(32);
export const ADDR_B = 'b2'.repeat(32);
export const G1 = 'ab'.repeat(32);
export const G2 = 'cd'.repeat(32);

/** MemoryLevel whose writes (put/del/batch/clear, also inside sublevels) can be cut: before the (n+1)-th write from
 * arm(n) on, the write throws and every later read and write throws too, as if the process died there. restart() brings it back. */
export class CrashLevel extends MemoryLevel<string, string> {
  writes = 0; private left = -1; dead = false;
  arm(n: number) { this.left = n; }
  restart() { this.dead = false; this.left = -1; }
  private tick() {
    if (this.dead) throw new Error('crashed');
    this.writes++;
    if (this.left === 0) { this.dead = true; this.left = -1; throw new Error('crashed'); }
    if (this.left > 0) this.left--;
  }
  private alive() { if (this.dead) throw new Error('crashed'); }
  async _put(k: any, v: any, o: any) { this.tick(); return super._put(k, v, o); }
  async _del(k: any, o: any) { this.tick(); return super._del(k, o); }
  async _batch(ops: any, o: any) { this.tick(); return super._batch(ops, o); }
  async _clear(o: any) { this.tick(); return (super._clear as any)(o); }
  async _get(k: any, o: any) { this.alive(); return super._get(k, o); }
  async _getMany(k: any, o: any) { this.alive(); return super._getMany(k, o); }
}

export function fakeChain(genesis = G1) {
  const c = {
    genesis: async () => { if (c.offline) throw new Error('offline'); return c.g; },
    observe: async () => { throw new Error('not used'); },
    anchor: async () => { if (c.offline) throw new Error('offline'); return { height: 42, blockHash: '00'.repeat(32), chainTime: '2026-12-20T00:00:00.000Z' }; },
    g: genesis, offline: false,
  };
  return c;
}

export interface Env { db: CrashLevel; locks: LockManagerLike; chain: ReturnType<typeof fakeChain>; events: VaultEvent[] }
export function env(): Env { return { db: new CrashLevel(), locks: memoryLocks(), chain: fakeChain(), events: [] }; }
export function open(e: Env, extra: Partial<VaultOptions> = {}): Promise<Vault> {
  return createVault({ name: 'vt', accountId: 'acct-1', password: () => PW, networkId: 'undeployed', chain: e.chain, locks: e.locks, levelFactory: () => e.db as any, signingKeyDelegate: null, onEvent: (ev) => e.events.push(ev), ...extra });
}
/** The official provider with the same name / account / password, without the vault (V-I7, out-of-band writes). */
export function bare(e: Env, accountId = 'acct-1') {
  return levelPrivateStateProvider<string, any>({ midnightDbName: 'vt', accountId, privateStoragePasswordProvider: () => PW, levelFactory: () => e.db as any });
}
export async function metaRow(e: Env, key: string) { return bare(e).forContract(META).get('cg~m~' + key); }
export async function indexRow(e: Env) { return bare(e).forContract(META).get('cg~index'); }
/** Every raw (encrypted) entry of the db: key -> value. Keys are Level's plaintext row keys. */
export async function rawRows(e: Env): Promise<Map<string, string>> {
  if (e.db.status !== 'open') await e.db.open();
  const out = new Map<string, string>();
  for await (const [k, v] of e.db.iterator()) out.set(k, v);
  await e.db.close();
  return out;
}
/** META row names (cg~...) present in the db, from the plaintext row keys. */
export async function metaRowNames(e: Env): Promise<string[]> {
  return [...(await rawRows(e)).keys()].map((k) => /!0{64}:(cg~.*)$/.exec(k)?.[1]).filter((x): x is string => !!x);
}

/** V-I17: records every lock request with what the same async chain already holds. callTx holds its call lock (callLockOf, I49) around its key's.
 * The decision lock (goLockOf, I54) is waited for, so nothing at all may be requested under it, and it never under a lock of the vault. */
export function orderedLocks() {
  const inner = memoryLocks(); const als = new AsyncLocalStorage<string[]>();
  const violations: string[] = []; const names = new Set<string>(); let requests = 0;
  const rank = (n: string) => n.startsWith('call-guard:') ? (n.endsWith('.call') ? -1 : n.endsWith('.go') ? 9 : 0) : n.endsWith(':all') ? 1 : n.endsWith(':wrote') ? 4 : n.endsWith(':index') ? 3 : 2;
  const locks: LockManagerLike = {
    request(name, o, cb) {
      requests++; names.add(name);
      const held = als.getStore() ?? [];
      for (const h of held) if (rank(h) >= rank(name) || (name.startsWith('call-guard:') && !h.startsWith('call-guard:'))) violations.push(`${name} requested while holding ${h}`);
      return inner.request(name, o, (l) => als.run([...held, name], () => cb(l)));
    },
  };
  return { locks, violations, names, count: () => requests };
}

let failures = 0; let passes = 0; const lines: string[] = [];
export async function check(name: string, fn: () => Promise<void>) {
  try { await fn(); passes++; const l = `PASS ${name}`; lines.push(l); console.log(l); }
  catch (e) { failures++; const l = `FAIL ${name}: ${(e as Error).stack ?? e}`; lines.push(l); console.log(l); }
}
export function summary(label: string) {
  const l = failures ? `FAIL ${label}: ${failures} failed, ${passes} passed` : `ok ${label}: ${passes} passed`;
  console.log(l);
  if (failures) process.exitCode = 1;
  return { failures, passes };
}
