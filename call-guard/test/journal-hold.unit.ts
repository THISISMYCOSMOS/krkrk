// I226 (F14): a journal that cannot keep two processes apart is refused at the start, and a vault that is used with two journals says so.
//   node test/journal-hold.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { MemoryLevel } from 'memory-level';
import { FileJournalStore, MemoryJournalStore, createCallGuard, nodeLiveness } from '../src/index.ts';
import { createVault, memoryLocks } from '../vault/index.ts';
import { COIN, PW, fakeChain, fakeProviders, fakeSdk, memoryWorld } from './start.fixture.ts';

const io = memoryWorld(), tmp = () => mkdtempSync(path.join(tmpdir(), 'cg-hold-')), chain = fakeChain(io), sdk = fakeSdk(io) as any;
/** A store of the app's own, over some database: everything the interface asks for, and no hold(). */
const own = (extra: Record<string, unknown> = {}) => { const m = new MemoryJournalStore(); return { create: (e: any) => m.create(e), put: (e: any) => m.put(e), get: (k: string) => m.get(k), remove: (k: string, id?: string) => m.remove(k, id), list: () => m.list(), ...extra } as any; };
const guard = (journal: any, more: any = {}, store: any = {}) => createCallGuard({ ...fakeProviders(io), privateStateProvider: store }, { journal, chain, sdk, ...more });

{
  assert.throws(() => guard(own()), /has no hold\(\).*FileJournalStore.*oneProcess: true/s);
  for (const [what, j, more] of [['with hold()', own({ hold: async () => async () => {} })], ['only one process', own(), { oneProcess: true }], ['liveness of its own', own(), { liveness: nodeLiveness() }], ['in memory', new MemoryJournalStore()], ['files', new FileJournalStore(tmp(), PW)]] as const) assert.deepEqual(await guard(j, more).reconcile(), [], what);
  console.log('ok I226 a journal of the app without hold() is refused at the start, with what to do; with hold(), oneProcess or a liveness of its own it is taken');
}

{
  const warned: string[] = []; process.removeAllListeners('warning'); process.on('warning', (e: any) => { if (e.code === 'CALL_GUARD_OTHER_JOURNAL') warned.push(e.message); });
  const level = new MemoryLevel(), at = [tmp(), tmp()], settled = () => new Promise((r) => setTimeout(r, 150));
  const start = async (dir: string) => { const vault = await createVault({ name: 'my-dapp', accountId: COIN, password: () => PW, networkId: 'undeployed', chain: chain as any, levelFactory: () => level as any, locks: memoryLocks(), signingKeys: 'include' }); guard(new FileJournalStore(dir, PW), {}, vault); await settled(); return warned.length; };
  assert.deepEqual([await start(at[0]), await start(at[0])], [0, 0], 'the same folder: nothing to say'); assert.equal(await start(at[1]), 1, 'another folder on the same store'); assert.match(warned[0], /must share the journal folder/); assert.equal(await start(at[1]), 1, 'moved once: said once');
  assert.equal(await start(at[0]), 2, 'two processes that take turns are told at every start');
  console.log('ok I226 one vault with two journal folders: said at the start that finds the other one');
}
process.exit(0);
