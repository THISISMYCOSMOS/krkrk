// I471: a sentence that says press "OK" comes with that button (`acknowledge`), wherever it is said: the answer of each press, not only of the second one, a row of onChange, of `recovered`
// and of recover(), an answer inside an answer (`earlier`). Every producer of the start path meets a request that landed in part and one whose data was changed meanwhile, in both languages.
//      node test/buttons.unit.ts [part of a name]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { ACTS, DOCS, SPEC, World, block, codeOf, edit, rawVault, rejected, statuses, textCode, wait, type Act, type Page } from './situations.fixture.ts';
import { bare } from './start.fixture.ts';
import { newOnceSecret } from '../start/once.ts';
import { ADVICE_CODES, NOTE, SAY, textOf, type Lang } from '../start/advice.ts';

const only = process.argv[2], tests: [string, () => Promise<void>][] = [], test = (name: string, f: () => Promise<void>) => { if (!only || name.includes(only)) tests.push([name, f]); };
/** The sentence asks for that button beside it. */
const NAMES = /"OK"|"확인"/, heard = new Set<string>();
const PLACED: Record<string, string[]> = { deployChanged: Object.values(SAY.deployChanged).map((t) => t.split('{')[0].trim().slice(0, 120)) };
/** Of an answer or a row, and of those inside it: whoever is asked to press has what to press. */
function has(x: any, where: string): void {
  if (!x || typeof x !== 'object') return; const text: string = x.advice?.text ?? '';
  if (NAMES.test(text)) { heard.add(Object.keys(PLACED).find((k) => PLACED[k].some((t) => text.includes(t))) ?? textCode(bare(text)) ?? (text.includes(NOTE.closedData.en) || text.includes(NOTE.closedData.ko) ? 'closedData' : x.advice.code)); assert.equal(typeof x.acknowledge, 'function', `${where}: no OK beside "${text}"`); }
  if (x.earlier) has(x.earlier, `${where}, earlier`);
}
const ONCE = { ledger: () => ({ onceUsed: { member: () => false } }), circuits: { reveal: () => ({ secret: SECRET, name: 'claim' }) } }, SECRET = newOnceSecret();
const ROWS: Act[] = [...ACTS.filter((a) => a.row !== 'key'), DOCS, { ...ACTS[0], row: 'once', prep: async (_w, p, fresh) => { const s: any = { ...SPEC, once: ONCE }, j = fresh ? await p.s.joinAsNew(s, { votes: 0, secret: 's' }) : await p.s.join(s); assert.ok(j.ok); p.c = j.contract; } }];
const open = async (a: Act, lang: Lang) => { const w = new World(), p = await w.page(undefined, { opts: { lang }, timing: a.timing }); w.code = await w.p.ready(p.s); await a.prep(w, p, true); return { w, p }; };
const rows = (p: Page, where: string) => { for (const r of [...p.s.rows, ...p.s.recovered]) has(r, where); };

for (const lang of ['ko', 'en'] as const) {
  for (const a of ROWS) test(`I471 ${a.row}, ${lang}: it landed in part: OK on the first press, on every later one, in onChange and at the next opening`, async () => {
    const { w, p } = await open(a, lang); let one = false; p.f.submit = (id) => { if (!one) statuses.set(id, 'FailFallible'); one = true; };
    for (let i = 1; i <= 3; i++) { const r = await a.press(w, p, 1); if (a.row !== 'docs' || i === 1) assert.match(codeOf(r), /needs-person partly-landed/, `press ${i}`); has(r, `press ${i}`); await wait(2_000); } rows(p, 'onChange');
    const q = await w.again(p, { timing: a.timing }); rows(q, 'opened again'); const again = await q.s.recover(); assert.ok(again.some((r) => r.advice.code === 'partly-landed' && r.acknowledge && !r.txId), JSON.stringify(again.map((r) => r.advice.code))); for (const r of again) has(r, 'recover()'); w.stop();
  });
  for (const a of ROWS.filter((x) => !['plain', 'pay', 'docs'].includes(x.row))) test(`I471 ${a.row}, ${lang}: what is stored was changed while it was under way: OK wherever that is said, the row has the txId (I474), and after it a press goes or offers what was put aside`, async () => {
    const { w, p } = await open(a, lang), raw = rawVault(p.s.vault); let done = false;
    p.f.submit = () => { if (done) return; done = true; edit(w.io, (x) => { x.landOnSubmit = false; }); };
    has(await a.press(w, p, 1), 'under way');
    if (a.row === 'deploy') await p.s.vault.forContract(w.deploys[0].address).set('owner1', { other: 1 }); else await raw.update(SPEC.contractAddress, SPEC.privateStateId!, (x: any) => ({ ...x, note: 'mine' }));
    block(w.io); edit(w.io, (x) => { x.landOnSubmit = true; }); const r = await a.press(w, p, 1); assert.match(codeOf(r), /landed-but-changed/); has(r, 'the press that met it'); has(await a.press(w, p, 1), 'the next one'); await wait(2_000); rows(p, 'onChange');
    const q = await w.again(p); await a.prep(w, q, false).catch(() => {}); const its = (await q.s.recover()).find((x) => x.advice.code === 'landed-but-changed')!; has(its, 'recover()'); if (a.row !== 'deploy') assert.ok(w.made.has(its.txId!), `no txId on the row: ${its.txId}`);
    await its.acknowledge!(); assert.ok(!(await q.s.recover()).some((x) => x.advice.code === 'landed-but-changed'), 'it is over'); w.stop();
  });
  test(`I471 call, ${lang}: two may have landed, and a third is pressed; then the contract refuses what is here: OK beside each`, async () => {
    const a = ACTS[0], { w, p } = await open(a, lang); edit(w.io, (x) => { x.landOnSubmit = false; }); p.f.relayed = () => { throw rejected(); }; has(await a.press(w, p, 1), '1'); p.f.calm(); await wait(40); has(await a.press(w, p, 2), '2'); await wait(40); block(w.io); edit(w.io, (x) => { x.landOnSubmit = true; });
    const r = await a.press(w, p, 3); assert.equal(textCode(bare(r.advice.text)), 'twiceOther'); has(r, '3'); await wait(2_000); rows(p, 'onChange'); for (let i = 0; i < 3; i++) for (const x of await p.s.recover()) { has(x, 'recover()'); await x.acknowledge?.(); }
    p.f.nextState = () => { throw new Error('failed assert: this note is not known'); }; const no = await a.press(w, p, 4); has(no, 'refused by the contract'); assert.equal(no.ok, false); w.stop();
  });
}
/** Named by a sentence the scenes above do not reach: why the button is there, and where that is seen. */
const KNOWN: Record<string, string> = {
  entryGone: 'the sentence and the button are given together (lost(), start/index.ts); test/aside.unit.ts', removedHere: 'together (removedOne()); test/says.unit.ts I356', versionPerson: 'only where the row has the button (waitsForPerson()); test/version.unit.ts, test/crossed.unit.ts', versionPersonPart: 'the same',
  restoreAsks: 'the button of another sentence ("there"), which onChange says once more with it (backups.asks); test/say.unit.ts', beforeUpgrade: "'undecidable' as one that landed in part: the same ending()", closedData: 'together (closing.other()); test/say.unit.ts, test/crossed.unit.ts', 'double-landing': 'the row of twiceOther: the same ending()',
  aside: 'StartError.setAside; test/aside.unit.ts', asideReset: 'StartError.setAside; test/aside.unit.ts', asideOlder: 'StartError.setAside; test/older.unit.ts', asideBack: 'StartError.setAside; test/aside.unit.ts',
};
test('I471 every sentence that names OK was heard above, or is listed with where its button is', async () => {
  const named = [...ADVICE_CODES.map((c) => [c, textOf(c, 'ko'), textOf(c, 'en')]), ...Object.entries({ ...SAY, ...NOTE }).map(([k, v]: [string, any]) => [k, v.ko, v.en])];
  for (const [k, ko, en] of named) assert.equal(NAMES.test(ko), NAMES.test(en), `${k}: only one language names the button`); const all = named.filter(([, ko]) => NAMES.test(ko)).map(([k]) => k);
  if (!only) assert.deepEqual(all.filter((k) => !heard.has(k) && !(k in KNOWN)), []); assert.deepEqual(Object.keys(KNOWN).filter((k) => !all.includes(k)), [], 'listed, and it names no button any more');
});
let bad = 0; for (const [name, f] of tests) try { await f(); console.log(`ok ${name}`); } catch (e) { bad++; console.log(`FAILED ${name}\n${(e as Error).stack?.split('\n').slice(0, 8).join('\n')}`); }
console.log(bad ? `buttons unit: ${bad} of ${tests.length} FAILED` : `buttons unit: all ok (${tests.length})`); process.exit(bad ? 1 : 0);
