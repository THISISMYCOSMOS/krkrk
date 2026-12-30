// "Could not be read" is never "there is none", nor "another password", nor "not sent" (I571, I573, I574); and one text in its two Unicode forms is one deployment (I572). docs/fixes/q1.md
//      node test/form-read.unit.ts [part of a name]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fingerprint, inForms, requestOf } from '../src/core/request.ts';
import { fileCopies, WrongPasswordError } from '../start/files.ts';
import { keyOf } from '../src/browser.ts';
import { H } from '../vault/index.ts';
import { Device, SPEC, chainOf, edit, held, landed, memoryWorld, sdkOf, sent } from './deploy.fixture.ts';
import { tempDir } from './tmp.ts';
import { DEPLOYMENT, NO_STATE_ID } from '../portable/index.ts';
import { Bank, NIGHT, PayDevice, rejected } from './transfer.fixture.ts';

const only = process.argv[2], tests: [string, () => Promise<void>][] = [], test = (name: string, f: () => Promise<void>) => { if (!only || name.includes(only)) tests.push([name, f]); };
const A = 'Café-투표', nfc = A.normalize('NFC'), nfd = A.normalize('NFD'), mixed = `${nfc}${nfd}`, nap = (ms: number) => new Promise((r) => setTimeout(r, ms)), K = { tag: 'schnorr', value: '11'.repeat(32) }; assert.notEqual(nfc, nfd);

// ---- I571
test('I571 joinAsNew(): the store does not answer once, whichever read it is, on a device with data of the app before: nothing is stored beside that data', async () => {
  let cells = 0; for (let at = 0; at < 60; at++) {
    const io = memoryWorld(), d = new Device(io); let armed = false, n = 0, hit = false; const get = d.level._get.bind(d.level); d.level._get = async (k: any, o: any) => { if (armed && n++ === at) { hit = true; throw new Error('UnknownError: it failed for a moment'); } return get(k, o); };
    const s = await d.open({}, { older: async () => ({ here: ['midnight-level-db'], unsure: [] }) } as any), spec = { contractAddress: 'ab'.repeat(32), privateStateId: 'me', compiledContract: { name: 'C' } };
    armed = true; const j: any = await s.joinAsNew(spec as any, { n: 0 }); armed = false; if (!hit) { s.stop(); break; } cells++;
    assert.equal(j.ok, false, `read ${at + 1}`); assert.equal(((await held(s, spec.contractAddress, 'me')).state) ?? null, null, `read ${at + 1}: a first state was stored beside the data of the app before (${j.advice.code})`); assert.ok(!j.advice.text.includes('undefined')); s.stop();
  } assert.ok(cells > 0, 'nothing was read'); console.log(`   ${cells} reads`);
});

// ---- I572
test('I572 the forms of a value: every text in it, the names of its fields too; ASCII has one; two fields that only their form tells apart stay two', async () => {
  assert.deepEqual(inForms({ a: ['x', 1n] }), [{ a: ['x', 1n] }]); const x = { [nfd]: [{ in: nfd }, new Uint8Array([1])], n: null, u: undefined }, [c, given, dd] = inForms(x); assert.equal(given, x); assert.deepEqual(c, { [nfc]: [{ in: nfc }, new Uint8Array([1])], n: null, u: undefined }); assert.equal(H([dd]), H([{ ...x }]));
  assert.equal(Object.keys(inForms({ [nfc]: 1, [nfd]: 2 })[0]).length, 2);
});
/** The wallet refuses one, or it came with a backup; then the same is asked for with its texts in the other form. old: as a version before this one noted it. */
async function twice(first: any, second: any, how: 'refused' | 'backup', old = false) {
  const io = memoryWorld(), d = new Device(io), carries = new Map<string, string>(), hooks: any = {};
  const env = (dev: Device): any => ({ sdk: sdkOf(io, hooks), chain: chainOf(io),
    buildDeploy: async (_p: any, o: any) => { const address = randomBytes(32).toString('hex'), id = randomBytes(32).toString('hex'); carries.set(id, address); dev.made.push({ address, key: o.signingKey, state: undefined, tx: id }); return { era: 'v9', public: { contractAddress: address }, private: { signingKey: o.signingKey, ...(o.initialPrivateState ? { initialPrivateState: { ...o.initialPrivateState } } : {}), unprovenTx: { id, ttl: io.read().chainTime + 600_000, address, code: JSON.stringify(o.args ?? []) } } }; },
    sameDeploy: async (was: any, address: string, built: any, _net: string, asked?: boolean) => { if (was.address !== address || (!asked && was.code !== built.code)) return null; const id = randomBytes(32).toString('hex'); carries.set(id, address); return { ...was, id }; } });
  let s = await d.open(hooks, env(d)), dev = d; const contracts = () => new Set(landed(io).map((id) => carries.get(id)));
  const strip = async () => { if (!old) return; const { entries } = await dev.deploys.list(), e: any = await dev.deploys.get(entries[0].key), given = H([first.args ?? [], first.initialPrivateState ?? null, first.signingKey ?? null, 0]); e.req = fingerprint(requestOf(DEPLOYMENT, undefined, given)); assert.equal(e.circuitId, DEPLOYMENT); if (first.kind) { await dev.deploys.remove(e.key); e.privateStateId = NO_STATE_ID + first.kind; e.key = keyOf(e.contractAddress, e.privateStateId, e.scope); } await dev.deploys.put(e); };
  if (how === 'refused') { hooks.refuse = 'before'; const r: any = await s.deploy(first); assert.equal(r.advice.code, 'wallet-refused'); delete hooks.refuse; await strip(); }
  else { edit(io, (w) => { w.landOnSubmit = false; }); await s.deploy(first); const b: any = await s.makeBackup(); s.stop(); edit(io, (w: any) => { w.mempool = {}; w.landOnSubmit = true; }); dev = new Device(io, d.made); s = await dev.open(hooks, env(dev)); assert.ok((await s.restoreBackup(b.file, b.code)).ok); await strip(); await nap(20); }
  const was = d.made[0], r: any = await s.deploy(second); edit(io, (w) => { w.landed[was.tx] ??= Object.keys(w.landed).length + 1; }); return { s, r, io, contracts, was };
}
for (const how of ['refused', 'backup'] as const) for (const old of [false, true]) test(`I572 ${how}${old ? ', noted by a version before this one' : ''}: the same deploy() with its texts in the other Unicode form goes on with that one: one contract, however late the first lands`, async () => {
  for (const [a, b] of [[nfc, nfd], [nfd, nfc]]) for (const spec of [(t: string) => ({ ...SPEC, initialPrivateState: { who: t }, args: [{ title: t }], signingKey: K }), (t: string) => ({ compiledContract: SPEC.compiledContract, kind: t, args: [t], signingKey: K })]) {
    const x = await twice(spec(a), spec(b), how, old); assert.ok(x.r.ok, x.r.advice?.text); assert.equal(x.r.contractAddress, x.was.address); assert.equal(x.contracts().size, 1, 'two contracts'); x.s.stop();
  }
});
for (const how of ['refused', 'backup'] as const) test(`I586 ${how}: texts of which some are in the one form and some in the other, asked for again in one form: nothing here can make that mixture again, and it is one contract all the same`, async () => {
  for (const b of [[nfc, nfc], [nfd, nfd], [nfd, nfc]]) for (const spec of [(t: string[]) => ({ ...SPEC, initialPrivateState: { who: t[0], and: t[1] }, args: [{ title: t[0] }, t[1]], signingKey: K }), (t: string[]) => ({ compiledContract: SPEC.compiledContract, kind: 'k', args: t, signingKey: K })]) {
    const x = await twice(spec([nfc, nfd]), spec(b), how); assert.ok(x.r.ok, x.r.advice?.text); assert.equal(x.r.contractAddress, x.was.address); assert.equal(x.contracts().size, 1, 'two contracts'); x.s.stop();
  }
});
test('I586 a refused one that differs in more than the form of its texts is not gone on with', async () => {
  const spec = (t: string, u: string) => ({ ...SPEC, initialPrivateState: { who: u }, args: [t], signingKey: K }); for (const second of [spec(`${nfd}x`, nfd), spec(nfd, `${nfd}x`)]) { const x = await twice(spec(nfc, nfd), second, 'refused'); assert.notEqual(x.r.contractAddress, x.was.address); x.s.stop(); }
});
test('I572 what differs in more than its form is another one', async () => {
  const spec = (t: string) => ({ ...SPEC, args: [t], signingKey: K }); const x = await twice(spec(nfc), spec(`${nfd} `), 'backup'); assert.equal(x.r.ok, false); assert.equal(x.r.advice.code, 'previous-call-open'); assert.equal(sent(x.io).length, 1); x.s.stop();
});

// ---- I573
const PW = 'a password of this test', copy = (n: number) => ({ meta: { generation: n } as any, value: { n } });
test('I573 fileCopies: a `check` that is damaged is not "another password": what was kept says whose it is, and it is written anew; a wrong password is still called that', async () => {
  const flip = (t: string) => { const o = JSON.parse(t); o.data = `${o.data[0] === 'A' ? 'B' : 'A'}${o.data.slice(1)}`; return JSON.stringify(o); };
  for (const [what, harm] of Object.entries({ 'cut short': (t: string) => t.slice(0, 40), empty: () => '', 'one letter of it changed': flip })) {
    const dir = tempDir('form-read-'), c = path.join(dir, 'check'); await fileCopies(dir, PW).put('k', copy(1)); fs.writeFileSync(c, harm(fs.readFileSync(c, 'utf8')));
    const bad = fs.readFileSync(c, 'utf8'); await assert.rejects(fileCopies(dir, `${PW}2`).ready(), WrongPasswordError, what); assert.equal(fs.readFileSync(c, 'utf8'), bad, 'the wrong password wrote something');
    const right = fileCopies(dir, PW); await right.ready(); assert.deepEqual((await right.get('k'))!.value, { n: 1 }, what); await assert.rejects(fileCopies(dir, `${PW}2`).ready(), WrongPasswordError); await fileCopies(dir, PW).ready();
  }
  // everything is cut short: nobody can say whose it was
  const all = tempDir('form-read-all-'); await fileCopies(all, PW).put('k', copy(1)); for (const f of fs.readdirSync(all)) if (f !== 'salt') fs.writeFileSync(path.join(all, f), '{"v":3,'); const e: any = await fileCopies(all, PW).ready().then(() => null, (x) => x); assert.ok(e && !(e instanceof WrongPasswordError), String(e));
  // nothing was kept: the first thing kept locks it
  const none = tempDir('form-read-none-'); await fileCopies(none, PW).put('k', copy(1)); for (const f of fs.readdirSync(none)) if (f.endsWith('.copy')) fs.rmSync(path.join(none, f)); fs.writeFileSync(path.join(none, 'check'), '{"v"'); await fileCopies(none, PW).put('k', copy(2)); await assert.rejects(fileCopies(none, `${PW}2`).ready(), WrongPasswordError);
  // a check of a later version is not taken away
  const later = tempDir('form-read-later-'); await fileCopies(later, PW).ready(); fs.writeFileSync(path.join(later, 'check'), '{"v":4}'); const y: any = await fileCopies(later, PW).ready().then(() => null, (x) => x); assert.ok(y && !(y instanceof WrongPasswordError)); assert.equal(fs.readFileSync(path.join(later, 'check'), 'utf8'), '{"v":4}');
});

// ---- I574
test('I574 transfer(): the wallet has passed the payment on, and says no or nothing, and the journal does not answer from then on, or once: it is never said to be not sent', async () => {
  let went = 0; for (const from of [0, 1, 2, 3, 4, 5, 6, 8, 10]) for (const always of [true, false]) for (const lost of [new Error('Transaction submission failed'), rejected() /* (it has passed it on all the same) */]) {
    const io = memoryWorld(), bank = new Bank(io), d = new PayDevice(bank); let armed = false, n = 0; edit(io, (w) => { w.landOnSubmit = false; });
    const get = d.pays.get.bind(d.pays); d.pays.get = async (k: string) => { if (armed) { const i = n++; if (always ? i >= from : i === from) throw new Error('UnknownError: it failed for a moment'); } return get(k); };
    const s = await d.pay({ handing: () => { armed = true; }, submit: { then: (_: unknown, no: (e: unknown) => void) => no(lost) } } as any); const r: any = await s.transfer({ paymentId: 'order 7', outputs: [{ kind: 'unshielded', type: NIGHT, value: 5n, recipient: 'bob' }] as any }); armed = false;
    if (d.handed.length) { went++; assert.notEqual(r.status, 'not-sent', `read ${from + 1}${always ? ' and all after it' : ''}: "${r.advice?.code}" ${r.advice?.text}`); } s.stop();
  } assert.ok(went > 0);
});
let bad = 0; for (const [name, f] of tests) try { await f(); console.log(`ok ${name}`); } catch (e) { bad++; console.log(`FAILED ${name}\n${(e as Error).stack?.split('\n').slice(0, 8).join('\n')}`); }
console.log(bad ? `form-read unit: ${bad} of ${tests.length} FAILED` : `form-read unit: all ok (${tests.length})`); process.exit(bad ? 1 : 0);
