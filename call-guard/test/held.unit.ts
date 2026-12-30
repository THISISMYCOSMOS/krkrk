// I600: which request goes only once a backup holds it: every kind of request x every place of the backups x `strict`, in one table (MUST), and the code and the documents both held against it. In each
// cell the place takes nothing: what must wait is not handed over, what need not goes; and with the place back the same press goes, with what the table says in the backup at the hand-over.
// I602: the sentence of a restore says itself what is to be pressed. I603: no time for what was handed to nobody. I604: the time of a backup is that of its file's name.
//   node test/held.unit.ts [part of a name]
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NOTE, SAY } from '../start/advice.ts';
import { folderStore } from '../start/files.ts';
import { ACTS, World, edit, joined, textCode, until, wait, type Act, type Page } from './situations.fixture.ts';
import { Paper, Person, SPEC as VOTE, after, fresh } from './backup-first.fixture.ts';
import { Device } from './deploy.fixture.ts';
import { memoryWorld, bare } from './start.fixture.ts';
import { tempDir } from './tmp.ts';

const only = process.argv[2]; let n = 0;
const part = async (name: string, f: () => Promise<void>) => { if (only && !name.includes(only)) return; await f(); n++; console.log(`ok ${name}`); };

/** By itself: a store of the app, a folder the person picked, a folder in Node. By hand: a file. As it comes, then with strict: false or true, whichever is not what it is anyway. */
type Way = 'store' | 'folder' | 'node' | 'hand';
const FIRM = ['deploy', 'key', 'pay', 'steps', 'steps, plain'], SOFT = ['call', 'plain', 'batch'], WAYS: Way[] = ['store', 'folder', 'node', 'hand'];
/** Must it be in a backup before it goes? (A request that is the first one of its contract at a place that is written by itself must, whatever `strict` says: backup-first.unit.ts M4.) */
export const MUST = (kind: string, way: Way, strict: boolean | undefined): boolean => FIRM.includes(kind) || (strict ?? way !== 'hand');
const steps = ACTS.find((a) => a.row === 'steps')!, plain = ACTS.find((a) => a.row === 'plain')!;
const KIND: Record<string, Act> = { ...Object.fromEntries(ACTS.map((a) => [a.row, a])), 'steps, plain': { ...plain, row: 'steps, plain', labels: (n) => steps.labels(n).map((x) => `plain ${x}`), count: (w, n) => steps.labels(n).map((x) => w.landed(`plain ${x}`).length), press: (_w, p, n = 1) => p.plain!.steps(`settle:${n}`, Object.fromEntries(['reveal', 'claimItem', 'claimProceeds'].map((x) => [x, (c: any) => c.callTx[x](BigInt(n))]))) } };
/** The page of a person whose backups go there, with one request of this kind done; and how the place breaks and is well again. */
async function at(way: Way, strict: boolean | undefined, a: Act) {
  const w = new World(); if (way === 'folder') w.paper = new Paper(); let away = false; const dir = tempDir('held'), node = folderStore(dir, () => { if (away) throw new Error('the share is away'); });
  const p = await w.page(undefined, { ...(way === 'hand' ? { store: false } : {}), opts: { ...(strict === undefined ? {} : { strict }), ...(way === 'node' ? { backupStore: node } : {}) }, timing: { fileMs: 300, laterMs: 40, handMs: 60, retryMs: 20 } });
  const file = way === 'hand' ? { saveFile: async (f: File) => { w.p.files.push(await f.text()); } } : undefined, save = async () => { if (file) { const b = await p.s.setUpBackup(file); assert.ok(b.ok, b.advice.text); await wait(5); } };
  w.code = await w.p.ready(p.s, file); await a.prep(w, p, true); await save(); assert.equal(said(await a.press(w, p, 1)), 'ok', `the first ${a.row}`); await save(); await wait(20);
  const broken = (on: boolean) => { if (way === 'store') w.p.shelf.mode = on ? 'error' : 'up'; else if (way === 'folder') w.paper!.broken = on ? 'write' : undefined; else if (way === 'node') away = on; else w.p.saves = !on; };
  return { w, p, broken, save };
}
const said = (r: any): string => (r.ok ? 'ok' : `${r.status} ${r.advice.code}`);

for (const way of WAYS) await part(`I600 table: ${way}`, async () => {
  for (const strict of [undefined, true, false]) for (const [kind, a] of Object.entries(KIND)) {
    const { w, p, broken, save } = await at(way, strict, a), was = new Set(w.all()), must = MUST(kind, way, strict), what = `${kind}, ${way}, strict: ${strict}`; broken(true); p.f.window = w.counted('window', Promise.resolve()); const hits = w.hits, r = await a.press(w, p, 2), went = w.all().filter((x) => !was.has(x)).length;
    if (must) { assert.match(said(r), /^not-sent backup-first/, `${what}: it did not wait`); assert.equal(went, 0, `${what}: ${went} went without a backup`); if (way === 'store' || way === 'node') assert.equal(w.hits, hits, `${what}: the wallet was asked for nothing`); } // (that a folder takes no file is known only once it was tried)
    else { assert.equal(said(r), 'ok', `${what}: it was stopped`); assert.ok(went > 0); }
    p.f.window = undefined; broken(false); if (must) { if (way === 'hand' && SOFT.includes(kind)) await save(); let x = await a.press(w, p, 2); for (let i = 0; i < 3 && !x.ok; i++) { await wait(60); x = await a.press(w, p, 2); } assert.equal(said(x), 'ok', `${what}: the place is back`); }
    assert.deepEqual(a.count(w, 2).filter((c) => c !== 1), [], `${what}: in effect ${a.count(w, 2)} times`); w.stop();
  }
});
await part('I600 a job on a contract with private data, a file by hand, the device lost: the newest file brings its data and its steps back, and the same press sends nothing', async () => {
  const w = new World(), p = await w.page(undefined, { store: false }), save = { saveFile: async (f: File) => { w.p.files.push(await f.text()); } }; w.code = await w.p.ready(p.s, save); await joined(p, true); assert.ok((await p.s.setUpBackup(save)).ok); await wait(5);
  assert.equal(said(await steps.press(w, p, 1)), 'ok'); assert.equal(await w.p.allHeld(), 3); p.s.stop(); p.closed = true;
  const q = await w.page(new (w.d.constructor as any)(w.bank), { store: false }), r = await q.s.restoreBackup(w.p.files.at(-1)!, w.code); assert.ok(r.ok, r.advice.text); await joined(q, false); assert.equal(said(await steps.press(w, q, 1)), 'ok'); assert.deepEqual(steps.count(w, 1), [1, 1, 1]); await steps.kept(w, q); w.stop();
});
await part('I600 the documents have this table, and no sentence says less', async () => {
  const of = (kinds: string[], way: Way, strict: boolean) => { const x = new Set(kinds.map((k) => MUST(k, way, strict))); assert.equal(x.size, 1); return x.has(true); };
  for (const [f, yes, no, heads] of [['docs/START-DETAILS.md', '기다려요', '안 기다려요', ['호출, `batch`', '배포, 키 교체, 결제, 단계(`steps`)']], ['docs/START-DETAILS.en.md', 'waits', 'does not wait', ['A call, `batch`', 'A deployment, a key replacement, a payment, steps (`steps`)']]] as const) {
    const text = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    for (const [head, kinds] of [[heads[0], SOFT], [heads[1], FIRM]] as const) { const cells = text.split('\n').find((l) => l.startsWith(`| ${head} |`))?.split('|').slice(2, -1).map((x) => x.trim()); const own = WAYS.slice(0, 3).map((way) => [of([...kinds], way, true), of([...kinds], way, false)].join()); assert.equal(new Set(own).size, 1); assert.deepEqual(cells, [of([...kinds], 'store', true), of([...kinds], 'store', false), of([...kinds], 'hand', false), of([...kinds], 'hand', true)].map((x) => (x ? yes : no)), `${f}: ${head}`); }
  }
});

for (const way of ['store', 'hand', 'takeOver'] as const) await part(`I602 the old device died just before the wallet got it; restored (${way}): the sentence that stays says to press the same request again, and that press sends the same transaction on`, async () => {
  const w = new World(), hand = way === 'hand'; const p = await w.page(undefined, hand ? { store: false, opts: { strict: true } } : {}); w.code = await w.p.ready(p.s, hand ? { saveFile: async (f: File) => { w.p.files.push(await f.text()); } } : undefined); await joined(p, true); if (hand) { await p.s.setUpBackup({ saveFile: async (f) => { w.p.files.push(await f.text()); } }); await wait(5); }
  assert.equal(said(await p.c!.callTx.reveal(1n)), 'ok'); await p.s.setUpBackup(hand ? { saveFile: async (f) => { w.p.files.push(await f.text()); } } : {}); await wait(5);
  p.d.life.on = (x) => { if (x === 'hand over') { p.d.life.dead = true; throw new Error('killed'); } }; void p.c!.callTx.reveal(2n).catch(() => {}); await until('it is dead', () => p.d.life.dead); p.closed = true; const all = w.all().length;
  const q = await w.page(new (w.d.constructor as any)(w.bank), hand ? { store: false } : {}); let r: any; for (let i = 0; i < (way === 'takeOver' ? 2 : 1); i++) r = i ? await q.s.takeOver() : await q.s.restoreBackup(hand ? w.p.files.at(-1)! : null, w.code); assert.ok(r.ok, r.advice.text);
  assert.ok(!r.advice.text.includes(NOTE.underWay.en), `it promises news that does not come: ${r.advice.text}`); assert.ok(r.advice.text.includes(SAY.carriedUnsent.en), r.advice.text); assert.ok(q.s.rows.some((x) => bare(x.advice.text) === SAY.carriedUnsent.en), 'onChange says it as well');
  await joined(q, false); const x = await after(() => q.c!.callTx.reveal(2n)); assert.match(said(x), /^(ok|already-done saved)$/); assert.equal(w.all().length, all + 1); assert.deepEqual(w.landed('reveal(2)').length, 1); w.stop();
});
await part('I602 the chain is away as it is restored: nobody knows yet, and the sentence promises to say it', async () => {
  const w = new World(), p = await w.page(); w.code = await w.p.ready(p.s); await joined(p, true); assert.ok((await p.c!.callTx.reveal(1n)).ok); w.later(); void p.c!.callTx.reveal(2n); await until('it went', () => w.all().length === 2); p.s.stop(); p.closed = true;
  const q = await w.page(new (w.d.constructor as any)(w.bank)); w.lies = async () => { throw Object.assign(new TypeError('fetch failed')); }; const r = await q.s.restoreBackup(null, w.code); assert.ok(!r.ok || r.advice.text.includes(NOTE.underWay.en), r.advice.text); w.stop();
});

await part('I603 a request that stands at the proof server or the wallet: neither no file, nor a file without it, names a time, now or later', async () => {
  for (const where of ['prove', 'window'] as const) for (const beside of [false, true]) {
    const w = new World(), p = await w.page(); w.code = await w.p.ready(p.s); await joined(p, true); if (beside) assert.ok((await p.s.joinAsNew({ ...VOTE, contractAddress: 'b7'.repeat(32) }, { votes: 0 })).ok); w.stallMs = 20; const hits = w.hits; p.f[where] = w.never('no answer'); void p.c!.callTx.reveal(1n); await until('it stands there', () => w.hits > hits);
    for (const s of [p.s, (await w.page(p.d)).s]) for (const later of [0, 60 * 60_000]) { edit(w.io, (x) => { x.chainTime += later; }); const r = await s.makeBackup(); assert.equal(r.ok, beside); assert.equal(textCode(r.advice.text), beside ? 'partialUnsent' : 'backupHeldUnsent', r.advice.text); assert.doesNotMatch(r.advice.text, /\d|minute/); }
    w.stop();
  }
});

await part("I604 the time in the restore's sentence is that of the file's name, also where the last block is a minute older; by the chain where the clock of the device was wrong", async () => {
  for (const behind of [30_000, 90_000, 3 * 60 * 60_000]) {
    const io = memoryWorld(), p = new Person(io), a = await p.open(new Device(io), { store: false }), code = await p.ready(a, { saveFile: async () => {} }); await fresh(a); edit(io, (w) => { w.chainTime = Date.now() - behind; }); const b = await a.makeBackup(); assert.ok(b.ok); if (!b.ok) throw 0; a.stop();
    const c = await p.open(new Device(io), { store: false }), r = await c.restoreBackup(b.file, code); assert.ok(r.ok, r.advice.text); const time = /made on [^;]*?(\d\d):(\d\d)( or later)?;/.exec(r.advice.text); assert.ok(time, r.advice.text); const name = /-(\d\d)(\d\d)\.cgbackup$/.exec(b.file.name)!, d = new Date(Date.now() - behind);
    if (behind < 120_000) assert.deepEqual([time[1], time[2]], [name[1], name[2]]); else assert.equal(time[1], String(d.getHours()).padStart(2, '0')); assert.equal(!!time[3], behind >= 120_000, r.advice.text); c.stop();
  }
});
await part("I720 the chain stood still when the backup was made: the restore, the question before the next request and a device that goes on from there say its last block 'or later'", async () => {
  for (const lang of ['ko', 'en'] as const) {
    const io = memoryWorld(), p = new Person(io), hand = { store: false as const, opts: { lang }, more: { timing: { waitMs: 300, tidyMs: 5 } } }, LATER = lang === 'ko' ? /\d\d:\d\d이나 그 뒤에 만든 백업에서/ : /made on [A-Z][a-z]{2} \d+, \d\d:\d\d or later[;,] /, a = await p.open(new Device(io), hand), code = await p.ready(a, { saveFile: async () => {} });
    await fresh(a); edit(io, (w) => { w.chainTime = Date.now() - 7 * 60_000; }); const b = await a.makeBackup(); assert.ok(b.ok); if (!b.ok) throw 0; a.stop();
    const c = await p.open(new Device(io), hand), r = await c.restoreBackup(b.file, code); assert.ok(r.ok, r.advice.text); assert.match(r.advice.text, LATER); const j = await c.join(VOTE); assert.ok(j.ok);
    const on = await c.makeBackup(); assert.ok(on.ok); if (!on.ok || !j.ok) throw 0; const no = await (j.contract as any).callTx.vote('x'); assert.equal(said(no), 'not-sent backup-gap'); assert.match(no.advice.text, LATER); c.stop();
    const e = await p.open(new Device(io), hand), q = await e.restoreBackup(on.file, code); assert.ok(q.ok); assert.match(q.advice.text, LATER, 'carried by the backup made in between'); e.stop();
  }
});
console.log(`held unit: ${n} ok`); process.exit(0);
