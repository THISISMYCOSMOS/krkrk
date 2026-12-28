// Criterion 12 `upgrade`, in the form that is proposed for it (docs/status/MEASURE.md): the next version of the package on what 0.2.0 wrote, and 0.2.0 on what the next version wrote.
//   node test/measure/upgrade.ts [--per 10] [--only <text in a row>] [--without migration|refusal]
// There is no next version yet. It is made here: a copy of this package whose form number is one higher (a journal text `cg3:`, a store and a backup file `v: 3`) and that reads the form before it.
// Its migration is the least there can be: the header of the store gets the new number when the store is opened, a backup at the next request, a journal entry when it is written next. The day a real
// form 3 comes, what it changes goes into NEXT, and the rows stay. Both versions run in this process, each with the start path, the vault and the fixture of its own; the disk, the place of the
// backups, the wallet and the (fake) chain are the same.
//   up    0.2.0 wrote it and its page is gone; the next version opens it. Nothing is sent by opening, nothing twice; what was under way is told; the state is the one the landed requests made
//   down  the next version wrote it, and a page of 0.2.0 (still open, or from a cache) meets it: a sentence, not one row changed, nothing sent; and the next version goes on with all of it
// --without: what the measurement is worth. migration: a next version that does not read form 2; refusal: a 0.2.0 that does not look at the number of the store, the journal text and the file. Rows have to go wrong.
import '../virtual-clock.ts';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const PKG = path.resolve(import.meta.dirname, '..', '..'), arg = (n: string) => { const i = process.argv.indexOf(n); return i < 0 ? undefined : process.argv[i + 1]; };
const PER = Number(arg('--per') ?? 10), only = arg('--only') ?? '', without = arg('--without'), WORK = process.env.MEASURE_WORK ?? '/home/user/measure-work'; mkdirSync(WORK, { recursive: true });
/** [file, what stands there, what the next version has there, how often it stands there]. Code that moved: this file says so and stops. */
type Patch = [file: string, from: string, to: string, times: number];
const NEXT: Patch[] = [
  ['src/core/codec.ts', "const FORM = 'cg2:';", "const FORM = 'cg3:';", 1], ['src/core/codec.ts', 'if (!text.startsWith(FORM)) throw', "if (!text.startsWith(FORM) && !text.startsWith('cg2:')) throw", 1],
  ['vault/vault.ts', 'if (h && h.v !== 2) throw', 'if (h && h.v !== 2 && h.v !== 3) throw', 1], ['vault/vault.ts', 'h = { v: 2, vaultId:', 'h = { v: 3 as any, vaultId:', 1],
  ['vault/vault.ts', "    } else {\n      if (h.scope !== scope) throw new VaultConfigError('this store was made for another account (scope differs)');", "    } else {\n      if (h.scope !== scope) throw new VaultConfigError('this store was made for another account (scope differs)');\n      if (h.v === 2) { h = { ...h, v: 3 as any } as VaultHeader; await writeHeader(h); } // the migration", 1],
  ['vault/vault.ts', "const payload = { v: 2, kind: 'archive'", "const payload = { v: 3, kind: 'archive'", 1], ['vault/vault.ts', "format: 'call-guard-backup', v: 2, salt", "format: 'call-guard-backup', v: 3, salt", 1],
  ['portable/format.ts', 'export const VERSION = 2;', 'export const VERSION = 3;', 1], ['portable/format.ts', 'if (f.v !== VERSION) notFile', 'if (f.v !== VERSION && f.v !== 2) notFile', 1], ['portable/export.ts', '    v: 2, kind, backupId', '    v: 3 as any, kind, backupId', 1],
];
const NO_MIGRATION: Patch[] = [['src/core/codec.ts', "!text.startsWith('cg2:')", 'true', 1], ['vault/vault.ts', 'if (h && h.v !== 2 && h.v !== 3) throw', 'if (h && h.v !== 3) throw', 1], ['portable/format.ts', 'if (f.v !== VERSION && f.v !== 2) notFile', 'if (f.v !== VERSION) notFile', 1]];
const NO_REFUSAL: Patch[] = [['src/core/codec.ts', 'if (!text.startsWith(FORM)) throw', 'if (false) throw', 1], ['vault/vault.ts', 'if (h && h.v !== 2) throw', 'if (false) throw', 1], ['portable/format.ts', '(f.v as number) > VERSION) newer(', 'false) newer(', 1], ['portable/format.ts', 'if (f.v !== VERSION) notFile', 'if (false) notFile', 1]];
type Kit = typeof import('../situations.fixture.ts') & { startCallGuard: unknown };
const dirs: string[] = []; process.on('exit', () => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });
/** The package as it is in this folder, with these changes. */
async function build(patches: Patch[]): Promise<Kit> {
  if (!patches.length) return await import('../situations.fixture.ts') as any;
  const dir = mkdtempSync(path.join(WORK, 'form-')); dirs.push(dir);
  for (const n of ['src', 'vault', 'portable', 'start', 'test', 'docs', 'package.json']) cpSync(path.join(PKG, n), path.join(dir, n), { recursive: true, filter: (f) => !/\/test\/(logs|e2e|stand|node_modules)(\/|$)|\/docs\/(gate|status|fixes)/.test(f) });
  symlinkSync(path.join(PKG, 'node_modules'), path.join(dir, 'node_modules')); writeFileSync(path.join(dir, 'test/fast-kdf.ts'), ''); // (that one is in place, for the whole process)
  for (const [file, from, to, times] of patches) { const f = path.join(dir, file), was = readFileSync(f, 'utf8'), n = was.split(from).length - 1; if (n !== times) throw new Error(`${file} has "${from.slice(0, 60)}" ${n} times and not ${times}: the code moved, so this script has to`); writeFileSync(f, was.replaceAll(from, to)); }
  return await import(pathToFileURL(path.join(dir, 'test/situations.fixture.ts')).href) as any;
}
const OLD = await build(without === 'refusal' ? NO_REFUSAL : []), NEW = await build(without === 'migration' ? [...NEXT, ...NO_MIGRATION] : NEXT);
const { ACTS, KINDS, SPEC, wait, block, until, sentence, textCode, rawVault } = OLD; type World = InstanceType<typeof OLD.World>; type PayDevice = InstanceType<typeof OLD.PayDevice>; type Page = Awaited<ReturnType<World['page']>>;
const { levelPrivateStateProvider } = await import('@midnightntwrk/midnight-js-level-private-state-provider') as any, { PW } = await import('../deploy.fixture.ts');

/** The same person, chain, wallet and place of the backups, for the code of the other version. */
function person(kit: Kit, w: World): World {
  const n: World = new kit.World(); Object.assign(n, { io: w.io, bank: w.bank, a: w.a, made: w.made, deploys: w.deploys, extra: w.extra, code: w.code }); n.keys.at = w.keys.at; n.keys.made = w.keys.made; Object.assign(n.p, { io: w.io, shelf: w.p.shelf, files: w.p.files, codes: w.p.codes }); return n;
}
/** The device `d` of `w`, in the hands of the other version. beside: the page that is open there stays open, and has the same disk and locks. */
async function device(kit: Kit, w: World, d: PayDevice, to: World, beside = false): Promise<PayDevice> {
  const from = beside ? d : await d.died(), n: PayDevice = new kit.PayDevice(w.bank, d.made, from); if (beside) { n.level = d.level; n.locks = d.locks; for (const k of ['journal', 'deploys', 'pays'] as const) (n[k] as any).m = (d[k] as any).m; }
  else { const rows = await w.disk(from); if (n.level.status !== 'open') await n.level.open(); if (rows.length) await n.level.batch(rows); n.life.steps = []; }
  to.disks.set(n, w.disks.get(d) ?? new Map()); const key = w.p.keys.get(d); if (key) to.p.keys.set(n, key); to.d = n; return n;
}
const rows = (d: PayDevice, scope: string) => levelPrivateStateProvider({ midnightDbName: 'unit-dapp-call-guard@undeployed', privateStoragePasswordProvider: () => PW, accountId: scope, levelFactory: () => d.level }).forContract('0'.repeat(64));
/** Everything there is: the store, the three journals, the copies, the place of the backups. */
const all = async (w: World, d: PayDevice) => JSON.stringify([(await w.disk(d)).map((x) => [x.key, x.value]).sort(), ...(['journal', 'deploys', 'pays'] as const).map((k) => [...(d[k] as any).m]), [...w.disks.get(d) ?? []], [...w.p.shelf.data]]);
const still = async (w: World, d: PayDevice) => { for (let was = ''; ; await wait(120)) { const now = await all(w, d); if (now === was) return was; was = now; } };
const close = async (p: Page) => { p.s.stop(); p.closed = true; await wait(5); };
const form = async (d: PayDevice, p: Page) => (await rows(d, p.s.vault.scope).get('cg~vault')).v;
const outer = (w: World) => [...w.p.shelf.data.values()].map((x) => JSON.parse(x.text).v);
/** Every request took effect as often as `counts` says, and what is on the device is what they made of it. */
const kept = async (w: World, p: Page, act: (typeof ACTS)[number], n: number, times: number) => { for (const c of act.count(w, n)) assert.equal(c, times, `${act.row} ${n}: on the chain ${c} times and not ${times}`); if (times) await act.kept(w, p); };
const old = (r: any, what: string) => { assert.equal(r.ok, false, `${what}: it said ok`); assert.equal(r.sendAgain ?? false, false, what); sentence(r.advice); assert.equal(r.advice.code, 'app-outdated', `${what}: ${r.advice.code}`); };
/** What a page says that does not start. */
const refused = async (open: Promise<Page>, what: string) => { const e: any = await open.then(async (p) => { await close(p); return undefined; }, (x) => x); assert.ok(e?.advice, `${what}: ${e ? String(e) : 'it started'}`); old({ ok: false, advice: e.advice }, what); };

/** Round i: i done requests more or less, another request under way, and a value of another kind in the private state. */
async function used(i: number, kit = OLD, o: { going?: boolean } = {}) {
  const w: World = new kit.World(), act = kit.ACTS[i % kit.ACTS.length]; const p = await w.page(); if (i % 2 && act.row !== 'steps') { const v = w.extra = KINDS[i % KINDS.length][1]; p.f.nextState = (c: any) => ({ ...c, votes: c.votes + 1, extra: v }); } w.code = await w.p.ready(p.s); await act.prep(w, p, true); if (!p.c) { const j = await p.s.joinAsNew(SPEC, { votes: 0, secret: 's' }); assert.ok(j.ok); p.c = j.contract; }
  if (act.row !== 'steps') for (let n = 0; n <= i % 3; n++) { const r = await p.c!.callTx.reveal(BigInt(70 + n)); assert.ok(r.ok); } await wait(30);
  if (o.going) { w.later(); const r = await act.press(w, p); assert.ok(!r.ok, 'it is under way'); assert.ok(Object.keys(w.io.read().mempool).length, `${act.row}: nothing was handed over`); await wait(30); } return { w, act, p, d: p.d };
}
const last = (w: World, i: number, act: (typeof ACTS)[number]) => async (p: Page) => { if (act.row !== 'steps') assert.deepEqual(Array.from({ length: i % 3 + 1 }, (_, n) => w.landed(`reveal(${70 + n})`).length), Array(i % 3 + 1).fill(1)); await OLD.stateKept(w, p); };
/** The request goes on, in the version of `p`, until it is done: every round a block, and a press when the last answer allows it. */
async function through(w: World, p: Page, act: (typeof ACTS)[number], n = 1): Promise<void> {
  for (let i = 0; i < 12; i++) { block(w.io); w.later(false); await p.s.recover(); await wait(20); if (act.count(w, n).every((c) => c === 1) || act.told?.(w, p, n)) { await until('told', async () => { await p.s.recover(); return !Object.keys(w.io.read().mempool).length; }); if (act.count(w, n).every((c) => c === 1)) return; } const r = await act.press(w, p, n); if (r.ok) return; sentence(r.advice); }
  assert.fail(`${act.row}: did not end`);
}

const ROWS: Record<string, (i: number) => Promise<void>> = {
  'up: the store': async (i) => {
    const { w, act, p, d } = await used(i); assert.equal(await form(d, p), 2); await close(p); const n = w.all().length, x = person(NEW, w), q = await x.page(await device(NEW, w, d, x)); assert.equal(await form(q.d, q), 3, 'the store has the new number'); await act.prep(x, q, false); if (!q.c) { const j = await q.s.join(SPEC); assert.ok(j.ok, 'join'); q.c = j.contract; }
    assert.equal(w.all().length, n, 'opening sent something'); await last(w, i, act)(q); const r = await act.press(x, q); assert.ok(r.ok, r.ok ? '' : r.advice.code); await kept(x, q, act, 1, 1); assert.ok(outer(w).every((v) => v === 3), 'the backup has the new number'); x.stop();
  },
  'up: a request under way': async (i) => {
    const { w, act, p, d } = await used(i, OLD, { going: true }); await close(p); const n = w.all().length, x = person(NEW, w), q = await x.page(await device(NEW, w, d, x)); await act.prep(x, q, false); assert.equal(w.all().length, n, 'opening sent something');
    const r = await act.press(x, q); if (act.row !== 'key') assert.equal(w.all().length, n, `pressed again and sent again: ${JSON.stringify(r.advice?.code)}`); // (a key is replaced once: the contract counts; that very replacement may be handed over once more, in one version too)
    if (!r.ok) sentence(r.advice); await through(x, q, act); await kept(x, q, act, 1, 1); x.stop();
  },
  'up: a backup file, on a new device': async (i) => {
    const { w, act, p, d } = await used(i, OLD, { going: i % 2 === 1 }), f = await p.s.makeBackup(); assert.ok(f.ok); const text = await f.file.text(); assert.equal(JSON.parse(text).v, 2); await close(p); const n = w.all().length;
    const x = person(NEW, w), e: PayDevice = new NEW.PayDevice(w.bank, d.made); x.disks.set(e, new Map()); const q = await x.page(e, { store: false }), r = await q.s.restoreBackup(text, w.code); assert.ok(r.ok, r.ok ? '' : r.advice.code); assert.equal(w.all().length, n, 'restoring sent something'); assert.equal(await form(e, q), 3);
    await act.prep(x, q, false); if (i % 2) { await act.press(x, q); assert.equal(w.all().length, n, 'sent again'); await through(x, q, act); } else { let r = await act.press(x, q); if (r.advice?.code === 'backup-gap') r = await act.press(x, q); assert.ok(r.ok, r.ok ? '' : r.advice.code); } await kept(x, q, act, 1, 1); x.stop();
  },
  'up: the place of the backups, on a new device': async (i) => {
    const { w, act, p, d } = await used(i, OLD, { going: i % 2 === 1 }); assert.deepEqual([...new Set(outer(w))], [2]); await close(p); const n = w.all().length;
    const x = person(NEW, w), e: PayDevice = new NEW.PayDevice(w.bank, d.made); x.disks.set(e, new Map()); const q = await x.page(e), r = await q.s.restoreBackup(null, w.code); assert.ok(r.ok, r.ok ? '' : r.advice.code); assert.equal(w.all().length, n, 'restoring sent something');
    await act.prep(x, q, false); if (i % 2) { await act.press(x, q); assert.equal(w.all().length, n, 'sent again'); await through(x, q, act); } else { let r = await act.press(x, q); if (r.advice?.code === 'backup-gap') r = await act.press(x, q); assert.ok(r.ok, r.ok ? '' : r.advice.code); } await kept(x, q, act, 1, 1); x.stop();
  },
  'down: the store, opened': async (i) => {
    const { w, act, p, d } = await used(i, NEW, { going: i % 2 === 1 }); assert.equal(await form(d, p), 3); await close(p); const y = person(OLD, w), e = await device(OLD, w, d, y), was = await still(y, e), n = w.all().length;
    await refused(y.page(e), 'the page of 0.2.0'); assert.equal(await still(y, e), was, 'something was written'); assert.equal(w.all().length, n, 'something was sent');
    const x = person(NEW, y), q = await x.page(await device(NEW, y, e, x)); await act.prep(x, q, false); if (i % 2) await through(x, q, act); else { const r = await act.press(x, q); assert.ok(r.ok, r.ok ? '' : r.advice.code); } await kept(x, q, act, 1, 1); x.stop();
  },
  'down: a page that is open while the next version opens the store': async (i) => {
    const { w, act, p, d } = await used(i); await still(w, d); const x = person(NEW, w), q = await x.page(await device(NEW, w, d, x, true)); assert.equal(await form(q.d, q), 3); const was = await still(w, d), n = w.all().length;
    old(await act.press(w, p), `${act.row} on the page of 0.2.0`); assert.equal(await still(w, d), was, 'something was written'); assert.equal(w.all().length, n, 'something was sent'); await close(p);
    await act.prep(x, q, false); const r = await act.press(x, q); assert.ok(r.ok, r.ok ? '' : r.advice.code); await kept(x, q, act, 1, 1); x.stop();
  },
  // (a journal has a place of its own: a folder, or a database that outlived its store)
  'down: a journal entry': async (i) => {
    const { w, p, d } = await used(0); const n0 = w.all().length; w.later(); assert.ok(!(await p.c!.callTx.reveal(BigInt(i + 100))).ok); await wait(30); await close(p); const m = (d.journal as any).m as Map<string, string>, was = [...m]; assert.equal(m.size, 1); assert.match(was[0][1], /^cg2:/);
    const y = person(OLD, w), e = await device(OLD, w, d, y); (e.journal as any).m = new Map(was.map(([k, t]) => [k, t.replace(/^cg2:/, 'cg3:')])); const entry = JSON.stringify([...(e.journal as any).m]), q = await y.page(e), j: any = await q.s.join(SPEC), r: any = j.ok ? await j.contract.callTx.reveal(BigInt(i + 200)) : j;
    assert.equal(r.ok, false); sentence(r.advice); assert.equal(w.all().length, n0 + 1, 'something was sent beside it'); assert.equal(JSON.stringify([...(e.journal as any).m]), entry, 'the entry was written over'); await close(q);
    const x = person(NEW, y), z = await x.page(await device(NEW, y, e, x)); await z.s.join(SPEC).then((k: any) => { assert.ok(k.ok); z.c = k.contract; }); block(w.io); w.later(false); await z.s.recover(); await wait(20); assert.equal(w.landed(`reveal(${i + 100})`).length, 1); await OLD.stateKept(w, z); x.stop();
  },
  'down: a backup file': async (i) => {
    const { w, act, p, d } = await used(i, NEW, { going: i % 2 === 1 }), f = await p.s.makeBackup(); assert.ok(f.ok); const text = await f.file.text(); assert.equal(JSON.parse(text).v, 3); await close(p);
    const y = person(OLD, w), e: PayDevice = new OLD.PayDevice(w.bank, d.made); y.disks.set(e, new Map()); const q = await y.page(e, { store: false }), was = await still(y, e), n = w.all().length, r = await q.s.restoreBackup(text, w.code); old(r, 'the file'); assert.equal(textCode((r as any).advice.text), 'newerFile');
    assert.equal(await still(y, e), was, 'something was written'); assert.equal(w.all().length, n, 'something was sent'); await close(q);
    const x = person(NEW, w), g: PayDevice = new NEW.PayDevice(w.bank, d.made); x.disks.set(g, new Map()); const z = await x.page(g, { store: false }), s = await z.s.restoreBackup(text, w.code); assert.ok(s.ok); await act.prep(x, z, false); if (i % 2) await through(x, z, act); else { let k = await act.press(x, z); if (k.advice?.code === 'backup-gap') k = await act.press(x, z); assert.ok(k.ok, k.ok ? '' : k.advice.code); } await kept(x, z, act, 1, 1); x.stop();
  },
  'down: the place of the backups': async (i) => {
    // two devices of one person: the other one has the next version already, and has written its backup
    const { w, act, p, d } = await used(i); await still(w, d); const x = person(NEW, w), g: PayDevice = new NEW.PayDevice(w.bank, d.made); x.disks.set(g, new Map()); const z = await x.page(g), s = await z.s.restoreBackup(null, w.code); assert.ok(s.ok, s.ok ? '' : s.advice.code);
    await act.prep(x, z, false); let k = await act.press(x, z, 2); if (k.advice?.code === 'backup-gap') k = await act.press(x, z, 2); assert.ok(k.ok, k.ok ? '' : `the other device: ${k.advice.code}`); await still(x, g); assert.deepEqual([...new Set(outer(w))], [3]);
    const shelf = JSON.stringify([...w.p.shelf.data]), n = w.all().length; const r = await act.press(w, p); assert.deepEqual([r.ok, r.status, r.advice?.code], [false, 'not-sent', 'changed-elsewhere'], `${act.row} on the page of 0.2.0`); sentence(r.advice);
    const t = await p.s.restoreBackup(null, w.code); old(t, 'what it is told to do then'); assert.equal(textCode((t as any).advice.text), 'newerFile'); await still(w, d); assert.equal(JSON.stringify([...w.p.shelf.data]), shelf, 'the backup was written over'); assert.equal(w.all().length, n, 'something was sent'); await close(p); await kept(x, z, act, 2, 1); x.stop();
  },
};
const names = Object.keys(ROWS).filter((n) => n.includes(only)); let wrong = 0; const done: number[] = [];
for (const name of names) {
  let ok = 0; const why = new Set<string>(), t = performance.now();
  for (let i = 0; i < PER; i++) try { await ROWS[name](i); ok++; } catch (e: any) { why.add(`#${i} ${String(e?.message ?? e).split('\n')[0].slice(0, 200)}`); if (process.env.WHY) console.log(e); }
  wrong += PER - ok; done.push(PER); console.log(`${name}: ${ok} of ${PER}${why.size ? `\n   ${[...why].join('\n   ')}` : ''}`);
}
console.log(`= ${JSON.stringify({ rows: names.length, perRow: Math.min(...done), wrong })}`); process.exit(wrong && !without ? 1 : 0);
