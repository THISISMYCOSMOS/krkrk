// What the documents say of the backup, held to what the code does. Every scene runs the code first; then the sentence about it has to be in the Korean and in
// the English document, and the untrue one that stood there before must not come back.   node test/sentences.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ADDR, memoryWorld } from './start.fixture.ts';
import { PSID, SPEC as DEPLOY, sent } from './deploy.fixture.ts';
import { Device, Person, SPEC, fresh, join, said, state, until, wait } from './backup-first.fixture.ts';

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), ok = (m: string) => console.log(`ok ${m}`);
/** `now` stands in the document, `never` does not. A document has two: f.md in Korean and f.en.md in English. */
const says = (f: string, now: [string, string], never?: [RegExp, RegExp]) => ['', '.en'].forEach((l, i) => { const name = `${f}${l}.md`, text = read(name); assert.ok(text.includes(now[i]), `${name} does not say: ${now[i]}`); if (never) assert.doesNotMatch(text, never[i], name); });

const T = { waitMs: 300, retryMs: 25, tidyMs: 5 }, HAND: any = { store: false, more: { timing: T } }, STOPPED = 'not-sent backup-first again';
const saveFile = (p: Person) => async (f: File) => { p.files.push(await f.text()); }, world = () => { const io = memoryWorld(); return { io, p: new Person(io), d: new Device(io) }; };

{ // files saved by hand: a call, the first one too, goes with the file from before the press
  const { io, p, d } = world(), s = await p.open(d, HAND), c = await fresh(s), code = await p.ready(s, { saveFile: saveFile(p) }); assert.equal(p.files.length, 1);
  assert.equal(said(await c.vote('a')), 'ok'); await wait(20); assert.equal(p.files.length, 1, 'no new file before it went'); assert.equal((await state(s) as any).votes, 1); assert.equal(s.notices.at(-1)?.code ?? s.notices.at(-1), 'backup-stale'); s.stop();
  const b = await p.open(new Device(io), HAND); assert.ok((await b.restoreBackup(p.files.at(-1)!, code)).ok); assert.equal((await state(b) as any).votes, 0, 'what the call changed is lost');
  assert.match(said(await (await join(b)).vote('a')), /backup-gap/); assert.equal(sent(io).length, 1); assert.equal(said(await (await join(b)).vote('a')), 'ok'); assert.equal(sent(io).length, 2, 'the next press goes'); b.stop();
  const w = world(), t = await w.p.open(w.d, { ...HAND, opts: { strict: true } }), v = await fresh(t); await w.p.ready(t, { saveFile: saveFile(w.p) }); assert.equal(said(await v.vote('a')), 'ok'); assert.equal(w.p.files.length, 2, 'strict: the file that holds it comes first'); t.stop();
  says('docs/START', ['보통 호출은 첫 호출도 누르기 전에 받은 파일만 있으면 나가요', 'An ordinary call, the first one too, goes with the file from before the press'], [/계약마다 첫 요청, 그리고/, /first request on a contract, and every deployment/]);
  says('docs/START', ['새 파일을 받기 전에 기기를 잃으면 그 호출이 바꾼 비공개 데이터를 잃어요', 'the private data that call changed is lost'], [/그 뒤로는 요청을 지갑에 넘기기 전에 백업에 먼저 담아요/, /From then on every request is in the backup/]);
  says('docs/START-DETAILS', ['보통 호출은 첫 호출도 누르기 전의 파일로 나가요', 'An ordinary call, the first one too, goes with the file from before the press'], [/손으로 받을 때는 첫 요청, 배포/, /saved by hand only the first request/]);
  says('README', ['보통 호출이 바꾼 것은 새 파일을 받아야 담겨요', 'what an ordinary call changed is in none until a new file is made'], [/그 뒤로는 요청을 지갑에 넘기기 전에/, /from then on every request is in the backup/]);
  says('docs/LIMITS', ['그 밖의 호출은 첫 호출도 먼저 가고', 'Any other call, the first one too, goes first']);
  ok('files saved by hand: a call goes with the file from before the press, what it changed is lost with the device, and strict: true waits');
}
{ // a deployment by hand: the file it waited for is enough
  const { io, p, d } = world(), s = await p.open(d, HAND); const code = await p.ready(s, { saveFile: saveFile(p) }), n = p.files.length, r = await s.deploy(DEPLOY); assert.ok(r.ok); await wait(50); assert.equal(p.files.length, n + 1); assert.deepEqual(s.notices.filter(Boolean), [], 'no new file is asked for'); s.stop();
  const b = await p.open(new Device(io), HAND); assert.ok((await b.restoreBackup(p.files.at(-1)!, code)).ok); assert.ok(await b.vault.getSigningKey(r.contractAddress as any), 'the signing key'); assert.ok(await b.vault.forContract(r.contractAddress!).get(PSID), 'and the first data'); b.stop();
  says('docs/START', ['주소, 서명 키, 첫 비공개 데이터가 든 파일을 받아야 나가요', 'the file that holds its address, signing key and first private data'], [/그 계약의 서명 키를 잃어요/, /the signing key of that contract is lost/]);
  ok('files saved by hand: the file a deployment waited for brings its key and first data back');
}
for (const store of [true, false]) { // a contract without private state waits as well (I200)
  const { io, p, d } = world(), s = await p.open(d, { ...HAND, store }), j: any = await s.join({ contractAddress: ADDR, compiledContract: SPEC.compiledContract }); assert.ok(j.ok);
  assert.equal(said(await j.contract.callTx.vote('a')), STOPPED); assert.equal(sent(io).length, 0); await p.ready(s, { saveFile: saveFile(p) }); assert.equal(said(await j.contract.callTx.vote('a')), 'ok'); s.stop();
}
says('docs/START', ['비공개 데이터가 없는 계약도 같아요', 'A contract without private data is no exception'], [/비공개 데이터가 있는 계약의 첫 요청은/, /first request of a contract with private data/]);
says('docs/START-DETAILS', ['그래도 백업은 먼저 준비해야 해요', 'The backup still has to be ready first'], [/그러면 첫 요청에 백업을 묻지 않아요/, /Then the first request does not ask for a backup/]);
says('docs/REFERENCE', ['비공개 데이터가 없는 계약의 것도', 'also on a contract without private data'], [/비공개 데이터가 있는 계약의 요청, 배포/, /Requests on a contract with private data, dep/]);
says('docs/START-NODE', ['어떤 요청도 보내지 않아요', 'No request is sent before a backup is in'], [/비공개 상태를 쓰는 요청을 보내지/, /No request on private state/]);
{ const t = read('start/index.ts'); assert.doesNotMatch(t, /private state never waits/); assert.match(t, /a contract without\s+\*\s+private state waits as well/); }
ok('a contract without private state is stopped until the backup is ready, with a store and without');

{ // reminded only at first, then the default: a file that was made does not count as set up
  const { p, d } = world(); let s = await p.open(d, { ...HAND, opts: { backup: 'remind' } }); await (await fresh(s)).vote('a'); assert.ok((await s.makeBackup()).ok); await wait(20); s.stop(); s = await p.open(await d.died(), HAND); await wait(30); assert.equal(said(await (await join(s)).vote('b')), STOPPED); s.stop();
  says('docs/START-DETAILS', ["`backup: 'remind'`로 쓰다가 기본값으로 바꾼 앱", "An app that goes from `backup: 'remind'` to the default"], [/0\.2\.0 전부터 쓰던 사람/, /[Pp]eople from before 0\.2\.0/]); ok("from 'remind' to the default: the next request is stopped once");
}
for (const strict of [undefined, false]) { // a store that says nothing
  const { p, d } = world(), s = await p.open(d, { more: { timing: { waitMs: 300, fileMs: 10_000, laterMs: 3_000, retryMs: 30_000 } }, ...(strict === false ? { opts: { strict } } : {}) } as any); await p.ready(s); const c = await fresh(s); await c.vote('a'); await wait(50); p.shelf.mode = 'silent';
  const t = performance.now(), r = said(await c.vote('b')), ms = performance.now() - t; if (strict === false) { assert.match(r, /^ok/); assert.ok(ms >= 3_000 && ms < 5_000, String(ms)); } else { assert.equal(r, STOPPED); assert.ok(ms >= 9_900 && ms < 11_000, String(ms)); } s.stop();
}
says('docs/START-DETAILS', ['기다리는 시간은 답 하나에 10초(`fileMs`)까지예요', 'The wait is up to 10 s (`fileMs`) for each answer'] /* I762 */, [/그 뒤의 요청은 3초예요/, /Later requests wait 3 s\./]); ok('a silent store: 10 s and not sent; 3 s and sent only with strict: false');

{ // one account, two devices that were set up apart; and a file restored in an app with a store
  const { io, p, d } = world(), s = await p.open(d, HAND); await fresh(s); const code = await p.ready(s, { saveFile: saveFile(p) }), file = p.files.at(-1)!; s.stop(); const t = await p.open(new Device(io), HAND); await fresh(t); assert.notEqual(await p.ready(t, { saveFile: saveFile(p) }), code); t.stop();
  says('docs/START', ['복구하지 않고 따로 준비한 기기에는 다른 코드가 나와요', 'A device that was set up apart, without a restore, has another code'], [/\*\* 한 계정에서는 늘 같은 코드/, /Within one account the code is always the same/]);
  const b = await p.open(new Device(io), { more: { timing: T } } as any), n = p.shelf.puts.length; assert.ok((await b.restoreBackup(file, code)).ok); await wait(100); assert.ok(p.shelf.puts.length > n, 'the sealed backup goes to the store'); const m = p.shelf.puts.length; b.stop();
  const e = await p.open(new Device(io), { more: { timing: T }, opts: { backup: 'remind' } } as any); await fresh(e); assert.ok((await e.makeBackup()).ok); await wait(100); assert.equal(p.shelf.puts.length, m, 'makeBackup() alone sends nothing'); e.stop();
  says('docs/START-DETAILS', ['되찾은 뒤에 이 기기의 백업을 그 저장소에 써요', 'then writes the backup of this device to that store'], [/아무것도 서버로 보내지 않아요\. `report`/, /nothing is sent to a server\. `report`/]); ok('a code belongs to the device that made it and those restored from it; a restored file goes to the store of the app');
}
{ // "I am new" by mistake, and a request: parted, and the second press takes the backup
  const { io, p, d } = world(), s = await p.open(d, HAND); await (await fresh(s)).vote('a'); const code = await p.ready(s, { saveFile: saveFile(p) }), file = p.files.at(-1)!; s.stop();
  const b = await p.open(new Device(io), HAND), j: any = await b.joinAsNew(SPEC, { votes: 0, secret: 'other' }); await p.ready(b, { saveFile: saveFile(p) }); assert.equal(said(await j.contract.callTx.vote('z')), 'ok');
  assert.equal((await b.restoreBackup(file, code)).advice.code, 'backup-parted'); assert.equal((await b.restoreBackup(file, code)).advice.code, 'restored'); b.stop();
  says('docs/START', ['복구를 한 번 더 눌러야 백업의 데이터로 바뀌어요', 'pressing restore once more takes the data of the backup instead'], [/갈라져서 되돌리지 못해요/, /gone separate ways and cannot be joined\.\n/]); ok('after a request as somebody new, the second restore takes the backup');
}
{ // the news of a success, when the page dies right after it
  const again = async (ms: number) => { const { p, d } = world(), s = await p.open(d); await p.ready(s); assert.equal(said(await (await fresh(s)).vote('a')), 'ok'); if (ms) await wait(ms); const t = await p.open(await d.died()), n = t.recovered.length; t.stop(); return n; };
  assert.equal(await again(0), 1, 'at once: said once more'); assert.equal(await again(1_000), 0, 'later: not again');
  says('docs/START-DETAILS', ['들은 바로 그때 닫히면 한 번 더 오기도 하고', 'Closed at that very moment it can come once more'], [/바로 뒤에 앱이 닫히면 다시 오지 않아요/, /that does not come again/]); ok('a success that was heard comes again only when the page dies at that moment');
}
// what has no scene here, by its words
says('README', ['npm이 말없이 깔아요', 'npm installs it without a word'], [/npm이 맞지 않는다고 멈춰요\.\n/, /says that they do not fit\.\n/]);
says('docs/START-NODE', ["`lang: 'ko'`", "`lang: 'en'`"]); says('docs/START-DETAILS', ['hintUsage', 'hintUsage']);
{ // the wallet methods named beside hintUsage are the ones the start path calls
  const asked = ['getShieldedAddresses', 'getConnectionStatus', 'getDustBalance', 'getConfiguration', 'makeTransfer', 'submitTransaction'], code = ['account', 'precheck', 'nodesays', 'transfer', 'wallet', 'connect'].map((f) => read(`start/${f}.ts`)).join('\n');
  for (const m of asked) assert.match(code, new RegExp(`\\b${m}\\b`), m); for (const l of ['', '.en']) { const line = read(`docs/START-DETAILS${l}.md`).split('\n').find((x) => x.includes('hintUsage'))!; for (const m of asked) assert.ok(line.includes(m), `${m} beside hintUsage`); }
}
ok('README, START-NODE and the list for hintUsage'); void until; process.exit(0);
