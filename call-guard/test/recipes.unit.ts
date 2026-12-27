// The recipes of docs/START-DETAILS.md and .en.md ("Not losing the secrets your app makes"), taken out of the pages and run as they stand by the real start path over the fake
// chain; and, with the real midnight-js and a compiled contract (test/nowitness/vote.compact), that a circuit without witnesses hands the private state back as it was.
//   node test/recipes.unit.ts [name of a recipe]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { Person, Device, SPEC, SPEC2, edit, join, state, type Page } from './backup-first.fixture.ts';
import { block } from './deploy.fixture.ts';
import { ADDR, memoryWorld, type Hooks } from './start.fixture.ts';

const only = process.argv[2], Fn = Object.getPrototypeOf(async () => {}).constructor, read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'); let passed = 0;
const pages = ['docs/START-DETAILS.md', 'docs/START-DETAILS.en.md'], found = (f: string) => new Map([...read(f).matchAll(/```ts\n\/\/ recipe: ([a-z-]+)\n([\s\S]*?)```/g)].map((m) => [m[1], m[2]]));
const strip = (code: string) => ts.transpile(code, { target: ts.ScriptTarget.ES2022, removeComments: true }).replace(/'[^'\n]*[가-힣ㄱ-ㅎ][^'\n]*'|'I am new in[^']*'/g, "''").replace(/\s+/g, ' ');
const NAMES = ['secret-argument', 'secret-in-a-call', 'no-witness', 'shared-secret', 'rooms', 'redeployed'];
{ const [ko, en] = pages.map(found); assert.deepEqual([...ko.keys()], NAMES); assert.deepEqual([...en.keys()], NAMES); for (const n of NAMES) assert.equal(strip(ko.get(n)!), strip(en.get(n)!), `${n}: the two languages differ`); }

const compiledContract = SPEC.compiledContract, commit = async (x: unknown) => JSON.stringify(x, (_k, v) => (typeof v === 'bigint' ? `${v}` : v instanceof Uint8Array ? [...v] : v)); let n = 0; const newSecret = () => `secret-${++n}`;
/** The recipe with these names, and what it left in the variables of `out`. */
const run = (page: string, name: string, out: string[], names: Record<string, unknown>) => new Fn(...Object.keys(names), `let opened;\n${ts.transpile(found(page).get(name)!, { target: ts.ScriptTarget.ES2022 })}\nreturn { ${out.join(', ')} };`)(...Object.values(names));
const recipe = async (name: string, what: string, f: (page: string) => Promise<void | 'not run'>) => { if (only && only !== name) return; for (const p of pages) if (await f(p) === 'not run') return; passed++; console.log(`ok ${name}: ${what}`); };
const world = async (hooks: Hooks = {}) => { const io = memoryWorld(), me = new Person(io), d = new Device(io), s = await me.open(d, { hooks }), code = await me.ready(s); return { io, me, d, s, code, hooks }; };
/** Another device of the same person, with what the store and the code give it. */
const another = async (w: { io: any; me: Person; code: string }): Promise<Page> => { const t = await w.me.open(new Device(w.io)), r = await t.restoreBackup(null, w.code); assert.ok(r.ok, `${r.advice.code}`); return t; };

await recipe('secret-argument', 'the secret of a deployment is in the store and the backup before the wallet is asked: a tab that closed, and another device, have it', async (page) => {
  { const w = await world(), { r, opened } = await run(page, 'secret-argument', ['r', 'opened'], { cg: w.s, compiledContract, commit, crypto }); assert.ok(r.ok, r.advice?.text); assert.equal(opened.amount, 700n); assert.equal(opened.salt.length, 32); assert.equal(w.d.made[0].state.args[0], await commit({ amount: 700n, salt: opened.salt })); w.s.stop(); }
  const w = await world(); edit(w.io, (x) => { x.landOnSubmit = false; }); const { r } = await run(page, 'secret-argument', ['r'], { cg: w.s, compiledContract, commit, crypto }); assert.ok(!r.ok); assert.equal(await w.me.allHeld(), 1); // nobody heard the end of it
  const b = await w.me.open(await w.d.died()); block(w.io); await b.recover(); const at = w.d.made[0].address; assert.equal((await b.vault.open(at as any, 'bid') as any).amount, 700n); b.stop();
  const t = await another(w); await t.recover(); assert.equal((await t.vault.open(at as any, 'bid') as any).amount, 700n); t.stop();
});

await recipe('secret-in-a-call', 'the secret of a call is stored before anything is proved, once', async (page) => {
  if (!existsSync(new URL('../start/given.ts', import.meta.url))) { console.log('-- secret-in-a-call: callTxWith({ patchState }) (I231) is not in this tree: not run'); return 'not run'; }
  const w = await world({ nextState: (x) => ({ ...x, votes: x.votes + 1 }) }), j = await w.s.joinAsNew(SPEC, { votes: 0, secret: 's' }); assert.ok(j.ok); edit(w.io, (x) => { x.landOnSubmit = false; });
  const { q } = await run(page, 'secret-in-a-call', ['q'], { contract: j.contract, commit, crypto }); assert.ok(!q.ok); assert.equal(await w.me.allHeld(), 1); w.d.life.dead = true;
  const t = await another(w); assert.equal((await state(t)).bid.amount, 900n); block(w.io); await t.recover(); await join(t); const s = await state(t); assert.deepEqual([s.bid.amount, s.votes], [900n, 1]); t.stop();
});

await recipe('no-witness', 'a contract without witnesses keeps the secret of its person across calls, a restart and a restore', async (page) => {
  const w = await world({ nextState: (x) => x }), { j, me } = await run(page, 'no-witness', ['j', 'me'], { cg: w.s, contractAddress: ADDR, compiledContract, newSecret, commit }); assert.ok(j.ok); assert.match(me.secret, /^secret-/);
  assert.ok((await j.contract.callTx.vote('again')).ok); assert.deepEqual(await w.s.vault.open(ADDR as any, 'me'), me); assert.equal(Object.keys(w.io.read().landed).length, 2); w.s.stop();
  const t = await another(w); assert.deepEqual(await t.vault.open(ADDR as any, 'me'), me); t.stop();
});
if (!only || only === 'no-witness') { // the same with the real midnight-js, up to the unproven transaction
  const [{ CompiledContract }, S, { NodeZkConfigProvider }, L, T] = await Promise.all([import('@midnightntwrk/midnight-js-protocol/v9/compact-js'), import('@midnightntwrk/midnight-js-contracts'), import('@midnightntwrk/midnight-js-node-zk-config-provider'), import('@midnightntwrk/ledger-v9'), import('@midnightntwrk/midnight-js-types')]) as any[];
  const dir = fileURLToPath(new URL('./nowitness', import.meta.url)), app = await import('./nowitness/contract/index.js' as string), zk = new NodeZkConfigProvider(dir), of = (c: string, x: any) => T[c].fromBytes('v9', x.serialize());
  const cc = CompiledContract.make('nowitness', app.Contract).pipe(CompiledContract.withVacantWitnesses, CompiledContract.withCompiledFileAssets(dir)), coin = L.sampleCoinPublicKey(), enc = L.sampleEncryptionPublicKey(), config = { networkId: 'undeployed', ttlSeconds: 600 }, mine = { secret: 'ab'.repeat(32), n: 3n };
  const made = await S.createLedger9UnprovenDeployTx({ zkConfigProvider: zk, walletProvider: { getCoinPublicKey: () => coin, getEncryptionPublicKey: () => enc }, config }, { compiledContract: cc, signingKey: L.sampleSigningKey('schnorr'), initialPrivateState: mine, args: [] }); assert.deepEqual(made.private.initialPrivateState, mine);
  let now = made.private.initialPrivateState;
  for (let i = 0; i < 3; i++) now = (await S.createLedger9UnprovenCallTxFromInitialStates(zk, { compiledContract: cc, contractAddress: made.public.contractAddress, circuitId: 'vote', args: [new Uint8Array(32).fill(i)], coinPublicKey: coin, initialContractState: made.public.initialContractState, initialZswapChainState: of('SerializedZswapChainState', new L.ZswapChainState()), ledgerParameters: of('SerializedLedgerParameters', L.LedgerParameters.initialParameters()), config, initialPrivateState: now }, enc)).private.nextPrivateState;
  assert.deepEqual(now, mine); passed++; console.log('ok no-witness, with the real midnight-js: the private state comes back as it went in, call after call');
}

await recipe('shared-secret', 'one secret under an address of the app: in the backup before the first request of any contract, never made twice', async (page) => {
  const io = memoryWorld(), me = new Person(io), d = new Device(io), s = await me.open(d), a = await run(page, 'shared-secret', ['mine', 'iAmNew', 'HOME'], { cg: s, newSecret });
  assert.equal(await a.mine(), undefined); await a.iAmNew(); const secret = await a.mine(); assert.match(secret, /^secret-/); await assert.rejects(a.iAmNew()); assert.equal(await a.mine(), secret, 'not written over');
  const code = await me.ready(s); for (const spec of [SPEC, SPEC2]) { const j = await s.joinAsNew(spec, { votes: 0, secret: 's' }); assert.ok(j.ok); const r = await (j.contract.callTx as any).vote(1n); assert.ok(r.ok, r.advice?.text); } assert.equal(await me.allHeld(), 2); s.stop();
  const t = await another({ io, me, code }), b = await run(page, 'shared-secret', ['mine'], { cg: t, newSecret }); assert.equal(await b.mine(), secret); t.stop();
});

await recipe('rooms', 'a second device in a room is asked and not started over; its restore brings the secret', async (page) => {
  const w = await world(), asked: string[] = []; let say = 'new', code = '';
  const { enter } = await run(page, 'rooms', ['enter'], { cg: w.s, compiledContract, newSecret, askNewOrBefore: async () => { asked.push("?"); return say; }, askCode: async () => code });
  const j = await enter(ADDR); assert.ok(j.ok); assert.ok((await j.contract.callTx.vote(1n)).ok); const mine = await w.s.vault.open(ADDR as any, 'player'); assert.equal(asked.length, 1); assert.ok((await enter(ADDR)).ok); assert.equal(asked.length, 1, 'in the room already'); w.s.stop();
  const t = await w.me.open(new Device(w.io)), other = await run(page, 'rooms', ['enter'], { cg: t, compiledContract, newSecret, askNewOrBefore: async () => { asked.push("?"); return say; }, askCode: async () => code }); say = 'other'; code = w.code;
  const k = await other.enter(ADDR); assert.ok(k.ok, k.advice?.text); assert.equal(asked.length, 2); assert.deepEqual(await t.vault.open(ADDR as any, 'player'), mine); assert.ok((await k.contract.callTx.vote(2n)).ok); t.stop();
});

await recipe('redeployed', 'the secret moves from the old address to the new one, once; the old one stays', async (page) => {
  const w = await world(), j = await w.s.joinAsNew(SPEC, { votes: 0, secret: 'mine' }); assert.ok(j.ok); assert.ok((await (j.contract.callTx as any).vote(1n)).ok); const old = await state(w.s), OLD = SPEC.contractAddress, NEW = SPEC2.contractAddress;
  const { moved } = await run(page, 'redeployed', ['moved'], { cg: w.s, OLD, NEW, compiledContract }); assert.ok(moved.ok, moved.advice?.text); assert.ok((await moved.contract.callTx.vote(2n)).ok); const now = await state(w.s, SPEC2); assert.deepEqual([now.secret, now.votes], ['mine', 2]); assert.deepEqual(await state(w.s), old); w.s.stop();
  const u = await w.me.open(await w.d.died()), again = await run(page, 'redeployed', ['moved'], { cg: u, OLD, NEW, compiledContract }); assert.ok(again.moved.ok); assert.deepEqual(await state(u, SPEC2), now, 'the next page takes what is there'); u.stop();
  const t = await another(w); await join(t, SPEC2); assert.deepEqual(await state(t, SPEC2), now); t.stop();
});
console.log(`recipes unit: ${passed} ok`);
