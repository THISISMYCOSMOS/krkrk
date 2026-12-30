// For test/situations*.unit.ts, the browser path (I613): the cells a-nfc of what a person types there. The start path has no password of its own, but the page's recipe `typed-account` has a person type one, and an app
// can make an argument or a first state of what was typed. The person types it on the first page as one keyboard gives it, and on the next page as another one does.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { ACTS, DEPLOY, OTHER, PayDevice, SPEC, codeOf, pay, rawVault, sentence, until, stateKept, wait, type Act, type Page, type World } from './situations.fixture.ts';
import { X } from './situations.x.ts';
import type { Cell, Job } from './situations.run.ts';

const TYPED = 'Contraseña-비밀번호-7391', FORMS = ['NFC', 'NFD'] as const, h = (x: string) => createHash('sha256').update(x).digest('hex');
/** How often a page was opened: whoever opens the next one types the other form. */
const typedOn = (w: World, p: Page) => { const n = w.pages.indexOf(p); w.hit(`typed as ${FORMS[n % 2]}`); return TYPED.normalize(FORMS[n % 2]); };
const RECIPE = /\/\/ recipe: typed-account\n([\s\S]*?)```/.exec(readFileSync(new URL('../docs/START-DETAILS.md', import.meta.url), 'utf8'))![1];
/** The recipe as it stands in the page, with an app whose secret and public key are made of the bytes it is given. */
export const enter = (p: Page, typed: string): Promise<any> => new Function('cg', 'stateFrom', 'publicKeyOf', 'contractAddress', 'compiledContract', `${ts.transpile(RECIPE, { target: ts.ScriptTarget.ES2022 })}\nreturn enter;`)(p.s, (x: string) => ({ votes: 0, secret: 's', of: h(x) }), (s: any) => s.of.slice(0, 12), SPEC.contractAddress, SPEC.compiledContract)(typed);
const ID = `account-${h(TYPED.normalize('NFC')).slice(0, 12)}`, act = (row: string) => ACTS.find((a) => a.row === row)!;
/** One account, whatever the keyboard. */
const one = async (p: Page) => assert.deepEqual((await rawVault(p.s.vault).list()).entries.map((e: any) => e.privateStateId).filter((x: string) => x.startsWith('account-')), [ID], 'the other form is another account');
const typed = (row: string): Act => ({ ...act(row), id: ID, prep: async (w, p) => { const j = await enter(p, typedOn(w, p)); assert.ok(j.ok, j.advice?.text); p.c = j.contract; await one(p); }, kept: async (w, p) => { await stateKept(w, p, ID); await one(p); } });
const landed = (w: World, what: RegExp) => w.all().filter((id) => what.test(w.made.get(id) ?? '') && w.io.read().landed[id] !== undefined).length;
export const TYPED_ACTS: Record<string, Act> = {
  call: typed('call'), batch: typed('batch'), steps: typed('steps'),
  // the text itself as an argument
  plain: { ...act('plain'), press: async (w, p) => p.plain!.callTx.reveal(typedOn(w, p)), labels: () => ['the one'], count: (w) => [landed(w, /^plain reveal/)] },
  // the text itself in the argument and in the first state
  deploy: { ...act('deploy'), press: (w, p) => { const x = typedOn(w, p); return p.s.deploy({ ...DEPLOY, privateStateId: 'owner1', initialPrivateState: { count: 41, x }, args: [x] } as any); } },
  // I660: the text itself as the name of the payment
  pay: { ...act('pay'), press: (w, p, n = 1) => pay(p.s, `${typedOn(w, p)} ${n}`, [{ kind: 'unshielded', type: '0'.repeat(64), value: BigInt(n), recipient: `mn_addr_undeployed1bob${n}` }]) },
  // I660: a key of the app's own, made of the text. The app makes one form of it first, as START-DETAILS says of bytes that are made of what was typed
  key: { ...act('key'), press: (w, p, n = 1) => p.s.replaceAuthority({ contractAddress: n === 1 ? SPEC.contractAddress : OTHER, compiledContract: SPEC.compiledContract, signingKey: { tag: 'schnorr', value: h(`${typedOn(w, p).normalize('NFC')}${n}`) } } as any) },
};
/** I660: the account and the argument are both typed; what the person does with the request that was struck is the row. */
const TEXT: Act = { ...typed('call'), press: async (w, p) => (p.c as any).callTx.reveal(typedOn(w, p)), labels: () => ['the one'], count: (w) => [landed(w, /^reveal\(/)] };
/** Struck in each of the three places, on worlds of their own; opened again by the other keyboard; then f. */
const struck = (f: (y: X) => Promise<void>, mine = one) => async (x: X) => { for (const at of ['before', 'after', 'landed'] as const) { const y = new X(x.a, x.cell); y.say = x.cell.also; try { await y.start(); await y.cut(at); await y.again(); await f(y); assert.equal(y.sum(), 1); assert.ok(y.w.pages.length > 1); await mine(y.p); x.w.hits += y.w.hits; } finally { y.w.stop(); } } };
/** Pressed again whatever was told: the key made of the other form is the same one, and it is not replaced a second time. */
export const typedKey = struck(async (y) => { const r = await y.press(); assert.ok(r.ok || r.status === 'already-done' || r.sendAgain, codeOf(r)); if (y.sum() === 0) await y.press(); await y.end(); }, async () => {});
export const typedRecover = struck(async (y) => { const rows = await y.p.s.recover(); for (const r of rows) sentence(r.advice); y.say(`(${rows.map((r) => r.advice.code).join() || 'nothing'})`); await y.follow(); });
export const typedResult = struck(async (y) => { const r = await y.press(), got = [...y.values, ...[...y.p.s.recovered, r.earlier ?? {}].map((q: any) => q.result)].filter((v) => v !== undefined); assert.ok(got.length, 'landed, and nobody can read what it returned'); assert.equal(String(got[0]).normalize('NFC'), `reveal(${TYPED.normalize('NFC')})`); y.say('(the value is there)'); });
/** Stopped at the window; opened again, typed in the other form and pressed: it goes once, also when the old answer comes after all. And both forms in one page. */
export const typedCancel = async (x: X) => {
  for (const reopened of [true, false]) {
    const y = new X(x.a, x.cell); y.say = x.cell.also; y.w.stallMs = 20; try {
      await y.start(); let answer!: () => void; y.f.window = y.w.counted('asked, no answer yet', new Promise<void>((r) => { answer = r; })); const p = y.press(); await y.cancel(); const r = await p; assert.ok(!r.ok && r.sendAgain, codeOf(r)); assert.equal(y.w.all().length, 0); y.calm();
      if (reopened) { await y.again(); await y.follow(); } else { const q = await (y.p.c as any).callTx.reveal(TYPED.normalize('NFD')); assert.ok(q.ok, codeOf(q)); y.w.hit('both in one page'); }
      answer(); await wait(30); await y.end(); await one(y.p); x.w.hits += y.w.hits;
    } finally { y.w.stop(); }
  }
};
/** Handed over, the page dies, it lands; opened again, typed in the other form, pressed again. */
export const typedRun = async (x: X) => { await x.start(); await x.cut('after'); await x.again(); await x.follow(); assert.ok(x.w.pages.length > 1); };
/** The app's own export of the store, with a password that somebody typed: opened on another device by the other form, both ways. */
export const typedBackup = async (x: X) => {
  await x.start(); assert.ok((await x.press()).ok); await wait(30);
  for (const [a, b] of [FORMS, [...FORMS].reverse()]) {
    const at = (p: Page) => p.s.providers.privateStateProvider.forContract(SPEC.contractAddress), file = await at(x.p).exportPrivateStates({ password: TYPED.normalize(a) }); const d = await x.w.page(new PayDevice(x.w.bank)), to = at(d);
    const r = await to.importPrivateStates(file, { password: TYPED.normalize(b) }); x.w.hit(`${a}, then ${b}`); assert.equal(r.imported, 1); x.say(`(${a}, typed as ${b}: imported)`); assert.equal((await to.get(SPEC.privateStateId)).votes, 1); d.s.stop();
  }
};
/** A person who takes part for the first time, and whose page dies before any one of its writes: the other keyboard comes back to the same account, and there is one. */
export const typedFirst = async (x: X) => {
  let died = 0; for (let k = 0; k < 40; k++) {
    const y = new X(x.a, x.cell), { w } = y; let p = await w.page(); const { life } = p.d; life.at = life.steps.length + k; let done = false; void enter(p, typedOn(w, p)).catch(() => {}).finally(() => { done = true; }); await until('it is over', () => life.dead || done); const dead = life.dead; if (dead) died++;
    p = await w.again(p); const j = await enter(p, typedOn(w, p)); assert.ok(j.ok, j.advice?.text); await one(p); await w.p.ready(p.s); const r = await j.contract.callTx.reveal(1n); assert.ok(r.ok, `cut at ${k}: ${r.advice?.code}`); await stateKept(w, p, ID); w.stop(); if (!dead) break;
  }
  assert.ok(died > 1, `died ${died}`); x.w.hits += died; x.say('(one account)');
};
const job = (row: string, a: Act, run: (x: X) => Promise<void>): Job => ({ row, col: 'a-nfc', run: async (cell: Cell) => { const x = new X(a, cell); cell.world = x.w; try { await run(x); } finally { x.w.stop(); } } });
/** Of the browser alone: on Node the program gives a password of its own (test/situations.node.unit.ts). */
export const TYPED_JOBS: Job[] = Object.entries(TYPED_ACTS).map(([row, a]) => job(row, a, row === 'key' ? typedKey : typedRun)), TYPED_MORE: Job[] = [job('backup', ACTS[0], typedBackup), job('first', ACTS[0], typedFirst), job('recover', TEXT, typedRecover), job('result', TEXT, typedResult), job('cancel', TEXT, typedCancel)];
