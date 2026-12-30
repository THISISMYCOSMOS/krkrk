// One request is one request, however it is typed and whatever is said of it: I540 (both Unicode forms of a text), I541 (only what the chain shows of a refused one), I542 (the sentence of a
// refused request that cannot go on for a moment), I543 (a journal of another version), I544 (an owner in another pid namespace).
//   node test/identity.unit.ts [part of a name]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { asPressed, fingerprint, requestOf, sameRequest } from '../src/core/request.ts';
import { JournalUnreadableError, unread } from '../src/core/types.ts';
import { ownerState, thisOwner } from '../src/lock/owner.ts';
import { Device, Person, SPEC as VOTE } from './backup-first.fixture.ts';
import { Device as DeployDevice, SPEC as NEW } from './deploy.fixture.ts';
import { ACTS, codeOf, joined, pay, PLAIN, until, wait, World } from './situations.fixture.ts';
import { memoryWorld } from './start.fixture.ts';

const only = process.argv[2]; let n = 0; const red: string[] = [];
async function part(name: string, fn: () => Promise<void>) {
  if (only !== undefined && !name.includes(only)) return;
  try { await fn(); n++; console.log(`ok ${name}`); } catch (e) { red.push(name); console.log(`not ok ${name}\n   ${String((e as Error)?.message ?? e).split('\n').slice(0, 10).join('\n   ')}`); }
}
const A = 'Contraseña-Ünïque', nfc = A.normalize('NFC'), nfd = A.normalize('NFD'); assert.notEqual(nfc, nfd);

// ---- I540
await part('I540 the identity of a request: both forms of every text in it are one, wherever it is; what differs in anything else is not', async () => {
  const deep = (s: string) => [{ [s]: [{ in: s }, [s]], n: 1n }, s], e = (c: string, a: unknown, id?: string) => ({ circuitId: c, req: fingerprint(requestOf(c, a, id)) });
  for (const [a, b] of [[nfc, nfd], [nfd, nfc]]) { assert.equal(sameRequest(e('f', deep(a)), requestOf('f', deep(b))), true); assert.equal(sameRequest(e('f', [1], a), requestOf('f', [2], b)), true); }
  for (const [a, b] of [[[A], [`${A} `]], [[A], [A.toLowerCase()]], [['é'], ['e']], [['①'], ['1']], [['ﬁ'], ['fi']], [[A], [new TextEncoder().encode(nfc)]], [[new TextEncoder().encode(nfc)], [new TextEncoder().encode(nfd)]]]) assert.equal(sameRequest(e('f', a), requestOf('f', b)), false, `${a} | ${b}`);
  assert.equal(sameRequest(e('f', [{ [nfc]: 1, [nfd]: 2 }]), requestOf('f', [{ [nfc]: 2, [nfd]: 1 }])), false, 'two keys that only their form tells apart stay two');
  // an entry from before I540 has the text as it was given
  const old = (s: string) => ({ circuitId: 'f', req: fingerprint({ circuitId: 'f', text: requestOf('f', ['¤']).text!.replace('¤', s) }) });
  for (const s of [nfc, nfd]) assert.equal(sameRequest(old(s), requestOf('f', [s])), true, 'the entry of an earlier version is still found'); assert.equal(sameRequest(old(nfd), requestOf('f', [nfc])), true, 'also from the other form'); assert.equal(sameRequest(old('x'), requestOf('f', [nfc])), false);
});
const plain = async (p: any) => { const j = await p.s.join(PLAIN); assert.ok(j.ok, j.advice?.code); p.plain = j.contract; };
const OUT = [{ kind: 'unshielded', type: '0'.repeat(64), value: 1n, recipient: 'mn_addr_undeployed1bob1' }] as any;
const ROWS: Record<string, { prep?: (p: any, fresh?: boolean) => Promise<void>; press: (p: any, s: string) => Promise<any> }> = {
  'a call': { press: (p, s) => p.c.callTx.claimItem(s) }, 'a call with a requestId': { press: (p, s) => p.c.callTxWith({ requestId: `claim ${s}` }).claimItem(s) },
  'a call with patchState': { press: (p, s) => p.c.callTxWith({ patchState: (x: any) => ({ ...x, note: s }) }).claimItem(s) },
  'a call without private state': { prep: plain, press: (p, s) => p.plain.callTx.claimItem(s) }, 'a batch': { press: (p, s) => p.c.batch([{ circuit: 'reveal', args: [1n] }, { circuit: 'claimItem', args: [s] }]) },
  'steps, their name': { press: (p, s) => p.c.steps(`settle ${s}`, { a: (c: any) => c.callTx.claimItem(1n) }) }, 'steps, the call in them': { press: (p, s) => p.c.steps('settle', { a: (c: any) => c.callTx.claimItem(s) }) }, 'a payment': { prep: async () => {}, press: (p, s) => pay(p.s, `order ${s}`, OUT) },
};
for (const [row, { prep = joined as (p: any, fresh?: boolean) => Promise<void>, press }] of Object.entries(ROWS)) await part(`I540 ${row}: in a block, the page dies, and it is pressed again in the other Unicode form: it is in one block`, async () => {
  for (const [a, b] of [[nfc, nfd], [nfd, nfc]]) {
    const w = new World(); let p: any = await w.page(); w.code = await w.p.ready(p.s); await prep(p, true); await wait(10); const { life } = p.d, landed = () => Object.keys(w.io.read().landed).length, before = landed();
    life.on = (s: string) => { if (s === 'answered') { life.dead = true; life.on = undefined; throw new Error('killed'); } }; void press(p, a).catch(() => {}); await until('cut', () => life.dead); await wait(5); p = await w.again(p); await prep(p, false);
    const r = await press(p, b); assert.equal(landed() - before, 1, `it was sent twice: ${codeOf(r)}`); assert.ok(['ok', 'saved', 'refused-landed', 'already-done'].includes(codeOf(r)) || r.ok || r.status === 'already-done', codeOf(r));
    w.stop();
  }
});
await part('I540 the circuit and patchState work with the text as it was given, not with another form of it', async () => {
  const a = [nfd, { [nfd]: nfd }]; requestOf('f', a); assert.deepEqual(asPressed(a), [nfd, { [nfd]: nfd }]); assert.notDeepEqual(asPressed(a), [nfc, { [nfc]: nfc }]);
  const io = memoryWorld(), me = new Person(io), s = await me.open(new Device(io), { hooks: { nextState: (c: any) => c } as any }); await me.ready(s); const j: any = await s.joinAsNew(VOTE, { n: 0 }); const r: any = await j.contract.callTxWith({ patchState: (x: any) => ({ ...x, w: nfd }) }).vote(nfd); assert.ok(r.ok, r.advice?.code);
  assert.equal(((await (s.vault as any).forContract(VOTE.contractAddress).get(VOTE.privateStateId)) as any).w, nfd); s.stop();
});

// ---- I541
for (const changes of [false, true]) await part(`I541 the wallet refused one request, another one landed, and the circuit ${changes ? 'makes a new' : 'hands back the same'} private state: it is told as done`, async () => {
  const io = memoryWorld(), me = new Person(io), d = new Device(io), hooks: any = { bytes: true, nextState: (c: any) => (changes ? { ...c, n: (c.n ?? 0) + 1 } : c) }, landed = () => Object.keys(io.read().landed).length;
  const s = await me.open(d, { hooks, more: { timing: { refusedSettleMs: 30_000, ttlMarginMs: 120_000, waitMs: 120_000 } } as any }); await me.ready(s); const j: any = await s.joinAsNew(VOTE, { bids: {} }), bid = (x: string) => j.contract.callTxWith({ patchState: (y: any) => ({ ...y, bids: { ...y.bids, [x]: x } }) }).vote(x);
  hooks.refuse = 'before'; const a: any = await bid('700'); assert.equal(a.advice.code, 'wallet-refused'); hooks.refuse = undefined;
  const r: any = await bid('900'); assert.equal(landed(), 1); assert.ok(r.ok, `one is on the chain, and it is told as "${r.advice?.code}": ${r.advice?.text}`); const o: any = await j.contract.callTx.vote('more'); assert.ok(o.ok, o.advice?.code); s.stop();
});

// ---- I542
await part('I542 a refused request that cannot go on for one moment: no wait is asked for that is not there, and the next press, at once, goes on with the same transaction', async () => {
  for (const lang of ['ko', 'en'] as const) {
    const io = memoryWorld(), d = new DeployDevice(io), hooks: any = {}, s = await d.open(hooks, { opts: { lang } } as any), made: any = await s.deploy(NEW as any), call = (): Promise<any> => made.contract.callTx[Object.keys(made.contract.callTx)[0]]('x'), landed = () => Object.keys(io.read().landed).length, before = landed();
    hooks.refuse = 'before'; const a: any = await call(); delete hooks.refuse; assert.equal(a.advice.code, 'wallet-refused');
    let once = true; d.life.on = (x: string) => { if (once && x.startsWith('calls put')) { once = false; throw new Error('UnknownError: the write failed for a moment'); } }; const b: any = await call(); d.life.on = undefined; assert.equal(once, false, 'the write never failed');
    assert.equal(b.ok, false); assert.equal(b.sendAgain, true, `${b.advice.code}: ${b.advice.text}`); assert.match(b.advice.text, lang === 'ko' ? /잠시 뒤 다시 눌러 주세요/ : /press again in a moment/i, 'the first thing to do is not a wait of minutes');
    const c: any = await call(); assert.ok(c.ok, c.advice?.code); assert.equal(landed() - before, 1); s.stop();
  }
});

// ---- I543
await part('I543 a journal entry of another version is called that, not a wrong password, and nobody is told to discard it; also through the list, for a request without private state', async () => {
  const say = (m: string) => new JournalUnreadableError('ab'.repeat(32), new Error(m));
  for (const m of ['codec: written in another form than this version reads', 'unsupported journal envelope v2', 'unsupported journal envelope: key derivation argon2id with 3 iterations (this version reads pbkdf2-sha256)']) {
    const e = say(m), again = say(unread('ab'.repeat(32), e).error); for (const x of [e, again]) { assert.match(x.message, /another version/, m); assert.doesNotMatch(x.message, /wrong password or damaged|removed with discard/, m); assert.equal(x.message.match(/cannot be read|call-guard: journal entry/g)!.length <= 2, true, x.message); }
  }
  for (const m of ['The operation failed for an operation-specific reason', 'the journal envelope is damaged: it names no key derivation']) assert.match(say(m).message, /wrong password or damaged file/, m);
  const w = new World(), p: any = await w.page(undefined, { opts: { lang: 'en' } }); w.code = await w.p.ready(p.s); const a = ACTS[1]; await a.prep(w, p, true); w.later(); await a.press(w, p, 1);
  const m = (p.d.journal as any).m as Map<string, string>; assert.ok(m.size); for (const [k, t] of m) m.set(k, t.replace('cg2:', 'cg9:')); p.s.stop(); p.closed = true; await wait(5);
  const q: any = await w.page(p.d, { opts: { lang: 'en' } }); await a.prep(w, q, false); const r: any = await a.press(w, q, 1); const said: string[] = []; for (let x = r.error; x; x = x.cause) said.push(String(x.message)); assert.match(said.join(' '), /another version/); assert.doesNotMatch(said.join(' '), /wrong password or damaged|removed with discard/); w.stop();
});

// ---- I544
await part('I544 an owner in another pid namespace of the same host name is not "gone": nobody here can see its process', async () => {
  const me = thisOwner(); assert.equal(ownerState(me), 'alive'); const dead = { ...me, pid: 4_190_000, run: 'x', start: 't1' }; assert.equal(ownerState(dead), 'gone', 'in our own namespace it can be seen');
  const { space: _, ...old } = dead; assert.equal(ownerState(old), 'gone', 'a record from before says nothing about it: as it was');
  if (process.platform !== 'linux') return; assert.equal(ownerState({ ...dead, space: 'pid:[1]' }), 'unknown');
  const c = spawn('unshare', ['--pid', '--fork', '--mount-proc', process.execPath, '-e', `import(${JSON.stringify(new URL('../src/lock/owner.ts', import.meta.url).href)}).then((m) => { console.log(JSON.stringify(m.thisOwner())); setInterval(() => {}, 1000); })`], { stdio: ['pipe', 'pipe', 'ignore'], detached: true });
  const line = await new Promise<string>((ok) => { c.stdout!.once('data', (x) => ok(String(x))); c.once('error', () => ok('')); c.once('exit', () => ok('')); });
  try { if (line) { const o = JSON.parse(line); assert.equal(o.host, me.host); assert.notEqual(ownerState(o), 'gone', 'it is alive, and its lock would be taken away'); } else console.log('   (no unshare here: only the record was tried)'); } finally { try { process.kill(-c.pid!, 'SIGKILL'); } catch { /* it is over */ } }
});

console.log(red.length ? `identity: ${red.length} RED: ${red.join(' | ')}` : `identity unit: ${n} ok`); process.exit(red.length ? 1 : 0);
