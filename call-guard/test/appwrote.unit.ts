// I897: what the app puts into cg.vault by itself is in the backup without a request after it. node test/appwrote.unit.ts
import './fast-kdf.ts';
import assert from 'node:assert/strict';
import { MemoryLevel } from 'memory-level';
import { MemoryJournalStore } from '../src/journal.ts';
import { memoryCopies } from '../start/copies.ts';
import { startCallGuard } from '../start/index.ts';
import { isolatedLocks } from '../vault/locks.ts';
import { Shelf } from './backup-first.fixture.ts';
import { pageLiveness } from './deploy.fixture.ts';
import { fakeChain, fakeFind, fakeProviders, fakeSdk, memoryWorld } from './start.fixture.ts';

const HOME = 'ab'.repeat(32), wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const io = memoryWorld(), shelf = new Shelf();
/** Another device looks at what is in the store now, in a copy of it: a restore takes the place over. */
const copy = () => { const c = new Shelf(); c.data = new Map(shelf.data); c.n = shelf.n; return c; };
const open = (from = shelf): Promise<any> => { const level = new MemoryLevel(), locks = isolatedLocks(); let key: any = null; return startCallGuard({ providers: fakeProviders(io), name: 'unit-dapp', indexerUri: 'http://indexer.test/api/v4/graphql', lang: 'en', backupStore: from.for(), onBackupNeeded: () => {} } as any,
  { journal: new MemoryJournalStore(), locks, liveness: pageLiveness(locks), levelFactory: () => level, password: () => 'Correct-Horse-Battery-9', find: fakeFind(), chain: fakeChain(io), sdk: fakeSdk(io), copies: memoryCopies(new Map()), keys: { get: async () => key, put: async (k: any) => { key = k; }, drop: async () => { key = null; } } } as any); };
const s = await open(); let code = '';
const b = await s.setUpBackup({ showCode: async (c: string) => { code = c; }, ask: async () => code.split('-')[s.codeQuestion().group - 1], saveFile: () => {} }); assert.ok(b.ok, b.advice?.code);
const there = async (id = 'identity') => { const t = await open(copy()); const r = await t.restoreBackup(null, b.code); return r.ok ? t.vault.forContract(HOME).get(id) : r.advice.code; };
const soon = async (want: unknown, id?: string) => { let got: unknown; for (let i = 0; i < 40; i++) { got = await there(id); if (JSON.stringify(got) === JSON.stringify(want)) return; await wait(50); } assert.deepEqual(got, want); };

await s.vault.create(HOME, 'identity', { secret: 'MINE' }); await soon({ secret: 'MINE' });
await s.vault.update(HOME, 'identity', (x: any) => ({ ...x, n: 1 })); await soon({ secret: 'MINE', n: 1 });
await s.vault.forContract(HOME).set('identity', { secret: 'TWO' }); await soon({ secret: 'TWO' });
await s.vault.forContract(HOME).set('other', 7); await soon(7, 'other');
await s.vault.forContract(HOME).remove('identity'); // nothing to lose there: the backup is without it from its next write on
await s.vault.forContract(HOME).set('other', 8); await soon(8, 'other'); await soon(null);
const all = s.providers.privateStateProvider, p = all.forContract(HOME); await p.set('identity', { secret: 'SDK' }); await soon({ secret: 'SDK' });
await all.setSigningKey(HOME, 'cd'.repeat(32)); { let k: any; for (let i = 0; i < 40 && !k; i++) { const t = await open(copy()); await t.restoreBackup(null, b.code); k = await t.vault.getSigningKey(HOME); await wait(50); } assert.equal(k.value ?? k, 'cd'.repeat(32)); }
{ const f = await p.exportPrivateStates({ password: 'Correct-Horse-Battery-9' }); await p.set('identity', { secret: 'LATER' }); await soon({ secret: 'LATER' }); await p.importPrivateStates(f, { password: 'Correct-Horse-Battery-9', conflictStrategy: 'overwrite' }); await soon({ secret: 'SDK' }); }
console.log('ok I897: create, update, set, signing key and import of the app reach the backup without a request'); process.exit(0);
