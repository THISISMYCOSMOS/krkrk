// I326: what a press with a backup first costs the person who waits: how often the device's store is opened, and what is waited for one after the other. Counted, not timed:
// milliseconds are in test/backup-first.browser.ts --part time and test/measure/c02.ts.      node test/press-cost.unit.ts
import './fast-kdf.ts';
import assert from 'node:assert/strict';
import type { BackupStore } from '../start/index.ts';
import { storeFile } from '../start/place.ts';
import { memoryWorld, sdkOf, sent } from './deploy.fixture.ts';
import { Device, Person, fresh, join, said, state, until, wait, type Call } from './backup-first.fixture.ts';

const ok = (m: string) => console.log(`ok ${m}`);
/** A device whose store is counted, a place whose answers can be held back, and what was asked of the prover and of the wallet. */
async function page() {
  const io = memoryWorld(), p = new Person(io), d = new Device(io), seen = { opened: 0, built: 0, proofs: 0, wallet: 0, said: [] as string[], /** The same, when the wallet had the request. */ before: { opened: 0, said: [] as string[] } }; let gate: Promise<void> = Promise.resolve(), open = () => {};
  const base = p.shelf.for(d.life), backupStore: BackupStore = { ...base, get: async (id) => { seen.said.push('get'); await gate; return base.get(id); }, put: async (...a) => { seen.said.push('put'); return base.put(...a); } };
  const hooks = { asked: () => { seen.wallet++; }, proved: () => { seen.proofs++; }, beforeSubmit: () => { seen.before = { opened: seen.opened, said: [...seen.said] }; } }, sdk = sdkOf(io, hooks);
  const s = await p.open(d, { hooks, opts: { backupStore }, more: { levelFactory: () => { seen.opened++; return d.level; }, sdk: { ...sdk, createUnprovenCallTx: async (...a: [any, any]) => { seen.built++; return sdk.createUnprovenCallTx(...a); } } as any } });
  await p.ready(s); const c = await fresh(s); assert.equal(said(await c.vote('1')), 'ok'); await wait(30);
  const rest = async () => { for (let was = -1; was !== seen.opened;) { was = seen.opened; await wait(150); } }; // (what the page still does for the press before)
  return { io, p, d, s, c, seen, rest, zero: () => { Object.assign(seen, { opened: 0, built: 0, proofs: 0, wallet: 0, said: [] }); }, hold: () => { gate = new Promise((r) => { open = r; }); }, let: () => open() };
}

{ // the second press of a page: nothing is new to it
  const { c, seen, zero, rest, p } = await page(), each: number[] = []; for (let i = 0; i < 3; i++) { await rest(); zero(); assert.equal(said(await c.vote(String(i + 2))), 'ok'); each.push(seen.before.opened); }
  assert.ok(Math.max(...each) <= 70, `the device's store was opened ${each.join(', ')} times for one press, before the wallet had it`); assert.deepEqual(seen.before.said, ['get', 'put'], 'one question and one write'); await p.allHeld();
  ok(`before the wallet has a request, the device's store is opened at most ${Math.max(...each)} times, and its place asked once and written to once`);
}
{ // the place takes its time: the call is worked out meanwhile, and nothing goes further
  const x = await page(), { c, seen } = x; x.zero(); x.hold(); const r = c.vote('2'); await until('the call is worked out while the place has not answered', () => seen.built === 1, 3_000); await wait(40); assert.deepEqual([seen.proofs, seen.wallet], [0, 0], 'nothing is proved before the place has answered');
  x.let(); assert.equal(said(await r), 'ok'); assert.deepEqual([seen.built, seen.proofs, seen.wallet], [1, 1, 1]); await x.p.allHeld();
  // and what it answers is that another device goes on
  const b = await x.p.open(new Device(x.io)); assert.ok((await b.restoreBackup(null, [...x.p.codes][0])).ok); assert.equal(said(await (await join(b) as Call).vote('3')), 'ok'); const n = sent(x.io).length;
  x.zero(); x.hold(); const q = c.vote('4'); await until('the call is worked out', () => seen.built === 1, 3_000); await wait(40); x.let(); assert.equal(said(await q), 'not-sent changed-elsewhere again'); assert.deepEqual([seen.proofs, seen.wallet, sent(x.io).length], [0, 0, n], 'nobody was asked for anything (I197)'); assert.equal((await state(x.s)).votes, 2);
  ok('the place is asked while the call is worked out; nothing is proved, and the wallet is not asked, before it answered; "another device" ends it there');
}
{ // an answer that was on its way while this device wrote there says what was there before: it does not make the next write go twice
  let there: { text: string; version: string } | null = null, n = 0, hold: Promise<void> | undefined; const sent: string[] = [], puts: boolean[] = [], id = 'a'.repeat(52); let known: string | undefined;
  const f = storeFile({ store: { get: async () => { const x = there; await hold; return x; }, put: async (_id, text, o) => { const ok = (there?.version ?? null) === o?.ifVersion; puts.push(ok); if (!ok) return { ok: false, conflict: true }; there = { text, version: `v${++n}` }; return { ok: true, version: there.version }; } },
    ms: 5_000, noted: async () => ({ id, there: n > 0, sent, known }), sending: async (h) => { sent.unshift(h); }, there: async () => {}, whose: async () => 'other', late: () => {} });
  const write = async (text: string) => { const r = await f.write(text, n); known = sent[0]; return r; };
  assert.equal(await write('one'), true); assert.equal(await f.ask(), 'on'); let go!: () => void; hold = new Promise((r) => { go = r; }); const asked = f.ask(); await wait(5); hold = undefined; assert.equal(await write('two'), true); go(); await asked; puts.length = 0;
  assert.equal(await f.state(), 'on'); assert.equal(await write('three'), true); assert.deepEqual(puts, [true], 'written once'); assert.equal(there!.text, 'three');
  ok('a question that was open during a write does not undo what the write learned');
}
process.exit(0);
