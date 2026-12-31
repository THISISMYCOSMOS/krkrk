// The recipes of docs/START-DETAILS.md and .en.md ("Not losing the secrets your app makes"), taken out of the pages and run as they stand by the real start path over the fake
// chain; and, with the real midnight-js and a compiled contract (test/nowitness/vote.compact), that a circuit without witnesses hands the private state back as it was.
//   node test/recipes.unit.ts [name of a recipe]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { createClosing } from '../start/closing.ts';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { Person, Device, SPEC, SPEC2, edit, join, state, type Page } from './backup-first.fixture.ts';
import { block } from './deploy.fixture.ts';
import { memoryCopies } from '../start/copies.ts';
import { createVault, memoryLocks } from '../vault/index.ts';
import { onlyBalances } from '../src/providers.ts';
import { rejected } from './transfer.fixture.ts';
import { ADDR, fakeProviders, memoryWorld, rawVault, type Hooks } from './start.fixture.ts';

const only = process.argv[2], Fn = Object.getPrototypeOf(async () => {}).constructor, read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'); let passed = 0;
const pages = ['docs/START-DETAILS.md', 'docs/START-DETAILS.en.md'], found = (f: string) => new Map([...read(f).matchAll(/```ts\n\/\/ recipe: ([a-z-]+)\n([\s\S]*?)```/g)].map((m) => [m[1], m[2]]));
const strip = (code: string) => ts.transpile(code, { target: ts.ScriptTarget.ES2022, removeComments: true }).replace(/'[^'\n]*[가-힣ㄱ-ㅎ][^'\n]*'|'I am new in[^']*'/g, "''").replace(/\s+/g, ' ');
const NEW = ['one-session', 'which-request', 'after-success', 'what-is-here', 'erase', 'passphrase'], NAMES = ['two-contracts', ...NEW, 'secret-argument', 'secret-in-a-call', 'no-witness', 'shared-secret', 'typed-account', 'rooms', 'redeployed', 'no-wallet', 'wallet-only-pays'];
{ const [ko, en] = pages.map(found); assert.deepEqual([...ko.keys()], NAMES); assert.deepEqual([...en.keys()], NAMES); for (const n of NAMES) assert.equal(strip(ko.get(n)!), strip(en.get(n)!), `${n}: the two languages differ`); }
const nodePages = ['docs/START-NODE.md', 'docs/START-NODE.en.md']; { const [ko, en] = nodePages.map(found); assert.deepEqual([...ko.keys()], ['job-again']); assert.equal(strip(ko.get('job-again')!), strip(en.get('job-again')!)); }

const compiledContract = SPEC.compiledContract, commit = async (x: unknown) => JSON.stringify(x, (_k, v) => (typeof v === 'bigint' ? `${v}` : v instanceof Uint8Array ? [...v] : v)); let n = 0; const newSecret = () => `secret-${++n}`;
/** The recipe with these names, and what it left in the variables of `out`. */
const run = (page: string, name: string, out: string[], names: Record<string, unknown>, change = (code: string) => code) => new Fn(...Object.keys(names), `let opened;\n${ts.transpile(change(found(page).get(name)!), { target: ts.ScriptTarget.ES2022 })}\nreturn { ${out.join(', ')} };`)(...Object.values(names));
const recipe = async (name: string, what: string, f: (page: string) => Promise<void | 'not run'>) => { if (only && only !== name) return; for (const p of pages) if (await f(p) === 'not run') return; passed++; console.log(`ok ${name}: ${what}`); };
const world = async (hooks: Hooks = {}) => { const io = memoryWorld(), me = new Person(io), d = new Device(io), s = await me.open(d, { hooks }), code = await me.ready(s); return { io, me, d, s, code, hooks }; };
/** Another device of the same person, with what the store and the code give it. */
const another = async (w: { io: any; me: Person; code: string }): Promise<Page> => { const t = await w.me.open(new Device(w.io)), r = await t.restoreBackup(null, w.code); assert.ok(r.ok, `${r.advice.code}`); return t; };

// What a person does to every one of them (I360): refuses and presses with another value, closes the tab while it is proved, and a request that was refused lands all the same.
const PRESSED = ['refused in the window, then another value', 'the tab closed while it was proved, then pressed again', 'refused, then another value, and the refused one lands'] as const;
/** Presses twice under it. press: the recipe with its n-th value. Every one of them that is on the chain is given to `opens`, on this device and on another one that has nothing but the code. */
async function pressed(how: typeof PRESSED[number], o: { hooks?: Hooks; before?: (w: Awaited<ReturnType<typeof world>>) => Promise<void>; at: (s: Page) => Promise<any>; press: (at: any, s: Page, n: 1 | 2) => Promise<{ r: any; id: string }>; opens: (s: Page, id: string) => Promise<boolean> }) {
  const hooks: any = { nextState: (x: any) => ({ ...x, votes: (x.votes ?? 0) + 1 }), ...o.hooks }, w = await world(hooks); let s = w.s; await o.before?.(w); const base = Object.keys(w.io.read().landed).length, landed = () => Object.keys(w.io.read().landed).length - base; let at = await o.at(s), a: { r: any; id: string } | undefined;
  if (how.startsWith('refused in')) { const no = Promise.reject(rejected()); no.catch(() => {}); hooks.balance = no; a = await o.press(at, s, 1); assert.equal(a.r.ok, false); hooks.balance = undefined; }
  else if (how.startsWith('the tab')) { hooks.prove = new Promise(() => {}); void o.press(at, s, 1).catch(() => {}); await new Promise((y) => setTimeout(y, 200)); hooks.prove = undefined; s = await w.me.open(await w.d.died(), { hooks }); await s.recover(); at = await o.at(s); }
  else { hooks.refuse = 'after-relay'; edit(w.io, (x) => { x.landOnSubmit = false; }); a = await o.press(at, s, 1); assert.equal(a.r.ok, false); hooks.refuse = undefined; hooks.proved = () => { hooks.proved = undefined; block(w.io); edit(w.io, (x) => { x.landOnSubmit = true; }); }; }
  const b = await o.press(at, s, 2); if (!landed()) block(w.io); /* (the same request again is the same transaction, sent on) */ await s.recover(); const n = landed(), on = n === 2 ? [a!.id, b.id] : n === 1 ? [b.r.ok ? b.id : a!.id] : []; assert.ok(on.length, `${how}: nothing landed (${b.r.advice?.code})`);
  for (const id of on) assert.ok(await o.opens(s, id), `${how}: what the contract holds cannot be opened: ${id}`); await s.makeBackup(); await new Promise((y) => setTimeout(y, 1_700)); const t = await another(w); await t.recover(); for (const id of on) assert.ok(await o.opens(t, id), `${how}, on another device: ${id}`); t.stop(); s.stop();
}
/** Pressed again after the page died at any step of it, the work is there once. */
const landedOf = (io: any) => Object.keys(io.read().landed).length;
await recipe('two-contracts', 'one steps() on each: cut before or after any hand-over, or told and delivered again, one mint and one join', async (page) => {
  const both = async (s: Page) => { const c: any[] = []; for (const spec of [SPEC, SPEC2]) { const j = await s.join(spec), k = j.ok ? j : await s.joinAsNew(spec, { votes: 0, secret: 's' }); assert.ok(k.ok); c.push(k.contract); } return run(page, 'two-contracts', ['play'], { token: c[0], game: c[1] }, (x) => x.replace(/callTx\.(mint|join)/g, 'callTx.vote')); };
  for (const [step, nth] of [['hand over', 1], ['answered', 1], ['hand over', 2], ['answered', 2], ['told', 1]] as const) { const w = await world({ nextState: (x) => ({ ...x, votes: x.votes + 1 }) }), a = await both(w.s); let n = 0;
    if (step === 'told') assert.ok((await a.play(7n)).ok); else { w.d.life.on = (what: string) => { if (what === step && ++n === nth) { w.d.life.dead = true; throw new Error('killed'); } }; void a.play(7n).catch(() => {}); for (let i = 0; i < 2_000 && !w.d.life.dead; i++) await new Promise((y) => setTimeout(y, 5)); assert.ok(w.d.life.dead); }
    const s = await w.me.open(await w.d.died(), { hooks: w.hooks }); await s.recover(); const b = await both(s); let r = await b.play(7n); for (let i = 0; i < 3 && !r.ok; i++) { assert.ok(r.sendAgain || r.advice.kind === 'auto', r.advice.text); block(w.io); await s.recover(); r = await b.play(7n); } assert.ok(r.ok, r.advice?.text); assert.equal(landedOf(w.io), 2, `${step} ${nth}`); s.stop(); }
});
// ---- "Adding it to screens you already have"
if (!only || NEW.includes(only)) { // they compile against the package's own types, with nothing but what the page names
  const root = fileURLToPath(new URL('..', import.meta.url)), dir = mkdtempSync(path.join(tmpdir(), 'cg-recipes-')), at = (f: string) => JSON.stringify(path.join(root, f));
  try {
    const has = `import { startCallGuard, type StartSession } from '@proof-kit/call-guard/start';\ndeclare const cg: StartSession, providers: any, accountId: string, networkId: string, indexerUri: string; declare function optionsFor(w: any): import('@proof-kit/call-guard/start').StartOptions; declare function lookUp(txId: string): Promise<void>; declare const showCode: (code: string, text: string) => Promise<void>, ask: (q: string) => Promise<string | null>, saveFile: (f: File) => void;\n`;
    const typed = (code: string) => code.replace(/^let started;/m, 'let started: Promise<StartSession> | undefined;').replace(/(function \w+)\(([^)]+)\)/g, (_m, f, ps) => `${f}(${ps.split(', ').map((x: string) => `${x}: any`).join(', ')})`); // (the page is plain JavaScript: only its parameters get a type)
    const files = NEW.map((n) => { const f = `${n}.ts`; writeFileSync(path.join(dir, f), `${has}${typed(found(pages[0]).get(n)!)}\nexport {};`.replace(/'@proof-kit\/call-guard\/(start|vault|browser)'/g, (_m, e) => at(e === 'browser' ? 'src/browser.ts' : `${e}/index.ts`))); return f; });
    writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler', allowImportingTsExtensions: true, resolveJsonModule: true, noEmit: true, strict: true, skipLibCheck: true, paths: { '@midnightntwrk/*': [path.join(root, 'node_modules/@midnightntwrk/*')] }, lib: ['ES2022', 'DOM'], types: ['node'], typeRoots: [path.join(root, 'node_modules', '@types')] }, files }));
    const r = spawnSync(path.join(root, 'node_modules', '.bin', 'tsc'), ['-p', path.join(dir, 'tsconfig.json')], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  passed++; console.log(`ok ${NEW.join(', ')}: type-check with nothing but what the page names`);
}
await recipe('one-session', 'an effect that runs twice opens one session; a start that failed is begun anew; leave() stops it, and the next wallet has its own', async (page) => {
  let opened = 0, stopped = 0, fails = true; const wallets: any[] = [];
  const { sessionFor, leave } = await run(page, 'one-session', ['sessionFor', 'leave'], { optionsFor: () => ({ name: 'x' }), startCallGuard: async (o: any) => { opened++; wallets.push(o.wallet); await new Promise((y) => setTimeout(y, 5)); if (fails) throw new Error('locked'); return { stop: async () => { stopped++; } }; } });
  await assert.rejects(sessionFor('a')); fails = false; const [x, y] = await Promise.all([sessionFor('a'), sessionFor('a')]); assert.equal(x, y); assert.deepEqual([opened, stopped], [2, 0]);
  await leave(); assert.equal(stopped, 1); const z = await sessionFor('b'); assert.notEqual(z, x); assert.deepEqual(wallets, ['a', 'a', 'b']);
  // left while it was still starting: stopped once it is there, and the one after it is not forgotten
  await leave(); const late = sessionFor('c'), gone = leave(), next = sessionFor('d'); await Promise.all([late, gone, next]); assert.equal(stopped, 3); assert.equal(await sessionFor('d'), await next);
  await leave(); fails = true; const bad = sessionFor('e'), left = leave(); fails = false; const good = sessionFor('f'); void bad.catch(() => {}); await left; assert.equal(await sessionFor('f'), await good);
});
await recipe('after-success', 'the four places a success comes in: each transaction is looked up once in a page, one whose look-up failed again', async (page) => {
  const w = await world({ nextState: (x) => ({ ...x, votes: x.votes + 1 }) }), looked: string[] = []; let fails = true; const { after } = await run(page, 'after-success', ['after'], { lookUp: async (id: string) => { if (fails) throw new Error('down'); looked.push(id); } });
  const j = await w.s.joinAsNew(SPEC, { votes: 0, secret: 's' }); assert.ok(j.ok); const r = await (j.contract.callTx as any).vote(1n); assert.ok(r.ok); await assert.rejects(after(r.result)); fails = false; await after(r.result); await after(r.result); await after(undefined); assert.equal(looked.length, 1);
  edit(w.io, (x) => { x.landOnSubmit = false; }); const c = await (j.contract.callTx as any).vote(2n); assert.equal(c.advice.code, 'checking'); w.s.stop(); const s = await w.me.open(await w.d.died()); await Promise.all(s.recovered.map(after)); assert.equal(looked.length, 1, 'still being checked: nothing to look up');
  block(w.io); await Promise.all((await s.recover()).map(after)); const k = await s.join(SPEC); assert.ok(k.ok); await after((await (k.contract.callTx as any).vote(2n)).earlier); assert.deepEqual([...looked].sort(), Object.keys(w.io.read().landed).sort()); assert.equal(looked.length, 2);
  // "For work that must be done": steps with one step gives the id once more
  edit(w.io, (x) => { x.landOnSubmit = true; }); const one = () => k.contract.steps('bet 3', { bet: (x) => (x.callTx as any).vote(3n) }), a = await one(), b = await one(); assert.ok(a.ok && b.ok); if (!a.ok || !b.ok) throw 0; assert.ok(a.results[0].txId); assert.equal(b.results[0].txId, a.results[0].txId); assert.equal(landedOf(w.io), 3); s.stop();
});
await recipe('what-is-here', 'after a restore: what came in, without the records of call-guard and what was removed', async (page) => {
  const w = await world(); for (const spec of [SPEC, SPEC2]) assert.ok((await w.s.joinAsNew(spec, { votes: 0, secret: spec.contractAddress.slice(0, 2) })).ok); const j = await w.s.join(SPEC); assert.ok(j.ok); assert.ok((await j.contract.steps('one', { a: (c) => (c.callTx as any).vote(1n) })).ok); await w.s.makeBackup(); await w.s.setUpBackup(); w.s.stop();
  const t = await another(w), list = async () => (await run(page, 'what-is-here', ['mine'], { cg: t })).mine; assert.deepEqual((await list()).map((x: any) => [x.contractAddress, x.privateStateId, x.state.secret]).sort(), [SPEC, SPEC2].map((x) => [x.contractAddress, x.privateStateId, x.contractAddress.slice(0, 2)]).sort());
  await t.vault.forContract(SPEC2.contractAddress).remove(SPEC2.privateStateId!); assert.deepEqual((await list()).map((x: any) => x.contractAddress), [SPEC.contractAddress]); t.stop();
});
await recipe('erase', 'the old value is in no second copy, not what "bring it back" gives, and not in the backup', async (page) => {
  const io = memoryWorld(), me = new Person(io), d = new Device(io), disk = new Map<string, string>(), s = await me.open(d, { more: { copies: memoryCopies(disk) } }), code = await me.ready(s), j = await s.joinAsNew(SPEC, { votes: 0, secret: 'to be erased' }); assert.ok(j.ok); assert.ok((await (j.contract.callTx as any).vote(1n)).ok); await new Promise((y) => setTimeout(y, 3_000));
  const id = SPEC.privateStateId!, kept = () => rawVault(s.vault).keptState(ADDR, id) as Promise<any>; assert.ok([...disk.values()].some((x) => x.includes('to be erased')));
  // I752: what decisions of the person put aside, of this private state and of another one
  const w = rawVault(s.vault), closing = createClosing({ vault: w } as any); for (const [x, y] of [[id, 'the side not taken, to be erased'], ['another', 'of another one']]) await closing.aside(ADDR, x, { secret: y }, 0); assert.match(JSON.stringify(await w.record('closed')), /the side not taken/);
  const { erase } = await run(page, 'erase', ['erase'], { cg: s, showCode: async () => {}, ask: async () => null, saveFile: () => {} }), b = await erase(ADDR, id); assert.ok(b.ok, b.advice.code); assert.ok((await erase(ADDR, id)).ok, 'I896: as often as one likes');
  assert.equal(await s.vault.forContract(ADDR).get(id), null); assert.deepEqual(await kept(), { erased: true }); const left = JSON.stringify(await w.record('closed')); assert.ok(!left.includes('to be erased') && left.includes('of another one'), left); assert.ok(![...disk.values()].some((x) => x.includes('to be erased'))); s.stop();
  const t = await me.open(new Device(io)); await t.restoreBackup(null, code); const k: any = await t.join(SPEC); assert.equal(k.advice?.code, 'state-missing'); t.stop();
  // I896: cut before its last line (the page closed, or the store was away): the same again takes it out of the backup, and out of what "bring it back" gives
  for (const cut of ['closed', 'store away', 'removed by remove() alone'] as const) {
    const io2 = memoryWorld(), p = new Person(io2), e = new Device(io2); let t = await p.open(e); const c2 = await p.ready(t), k = await t.joinAsNew(SPEC, { votes: 0, secret: 'to be erased' }); assert.ok(k.ok); assert.ok((await (k.contract.callTx as any).vote(1n)).ok); await new Promise((y) => setTimeout(y, 100));
    const go = async (more: object = {}) => (await run(page, 'erase', ['erase'], { cg: new Proxy(t, { get: (x: any, q) => (q in more ? (more as any)[q] : typeof x[q] === 'function' ? x[q].bind(x) : x[q]) }), showCode: async () => {}, ask: async () => null, saveFile: () => {} })).erase(ADDR, id);
    if (cut === 'closed') { await assert.rejects(go({ setUpBackup: async () => { throw new Error('the page closed'); } })); t.stop(); t = await p.open(e); } else if (cut === 'store away') { p.shelf.mode = 'error'; assert.equal((await go()).ok, false); p.shelf.mode = 'up'; } else { await t.vault.forContract(ADDR).get(id); await t.vault.forContract(ADDR).remove(id); }
    assert.ok((await go()).ok, cut); const n = await p.open(new Device(io2)); assert.ok((await n.restoreBackup(null, c2)).ok, cut); assert.equal(await n.vault.forContract(ADDR).get(id), null, `${cut}: it is in the backup still`); assert.ok(!JSON.stringify(await rawVault(t.vault).keptState(ADDR, id)).includes('to be erased'), cut); n.stop(); t.stop();
  }
});
await recipe('passphrase', 'the pieces with the app\'s passphrase: opened again with it, refused with another one, and nothing is changed by that', async (page) => {
  const io = memoryWorld(), d = new Device(io), locks = memoryLocks(), disk = new Map<string, string>(), made: any[] = [], GOOD = 'Correct-Horse-Battery-9', code = (c: string) => c.replace(/^import .*$/gm, '');
  const names = { accountId: 'aa'.repeat(32), networkId: 'undeployed', indexerUri: 'http://indexer.test', providers: { mark: 1 }, idbCopies: () => memoryCopies(disk), createVault: (o: any) => createVault({ ...o, levelFactory: () => d.level, locks }), IndexedDbJournalStore: class { password: string; constructor(_n: string, p: string) { this.password = p; } }, createCallGuard: (p: any, o: any) => { made.push([p, o]); return {}; } };
  const { unlock } = await run(page, 'passphrase', ['unlock'], names, code), a = await unlock(GOOD); await a.vault.create(ADDR, 'voter', { secret: 'x' }); assert.equal(made[0][0].privateStateProvider, a.vault); assert.deepEqual([made[0][1].scope, made[0][1].journal.password], [a.vault.scope, GOOD]);
  await assert.rejects(async () => { const b = await unlock('Another-Horse-Battery-8'); await b.vault.open(ADDR, 'voter'); }); const c = await unlock(GOOD); assert.deepEqual(await c.vault.open(ADDR, 'voter'), { secret: 'x' });
});
if (!only || only === 'job-again') { for (const page of nodePages) for (const plain of [false, true]) {
  const w = await world(), spec: any = plain ? { contractAddress: SPEC.contractAddress, compiledContract } : SPEC, done: any[] = []; const of = async (s: Page, written: boolean) => { const j = await s.join(spec), k = j.ok ? j : await s.joinAsNew(spec, { votes: 0, secret: 's' }); assert.ok(k.ok); return run(page, 'job-again', ['pay'], { contract: k.contract, jobDone: async (id: string, x: unknown) => { if (!written) throw new Error('the process died here'); done.push([id, x]); } }); };
  await assert.rejects((await of(w.s, false)).pay({ id: 'job-1', choice: 1n })); await new Promise((y) => setTimeout(y, 5_000)); const s = await w.me.open(await w.d.died()), r = await (await of(s, true)).pay({ id: 'job-1', choice: 1n }); assert.ok(r.ok); assert.equal(landedOf(w.io), 1); assert.equal(done.length, 1); s.stop(); }
  passed++; console.log('ok job-again: a job that is delivered again after its result came is not sent twice, and gives the stored result'); }
const each = async (name: string, f: (page: string, how: typeof PRESSED[number]) => Promise<void>) => recipe(name, `pressed under refusals, a closed tab and a late landing: what is on the chain can be opened`, async (page) => { for (const how of PRESSED) await f(page, how); });
const seal = (x: any) => commit({ amount: x.amount, salt: x.salt }), amountOf = (n: number) => (code: string) => code.replace(/\b[79]00n/, `${n}00n`);
await each('secret-argument', (page, how) => pressed(how, { at: async () => null, opens: async (s, id) => { for (const e of (await rawVault(s.vault).list()).entries) if (e.privateStateId === 'bid' && await seal(await rawVault(s.vault).forContract(e.contractAddress).get('bid')) === id) return true; return false; },
  press: async (_at, s, n) => { let id = ''; const { r } = await run(page, 'secret-argument', ['r'], { cg: s, compiledContract, crypto, commit: async (x: any) => (id = await seal(x)) }, amountOf(n + 2)); return { r, id }; } }));
await each('secret-in-a-call', (page, how) => pressed(how, { at: async (s) => { const j = (await s.join(SPEC)); const k = j.ok ? j : await s.joinAsNew(SPEC, { votes: 0, secret: 's' }); assert.ok(k.ok); return k.contract; }, opens: async (s, id) => { const x: any = await state(s); return !!x?.bids?.[id] && await seal(x.bids[id]) === id; },
  press: async (contract, _s, n) => { let id = ''; const { q } = await run(page, 'secret-in-a-call', ['q'], { contract, crypto, commit: async (x: any) => (id = await seal(x)) }, amountOf(n + 2)); return { r: q, id }; } }));
// the others make their secret once; what is on the chain is made from it
const once = (at: string, id: string, field = 'secret') => async (s: Page, x: string) => (await rawVault(s.vault).forContract(at).get(id))?.[field] === x, vote = async (c: any, x: string) => ({ r: await c.callTx.vote(x), id: x });
await each('no-witness', (page, how) => { let first = true; return pressed(how, { at: async (s) => { if (first) { first = false; return null; } return (await s.join({ contractAddress: ADDR, privateStateId: 'me', compiledContract } as any) as any).contract; }, opens: once(ADDR, 'me'),
  press: async (c, s, _n) => { if (c) return vote(c, (await s.vault.open(ADDR as any, 'me') as any).secret); let r: any, id = ''; const cg = { joinAsNew: async (...x: any[]) => { const j: any = await (s.joinAsNew as any)(...x); return j.ok ? { ...j, contract: { callTx: { vote: async (y: string) => (r = await j.contract.callTx.vote(y)) } } } : j; }, vault: s.vault }; await run(page, 'no-witness', ['j', 'me'], { cg, contractAddress: ADDR, compiledContract, newSecret, commit: async (x: any) => (id = x.secret) }); return { r, id }; } }); });
await each('shared-secret', (page, how) => { const HOME = 'ab'.repeat(32), of = (s: Page) => run(page, 'shared-secret', ['mine', 'iAmNew'], { cg: s, newSecret }); return pressed(how, { before: async (w) => { await (await of(w.s)).iAmNew(); const j = await w.s.joinAsNew(SPEC, { votes: 0, secret: 's' }); assert.ok(j.ok); }, at: async (s) => { const j = await s.join(SPEC); assert.ok(j.ok); return j.contract; }, opens: once(HOME, 'identity'), press: async (c, s) => vote(c, await (await of(s)).mine()) }); });
await each('rooms', (page, how) => pressed(how, { at: async (s) => { const { enter } = await run(page, 'rooms', ['enter'], { cg: s, compiledContract, newSecret, askNewOrBefore: async () => 'new', askCode: async () => '' }), j = await enter(ADDR); assert.ok(j.ok); return j.contract; }, opens: once(ADDR, 'player'), press: async (c, s) => vote(c, (await s.vault.open(ADDR as any, 'player') as any).secret) }));
await each('redeployed', (page, how) => pressed(how, { before: async (w) => { const j = await w.s.joinAsNew(SPEC, { votes: 0, secret: 'mine' }); assert.ok(j.ok); assert.ok((await (j.contract.callTx as any).vote(1n)).ok); }, at: async (s) => { const { moved } = await run(page, 'redeployed', ['moved'], { cg: s, OLD: SPEC.contractAddress, NEW: SPEC2.contractAddress, compiledContract }); assert.ok(moved.ok, moved.advice?.text); return moved.contract; }, opens: once(SPEC2.contractAddress, SPEC2.privateStateId!), press: async (c, s) => vote(c, (await rawVault(s.vault).forContract(SPEC2.contractAddress).get(SPEC2.privateStateId!)).secret) }));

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
  const t = await another(w); const only_ = (x: any) => { const v: any[] = Object.values(x.bids); assert.equal(v.length, 1); return v[0]; }; assert.equal(only_(await state(t)).amount, 900n); block(w.io); await t.recover(); await join(t); const s = await state(t); assert.deepEqual([only_(s).amount, s.votes], [900n, 1]); t.stop();
});

await recipe('no-witness', 'a contract without witnesses keeps the secret of its person across calls, a restart and a restore', async (page) => {
  const w = await world({ nextState: (x) => x }), { j, me } = await run(page, 'no-witness', ['j', 'me'], { cg: w.s, contractAddress: ADDR, compiledContract, newSecret, commit }); assert.ok(j.ok); assert.match(me.secret, /^secret-/);
  assert.ok((await j.contract.callTx.vote('again')).ok); assert.deepEqual(await w.s.vault.open(ADDR as any, 'me'), me); assert.equal(Object.keys(w.io.read().landed).length, 2); w.s.stop();
  const t = await another(w); assert.deepEqual(await t.vault.open(ADDR as any, 'me'), me); t.stop();
});
if (!only || only === 'no-witness' || only === 'which-request') { // the same with the real midnight-js, up to the unproven transaction
  const [{ CompiledContract }, S, { NodeZkConfigProvider }, L, T] = await Promise.all([import('@midnightntwrk/midnight-js-protocol/v9/compact-js'), import('@midnightntwrk/midnight-js-contracts'), import('@midnightntwrk/midnight-js-node-zk-config-provider'), import('@midnightntwrk/ledger-v9'), import('@midnightntwrk/midnight-js-types')]) as any[];
  const dir = fileURLToPath(new URL('./nowitness', import.meta.url)), app = await import('./nowitness/contract/index.js' as string), zk = new NodeZkConfigProvider(dir), of = (c: string, x: any) => T[c].fromBytes('v9', x.serialize());
  const cc = CompiledContract.make('nowitness', app.Contract).pipe(CompiledContract.withVacantWitnesses, CompiledContract.withCompiledFileAssets(dir)), coin = L.sampleCoinPublicKey(), enc = L.sampleEncryptionPublicKey(), config = { networkId: 'undeployed', ttlSeconds: 600 }, mine = { secret: 'ab'.repeat(32), n: 3n };
  const made = await S.createLedger9UnprovenDeployTx({ zkConfigProvider: zk, walletProvider: { getCoinPublicKey: () => coin, getEncryptionPublicKey: () => enc }, config }, { compiledContract: cc, signingKey: L.sampleSigningKey('schnorr'), initialPrivateState: mine, args: [] }); assert.deepEqual(made.private.initialPrivateState, mine);
  let now = made.private.initialPrivateState, last: any;
  for (let i = 0; i < 3; i++) last = (await S.createLedger9UnprovenCallTxFromInitialStates(zk, { compiledContract: cc, contractAddress: made.public.contractAddress, circuitId: 'vote', args: [new Uint8Array(32).fill(i)], coinPublicKey: i === 2 ? '5e'.repeat(32) /* (an account key of the app's own: wallet-only-pays) */ : coin, initialContractState: made.public.initialContractState, initialZswapChainState: of('SerializedZswapChainState', new L.ZswapChainState()), ledgerParameters: of('SerializedLedgerParameters', L.LedgerParameters.initialParameters()), config, initialPrivateState: now }, enc)).private, now = last.nextPrivateState;
  for (const page of pages) { const { callsIn } = await run(page, 'which-request', ['callsIn'], { Transaction: L.Transaction }, (c) => c.replace(/^import .*$/gm, '')); assert.deepEqual(callsIn(last.unprovenTx), [{ contractAddress: made.public.contractAddress, circuit: 'vote' }]); assert.deepEqual(callsIn(made.private.unprovenTx), []); }
  console.log('ok which-request: the contract and the circuit out of a real transaction; none of a deployment');
  assert.deepEqual(now, mine); passed++; console.log('ok no-witness, with the real midnight-js: the private state comes back as it went in, call after call');
}

await recipe('shared-secret', 'one secret under an address of the app: in the backup before the first request of any contract, never made twice', async (page) => {
  const io = memoryWorld(), me = new Person(io), d = new Device(io), s = await me.open(d), a = await run(page, 'shared-secret', ['mine', 'iAmNew', 'HOME'], { cg: s, newSecret });
  assert.equal(await a.mine(), undefined); await a.iAmNew(); const secret = await a.mine(); assert.match(secret, /^secret-/); await assert.rejects(a.iAmNew()); assert.equal(await a.mine(), secret, 'not written over');
  const code = await me.ready(s); for (const spec of [SPEC, SPEC2]) { const j = await s.joinAsNew(spec, { votes: 0, secret: 's' }); assert.ok(j.ok); const r = await (j.contract.callTx as any).vote(1n); assert.ok(r.ok, r.advice?.text); } assert.equal(await me.allHeld(), 2); s.stop();
  const t = await another({ io, me, code }), b = await run(page, 'shared-secret', ['mine'], { cg: t, newSecret }); assert.equal(await b.mine(), secret); t.stop();
});

await recipe('typed-account', 'each typed account has an id of its own: its requests go with its own secret, and typed again it is the same one (I566)', async (page) => {
  let used: any; const hooks: any = { bytes: true, nextState: (c: any) => { used = c.secret; return c; } }, w = await world(hooks);
  const names = { cg: w.s, contractAddress: ADDR, compiledContract, stateFrom: (t: string) => ({ secret: `secret of ${t}` }), publicKeyOf: (x: any) => `key-of-${x.secret.length}-${x.secret.at(-1)}` };
  const { enter } = await run(page, 'typed-account', ['enter'], names);
  for (const typed of ['seller-A', 'buyer-B', 'seller-A']) { const j = await enter(typed); assert.ok(j.ok, j.advice?.text); used = undefined; assert.ok((await j.contract.callTx.vote(`from ${typed} ${++n}`)).ok); assert.equal(used, `secret of ${typed}`); }
  // with one id for all of them the second account sends with the secret of the first: what this recipe is for
  const { enter: one } = await run(page, 'typed-account', ['enter'], names, (code) => code.replace('`account-${publicKeyOf(state)}`', "'account'")); for (const typed of ['seller-A', 'buyer-B']) { const j = await one(typed); assert.ok(j.ok); assert.ok((await j.contract.callTx.vote(`one id ${++n}`)).ok); assert.equal(used, 'secret of seller-A'); }
  w.s.stop();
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
await recipe('no-wallet', 'the app keeps the account key: with it another device restores; a new key is told so, and nothing changes', async (page) => {
  const io = memoryWorld(), me = new Person(io), shown: string[] = []; let made = 0, say = 'new', given = '';
  const device = async () => { const d = new Device(io), kept = new Map<string, string>(); return run(page, 'no-wallet', ['opened', 'key'], { localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); } }, askNewOrBefore: async () => say, newAccountKey: () => `c${++made}`.repeat(32), askAccountKey: async () => given, showAccountKey: async (k: string) => { shown.push(k); },
    optionsFor: (k: string) => { const p: any = fakeProviders(io); p.walletProvider.getCoinPublicKey = () => k; return { providers: p }; }, startCallGuard: (opts: any) => me.open(d, { opts }) }); };
  const a = await device(), code = await me.ready(a.opened), j = await a.opened.joinAsNew(SPEC, { votes: 0, secret: 'mine' }); assert.ok(j.ok); assert.ok((await j.contract.callTx.vote(1n)).ok); await a.opened.makeBackup(); a.opened.stop(); given = shown[0];
  const b = await device(), no = await b.opened.restoreBackup(null, code); assert.ok(!no.ok); assert.equal(no.advice.code, 'backup-other-account'); assert.match(no.advice.text, /without a wallet, the account key of the device that made the backup|지갑 없이 쓰는 앱이면/); assert.deepEqual((await b.opened.vault.list()).entries, []); b.opened.stop();
  say = 'before'; const c = await device(), r = await c.opened.restoreBackup(null, code); assert.ok(r.ok, r.advice.text); assert.equal((await state(c.opened)).secret, 'mine'); assert.ok((await c.opened.join(SPEC)).ok); c.opened.stop();
});
// I610: the two apps that were read (docs/fixes/s3.md): one keeps the secret of a desk in each browser and offers two wallets, one knows a player by a key of its own and plays on two contracts.
const APPS = { desk: { specs: [SPEC], first: { votes: 0, secret: 'secret-of-this-desk', loans: 3 } }, player: { specs: [SPEC, SPEC2], first: { votes: 0, secret: 'secret-of-this-player' } } };
for (const [app, { specs, first }] of Object.entries(APPS)) await recipe('wallet-only-pays', `${app}: the data is the app's own, whichever wallet pays: the next request, one that was cut off, and another device with the key and the code; the wallet given whole is another account`, async (page) => {
  const io = memoryWorld(), me = new Person(io), hooks: Hooks = { nextState: (x) => ({ ...x, votes: x.votes + 1 }) }, key = '5e'.repeat(32), paid: string[] = [];
  const open = async (d: Device, account: string, whole = false): Promise<Page> => { const p: any = fakeProviders(io, hooks), payer = { ...p.walletProvider, getCoinPublicKey: () => account, balanceTx: async (tx: any) => { paid.push(account); return tx; } }, wallet = { getConnectionStatus: async () => ({ status: 'connected', networkId: 'undeployed' }), getDustBalance: async () => ({ balance: 5n, cap: 10n }), getConfiguration: async () => ({}), getShieldedAddresses: async () => ({ shieldedCoinPublicKey: account }) };
    return (await run(page, 'wallet-only-pays', ['opened'], { key, payer, wallet, onlyBalances, optionsFor: (o: any) => ({ providers: { ...p, walletProvider: o.walletProvider }, wallet: o.wallet }), startCallGuard: (opts: any) => me.open(d, { hooks, opts }) }, (c) => (whole ? c.replace('wallet: asks', 'wallet') : c))).opened; };
  const LACE = 'c0'.repeat(32), AM1 = 'c1'.repeat(32), d = new Device(io), a = await open(d, LACE), code = await me.ready(a);
  for (const spec of specs) { const j = await a.joinAsNew(spec, first); assert.ok(j.ok); assert.ok((await j.contract.callTx.vote(1n)).ok); }
  await new Promise((y) => setTimeout(y, 300)); /* (what was told is written down) */ hooks.answer = new Promise(() => {}); const cut = await a.join(specs.at(-1)!); assert.ok(cut.ok); edit(io, (x) => { x.landOnSubmit = false; }); void cut.contract.callTx.vote(2n); for (let i = 0; i < 2_000 && paid.length <= specs.length; i++) await new Promise((y) => setTimeout(y, 5)); await new Promise((y) => setTimeout(y, 5)); // the tab closes with the bytes at the wallet
  const d2 = await d.died(); hooks.answer = undefined; block(io); edit(io, (x) => { x.landOnSubmit = true; });
  const b = await open(d2, AM1); assert.deepEqual(b.recovered.map((r) => r.advice.code), ['saved']); await b.recovered[0].acknowledge!();
  for (const spec of specs) { const j = await b.join(spec); assert.ok(j.ok, (j as any).advice?.text); const was = (await state(b, spec)); assert.equal(was.secret, first.secret); assert.equal(was.votes, spec === specs.at(-1) ? 2 : 1); assert.ok((await j.contract.callTx.vote(3n)).ok); } assert.equal(paid.at(-1), AM1); await b.makeBackup(); b.stop();
  const c = await open(new Device(io), AM1), r = await c.restoreBackup(null, code); assert.ok(r.ok, r.advice.text); for (const spec of specs) { const j = await c.join(spec); assert.ok(j.ok); assert.equal((await state(c, spec)).secret, first.secret); } c.stop(); assert.equal(landedOf(io), 2 * specs.length + 1);
  const e = await open(await d2.died(), AM1, true), k = await e.join(specs[0]); assert.ok(!k.ok); assert.equal(k.advice.code, 'other-account'); e.stop();
});
console.log(`recipes unit: ${passed} ok`);
