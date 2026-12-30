// The Node start path for a program that makes one call and ends, and one whose backup share is away when it starts (I555, I556).
//   node test/node-calls.unit.ts [part of a name]
import './virtual-level.ts';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import { newRecoveryCode, type StartSession } from '../start/node.ts';
import { SPEC, envelopes, handed, openNode } from './node.fixture.ts';
import { said } from './backup-first.fixture.ts';
import { tempDir } from './tmp.ts';

const only = process.argv[2], ok = (m: string) => console.log(`ok ${m}`), recoveryCode = await newRecoveryCode();
const place = () => { const at = tempDir('cg-node-'); return { world: path.join(at, 'world'), dir: path.join(at, 'data'), backupDir: path.join(at, 'backup') }; };
const first = async (s: StartSession) => { const j = await s.joinAsNew(SPEC, { votes: 0 }); assert.ok(j.ok, `${(j as any).advice?.code} ${(j as any).error}`); return j.contract; };
const again = async (s: StartSession) => { const j = await s.join(SPEC); assert.ok(j.ok, `${(j as any).advice?.code} ${(j as any).error}`); return j.contract; };
const calls = async (call: () => Promise<any>, between: (n: number) => unknown = () => {}) => { for (let n = 1; ; n++) { const r = await call(); if (r.ok || !r.sendAgain || r.advice.first) return { n, r, first: r.advice?.first }; assert.ok(n < 12, `it calls for ever: ${said(r)}: ${r.advice.text}`); await between(n); await wait(20); } };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms)), clear = (at: string) => { for (const f of readdirSync(at)) rmSync(path.join(at, f), { recursive: true }); };

if (!only || 'I555'.includes(only)) { // I555: every sentence that says "call it" and "call it again" to a program that makes one call and ends: what it was told in the process before counts
  const runs = (w: { world: string; dir: string }, o: object) => async <R>(g: (y: StartSession) => Promise<R>): Promise<R> => { const s = await openNode(w, { recoveryCode, ...o }); try { return await g(s); } finally { await s.close(); } };
  const vote = async (y: StartSession) => said(await (await again(y)).callTx.vote()), told = (r: any) => `${r.ok} ${r.advice.code}`, two = async () => { const { backupDir, ...w } = place(), a = runs(w, { backupDir }), b = runs({ world: w.world, dir: `${w.dir}-b` }, { backupDir }); assert.equal(await a(async (y) => said(await (await first(y)).callTx.vote())), 'ok'); return { w, backupDir, a, b }; };
  for (const by of ['takeOver', 'setUpBackup'] as const) { const { w, backupDir, a, b } = await two(); assert.ok((await b((y) => y.takeOver())).ok); assert.equal(await b(vote), 'ok'); assert.equal(await a(vote), 'not-sent changed-elsewhere again'); clear(backupDir); const n = handed(w.world).length;
    for (let i = 0; i < (by === 'takeOver' ? 2 : 1); i++) { const no = await a((y) => y[by]()); assert.equal(told(no), 'false changed-elsewhere'); assert.match(no.advice.text, /call cg\.setUpBackup\(\)/); } assert.equal(await a(vote), 'not-sent changed-elsewhere again'); assert.equal(handed(w.world).length, n);
    const r = await a((y) => y.setUpBackup()); assert.ok(r.ok, `${by}: ${r.advice.text}`); assert.equal(await a(vote), 'ok');
    assert.ok((await b((y) => y.takeOver())).ok); assert.equal(await b(vote), 'ok'); assert.equal(await a(vote), 'not-sent changed-elsewhere again'); clear(backupDir); assert.equal(told(await a((y) => y.setUpBackup())), 'false changed-elsewhere', 'another time is told anew'); }
  { const { a, b } = await two(); for (const x of [b, a]) { assert.ok((await x((y) => y.takeOver())).ok); assert.equal(await x(vote), 'ok'); } await a((y) => y.stopKeepingBackup()); const no = await b((y) => y.takeOver()); assert.equal(told(no), 'false backup-older'); assert.match(no.advice.text, /call cg\.takeOver\(\)/); const r = await b((y) => y.takeOver()); assert.ok(r.ok, `left behind: ${r.advice.text}`); }
  for (const by of ['takeOver', 'setUpBackup'] as const) { const { a, b } = await two(); assert.ok((await b((y) => y.takeOver())).ok); assert.equal(await b(vote), 'ok'); assert.equal(await a(vote), 'not-sent changed-elsewhere again'); await a(async (y) => { await y.continueWithout(); await y.continueWithout(); }); for (let i = 0; i < 2; i++) assert.equal(await a(vote), 'ok');
    const no = await a((y) => y[by]()); assert.equal(told(no), 'false backup-parted'); const r = await a((y) => y[by]()); assert.ok(r.ok, `parted, ${by}: ${r.advice.text}`); assert.equal(await a(vote), 'ok'); }
  ok('I555 one call in each process: the way that each sentence names is open in the next one (another machine whose backup is gone, one that left, data that went apart)'); }

if (!only || 'I556'.includes(only)) { // I556: the folder that holds backupDir is not there: the program starts and says so, nothing goes and no folder is made in its place; it goes on when the share is back. At the first start, and later
  const w = place(), at = path.join(path.dirname(w.backupDir), 'share'), backupDir = path.join(at, 'backup'), heard: string[] = [], note = (e: any) => { if (e.code === 'CALL_GUARD_BACKUP') heard.push(e.message); }; process.on('warning', note);
  for (const which of ['first', 'later'] as const) { heard.length = 0; const s = await openNode({ world: w.world, dir: w.dir }, { backupDir, recoveryCode }); await wait(5); assert.ok(heard.some((x) => /cannot be used now, and no folder was made/.test(x) && x.includes(backupDir)), heard.join()); const { vote } = (await (which === 'first' ? first : again)(s)).callTx, n = handed(w.world).length;
    for (let i = 0; i < 2; i++) assert.equal(said(await vote()), 'not-sent backup-first again'); assert.equal(handed(w.world).length, n, 'sent without a backup'); assert.ok(!existsSync(at), 'a folder was made where the share belongs');
    if (which === 'later') renameSync(`${at}-away`, at); else mkdirSync(at); const x = await calls(() => vote(), () => wait(100)); assert.ok(x.r.ok, x.r.advice?.text); assert.equal(envelopes(backupDir).length, 1); assert.equal(heard.some((y) => /was not there, so it was made now/.test(y)), which === 'first'); await s.close(); renameSync(at, `${at}-away`); }
  // the empty place of a share that is not mounted: the folder is made in it, as for an emptied one (I297), and that is said
  mkdirSync(at); heard.length = 0; const s = await openNode({ world: w.world, dir: w.dir }, { backupDir, recoveryCode }); await wait(5); assert.ok(heard.some((x) => /was not there, so it was made now/.test(x)), heard.join()); await s.close(); process.off('warning', note);
  ok('I556 the folder that holds backupDir is not there: started with a warning, nothing sent, nothing made; it goes on when it is back'); }
