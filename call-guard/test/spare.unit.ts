// I208: the second place of the values (start/copies.ts) takes nothing for a while: everything is stored and goes on, the person hears in onBackup what a power
// cut could still take, and no more once the copies are there.   node test/spare.unit.ts
import './fast-kdf.ts';
import assert from 'node:assert/strict';
import { memoryCopies } from '../start/copies.ts';
import type { CopyStore } from '../vault/index.ts';
import { memoryWorld } from './deploy.fixture.ts';
import { Device, Person, SPEC, SPEC2, fresh, join, said, state, until, wait } from './backup-first.fixture.ts';

const full = () => Object.assign(new Error('x'), { name: 'QuotaExceededError' }), odd = () => new Error('the database is gone');
/** A second place that throws while `why` is set. */
const place = (disk = new Map<string, string>()) => { const inner = memoryCopies(disk), c = { disk, why: null as null | (() => Error), puts: 0, ...inner, put: async (...a: Parameters<CopyStore['put']>) => { c.puts++; if (c.why) throw c.why(); return inner.put(...a); } }; return c; };

for (const [why, code, words] of [[full, 'storage-full', /공간을 비워/], [odd, 'storage-unavailable', /새로 고쳐/]] as const) for (const backup of ['first', 'remind'] as const) {
  const io = memoryWorld(), p = new Person(io), d = new Device(io), c = place(), s = await p.open(d, { more: { copies: c, ...(backup === 'remind' ? { timing: { fileMs: 40 } } : {}) }, opts: { lang: 'ko', ...(backup === 'remind' ? { backup } : {}) } });
  if (backup === 'first') await p.ready(s); const call = await fresh(s); assert.equal(said(await call.vote('a')), 'ok'); await until('nothing to say of the copies', () => !['storage-full', 'storage-unavailable'].includes(String(s.notices.at(-1))));
  const old = await d.level.iterator().all(); c.why = why; assert.equal(said(await call.vote('b')), 'ok', 'it is stored, and goes on'); await until('it is said', () => s.notices.at(-1) === code); assert.match(s.texts.at(-1)!, words); assert.match(s.texts.at(-1)!, /저장은 됐지만/);
  await wait(150); /* (looked at while the request was still being stored, it is said of the state before it as well: once for each state there was) */ const n = s.notices.filter((x) => x === code).length; assert.ok(n <= 2, `${n} times for two states`); await wait(150); assert.equal(s.notices.filter((x) => x === code).length, n, 'said once'); assert.ok(c.puts > 3, 'and tried again by itself');
  c.why = null; await until('over by itself', () => s.notices.at(-1) !== code); assert.equal(await (s.vault as any).uncopied(), null); const was = await state(s); await s.stop();
  // and the copies are the newest ones: a power cut takes nothing
  if (d.level.status !== 'open') await d.level.open(); await d.level.clear(); for (const [k, v] of old) await d.level.put(k, v); const s2 = await p.open(d, { more: { copies: c }, opts: backup === 'remind' ? { backup } : {} }); await join(s2); assert.deepEqual(await state(s2), was); s2.stop();
}
console.log('ok I208: a second place that takes nothing: stored and said, tried again, quiet when it is there; then a power cut takes nothing');
{ // V-I20: the app's own write of a value no backup can hold is refused; after it sent a transaction by itself it may be what came of it, and is stored
  const io = memoryWorld(), p = new Person(io), d = new Device(io), s = await p.open(d, { opts: { backup: 'remind' } }), { contractAddress, privateStateId } = SPEC, odd = { m: { a: undefined } }; const call = await fresh(s), mine = s.providers.privateStateProvider.forContract(contractAddress);
  const no = await s.joinAsNew(SPEC2, odd as any); assert.ok(!no.ok); assert.equal(no.advice.code, 'app-config'); assert.equal(await state(s, SPEC2), null);
  await mine.get(privateStateId!); await assert.rejects(mine.set(privateStateId!, odd), { name: 'JournalValueError' }); assert.equal(said(await call.vote('a')), 'ok');
  let own = 0; s.providers.midnightProvider.submitTx = async () => { own++; return 'an id'; }; assert.equal(await s.providers.midnightProvider.submitTx({} as any), 'an id'); assert.equal(own, 1); await mine.get(privateStateId!); await mine.set(privateStateId!, odd); assert.deepEqual(await state(s), odd); s.stop();
  console.log('ok V-I20: refused where the app writes it; stored after the app sent something by itself');
}
