// I283: everything call-guard writes says which form it is of, and a form this version does not know is refused: nothing is written over it, nothing is sent, and the person is told. That is what
// lets a later version change a form: a page of this one that is still open, or opened from a cache, stops instead of reading it wrong. 0.2.0 is the first published version, so there is one form of each.
//   node test/format.unit.ts [part of a name]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import * as seal from '../src/seal.ts';
import { FileJournalStore, JournalUnreadableError } from '../src/index.ts';
import { openBox } from '../portable/index.ts';
import { sealPayload } from '../portable/inner.ts';
import { PayDevice, SPEC, World, codeOf, rawVault, sentence, textCode, wait, type Page } from './situations.fixture.ts';
import { PW } from './deploy.fixture.ts';

const only = process.argv[2], tests: [string, () => Promise<void>][] = [], test = (name: string, f: () => Promise<void>) => { if (!only || name.includes(only)) tests.push([name, f]); };
const { levelPrivateStateProvider } = await import('@midnightntwrk/midnight-js-level-private-state-provider') as any;
/** The rows of the vault itself, with nothing of call-guard between. */
const rows = (d: PayDevice, scope: string) => levelPrivateStateProvider({ midnightDbName: 'unit-dapp-call-guard@undeployed', privateStoragePasswordProvider: () => PW, accountId: scope, levelFactory: () => d.level }).forContract('0'.repeat(64));
const disk = async (w: World, d: PayDevice) => (await w.disk(d)).map((x: any) => `${x.key} ${x.value}`);
/** Until nothing of the page writes any more by itself. */
const still = async (w: World, d: PayDevice) => { for (let was = ''; ; await wait(120)) { const now = JSON.stringify(await disk(w, d)); if (now === was) return; was = now; } };
/** A person with a backup and one request done; `open`: another one under way. */
async function used(open = false) {
  const w = new World(), p = await w.page(); w.code = await w.p.ready(p.s); const j = await p.s.joinAsNew(SPEC, { votes: 0, secret: 's' }); assert.ok(j.ok); p.c = j.contract; assert.ok((await p.c.callTx.reveal(1n)).ok); await wait(30);
  if (open) { w.later(); assert.ok(!(await p.c.callTx.reveal(2n)).ok); await wait(30); } return { w, p, scope: p.s.vault.scope };
}
const leave = async (p: Page) => { p.s.stop(); p.closed = true; await wait(5); };

test('what is written carries its number: the store, a journal entry and its text, a backup with every value in it', async () => {
  const { w, p, scope } = await used(true); assert.equal((await rows(p.d, scope).get('cg~vault')).v, 2); const meta = await rawVault(p.s.vault).meta(SPEC.contractAddress, SPEC.privateStateId); assert.equal(meta.v, 2);
  const [text] = [...(p.d.journal as any).m.values()]; assert.match(text, /^cg2:/); const dir = mkdtempSync(path.join(tmpdir(), 'cg-form-')), files = new FileJournalStore(dir, PW), [e] = (await p.d.journal.list()).entries; assert.ok(e); await files.create(e); const box = JSON.parse(readFileSync(path.join(dir, `${e.key}.entry`), 'utf8'));
  assert.deepEqual([box.v, box.kdf], [3, 'pbkdf2-sha256']); assert.match(await seal.unseal(await seal.deriveKey(PW, readFileSync(path.join(dir, 'salt'), 'utf8').trim()), JSON.stringify(box)), /^cg2:/); rmSync(dir, { recursive: true, force: true });
  const f = await p.s.makeBackup(); assert.ok(f.ok); const outer = JSON.parse(await f.file.text()); assert.deepEqual([outer.format, outer.v, JSON.parse(outer.box).v], ['call-guard-backup', 2, 3]); const { payload } = await openBox(await f.file.text(), w.code) as any; assert.equal(payload.v, 2); assert.ok(payload.contracts.every((c: any) => c.points.every((x: any) => x.v === 2))); assert.match(payload.source.callGuard, /0\.2\.0$/); w.stop();
});
test('a journal entry of another form: the developer reads that another version wrote it, not that the password is wrong, and is not sent to discard()', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'cg-form-')), files = new FileJournalStore(dir, PW), key = 'k'.repeat(64); await files.create({ key, id: 'one', phase: 'built' } as any);
  const f = path.join(dir, readdirSync(dir).find((x) => readFileSync(path.join(dir, x), 'utf8').startsWith('{'))!), k = await seal.deriveKey(PW, readFileSync(path.join(dir, 'salt'), 'utf8').trim()), text = await seal.unseal(k, readFileSync(f, 'utf8')); assert.match(text, /^cg2:/);
  for (const other of [text.replace(/^cg2:/, 'cg9:'), text.replace(/^cg2:/, '')]) { writeFileSync(f, await seal.seal(k, other)); await assert.rejects(files.get(key), (e: any) => e instanceof JournalUnreadableError && /written by another version of call-guard/.test(e.message) && /password is right/.test(e.message) && !/wrong password|damaged file|removed with/.test(e.message)); }
  await assert.rejects(new FileJournalStore(dir, `${PW} other`).get(key), /wrong password or damaged file/); rmSync(dir, { recursive: true, force: true });
});
test('a store of another form: the page does not start, and a page that is open stops at its next request; not one row changes', async () => {
  for (const v of [1, 3, 99, '2', undefined]) {
    const { w, p, scope } = await used(); await still(w, p.d); const h = await rows(p.d, scope).get('cg~vault'); await rows(p.d, scope).set('cg~vault', { ...h, v }); const was = await disk(w, p.d), n = w.all().length;
    const r = await p.c!.callTx.reveal(2n); assert.deepEqual([r.ok, r.status, r.advice.code], [false, 'not-sent', 'app-outdated'], `v ${v}: ${codeOf(r)}`); sentence(r.advice); assert.equal(textCode(r.advice.text), 'pageOld'); await assert.rejects(p.s.vault.update(SPEC.contractAddress as any, SPEC.privateStateId!, () => ({ votes: 9 })), /another version of call-guard/);
    await assert.rejects((rawVault(p.s.vault) as any).record('backup', (cur: any) => ({ ...cur, at: 1 })), /another version of call-guard/, 'a record of its own is written as well');
    await leave(p); await assert.rejects(w.page(p.d), (e: any) => { assert.deepEqual([e.advice.code, textCode(e.advice.text)], ['app-outdated', 'pageOld']); sentence(e.advice); return true; });
    assert.equal(w.all().length, n); const now = await disk(w, p.d); assert.deepEqual([now.filter((x) => !was.includes(x)), was.filter((x) => !now.includes(x))].map((l) => l.map((x) => x.slice(0, 140))), [[], []], `v ${v}: something was written, or is gone`);
    await rows(p.d, scope).set('cg~vault', h); const q = await w.page(p.d), j = await q.s.join(SPEC); assert.ok(j.ok); assert.ok((await j.contract.callTx.reveal(2n)).ok, 'and nothing was lost'); w.stop();
  }
});
test('a journal entry of another form: no request goes past it, and it stays as it is', async () => {
  for (const [what, as] of [['no number', (t: string) => t.slice(4)], ['a later one', (t: string) => t.replace('cg2:', 'cg3:')], ['a tag that is not known', (t: string) => t.replace('{', '{"zz":{"$q":1},')]] as const) {
    const { w, p } = await used(true), m = (p.d.journal as any).m as Map<string, string>, [[key, text]] = [...m]; m.set(key, as(text)); const n = w.all().length; await leave(p);
    const q = await w.page(p.d), j: any = await q.s.join(SPEC), r: any = j.ok ? await j.contract.callTx.reveal(3n) : j; assert.ok(!r.ok, what); sentence(r.advice); assert.equal(w.all().length, n, `${what}: it was sent beside it`); assert.equal(m.get(key), as(text), `${what}: written over`);
    m.set(key, text); w.later(false); w.io.write({ ...w.io.read(), landed: { ...w.io.read().landed, ...Object.fromEntries(Object.keys(w.io.read().mempool).map((id, i) => [id, 90 + i])) }, mempool: {} }); await q.s.recover(); assert.equal((await rawVault(q.s.vault).forContract(SPEC.contractAddress).get(SPEC.privateStateId!)).votes, 2, 'read again by the version that knows it'); w.stop();
  }
});
test('the pieces: a journal in a folder whose box or text is of another form is unreadable by name, and its place is taken', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'cg-form-')), j = new FileJournalStore(dir, PW), e: any = { key: 'ab'.repeat(32), id: 'x', contractAddress: 'c', privateStateId: 'p', circuitId: 'x', phase: 'built', owner: { pid: 1, host: 'h', run: 'r' }, createdAt: 'now', updatedAt: 'now' }; await j.create(e);
  const file = path.join(dir, `${e.key}.entry`), good = readFileSync(file, 'utf8'), key = await seal.deriveKey(PW, readFileSync(path.join(dir, 'salt'), 'utf8').trim()), text = await seal.unseal(key, good);
  for (const bad of [JSON.stringify({ ...JSON.parse(good), v: 4 }), JSON.stringify({ ...JSON.parse(good), v: 2 }), await seal.seal(key, text.replace('cg2:', 'cg3:')), await seal.seal(key, text.slice(4))]) {
    writeFileSync(file, bad); await assert.rejects(j.get(e.key), JournalUnreadableError); await assert.rejects(j.put({ ...e, phase: 'submitting' }), JournalUnreadableError); await assert.rejects(j.remove(e.key, e.id), JournalUnreadableError); assert.equal(await j.create({ ...e, id: 'y' }), false); assert.equal(readFileSync(file, 'utf8'), bad); assert.deepEqual(readdirSync(dir).sort(), [`${e.key}.entry`, 'salt']);
  }
  rmSync(dir, { recursive: true, force: true });
});
test('a backup of a later form, whole or one value in it: this page is old, and nothing is stored; one of no form there ever was: no backup file', async () => {
  const { w, p } = await used(), f = await p.s.makeBackup(); assert.ok(f.ok); const text = await f.file.text(), { payload } = await openBox(text, w.code) as any, outer = (v: unknown) => JSON.stringify({ ...JSON.parse(text), v }), point = (v: number) => { const x = structuredClone(payload); x.contracts[0].points[0].v = v; return sealPayload(x, w.code); };
  for (const [file, says] of [[outer(3), 'newerFile'], [await point(3), 'newerFile'], [await point(4), 'newerFile'], [outer(1), undefined], [outer(undefined), undefined]] as const) {
    const d = new PayDevice(w.bank); w.disks.set(d, new Map()); const q = await w.page(d, { store: false }), r = await q.s.restoreBackup(file, w.code); assert.ok(!r.ok); sentence(r.advice); if (says) assert.deepEqual([r.advice.code, textCode(r.advice.text)], ['app-outdated', says]); else assert.equal(r.advice.code, 'backup-unreadable'); assert.equal((await q.s.vault.list()).entries.length, 0, 'something was stored');
  }
  // in the place of the backups: a later version of the app wrote there. This page stops, and does not write over it
  const [id] = [...w.p.shelf.data.keys()], later = JSON.stringify({ ...JSON.parse(w.p.shelf.data.get(id)!.text), v: 3 }); w.p.shelf.data.set(id, { text: later, version: 'later' }); const n = w.all().length, r = await p.c!.callTx.reveal(2n); assert.deepEqual([r.ok, r.status], [false, 'not-sent'], codeOf(r)); sentence(r.advice); assert.equal(w.all().length, n); assert.equal(w.p.shelf.data.get(id)!.text, later); w.stop();
});

for (const [name, f] of tests) { const t = performance.now(); try { await f(); console.log(`ok I283 ${name} (${Math.round(performance.now() - t)} ms)`); } catch (e) { console.log(`FAIL ${name}`); console.log(e); process.exitCode = 1; } }
