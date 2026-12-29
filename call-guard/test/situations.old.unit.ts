// The cells of the situation table (criterion 13) that a review showed to happen although the table called them impossible (docs/fixes/g3-fix.md): the data of the app before this version beside every row
// (s-old), and what strikes a request while somebody joins (first): a joining builds no transaction, but it passes an open deployment of that contract on, so everything that can happen to a hand-over can happen then.
// The old store is the real one of midnight-js: over browser-level in the browser, in the folder where the program is started in Node. Both ways in one run, for one log (docs/status/make.ts).
//   node test/situations.old.unit.ts [part of an id...]
import { fork, spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Browser } from './aside.fixture.ts';
import { BrowserLevel } from 'browser-level';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { openNode, dirWorld } from './node.fixture.ts';
import { ADDR, PW, edit, memoryWorld } from './start.fixture.ts';
import { SPEC as DEPLOY, sent, statuses } from './deploy.fixture.ts';
import { Contracts, nameOf } from './authority.fixture.ts';
import { Bank, NIGHT, PayDevice } from './transfer.fixture.ts';
import { sameAccount } from '../start/account.ts';
import { cells, type Cell, type Job } from './situations.run.ts';

const ARGS = process.argv.slice(2), side = ARGS.includes('--b') ? 'b' : ARGS.includes('--n') ? 'n' : null, OLD = { tag: 'schnorr', value: '77'.repeat(32) } as any, MIDNIGHT = 'midnight-level-db', BESIDE = { startAsNewBeside: [MIDNIGHT] };
const SPEC: any = { contractAddress: ADDR, privateStateId: 'voter', compiledContract: { name: 'Voting' } }, PADDR = 'b2'.repeat(32), PLAIN: any = { contractAddress: PADDR, compiledContract: SPEC.compiledContract };
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)), until = async (what: string, f: () => unknown, ms = 20_000) => { for (const end = Date.now() + ms; !f();) { assert.ok(Date.now() < end, `never: ${what}`); await wait(5); } };
const CHILD = process.env.CG_OLD_CHILD; // a program that is killed at its request
if (CHILD) { process.chdir(path.join(CHILD, 'cwd')); const s: any = await openNode({ world: path.join(CHILD, 'w'), dir: path.join(CHILD, 'd'), hooks: { bytes: true, returns: { value: 42n }, answer: new Promise(() => {}) } as any }, { backup: 'remind', ...BESIDE }), j = await s.join(SPEC); void j.contract.callTx.vote(1n); setInterval(() => {}, 1_000); await new Promise(() => {}); }
if (!side) { let bad = 0; for (const s of ['--b', '--n']) bad ||= spawnSync(process.execPath, [import.meta.filename, s, ...ARGS], { stdio: 'inherit' }).status ?? 1; process.exit(bad); }

process.removeAllListeners('warning');
const top = mkdtempSync(path.join(tmpdir(), 'cg-old-')); process.on('exit', () => rmSync(top, { recursive: true, force: true })); let made = 0;
const official = (): any => levelPrivateStateProvider({ accountId: 'acct', privateStoragePasswordProvider: () => PW, ...(side === 'b' ? { levelFactory: (x: string) => new BrowserLevel(x) as any } : {}) } as any);
const old = async () => JSON.stringify([await official().forContract(ADDR).get('voter'), await official().getSigningKey(ADDR), await official().getSigningKey(PADDR)]);
/** One device of a person: open() opens the page, or starts the program, once more. In Node everything of it is in a folder of its own. */
async function device(shared?: any) {
  const at = path.join(top, `d${++made}`), dir = path.join(at, 'd'), world = shared?.world ?? path.join(at, 'w'), cwd = path.join(at, 'cwd'); for (const x of [cwd, world]) mkdirSync(x, { recursive: true }); process.chdir(cwd);
  if (side === 'b') for (const d of await indexedDB.databases()) await new Promise<void>((y) => { const r = indexedDB.deleteDatabase(d.name!); r.onsuccess = r.onerror = r.onblocked = () => y(); });
  const io = shared?.io ?? (side === 'b' ? memoryWorld() : dirWorld(world)), b = new Browser(io), hooks: any = { bytes: true }, c = new Contracts(io), bank = new Bank(io), pay = new PayDevice(bank); b.hooks = hooks; b.timing = { stallMs: 50 };
  c.at.set(ADDR, { key: nameOf(OLD), counter: 0n }); const env = { authority: c.tools(), transferTools: { paidIn: async () => [1], sameAccount }, timing: { stallMs: 50 } } as any, { timing: _, ...page } = env;
  return { at, dir, world, io, hooks, bank, went: () => sent(io).length, open: (o: any = {}) => (side === 'b' ? b.start({ backup: 'remind', wallet: pay.wallet({}) as any, ...o }, page) : openNode({ world, dir, hooks, env }, { backup: 'remind', wallet: pay.wallet({}) as any, ...o })) as Promise<any> };
}
type Dev = Awaited<ReturnType<typeof device>>;
const plant = async () => { const p = official(); for (const a of [ADDR, PADDR]) await p.setSigningKey(a, OLD); await p.forContract(ADDR).set('voter', { votes: 5, secret: 'old' }); };
const code = (r: any) => (r.ok ? r.advice?.code ?? 'ok' : r.advice.code), stateOf = (s: any) => s.vault.forContract(ADDR).get('voter') as Promise<any>;
const stopped = async (c: Cell, s: any, spec: any) => { for (const j of [await s.join(spec), await s.joinAsNew(spec, spec.privateStateId ? { votes: 0, secret: 'new' } : undefined)]) { assert.ok(!j.ok, 'joined beside the data of the app before'); assert.equal(j.advice.code, 'unreadable'); assert.equal(j.error.name, 'OldStoreError'); assert.doesNotMatch(j.advice.text, /holds no private data|join as new/i); c.also(`(join: ${j.advice.code})`); } };
/** What is seen where the app has said that it may join beside that store. */
const beside = async (c: Cell, d: Dev, spec: any) => { let s = await d.open(); await stopped(c, s, spec); await s.close(); s = await d.open(BESIDE); const j = await s.joinAsNew(spec, spec.privateStateId ? { votes: 0, secret: 'new' } : undefined); assert.ok(j.ok, j.advice?.text); return { s, c: j.contract }; };
const saved = async (s: any, votes: number) => { const v = await stateOf(s); assert.equal(v.votes, votes); assert.equal(v.secret, 'new'); };
/** The page or the program ends right after the hand-over, and is there again. */
const cut = async (d: Dev, s: any, press: any) => {
  if (side === 'n') { await s.close(); const p = fork(import.meta.filename, [], { env: { ...process.env, CG_OLD_CHILD: d.at }, stdio: 'ignore' }); await until('the program sends', () => d.went() > 0, 60_000); await wait(30); const gone = new Promise((r) => p.once('exit', r)); p.kill('SIGKILL'); await gone; }
  else { d.hooks.returns = { value: 42n }; d.hooks.answer = new Promise(() => {}); void press.callTx.vote(1n).catch(() => {}); await until('the page sends', () => d.went() > 0); await s.stop(); delete d.hooks.answer; }
  const t = await d.open(BESIDE); let rs = t.recovered; for (let i = 0; i < 200 && rs[0]?.advice.kind === 'auto'; i++) { await wait(30); rs = await t.recover(); } return { t, rs };
};
const ROWS: Record<string, (c: Cell, d: Dev) => Promise<any>> = {
  async call(c, d) { const x = await beside(c, d, SPEC), r = await x.c.callTx.vote(1n); assert.ok(r.ok, code(r)); c.say(code(r)); await saved(x.s, 1); assert.equal(d.went(), 1); return x.s; },
  async plain(c, d) { // and once it has joined, the store does not lock it out again, option or not (I461)
    const x = await beside(c, d, PLAIN), r = await x.c.callTx.vote(1n); assert.ok(r.ok, code(r)); c.say(code(r)); assert.equal(d.went(), 1); await x.s.close(); const s = await d.open(), j = await s.join(PLAIN); assert.ok(j.ok, j.advice?.text); c.say('(joined again)'); return s; },
  async batch(c, d) { const x = await beside(c, d, SPEC), r = await x.c.batch([{ circuit: 'vote', args: [1n] }, { circuit: 'reveal', args: [2n] }]); assert.ok(r.ok, code(r)); c.say(code(r)); assert.equal(d.went(), 1); return x.s; },
  async deploy(c, d) { const s = await d.open(); await stopped(c, s, SPEC); const r = await s.deploy({ ...DEPLOY, args: [] }); assert.ok(r.ok, code(r)); c.say(code(r)); assert.equal(d.went(), 1); return s; },
  async key(c, d) { // it needs no joining; the key the contract takes is in the old store, and the sentence says so (I462)
    const s = await d.open(), r = await s.replaceAuthority({ contractAddress: ADDR, compiledContract: SPEC.compiledContract }); assert.ok(!r.ok); assert.equal(r.status, 'needs-person'); assert.equal(r.error.name, 'OldStoreError', r.advice.text); assert.equal(d.went(), 0); c.say(code(r)); return s; },
  async pay(c, d) { const s = await d.open(); await stopped(c, s, SPEC); const r = await s.transfer({ paymentId: 'p', outputs: [{ kind: 'unshielded', type: NIGHT, value: 5n, recipient: 'bob' }] }); assert.ok(r.ok, code(r)); c.say(code(r)); assert.equal(d.bank.got('bob'), 5n); return s; },
  async steps(c, d) { const x = await beside(c, d, SPEC), r = await x.c.steps('both', { a: (k: any) => k.callTx.vote(1n), b: (k: any) => k.callTx.reveal(2n) }); assert.ok(r.ok, code(r)); c.say(code(r)); assert.equal(d.went(), 2); return x.s; },
  async backup(c, d) { let s = await d.open(); await stopped(c, s, SPEC); const no = await s.makeBackup(); assert.ok(!no.ok); assert.equal(no.advice.code, 'state-missing'); c.say(code(no)); await s.close(); const x = await beside(c, d, SPEC), m = await x.s.makeBackup(); assert.ok(m.ok); c.say(code(m)); return x.s; },
  async restore(c, d) { // of a backup of this version from another device; the store of before is then passed without an option
    const { file, key } = await other(d); await plant(); const s = await d.open(); await stopped(c, s, SPEC); const r = await s.restoreBackup(file, key); assert.ok(r.ok, r.advice.text); c.say(code(r)); const j = await s.join(SPEC); assert.ok(j.ok, j.advice?.text); await saved(s, 0); const v = await j.contract.callTx.vote(1n); assert.ok(v.ok, code(v)); c.say(code(v)); await saved(s, 1); assert.equal(d.went(), 1); return s; },
  async first(c, d) { const s = await d.open(); await stopped(c, s, SPEC); await stopped(c, s, PLAIN); assert.deepEqual((await s.vault.list()).entries, []); assert.equal(d.went(), 0); return s; },
  async recover(c, d) { const x = await beside(c, d, SPEC), { t, rs } = await cut(d, x.s, x.c); assert.equal(rs.length, 1); assert.equal(rs[0].outcome, 'stored'); c.say(rs[0].advice.code); await saved(t, 1); assert.equal(d.went(), 1); return t; },
  async result(c, d) { const x = await beside(c, d, SPEC), { t, rs } = await cut(d, x.s, x.c); assert.equal(rs[0]?.result, 42n); c.say(rs[0].advice.code); assert.equal(d.went(), 1); return t; },
  async cancel(c, d) { const a = await beside(c, d, SPEC); await a.s.close(); let answer!: () => void; d.hooks.balance = new Promise<void>((r) => { answer = r; }); const rows: any[] = [], s = await d.open({ ...BESIDE, onChange: (r: any) => rows.push(...r) }), j = await s.join(SPEC), p = j.contract.callTx.vote(1n); await until('a way to stop', () => rows.some((r) => r.cancel), 70_000); await rows.find((r) => r.cancel).cancel(); const r = await p; assert.equal(r.status, 'not-sent'); c.say(code(r)); delete d.hooks.balance; answer(); const q = await j.contract.callTx.vote(1n); assert.ok(q.ok, code(q)); c.say(code(q)); assert.equal(d.went(), 1); await saved(s, 1); return s; },
  async docs(c, d) { // the calls of the example in its order: join, where there is nothing joinAsNew, a request
    const s = await d.open(); const j = await s.join(SPEC); assert.ok(!j.ok); assert.equal(j.advice.code, 'unreadable', 'the example joins as new only at state-missing'); c.say(`(join: ${j.advice.code})`); assert.equal(d.went(), 0); return s; },
};
/** A backup of this version, made on another device of the person. */
async function other(d: Dev) { const s = await d.open(BESIDE), j = await s.joinAsNew(SPEC, { votes: 0, secret: 'new' }); assert.ok(j.ok); const m = await s.makeBackup(); assert.ok(m.ok); const file = await m.file.text(); await s.close(); if (side === 'n') rmSync(d.dir, { recursive: true, force: true }); else for (const x of await indexedDB.databases()) await new Promise<void>((y) => { const r = indexedDB.deleteDatabase(x.name!); r.onsuccess = r.onerror = r.onblocked = () => y(); }); if (side === 'b') { const e = await device(d); Object.assign(d, { open: e.open }); } return { file, key: m.code as string }; }

const refusedByNode = () => Object.assign(new Error('1010: Invalid Transaction: Custom error: 196'), { code: 1010 });
/** what: what the joining says, the row of the next page, and how many landed. */
const FIRST: Record<string, { strike(h: any, w: ReturnType<typeof worldOf>, id: string): void; after?(s: any, w: ReturnType<typeof worldOf>): Promise<void>; what: [string, string, number] }> = {
  'cut-after': { strike: (h) => { h.answer = new Promise(() => {}); }, what: ['checking', 'checking', 0] },
  'cut-landed': { strike: (h, w) => { w.hold(false); h.answer = new Promise(() => {}); }, what: ['joined', 'deployed', 1] },
  'w-lied': { strike: (h, w) => { w.hold(false); h.refuse = 'after-relay'; }, what: ['joined', 'deployed', 1] },
  'w-lied-late': { strike: (h) => { h.refuse = 'after-relay'; }, after: async (_s, w) => { await wait(60); w.block(); }, what: ['wallet-refused', 'deployed', 1] },
  'w-lied-other': { strike: (h) => { h.refuse = 'after-relay'; }, after: async (s, w) => { await s.join({ ...DEPLOY, contractAddress: ADDR }); await wait(60); w.block(); }, what: ['wallet-refused', 'deployed', 1] },
  'c-node': { strike: (h) => { const was = h.beforeSubmit; h.beforeSubmit = (tx: any) => { was(tx); throw refusedByNode(); }; }, what: ['checking', 'checking', 0] },
  'c-part': { strike: (_h, w, id) => { w.hold(false); statuses.set(id, 'PartialSuccess'); }, what: ['landed-but-changed', 'landed-but-changed', 1] },
};
const worldOf = (d: Dev) => { const file = (x: string, on: boolean) => (on ? writeFileSync(path.join(d.world, x), '') : rmSync(path.join(d.world, x), { force: true })), pool = () => readdirSync(path.join(d.world, 'mempool')); return {
  offline: (on: boolean) => (side === 'b' ? void edit(d.io, (w: any) => { w.offline = on; }) : file('offline', on)), hold: (on: boolean) => (side === 'b' ? void edit(d.io, (w: any) => { w.landOnSubmit = !on; }) : file('hold', on)),
  forget: () => (side === 'b' ? void edit(d.io, (w: any) => { w.mempool = {}; }) : pool().forEach((x) => rmSync(path.join(d.world, 'mempool', x)))), block: () => (side === 'b' ? void edit(d.io, (w: any) => { for (const t of Object.keys(w.mempool)) w.landed[t] = 1; w.mempool = {}; }) : pool().forEach((x) => writeFileSync(path.join(d.world, 'landed', x), ''))),
}; };
/** A deployment was handed over and is in no block; the page is opened while the indexer is away, and the person joins at that address: the joining hands the same transaction over once more, and is struck there. */
async function first(c: Cell, col: string, press: 'join' | 'joinAsNew'): Promise<void> {
  const d = await device(), w = worldOf(d), h = d.hooks, x = FIRST[col]; let id = '', during = 0, joining = false; h.beforeSubmit = (tx: any) => { id = tx.id; if (joining) during++; }; h.answer = new Promise(() => {}); w.hold(true);
  let s = await d.open(); void s.deploy({ ...DEPLOY, args: [] }).catch(() => {}); await until('the deployment is handed over', () => id); await wait(side === 'b' ? 900 : 2_400); await s.stop(); delete h.answer; w.forget();
  w.offline(true); s = await d.open(); const at = s.recovered.find((r: any) => r.deployment)?.deployment.contractAddress; assert.ok(at); w.offline(false); s.stop(); /* (the page's own watch is off: what is sent now, the joining sends) */ const spec: any = { contractAddress: at, privateStateId: 'owner', compiledContract: DEPLOY.compiledContract };
  x.strike(h, w, id); joining = true; const r = await (press === 'join' ? s.join(spec) : s.joinAsNew(spec, { count: 1 })); joining = false; assert.equal(during, 1, 'handed over during the joining'); c.hits++; const [says, row, landed] = x.what; assert.equal(r.ok ? 'joined' : r.advice.code, says); c.also(says);
  await x.after?.(s, w); delete h.answer; delete h.refuse; h.beforeSubmit = undefined; await s.stop(); await wait(700); const t = await d.open(), rows = t.recovered.map((y: any) => y.advice.code); assert.deepEqual(rows, [row]); c.also(row);
  const j = await t.join(spec); assert.equal(j.ok ? 'deployed' : j.advice.code, row); assert.equal(Object.keys(d.io.read().landed).length, landed, 'it landed another number of times'); if (j.ok) assert.equal((await t.vault.forContract(at).get('owner')).count, 41, 'the state of the deployment, and not one made anew'); await t.close();
}
const jobs: Job[] = [
  ...Object.entries(ROWS).map(([row, f]) => ({ row, col: 's-old', run: async (c: Cell) => { const d = await device(); await plant(); const was = await old(), s = await f(c, d); assert.equal(await old(), was, 'the old store was changed'); c.hits++; await s.close(); } })),
  ...Object.keys(FIRST).map((col) => ({ row: 'first', col, run: async (c: Cell) => { for (const p of ['joinAsNew', 'join'] as const) await first(c, col, p); } })),
];
await cells(side, jobs);
