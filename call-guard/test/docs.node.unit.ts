// The Node code a person copies first, run as it stands: docs/START-NODE.md and .en.md, type-checked with nothing but what the page says the app has, then run by the
// real startCallGuardNode() over real folders and the fake chain: the first start with --new, a request, a restart without it, a new machine with the same secrets.
// Then the pieces by hand, the "Node" example of docs/REFERENCE.md and .en.md: done, refused by the wallet, not sent, and landed with nobody told.
//   node test/docs.node.unit.ts
import './fast-kdf.ts';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import type { StartSession } from '../start/node.ts';
import * as core from '../src/index.ts';
import { newRecoveryCode } from '../start/node.ts';
import { openNode, SPEC, dirWorld, envelopes, handed } from './node.fixture.ts';
import { tempDir } from './tmp.ts';
import { ADDR, PW, fakeProviders, type Hooks } from './start.fixture.ts';
import { chainOf, sdkOf } from './deploy.fixture.ts';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), read = (f: string) => readFileSync(path.join(root, f), 'utf8'), Fn = Object.getPrototypeOf(async () => {}).constructor;
const js = (code: string) => ts.transpile(code.replace(/^import .*\n/gm, ''), { target: ts.ScriptTarget.ES2022 }), ok = (m: string) => console.log(`ok ${m}`);
const tmp = process.argv[2] === 'cut' ? '' : tempDir('cg-docs-node-'); // the process that is killed makes none
const pages = ['docs/START-NODE.md', 'docs/START-NODE.en.md'], IMPORT = "import { startCallGuardNode } from '@proof-kit/call-guard/start/node';\n";
const example = (f: string) => { const b = [...read(f).matchAll(/```ts\n([\s\S]*?)```/g)].map((m) => m[1]).filter((x) => !x.startsWith('// recipe: ') /* (test/recipes.unit.ts runs those) */); assert.equal(b.length, 1, f); assert.ok(b[0].startsWith(IMPORT), f); assert.ok(b[0].trimEnd().split('\n').length <= 30, `${f}: a short one`); return b[0]; };

if (process.argv[2] !== 'cut') {
  const has = 'declare const providers: any, INDEXER_GRAPHQL_URL: string, contractAddress: string, compiledContract: unknown; declare function log(s: string): void; declare function freshPrivateState(): unknown;';
  const files = pages.map((f, i) => { const n = `page${i}.ts`; writeFileSync(path.join(tmp, n), `${example(f).replace("'@proof-kit/call-guard/start/node'", JSON.stringify(path.join(root, 'start', 'node.ts')))}\n${has}\nexport { vote };`); return n; });
  writeFileSync(path.join(tmp, 'tsconfig.json'), JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler', allowImportingTsExtensions: true, resolveJsonModule: true, noEmit: true, strict: true, skipLibCheck: true, lib: ['ES2022', 'DOM'], types: ['node'], typeRoots: [path.join(root, 'node_modules', '@types')] }, files }));
  const r = spawnSync(path.join(root, 'node_modules', '.bin', 'tsc'), ['-p', path.join(tmp, 'tsconfig.json')], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout);
  ok(`${pages.join(' and ')} type-check with nothing but what the page names`);
}

if (process.argv[2] !== 'cut') for (const [i, f] of pages.entries()) {
  const at = path.join(tmp, `app${i}`), world = path.join(at, 'world'), code = await newRecoveryCode(), hooks: Hooks = {}; let secret = PW;
  const run = async (dir: string, ...argv: string[]) => {
    const log: string[] = []; let s!: StartSession;
    const names: Record<string, unknown> = {
      startCallGuardNode: async ({ providers: _p, indexerUri: _i, name: _n, dir: d, ...o }: any) => { assert.equal(d, './data'); return s = await openNode({ world, dir: path.join(at, dir), hooks }, o); },
      process: { env: { STORE_PASSWORD: secret, RECOVERY_CODE: code, BACKUP_DIR: path.join(at, 'backup') }, argv: ['node', 'app.ts', ...argv] },
      providers: {}, INDEXER_GRAPHQL_URL: 'http://indexer.test', contractAddress: ADDR, compiledContract: SPEC.compiledContract, freshPrivateState: () => ({ votes: 0, secret: 'mine' }), log: (x: string) => { log.push(x); },
    };
    const app = await new Fn(...Object.keys(names), `${js(example(f))}\nreturn { vote };`)(...Object.values(names)); return { ...app, log, get s() { return s; } };
  };
  await assert.rejects(run('data'), /state-missing/, 'without --new nothing is made up'); assert.equal(handed(world).length, 0);
  let a = await run('data', '--new'); assert.ok((await a.vote(1)).ok); assert.equal(a.log.length, 1); assert.equal(handed(world).length, 1); assert.equal(envelopes(path.join(at, 'backup')).length, 1, 'the backup was there first'); await a.s.close();
  a = await run('data', '--new'); assert.ok((await a.vote(2)).ok); const st: any = await a.s.vault.forContract(ADDR).get('voter'); assert.deepEqual([st.votes, st.secret], [2, 'mine'], '--new left in: what was there is joined, not written over'); await a.s.close();
  // in a block, and the process ends before it hears of it
  a = await run('data'); hooks.answer = new Promise(() => {}); hooks.afterSubmit = () => a.s.stop(); void a.vote(3); for (let k = 0; k < 400 && handed(world).length < 3; k++) await new Promise((r) => setTimeout(r, 5)); assert.equal(handed(world).length, 3); hooks.answer = undefined; hooks.afterSubmit = undefined;
  secret = 'Another-Machine-2026!x'; // (the password of the other machine is its own)
  const b = await run('elsewhere'); assert.equal((await b.s.vault.forContract(ADDR).get('voter') as any).secret, 'mine', 'the new machine has the data'); const r = await b.vote(3); assert.equal(r.status, 'already-done', 'F4: the new machine is told once of what landed with nobody told'); assert.equal(handed(world).length, 3, 'and has not sent it again'); assert.ok((await b.vote(4)).ok); await b.s.close();
}
if (process.argv[2] !== 'cut') for (const f of pages) { // I630: the indexer is away at the start: said once, asked again, and gone on with; an end that needs a person closes and throws
  for (const last of ['ok', 'state-missing']) {
    let joins = 0, closed = 0; const log: string[] = [], waited: number[] = [], auto = { ok: false, advice: { kind: 'auto', code: 'network-down', text: 'waits' } };
    const cg = { recovered: [], close: async () => { closed++; }, join: async () => (++joins < 4 ? auto : last === 'ok' ? { ok: true, contract: { callTx: { vote: async () => ({ ok: true }) } } } : { ok: false, advice: { kind: 'show', code: last, text: 'no data here' } }) };
    const names: Record<string, unknown> = { startCallGuardNode: async () => cg, process: { env: {}, argv: [] }, setTimeout: (r: () => void, ms: number) => { waited.push(ms); setImmediate(r); }, providers: {}, INDEXER_GRAPHQL_URL: '', contractAddress: ADDR, compiledContract: {}, freshPrivateState: () => ({}), log: (x: string) => { log.push(x); } };
    const app = new Fn(...Object.keys(names), `${js(example(f))}\nreturn { vote };`)(...Object.values(names));
    if (last === 'ok') { assert.ok((await (await app).vote(1)).ok); assert.equal(log.filter((x) => x === 'waits').length, 1); assert.equal(closed, 0); } else { await assert.rejects(app, /state-missing/); assert.deepEqual([log, closed], [['waits', 'no data here'], 1]); }
    assert.deepEqual([joins, waited], [4, [5_000, 5_000, 5_000]]);
  }
}
if (process.argv[2] !== 'cut') ok('I630 START-NODE, both languages: a join that cannot reach the network is made again until it can');
if (process.argv[2] !== 'cut') ok('docs/START-NODE.md and START-NODE.en.md, run as they stand: nothing is made up without --new, the backup is there before the first request, --new left in writes over nothing, a new machine with the code (and another password) goes on, and is stopped once at a request that landed with nobody told');

/** The pieces by hand, in a folder: the example, and what it showed. The app's own store is a file here. */
async function pieces(f: string, at: string, hooks: Hooks) {
  const body = /### Node\n\n(?:[^`\n][^\n]*\n\n)*```ts\n([\s\S]*?)```/.exec(read(f))?.[1]; assert.ok(body, `${f}: the Node example is not there`);
  const io = dirWorld(path.join(at, 'world')), SHOWS = ['showDone', 'showBusy', 'showPending', 'showRefused', 'showNotSent', 'showCheckAgain'], showed: string[] = [], state = path.join(at, 'state.json');
  const store: any = { forContract: () => ({ get: async () => (existsSync(state) ? JSON.parse(readFileSync(state, 'utf8')) : { votes: 0, secret: 'mine' }), set: async (_: string, v: any) => { writeFileSync(state, JSON.stringify(v)); } }), setContractAddress() {} };
  const names: Record<string, unknown> = {
    ...core, FileJournalStore: class extends core.FileJournalStore { constructor(_dir: string, pw: string) { super(path.join(at, 'journal'), pw); } },
    createCallGuard: (_: any, o: any) => { assert.equal(typeof o.indexerUri, 'string'); return core.createCallGuard({ ...fakeProviders(io, hooks), privateStateProvider: store } as any, { ...o, indexerUri: undefined, chain: chainOf(io), sdk: sdkOf(io, hooks), waitMs: 200, pollMs: 2, ttlMarginMs: 1_000, refusedSettleMs: 0 /* (a new transaction after a refusal: I402 sends the first one's bytes else) */ } as any); },
    password: PW, compiledContract: {}, contractAddress: ADDR, circuitId: 'reveal', privateStateId: 'voter', args: [1n], log: () => {}, ...Object.fromEntries(SHOWS.map((x) => [x, () => { showed.push(x); }])),
  };
  await new Fn(...Object.keys(names), js(body).replace(/const providers = \{[^\n]*\n/, "const providers = { walletProvider: { getCoinPublicKey: () => 'c0'.repeat(32) } };\n"))(...Object.values(names));
  return { showed, landed: Object.keys(io.read().landed).length, votes: (await store.forContract(ADDR).get()).votes };
}
if (process.argv[2] === 'cut') { await pieces(process.argv[3], process.argv[4], { afterSubmit: () => process.kill(process.pid, 'SIGKILL') }); throw new Error('it was not cut'); }

for (const f of ['docs/REFERENCE.md', 'docs/REFERENCE.en.md']) {
  const at = path.join(tmp, path.basename(f));
  assert.deepEqual(await pieces(f, at, {}), { showed: [], landed: 1, votes: 1 }, 'done, and nothing to show');
  assert.deepEqual(await pieces(f, at, { refuse: 'before' }), { showed: ['showRefused'], landed: 1, votes: 1 }); assert.deepEqual(await pieces(f, at, { buildThrows: new Error('the proof server is down') }), { showed: ['showNotSent'], landed: 1, votes: 1 });
  const cut = spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'cut', f, at], { encoding: 'utf8' }); assert.equal(cut.signal, 'SIGKILL', cut.stderr);
  assert.deepEqual(await pieces(f, at, {}), { showed: ['showDone', 'showDone'], landed: 2, votes: 2 }, 'the process was killed when it was in a block: said at the start, and the same request is stopped once'); assert.deepEqual(await pieces(f, at, {}), { showed: [], landed: 3, votes: 3 }, 'it was told: one more is one more');
}
ok('the Node example of docs/REFERENCE.md and REFERENCE.en.md, run as it stands: done, refused, not sent; killed with SIGKILL when the call was in a block: the next start saves it, says so, and does not send it again');
