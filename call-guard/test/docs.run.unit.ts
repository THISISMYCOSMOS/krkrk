// The code a person copies first, run as it stands: the first block of docs/START.md with its showCode / ask / saveFile, the block of README.md and the one of
// docs/REFERENCE.md, both languages. Taken out of the docs, type-checked together with what the doc says the app has already, and run over the fake
// chain with what a person does: "I am new", a press that is stopped for the backup, the button, the code, four letters of it, the press
// again; then another device with the code. startCallGuard gets the test's stores and chain beside the doc's options, nothing else is replaced.
//   node test/docs.run.unit.ts
import './fast-kdf.ts';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import type { StartOptions, StartSession } from '../start/index.ts';
import { Device, SPEC, block, edit, memoryWorld, sent, type More } from './deploy.fixture.ts';
import { Person } from './backup-first.fixture.ts';
import { ADDR, fakeFind, type Hooks } from './start.fixture.ts';
import { SAY } from '../start/advice.ts';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), read = (f: string) => readFileSync(path.join(root, f), 'utf8');
const IMPORT = "import { startCallGuard } from '@proof-kit/call-guard/start';\n";
const blocks = (f: string) => [...read(f).matchAll(/```ts\n([\s\S]*?)```/g)].map((m) => m[1]);
const short = (f: string) => { const b = blocks(f).filter((x) => x.includes('startCallGuard({')); assert.equal(b.length, 1, f); assert.ok(b[0].startsWith(IMPORT), f); return b[0]; };
const starts = ['docs/START.md', 'docs/START.en.md'], shorts = ['README.md', 'README.en.md', 'docs/REFERENCE.md', 'docs/REFERENCE.en.md'];
let passed = 0; const ok = (what: string) => { passed++; console.log(`ok ${what}`); };

{ // types: what the docs say the app has already, and nothing more
  const dir = mkdtempSync(path.join(tmpdir(), 'cg-docs-run-')), at = JSON.stringify(path.join(root, 'start', 'index.ts'));
  try {
    const has = 'declare const providers: any, wallet: any, INDEXER_GRAPHQL_URL: string, contractAddress: string, compiledContract: unknown, sendButton: HTMLButtonElement, choice: string; declare function show(s: string, seen?: () => unknown): void; declare const codeBox: HTMLElement;';
    const files = shorts.map((f, i) => { const n = `short${i}.ts`; writeFileSync(path.join(dir, n), `${has}\n${blocks('docs/START.md')[1]}\n${short(f).replace("'@proof-kit/call-guard/start'", at)}\nexport { cg };`); return n; });
    writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler', allowImportingTsExtensions: true, resolveJsonModule: true, noEmit: true, strict: true, skipLibCheck: true, lib: ['ES2022', 'DOM'], types: ['node'], typeRoots: [path.join(root, 'node_modules', '@types')] }, files }));
    const r = spawnSync(path.join(root, 'node_modules', '.bin', 'tsc'), ['-p', path.join(dir, 'tsconfig.json')], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  ok(`${shorts.length} short examples type-check with nothing but what the page names`);
}

for (const f of ['START-DETAILS.md', 'START-DETAILS.en.md']) { // I653: the code the page prints, with Lace as it is now (a new UUID at each load) and as it was
  const code = read(`docs/${f}`).match(/```ts\n((?:(?!```)[\s\S])*?const wallet = await [^\n]*connect\([^\n]*\n)/)![1];
  for (const at of [crypto.randomUUID(), 'mnLace']) { let net: unknown; const window = { midnight: { [crypto.randomUUID()]: { rdns: 'org.other', connect: async () => assert.fail('the other wallet') }, [at]: { ...(at === 'mnLace' ? {} : { rdns: 'io.lace.wallet' }), connect: async (n: string) => { net = n; return 'connected'; } } } };
    assert.equal(await new Function('window', `return (async () => { ${code}\nreturn wallet; })()`)(window), 'connected'); assert.equal(net, 'preview'); }
  ok(`I653: ${f}: the printed lines connect Lace under a UUID, and under mnLace`);
}

const Fn = Object.getPrototypeOf(async () => {}).constructor;
/** A page made of the doc's code. */
async function page(p: Person, d: Device, code: string, gives: string, given: Record<string, unknown> = {}, o: { hooks?: Hooks; more?: More } = {}) {
  const said: string[] = [], notices: (string | undefined)[] = [], shown: string[] = [], files: File[] = [], asked: string[] = [], button = { disabled: false }, cancel: any = { hidden: true, onclick: null }; let s!: StartSession;
  const box: any = { hidden: true, p: {}, b: {}, button: {}, querySelector: (x: string) => box[x] };
  const names: Record<string, unknown> = {
    startCallGuard: async (given: StartOptions) => { const { providers: _p, indexerUri: _i, name: _n, ...opts } = given; return s = await p.open(d, { ...o, store: false, opts: { onBackupNeeded: undefined, onBackup: undefined, ...opts } as any }); },
    providers: {}, wallet: undefined, INDEXER_GRAPHQL_URL: 'http://indexer.test', contractAddress: ADDR, compiledContract: SPEC.compiledContract, choice: 'yes', freshPrivateState: () => ({ votes: 0, secret: 'mine' }), refresh: async () => {}, sendButton: button, cancelButton: cancel,
    show: (x: string) => { said.push(x); }, backupNotice: (x?: string) => { notices.push(x); }, codeBox: box,
    prompt: (q: string) => { asked.push(q); const g = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'].findIndex((x) => q.includes(x)); return g < 0 || asked.length > 1 ? null : shown.at(-1)!.split('-')[g]; },
    document: { createElement: () => ({ click() {} }) }, URL: { createObjectURL: (f: File) => { files.push(f); return 'blob:x'; }, revokeObjectURL() {} }, setTimeout: (f: () => void, ms: number) => { const t = setTimeout(f, ms); t.unref(); return t; }, ...given,
  };
  // the person writes the code down and presses "I wrote it down"
  let hidden = true; Object.defineProperty(box, 'hidden', { get: () => hidden, set: (x: boolean) => { hidden = x; if (!x) { shown.push(box.b.textContent); setTimeout(() => box.button.onclick(), 0); } } });
  const js = ts.transpile(`${blocks('docs/START.md')[1]}\n${code.replace(IMPORT, '')}`, { target: ts.ScriptTarget.ES2022 });
  const page: any = await new Fn(...Object.keys(names), `${js}\nreturn { ${gives} };`)(...Object.values(names));
  return { ...page, s, said, notices, shown, files, asked, button, box };
}
const gone = (io: ReturnType<typeof memoryWorld>) => sent(io).length;

for (const f of starts) {
  const code = blocks(f)[0], io = memoryWorld(), p = new Person(io), gives = 'vote, onBackupButton, onRestoreButton, onNewParticipantButton, joined: () => joined';
  assert.ok(code.trimEnd().split('\n').length <= 30); const a = await page(p, new Device(io), code, gives);
  assert.ok(!a.joined() && a.button.disabled && a.said.length === 1, 'nothing here yet: said, and the button is off'); await a.onNewParticipantButton(); assert.ok(a.joined() && !a.button.disabled);
  await a.vote('yes'); assert.equal(gone(io), 0, 'stopped for the backup'); assert.ok(!a.button.disabled); const n = a.said.length;
  await a.onBackupButton(); assert.ok(a.said.length > n); assert.deepEqual([a.shown.length, a.asked.length, a.files.length], [1, 1, 1], 'the code, one question about it, a file'); assert.ok(a.box.hidden && a.box.b.textContent === '', 'the code is hidden before the question');
  await a.vote('yes'); assert.equal(gone(io), 1, `and now it goes: ${a.said.at(-1)}`); assert.ok(!a.button.disabled);
  for (const i of [2, 3]) { await a.onBackupButton(); assert.deepEqual([a.shown.length, a.asked.length, a.files.length], [i, 1, i], 'START-DETAILS: "a forgotten code can be seen again by pressing the backup button"'); assert.equal(a.shown.at(-1), a.shown[0]); assert.ok(a.box.hidden); assert.doesNotMatch(a.said.at(-1)!, /write the recovery code down|적어 두세요/, 'nothing to write down once the code is off the screen'); }
  const last = await a.s.makeBackup(); assert.ok(last.ok); if (!last.ok) throw 0; a.s.stop();
  const b = await page(p, new Device(io), code, gives); assert.ok(!b.joined()); await b.onRestoreButton(last.file, a.shown[0]); assert.ok(b.joined(), b.said.at(-1)); await b.vote('no'); assert.equal(gone(io), 1); assert.match(b.said.at(-1)!, /backup made on .* press again\. You will not be asked again after that\.$/, 'I273: the file is by hand'); await b.vote('no'); assert.equal(gone(io), 2, b.said.at(-1)); assert.equal(((await b.s.vault.forContract(ADDR).get('voter')) as any).votes, 2); b.s.stop();
}
ok('docs/START.md and START.en.md, run as they stand: nothing here, "I am new", a press stopped for the backup, the button (code, question, file), the press goes; another device: file and code, and it goes on');
for (const f of starts) { // I511: news of a request that was cut off: the page reads the chain again, and only then is the button back; also when that fails
  const p = new Person(memoryWorld()), d = new Device(p.io); let onChange!: (rs: any[]) => unknown, reads = 0, done!: (err?: Error) => void; const refresh = () => { reads++; return new Promise<void>((ok, no) => { done = (err) => (err ? no(err) : ok()); }); };
  const a = await page(p, d, blocks(f)[0].replace('await startCallGuard({', 'await startCallGuard({ get tap() { seen(this); return 0; },'), 'onNewParticipantButton', { refresh, seen: (o: any) => { onChange = o.onChange; } }); await a.onNewParticipantButton(); assert.equal(reads, 0); assert.ok(!a.button.disabled);
  const row = (kind: string) => ({ advice: { kind, text: 'some news' } });
  for (const err of [undefined, new Error('no connection')]) { const n = reads; onChange([row('auto')]); assert.ok(a.button.disabled); const w = onChange([row('show')]); assert.equal(reads, n + 1); assert.ok(a.button.disabled, 'not before it was read'); done(err); await w; assert.ok(!a.button.disabled); }
  a.s.stop();
}
ok('START: with news of a cut-off request the page reads the chain again before the button is back');
for (const f of starts) { // I721: a request of last time is still being checked: the button is off before any onChange came, and one that says nothing is being checked turns it on
  let onChange!: (rs: unknown[]) => Promise<void>; const row = { advice: { kind: 'auto', text: 'do not make it again' } }, cg = { recovered: [row], join: async () => ({ ok: true, contract: { callTx: {} } }) };
  const x = await page(new Person(memoryWorld()), new Device(memoryWorld()), blocks(f)[0], 'vote', { startCallGuard: async (o: any) => { onChange = o.onChange; return cg; } }); await new Promise((r) => setTimeout(r, 5)); assert.ok(x.button.disabled, `${f}: on, beside "${x.said.at(-1)}"`);
  await onChange([row]); assert.ok(x.button.disabled); await onChange([]); assert.ok(!x.button.disabled);
}
ok('I721 START, both languages: opened while a request is still being checked: the button is off until onChange says that it is over');

for (const f of shorts) {
  const io = memoryWorld(), p = new Person(io), d = new Device(io), code = short(f), gives = 'cg, onBackupButton', first = await page(p, d, code, gives);
  assert.equal(gone(io), 0); assert.equal(first.said.length, 1, 'no private data here: one sentence'); assert.ok((await first.s.joinAsNew({ contractAddress: ADDR, privateStateId: 'voter', compiledContract: SPEC.compiledContract }, { votes: 0, secret: 'mine' })).ok); first.s.stop();
  const again = await page(p, d, code, gives); assert.equal(gone(io), 0, 'stopped for the backup'); assert.ok(!again.button.disabled, `${f}: the button is back`); await again.onBackupButton(); assert.equal(again.asked.length, 1); again.s.stop();
  const last = await again.s.makeBackup(); assert.ok(last.ok); if (!last.ok) throw 0; const third = await page(p, d, code, gives); assert.equal(gone(io), 1, `${f}: ${third.said.at(-1)}`); assert.ok(!third.button.disabled); third.s.stop();
  // a new device with that file: its first press stops once (I273) and says "press again"
  const io2 = gone(io), nd = new Device(io), empty = await page(p, nd, code, gives); assert.ok((await empty.s.restoreBackup(last.file, last.code)).ok); empty.s.stop(); const held = await page(p, nd, code, gives); assert.equal(gone(io), io2); assert.match(held.said.at(-1)!, /press again/); assert.ok(!held.button.disabled, `${f}: told to press again, and the button is off`); held.s.stop();
}
ok('the short examples of README and REFERENCE, both languages, run as they stand: they start with the default, the press waits for the backup, its button makes one, the press goes');
// ---- I630, I631: opened while the indexer cannot be reached
/** The 5 seconds of the page pass at once; everything else keeps its time. */
const soon = (f: () => void, ms: number) => { const t = setTimeout(f, ms === 5_000 ? 10 : ms); t.unref(); return t; }, wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (what: string, f: () => unknown, ms = 10_000) => { for (const end = performance.now() + ms; performance.now() < end;) { if (await f()) return; await wait(5); } assert.fail(`never: ${what}`); };
/** midnight-js asks the indexer to find a contract. */
const net = (io: ReturnType<typeof memoryWorld>) => { const its = { asked: 0, off: (offline: boolean) => edit(io, (w) => { w.offline = offline; }), more: { find: async (a: any, b: any) => { its.asked++; if (io.read().offline) throw new TypeError('Failed to fetch'); return fakeFind()(a, b); } } as More }; return its; };
const UNSENT = /nothing was sent|not sent|아무것도 보내지/, ON = /^(연결됐어요\.|Connected\.)$/;
for (const f of starts) for (const before of [false, true]) { // before: a request was handed over, and its page ended before the answer (F2)
  const code = blocks(f)[0], io = memoryWorld(), p = new Person(io), n = net(io), gives = 'vote, onBackupButton, onNewParticipantButton', hooks: Hooks = {}; let d = new Device(io);
  const a = await page(p, d, code, gives, {}, { hooks, more: n.more }); await a.onNewParticipantButton(); await a.onBackupButton(); await a.vote('yes'); assert.equal(gone(io), 1, a.said.at(-1));
  if (before) { edit(io, (w) => { w.landOnSubmit = false; }); hooks.answer = new Promise(() => {}); void a.vote('no').catch(() => {}); await until('handed over', () => gone(io) === 2); }
  a.s.stop(); d = await d.died(); n.off(true); const b = await page(p, d, code, gives, { setTimeout: soon }, { more: { ...n.more, timing: { watchMinMs: 1_000 /* (as shipped) */ } } }), told = b.said.length;
  assert.ok(b.button.disabled); assert.equal(b.said.at(-1), SAY.joinWaits.en); await until('asked again', () => n.asked >= 5); await wait(50); assert.equal(b.said.length, told, 'the same sentence is not said again and again'); for (const x of b.said) assert.doesNotMatch(x, UNSENT);
  if (before) block(io); n.off(false); await until('connected', () => b.said.some((x) => ON.test(x))); await until('the button is back', () => !b.button.disabled, 25_000); /* (what is on its way is asked for again every 15 s while there is no connection) */ assert.equal(gone(io), before ? 2 : 1, 'nothing went by itself');
  if (before) { await b.vote('no'); assert.equal(gone(io), 2, `the same press is not sent twice: ${b.said.at(-1)}`); }
  const went = gone(io); await b.vote('maybe'); assert.equal(gone(io), went + 1, b.said.at(-1)); b.s.stop();
}
ok('I630 START, both languages, opened with the indexer away: one true sentence, also with a request handed over before; the indexer is back: connected and the button on, with no reload');
for (const f of starts) { // what is pressed while the page tries again is what counts, whichever ends first
  const auto = { ok: false, advice: { kind: 'auto', text: 'waits' } }, none = { ok: false, advice: { kind: 'show', text: 'no data here' } }, fine = (name: string) => ({ ok: true, contract: { callTx: { vote: async () => { went.push(name); return { ok: true }; } } } }); let went: string[] = [];
  for (const how of ['restore', 'new', 'new, and it fails'] as const) {
    went = []; const joins: ((r: unknown) => void)[] = []; let first = true, anew: unknown = fine('new'); const cg = { recovered: [], join: () => (first ? (first = false, Promise.resolve(auto)) : new Promise((r) => { joins.push(r); })), joinAsNew: async () => anew, restoreBackup: async () => ({ ok: true, advice: { text: 'restored' } }) };
    const x = await page(new Person(memoryWorld()), new Device(memoryWorld()), blocks(f)[0], 'vote, onRestoreButton, onNewParticipantButton', { setTimeout: soon, startCallGuard: async () => cg }); await until('it tries again', () => joins.length === 1);
    if (how === 'restore') { const r = x.onRestoreButton(null, 'code'); await until('joined after the restore', () => joins.length === 2); joins[1](fine('restored')); await r; } else { if (how !== 'new') anew = { ok: false, advice: { kind: 'show', text: 'press again' } }; await x.onNewParticipantButton(); }
    const n = x.said.length; joins[0](how === 'new, and it fails' ? fine('again') : none); await wait(30); assert.ok(!x.button.disabled, how); if (how !== 'new, and it fails') assert.equal(x.said.length, n, how); await x.vote('yes'); assert.deepEqual(went, [how === 'restore' ? 'restored' : how === 'new' ? 'new' : 'again']);
  }
}
for (const f of starts) { // I677: a sentence that came while the page tried again stays: the answer of a join that began before it does not take its place
  const auto = { ok: false, advice: { kind: 'auto', text: 'waits' } }, none = { ok: false, advice: { kind: 'show', text: 'no data here' } }, fine = { ok: true, contract: { callTx: {} } };
  for (const [what, end, says] of [['a wrong file', fine, 'wrong file'], ['news of a request, and then no data', none, 'no data here'], ['nothing else', fine, /^(연결됐어요\.|Connected\.)$/], ['news of a request', fine, 'it landed']] as const) {
    const joins: ((r: unknown) => void)[] = []; let first = true, onChange!: (rs: unknown[]) => Promise<void>; const cg = { recovered: [], join: () => (first ? (first = false, Promise.resolve(auto)) : new Promise((r) => { joins.push(r); })), restoreBackup: async () => ({ ok: false, advice: { text: 'wrong file' } }) };
    const x = await page(new Person(memoryWorld()), new Device(memoryWorld()), blocks(f)[0], 'vote, onRestoreButton', { setTimeout: soon, startCallGuard: async (o: any) => { onChange = o.onChange; return cg; } }); await until('it tries again', () => joins.length === 1);
    if (/wrong/.test(String(says))) { void x.onRestoreButton(new File(['x'], 'x'), 'code'); await until('said', () => x.said.at(-1) === 'wrong file'); } else if (/news/.test(what)) { await onChange([{ advice: { kind: 'show', text: 'it landed' } }]); joins[0](auto); await until('once more', () => joins.length === 2); }
    joins.at(/news/.test(what) ? 1 : 0)!(end); await wait(30); if (typeof says === 'string') assert.equal(x.said.at(-1), says, `${f}: ${what}`); else assert.match(x.said.at(-1)!, says, `${f}: ${what}`); assert.equal(x.button.disabled, end === none, what);
  }
}
for (const f of starts) { // the restore's own join is 'auto' too: the page goes on trying, and the restore's sentence stays
  const auto = { ok: false, advice: { kind: 'auto', text: 'waits' } }; let left = 4; const cg = { recovered: [], join: async () => (left-- > 0 ? auto : { ok: true, contract: { callTx: {} } }), restoreBackup: async () => ({ ok: false, advice: { text: 'wrong file' } }) };
  const x = await page(new Person(memoryWorld()), new Device(memoryWorld()), blocks(f)[0], 'vote, onRestoreButton', { setTimeout: soon, startCallGuard: async () => cg }); await x.onRestoreButton(new File(['x'], 'x'), 'code'); await until('connected', () => !x.button.disabled); assert.equal(x.said.at(-1), 'wrong file', f);
}
ok('I677 START, both languages: what a restore or a request said while the page tried again is not replaced by "Connected."');
ok('I630 START: a restore or "I am new" pressed while the page tries again is not undone; one that failed for want of a connection does not end the trying');
for (const f of shorts) {
  const io = memoryWorld(), p = new Person(io), d = new Device(io), code = short(f), n = net(io), first = await page(p, d, code, 'cg, onBackupButton', {}, { more: n.more });
  assert.ok((await first.s.joinAsNew({ contractAddress: ADDR, privateStateId: 'voter', compiledContract: SPEC.compiledContract }, { votes: 0, secret: 'mine' })).ok); await first.onBackupButton(); assert.ok((await first.s.makeBackup()).ok); first.s.stop();
  n.off(true); const said: string[] = [], was = n.asked, opened = page(p, d, code, 'cg', { setTimeout: soon, show: (x: string) => { said.push(x); } }, { more: n.more }); await until('asked again', () => n.asked >= was + 4); assert.deepEqual(said, [SAY.joinWaits.en], f); assert.equal(gone(io), 0);
  n.off(false); const b = await opened; assert.equal(gone(io), 1, `${f}: ${said.at(-1)}`); assert.ok(!b.button.disabled); b.s.stop();
}
ok('I630 README and REFERENCE, both languages, opened with the indexer away: said once, and they go on when it is back');
console.log(`docs run unit: ${passed} ok`);
