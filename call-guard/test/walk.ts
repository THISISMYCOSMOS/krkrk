// The eight usual flows, walked as a person does: only the sentences are read (docs/fixes/w-shell.md has the list). Every sentence is printed, in the order it is shown.
//   node test/walk.ts [ko|en]           the browser's start path
//   node test/walk.ts [ko|en] node      startCallGuardNode() in a folder
import assert from 'node:assert/strict';
import { ACTS, Fault, PLAIN, PayDevice, SPEC, World, api, block, expire, joined, noDust, rejected, until, wait, type Page } from './situations.fixture.ts';

const lang = (process.argv[2] ?? 'ko') as 'ko' | 'en', node = process.argv[3] === 'node'; if (node) await import('./situations.node.fixture.ts');
const act = (row: string) => ACTS.find((a) => a.row === row)!, TEAM = /앱 운영자|app's team/, WAY = lang === 'ko' ? /(주세요|돼요|돼 있어요|이어서|이어 가요|알려 드|저절로|하세요|보세요)/ : /(please|press|you can|by itself|choose|type|save|restore|reload|open)/i;
let shown = 0; const odd: string[] = [], print = (who: string, text: string | undefined | null) => { if (!text) return; shown++; console.log(`   ${who}: ${text}`); assert.ok(!/undefined|NaN|[{}]/.test(text), text); if (TEAM.test(text) && !new RegExp(WAY.source, 'i').test(text.split(/(?<=[.])\s+/).filter((x) => !TEAM.test(x)).join(' '))) odd.push(text); };
const flow = (name: string) => console.log(`\n## ${name}`);
const press = async (what: string, r: Promise<any> | any) => { console.log(` [${what}]`); let x; try { x = await r; } catch (e: any) { if (!e?.advice) throw e; print('시작', e.advice.text); return e; } print('답', x.advice?.text ?? x.text); if (!x.advice && x.ok) console.log('   (앱의 "됐어요")'); return x; };
/** A page whose notices and rows are read as they come. */
const page = async (w: World, d: PayDevice = w.d, o: any = {}): Promise<Page> => { let last = ''; const seen = new Set<string>(), opts = { lang, onBackup: (a: any) => { if (a && a.text !== last) print('알림', a.text); last = a?.text ?? ''; }, onChange: (rs: any[]) => { for (const r of rs) if (!seen.has(r.advice.text)) { seen.add(r.advice.text); print('줄', r.advice.text); } }, ...o.opts }; return w.page(d, { ...o, opts }); };
const screen = (w: World, answers: ((q: string, code: string) => string | null)[]) => { let code = '', i = 0; return { showCode: async (c: string, t: string) => { code = c; w.code = c; print('코드 화면', t); }, ask: async (q: string) => { print('물음', q); return (answers[Math.min(i++, answers.length - 1)])(q, code); }, saveFile: async () => { console.log('   (파일을 받음)'); } }; };
const right = (q: string, code: string) => { const n = ['첫째|first', '둘째|second', '셋째|third', '넷째|fourth', '다섯째|fifth', '여섯째|sixth'].findIndex((x) => new RegExp(x).test(q)); return code.split('-')[n]; };
const ready = async (w: World, p: Page) => { const b: any = await p.s.setUpBackup(screen(w, [right]) as any); assert.ok(b.ok, b.advice.text); w.p.codes.add(w.code); };
/** A person who is set up: nothing of that is printed. */
const quiet = async <T>(f: () => Promise<T>): Promise<T> => { const log = console.log, n = shown; console.log = () => {}; try { return await f(); } finally { console.log = log; shown = n; } };
const used = (o: any = {}) => quiet(async () => { const w = new World(), p = await page(w, w.d, o); await joined(p, true); await ready(w, p); await wait(30); return { w, p }; });

flow('1. 처음 시작');
{
  const w = new World(), p = await page(w); await press('들어가기', p.s.join(SPEC)); const j: any = await press('처음 참여', p.s.joinAsNew(SPEC, { votes: 0, secret: 's' })); p.c = j.contract; await wait(30);
  await press('보내기', p.c!.callTx.reveal(1n)); await wait(20); await press('백업 버튼, 코드 확인을 한 번 틀림', p.s.setUpBackup(screen(w, [() => 'QQQQ', right]) as any)); await wait(30); await press('보내기', p.c!.callTx.reveal(1n)); w.stop();
  const v = new World(), q = await page(v); await quiet(() => joined(q, true)); v.p.shelf.mode = 'error'; await press('저장소가 답하지 않음: 백업 버튼, 닫음', q.s.setUpBackup(screen(v, [() => null]) as any)); await press('백업 없이 계속', q.s.continueWithout()); v.stop();
  const x = new World(), slow = { observe: () => new Promise(() => {}), genesis: () => new Promise(() => {}), identity: () => new Promise(() => {}) }; const s = await page(x, x.d, { env: { chain: slow }, timing: { startMs: 200, startSayMs: 30 } }); console.log(' [인덱서가 말이 없음: 위 줄이 나오고 열림]'); await wait(20); s.s.stop(); s.closed = true;
}
flow('2. 호출');
{
  const { w, p } = await used(); await press('보내기', p.c!.callTx.reveal(1n)); p.f.submit = () => { throw rejected(); }; await press('지갑에서 거절', p.c!.callTx.reveal(2n)); p.f.calm(); await press('다시 누름', p.c!.callTx.reveal(2n));
  w.later(); await press('블록에 늦게 들어감', p.c!.callTx.reveal(3n)); await press('기다리는 중에 또 누름', p.c!.callTx.reveal(4n)); block(w.io); w.later(false); await wait(30); const a = await page(w, (p.s.stop(), p.closed = true, await p.d.died())); await quiet(() => joined(a, false)); for (const r of a.s.recovered) print('줄', r.advice.text); await press('열고 나서 같은 것을 누름', a.c!.callTx.reveal(3n)); await press('다른 것을 누름', a.c!.callTx.reveal(4n));
  a.f.nextState = () => { throw new Error('failed assert: already voted'); }; await press('계약의 규칙이 막음', a.c!.callTx.reveal(5n)); a.f.calm(); a.f.window = Promise.reject(noDust()); (a.f.window as Promise<unknown>).catch(() => {}); await press('수수료가 모자람', a.c!.callTx.reveal(5n)); a.f.calm();
  w.later(); await press('안 들어감', a.c!.callTx.reveal(6n)); expire(w.io); w.later(false); for (const r of await a.s.recover()) print('줄', r.advice.text); w.stop();
}
flow('3. 결제');
{
  const { w, p } = await used(), pay = act('pay').press; await press('결제', pay(w, p)); await press('같은 결제를 또 누름', pay(w, p)); p.f.window = Promise.reject(rejected()); (p.f.window as Promise<unknown>).catch(() => {}); await press('지갑에서 거절', pay(w, p, 2)); p.f.calm();
  w.later(); await press('늦게 들어감', pay(w, p, 2)); await press('기다리는 중에 또 누름', pay(w, p, 2)); block(w.io); w.later(false); const a = await page(w, (p.s.stop(), p.closed = true, await p.d.died())); for (const r of a.s.recovered) print('줄', r.advice.text); await press('다시 누름', pay(w, a, 2)); w.stop();
}
flow('4. 이어지는 단계');
{
  const { w, p } = await used(), steps = act('steps').press; let n = 0; p.f.submit = () => { if (++n === 2) throw rejected(); }; await press('둘째 단계를 지갑에서 거절', steps(w, p)); p.f.calm(); await press('다시 누름', steps(w, p)); w.later(); await press('첫 단계가 늦게 들어감', steps(w, p, 2)); block(w.io); w.later(false);
  const a = await page(w, (p.s.stop(), p.closed = true, await p.d.died())); await quiet(() => joined(a, false)); for (const r of a.s.recovered) print('줄', r.advice.text); await press('이어서', steps(w, a, 2)); w.stop();
}
flow('5. 배포');
{
  const w = new World(), p = await page(w), deploy = act('deploy').press; await press('백업 없이 배포', deploy(w, p)); await quiet(() => ready(w, p)); await press('배포', deploy(w, p)); p.f.submit = () => { throw rejected(); }; await press('지갑에서 거절', deploy(w, p, 2)); p.f.calm(); w.later(); await press('늦게 들어감', deploy(w, p, 2)); await press('또 누름', deploy(w, p, 2)); block(w.io); w.later(false);
  const a = await page(w, (p.s.stop(), p.closed = true, await p.d.died())); for (const r of a.s.recovered) print('줄', r.advice.text); w.stop();
}
flow('6. 기기를 잃음');
{
  const { w, p } = await used(); await quiet(async () => { for (const n of [1n, 2n]) assert.ok((await p.c!.callTx.reveal(n)).ok); await wait(40); }); p.s.stop(); p.closed = true; const b = await page(w, new PayDevice(w.bank)); await press('들어가기', b.s.join(SPEC)); await press('코드를 잘못 적음', b.s.restoreBackup(null, `${w.code.slice(0, -1)}${w.code.endsWith('A') ? 'C' : 'A'}`)); await press('다른 사람의 코드', b.s.restoreBackup(null, await quiet(async () => { const o = await used(); o.w.stop(); return o.w.code; })));
  await press('코드로 복구', b.s.restoreBackup(null, w.code)); await quiet(() => joined(b, false)); await press('보내기', b.c!.callTx.reveal(3n)); w.stop();
  const h = new World(), a = await page(h, h.d, { store: false }); let file: any; await quiet(async () => { await joined(a, true); await ready(h, a); }); file = await press('파일 만들기', a.s.makeBackup()); await press('첫 요청', a.c!.callTx.reveal(1n)); await wait(20); a.s.stop(); a.closed = true;
  const c = await page(h, new PayDevice(h.bank), { store: false }); await press('손으로 받은 파일로 복구', c.s.restoreBackup(file.file, h.code)); await quiet(() => joined(c, false)); await press('첫 요청을 또 누름', c.c!.callTx.reveal(1n)); await press('한 적이 없어서 다시 누름', c.c!.callTx.reveal(2n)); await wait(20); h.stop();
}
flow('7. 두 번째 기기');
{
  const { w, p } = await used(); await quiet(async () => { await p.c!.callTx.reveal(1n); await wait(40); }); const b = await page(w, new PayDevice(w.bank)); await press('새 기기에서 코드로 복구', b.s.restoreBackup(null, w.code)); await quiet(() => joined(b, false)); await press('새 기기에서 보내기', b.c!.callTx.reveal(2n)); await wait(40);
  await press('옛 기기에서 보내기', p.c!.callTx.reveal(3n)); await press('옛 기기에서 백업 버튼', p.s.setUpBackup(screen(w, [() => null]) as any)); await press('옛 기기에서 보내기', p.c!.callTx.reveal(3n)); w.stop();
  // apart: this device goes on without the store, and so does the other one
  const v = await used(), x = await page(v.w, new PayDevice(v.w.bank)); const bend = (q: Page, who: string) => { q.f.nextState = (cur: any) => ({ ...cur, votes: cur.votes + 1, by: `${cur.by ?? ''}${who}` }); };
  bend(v.p, 'a'); bend(x, 'b'); await quiet(async () => { await v.p.c!.callTx.reveal(1n); await wait(40); assert.ok((await x.s.restoreBackup(null, v.w.code)).ok); await joined(x, false); await v.p.s.continueWithout(); await v.p.s.continueWithout(); const r = await v.p.c!.callTx.reveal(2n); assert.ok(r.ok, (r as any).advice?.text); const t = await x.c!.callTx.reveal(3n); assert.ok(t.ok, (t as any).advice?.text); await wait(60); });
  await press('갈라진 뒤: 백업 버튼(고르는 화면 없음)', v.p.s.setUpBackup()); await press('백업 버튼을 한 번 더: 이 기기의 것', v.p.s.setUpBackup()); await press('보내기', v.p.c!.callTx.reveal(4n)); await wait(60); await press('다른 기기에서 보내기', x.c!.callTx.reveal(5n)); await press('다른 기기에서 백업 버튼, 2를 고름', x.s.setUpBackup(screen(v.w, [() => '2']) as any)); await press('다른 기기에서 보내기', x.c!.callTx.reveal(5n)); v.w.stop();
}
flow('8. 지갑 바꾸기');
{
  const { w, p } = await used(); p.f.account = 'e1'.repeat(32); await press('다른 계정으로 바꾸고 보내기', p.c!.callTx.reveal(1n)); p.f.calm(); (p.f as any).account = new Fault().account; await press('돌아와서 보내기', p.c!.callTx.reveal(1n)); p.f.status = { status: 'disconnected' }; await press('연결이 끊김', p.c!.callTx.reveal(2n)); p.f.calm(); p.f.status = { status: 'connected', networkId: 'preview' }; await press('지갑이 다른 네트워크', p.c!.callTx.reveal(2n)); p.f.calm();
  p.f.prove = Promise.reject(api('PermissionRejected', 'no')); (p.f.prove as Promise<unknown>).catch(() => {}); await press('지갑이 허락을 거둠', p.c!.callTx.reveal(2n)); p.f.calm(); w.stop(); const f = new Fault(); f.account = ''; await press('잠긴 지갑으로 시작', page(new World(), undefined, { f }));
}
void PLAIN; void until;
console.log(`\n${shown} sentences (${lang}, ${node ? 'Node' : 'browser'}); ending only in the app's team: ${odd.length}`); for (const x of odd) console.log(` - ${x}`); process.exit(odd.length || shown < 60 ? 1 : 0);
