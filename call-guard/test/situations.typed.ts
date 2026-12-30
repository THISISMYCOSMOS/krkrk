// For test/situations*.unit.ts, the browser path (I613): the cells a-nfc of what a person types there. The start path has no password of its own, but the page's recipe `typed-account` has a person type one, and an app
// can make an argument or a first state of what was typed. The person types it on the first page as one keyboard gives it, and on the next page as another one does.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { ACTS, DEPLOY, PayDevice, SPEC, rawVault, until, stateKept, wait, type Act, type Page, type World } from './situations.fixture.ts';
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
export const TYPED_JOBS: Job[] = Object.entries(TYPED_ACTS).map(([row, a]) => job(row, a, typedRun)), TYPED_MORE: Job[] = [job('backup', ACTS[0], typedBackup), job('first', ACTS[0], typedFirst)];
