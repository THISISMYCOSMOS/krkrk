// I240: what every error of the Midnight packages means for a person (start/sdk-errors.ts), held against the packages that are installed.
//  1. every error class and every error code they export has a row: a new one makes this test red, so nobody can upgrade a package and have "fine to
//     try again" said about something nobody looked at;
//  2. the real error objects, thrown before the hand-over: what the press says (was: 18 permanent ones and all of an upgraded network read "not sent,
//     nothing changed, fine to try again"), and what join() says;
//  3. an indexer of another version (I241): the same through src/chain/indexer.ts, before a request, with one under way, and once it is understood again.
//   node test/sdk-errors.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ErrorCodes } from '@midnightntwrk/dapp-connector-api';
import * as contracts from '@midnightntwrk/midnight-js-contracts';
import * as RT from '@midnight-ntwrk/compact-runtime';
import * as indexerPkg from '@midnightntwrk/midnight-js-indexer-public-data-provider';
import * as protocol from '@midnightntwrk/midnight-js-protocol';
import * as types from '@midnightntwrk/midnight-js-types';
import * as utils from '@midnightntwrk/midnight-js-utils';
import { ADVICE_CODES, SAY, adviceForError, adviceForOutcome, codeOfCause, textOf } from '../start/advice.ts';
import { CONNECTOR_CODES, SDK_ERRORS, meansOf, nameOfError } from '../start/sdk-errors.ts';
import { NotSentError, indexerChain } from '../src/browser.ts';
import { indexerAnchor, exportBackup } from '../portable/index.ts';
import { memoryCopies } from '../start/copies.ts';
import { Person, SPEC, MARK, fresh, state, until, wait } from './backup-first.fixture.ts';
import { Device, block } from './deploy.fixture.ts';
import { edit, GENESIS, memoryWorld, type WorldIo } from './start.fixture.ts';

let passed = 0; const ok = (msg: string) => { passed++; console.log(`ok ${msg}`); };
const c: any = contracts, t: any = types, p: any = protocol, u: any = utils, ix: any = indexerPkg;
const ctx = (lang: 'ko' | 'en' = 'en') => ({ lang, scope: 'acct', recover: async () => {} });
/** What a press says when this was thrown before the hand-over. */
const press = (err: unknown, lang: 'ko' | 'en' = 'en') => adviceForError(new NotSentError(String((err as Error)?.message ?? err), { cause: err }), ctx(lang));
const short = (name: string) => name.replace(/^\(FiberFailure\) /, '').split('/').pop()!.replace(/^Wallet\./, '');

// ---- 1. every class and every code of the installed packages
/** Entry points that cannot be loaded here, and why: anything else that fails is a finding. */
const CANNOT: [RegExp, RegExp][] = [[/dapp-connector-api\/globals$/, /not defined by "exports"/], [/midnight-js-compact$/, /Cannot find package/], [/\/testing$/, /portfinder/]];
async function exported(): Promise<Map<string, string>> {
  const root = fileURLToPath(new URL('../node_modules/', import.meta.url)), found = new Map<string, string>();
  for (const s of ['@midnightntwrk', '@midnight-ntwrk']) for (const d of readdirSync(root + s)) {
    if (d === 'testkit-js') continue; // (what tests are written with: no app has it)
    const j = JSON.parse(readFileSync(`${root}${s}/${d}/package.json`, 'utf8')), keys = j.exports && typeof j.exports === 'object' ? Object.keys(j.exports) : [];
    for (const sub of keys.some((k) => k.startsWith('.')) ? keys.filter((k) => !k.includes('*') && !/\.(json|wasm)$/.test(k)) : ['.']) {
      const spec = `${s}/${d}${sub.slice(1)}`; let m: Record<string, unknown>;
      try { m = await import(spec); } catch (e) { assert.ok(CANNOT.some(([a, b]) => a.test(spec) && b.test(String((e as Error).message))), `${spec} does not load: ${(e as Error).message}`); continue; }
      const seen = new Set<unknown>(), walk = (x: Record<string, unknown>, deep: number) => { for (const [k, v] of Object.entries(x)) {
        if (typeof v === 'function' && (v as any).prototype instanceof Error) { if (!found.has(k)) found.set(k, spec); }
        else if (deep && v && typeof v === 'object' && !seen.has(v)) { seen.add(v); try { walk(v as Record<string, unknown>, deep - 1); } catch { /* (a getter) */ } }
      } };
      walk(m, 2);
    }
  }
  return found;
}
const unknownTo = (names: Iterable<string>) => [...names].filter((n) => !Object.hasOwn(SDK_ERRORS, short(n)));
{
  const all = await exported(), codes: string[] = [...u.MIDNIGHT_JS_ERROR_CODES], listed = Object.values(SDK_ERRORS).flatMap((r) => r.codes ?? []);
  assert.ok(all.size > 100 && codes.length > 80, `${all.size} classes, ${codes.length} codes`);
  assert.deepEqual(unknownTo(all.keys()).map((n) => `${n} (${all.get(n)})`), [], 'a package exports error classes nobody has classified: add each to start/sdk-errors.ts, with what a person should do');
  assert.deepEqual(codes.filter((x) => !listed.includes(x)), [], 'midnight-js has error codes nobody has classified'); assert.deepEqual(listed.filter((x) => !codes.includes(x)), [], 'codes in the table that midnight-js does not have'); assert.equal(new Set(listed).size, listed.length, 'a code stands once');
  assert.deepEqual(Object.values(ErrorCodes).filter((x) => !Object.hasOwn(CONNECTOR_CODES, x)), [], 'the DApp connector has a code nobody reads');
  assert.deepEqual(unknownTo(['WatchTimeoutError', 'NewInNextVersionError', 'constructor']), ['NewInNextVersionError', 'constructor'], 'the check itself sees one that is missing');
  // whatever a row says, for any error of its class: a code that exists, with a sentence of its own that exists
  for (const [name, r] of Object.entries(SDK_ERRORS)) for (const code of r.codes ?? [undefined]) {
    const m = meansOf({ name, ...(code ? { code } : {}) }); assert.ok(m, name); if (m === 'again' || m === 'unsure' || m === 'after') continue;
    const [what, say] = typeof m === 'string' ? [m, undefined] : m; assert.ok(ADVICE_CODES.includes(what), `${name}: ${what}`); if (say) assert.ok((SAY as any)[say], `${name}: ${say}`);
  }
  ok(`${all.size} error classes and ${codes.length} codes of the installed packages: each has a row; a new one is red`);
}

// ---- 2. the real objects: what a press says when one of them came before the hand-over, and what join() says
{
  const addr = '02' + '00'.repeat(33), api = (code: string, reason: string) => Object.assign(new Error(reason), { type: 'DAppConnectorAPIError', code, reason });
  const from = (f: () => unknown) => { try { f(); } catch (e) { return e; } throw new Error('it did not throw'); };
  /** As the ledger's wasm passes on what the proof provider threw: words only. */
  const ledger = (e: Error) => new Error(`'prove' returned an error: ${e.name}: ${e.message}`);
  /** As midnight-js passes on what a provider threw: a copy with its name and its words. */
  const provider = (method: string, e: Error) => new c.ProviderFailedError(method, 'vote', e);
  const http = (status: number) => `Failed Proof Server response: url="http://x/prove", code="${status}", status="x"`;
  const wrongType = from(() => RT.typeError('vote', 'argument 1 (as invoked from Typescript)', 'vote.compact line 3 char 1', 'Uint<0..65535>', 5));
  const rows: [what: string, error: unknown, code: string, sendAgain: boolean][] = [
    // B1: the network went to another version
    ['a protocol version of later', from(() => p.protocolVersionToLedger(3_000_000, 'read')), 'app-outdated', false], ['an era of later', new p.UnknownLedgerEraError('v10'), 'app-outdated', false], ['the provider', new t.ProviderEraUnsupportedError('proveTx', 'v10', ['v8', 'v9']), 'app-outdated', false],
    ['a state of later', new u.TagParseError('The serialized state does not start with a contract-state version tag from a supported ledger runtime.'), 'app-outdated', false], ['a call of before', new c.EraMismatchError('ledger8-transaction-on-ledger9-network'), 'app-outdated', false],
    // B2: ends the same way every time
    ['the app\'s files are of no known version', new c.EraMismatchError('unknown-artifact-runtime-version'), 'app-config', false], ['no parameters', new c.LedgerParametersUnservedError(addr), 'app-config', false], ['not well formed', new c.TxNotWellFormedError('ledger refused'), 'app-bug', false],
    ['an old call that cannot be', new c.Ledger8CallUnsupportedError('shielded-spend'), 'app-bug', false], ['the keys of this circuit are not here', new t.ZKArtifactNotFoundError('vote', 'prover key'), 'wrong-contract', false], ['a proof file that is gone', new t.ZkArtifactFetchError('could not fetch /keys/vote.prover', 404), 'app-config', false],
    ['the same through the ledger', ledger(new t.ZkArtifactFetchError('could not fetch /keys/vote.prover: HTTP 404', 404)), 'app-config', false], ['the same through midnight-js', provider('proveTx', new t.ZkArtifactFetchError('could not fetch /keys/vote.prover', 404)), 'app-config', false],
    ['a value that cannot be stored', new t.PrivateStateSerializationError('a.b', 'dropped_property', 'voter'), 'app-bug', false], ['a value that is too large', new t.PrivateStateLimitExceededError(1, 1), 'app-bug', false], ['the store fails', new t.PrivateStateStorageError('write failed'), 'storage-unavailable', false],
    ['refused by the proof server', new t.ProofServerError(http(400), 400), 'app-config', false], ['the same through the ledger', ledger(new t.ProofServerError(http(400), 400)), 'app-config', false], ['another key in the contract', new c.VerifierKeyMismatchError ? Object.assign(new Error('x'), { name: 'VerifierKeyMismatchError' }) : null, 'wrong-contract', false],
    // I329: a number for a Uint, too few arguments: as compact-runtime throws them, and as midnight-js passes them on
    ...[wrongType, new RT.CompactError('vote: expected 2 arguments (as invoked from Typescript), received 1')].flatMap((e) => [['an argument the circuit does not take', e, 'app-bug', false], ['the same through midnight-js', Object.assign(new Error("Error executing circuit 'vote'", { cause: e }), { name: 'ContractRuntimeError' }), 'app-bug', false]] as [string, unknown, string, boolean][]),
    ['the runtime, for another reason', new RT.CompactError('something else'), 'not-sent', true],
    // passes: another try is the right thing
    ['the proof server is busy', new t.ProofServerError(http(503), 503), 'network-down', true], ['the same through the ledger', ledger(new t.ProofServerError(http(503), 503)), 'network-down', true], ['no proof server', ledger(new t.ProofServerError('Proof Server request failed: url="http://x"')), 'network-down', true], ['no connection to the files', ledger(Object.assign(new Error('Failed to fetch'), { name: 'TypeError' })), 'network-down', true],
    ['a proof file, not now', new t.ZkArtifactFetchError('could not fetch /keys/vote.prover', 503), 'network-down', true], ['the version could not be read', new c.NetworkVersionReadFailedError('no latest block'), 'network-down', true], ['in the minutes of the change', new c.NetworkVersionStateMismatchError('v8', 'v9'), 'not-sent', true],
    // nobody can tell: once more, then the app's team, with the name
    ['the indexer does not agree with itself', new c.IndexerInconsistencyError('v8', 'v9'), 'not-sent', true], ['two states of two versions', new c.PublicStatesEraMismatchError(addr, 'ledgerParameters', 'v9', undefined), 'not-sent', true], ['a provider, no word why', provider('balanceTx', new Error('boom')), 'not-sent', true], ['anything', new Error('boom'), 'not-sent', true], ['a mistake in a witness', new TypeError("Cannot read properties of undefined (reading 'x')"), 'not-sent', true],
    // B13: which of the two it is
    ['another key of the device', new t.PrivateStateDecryptionError('The password does not match this store', 'wrong-key', { cause: new t.PrivateStateDecryptionError('Decryption failed: the data was encrypted with a different key or was modified', 'wrong-key') }), 'device-secret-changed', false],
    ['damaged on this device', new t.PrivateStateDecryptionError('Invalid encrypted data: too short', 'malformed'), 'unreadable', false], ['damaged in the middle', new t.PrivateStateDecryptionError('Decryption failed: the data was encrypted with a different key or was modified', 'wrong-key'), 'unreadable', false],
    // the wallet
    ['no DUST, by the SDK', Object.assign(new Error('no dust left'), { name: '@midnightntwrk/wallet-sdk-dust-wallet/InsufficientDustForFeeError' }), 'not-enough-funds', true], ['no DUST, as a fibre fails', Object.assign(new Error('x'), { name: '(FiberFailure) Wallet.InsufficientFunds' }), 'not-enough-funds', true],
    // the page is older than the site: its own files are gone (a new version was put up while it was open)
    ['a part of the page (Chrome)', new TypeError('Failed to fetch dynamically imported module: https://app.test/assets/zk-3f2a.js'), 'app-config', false], ['a part of the page (Firefox)', new TypeError('error loading dynamically imported module: https://app.test/assets/zk-3f2a.js'), 'app-config', false], ['a part of the page (Safari)', new TypeError('Importing a module script failed.'), 'app-config', false], ['a part of the page (webpack)', Object.assign(new Error('Loading chunk 7 failed.'), { name: 'ChunkLoadError' }), 'app-config', false],
  ];
  for (const [what, error, code, sendAgain] of rows) for (const lang of ['ko', 'en'] as const) {
    const r = press(error, lang); assert.deepEqual([r.advice.code, r.sendAgain], [code, sendAgain], `${what} (${(error as Error)?.name}): ${r.advice.text}`); assert.ok(!/[\n{}]|undefined/.test(r.advice.text), r.advice.text);
    if (!sendAgain) { assert.equal(r.advice.kind, 'show'); assert.ok(!/다시 해도 괜찮아요|try again safely|it is fine to try again/i.test(r.advice.text), `${what}: ${r.advice.text}`); }
  }
  // what nobody can tell is said so: once more, and then who; with the name of the error, never its words
  for (const [e, name] of [[new Error('secret words of the app 0xdeadbeef'), undefined], [new c.IndexerInconsistencyError('v8', 'v9'), 'IndexerInconsistencyError'], [new TypeError('x'), 'TypeError'], [Object.assign(new Error('x'), { name: 'AppWitnessError' }), 'AppWitnessError'], [Object.assign(new Error('x'), { name: 'a long sentence with 0xdeadbeef' }), undefined]] as const) {
    const ko = press(e, 'ko').advice.text, en = press(e).advice.text; assert.match(ko, /한 번 더 해 보고, 또 같으면 앱 운영자에게/); assert.match(en, /tell the app/); assert.ok(!/deadbeef|secret words/.test(ko + en)); if (name) { assert.ok(ko.includes(name), ko); assert.ok(en.includes(name), en); } else assert.ok(!/오류:|error:/i.test(ko + en), ko); assert.equal(nameOfError(e), name);
  }
  // join() and start: the same reading, except what only a press can say
  for (const [e, code] of [[new p.UnknownLedgerEraError('v10'), 'app-outdated'], [new u.TagParseError('x'), 'app-outdated'], [new t.PrivateStateDecryptionError('x', 'malformed'), 'unreadable'], [new Error('boom'), undefined], [new c.IndexerInconsistencyError('v8', 'v9'), undefined]] as const) assert.equal(codeOfCause(e), code, String((e as Error).name));
  // two copies of a package, or a bundler that renamed the class: its code says it
  assert.equal(codeOfCause(Object.assign(new Error('x'), { name: 'r', code: 'MIDNIGHT_JS_P_UNKNOWN_LEDGER_ERA' })), 'app-outdated'); assert.equal(codeOfCause({ name: 'constructor' }), undefined);
  void api; void ix;
  ok(`${rows.length} real error objects before the hand-over: what never passes by itself is not called fine to try again; an upgraded network is app-outdated; what nobody can tell says "once more, then the app's team" and its name`);
}

// ---- 3. I241: an indexer of another version, through the real reader
type Mode = 'up' | 'renamed' | 'status' | 404 | 'down';
/** The GraphQL endpoint of a world, as src/chain/indexer.ts and portable/anchor.ts ask it. */
function endpoint(io: WorldIo, is: { mode: Mode }) {
  return async (_u: string, init: { body: string }) => {
    const { query, variables } = JSON.parse(init.body), w = io.read(), answer = (body: unknown, status = 200) => ({ ok: status === 200, status, json: async () => body }); await wait(0);
    if (is.mode === 'down') throw new TypeError('Failed to fetch'); if (is.mode === 404) return answer({}, 404); if (is.mode === 'renamed') return answer({ errors: [{ message: 'Unknown field "timestamp" on type "Block". Did you mean "time"?' }] });
    const height = Object.keys(w.landed).length + 5, head = { height, timestamp: w.chainTime, hash: 'b1'.repeat(32) }, data: any = { block: /block\(offset: \{ height: 0 \}\) \{ hash \} (b1|top)|^\{ block\(offset/.test(query) ? { hash: GENESIS } : head, top: head, head, at: { hash: head.hash }, g: { hash: GENESIS }, b1: { hash: 'a1'.repeat(32), timestamp: 1_700_000_000_000 } };
    for (const [k, id] of Object.entries(variables ?? {})) data[`t${k.slice(1)}`] = w.landed[id as string] === undefined ? [] : [{ block: { height: w.landed[id as string] }, transactionResult: { status: is.mode === 'status' ? 'ARCHIVED' : 'SUCCESS' } }];
    return answer({ data });
  };
}
{
  const io = memoryWorld(), is: { mode: Mode } = { mode: 'up' }, ask = endpoint(io, is) as any, chain = { ...indexerChain('http://indexer.test', 1_000, ask), anchor: async () => { const a = await indexerAnchor('http://indexer.test', 1_000, ask).read(); return { height: a.height, blockHash: a.blockHash, chainTime: a.chainTime }; } };
  const me = new Person(io), d = new Device(io), rows: any[] = [], s = await me.open(d, { store: false, opts: { backup: 'remind', onChange: (r) => { rows.push(...r); } }, more: { chain, timing: { waitMs: 60 } } as any }), c = await fresh(s);
  assert.ok((await c.vote(1n)).ok, 'the stand-in of the indexer answers');
  const said = (r: any) => [r.status, r.advice.code, r.sendAgain, r.advice.kind];
  // before a request: the node takes it, and nobody can read what became of it. It is the same for ever, and not "check your internet connection"
  for (const mode of ['renamed', 404] as const) {
    is.mode = mode; const n = Object.keys(io.read().landed).length, r = await c.vote(2n); assert.ok(!r.ok); const went = Object.keys(io.read().landed).length - n;
    assert.deepEqual([went ? 'went' : 'not-sent', r.advice.code, r.sendAgain, r.advice.kind], [went ? 'went' : 'not-sent', 'app-outdated', false, 'show'], `${mode}: ${said(r)}: ${r.advice.text}`); assert.ok(went === 0 ? r.status === 'not-sent' : r.status !== 'not-sent', `${mode}: ${r.status}, and ${went} went`);
    const again = await c.vote(2n); assert.ok(!again.ok); assert.deepEqual([again.advice.code, again.sendAgain], ['app-outdated', false], `${mode}, pressed again: ${said(again)}`); is.mode = 'up'; await s.recover(); await wait(20);
  }
  // one that is under way when it changes: said on the row, the record is kept, and it is settled as soon as it can be read again
  for (const [i, mode] of (['renamed', 'status', 404] as const).entries()) {
    edit(io, (w) => { w.landOnSubmit = false; }); rows.length = 0; const n = (await state(s) as any).votes, r = await c.vote(BigInt(10 + i)); assert.ok(!r.ok); assert.equal(r.status, 'waiting', `${mode}: ${r.advice.code}`); edit(io, (w) => { w.landOnSubmit = true; }); block(io); is.mode = mode;
    const row = (await s.recover()).find((x) => x.outcome !== 'stored')!; assert.ok(row, mode + ': read all the same'); assert.deepEqual([row.outcome, row.advice.code, row.sendAgain, row.advice.kind], ['offline', 'app-outdated', false, 'show'], `${mode}: ${row.advice.text} ${row.detail}`); assert.match(row.advice.text, /do not make the same request again/); assert.ok((await d.journal.list()).entries.some((e) => e.key === row.key && !e.landed), 'the record is kept');
    is.mode = 'up'; assert.ok((await s.recover()).every((x) => x.advice.code === 'saved')); assert.equal((await state(s) as any).votes, n + 1);
  }
  // no connection stays what it was
  edit(io, (w) => { w.landOnSubmit = false; }); assert.ok(!(await c.vote(4n)).ok); is.mode = 'down'; assert.deepEqual((await s.recover()).filter((x) => x.outcome !== 'stored').map((x) => [x.outcome, x.advice.code]), [['offline', 'offline']]); is.mode = 'up'; block(io); edit(io, (w) => { w.landOnSubmit = true; }); await s.recover();
  // a backup file, and a join
  is.mode = 'renamed'; const b = await s.makeBackup(); assert.ok(!b.ok); assert.equal(b.advice.code, 'app-outdated', b.advice.text); is.mode = 'up'; s.stop(); void exportBackup;
  ok('an indexer that does not know the question any more, has no such address, or gives a status of later: app-outdated before a request, for one under way (kept, settled once it can be read) and for a backup file; no connection is still "offline"');
}

// ---- 4. I242: what is damaged on this device (a flipped byte, a cut value, junk): not "the key has changed". With the second place (I80) nobody notices; without it
// the sentence says so and a backup brings it back. Every row the vault keeps, one at a time
{
  const HOW: Record<string, (v: string) => string> = { 'a flipped byte': (v) => { const b = Buffer.from(v, 'base64'); b[b.length - 5] ^= 1; return b.toString('base64'); }, 'cut short': (v) => Buffer.from(v, 'base64').subarray(0, 20).toString('base64'), junk: () => 'garbage' };
  const scene = async (copies: boolean) => { // a device with two requests done, closed
    const io = memoryWorld(), me = new Person(io), disk = new Map<string, string>(), more = { ...(copies ? { copies: memoryCopies(disk) } : {}) } as any; let d = new Device(io); const s = await me.open(d, { more }), code = await me.ready(s), c = await fresh(s); for (const n of [1n, 2n]) { const r = await c.vote(n); assert.ok(r.ok && !r.backup, `${r.advice?.code} ${r.backup}`); } await wait(20); s.stop();
    d = await d.died(); if (d.level.status !== 'open') await d.level.open(); const rows: [string, string][] = []; for await (const [k, v] of d.level.iterator()) rows.push([k, v]); d.life.steps = [];
    return { me, d, more, code, rows, open: () => me.open(d, { more }) };
  };
  const told = new Map<string, number>(); let rows = 0;
  const at = async (copies: boolean, i: number, how: string): Promise<string> => {
    const w = await scene(copies), k = w.rows.map(([x]) => x).filter((x) => !x.endsWith('__midnight_encryption_metadata__'))[i]; if (k === undefined) return 'no such row'; await w.d.level.put(k, HOW[how](w.rows.find(([x]) => x === k)![1])); const what = `${k.slice(-60)}, ${how}, ${copies ? 'with' : 'without'} the second place`;
    let s; try { s = await w.open(); } catch (e: any) { assert.equal(e.advice?.code, 'unreadable', `${what}: start: ${e.stack}`); return 'start: unreadable'; }
    let j = await s.join(SPEC), said = 'nothing to see';
    if (!j.ok) { said = `join: ${j.advice.code}`; assert.equal(j.advice.code, 'unreadable', `${what}: ${j.advice.text} ${String((j as any).error)}`); assert.match(j.advice.text, /damaged/); const r = await s.restoreBackup(null, w.code); assert.ok(r.ok, `${what}: the backup does not bring it back: ${r.advice.code} ${r.advice.text} ${String((r as any).error)}`); said += ', restored'; j = await s.join(SPEC); assert.ok(j.ok, `${what}: after the backup: ${(j as any).advice?.code}`); }
    await until(`${what}: both requests are in the state (${JSON.stringify(await state(s))})`, async () => (await state(s) as any)?.votes === 2); assert.equal((await state(s) as any).secret, MARK); let r = await (j as any).contract.callTx.vote(3n); if (!copies && k.includes('r~backup')) { assert.equal(r.advice?.code, 'backup-first', what); await w.me.ready(s); said += ', a backup is asked for'; r = await (j as any).contract.callTx.vote(3n); } /* I266 */ assert.ok(r.ok, `${what}: the next request: ${r.advice?.code} ${r.advice?.text}`); s.stop(); return said;
  };
  for (const copies of [true, false]) { const names = (await scene(copies)).rows.map(([k]) => k).filter((k) => !k.endsWith('__midnight_encryption_metadata__')); assert.ok(names.length >= 6, names.join('\n')); for (let i = 0; i < names.length; i++, rows++) for (const how of Object.keys(HOW)) { const r = `${copies ? 'two places' : 'one place'}: ${names[i].replace(/^.*?!.*?!/, '').replace(/[0-9a-f]{24,}/g, '…')}: ${await at(copies, i, how)}`; told.set(r, (told.get(r) ?? 0) + 1); } }
  for (const [r, n] of told) console.log(`   ${r} (${n})`);
  assert.ok([...told.keys()].filter((r) => r.startsWith('two places') && !/cg~vault:/.test(r)).every((r) => r.endsWith('nothing to see')), 'with the second place only the store\'s own label stops the start');
  ok(`what is damaged on this device: ${rows} rows, ${Object.keys(HOW).length} ways each, with and without the second place: mended, or said, and the backup brings it back`);
}
