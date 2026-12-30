// The Node start path (start/node.ts, I222-I225) in one process: what it does by default, what it refuses, and who "the person" is.
//   node test/node.unit.ts
import './virtual-level.ts';
import assert from 'node:assert/strict';
import fs, { renameSync, existsSync, mkdirSync, cpSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { StartError, newRecoveryCode, folderStore, terminalScreen, type StartSession } from '../start/node.ts';
import { PW, edit, fakeProviders } from './start.fixture.ts';
import { SPEC, dirWorld, envelopes, handed, openNode } from './node.fixture.ts';
import { block } from './deploy.fixture.ts';
import { said } from './backup-first.fixture.ts';
import { tempDir } from './tmp.ts';

const tmp = () => tempDir('cg-node-'), ok = (m: string) => console.log(`ok ${m}`);
const place = () => { const at = tmp(); return { world: path.join(at, 'world'), dir: path.join(at, 'data'), backupDir: path.join(at, 'backup') }; };
const refused = async (p: Promise<unknown>, code: string, text: RegExp) => { await assert.rejects(p, (e: any) => { assert.ok(e instanceof StartError, String(e)); assert.equal(e.advice.code, code); assert.match(e.advice.text, text); return true; }); };
const first = async (s: StartSession) => { const j = await s.joinAsNew(SPEC, { votes: 0 }); assert.ok(j.ok, `${(j as any).advice?.code} ${(j as any).error}`); return j.contract; };
const again = async (s: StartSession) => { const j = await s.join(SPEC); assert.ok(j.ok, `${(j as any).advice?.code} ${(j as any).error}`); return j.contract; };
const votes = async (s: StartSession) => (await s.vault.forContract(SPEC.contractAddress).get('voter') as any)?.votes;

{ // the whole of it, without a screen
  const { backupDir, ...w } = place(), code = await newRecoveryCode();
  let s = await openNode(w, { backupDir, recoveryCode: code }); assert.equal(said(await (await first(s)).callTx.vote()), 'ok'); assert.equal(said(await (await again(s)).callTx.vote()), 'ok'); await s.close();
  assert.equal(envelopes(backupDir).length, 1, 'one envelope'); assert.equal(handed(w.world).length, 2);
  s = await openNode(w, { backupDir, recoveryCode: code }); assert.equal(await votes(s), 2, 'after a restart'); assert.deepEqual(s.recovered, []); await s.close();
  { const { backupDir: at, ...x } = place(); let t = await openNode(x, { backupDir: at, recoveryCode: code }); assert.equal(said(await (await first(t)).callTx.vote()), 'ok'); await t.close(); for (const f of readdirSync(at)) rmSync(path.join(at, f)); t = await openNode(x, { backupDir: at, recoveryCode: code }); assert.equal(said(await (await again(t)).callTx.vote()), 'ok', 'its envelope was taken away: nobody else writes there, so it is written again'); await t.close(); assert.equal(envelopes(at).length, 1); }
  const other = { ...w, dir: path.join(path.dirname(w.dir), 'data-2') };
  s = await openNode(other, { backupDir, recoveryCode: code }); assert.equal(await votes(s), 2, 'a new machine with the same secret goes on from the backup'); assert.equal(said(await (await again(s)).callTx.vote()), 'ok'); await s.close();
  s = await openNode(w, { backupDir, recoveryCode: code }); for (let i = 0; i < 4; i++) { const r = await (await again(s)).callTx.vote(); assert.equal(said(r), 'not-sent changed-elsewhere again', 'the old machine does not take over by itself, however often it is asked'); } assert.equal(handed(w.world).length, 3);
  assert.ok((await s.takeOver()).ok); assert.equal(said(await (await again(s)).callTx.vote()), 'ok', 'only when somebody says so'); assert.equal(await votes(s), 4); await s.close();
  ok('I225 with recoveryCode: the first request goes with nobody at a screen; after a restart it is all there; a new machine with the same secret goes on; the old one stops');
}

{ // I297, I298: a program that follows START-NODE ("Code that tries again") ends by itself, sends nothing meanwhile, and the sentence it logs names the way out in Node, which is one
  const calls = async (call: () => Promise<any>, between: (n: number) => unknown = () => {}) => { for (let n = 1; ; n++) { const r = await call(); if (r.ok || !r.sendAgain || r.advice.first) return { n, r, first: r.advice?.first }; assert.ok(n < 12, `it calls for ever: ${said(r)}: ${r.advice.text}`); await between(n); await wait(20); } };
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms)), clear = (at: string) => { for (const f of readdirSync(at)) rmSync(path.join(at, f), { recursive: true }); };
  const shelf = () => { const m = new Map<string, { text: string; version: string }>(), at = { up: true, m }; let n = 0; const there = () => { if (!at.up) throw new Error('503'); };
    return { at, store: { get: async (id: string) => { there(); return m.get(id) ?? null; }, put: async (id: string, text: string, o: { ifVersion?: string | null } = {}) => { there(); if (o.ifVersion !== undefined && (m.get(id)?.version ?? null) !== o.ifVersion) return { ok: false as const, conflict: true as const }; m.set(id, { text, version: `${++n}` }); return { ok: true as const, version: `${n}` }; } } }; };
  const recoveryCode = await newRecoveryCode();
  { // the folder: emptied, replaced, emptied between two runs, another one: written to again by itself. Not there at all: only until it is
    const { backupDir, ...w } = place(); let s = await openNode(w, { backupDir, recoveryCode }), vote = (await first(s)).callTx.vote; assert.ok((await vote()).ok);
    for (const away of [() => clear(backupDir), () => { rmSync(backupDir, { recursive: true }); mkdirSync(backupDir); }]) { away(); const x = await calls(() => vote()); assert.deepEqual([x.n, x.r.ok], [1, true], x.r.advice?.text); assert.equal(envelopes(backupDir).length, 1); }
    rmSync(backupDir, { recursive: true }); const gone = handed(w.world).length, x = await calls(() => vote(), (n) => { assert.equal(handed(w.world).length, gone); if (n === 3) mkdirSync(backupDir); }); assert.deepEqual([x.n, x.r.ok], [4, true], x.r.advice?.text);
    rmSync(backupDir, { recursive: true }); const off = await vote(); assert.ok(!off.ok); if (!off.ok) assert.match(off.advice.text, /backupDir or backupStore.*cg\.continueWithout\(\)/); mkdirSync(backupDir); await s.close(); clear(backupDir);
    for (const at of [backupDir, `${backupDir}-2`]) { s = await openNode(w, { backupDir: at, recoveryCode }); vote = (await again(s)).callTx.vote; const y = await calls(() => vote()); assert.deepEqual([y.n, y.r.ok], [1, true], y.r.advice?.text); await s.close(); assert.equal(envelopes(at).length, 1); }
    // another machine went on
    const other = await openNode({ ...w, dir: `${w.dir}-2` }, { backupDir: `${backupDir}-2`, recoveryCode }); assert.ok((await (await again(other)).callTx.vote()).ok); await other.close();
    s = await openNode(w, { backupDir: `${backupDir}-2`, recoveryCode }); vote = (await again(s)).callTx.vote; const sent = handed(w.world).length;
    for (let i = 0; i < 3; i++) { const y = await calls(() => vote()); assert.deepEqual([y.n, said(y.r), y.first], [1, 'not-sent changed-elsewhere again', 'takeOver']); assert.match(y.r.advice.text, /call cg\.takeOver\(\) once/); } assert.equal(handed(w.world).length, sent, 'and nothing was sent');
    assert.ok((await s.takeOver()).ok); assert.ok((await (await again(s)).callTx.vote()).ok); await s.close(); }
  { // a store that was emptied: it may be that another machine went on, so somebody says so. One call, two in a process that has not told of it yet
    const { backupDir: _, ...w } = place(), { at, store } = shelf(); let s = await openNode(w, { backupStore: store, recoveryCode }), vote = (await first(s)).callTx.vote; assert.ok((await vote()).ok);
    for (const fresh of [false, true]) { at.m.clear(); if (fresh) { await s.close(); s = await openNode(w, { backupStore: store, recoveryCode }); vote = (await again(s)).callTx.vote; }
      const sent = handed(w.world).length; if (!fresh) for (let i = 0; i < 3; i++) { const x = await calls(() => vote()); assert.deepEqual([x.n, said(x.r), x.first], [1, 'not-sent backup-first again', 'backup']); assert.match(x.r.advice.text, /call cg\.setUpBackup\(\).*call it once more/); }
      let b = await s.setUpBackup(); if (fresh) { assert.ok(!b.ok); assert.match(b.advice.text, /call it once more/); b = await s.setUpBackup(); } assert.ok(b.ok && b.confirmed, `${fresh}: ${b.advice.text}`); assert.equal(at.m.size, 1); assert.equal(handed(w.world).length, sent); const x = await calls(() => vote()); assert.ok(x.r.ok); }
    // a script that does one thing and ends: what it was told, by a request or by the function itself, counts at its next start; a store emptied once more is told of once more
    for (const tells of ['request', 'function', 'function'] as const) { at.m.clear(); const run = async <R>(f: (y: StartSession) => Promise<R>): Promise<R> => { await s.close(); s = await openNode(w, { backupStore: store, recoveryCode }); return f(s); };
      if (tells === 'request') assert.equal(said(await run(async (y) => (await again(y)).callTx.vote())), 'not-sent backup-first again'); else { const no = await run((y) => y.setUpBackup()); assert.ok(!no.ok); }
      const b = await run((y) => y.setUpBackup()); assert.ok(b.ok, `told by the ${tells}, one call in each process: ${b.advice.text}`); assert.ok((await run(async (y) => (await again(y)).callTx.vote())).ok); }
    await s.close(); }
  { // a machine that goes on from a file made by hand asks once whether the request was made after it (I273): also where each request is a process
    const { backupDir, ...w } = place(); let s = await openNode(w, { backupDir, recoveryCode }); assert.ok((await (await first(s)).callTx.vote()).ok); const f = await s.makeBackup(); assert.ok(f.ok); await s.close();
    const other = { world: w.world, dir: `${w.dir}-3` }, run = async <R>(g: (y: StartSession) => Promise<R>): Promise<R> => { s = await openNode(other, { backupDir: `${backupDir}-3`, recoveryCode }); try { return await g(s); } finally { await s.close(); } };
    const press = () => run(async (y) => said(await (await again(y)).callTx.vote())); assert.ok((await run((y) => y.restoreBackup((f as { file: string }).file, recoveryCode))).ok);
    assert.deepEqual([await press(), await press(), await press()], ['not-sent backup-gap', 'ok', 'ok']);
    // the folder itself, copied to another machine: its file is byte for byte what the machine wrote, so nobody asks (docs/START-NODE.md, "새 기계"; LIMITS 32)
    cpSync(`${backupDir}-3`, `${backupDir}-4`, { recursive: true }); s = await openNode({ world: w.world, dir: `${w.dir}-4` }, { backupDir: `${backupDir}-4`, recoveryCode }); assert.equal(said(await (await again(s)).callTx.vote()), 'ok'); await s.close(); }
  { // I555: every sentence that says "call it" and "call it again" to a program that makes one call and ends: what it was told in the process before counts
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
  { // I556: the folder that holds backupDir is not there: the program starts and says so, nothing goes and no folder is made in its place; it goes on when the share is back. At the first start, and later
    const w = place(), at = path.join(path.dirname(w.backupDir), 'share'), backupDir = path.join(at, 'backup'), heard: string[] = [], note = (e: any) => { if (e.code === 'CALL_GUARD_BACKUP') heard.push(e.message); }; process.on('warning', note);
    for (const which of ['first', 'later'] as const) { heard.length = 0; const s = await openNode({ world: w.world, dir: w.dir }, { backupDir, recoveryCode }); await wait(5); assert.ok(heard.some((x) => /cannot be used now, and no folder was made/.test(x) && x.includes(backupDir)), heard.join()); const { vote } = (await (which === 'first' ? first : again)(s)).callTx, n = handed(w.world).length;
      for (let i = 0; i < 2; i++) assert.equal(said(await vote()), 'not-sent backup-first again'); assert.equal(handed(w.world).length, n, 'sent without a backup'); assert.ok(!existsSync(at), 'a folder was made where the share belongs');
      if (which === 'later') renameSync(`${at}-away`, at); else mkdirSync(at); const x = await calls(() => vote(), () => wait(100)); assert.ok(x.r.ok, x.r.advice?.text); assert.equal(envelopes(backupDir).length, 1); assert.equal(heard.some((y) => /was not there, so it was made now/.test(y)), which === 'first'); await s.close(); renameSync(at, `${at}-away`); }
    // the empty place of a share that is not mounted: the folder is made in it, as for an emptied one (I297), and that is said
    mkdirSync(at); heard.length = 0; const s = await openNode({ world: w.world, dir: w.dir }, { backupDir, recoveryCode }); await wait(5); assert.ok(heard.some((x) => /was not there, so it was made now/.test(x)), heard.join()); await s.close(); process.off('warning', note);
    ok('I556 the folder that holds backupDir is not there: started with a warning, nothing sent, nothing made; it goes on when it is back'); }
  { // the place was away when the app started for the first time: got ready by itself, or by the one function, which is enough in Node
    for (const by of ['itself', 'setUpBackup']) { const { backupDir: _, ...w } = place(), { at, store } = shelf(); at.up = false; const s = await openNode(w, { backupStore: store, recoveryCode }), vote = (await first(s)).callTx.vote, no = await vote();
      assert.ok(!no.ok); if (!no.ok) { assert.deepEqual([said(no), no.advice.first], ['not-sent backup-first again', undefined]); assert.match(no.advice.text, /in a little while.*cg\.setUpBackup\(\)/); } assert.equal((await s.setUpBackup()).advice.code, 'backup-store-unreachable'); at.up = true;
      if (by === 'itself') { const x = await calls(() => vote(), () => wait(100)); assert.ok(x.r.ok); } else { const b = await s.setUpBackup(); assert.ok(b.ok && b.confirmed, `the code of the secret confirms itself: ${b.advice.text}`); const r = await vote(); assert.ok(r.ok); } await s.close(); } }
  ok('I297, I298 a program that tries again as START-NODE says: an emptied, replaced or other backupDir is written to by itself, one that is away only until it is back; another machine, an emptied store: it stops at once, nothing goes, and the function in the sentence is the way out');
}

{ // a dir that cannot be used says so at the start, not at the first request
  const { backupDir, ...w } = place(), recoveryCode = await newRecoveryCode(), real = fs.linkSync;
  (fs as any).linkSync = () => { throw Object.assign(new Error('EPERM: operation not permitted, link'), { code: 'EPERM', syscall: 'link' }); }; syncBuiltinESMExports();
  try { await refused(openNode(w, { backupDir, recoveryCode }), 'app-config', /hard links.*Nothing was sent/); } finally { (fs as any).linkSync = real; syncBuiltinESMExports(); }
  const file = path.join(tmp(), 'file'); writeFileSync(file, ''); await refused(openNode({ ...w, dir: file }, { backupDir, recoveryCode }), 'app-config', /cannot be written.*Nothing was sent/);
  const s = await openNode(w, { backupDir, recoveryCode }); assert.deepEqual(readdirSync(path.join(w.dir, 'node-dapp-call-guard@undeployed')).filter((f) => f.startsWith('.')), []); await s.close();
  ok('I225 a dir on a disk without hard links, or that cannot be written to: a sentence with what to do, before anything');
}

{ // what it refuses, and says what to do; nothing is made by then but the folder
  const { backupDir, ...w } = place(), code = await newRecoveryCode();
  await refused(openNode(w, {}), 'app-config', /backupDir/); await refused(openNode(w, { backupDir }), 'app-config', /npx call-guard code/);
  await refused(openNode(w, { backupDir, recoveryCode: `${code.slice(0, -1)}${code.at(-1) === 'A' ? 'B' : 'A'}` }), 'app-config', /not a recovery code/); await refused(openNode(w, { backupDir, recoveryCode: code, password: 'short' }), 'app-config', /16 characters/);
  await assert.rejects(openNode(w, { backupDir: path.join(w.dir, 'backup'), recoveryCode: code }), /inside dir/); writeFileSync(`${w.dir}-file`, ''); await assert.rejects(openNode(w, { backupDir: path.join(`${w.dir}-file`, 'backup'), recoveryCode: code }), /cannot be a folder/); await assert.rejects(openNode(w, { backupDir: path.join(w.dir, 'not', 'there', 'backup'), recoveryCode: code }), /inside dir/);
  await assert.rejects(openNode(w, { backupDir, backupStore: folderStore(backupDir), recoveryCode: code }), /not both/); await assert.rejects(openNode({ ...w, dir: '' }, { backupDir }), /dir .* is required/); await assert.rejects(openNode(w, { name: '../up', backupDir }), /name must be/);
  const s = await openNode(w, { backupDir, recoveryCode: async () => code.toLowerCase() }); assert.equal(said(await (await first(s)).callTx.vote()), 'ok'); await s.close();
  await refused(openNode(w, { backupDir, recoveryCode: await newRecoveryCode() }), 'backup-code-wrong', /started with/); await refused(openNode(w, { backupDir, recoveryCode: code, password: 'Another-Pass-2026!x' }), 'device-secret-changed', /another password/);
  const t = await openNode(w, { backupDir }); assert.equal(said(await (await again(t)).callTx.vote()), 'ok', 'a folder that has its code needs none at the start'); await t.close();
  ok('I225 no place, no code, a weak or another password, another code, a backup folder inside the data or under a file: each refused at the start with what to do');
}

{ // on the same disk: it goes, and the operator is told at every start
  const { backupDir, ...w } = place(), code = await newRecoveryCode(), warned: string[] = [], note = (e: any) => { if (e.code === 'CALL_GUARD_SAME_DISK') warned.push(e.message); }; process.on('warning', note);
  await (await openNode(w, { backupDir, recoveryCode: code })).close(); assert.equal(warned.length, 1); assert.ok(warned[0].includes(backupDir) && /same disk/.test(warned[0]));
  const shm = existsSync('/dev/shm') && statSync('/dev/shm').dev !== statSync(tmpdir()).dev ? tempDir('cg-node-', '/dev/shm') : undefined;
  if (shm) try { await (await openNode({ ...w, dir: `${w.dir}-2` }, { backupDir: path.join(shm, 'b'), recoveryCode: await newRecoveryCode() })).close(); assert.equal(warned.length, 1, 'another disk: nothing to say'); } finally { rmSync(shm, { recursive: true, force: true }); }
  process.off('warning', note); ok(`I224 a backup folder on the disk of the data (a share that is not mounted looks like this) is said at the start${shm ? '; on another disk nothing is' : ' (no second disk here)'}`);
}

{ // F29: the same letters
  const { backupDir, ...w } = place(), code = await newRecoveryCode(), pw = 'Cañón-Passphrase-Ünï-7391'; assert.notEqual(pw.normalize('NFC'), pw.normalize('NFD'));
  let s = await openNode(w, { backupDir, recoveryCode: code, password: pw.normalize('NFD') }); await (await first(s)).callTx.vote(); await s.close();
  s = await openNode(w, { backupDir, recoveryCode: code, password: () => pw.normalize('NFC') }); assert.equal(await votes(s), 1); assert.equal(said(await (await again(s)).callTx.vote()), 'ok'); await s.close();
  ok('F29 the password in another Unicode form of the same letters opens the same folder');
}

{ // a terminal: once
  const { PassThrough } = await import('node:stream'); const { backupDir, ...w } = place();
  const input = new PassThrough(), output = new PassThrough(); let out = '', code = '', wrong = true, shown = 0;
  output.on('data', (b) => {
    const text = String(b); out += text; const c = /[0-9A-Z]{4}(-[0-9A-Z]{4}){6}/.exec(text); if (c) { code = c[0]; shown++; }
    if (/Press Enter/.test(text)) setTimeout(() => input.write('\n'), 5);
    const q = /the (first|second|third|fourth|fifth|sixth|\d)\w* group/.exec(text), n = q ? ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'].indexOf(q[1]) + 1 || Number(q[1]) : 0; if (n && !/Press Enter/.test(text) && code) setTimeout(() => { input.write(wrong ? 'ZZZZ\n' : `${code.split('-')[n - 1]}\n`); wrong = false; }, 5);
  });
  const s = await openNode(w, { backupDir, screen: terminalScreen({ lang: 'en', input, output }) }); assert.ok(code, 'the code was shown'); assert.equal(shown, 1, 'once');
  assert.ok(out.indexOf('\x1b[?1049h') < out.indexOf(code) && out.indexOf(code) < out.indexOf('\x1b[?1049l'), 'on the second screen, which is gone afterwards'); assert.equal(out.split(code).length, 2);
  assert.equal(said(await (await first(s)).callTx.vote()), 'ok'); await s.close();
  const t = await openNode(w, { backupDir }); assert.equal(said(await (await again(t)).callTx.vote()), 'ok', 'later as a service, without a terminal'); await t.close();
  const u = await openNode({ ...w, dir: `${w.dir}-2` }, { backupDir, recoveryCode: code }); assert.equal(await votes(u), 2, 'the code that was written down opens it elsewhere'); await u.close();
  ok('I225 at a terminal: the code is shown once, on a screen that is gone afterwards, a part of it is asked back, and from then on the app starts without one');
}

{ // the place is not there now
  const { backupDir, ...w } = place(), code = await newRecoveryCode(), real = folderStore(tempDir('cg-node-s-')); let down = true;
  const backupStore = Object.fromEntries((['get', 'put', 'delete'] as const).map((k) => [k, async (...a: any[]) => { if (down) throw new Error('ECONNREFUSED'); return (real[k] as any)(...a); }])) as any;
  const warned: string[] = [], note = (e: any) => { if (e.code === 'CALL_GUARD_BACKUP') warned.push(e.message); }; process.on('warning', note); const needs: string[] = [];
  const s = await openNode({ ...w, env: { timing: { fileMs: 1_000, laterMs: 1_000 } } }, { backupStore, recoveryCode: code, onBackupNeeded: (n) => { needs.push(n.advice.text); } }); await new Promise((r) => setTimeout(r, 10)); process.off('warning', note);
  assert.equal(warned.length, 1); assert.match(warned[0], /could not be reached/i); const c = await first(s), r = await c.callTx.vote(); assert.equal(r.ok, false); assert.equal(handed(w.world).length, 0, said(r)); assert.equal((r as any).sendAgain, true);
  down = false; let last = ''; for (let i = 0; i < 100 && last !== 'ok'; i++) { last = said(await c.callTx.vote()); if (process.env.SAY) console.log(i, performance.now().toFixed(0), last); await new Promise((x) => setTimeout(x, 20)); } assert.equal(last, 'ok', 'there again: the set-up is done by itself'); await s.close();
  ok('I225 the backup place cannot be reached at the start: the app starts with a warning, nothing goes, and once it is there requests go without anybody doing anything');
}

{ // two copies of the session in one process (as two tabs), backup: 'remind', close()
  const { backupDir, ...w } = place(), code = await newRecoveryCode(), o = { backupDir, recoveryCode: code };
  const [a, b] = await Promise.all([openNode(w, o), openNode(w, o)]); const [x, y] = await Promise.all([a.joinAsNew(SPEC, { votes: 0 }), b.joinAsNew(SPEC, { votes: 0 })]); assert.ok(x.ok && y.ok, 'both started a new folder at once');
  const rs = await Promise.all([x.contract.callTx.vote(), y.contract.callTx.vote()]); const sent = handed(w.world).length; assert.ok(rs.filter((r) => r.ok).length === sent && sent >= 1, rs.map(said).join(' | ')); assert.equal(await votes(a), sent);
  await Promise.all([a.close(), b.close()]);
  const box = await openNode({ ...w, dir: `${w.dir}-2` }, o); assert.deepEqual(box.recovered, [], 'close() left nothing in the envelope that was told already'); assert.equal(await votes(box), sent); await box.close();
  const r = place(), s = await openNode({ world: r.world, dir: r.dir }, { backup: 'remind' }); assert.equal(said(await (await first(s)).callTx.vote()), 'ok', "backup: 'remind' asks for nothing"); await s.close(); assert.equal(existsSync(r.backupDir), false);
  ok('F11 two sessions that start a new folder at the same moment; close() leaves the envelope without what was told; backup: "remind" goes without one');
}
{ // F27: the indexer takes the connection and says nothing: the join of docs/START-NODE.md (cg.join, cg.joinAsNew) ends by itself with a sentence, and leaves nothing behind
  const { backupDir, ...w } = place(), o = { backupDir, recoveryCode: await newRecoveryCode() }, never = new Promise<never>(() => {}), io = dirWorld(w.world);
  for (const [what, env, more] of [['whether the contract is there', {}, { providers: { ...fakeProviders(io), publicDataProvider: { queryContractState: () => never } } as any }], ['its state', { find: () => never }, {}]] as const) {
    const s = await openNode({ ...w, env: { ...env, timing: { contractWaitMs: 60, startMs: 400 } } as any }, { ...o, ...more }), t = performance.now();
    for (const j of [await s.joinAsNew(SPEC, { votes: 0 }), await s.join(SPEC)]) { assert.ok(!j.ok, what); if (!j.ok) assert.ok(['network-down', 'state-missing'].includes(j.advice.code), `${what}: ${j.advice.code}`); }
    assert.ok(performance.now() - t < 3_000, what); await s.close();
  }
  const s = await openNode(w, o); assert.ok((await s.joinAsNew(SPEC, { votes: 0 })).ok, 'the next start joins'); await s.close(); ok('F27 an indexer that never answers: joining ends by itself, and the next start joins');
}
{ // I301: a new machine with the same secret, and an indexer that says nothing: the start does not wait a second time for its backup
  const { backupDir, ...w } = place(), o = { backupDir, recoveryCode: await newRecoveryCode() }, other = { ...w, dir: path.join(path.dirname(w.dir), 'data-2') }, never = () => new Promise<never>(() => {}); let s = await openNode(w, o); assert.equal(said(await (await first(s)).callTx.vote()), 'ok'); await s.close();
  const waits: string[] = [], warn = (x: any) => { waits.push(x.code); }; process.on('warning', warn); let asked = 0; const chain: any = { observe: never, genesis: never, anchor: () => { asked++; return never(); } };
  s = await openNode({ ...other, env: { chain, timing: { startMs: 200 } } }, o); await new Promise((r) => setTimeout(r, 20)); process.off('warning', warn); assert.equal(asked, 0, 'not asked once more'); assert.ok(waits.includes('CALL_GUARD_BACKUP'), 'and it is said'); await s.close();
  s = await openNode(other, o); assert.equal(await votes(s), 1, 'the next start goes on from the backup'); await s.close(); ok('I301 a new machine and a silent indexer: the start ends under its one limit, says that there is no backup yet, and the next start goes on from it');
}
{ // I302: news of a request that was cut off comes once, and `recovered` has all of it, whatever this start still had to do
  for (const how of ['landed', 'open'] as const) for (const reads of [true, false]) {
    const { backupDir, ...w } = place(), o = { backupDir, recoveryCode: await newRecoveryCode() }; let s = await openNode(w, o); assert.equal(said(await (await first(s)).callTx.vote()), 'ok'); writeFileSync(path.join(w.world, 'hold'), '');
    assert.equal(said(await (await again(s)).callTx.vote()), 'waiting checking'); await s.close(); if (how === 'landed') { rmSync(path.join(w.world, 'hold')); block(dirWorld(w.world)); } // (open: what is sent again does not land either)
    const heard: string[] = [], log = (rs: readonly any[]) => { for (const r of rs) if (r.advice.kind === 'show') heard.push(r.advice.code); }; let back = false, soon = 0;
    s = await openNode({ ...w, env: { timing: { watchMinMs: 20 } } }, { ...o, onChange: (rs) => { if (!back) soon++; log(rs); } }); back = true; assert.equal(soon, 0, 'nothing before the app has the session');
    if (reads) { assert.deepEqual(s.recovered.map((r) => r.advice.code), [how === 'landed' ? 'saved' : 'checking']); log(s.recovered); } await new Promise((r) => setTimeout(r, 150));
    assert.deepEqual(heard, how === 'landed' ? ['saved'] : [], `${how}, ${reads ? 'recovered was read' : 'only onChange'}`); await s.close();
  }
  ok('I302 the news of a cut request is told once, by `recovered` or, where nobody reads that, by onChange; and never before the app has the session');
}
void PW; void edit;
