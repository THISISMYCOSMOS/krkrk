// I255: nothing waits without end for an answer that a person or the browser may never give: "May this site keep its data?" (Firefox asks the person, and says nothing
// until they answer; measured: docs/fixes/y-real.md 1), the permission of the backup file, the phone's share sheet.      node test/unanswered.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { MemoryLevel } from 'memory-level';
import { createVault, memoryLocks } from '../vault/index.ts';
import { Device, Paper, Person, fresh, join, said, plain } from './backup-first.fixture.ts';
import { memoryWorld } from './deploy.fixture.ts';
import { PW } from './start.fixture.ts';

const ok = (m: string) => console.log(`ok ${m}`), never = new Promise<never>(() => {});
const within = async <T>(what: string, p: Promise<T>, ms = 4_000): Promise<T> => { let t: ReturnType<typeof setTimeout>; return Promise.race([p, new Promise<never>((_, no) => { t = setTimeout(() => no(new Error(`${what}: no end in ${ms} ms`)), ms); })]).finally(() => clearTimeout(t)); };
const loose: unknown[] = []; process.on('unhandledRejection', (e) => { loose.push(e); });
const world = () => { const io = memoryWorld(); return { p: new Person(io), d: new Device(io) }; };

// ---- "May this site keep its data?"
for (const [how, persist] of [['never answered', () => never], ['refused', async () => false], ['fails', async () => { throw new Error('no'); }], ['throws', () => { throw new Error('no'); }]] as const) {
  let asked = 0; Object.defineProperty(globalThis, 'navigator', { value: { storage: { persist: () => { asked++; return persist(); } } }, configurable: true });
  const { p, d } = world(), s = await within(`start, ${how}`, p.open(d)); assert.equal(asked, 1, 'asked once'); await p.ready(s); assert.equal(said(await (await fresh(s)).vote('a')), 'ok'); s.stop(); asked = 0;
  const db = new MemoryLevel<string, string>(), v = await within(`createVault(), ${how}`, createVault({ name: 'v', accountId: 'a', password: () => PW, networkId: 'undeployed', chain: { anchor: async () => ({ genesis: 'ab'.repeat(32) }) } as any, signingKeys: 'include', locks: memoryLocks(), levelFactory: () => db as any })); assert.equal(asked, 1); assert.equal((await v.list()).entries.length, 0);
}
Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true });
await new Promise((r) => setTimeout(r, 5)); assert.deepEqual(loose, []);
ok('navigator.storage.persist(): never answered, refused, failed: the start path and the vault start all the same, and it is asked once');

{ // the permission of the backup file, asked for by the press of a request; nobody answers
  const { p, d } = world(), paper = new Paper(), a = await p.open(d, { paper }); await p.ready(a); assert.equal(said(await (await fresh(a)).vote('a')), 'ok'); a.stop();
  const e = await d.died(), more = { timing: { askMs: 80 } }, b = await p.open(e, { paper, more }), call = await join(b), asks = { n: 0, answer: never as Promise<string> };
  paper.permission = 'prompt'; paper.ask = () => { asks.n++; return asks.answer; };
  const t = performance.now(), r = await within('a request', call.vote('b')); assert.equal(said(r), 'not-sent backup-first again'); assert.equal(asks.n, 1); assert.ok(performance.now() - t < 2_000); assert.match(plain(r.advice.text), /allow/i); assert.equal(p.went.length, 1, 'nothing went');
  asks.answer = Promise.resolve('granted'); assert.equal(said(await call.vote('b')), 'ok', 'answered at the next press'); await p.allHeld(); b.stop();
  ok('a request that asks for the permission of the backup file ends by itself when nobody answers, and says what to do; the next press asks again');
}
{ // the share sheet of a phone that never comes back (its promise stays open)
  const { p, d } = world(); let n = 0; const s = await p.open(d, { store: false, more: { share: { phone: true, send: () => { n++; return never; } }, timing: { handMs: 80 } } }); await fresh(s);
  const r = await within('setUpBackup()', s.setUpBackup()); assert.ok(r.ok, r.advice.text); assert.equal(r.how, 'file', 'the app saves the file instead'); assert.ok(r.file); assert.equal(n, 1); s.stop();
  ok('a share sheet that never answers: after a while the file is given to the app, and the button works again');
}
process.exit(0);
