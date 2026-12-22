// @proof-kit/call-guard/start (start/index.ts): the beginner's path, in one process, through the fake world of
// start.fixture.ts. Every result a person may see carries exactly one Advice; sendAgain is true only when nothing was
// sent or the chain proved the call can no longer land; join never makes a fresh state (N1).
//   node test/start.unit.ts
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MemoryLevel } from 'memory-level';
import { startCallGuard, type StartEnvironment, type CallOutcome } from '../start/index.ts';
import { adviceForOutcome, adviceForError, textOf, ADVICE_CODES, type Advice } from '../start/advice.ts';
import { MemoryJournalStore, CallNotStoredError, PendingCallError, InvariantError, JournalValueError, NotSentError, type Outcome } from '../src/browser.ts';
import { nodeLiveness } from '../src/index.ts';
import { memoryLocks } from '../vault/index.ts';
import { ADDR, PSID, COIN, PW, memoryWorld, edit, fakeChain, fakeProviders, fakeSdk, fakeFind, type Hooks, type WorldIo } from './start.fixture.ts';

let passed = 0;
const ok = (msg: string) => { passed++; console.log(`ok ${msg}`); };
const SPEC = { contractAddress: ADDR, privateStateId: PSID, compiledContract: { name: 'Voting' } };

/** One device: storage that survives a reload (Level backend, journal, locks), and a session over it. */
function device(io: WorldIo) {
  const db = new MemoryLevel<string, string>(); const journal = new MemoryJournalStore(); const locks = memoryLocks();
  const finds = { n: 0 };
  const start = async (hooks: Hooks = {}, config?: Record<string, unknown>, extra: Partial<StartEnvironment> = {}) => {
    const chain = fakeChain(io);
    const env: StartEnvironment = { journal, liveness: nodeLiveness(), locks, levelFactory: () => db, password: () => PW, chain, sdk: fakeSdk(io, hooks), find: fakeFind(finds), timing: { waitMs: 30, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000 }, ...extra };
    return startCallGuard({ providers: fakeProviders(io, hooks, config), name: 'unit-dapp', indexerUri: 'http://indexer.test/api/v4/graphql', lang: 'en' }, env);
  };
  return { db, journal, locks, finds, start };
}
const oneSentence = (a: Advice) => {
  assert.ok(a.kind === 'auto' || a.kind === 'show', 'advice kind');
  assert.ok(typeof a.text === 'string' && a.text.length > 10 && !a.text.includes('\n'), `advice text: ${a.text}`);
  if (a.kind === 'auto') assert.equal(typeof a.run, 'function'); else assert.ok(!('run' in a));
};
const notOk = (r: CallOutcome) => { assert.equal(r.ok, false); return r as Extract<CallOutcome, { ok: false }>; };

// ---- 1. options are checked before anything is opened
{
  const io = memoryWorld(); const d = device(io);
  await assert.rejects(startCallGuard({ providers: fakeProviders(io), name: '', indexerUri: 'http://x' } as any, {}), /name/);
  await assert.rejects(startCallGuard({ providers: fakeProviders(io), name: 'a b', indexerUri: 'http://x' } as any, {}), /name/);
  await assert.rejects(startCallGuard({ providers: fakeProviders(io), name: 'ok', indexerUri: 'ws://x' } as any, {}), /indexerUri/);
  await assert.rejects(startCallGuard({ providers: { config: { networkId: 'undeployed' } }, name: 'ok', indexerUri: 'http://x' } as any, {}), /getCoinPublicKey/);
  await assert.rejects(startCallGuard({ providers: { walletProvider: { getCoinPublicKey: () => COIN } }, name: 'ok', indexerUri: 'http://x' } as any, {}), /networkId/);
  assert.equal(d.finds.n, 0);
  ok('options checked first: name, indexerUri, providers.walletProvider.getCoinPublicKey, providers.config.networkId');
}

// ---- 2. the wiring: vault in place, ttlSeconds, scope = coin public key, empty recovery
{
  const io = memoryWorld(); const d = device(io);
  const s = await d.start();
  assert.deepEqual(s.recovered, []);
  assert.equal(s.providers.privateStateProvider, s.vault);
  assert.equal(s.providers.config.ttlSeconds, 600);
  assert.equal(s.providers.config.networkId, 'undeployed');
  assert.equal(s.vault.scope, COIN);
  assert.equal((await s.vault.environment()).signingKeys, 'include');
  s.stop();
  const s2 = await d.start({}, { networkId: 'undeployed', ttlSeconds: 3600 });
  assert.equal(s2.providers.config.ttlSeconds, 3600, "the app's own ttlSeconds is kept");
  s2.stop();
  ok('wiring: privateStateProvider = vault, signingKeys include, scope = coin public key, ttlSeconds 600 when absent (3600 kept), recovered [] on an empty device');
}

// ---- 3. N1: join on a device that holds nothing -> refused, nothing written; joinAsNew creates; joinAsNew never overwrites
{
  const io = memoryWorld(); const d = device(io);
  const s = await d.start();
  const j = await s.join(SPEC);
  assert.equal(j.ok, false);
  if (j.ok) throw new Error('unreachable');
  assert.equal(j.advice.kind, 'show'); assert.equal(j.advice.code, 'state-missing'); oneSentence(j.advice);
  assert.equal((j.error as any).code, 'CALL_GUARD_VAULT_STATE_MISSING');
  assert.equal(d.finds.n, 0, 'find is not called (it would write a fresh signing key)');
  assert.equal(await s.vault.forContract(ADDR).get(PSID), null);
  assert.equal(await s.vault.getSigningKey(ADDR), null);
  const n = await s.joinAsNew(SPEC, { votes: 0, secret: 'mine' });
  assert.equal(n.ok, true);
  assert.deepEqual(await s.vault.forContract(ADDR).get(PSID), { votes: 0, secret: 'mine' });
  assert.ok(JSON.stringify(await s.vault.getSigningKey(ADDR)).includes('fe'.repeat(32)), "find's signing key is kept by the vault");
  const again = await s.joinAsNew(SPEC, { votes: 0, secret: 'other' });
  assert.equal(again.ok, true);
  assert.deepEqual(await s.vault.forContract(ADDR).get(PSID), { votes: 0, secret: 'mine' }, 'joinAsNew over a stored state keeps it');
  const j2 = await s.join(SPEC); assert.equal(j2.ok, true);
  if (j2.ok) assert.deepEqual(Object.keys(j2.contract.callTx).sort(), ['reveal', 'vote']);
  s.stop();
  ok('N1: join on an empty device -> state-missing (show), find not called, nothing written; joinAsNew stores the first state once and never overwrites; join then attaches');
}

// ---- 4. results of callTx: landed, not sent, offline -> reload -> saved, pending, PendingCallError, value error
{
  const io = memoryWorld(); const d = device(io);
  const hooks: Hooks = {};
  let s = await d.start(hooks);
  await s.joinAsNew(SPEC, { votes: 0, secret: 'mine' });
  let j = await s.join(SPEC); if (!j.ok) throw new Error('join');
  const r1 = await j.contract.callTx.vote('yes');
  assert.equal(r1.ok, true);
  if (r1.ok) assert.equal(r1.result.status, 'SucceedEntirely');
  assert.deepEqual(await s.vault.forContract(ADDR).get(PSID), { votes: 1, secret: 'mine' });
  assert.equal((await s.guard.pending()).entries.length, 0);
  ok('landed: ok true, state saved through the vault, journal empty');

  hooks.buildThrows = new Error('witness threw');
  const r2 = notOk(await j.contract.callTx.vote('yes'));
  assert.equal(r2.status, 'not-sent'); assert.equal(r2.sendAgain, true); assert.equal(r2.advice.code, 'not-sent'); assert.equal(r2.advice.kind, 'show'); oneSentence(r2.advice);
  delete hooks.buildThrows;
  ok('not sent (proving failed): status not-sent, sendAgain true, one sentence');

  // submit lands, then the chain cannot be asked: offline, kept; the tab reloads; the chain is back: saved
  hooks.afterSubmit = () => edit(io, (w) => { w.offline = true; });
  const r3 = notOk(await j.contract.callTx.vote('yes'));
  assert.ok(r3.error instanceof CallNotStoredError);
  assert.equal(r3.status, 'waiting'); assert.equal(r3.sendAgain, false); assert.equal(r3.advice.kind, 'auto'); assert.equal(r3.advice.code, 'offline'); oneSentence(r3.advice);
  delete hooks.afterSubmit;
  s.stop();
  edit(io, (w) => { w.offline = false; });
  s = await d.start(hooks); // reload: same storage, new objects
  assert.deepEqual(s.recovered.map((r) => [r.outcome, r.advice.code, r.sendAgain]), [['stored', 'saved', false]]);
  assert.deepEqual(await s.vault.forContract(ADDR).get(PSID), { votes: 2, secret: 'mine' });
  ok('offline after submit: waiting (auto offline, sendAgain false); after a reload with the chain back: recovered stored / saved, votes 2');

  // not in a block yet: pending; advice.run() looks again; a second call meanwhile is refused (previous-call-open)
  j = await s.join(SPEC); if (!j.ok) throw new Error('join');
  edit(io, (w) => { w.landOnSubmit = false; });
  const r4 = notOk(await j.contract.callTx.vote('yes'));
  assert.equal(r4.status, 'waiting'); assert.equal(r4.advice.code, 'checking'); assert.equal(r4.advice.kind, 'auto'); assert.equal(r4.sendAgain, false);
  const r5 = notOk(await j.contract.callTx.vote('no'));
  assert.ok(r5.error instanceof PendingCallError);
  assert.equal(r5.status, 'waiting'); assert.equal(r5.advice.code, 'previous-call-open'); assert.equal(r5.sendAgain, false);
  edit(io, (w) => { for (const id of Object.keys(w.mempool)) { w.landed[id] = 99; } w.mempool = {}; w.landOnSubmit = true; });
  if (r4.advice.kind !== 'auto') throw new Error('auto');
  const after = await r4.advice.run() as any[];
  assert.deepEqual(after.map((r) => r.outcome), ['stored']);
  assert.deepEqual(await s.vault.forContract(ADDR).get(PSID), { votes: 3, secret: 'mine' });
  ok('pending: waiting (auto checking); a second call meanwhile: previous-call-open, sendAgain false; advice.run() after the block -> stored, votes 3');

  // the chain never shows it and chain time passes TTL + margin: dropped, sendAgain true
  edit(io, (w) => { w.landOnSubmit = false; });
  const r6 = notOk(await j.contract.callTx.vote('yes'));
  assert.equal(r6.advice.code, 'checking');
  edit(io, (w) => { w.mempool = {}; w.chainTime += 3_600_000; w.landOnSubmit = true; });
  const dr = await s.recover();
  assert.deepEqual(dr.map((r) => [r.outcome, r.advice.code, r.sendAgain]), [['dropped', 'did-not-land', true]]);
  assert.deepEqual(await s.vault.forContract(ADDR).get(PSID), { votes: 3, secret: 'mine' });
  ok('expired unseen: recover -> dropped / did-not-land, sendAgain true, state unchanged');

  // a value the journal cannot keep: nothing sent, app-bug, sendAgain false
  hooks.nextState = (cur) => ({ ...cur, when: new Map([[1, 2]]) });
  const r7 = notOk(await j.contract.callTx.vote('yes'));
  assert.ok(r7.error instanceof JournalValueError);
  assert.equal(r7.status, 'not-sent'); assert.equal(r7.advice.code, 'app-bug'); assert.equal(r7.sendAgain, false);
  delete hooks.nextState;
  ok('JournalValueError: not sent, app-bug, sendAgain false');

  // conflict: the call lands, but the stored state changes before it is settled (another program wrote it)
  hooks.afterSubmit = () => edit(io, (w) => { w.offline = true; });
  notOk(await j.contract.callTx.vote('yes'));
  delete hooks.afterSubmit;
  await s.vault.forContract(ADDR).set(PSID, { votes: 40, secret: 'mine' });
  edit(io, (w) => { w.offline = false; });
  const cr = await s.recover();
  assert.deepEqual(cr.map((r) => [r.outcome, r.advice.kind, r.advice.code, r.sendAgain]), [['conflict', 'show', 'landed-but-changed', false]]);
  assert.deepEqual(await s.vault.forContract(ADDR).get(PSID), { votes: 40, secret: 'mine' }, 'nothing overwritten');
  const blocked = notOk(await j.contract.callTx.vote('yes'));
  assert.equal(blocked.advice.code, 'landed-but-changed', 'the next call shows the earlier call\'s advice');
  assert.equal(blocked.sendAgain, false);
  s.stop();
  ok('conflict: recover -> show landed-but-changed, nothing overwritten; the next call is refused with the same advice');
}

// ---- 4b. a store made on another network: reads go on, joinAsNew writes nothing (store-other-network)
{
  const io = memoryWorld(); const d = device(io);
  let s = await d.start();
  await s.joinAsNew(SPEC, { votes: 0, secret: 'mine' });
  s.stop();
  edit(io, (w) => { w.genesis = 'cd'.repeat(32); });
  s = await d.start();
  const j = await s.join(SPEC);
  assert.equal(j.ok, true, 'a stored state is still read on another network');
  const OTHER = { ...SPEC, contractAddress: 'b2'.repeat(32) };
  const n = await s.joinAsNew(OTHER, { votes: 0, secret: 'new' });
  assert.equal(n.ok, false);
  if (!n.ok) { assert.equal(n.advice.code, 'store-other-network'); assert.equal(n.advice.kind, 'show'); oneSentence(n.advice); }
  assert.equal(await s.vault.forContract(OTHER.contractAddress).get(PSID), null, 'nothing written');
  s.stop();
  ok('another network: join still reads the stored state; joinAsNew -> store-other-network (show), nothing written');
}

// ---- 5. watch: onChange gets the recoveries with advice
{
  const io = memoryWorld(); const d = device(io);
  const seen: any[][] = [];
  const s = await startCallGuard({ providers: fakeProviders(io), name: 'unit-dapp', indexerUri: 'http://x', lang: 'ko', onChange: (rs) => seen.push(rs) },
    { journal: d.journal, liveness: nodeLiveness(), locks: d.locks, levelFactory: () => d.db, password: () => PW, chain: fakeChain(io), sdk: fakeSdk(io), find: fakeFind() });
  for (let i = 0; i < 50 && !seen.length; i++) await new Promise((r) => setTimeout(r, 10));
  s.stop();
  assert.ok(seen.length >= 1, 'onChange called by the watch'); assert.deepEqual(seen[0], []);
  ok('watch: onChange called (first pass, [] on an empty device); stop() ends it');
}

// ---- 6. the table: one advice per outcome and per error class, in both languages
{
  const ctx = (lang: 'ko' | 'en') => ({ lang, scope: COIN, recover: async () => [] });
  const OUT: Outcome[] = ['stored', 'dropped', 'pending', 'offline', 'undecidable', 'conflict', 'busy', 'unreadable', 'foreign'];
  for (const lang of ['ko', 'en'] as const) {
    for (const o of OUT) {
      const { advice, sendAgain } = adviceForOutcome(o, COIN, ctx(lang)); oneSentence(advice);
      assert.equal(sendAgain, o === 'dropped', `${o}: sendAgain only for dropped`);
      if (['conflict', 'undecidable', 'unreadable', 'foreign'].includes(o)) assert.equal(advice.kind, 'show', `${o} is a person's: one sentence`);
      if (['pending', 'offline', 'busy'].includes(o)) assert.equal(advice.kind, 'auto', `${o}: the app may look again without asking`);
    }
    for (const c of ADVICE_CODES) assert.ok(textOf(c, lang).length > 10);
  }
  assert.equal(adviceForOutcome('foreign', 'someone-else', ctx('en')).advice.code, 'other-account');
  assert.equal(adviceForOutcome('foreign', COIN, ctx('en')).advice.code, 'other-network');
  const e = (x: unknown) => adviceForError(x, ctx('en'));
  assert.deepEqual([e(new InvariantError('I1', 'x')).advice.code, e(new InvariantError('I1', 'x')).sendAgain], ['stopped', false]);
  assert.deepEqual([e('a string').advice.code, e('a string').advice.kind, e('a string').sendAgain], ['unknown', 'auto', false]);
  assert.deepEqual([e(new Error('socket hang up')).advice.code, e(new Error('x')).sendAgain], ['unknown', false]);
  assert.deepEqual([e(new NotSentError('x')).advice.code, e(new NotSentError('x')).sendAgain], ['not-sent', true]);
  const cns = new CallNotStoredError({ id: 'i1', circuitId: 'vote', scope: COIN }, 'dropped', 'never landed');
  assert.deepEqual([e(cns).advice.code, e(cns).sendAgain, e(cns).status], ['did-not-land', true, 'did-not-land']);
  const und = new CallNotStoredError({ id: 'i1', circuitId: 'vote', scope: COIN }, 'undecidable', 'FailFallible');
  assert.deepEqual([e(und).advice.code, e(und).status], ['partly-landed', 'needs-person']);
  ok(`table: ${OUT.length} outcomes x 2 languages -> one advice each (person's = show, waiting = auto), sendAgain only for dropped / not sent; ${ADVICE_CODES.length} codes have text`);
}

// ---- 7. docs/START.md and START.en.md: the code block is at most 20 lines, the same in both, and type-checks
{
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const block = (f: string) => { const m = /```ts\n([\s\S]*?)```/.exec(readFileSync(path.join(root, 'docs', f), 'utf8')); assert.ok(m, `${f}: no ts block`); return m[1]; };
  const ko = block('START.md'), en = block('START.en.md');
  const lines = ko.trimEnd().split('\n').length;
  assert.ok(lines <= 20, `START.md code is ${lines} lines`);
  const code = (s: string) => s.split('\n').map((l) => l.replace(/\/\/.*$/, '').trimEnd()).join('\n');
  assert.equal(code(ko), code(en), 'START.md and START.en.md have the same code (comments aside)');
  for (const [f, s] of [['START.md', ko], ['START.en.md', en]] as const) assert.match(readFileSync(path.join(root, 'docs', f), 'utf8'), new RegExp(`\\(${lines}(줄| lines)\\)`), `${f} heading says ${lines}`);
  const dir = mkdtempSync(path.join(tmpdir(), 'cg-start-doc-'));
  try {
    const file = path.join(dir, 'start-doc.ts');
    writeFileSync(file, [
      'declare const providers: any; declare const INDEXER_GRAPHQL_URL: string; declare const contractAddress: string; declare const compiledContract: unknown;',
      'declare function show(s: string): void; declare function freshPrivateState(): unknown; declare const sendButton: { disabled: boolean };',
      ko.replace("'@proof-kit/call-guard/start'", JSON.stringify(path.join(root, 'start', 'index.ts'))),
      'export { vote, onNewParticipantButton };',
    ].join('\n'));
    writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler', allowImportingTsExtensions: true, resolveJsonModule: true, noEmit: true, strict: true, skipLibCheck: true, lib: ['ES2022', 'DOM'], types: [] }, files: ['start-doc.ts'] }));
    const tsc = spawnSync(path.join(root, 'node_modules', '.bin', 'tsc'), ['-p', path.join(dir, 'tsconfig.json')], { encoding: 'utf8' });
    assert.equal(tsc.status, 0, `the START code does not type-check:\n${tsc.stdout}${tsc.stderr}`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  ok(`docs: START code is ${lines} lines (≤ 20), the same in ko and en, and type-checks against start/index.ts`);
}

console.log(`start unit: ${passed} ok`);
