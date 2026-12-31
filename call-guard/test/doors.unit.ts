// I590: every door that takes a password or a passphrase, by a table: door x the form it was written under x the form it is typed in. A place in the sources that takes one and belongs to no door here is
// red too. The forms: composed (NFC), decomposed (NFD), and some of each, as the Vietnamese keyboard of Windows types: the hat with the vowel, the tone after it.
//   node test/doors.unit.ts [part of a name]
import './fast-kdf.ts';
import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { keyOf } from '../src/core/hash.ts';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { FileJournalStore } from '../src/journal/file.ts';
import { IndexedDbJournalStore } from '../src/journal/indexeddb.ts';
import { deriveKey, deriveTagKey, newSalt, seal, tagWith, unseal } from '../src/seal.ts';
import { exportBackup, fromVault, openBox, passwordOk } from '../portable/index.ts';
import { verifyContents } from '../portable/inner.ts';
import { idbCopies } from '../start/copies.ts';
import { fileCopies } from '../start/files.ts';
import { collectBundle } from '../support/bundle.ts';
import { ADDR_A, G1, env, open, type Env } from './vault.helpers.ts';
import { tempDir } from './tmp.ts';

const only = process.argv[2], red: string[] = []; let n = 0;
const part = async (name: string, fn: () => Promise<void>) => { if (only && !name.includes(only)) return; try { await fn(); n++; console.log(`ok ${name}`); } catch (e) { red.push(name); console.log(`not ok ${name}\n   ${String((e as Error)?.stack ?? e).split('\n').slice(0, 8).join('\n   ')}`); } };
const tones = '\u0300\u0301\u0303\u0309\u0323', mixed = (s: string) => [...s.normalize('NFC')].map((c) => { const d = [...c.normalize('NFD')], t = d.find((x) => tones.includes(x)); return t ? d.filter((x) => x !== t).join('').normalize('NFC') + t : c; }).join('');
const formsOf = (s: string) => ({ NFC: s.normalize('NFC'), NFD: s.normalize('NFD'), mixed: mixed(s) }), LETTERS = 'Mật-khẩu-Của-Tôi-7391', F = formsOf(LETTERS), NAMES = Object.keys(F) as (keyof typeof F)[];
assert.equal(new Set(Object.values(F)).size, 3); assert.ok(Object.values(F).every((x) => x.normalize('NFC') === F.NFC));
/** Long enough for every door in NFD and in the mixed form alone. */
const SHORT = formsOf('Mậtẩủộ-73'), J = 'cg-doors', SK = { tag: 'schnorr', value: '11'.repeat(32) } as any, KEYS = { signingKeys: 'include', signingKeyDelegate: undefined } as const;
const entry: any = { key: keyOf('c', 'p'), id: 'x1', contractAddress: 'c', privateStateId: 'p', circuitId: 'v', phase: 'built', owner: { pid: 1, host: 'h', run: 'r' }, prevHash: 'h', nextPrivateState: { n: 1n }, createdAt: 'now', updatedAt: 'now' }, copy: any = { meta: { generation: 1 }, value: { n: 1 } };
const anchor = { read: async () => ({ height: 1, blockHash: 'ab'.repeat(32), chainTime: new Date().toISOString(), genesis: G1 }) } as any;
const vaultOf = async (password: string, e = env()) => { const v = await open(e, { ...KEYS, password: () => password }); await v.create(ADDR_A, 'k', { n: 1n }); await v.setSigningKey(ADDR_A as any, SK); return v; };
const read = async (e: any, password: string) => { const v = await open(e, { ...KEYS, password: () => password }); return [await v.open(ADDR_A, 'k'), await v.getSigningKey(ADDR_A as any)]; }, ALL = [{ n: 1n }, SK];
/** The official provider alone, on the same store and account as open(). */
const bare = (e: Env, password: string) => levelPrivateStateProvider<string, any>({ midnightDbName: 'vt', accountId: 'acct-1', levelFactory: () => e.db as any, privateStoragePasswordProvider: () => password });
/** The box and the official exports in it. */
const whole = async (text: string, typed: string) => { const o = await openBox(text, typed); await verifyContents(o.payload, o.password); };
let nth = 0; const name = () => `${J}-${nth++}`;

/** A door: writes something under a password, and gives what reads it with one. A read that throws, or that finds nothing, is a door that stays shut. */
type Door = { /** what takes it, in the sources: file -> how many places */ at: Record<string, number>; short?: false; write(password: string): Promise<(typed: string) => Promise<unknown>> };
const DOORS: Record<string, Door> = {
  'the journal in files': { at: { 'src/journal/file.ts': 2 }, async write(p) { const d = tempDir('cg-doors-'); await new FileJournalStore(d, p).create(entry); const tag = await new FileJournalStore(d, p).tag('t'); return async (q) => { const s = new FileJournalStore(d, q); assert.equal(await s.tag('t'), tag); await s.put({ ...entry, phase: 'submitting' }); assert.equal((await new FileJournalStore(d, p).get(entry.key))?.phase, 'submitting'); await s.put({ ...(await s.get(entry.key))!, id: 'x1' }); assert.equal((await FileJournalStore.open(d, q, { readOnly: true }).list()).entries.length, 1); }; } },
  'the journal in IndexedDB': { at: { 'src/journal/indexeddb.ts': 1 }, async write(p) { const d = name(); await new IndexedDbJournalStore(d, p).create(entry); return async (q) => { const s = new IndexedDbJournalStore(d, q); assert.equal((await s.get(entry.key))?.id, 'x1'); await s.put(entry); assert.equal((await new IndexedDbJournalStore(d, p).get(entry.key))?.id, 'x1'); }; } },
  'idbCopies': { at: { 'start/copies.ts': 1 }, async write(p) { const d = name(); await idbCopies(d, p).put('k', copy, copy); return async (q) => { const c = idbCopies(d, q); assert.deepEqual([await c.get('k'), await c.kept('k')], [copy, copy]); }; } },
  'fileCopies': { at: { 'start/files.ts': 1 }, async write(p) { const d = tempDir('cg-doors-'); await fileCopies(d, p).put('k', copy, copy); return async (q) => { const c = fileCopies(d, q); assert.deepEqual([await c.get('k'), await c.kept('k')], [copy, copy]); }; } },
  'the vault, its states and signing keys': { at: { 'vault/types.ts': 1 }, async write(p) { const e = env(); await vaultOf(p, e); return async (q) => assert.deepEqual(await read(e, q), ALL); } },
  'a vault whose password was changed': { at: { 'vault/vault.ts': 7 }, async write(p) { const e = env(), v = await vaultOf('Another-Pass-2026!x', e); await v.changePassword(() => 'Another-Pass-2026!x', () => p, { onlyStore: true }); await v.changeSigningKeysPassword(() => 'Another-Pass-2026!x', () => p, { onlyStore: true }); return async (q) => { assert.deepEqual(await read(e, q), ALL); const w = await open(e, { ...KEYS, password: () => q }); await w.changePassword(() => q, () => q, { onlyStore: true }); await w.changeSigningKeysPassword(() => q, () => p, { onlyStore: true }); assert.deepEqual(await read(e, q), ALL); }; } },
  'official exports made through the vault, with a password and with the one of the store': { at: { 'vault/vault.ts': 1 /* importedInto() (I750) */ }, async write(p) {
    const v = await vaultOf('Another-Pass-2026!x'), own = await vaultOf(p), files = await Promise.all([[v, { password: p }], [own, undefined]].map(async ([x, o]: any) => [await x.forContract(ADDR_A).exportPrivateStates(o), await x.exportSigningKeys(o)]));
    return async (q) => { for (const [states, keys] of files) for (const way of ['given', 'own']) { const w = await open(env(), { ...KEYS, password: () => (way === 'own' ? q : 'A-third-Pass-2026!x') }), o = way === 'own' ? undefined : { password: q }; assert.equal((await w.forContract(ADDR_A).importPrivateStates(states, o)).imported, 1); assert.equal((await w.importSigningKeys(keys, o)).imported, 1); } };
  } },
  'vault.archive()': { at: { 'vault/stage.ts': 1 }, async write(p) { const text = await (await vaultOf('Another-Pass-2026!x')).archive({ password: p, includeSigningKeys: true }); return (q) => whole(text, q); } },
  'exportBackup() and what opens it': { at: { 'portable/export.ts': 1, 'portable/import.ts': 2, 'portable/inner.ts': 5, 'portable/official.ts': 6, 'portable/staging.ts': 2 }, async write(p) {
    const v = await vaultOf('Another-Pass-2026!x'), d = tempDir('cg-doors-'), r = await exportBackup({ password: p, vault: fromVault(v), journal: new FileJournalStore(d, 'Another-Pass-2026!x'), includeSigningKeys: true, networkId: 'undeployed', anchor } as any); return (q) => whole(r.file, q);
  } },
  'call-guard/seal': { at: { 'src/core/seal.ts': 6 }, async write(p) { const salt = newSalt(), box = await seal(await deriveKey(p, salt), 'x'), t = await tagWith(await deriveTagKey(p, salt), 't'); return async (q) => { assert.equal(await unseal(await deriveKey(q, salt), box), 'x'); assert.equal(await tagWith(await deriveTagKey(q, salt), 't'), t); }; } },
};
/** Places that take one and are no door: what they get has been through one. */
const INSIDE: Record<string, [number, string]> = { 'start/node.ts': [2, 'startCallGuardNode: passwordForm() at once (situations.node.unit.ts a-nfc)'], 'start/index.ts': [1, 'given to the vault, the journals and the copies as it is'], 'start/damage.ts': [2, 'asked by start/node.ts, with the form it has'], 'support/bundle.ts': [1, 'given to the journal; its length is counted by journal and tool alike (below)'] };

for (const [door, d] of Object.entries(DOORS)) await part(`${door}: whatever form it was written under, every form of the same letters opens it, and other letters do not`, async () => {
  const bad: string[] = [];
  for (const w of NAMES) { const reads = await d.write(F[w]); for (const t of NAMES) await reads(F[t]).catch((e) => bad.push(`written ${w}, typed ${t}: ${e?.name}: ${String(e?.message).slice(0, 120)}`)); await assert.rejects(async () => reads(`${F[w]}x`), undefined, `written ${w}: another password opened it`); }
  assert.deepEqual(bad, []);
});
await part('one length for every form: letters that are enough only when they are taken apart are refused by every door in every form', async () => {
  const bad: string[] = []; assert.ok(SHORT.NFC.length < 12 && SHORT.NFD.length >= 16, `${SHORT.NFC.length} ${SHORT.NFD.length}`);
  for (const [door, d] of Object.entries(DOORS)) for (const f of NAMES) await d.write(SHORT[f]).then(() => bad.push(`${door}: ${f} was taken`), (e) => { if (!/12 characters|16 characters|policy/i.test(`${e?.message} ${e?.cause?.message}`)) bad.push(`${door}: ${f}: ${e?.name}: ${e?.message}`); });
  for (const f of NAMES) { const b = await collectBundle({ journalDir: tempDir('cg-doors-'), password: SHORT[f] }); if ((b as any).environment.checks.find((c: any) => c.name === 'password')?.status !== 'fail') bad.push(`doctor ${f}`); }
  for (const f of NAMES) if (await passwordOk(SHORT[f])) bad.push(`passwordOk ${f}`); assert.deepEqual(bad, []);
});
await part('what the bare official provider made lies under the form that was given to it: NFC and NFD open from every form, a mixed one as it was typed, also where only one form is long enough', async () => {
  for (const letters of [F, SHORT]) for (const w of NAMES) {
    if (letters[w].length < 16) continue; const its = bare(env(), letters[w]);
    await its.forContract(ADDR_A).set('k', { n: 1n }); await its.setSigningKey(ADDR_A as any, SK); const states = await its.forContract(ADDR_A).exportPrivateStates({ password: letters[w] }), keys = await its.exportSigningKeys({ password: letters[w] });
    for (const t of NAMES.filter((t) => w !== 'mixed' || t === w)) { const x = await open(env(), KEYS); assert.equal((await x.forContract(ADDR_A).importPrivateStates(states, { password: letters[t] })).imported, 1, `${w} ${t}`); assert.equal((await x.importSigningKeys(keys, { password: letters[t] })).imported, 1); }
  }
});
await part('a store the official provider made before: the vault goes on with it, the store of the signing keys alone too, and nothing is written by a password that opens neither', async () => {
  for (const w of NAMES) for (const which of ['states', 'keys', 'both']) {
    const e = env(), before = bare(e, F[w]);
    if (which !== 'keys') await before.forContract(ADDR_A).set('k', { n: 1n }); if (which !== 'states') await before.setSigningKey(ADDR_A as any, SK);
    await assert.rejects(open(e, { ...KEYS, password: () => `${F[w]}x` }), { name: 'PrivateStateDecryptionError' });
    for (const t of NAMES.filter((t) => w !== 'mixed' || t === w)) { const v = await open(e, { ...KEYS, password: () => F[t] }); assert.deepEqual([await v.forContract(ADDR_A).get('k'), await v.getSigningKey(ADDR_A as any)], [which === 'keys' ? null : { n: 1n }, which === 'states' ? null : SK], `${w} ${t} ${which}`); }
  }
});
await part('no other place in the sources takes a password: one that is new needs a row in this table', async () => {
  const root = path.join(import.meta.dirname, '..'), seen: Record<string, number> = {}, forms: string[] = [];
  const walk = (dir: string) => { for (const x of readdirSync(path.join(root, dir), { withFileTypes: true })) { const f = `${dir}/${x.name}`; if (x.isDirectory()) { if (!['node_modules', 'dist'].includes(x.name)) walk(f); continue; } if (!/\.tsx?$/.test(x.name)) continue;
    const text = readFileSync(path.join(root, f), 'utf8').replace(/^\s*(\/\/|\/\*|\*).*$/gm, ''), k = text.match(/\b(\w*[pP]assword|\w*[pP]assphrase|oldP|newP)\??: ?(string|\(\)|PrivateStoragePasswordProvider|Given)|importKey\('raw'/g)?.length; if (k) seen[f] = k; if (/[pP]ass(word|phrase)?\w*\.normalize\(/.test(text)) forms.push(f); } };
  for (const d of ['src', 'start', 'vault', 'portable', 'support', 'compact', 'flow', 'bin']) if (existsSync(path.join(root, d))) walk(d); // (the copy a mutant is tried in has not all of them)
  const want: Record<string, number> = Object.fromEntries(Object.entries(INSIDE).map(([f, [k]]) => [f, k])); for (const d of Object.values(DOORS)) for (const [f, k] of Object.entries(d.at)) want[f] = (want[f] ?? 0) + k;
  assert.deepEqual(Object.entries(seen).sort(), Object.entries(want).sort()); assert.deepEqual(forms, [], 'a form of its own, not of src/core/password.ts');
});
await part('the recipe for a typed account (START-DETAILS): the same letters are the same account in every form, in both languages', async () => {
  for (const f of ['START-DETAILS.md', 'START-DETAILS.en.md']) {
    if (!existsSync(path.join(import.meta.dirname, '../docs', f))) continue; // (as above)
    const code = /\/\/ recipe: typed-account\n([\s\S]*?)```/.exec(readFileSync(path.join(import.meta.dirname, '../docs', f), 'utf8'))![1], got: string[] = [];
    const enter = new Function('stateFrom', 'publicKeyOf', 'contractAddress', 'compiledContract', 'cg', `${ts.transpile(code, { target: ts.ScriptTarget.ES2022 })}; return enter;`)((t: string) => ({ t }), (s: any) => { got.push(s.t); return 'pk'; }, 'c', {}, { join: async () => ({ ok: true }) });
    for (const x of NAMES) await enter(F[x]); assert.deepEqual(got, [F.NFC, F.NFC, F.NFC], f);
  }
});
if (red.length) { console.log(`${red.length} red`); process.exit(1); } console.log(`doors unit: ${n} ok`); process.exit(0);
