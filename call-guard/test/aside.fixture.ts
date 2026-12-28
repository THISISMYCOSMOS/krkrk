// For test/aside.unit.ts and test/crossed.unit.ts: a browser with its own databases (fake-indexeddb; the official store as one database per name, as it is there), and a start that
// is refused for ever until the person says "OK" (I245).
import './fast-kdf.ts';
import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { MemoryLevel } from 'memory-level';
import { startCallGuard, StartError, type StartOptions, type StartSession } from '../start/index.ts';
import { isolatedLocks } from '../vault/locks.ts';
import type { CopyStore } from '../vault/index.ts';
import { buildDeploy, chainOf, sdkOf, pageLiveness } from './deploy.fixture.ts';
import { COIN, fakeFind, fakeProviders, edit, type Hooks, type WorldIo } from './start.fixture.ts';
import { Shelf, fresh, state } from './backup-first.fixture.ts';

export const NEW = 'cd'.repeat(32), other = (io: WorldIo, g?: string) => edit(io, (w) => { if (g) w.genesis = g; else delete w.genesis; });

/** A browser: its databases (all of them of one name of an app), its locks, and an app whose store of backups is `shelf`. */
let apps = 0;
export class Browser {
  name = `aside-${++apps}`; io: WorldIo; shelf = new Shelf(); levels = new Map<string, MemoryLevel<string, string>>(); locks = isolatedLocks(); hooks: Hooks = {}; coin = COIN; networkId = 'undeployed'; lang: 'ko' | 'en' = 'en'; codes: string[] = [];
  /** The second copies, as a real page has them (a page opens its own). */ copies?: () => CopyStore; /** Over the timing below. */ timing: Record<string, number> = {};
  constructor(io: WorldIo) { this.io = io; }
  async start(opts: Partial<StartOptions> = {}, env: object = {}): Promise<StartSession> {
    const providers = fakeProviders(this.io, this.hooks, { networkId: this.networkId }); providers.walletProvider.getCoinPublicKey = () => this.coin;
    return startCallGuard({ providers, name: this.name, indexerUri: 'http://indexer.test/api/v4/graphql', lang: this.lang, onBackupNeeded: () => {}, backupStore: this.shelf.for(), ...opts }, {
      locks: this.locks, liveness: pageLiveness(this.locks), levelFactory: (n) => { let l = this.levels.get(n); if (!l) this.levels.set(n, l = new MemoryLevel<string, string>()); return l; },
      ...(this.copies ? { copies: this.copies() } : {}), chain: chainOf(this.io), sdk: sdkOf(this.io, this.hooks), find: fakeFind(), buildDeploy: buildDeploy(this.io, []), timing: { waitMs: 500, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5, retryMs: 40, tidyMs: 10, ...this.timing }, ...env,
    });
  }
  async refused(opts: Partial<StartOptions> = {}): Promise<StartError> { const e = await this.start(opts).then((s) => { s.stop(); return null; }, (x) => x); assert.ok(e instanceof StartError, `started, or another error: ${String(e)}`); return e; }
  async ready(s: StartSession): Promise<string> { const b = await s.setUpBackup(); assert.ok(b.ok, b.advice.text); if (!b.ok) throw 0; if (!b.confirmed) { const c = await s.confirmCode(b.code.split('-')[s.codeQuestion().group - 1]); assert.ok(c.ok, c.advice.text); } this.codes.push(b.code); return b.code; }
  /** Everything in every database of the set that was used first (the device secret apart: a new one is drawn where it is gone), as text. */
  async dump(): Promise<string> {
    const out: unknown[] = []; for (const [n, l] of [...this.levels].sort()) if (!/-call-guard@undeployed@\d/.test(n)) { if (l.status !== 'open') await l.open(); out.push(n, await l.iterator().all()); }
    for (const { name } of (await indexedDB.databases()).sort((a, b) => (a.name! < b.name! ? -1 : 1))) if (name!.includes(this.name) && !/-call-guard@undeployed(@\d|-aside)|^call-guard-vault-secret/.test(name!)) {
      const db: IDBDatabase = await new Promise((y, n) => { const r = indexedDB.open(name!); r.onsuccess = () => y(r.result); r.onerror = () => n(r.error); });
      for (const t of db.objectStoreNames) { const s = db.transaction(t).objectStore(t); for (const q of [s.getAllKeys(), s.getAll()]) out.push(name, t, await new Promise((y, n) => { q.onsuccess = () => y(q.result); q.onerror = () => n(q.error); })); } db.close();
    }
    return JSON.stringify(out, (_k, v) => (v instanceof Uint8Array || v instanceof ArrayBuffer ? Buffer.from(v as Uint8Array).toString('base64') : v instanceof CryptoKey ? 'key' : v));
  }
}
export const used = async (b: Browser) => { const s = await b.start(), code = await b.ready(s), c = await fresh(s); assert.ok((await c.vote(1n)).ok); const now = await state(s); assert.equal(now.votes, 1); await s.close(); return { code, now }; };
export const forget = (name: string) => new Promise<void>((y, n) => { const r = indexedDB.deleteDatabase(name); r.onsuccess = () => y(); r.onerror = () => n(r.error); });
/** Refused for ever: as often as the page is opened, with nothing changed; then "OK". */
export const press = async (b: Browser, facts: string, how: string, code: string) => {
  const was = await b.dump(), text = `${facts} ${how}`; let e!: StartError; for (let i = 0; i < 3; i++) { e = await b.refused(); assert.equal(e.advice.text, text); assert.equal(e.advice.code, code); assert.equal(e.advice.kind, 'show'); assert.equal(typeof e.setAside, 'function'); }
  { const is = await b.dump(); if (is !== was) { const [p, q] = [JSON.parse(was), JSON.parse(is)]; for (let i = 0; i < p.length; i++) if (JSON.stringify(p[i]) !== JSON.stringify(q[i])) assert.deepEqual(q[i], p[i], `changed by starting: ${p[i - 2]} ${p[i - 1]}`); } assert.equal(is.length, was.length); }
  let loads = 0; (globalThis as any).location = { reload: () => { loads++; } }; try { await e.setAside!(); } finally { delete (globalThis as any).location; } assert.equal(loads, 1, 'the page begins again');
  return was;
};
