// What a sentence says has to be true, and what it asks for must not harm: the same request pressed in two tabs (I352), every sentence that says "press again" (I353), every sentence that says
// that nothing was sent or changed (I354, I355), the way back after the app itself removed the private state (I356), a clock that was set back (I357), a first press of "I am new" that was cut off (I358).
//      node test/says.unit.ts [part of a name]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { inspect } from 'node:util';
import { ACTS, KEY, OTHER, PayDevice, SPEC, World, api, block, expire, textCode, codeOf, noDust, rawVault, rejected, sentence, until, upgraded, wait, type Act, type Page } from './situations.fixture.ts';
import { find } from './steps.fixture.ts';
import { node196 } from './transfer.fixture.ts';
import { bare as bareText } from './start.fixture.ts';
import { ADVICE_CODES, SAY, NOTE, textOf } from '../start/advice.ts';
import { X } from './situations.x.ts';

const only = process.argv[2], tests: [string, () => Promise<void>][] = [], test = (name: string, f: () => Promise<void>) => { if (!only || name.includes(only)) tests.push([name, f]); };
const act = (row: string): Act => ACTS.find((a) => a.row === row)!, cell = () => ({ say() {}, also() {}, limit() {}, hits: 0 }) as any;
const begin = async (row: string, timing: Record<string, number> = {}) => { const x = new X({ ...act(row), timing: { ...act(row).timing, ...timing } }, cell()); await x.start(); return x; };
const tab = async (x: X): Promise<Page> => { const p = await x.w.page(x.p.d, { timing: x.a.timing }); await x.a.prep(x.w, p, false); return p; };
/** Does this sentence, as it stands, ask for another press of the request it is about? ("only if you want one more" is a wish of its own.) */
const asksAgain = (r: any) => r.sendAgain === true;
const its = (p: Page, n: number) => p.s.rows.slice(n).filter((r) => r.advice.kind === 'show');

// ---------------------------------------------------------------- I352
for (const row of ['call', 'plain', 'batch', 'deploy', 'key']) for (const at of ['prove', 'window'] as const) for (const gap of [1, 6_000]) test(`I352: ${row}, the same in a second tab while the first ${at === 'prove' ? 'proves' : 'waits for the wallet'} (${gap} ms): it hears that it went in, and doing what is said there does not do it twice`, async () => {
  const x = await begin(row), b = await tab(x); let go!: () => void; x.f[at] = new Promise<void>((r) => { go = r; }); const first = x.press(x.p, 1, { alone: false }); await wait(gap);
  const n = b.s.rows.length, r = await x.press(b, 1, { alone: false }); assert.equal(r.ok, false); assert.equal(r.status, 'waiting', codeOf(r)); assert.equal(asksAgain(r), false); go(); x.f[at] = undefined; assert.ok((await first).ok);
  await until('the second tab hears how it ended', () => its(b, n).length > 0, 8_000); const [said, ...more] = its(b, n); sentence(said.advice); assert.equal(more.length, 0, 'once'); assert.equal(said.sendAgain, false, said.advice.text); assert.equal(said.outcome, 'stored'); assert.notEqual(said.advice.code, 'previous-done');
  // pressed at once all the same: nobody knows whether that sentence was read, so this press is told as well, and only the one after it is a wish of its own
  const again = await x.press(b, 1, { alone: false }); assert.ok(row === 'key' || again.status === 'already-done', codeOf(again)); await x.end(b); const once = await x.a.press(x.w, b, 1); assert.ok(once.ok, codeOf(once)); assert.equal(x.sum(), 2 * x.a.labels(1).length); x.w.stop();
});
for (const row of ['call', 'plain', 'batch', 'deploy']) test(`I352: ${row}: the second tab was told, and its person says OK to it: the next press there is a wish of its own`, async () => {
  const x = await begin(row), b = await tab(x); let go!: () => void; x.f.prove = new Promise<void>((r) => { go = r; }); const first = x.press(x.p, 1, { alone: false }); await wait(50); const n = b.s.rows.length; await x.press(b, 1, { alone: false }); go(); x.f.prove = undefined; await first;
  await until('told', () => its(b, n).length > 0, 8_000); await (its(b, n)[0] as any).acknowledge(); assert.ok((await x.a.press(x.w, b, 1)).ok); assert.equal(x.sum(), 2 * x.a.labels(1).length); x.w.stop();
});
for (const row of ['call', 'plain', 'batch', 'deploy']) test(`I352: ${row}: pressed in the second tab before it hears anything: nothing goes`, async () => {
  const x = await begin(row), b = await tab(x); let go!: () => void; x.f.prove = new Promise<void>((r) => { go = r; }); const first = x.press(x.p, 1, { alone: false }); await wait(50); await x.press(b, 1, { alone: false }); go(); x.f.prove = undefined; assert.ok((await first).ok); await wait(150);
  const r = await x.press(b, 1, { alone: false }); assert.equal(r.ok, false, codeOf(r)); await wait(3_000); await x.end(b); x.w.stop();
});
for (const row of ['call', 'plain', 'batch', 'deploy']) test(`I352: ${row}: the first tab's request was not sent after all: the second tab hears that it may press, and that press goes`, async () => {
  const x = await begin(row), b = await tab(x); let no!: (e: Error) => void; x.f.prove = new Promise<void>((_, r) => { no = r; }); const first = x.press(x.p, 1, { alone: false }); await wait(50); const n = b.s.rows.length; await x.press(b, 1, { alone: false }); no(new Error('the proof server is gone')); assert.equal((await first).ok, false); x.f.prove = undefined;
  await until('told', () => its(b, n).length > 0, 8_000); const [said] = its(b, n); assert.deepEqual([said.advice.code, said.sendAgain], ['previous-done', true]); assert.ok((await x.press(b, 1, { alone: false })).ok); await x.end(b); x.w.stop();
});
// I811, I813: the first tab is through and says "checking", and another tab settles that very request at the moment the second tab looks: what it cannot look at then is no "over, press again"
for (const row of ['pay', 'key'] as const) test(`I811: ${row}: the second tab looks while another tab settles the request of the first one: not a word that it is over and was not sent, before it is known`, async () => {
  const x = await begin(row, { waitMs: 300 }), b = await tab(x); let go!: () => void; x.f.prove = x.f.window = new Promise<void>((r) => { go = r; }); x.w.later(); const first = x.press(x.p, 1, { alone: false }); await wait(50); const n = b.s.rows.length, r = await x.press(b, 1, { alone: false }); assert.equal(r.ok, false);
  // once it went, whoever asks for the lock under which a request is settled finds it with another tab
  const { locks } = x.p.d as any, ask = locks.request; let held = true; locks.request = function (name: string, o: any, f: any) { return held && x.w.all().length > 0 && o?.ifAvailable && (row === 'pay' ? /^call-guard:/ : /:authority:(?!.*:press$)/).test(name) ? Promise.resolve(f(null)) : ask.call(locks, name, o, f); }; go(); x.f.prove = x.f.window = undefined; await first; await wait(4_000); assert.deepEqual(its(b, n).map((y) => y.advice.code), [], 'said while it is not known'); held = false; x.w.later(false); block(x.w.io);
  await until('the second tab hears how it ended', () => its(b, n).length > 0, 60_000); assert.notEqual(its(b, n)[0].advice.code, 'previous-done'); const again = await x.press(b, 1, { alone: false }); assert.ok(row === 'key' || again.status === 'already-done', codeOf(again)); await x.end(b); x.w.stop();
});
for (const row of ['call', 'batch']) test(`I352: ${row}: another request in the first tab: the second hears that it may press, as before`, async () => {
  const x = await begin(row), b = await tab(x); let go!: () => void; x.f.prove = new Promise<void>((r) => { go = r; }); const first = x.press(x.p, 2, { alone: false }); await wait(50); const n = b.s.rows.length; await x.press(b, 1, { alone: false }); go(); x.f.prove = undefined; assert.ok((await first).ok);
  await until('told', () => its(b, n).length > 0, 8_000); assert.equal(its(b, n)[0].advice.code, 'previous-done'); assert.ok((await x.press(b, 1, { alone: false })).ok); await x.end(b, 1, 2); x.w.stop();
});
// I866: the first press ended with "checking", it landed, and the next request in that tab put its marker aside: nobody heard of it by a press yet. A second tab that pressed the same request meanwhile is not told "over, press again"
for (const row of ['call', 'batch']) for (const other of ['the same', 'another'] as const) test(`I866: ${row}: ${other} request landed and its marker lies aside when the other tab is through: the second tab hears ${other === 'the same' ? 'that it went in' : 'that it may press'}`, async () => {
  const x = await begin(row, { waitMs: 300 }), b = await tab(x), its_ = other === 'the same' ? 1 : 3; x.w.later(); assert.equal((await x.press(x.p, its_, { alone: false })).ok, false); x.w.later(false); block(x.w.io);
  let go!: () => void; x.f.prove = new Promise<void>((r) => { go = r; }); const next = x.press(x.p, 2, { alone: false }); await wait(200); const r = await x.press(b, 1, { alone: false }), n = b.s.rows.length; assert.equal(r.ok, false); assert.equal(r.status, 'waiting', codeOf(r)); go(); x.f.prove = undefined; await next;
  await until('told', () => its(b, n).some((y) => y.advice.code === 'previous-done' || y.detail?.includes('pressed here')), 8_000); const said = its(b, n).find((y) => y.advice.code === 'previous-done' || y.detail?.includes('pressed here'))!; assert.equal(said.advice.code, other === 'the same' ? 'saved' : 'previous-done', said.advice.text); assert.equal(said.sendAgain, other !== 'the same'); x.w.stop();
});
for (const row of ['call', 'plain', 'batch', 'deploy']) for (const gap of [0, 50]) test(`I352: ${row}: pressed twice on one page${gap ? '' : ' at once'}: the second press is not told to press again, and a press after the first one's result is a wish of its own`, async () => {
  const x = await begin(row); let go!: () => void; x.f.prove = new Promise<void>((r) => { go = r; }); const first = x.press(x.p, 1, { alone: false }); if (gap) await wait(gap); const r = await x.press(x.p, 1, { alone: false }); assert.equal(r.status, 'waiting');
  assert.ok(row === 'deploy' || [SAY.sameOpen.ko, SAY.sameOpen.en].includes(r.advice.text), r.advice.text); go(); x.f.prove = undefined; assert.ok((await first).ok); await wait(500); await x.end(); assert.ok((await x.a.press(x.w, x.p, 1)).ok); assert.equal(x.sum(), 2 * x.a.labels(1).length); x.w.stop();
});

// ---------------------------------------------------------------- I354, I355: "nothing was sent", "nothing was changed"
/** What the sentence claims, in both languages. */
const UNSENT = /\bnot sent\b|nothing (was|has been) sent|before it was sent|sent nothing|보내지 (않|못)|보낸 것은 없/i, UNCHANGED = /nothing (was |has )?(sent(,| or) )?changed|nothing (was )?(sent, )?changed|nothing was (saved|written or removed)|(data|state) did not change|is as it was|is unchanged|바뀌지 않았|바꾸지 않았|데이터는? 그대로(예요|이고)|쓰거나 지우지 않/i;
/** What a person has on this device: the private states and the signing keys, by their values (the notes of this path, whose names begin with "(", are not theirs). */
const has = async (p: Page): Promise<string> => {
  const v = rawVault(p.s.vault), out: string[] = []; for (const e of (await v.list()).entries) if (!e.privateStateId.startsWith('(')) out.push(`${e.contractAddress} ${e.privateStateId} ${inspect(await v.forContract(e.contractAddress).get(e.privateStateId).catch((x: Error) => x.name), { depth: 9 })}`);
  for (const a of [SPEC.contractAddress, OTHER]) out.push(`key ${a} ${inspect(await v.getSigningKey(a).catch((x: Error) => x.name))}`); return out.sort().join('\n');
};
const named = (name: string, message = name, more: object = {}) => Object.assign(new Error(message), { name }, more);
/** One error of every kind that a sentence of its own is made for. */
const KIND: [string, () => Error][] = [
  ['nothing known', () => new Error('out of the blue')], ['no network', () => new TypeError('Failed to fetch')], ['the setting', () => named('ConfigurationError', 'x', { code: 'MIDNIGHT_JS_G_CONFIGURATION_MISSING' })], ['an old browser', () => named('EnvironmentUnsupportedError', 'x', { code: 'MIDNIGHT_JS_G_ENVIRONMENT_UNSUPPORTED' })],
  ['the network is newer', () => upgraded()[0]], ['files gone', () => named('ZkArtifactFetchError', 'HTTP 404', { code: 'MIDNIGHT_JS_PR_ZK_ARTIFACT_NOT_SERVED' })], ['files down', () => named('ZkArtifactFetchError', 'x', { code: 'MIDNIGHT_JS_PR_ZK_ARTIFACT_FETCH_FAILED' })], ['other proofs', () => named('VerifierKeyMismatchError', 'x', { code: 'MIDNIGHT_JS_C_VERIFIER_KEY_MISMATCH' })],
  ['no contract', () => named('ContractNotFoundError', 'x', { code: 'MIDNIGHT_JS_C_CONTRACT_NOT_FOUND' })], ['a bug', () => named('InvariantViolationError', 'x', { code: 'MIDNIGHT_JS_G_INVARIANT_VIOLATED' })], ['no key of the recipient', () => named('ZswapOutputResolutionError', 'encryption public key for recipient', { code: 'MIDNIGHT_JS_C_ZSWAP_OUTPUT_UNRESOLVED' })],
  ['no signing keys kept', () => named('VaultSigningKeysOffError')], ['another tab', () => named('VaultRaceError')], ['the disk is full', () => named('QuotaExceededError')], ['the store broke', () => named('PrivateStateStorageError', 'x', { code: 'MIDNIGHT_JS_PR_PRIVATE_STATE_STORAGE_FAILED' })], ['another network', () => named('VaultNetworkError')],
  ['the prover is away', () => named('ProofServerError', 'x', { code: 'MIDNIGHT_JS_PR_PROOF_SERVER_UNAVAILABLE' })], ['the prover says no', () => named('ProofServerError', 'code="400"', { code: 'MIDNIGHT_JS_PR_PROOF_SERVER_REFUSED' })], ['the indexer is away', () => named('IndexerQueryError', 'x', { code: 'MIDNIGHT_JS_PR_INDEXER_QUERY_FAILED' })], ['the contract says no', () => new Error('failed assert: not now')], ['no dust', noDust],
];
interface Op { /** Before it: a page with a contract on it. */ on: boolean; fresh?: boolean; go(p: Page): Promise<any> }
const OPS: Record<string, Op> = {
  'joinAsNew()': { on: false, go: (p) => p.s.joinAsNew(SPEC, { votes: 0, secret: 's' }) }, 'join()': { on: true, go: (p) => p.s.join(SPEC) },
  'join() with a new version': { on: true, go: (p) => p.s.join(SPEC, { version: 1, migrate: (x: any) => ({ ...x, v: 1 }) } as any) },
  call: { on: true, go: (p) => p.c!.callTx.reveal(1n) }, 'a call with patchState': { on: true, go: (p) => p.c!.callTxWith({ patchState: (x: any) => ({ ...x, amount: 5n }) }).reveal(1n) },
  batch: { on: true, go: (p) => act('batch').press(null as any, p, 1) }, deploy: { on: true, go: (p) => act('deploy').press(null as any, p, 1) }, key: { on: true, go: (p) => act('key').press(null as any, p, 1) }, pay: { on: true, go: (p) => act('pay').press(null as any, p, 1) },
  'makeBackup()': { on: true, go: (p) => p.s.makeBackup() },
};
/** They are said where nothing can have been written yet, or by a test of their own. */
const KNOWN: Record<string, string> = {
  fileUnread: 'the file is read whole before anything of the restore starts (I359)',
  ...Object.fromEntries(['backup-other-account', 'backup-other-network', 'networkRestarted', 'olderFile', 'newerFile', 'storeDamaged', 'folderUnread', 'restoreUnreachable'].map((k) => [k, 'said before importBackup() has judged a single row; of a second envelope in the same press only while the first one brought nothing (I355, start/backup.ts restoreFrom)'])),
  ...Object.fromEntries(['versionWaits', 'versionHeld', 'versionPerson', 'versionPersonPart', 'migrateFailed', 'pageOld', 'olderStore', 'oldStore', 'oldStoreUnread'].map((k) => [k, 'asked before the value is written anew (test/version.unit.ts, test/older.unit.ts, test/before.unit.ts)'])),
  'authority-refused': 'of the key on the chain (test/authority.unit.ts)', 'authority-not-replaced': 'of the key on the chain (test/authority.unit.ts)', 'double-landing': 'of the value of this device, which a request of unknown outcome leaves alone (test/refused.unit.ts)', codeShown: 'of the code', olderStopped: 'backup-older, and another device goes on (test/sides.unit.ts)',
  olderCall: 'of the one contract it is about (its row is left out: test/start.backup.ts)', 'backup-forgotten': 'of the store of the app, not of this device', nothingStored: 'of the store of the app, not of this device', folderRefused: 'the envelope was not written; only the notes of the backup are touched', noFolderChosen: 'the person closed the window', storeOutElse: 'of the place of the backup: into() keeps it when the store gave no answer (test/earlier.unit.ts)', storeSmallElse: 'the same, where the store does not take the size of a request (test/whole.unit.ts I772)', fileUnsaved: 'saveFile threw before the place was noted (test/whole.unit.ts I773)',
};
const heard = new Set<string>(); // the claiming sentences the scenes below produced
async function claims(op: Op, where: 'find' | 'proof' | 'wallet' | `disk ${number}`, kind: () => Error): Promise<string[]> {
  const w = new World(), bad: string[] = []; let strike = false, p = await w.page(undefined, { env: { find: async (pr: any, o: any) => { if (strike && where === 'find') throw kind(); return find(pr, o); } } }); w.code = await w.p.ready(p.s); if (op.on) { await act('call').prep(w, p, true); }
  await wait(5); const had = await has(p), sent = new Set(w.all()), { life } = p.d, no = () => Promise.reject(kind()); let step = 0; strike = true;
  if (where === 'proof') p.f.prove = { then: (a: any, b: any) => no().then(a, b) }; if (where === 'wallet') p.f.window = { then: (a: any, b: any) => no().then(a, b) };
  if (where.startsWith('disk')) life.on = (what) => { if (what !== 'hand over' && what !== 'answered' && ++step >= Number(where.slice(5))) throw kind(); };
  const r = await op.go(p).catch((e: any) => ({ ok: false, thrown: e })); life.on = undefined; p.f.calm(); if (r.ok || !r.advice) { w.stop(); return bad; }
  const { text } = r.advice, now = await has(p), more = w.all().filter((id) => !sent.has(id)); w.stop();
  if (UNSENT.test(text) || UNCHANGED.test(text)) heard.add(textCode(text) ?? r.advice.code);
  if (op === OPS['joinAsNew()'] && now !== had && !text.includes(NOTE.newKept.ko) && !text.includes(NOTE.newKept.en)) bad.push(`"${text}" (${r.advice.code}): the first data is stored, and nobody says so`);
  if (UNCHANGED.test(text) && now !== had) bad.push(`"${text}" (${r.advice.code}), and the device holds other data than before:\n${had}\n→\n${now}`);
  if (UNSENT.test(text) && more.length) bad.push(`"${text}" (${r.advice.code}), and it was sent`); return bad;
}
for (const [name, op] of Object.entries(OPS)) for (const where of ['find', 'proof', 'wallet', 'disk 1', 'disk 3', 'disk 5', 'disk 8'] as const) {
  if ((where === 'find') !== /^join/.test(name) && !where.startsWith('disk')) continue;
  test(`I354: ${name}, stopped at ${where} by every kind of error: whatever is said about what was sent or changed is so`, async () => {
    const bad: string[] = []; for (const [k, kind] of KIND) bad.push(...(await claims(op, where, kind)).map((x) => `${k}: ${x}`)); assert.equal(bad.length, 0, `${bad.length} untrue:\n${bad.slice(0, 3).join('\n')}`);
  });
}
// a restore, for what it says it left alone: this device went on by itself or not, the other one as well or not (or has a request under way), and there is a second contract it has not got
for (const here of ['nothing', 'the first', 'the first, and went on']) for (const there of ['no more', 'went on', 'under way', 'from before']) for (const second of [false, true]) for (const cut of [0, 1, 2, 3, 5, 8, 12]) test(`I355: restoreBackup(): this device has ${here}; the backup: ${there}${second ? ', and a second contract' : ''}${cut ? `; the disk fails at write ${cut}` : ''}: "nothing was changed" is so`, async () => {
  const w = new World(), p = await w.page(); w.code = await w.p.ready(p.s); await act('call').prep(w, p, true); const file = async () => { const m = await p.s.makeBackup(); assert.ok(m.ok); return m.file; }, one = await file();
  const d = new PayDevice(w.bank, w.deploys), q = await w.page(d); if (here !== 'nothing') { const r = await q.s.restoreBackup(one, w.code); assert.ok(r.ok, r.advice.code); await p.s.takeOver(); await act('call').prep(w, p, false); }
  const goOn = async () => { if (here.endsWith('went on')) { const t = await q.s.takeOver(); assert.ok(t.ok, t.advice.code); await act('call').prep(w, q, false); assert.ok((await q.c!.callTx.reveal(7n)).ok); } }; if (there !== 'from before') { await goOn(); if (here !== 'nothing') { await p.s.takeOver(); await act('call').prep(w, p, false); } }
  if (second) assert.ok((await p.s.joinAsNew({ ...SPEC, contractAddress: OTHER }, { votes: 0, secret: 's' })).ok); if (there === 'went on') { const r = await p.c!.callTx.reveal(1n); assert.ok(r.ok, codeOf(r)); } if (there === 'under way') { w.later(); void p.c!.callTx.reveal(1n).catch(() => {}); await until('under way', () => w.all().length > (here.endsWith('went on') ? 1 : 0)); }
  const two = await file(); if (there === 'from before') await goOn(); const had = await has(q); let n = 0; if (cut) q.d.life.on = () => { if (++n >= cut) throw named('QuotaExceededError'); }; const r = await q.s.restoreBackup(two, w.code); q.d.life.on = undefined; const now = await has(q); w.stop(); heard.add(textCode(r.advice.text) ?? r.advice.code);
  if (UNCHANGED.test(r.advice.text)) assert.equal(now, had, `"${r.advice.text}"`);
});
for (const reads of [0, 1, 2, 3, 4]) test(`I355: the other device writes in the middle of a restore from the store, and ${reads} reads later the store is gone: what was restored is not denied`, async () => {
  const w = new World(), p = await w.page(); w.code = await w.p.ready(p.s); await act('call').prep(w, p, true); await wait(120);
  const d = new PayDevice(w.bank, w.deploys), its = w.p.shelf.for(), q = await w.page(d, { opts: { backupStore: { ...its, get: async (id: string) => { if (raced && n++ >= reads) throw new Error('the store is gone'); return its.get(id); }, put: async (...a: [any, any, any]) => { if (!raced) { const r = await p.c!.callTx.reveal(1n); assert.ok(r.ok, codeOf(r)); await wait(60); raced = true; } return its.put(...a); } } } }); let raced = false, n = 0;
  const had = await has(q), r = await q.s.restoreBackup(null, w.code), now = await has(q); w.stop(); assert.ok(raced); assert.notEqual(now, had); assert.equal(UNCHANGED.test(r.advice.text), false, r.advice.text); assert.equal(r.ok, true, r.advice.text);
});
test('I355: two requests both landed (the wallet had said it refused one), and a third is pressed: it is told that this one was not sent and nothing was changed, and that is so (I403)', async () => {
  const x = await begin('call'); x.w.later(); x.f.relayed = () => { throw rejected(); }; assert.equal((await x.press()).ok, false); x.calm(); await wait(40); assert.ok((await x.a.press(x.w, x.p, 2)).ok); await wait(40); block(x.w.io);
  const had = await has(x.p), sent = x.w.all().length, r: any = await x.a.press(x.w, x.p, 3); assert.equal(r.ok, false); assert.ok([SAY.twiceOther.ko, SAY.twiceOther.en].includes(bareText(r.advice.text)), `${codeOf(r)}: ${r.advice.text}`); heard.add('twiceOther');
  assert.equal(await has(x.p), had); assert.equal(x.w.all().length, sent); assert.equal(x.sum(3), 0); assert.equal(r.sendAgain, false); assert.deepEqual([x.sum(1), x.sum(2)], [1, 1]); x.w.stop();
});
test('I355: every sentence that says that nothing was changed is one the scenes above heard, or is listed here with why it is so', async () => {
  const said = [...ADVICE_CODES.map((c) => [c, textOf(c, 'ko'), textOf(c, 'en')]), ...Object.entries(SAY).map(([k, v]) => [k, v.ko, v.en])].filter(([, ko, en]) => UNCHANGED.test(ko) || UNCHANGED.test(en)).map(([k]) => k), open = said.filter((k) => !heard.has(k) && !(k in KNOWN)), old = Object.keys(KNOWN).filter((k) => !said.includes(k));
  if (!only || only === 'I35') assert.equal(open.join(' '), ''); assert.deepEqual(old, [], 'listed, and they say it no more');
});

// ---------------------------------------------------------------- I353: "press again"
/** The sentence asks for another press of something, in either language. */
const AGAIN = /\b(again|once more|anew)\b|다시 (해|눌러|누르)|한 번 (더|만 더)|다시 (한|요청)/i;
/** The sentences of it that ask for it now: not "do not send it again", "press again only if you want one more", "you are asked again". */
const NOT_NOW = /\bdo not\b|\bdoes not\b|\bcannot\b|no need|not help|ends the same way|only if|\bif it (says|happens)|not be asked|by itself|지 말고|지 마|않아도|만 더 원하|더 원할 때만|그대로 다시 눌러도|다시 해도 같/i;
const asks = (text: string) => text.split(/(?<=[.;?!])\s/).some((s) => AGAIN.test(s) && !NOT_NOW.test(s));
const heardAgain = new Set<string>(), all = (why: string, ...keys: string[]) => Object.fromEntries(keys.map((k) => [k, why]));
const NO_HARM: Record<string, string> = {
  ...all('of the data the app removed: the button is a restore, not a request (I356)', 'removedHere'),
  ...all('of the data of another account: it asks to connect that one and to open the page (I610)', 'underOther'),
  ...all('of the backup, a restore, or opening the page: no request goes by it, and a second time does what the first one was to do', 'nothingToBackUp', 'doneSomewhere', 'join-failed', 'storage-unavailable', 'store-other-network', 'backup-failed', 'auto-backup-paused', 'backup-code-wrong', 'backup-store-unreachable', 'backup-forgotten', 'backup-parted', 'restore-unfinished', 'backup-unreadable',
    'backup-code-typo', 'backup-other-account', 'backup-other-network', 'pressAgain', 'stillOn', 'backupHeld', 'backupHeldUnsent', 'restoreWaits', 'restoreWaitsUnsent', 'restoreAsks', 'restoreHeld', 'otherTabBackup', 'refusedLandedFirst', 'olderCall', 'partedStopped', 'networkReset', 'networkMoved', 'storeOutElse', 'storeWays', 'storeWait', 'folderRefused', 'folderSmall', 'fileUnsaved', 'noFolderChosen', 'notShared', 'codeShown', 'codeAgain',
    'apart', 'leftBehind', 'folderUnread', 'notInFolder', 'restoreUnreachable', 'notForgotten', 'newerFile', 'storeOff', 'requestEnded', 'downNow'),
  ...all('stopped for the backup, before anything is made (gated(): test/backup-first.unit.ts, test/folder.unit.ts)', 'backup-first', 'confirmFirst', 'fileFirst', 'fileNotSaved', 'notWritten', 'storeLost', 'otherLost', 'unreadBeside'),
  'backup-gap': 'it says itself when a press would do it twice',
  ...all('the wallet said it before it had the bytes, or was asked before the proof: nothing was handed over (test/precheck.unit.ts, test/wallet-window.unit.ts)', 'tooLate', 'clockBehind', 'noDustNow', 'lockedNotSent', 'connectAgain', 'siteRemoved', 'walletOtherNetwork', 'walletSyncing', 'walletNetwork', 'accountUnknown', 'proverBusy', 'notSentWhy', 'walletSyncs'),
  ...all('the wallet had the bytes: the next press asks the chain about them first (I47, test/refused.unit.ts)', 'lockedRefused', 'fundsRefused', 'refusedOrStopped'),
  ...all('this device never handed it over, and the sentence says to look at the other one first; the backup stops the press where another device went on (I740, F740)', 'neverSent', 'deployNeverSent'), payElsewhereRow: 'as payElsewhere (I746: test/parted.unit.ts)', payElsewhereRowAt: 'as payElsewhere (I791: test/parted.unit.ts)',
  walletPassed: 'after a cancel, and what was cancelled is never sent (I54)', cancelAgain: 'of the cancel button',
  ...all('the same press sends that one on, another waits until it is settled (test/deploy-same.unit.ts, test/unread-once.unit.ts)', 'deployWaits', 'deployUnread'),
  ...all('the same transaction is sent on, not another one (test/again.unit.ts, test/transfer.unit.ts)', 'handOverRefused', 'refusedNotOnNow' /* test/identity.unit.ts I542 */, 'carriedUnsent', 'carriedUnsentOther', 'deployHandOverRefused' /* test/deploy.unit.ts */, 'deployCarried' /* test/stress.back.unit.ts I424 */, 'payNodeRefused', 'payCarried' /* test/earlier.unit.ts */, 'payUnsent' /* I740 */), 'steps-left': 'steps() leaves out what is done', payElsewhere: 'nothing goes from here while the transaction of the other device can land, and what did land is taken over (I404: test/parted.unit.ts follows it: paid once)', payGone: 'by the chain it can land no more; a payment of one paymentId goes once', payPart: 'only of the button "OK"', deployGone: 'by the chain it can land no more',
  ...all('this one was not sent, and it is said that another one is there: another press is one more of it, as a wish (I141, I352)', 'previous-done', 'previous-call-open', 'sameElsewhere', 'earlierLandedHeld', 'earlierLandedMore', 'earlierLandedUnknown', 'deployHeld', 'deployHeldOther', 'refusedLandedOther', 'stepsOther'),
  versionPersonPart: 'it says to look first at what was done, and the request is over with the "OK" beside it (I865, test/crossed.unit.ts)',
  deployOpen: 'only for a different deployment, and once the one before is over (test/whole.unit.ts I774)',
  ...all('only once the check is over', 'refusedMayLand', 'refusedMayLandUnknown'), earlierGivenUp: 'the next press asks the chain about it first (I47)', 'authority-not-replaced': 'a key is replaced from the one that is there: twice is not possible', keyNotOpened: 'nothing was made, and a key is replaced from the one that is there (test/oldstore.unit.ts follows it)',
};
/** What goes wrong at a press: before the wallet, in its window, with the bytes in its hand, after it relayed them (and the block comes at once, or only later). */
const WRONG: [string, (x: X) => void][] = [
  ...KIND.flatMap(([k, e]): [string, (x: X) => void][] => [[`proof: ${k}`, (x) => { x.f.prove = { then: (a: any, b: any) => Promise.reject(e()).then(a, b) }; }], [`window: ${k}`, (x) => { x.f.window = { then: (a: any, b: any) => Promise.reject(e()).then(a, b) }; }]]),
  ...(['Rejected', 'PermissionRejected', 'InternalError', 'InvalidRequest', 'Disconnected'] as const).flatMap((c): [string, (x: X) => void][] => [[`window: ${c}`, (x) => { x.f.window = { then: (a: any, b: any) => Promise.reject(api(c, 'as the wallet says')).then(a, b) }; }], [`in the wallet's hand: ${c}`, (x) => { x.f.submit = () => { throw api(c, 'as the wallet says'); }; }],
    [`relayed, then ${c}`, (x) => { x.f.relayed = () => { throw api(c, 'as the wallet says'); }; }], [`relayed, then ${c}, and the block comes later`, (x) => { x.w.later(); x.f.relayed = () => { throw api(c, 'as the wallet says'); }; }]]),
  ['refused by the node', (x) => { x.f.submit = () => { throw node196(); }; }], ['relayed, then nothing known', (x) => { x.f.relayed = () => { throw new Error('out of the blue'); }; }], ['relayed, no answer', (x) => { x.w.later(); x.f.answer = new Promise(() => {}); }], ['the wallet is locked', (x) => { x.f.status = { status: 'disconnected' }; }], ['no DUST', (x) => { x.f.dust = { balance: 0n, cap: 10n }; }], ['another account', (x) => { x.f.account = 'ff'.repeat(32); }], ['another network', (x) => { x.f.status = { status: 'connected', networkId: 'preview' }; }],
];
for (const row of ['call', 'plain', 'batch', 'deploy', 'key', 'pay', 'steps']) for (const [what, wrong] of WRONG) test(`I353: ${row}: ${what}: pressed again as often as the sentence says so, at once and after a block, and it is not in effect twice`, async () => {
  const x = await begin(row), account = x.f.account; wrong(x); let r = await x.a.press(x.w, x.p, 1); if (row === 'steps' && x.a.nth) x.cell.hits++;
  for (let i = 0; i < 4 && !r.ok; i++) { const { text } = r.advice; if (AGAIN.test(text)) heardAgain.add(textCode(bareText(text)) ?? r.advice.code); if (!r.sendAgain && !asks(text)) break; x.calm(); if (i % 2) block(x.w.io); x.w.later(i === 0); x.f.account = account; r = await x.a.press(x.w, x.p, 1); assert.ok(x.sum() <= x.a.labels(1).length, `in effect ${x.sum()} times after "${codeOf(r)}"`); }
  block(x.w.io); await wait(30); await x.p.s.recover(); const c = x.a.count(x.w, 1); assert.ok(c.every((n) => n <= 1), `in effect ${c} times`); x.w.stop();
});
for (const row of ['call', 'plain', 'batch', 'deploy', 'key', 'pay', 'steps']) for (const end of ['cancelled', 'did not land'] as const) test(`I353: ${row}: ${end}: pressed again as it says, and it is there once`, async () => {
  const x = await begin(row, end === 'cancelled' ? { stallMs: 30 } : {}); if (end === 'cancelled') { x.f.window = new Promise(() => {}); const r = x.a.press(x.w, x.p, 1); await x.cancel(); const { advice } = await r; heardAgain.add(textCode(bareText(advice.text)) ?? advice.code); x.calm(); }
  else { await x.cut('before'); x.w.later(); expire(x.w.io); await x.again(); for (const r of x.p.s.recovered) if (asks(r.advice.text)) heardAgain.add(textCode(bareText(r.advice.text)) ?? r.advice.code); x.calm(); }
  await x.follow(); x.w.stop();
});
const hears = (r: any, key: keyof typeof SAY) => { assert.equal(r.ok, false); assert.ok([SAY[key].ko, SAY[key].en].includes(bareText(r.advice.text)), r.advice.text); heardAgain.add(key); };
for (const row of ['deploy', 'key'] as const) for (const end of ['stopped there', 'the browser is closed', 'it goes in'] as const) test(`I353: ${row} runs in another tab, and ${end}: this press is told to wait for it; followed, it is there once`, async () => {
  const x = await begin(row, { stallMs: 30 }), b = await tab(x); let go!: () => void; x.f.window = new Promise<void>((r) => { go = r; }); const first = x.a.press(x.w, x.p, 1); void first.catch(() => {}); await wait(20); const n = b.s.rows.length, r = await x.a.press(x.w, b, 1); hears(r, row === 'deploy' ? 'deployRunning' : 'authorityRunning'); assert.equal(asksAgain(r), false);
  if (end === 'it goes in') { go(); assert.ok((await first).ok); await until('told', () => its(b, n).length > 0, 8_000); assert.equal(its(b, n)[0].sendAgain, false); }
  else { if (end === 'stopped there') await x.cancel(); else { await x.again(); x.calm(); } x.f.window = undefined; const again = await x.a.press(x.w, end === 'stopped there' ? b : x.p, 1); assert.ok(again.ok, codeOf(again)); }
  assert.equal(x.sum(), 1); x.w.stop();
});
test('I353: every sentence that asks for another press is one the scenes above heard and followed, or is listed here with why another press does no harm', async () => {
  const said = [...ADVICE_CODES.map((c) => [c, textOf(c, 'ko'), textOf(c, 'en')]), ...Object.entries(SAY).map(([k, v]) => [k, v.ko, v.en])].filter(([, ko, en]) => asks(ko) || asks(en)).map(([k]) => k), open = said.filter((k) => !heardAgain.has(k) && !(k in NO_HARM)), old = Object.keys(NO_HARM).filter((k) => !said.includes(k));
  if (!only || only === 'I35') assert.equal(open.join(' '), ''); assert.equal(old.join(' '), '', 'listed, and they do not ask for it');
});

// ---------------------------------------------------------------- I356: the app removed the private state
const REMOVES: Record<string, (v: any) => Promise<void>> = { 'remove()': (v) => v.forContract(SPEC.contractAddress).remove(SPEC.privateStateId), 'clear()': (v) => v.forContract(SPEC.contractAddress).clear(), 'clearAll()': (v) => v.clearAll(), 'clearAll(), and the signing key': async (v) => { await v.getSigningKey(SPEC.contractAddress); await v.clearAll(); await v.removeSigningKey(SPEC.contractAddress); } };
const stateOf = async (p: Page): Promise<any> => rawVault(p.s.vault).forContract(SPEC.contractAddress).get(SPEC.privateStateId), keyOf = async (p: Page): Promise<any> => rawVault(p.s.vault).getSigningKey(SPEC.contractAddress);
/** A person with one request done, a good file of that moment, and then the app removed everything; the page is opened again. */
const removed = async (how: string, store = true) => { const x = await begin('call'); assert.ok((await x.press()).ok); await wait(120); const made = await x.p.s.makeBackup(); assert.ok(made.ok); const key = await keyOf(x.p); assert.ok(key); await REMOVES[how](x.p.s.vault); await wait(1_600); await x.again({ attach: false }); assert.equal(await stateOf(x.p), null); return { x, file: made.file, key, store }; };
const goesOn = async (x: X, p: Page, key: unknown) => { assert.deepEqual([(await stateOf(p))?.votes, (await stateOf(p))?.secret], [1, 's']); assert.deepEqual(await keyOf(p), key); await act('call').prep(x.w, p, false); const r = await x.press(p, 2); assert.ok(r.ok, codeOf(r)); x.w.stop(); };
for (const how of Object.keys(REMOVES)) {
  test(`I356: ${how} by the app, then join(): the sentence offers the data back, its "OK" brings it, and requests go on`, async () => {
    const { x, key } = await removed(how), j: any = await x.p.s.join(SPEC); assert.equal(j.ok, false); assert.equal(j.advice.code, 'state-missing'); sentence(j.advice); assert.equal(typeof j.acknowledge, 'function', j.advice.text); assert.match(j.advice.text, /"OK"|"확인"/); await j.acknowledge(); await goesOn(x, x.p, key);
  });
  for (const from of ['the store', 'the file', 'the file, before any join()'] as const) test(`I356: ${how} by the app, then restoreBackup() from ${from}: it is back, and it says so`, async () => {
    const { x, file, key } = await removed(how); if (!from.includes('before')) assert.equal((await x.p.s.join(SPEC)).ok, false); const r = await x.p.s.restoreBackup(from === 'the store' ? null : file, x.w.code); assert.equal(r.ok, true); assert.equal(r.advice.code, 'restored', r.advice.text); sentence(r.advice); await goesOn(x, x.p, key);
  });
  test(`I356: ${how} by the app; a device with nothing and the code alone: it is told that the backup has not got it, and an older file brings it`, async () => {
    const { x, file } = await removed(how); const o: any = await x.p.s.joinAsNew({ ...SPEC, contractAddress: OTHER }, { votes: 0, secret: 's' }); assert.ok(o.ok); await wait(3_000); // (that is when the removal reaches the store)
    const q = await x.w.page(new PayDevice(x.w.bank, x.w.deploys)), r = await q.s.restoreBackup(null, x.w.code); assert.ok(r.ok, r.advice.text); assert.equal(await stateOf(q), null);
    const j: any = await q.s.join(SPEC); assert.equal(j.ok, false); assert.ok([SAY.removedThere.ko, SAY.removedThere.en].includes(j.advice.text), j.advice.text); const t = await q.s.restoreBackup(null, x.w.code); assert.ok([SAY.removedThere.ko, SAY.removedThere.en].includes(t.advice.text), t.advice.text); const y = await q.s.restoreBackup(file, x.w.code); assert.equal(y.advice.code, 'restored', y.advice.text); assert.equal((await stateOf(q))?.votes, 1);
    await act('call').prep(x.w, q, false); let z = await x.press(q, 2); if (!z.ok) { assert.equal(z.advice.code, 'backup-gap', codeOf(z)); z = await x.press(q, 2); } assert.ok(z.ok, codeOf(z)); x.w.stop();
  });
}
// I551: the same look of it, and not the app: a request that landed left no private state. Nothing brings the state from before it back, for that would undo it here and not on the chain
for (const from of ['the file', 'the file, before any join()', 'the store', 'the store, before any join()', 'the file, on a device with nothing', 'the button', 'the button, after the app wrote over it'] as const) test(`I551: a request that landed left nothing; then ${from}: the state from before it does not come back, and it is said why`, async () => {
  const x = await begin('call'); assert.ok((await x.press()).ok); await wait(120); const made: any = await x.p.s.makeBackup(); assert.ok(made.ok); if (from.includes('wrote over')) { const st = x.p.s.vault.forContract(SPEC.contractAddress as any), had: any = await st.get(SPEC.privateStateId!); await st.set(SPEC.privateStateId!, { ...had, note: 'n' }); }
  x.p.f.nextState = () => null as any; const r: any = await x.a.press(x.w, x.p, 2); assert.ok(r.ok, codeOf(r)); x.p.f.nextState = undefined; await wait(3_000); const landed = x.w.all().length; await x.again({ attach: false }); let q = x.p; assert.equal(await stateOf(q), null);
  if (from.includes('device with nothing')) { q = await x.w.page(new PayDevice(x.w.bank, x.w.deploys)); const y = await q.s.restoreBackup(null, x.w.code); assert.ok(y.ok, y.advice.text); }
  const ended = (a: any) => { sentence(a); assert.ok([SAY.requestEnded.ko, SAY.requestEnded.en].includes(bareText(a.text)), a.text); }, joins = async () => { const j: any = await q.s.join(SPEC); assert.equal(j.ok, false); assert.equal(j.advice.code, 'state-missing'); ended(j.advice); assert.equal(j.acknowledge, undefined); };
  if (!from.includes('before')) await joins(); if (!from.includes('button')) { const y = await q.s.restoreBackup(from.includes('store') ? null : made.file, x.w.code); if (!from.includes('before')) ended(y.advice); else assert.notEqual(y.advice.code, 'restored', y.advice.text); } assert.equal(await q.s.undoChange(SPEC), false);
  assert.equal(await stateOf(q), null, 'the state from before the request is back'); await joins(); assert.equal(x.w.all().length, landed); const j: any = await q.s.joinAsNew(SPEC, { votes: 0, secret: 's' }); assert.ok(j.ok, j.advice?.text); x.w.stop();
});
test('I356: removed while a request is under way: the "OK" brings the data back and the request is saved on it', async () => {
  const x = await begin('call'); x.w.later(); const r = x.press(x.p, 1, { alone: false }); await until('sent', () => x.w.all().length > 0); await REMOVES['clearAll()'](x.p.s.vault); await x.again({ attach: false }); const j: any = await x.p.s.join(SPEC); assert.equal(typeof j.acknowledge, 'function', j.advice?.text); await j.acknowledge(); block(x.w.io); void r.catch(() => {});
  await act('call').prep(x.w, x.p, false); await x.p.s.recover(); await until('saved', async () => (await stateOf(x.p))?.votes === 1); x.w.stop();
});
test('I356: "I am new" after the app removed the data starts anew, as it says', async () => { const { x } = await removed('clearAll()'); const j = await x.p.s.joinAsNew(SPEC, { votes: 0, secret: 'new' }); assert.ok(j.ok); assert.equal((await stateOf(x.p)).secret, 'new'); x.w.stop(); });

// ---------------------------------------------------------------- I357: the clock of the device was set back between two requests
const setBack = (ms: number) => { const D = Date; class Back extends D { constructor(...a: any[]) { super(...((a.length ? a : [D.now() - ms]) as [any])); } static now() { return D.now() - ms; } } globalThis.Date = Back as any; return () => { globalThis.Date = D; }; };
/** The page dies with the answer of the wallet to that press: nobody was told how it ended. */
const untold = async (x: X, lands: boolean) => { x.w.later(!lands); await x.cut('landed'); if (!lands) expire(x.w.io); x.w.later(false); };
for (const row of ['call', 'plain', 'batch', 'deploy']) for (const back of [0, 3_600_000]) {
  test(`I357: ${row}: it did not land, was pressed again${back ? ' after the clock was set back' : ''} and landed, and nobody was told: the last thing said of it is that it is there, and nobody is told to do it again`, async () => {
    const x = await begin(row); await untold(x, false); await x.again(); assert.deepEqual(x.p.s.recovered.map((r) => r.advice.code), ['did-not-land']); const undo = setBack(back);
    try { await untold(x, true); await x.again(); const rs = x.p.s.recovered; assert.ok(rs.length); assert.ok(rs.every((r) => r.advice.code !== 'did-not-land' && !r.sendAgain), rs.map((r) => `${r.advice.code} ${r.pressedAt}`).join(' | ')); assert.equal(rs.at(-1)!.outcome, 'stored'); await x.again(); assert.ok(x.p.s.recovered.every((r) => !r.sendAgain)); await x.end(); } finally { undo(); } x.w.stop();
  });
}
for (const row of ['call', 'batch']) for (const back of [0, 3_600_000]) test(`I357: ${row}: one landed and nobody was told, another one${back ? ' after the clock was set back' : ''} did not land: that is the last thing said, and it stays said`, async () => {
  const x = await begin(row); await untold(x, true); await x.again(); const undo = setBack(back);
  try { const r = await x.a.press(x.w, x.p, 2); void r; x.w.later(); await x.cut('landed', 2); expire(x.w.io); x.w.later(false); for (let i = 0; i < 2; i++) { await x.again(); const rs = x.p.s.recovered; assert.equal(rs.at(-1)?.advice.code, 'did-not-land', rs.map((q) => `${q.advice.code} ${q.pressedAt}`).join(' | ')); } } finally { undo(); } x.w.stop();
});

// ---------------------------------------------------------------- I358: "I am new", pressed by somebody who is not, and the page dies in the middle of it
for (let cut = 0; cut < 14; cut++) for (const fail of [false, true]) test(`I358: joinAsNew() of a person who has a backup ${fail ? 'fails' : 'dies'} at write ${cut + 1}: the restore after it brings the backup, without a question`, async () => {
  const x = await begin('call'); assert.ok((await x.press()).ok); await wait(100); const d = new PayDevice(x.w.bank, x.w.deploys); let q = await x.w.page(d); d.life.steps.length = 0; if (fail) { let n = 0; d.life.on = () => { if (n++ === cut) throw new Error('the disk said no'); }; } else d.life.at = cut;
  await q.s.joinAsNew(SPEC, { votes: 0, secret: 'new' }).catch(() => {}); const died = d.life.dead; d.life.on = undefined; d.life.at = Infinity; if (died) q = await x.w.again(q); const r = await q.s.restoreBackup(null, x.w.code); assert.equal(r.advice.code, 'restored', r.advice.text); assert.deepEqual([(await stateOf(q)).votes, (await stateOf(q)).secret], [1, 's']); x.w.stop();
});
test('I358: a first state that a request was made on is not taken for one nobody used', async () => {
  const x = await begin('call'); assert.ok((await x.press()).ok); await wait(100); const q = await x.w.page(new PayDevice(x.w.bank, x.w.deploys)), j = await q.s.joinAsNew(SPEC, { votes: 0, secret: 'new' }); assert.ok(j.ok); await rawVault(q.s.vault).forContract(SPEC.contractAddress).set(SPEC.privateStateId, { votes: 1, secret: 'new' });
  const r = await q.s.restoreBackup(null, x.w.code); assert.equal(r.advice.code, 'backup-parted'); assert.equal((await stateOf(q)).secret, 'new'); x.w.stop();
});

// ---------------------------------------------------------------- I359: a backup file that is too big, or that cannot be read to its end
test('I359: a file of more than 256 MB that is a whole backup is opened; one this browser cannot read to its end is not called damaged', async () => {
  const x = await begin('call'); assert.ok((await x.press()).ok); await wait(100); const made = await x.p.s.makeBackup(); assert.ok(made.ok); const text = await made.file.text(), blob = (more: object) => ({ size: 300 * 1024 * 1024, slice: (a: number, b: number) => ({ text: async () => text.slice(a, b) }), text: async () => text, ...more }) as unknown as Blob;
  const at = async (f: Blob) => { const q = await x.w.page(new PayDevice(x.w.bank, x.w.deploys)); return q.s.restoreBackup(f, x.w.code); }, own = [SAY.fileUnread?.ko, SAY.fileUnread?.en];
  assert.equal((await at(blob({}))).advice.code, 'restored'); for (const f of [blob({ text: async () => { throw new RangeError('Invalid string length'); } }), blob({ slice: () => ({ text: async () => { throw new Error('the file is gone'); } }) })]) { const r = await at(f); assert.equal(r.advice.code, 'backup-unreadable'); assert.ok(own.includes(r.advice.text), r.advice.text); }
  const film = { size: 3e9, read: 0, slice: () => ({ text: async () => 'RIFF' }), async text() { this.read++; return ''; } }; assert.ok(!own.includes((await at(film as unknown as Blob)).advice.text)); assert.equal(film.read, 0, 'a film is not read'); x.w.stop();
});

let failed = 0; for (const [name, f] of tests) try { await f(); console.log(`ok   ${name}`); } catch (e: any) { failed++; console.log(`FAIL ${name}\n     ${String(e.message ?? e).split('\n').slice(0, 12).join('\n     ')}`); if (process.env.TRACE) console.log(e.stack, e.cause?.stack ?? ''); }
console.log(`says: ${tests.length - failed} of ${tests.length}`); process.exit(failed || !tests.length ? 1 : 0);
