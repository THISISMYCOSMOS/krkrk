// What moving a person's data out of the store an app used before call-guard must do, as cells: test/adopt.unit.ts runs them on
// join(spec, { adopt }) (I180-I182), test/adopt.probe.ts also on the ways without it. The old store is the official Level provider.
import './fast-kdf.ts';
import { MemoryLevel } from 'memory-level';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { startCallGuard, type StartEnvironment, type StartOptions, type StartSession, type JoinResult } from '../start/index.ts';
import { MemoryJournalStore } from '../src/browser.ts';
import { nodeLiveness } from '../src/index.ts';
import { isolatedLocks } from '../vault/locks.ts';
import { ADDR, PSID, COIN, PW, memoryWorld, fakeChain, fakeProviders, fakeSdk, fakeFind, rawVault, type WorldIo } from './start.fixture.ts';

export const SPEC = { contractAddress: ADDR, privateStateId: PSID, compiledContract: {} };
const OLD_PW = 'Old-App-Pass!x9Q-22';
export const key = (c: string) => ({ tag: 'schnorr', value: c.repeat(32) });
export interface Old { get(id: string): Promise<any>; key(): Promise<any> }
export const oldStore = () => { const db = new MemoryLevel<string, string>(), p = levelPrivateStateProvider({ midnightDbName: 'old-app', accountId: COIN, privateStoragePasswordProvider: () => OLD_PW, levelFactory: () => db } as any) as any; return { p, get: (id: string) => p.forContract(ADDR).get(id), key: () => p.getSigningKey(ADDR) }; };
export async function used(votes = 5, secret = 'old', k = 'aa'): Promise<Old> { const o = oldStore(); await o.p.forContract(ADDR).set(PSID, { votes, secret }); await o.p.setSigningKey(ADDR, key(k)); return o; }

export function device(io: WorldIo, store?: StartEnvironment['store']) {
  const db = new MemoryLevel<string, string>(), journal = new MemoryJournalStore(), locks = isolatedLocks();
  const open = (extra: Partial<StartEnvironment> = {}, opts: Partial<StartOptions> = {}) => startCallGuard({ backup: 'remind', providers: fakeProviders(io), name: 'move-app', indexerUri: 'http://indexer.test/api/v4/graphql', lang: 'en', ...opts },
    { journal, liveness: nodeLiveness(), locks, levelFactory: () => db, password: () => PW, chain: fakeChain(io), sdk: fakeSdk(io), find: fakeFind({ n: 0 }, key('fe')), timing: { waitMs: 40, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5 }, ...(store ? { store } : {}), ...extra });
  return { db, open };
}
export type Way = 'new' | 'new+key' | 'adopt';
export async function move(cg: StartSession, old: Old, way: Way): Promise<JoinResult> {
  if (way === 'adopt') return cg.join(SPEC, { adopt: async () => ({ state: await old.get(PSID), signingKey: await old.key(), journal: null }) });
  const j = await cg.join(SPEC);
  if (j.ok || j.advice.code !== 'state-missing') return j;
  const state = await old.get(PSID); if (state === null) return j;
  if (way === 'new+key') { const k = await old.key(); if (k) await cg.vault.setSigningKey(ADDR as any, k); }
  return cg.joinAsNew(SPEC, state);
}
export const held = async (cg: StartSession) => { const s: any = await cg.vault.forContract(ADDR).get(PSID), k: any = await cg.vault.getSigningKey(ADDR as any); return { votes: s?.votes ?? null, secret: s?.secret ?? null, key: k?.value?.slice(0, 2) ?? null }; };
export const said = (j: JoinResult) => (j.ok ? 'joined' : j.advice.code);

// each cell: [what must be, what is]
export const CELLS: Record<string, (way: Way) => Promise<[boolean, string]>> = {
  'the state and the deployer\'s signing key are here, and the next call goes with them': async (way) => {
    const io = memoryWorld(), cg = await device(io).open(), j = await move(cg, await used(), way); if (!j.ok) return [false, j.advice.code];
    const r = await j.contract.callTx.vote(1), h = await held(cg); cg.stop(); return [r.ok && h.votes === 6 && h.secret === 'old' && h.key === 'aa', JSON.stringify(h)];
  },
  'the same tab closed at every write of the move, opened again': async (way) => {
    // the n-th write of the vault never comes back (the page is gone); then a new session on the same storage
    let bad = 0, cuts = 0; const seen = new Set<string>();
    for (let n = 1; n <= 12; n++) {
      const io = memoryWorld(); let left = n, dead = false;
      const cut = (v: any) => new Proxy(v, { get: (o, p) => { const f = o[p]; if (typeof f !== 'function' || !['create', 'importRecord', 'importSigningKeyRecord', 'setSigningKey', 'record'].includes(String(p))) return typeof f === 'function' ? f.bind(o) : f; return async (...a: unknown[]) => { if (dead) return new Promise(() => {}); const r = await f.apply(o, a); if (--left === 0) { dead = true; return new Promise(() => {}); } return r; }; } });
      const d = device(io), old = await used();
      const over = await Promise.race([d.open({ store: cut }).then((a) => move(a, old, way).finally(() => a.stop())).then(() => 'whole'), new Promise((r) => setTimeout(() => r('cut'), 300))]);
      if (over === 'whole') break; cuts++;
      const b = await d.open({ locks: isolatedLocks() } /* a closed page holds none */), j = await move(b, old, way), r = j.ok ? await j.contract.callTx.vote(1) : null, h = await held(b); b.stop();
      if (!(r?.ok && h.votes === 6 && h.key === 'aa')) { bad++; seen.add(`${said(j)} ${JSON.stringify(h)}`); }
    }
    return [bad === 0 && cuts > 0, `${cuts} cuts, ${bad} wrong ${[...seen].join(' ')}`];
  },
  'two tabs at once, and one of them calls': async (way) => {
    const io = memoryWorld(), d = device(io), old = await used(), [a, b] = await Promise.all([d.open(), d.open()]);
    const [ja, jb] = await Promise.all([move(a, old, way), move(b, old, way)]); if (!ja.ok || !jb.ok) return [false, `${said(ja)} ${said(jb)}`];
    const r = await ja.contract.callTx.vote(1), h = await held(b); a.stop(); b.stop(); return [r.ok && h.votes === 6 && h.key === 'aa', JSON.stringify(h)];
  },
  'an empty old store: "no data here", and nothing is written': async (way) => {
    const io = memoryWorld(), cg = await device(io).open(), j = await move(cg, oldStore(), way), n = (await rawVault(cg.vault).list()).entries.length; cg.stop(); return [said(j) === 'state-missing' && n === 0, `${said(j)}, ${n} stored`];
  },
  'an old store that throws: said, nothing thrown at the app, not "join as new"': async (way) => {
    const io = memoryWorld(), cg = await device(io).open(), old = await used(); old.get = async () => { throw new Error('the old store is damaged'); };
    const r = await move(cg, old, way).then(said, (e) => `thrown: ${e.message}`); cg.stop(); return [r !== 'state-missing' && !r.startsWith('thrown'), r];
  },
  'a restore that was cut off, then the page: the file ends it, not the old value': async (way) => {
    const io = memoryWorld(), src = await device(io).open(); await src.joinAsNew(SPEC, { votes: 9, secret: 'file' }); const b = await src.makeBackup(); src.stop(); if (!b.ok) return [false, b.advice.code];
    let dead = false; const cut = (v: any) => new Proxy(v, { get: (o, p) => { const f = o[p]; if (p === 'importRecord' || p === 'importSigningKeyRecord') return () => { dead = true; return new Promise(() => {}); }; return typeof f === 'function' ? f.bind(o) : f; } });
    const d = device(io), a = await d.open({ store: cut }); void a.restoreBackup(b.file, b.code); while (!dead) await new Promise((r) => setTimeout(r, 5)); a.stop();
    const again = await d.open({ locks: isolatedLocks() }), j = await move(again, await used(), way), h = await held(again); again.stop(); return [said(j) === 'restore-unfinished' && h.votes === null, `${said(j)} ${JSON.stringify(h)}`];
  },
  'data another device went on with, restored over moved data that is not its past: not replaced in silence': async (way) => {
    const io = memoryWorld(), src = await device(io).open(); await src.joinAsNew(SPEC, { votes: 9, secret: 'other device' }); const b = await src.makeBackup(); src.stop(); if (!b.ok) return [false, b.advice.code];
    const cg = await device(io).open(); await move(cg, await used(), way); const r = await cg.restoreBackup(b.file, b.code), h = await held(cg); cg.stop();
    return [h.secret === 'old', `${r.advice.code} ${JSON.stringify(h)}`];
  },
  'the store was lost, the old one was not: the person\'s own backup still comes in over the old value': async (way) => {
    const io = memoryWorld(), old = await used(), a = await device(io).open(), j = await move(a, old, way); if (!j.ok) return [false, j.advice.code];
    await j.contract.callTx.vote(1); await j.contract.callTx.vote(2); const b = await a.makeBackup(); a.stop(); if (!b.ok) return [false, b.advice.code];
    const again = await device(io).open(); await move(again, old, way); const r = await again.restoreBackup(b.file, b.code), h = await held(again); again.stop(); return [r.ok && h.votes === 7, `${r.advice.code} ${JSON.stringify(h)}`];
  },
  'data the app removed on purpose does not come back from the old store': async (way) => {
    const io = memoryWorld(), d = device(io), old = await used(), a = await d.open(), j = await move(a, old, way); if (!j.ok) return [false, j.advice.code];
    await j.contract.callTx.vote(1); await a.vault.forContract(ADDR).remove(PSID); a.stop();
    const b = await d.open(), k = await move(b, old, way), h = await held(b); b.stop(); return [h.votes === null && !k.ok, `${said(k)} ${JSON.stringify(h)}`];
  },
};
