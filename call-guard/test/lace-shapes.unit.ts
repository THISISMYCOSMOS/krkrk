// The errors of the real Lace 2.5.3, word for word (test/lace/real/shapes.json, measured on a devnet), given to the functions that read a wallet's error.
//   node test/lace-shapes.unit.ts            what is read right must stay so; what is not read right yet is printed, never expected
//   node test/lace-shapes.unit.ts --strict   the same, and red for each of those: the repro of docs/fixes/y-real.md 2, 3 and 4
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { codeOfCause } from '../start/advice.ts';
import { walletSaid } from '../start/wallet.ts';

const { shapes } = JSON.parse(fs.readFileSync(new URL('./lace/real/shapes.json', import.meta.url), 'utf8')) as { shapes: any[] };
/** The error as the page got it: an Error (or a plain object) with the same own fields and causes. */
export const errorOf = (x: any): any => { const { error, cause, ...own } = x, e: any = error === true ? new Error(own.message) : { ...(error === undefined ? {} : { error }) }; Object.assign(e, own); if (cause) e.cause = errorOf(cause); return e; };
const read = (s: any) => { const e = errorOf(s.throws); return walletSaid(e) ?? codeOfCause(e) ?? 'nothing'; };
const thrown = shapes.filter((s) => s.throws), of = (scene: RegExp, method: RegExp) => { const a = thrown.filter((s) => scene.test(s.scene) && method.test(s.method)); assert.ok(a.length, `${scene} ${method}`); return a; };
const right: [string, RegExp, RegExp, string][] = [
  ['the person says no, or closes the window', /^refused$/, /balance/, 'no'],
  ['Lace is locked (also after the browser stopped its worker)', /^worker-restarted$/, /./, 'locked'],
  ['the site was taken off the list in Lace', /^site removed$/, /./, 'not-allowed'],
];
for (const [what, scene, method, want] of right) { const a = of(scene, method); for (const s of a) assert.equal(read(s), want, `${what}: ${s.method}`); console.log(`ok ${what}: ${a.reduce((n, s) => n + s.times, 0)} answers of Lace read as "${want}"`); }
const gaps: [string, RegExp, RegExp, (r: string) => boolean][] = [
  ['no DUST, or all of it booked: should be not-enough-funds', /^(no|booked)-dust$/, /balance/, (r) => r === 'not-enough-funds'],
  ['Lace is open again but this page has to connect once more ("No account is connected for this dApp")', /^worker-restarted, unlocked$/, /balance|submit|Addresses/, (r) => r !== 'nothing'],
  ['the node refused the transaction (Lace drops the number; "Transaction submission failed" is left)', /^submit, one byte changed$/, /submit/, (r) => r !== 'nothing'],
];
let open = 0;
for (const [what, scene, method, good] of gaps) { const a = of(scene, method), bad = a.filter((s) => !good(read(s))); if (bad.length) open++; console.log(`${bad.length ? 'GAP' : 'ok'} ${what}: read as ${[...new Set(a.map(read))].map((r) => `"${r}"`).join(', ')}`); }
if (process.argv.includes('--strict')) assert.equal(open, 0, `${open} answers of the real Lace are not understood`);
