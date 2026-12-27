// The errors of the real Lace 2.5.3, word for word (test/lace/real/shapes.json, measured on a devnet), given to the functions that read a wallet's error.
//   node test/lace-shapes.unit.ts    red for every answer that is not read right (--strict, which was a choice until 2026-12-26, is what it always does now)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { isNodeRejection } from '../src/browser.ts';
import { codeOfCause } from '../start/advice.ts';
import { nameOfError } from '../start/sdk-errors.ts';
import { walletSaid } from '../start/wallet.ts';

const { shapes } = JSON.parse(fs.readFileSync(new URL('./lace/real/shapes.json', import.meta.url), 'utf8')) as { shapes: any[] };
/** The error as the page got it: an Error (or a plain object) with the same own fields and causes. */
export const errorOf = (x: any): any => { const { error, cause, ...own } = x, e: any = error === true ? new Error(own.message) : { ...(error === undefined ? {} : { error }) }; Object.assign(e, own); if (cause) e.cause = errorOf(cause); return e; };
const read = (s: any) => { const e = errorOf(s.throws); return walletSaid(e) ?? codeOfCause(e) ?? 'nothing'; };
const thrown = shapes.filter((s) => s.throws), of = (scene: RegExp, method: RegExp) => { const a = thrown.filter((s) => scene.test(s.scene) && method.test(s.method)); assert.ok(a.length, `${scene} ${method}`); return a; };
const right: [string, RegExp, RegExp, string][] = [
  ['the person says no, or closes the window', /^refused$/, /balance/, 'no'],
  ['Lace is locked (also after the browser stopped its worker)', /^worker-restarted$/, /./, 'locked'],
  ['the site was taken off the list in Lace: connecting again is what helps', /^site removed$/, /./, 'removed'],
  ['no DUST, or all of it booked', /^(no|booked)-dust$/, /balance/, 'not-enough-funds'],
  ['Lace is open again and has forgotten this page', /^worker-restarted, unlocked$/, /balance|submit|Addresses/, 'lost'],
  // a connection that broke reads the same: nothing may follow from the words. The node itself is asked (I253, test/lace-late.unit.ts)
  ['the node refused the transaction, and Lace dropped its number: no refusal by these words', /^submit, one byte changed$/, /submit/, 'nothing'],
];
for (const [what, scene, method, want] of right) { const a = of(scene, method); for (const s of a) { assert.equal(read(s), want, `${what}: ${s.method}`); assert.equal(isNodeRejection(errorOf(s.throws)), false, `${what}: taken for the node's refusal`); } console.log(`ok ${what}: ${a.reduce((n, s) => n + s.times, 0)} answers of Lace read as "${want}"`); }
{ // I251: an error inside is read only where effect's own tag says that it is one
  const inner = { _tag: 'Wallet.InsufficientFunds', message: 'Insufficient Funds: could not balance dust' }, as = (x: object) => codeOfCause(Object.assign(new Error('x'), x));
  assert.equal(as({ cause: { _tag: 'Fail', error: inner } }), 'not-enough-funds'); assert.equal(as({ cause: { _tag: 'Sequential', left: { _tag: 'Empty' }, right: { _tag: 'Die', defect: inner } } }), 'not-enough-funds'); assert.equal(as({ cause: { _tag: 'Fail', failure: inner } }), 'not-enough-funds');
  assert.equal(as({ error: inner }), undefined); assert.equal(as({ cause: { error: inner, left: inner, defect: inner } }), undefined);
  const round: any = new Error('x'); round.cause = { _tag: 'Fail', error: round }; assert.equal(codeOfCause(round), undefined); assert.equal(nameOfError(errorOf(of(/^no-dust$/, /balance/)[0].throws)), 'InsufficientFunds');
  console.log('ok nested errors are followed under their tags, and nowhere else');
}
