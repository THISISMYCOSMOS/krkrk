// A backup made in the middle of a contract deployment, and what becomes of it on another device (I64). start/deploy.ts,
// start/backup.ts and portable together, through the fake world of deploy.fixture.ts.      node test/deploy.backup.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { inMinutes, NOTE, SAY, textOf, type Advice } from '../start/advice.ts';
import type { BackupResult, DeployOutcome, Recovery, RestoreResult, StartSession } from '../start/index.ts';
import { exportBackup, fromVault, importBackup, isDeploymentState } from '../portable/index.ts';
import { deploymentFault, type BackupPayload } from '../portable/format.ts';
import { openFile, sealPayload } from '../portable/inner.ts';
import { stateHash, type JournalEntry } from '../src/browser.ts';
import { Device, SPEC, COIN, block, clean, edit, expire, held, landed, memoryWorld, sdkOf, sent, type Made, type More } from './deploy.fixture.ts';
import { GENESIS, type Hooks, rawVault } from './start.fixture.ts';

let passed = 0; const ok = (msg: string) => { passed++; console.log(`ok ${msg}`); };
type Made1 = Extract<BackupResult, { ok: true }>;
const at = (t: string, address: string) => t.replaceAll('{address}', address);
const leaves: unknown[] = [], secrets: Made[] = [];
const made = (r: BackupResult, code = 'backup-made') => { leaves.push(r); assert.ok(r.ok, r.advice.text + String((r as any).error?.stack ?? '')); assert.equal(r.advice.code, code); leaves.push(r.file.name); return r; };
const said = (r: BackupResult | RestoreResult) => { leaves.push(r); return [r.ok, r.advice.code]; };
const rows = (l: Recovery[]) => { leaves.push(l); return l.map((r) => [r.outcome, r.advice.code, r.deployment?.contractAddress]); };
const yes = (r: DeployOutcome) => { assert.ok(r.ok, r.ok ? '' : `${r.advice.code} ${String((r.error as any)?.stack)}`); return r as Extract<DeployOutcome, { ok: true }>; };
const kept = async (s: StartSession, m: Made) => assert.deepEqual(await held(s, m.address), { key: m.key, state: m.state });
const none = async (s: StartSession, m: Made, what = '') => assert.deepEqual(await held(s, m.address), { key: null, state: null }, what);
const joined = async (s: StartSession, address: string) => { const j = await s.join({ ...SPEC, contractAddress: address }); assert.ok(j.ok, j.ok ? '' : j.advice.text); return (j as any).contract.callTx; };
/** Device A with one deployment on its way, and the world it is in. */
async function onItsWay(hooks: Hooks = {}, more: More = {}) {
  const io = memoryWorld(); edit(io, (w) => { w.landOnSubmit = false; }); const a = new Device(io); const s = await a.open(hooks, more);
  const r = await s.deploy(SPEC); leaves.push(r); assert.ok(!r.ok); secrets.push(...a.made); return { io, a, s, m: a.made[0] };
}
const notices = () => { const said: (string | null)[] = []; return { said, opts: { onBackup: (x: Advice | null) => { said.push(x?.code ?? null); } }, last: async () => { await new Promise((r) => setTimeout(r, 40)); return said.at(-1) ?? null; } }; };
const payloadOf = async (f: Made1) => openFile(await f.file.text(), f.code);

// ---- 1. made while it is on its way: another device ends it, and has its address, key and state
for (const lang of ['ko', 'en'] as const) {
  const n = notices(), { io, a, s, m } = await onItsWay({}, { opts: { lang, ...n.opts } }); const f = made(await s.makeBackup());
  const [e] = (await payloadOf(f)).deployments!; assert.deepEqual([e.contractAddress, e.phase === 'submitting' || e.phase === 'submitted', e.txIds, isDeploymentState(e.nextPrivateState), e.req], [m.address, true, [m.tx], true, undefined]);
  s.stop(); const b = new Device(io), t = await b.open({}, { opts: { lang } }); const r = await t.restoreBackup(f.file, f.code); assert.deepEqual(said(r), [true, 'restored']); assert.ok(!r.advice.text.includes(NOTE.underWay[lang]) && r.advice.text.includes(SAY.deployCarried[lang]), r.advice.text); // (I602)
  await none(t, m); assert.deepEqual(rows(await t.recover()), [['pending', 'checking', m.address]]); const j = await t.join({ ...SPEC, contractAddress: m.address }); assert.ok(!j.ok); await none(t, m, 'join() invented no key');
  const w = await t.deploy(SPEC); assert.ok(!w.ok && w.status === 'waiting'); assert.equal(sent(io).length, 1, 'nor is there a second contract from the new device');
  block(io); assert.deepEqual(rows(await t.recover()), [['stored', 'deployed', m.address]]); await kept(t, m); const c = await joined(t, m.address); edit(io, (x) => { x.landOnSubmit = true; }); assert.ok((await c.vote('yes')).ok);
  t.stop(); const s2 = await (await a.died()).open({}, { opts: { lang, ...n.opts } }); assert.deepEqual(rows(s2.recovered), [['stored', 'deployed', m.address]]); await kept(s2, m); assert.equal(await n.last(), null, 'the file holds what the deployment left: no reminder'); s2.stop();
  ok(`made while a deployment is on its way (${lang}): one file, restored elsewhere it ends there with address, key and first state, and on its own device too; no reminder for what the file leads to`);
}

// ---- 2. it never lands: nothing is left on the device it was carried to
{
  const { io, s, m } = await onItsWay(); const f = made(await s.makeBackup()); s.stop(); const b = new Device(io), t = await b.open(); assert.deepEqual(said(await t.restoreBackup(f.file, f.code)), [true, 'restored']);
  expire(io); assert.deepEqual(rows(await t.recover()), [['dropped', 'did-not-land', m.address]]); await none(t, m); assert.equal(b.deploys.m.size, 0); t.stop();
  ok('carried and never landed: gone there too, key and state with it');
}

// ---- 3. while it is being proved: nothing was sent, so it is not in the file, and that is said
{
  const io = memoryWorld(), a = new Device(io); let s!: StartSession, during: BackupResult | undefined; const inside = async () => { during = await s.makeBackup(); };
  const sdk = sdkOf(io, {});
  s = await a.open({}, { sdk: { ...sdk, submitTxAsync: async (p: any, o: any) => { await inside(); return sdk.submitTxAsync(p, o); } } as any }); yes(await s.deploy(SPEC)); secrets.push(...a.made);
  assert.deepEqual(said(during!), [false, 'previous-call-open']); assert.ok(during!.advice.text === inMinutes(SAY.backupHeld.en, 11), during!.advice.text);
  yes(await s.deploy(SPEC)); const f = made(during!, 'backup-partial'); assert.equal((await payloadOf(f)).deployments, undefined); assert.equal((await payloadOf(f)).contracts.length, 1); s.stop();
  ok('made while one is being proved: no file when there is nothing else, else a file that says what is not in it');
}

// ---- 4. landed and nobody told: the other device says so, once acknowledged never again
{
  const { io, s, m } = await onItsWay(); block(io); await s.recover(); const f = made(await s.makeBackup()); const [e] = (await payloadOf(f)).deployments!; assert.ok(e.landed); assert.deepEqual([e.nextPrivateState, e.tx], [undefined, undefined]); s.stop();
  const b = new Device(io), t = await b.open(); assert.deepEqual(said(await t.restoreBackup(f.file, f.code)), [true, 'restored']); await kept(t, m); const l = await t.recover(); assert.deepEqual(rows(l), [['stored', 'deployed', m.address]]); assert.equal(l[0].advice.text, at(textOf('deployed', 'en'), m.address));
  const h = await t.deploy(SPEC); assert.ok(!h.ok); assert.deepEqual([h.status, h.contractAddress, sent(io).length], ['already-done', m.address, 1]); assert.deepEqual(rows(await t.recover()), []);
  assert.deepEqual(said(await t.restoreBackup(f.file, f.code)), [true, 'backup-same']); assert.deepEqual(rows(await t.recover()), [], 'the same file does not bring it back'); t.stop();
  ok('landed and not told when the file was made: the other device tells the address and holds the next deploy() once; the same file again changes nothing');
}

// ---- 5. between the two writes: the state is stored, the key is not yet
{
  const { io, a, s, m } = await onItsWay(); block(io); let keys = 0; const real = s.vault.importSigningKeyRecord; rawVault(s.vault).importSigningKeyRecord = async () => { keys++; throw new Error('no space'); };
  assert.equal((await s.recover())[0].outcome, 'offline'); assert.equal(keys, 1); assert.deepEqual(await held(s, m.address), { key: null, state: m.state }); const f = made(await s.makeBackup()); rawVault(s.vault).importSigningKeyRecord = real;
  const p = await payloadOf(f); assert.deepEqual([p.contracts.length, p.signingKeys, p.deployments!.length], [1, undefined, 1]); s.stop();
  const b = new Device(io), t = await b.open(); assert.deepEqual(said(await t.restoreBackup(f.file, f.code)), [true, 'restored']); await kept(t, m); t.stop();
  const s2 = await (await a.died()).open(); assert.deepEqual(rows(s2.recovered), [['stored', 'deployed', m.address]]); await kept(s2, m); s2.stop();
  ok('made after the state was stored and before the key: both ends get the key');
}

// ---- 6. both devices ended it, then one went on: its next file is newer on the other, not a stranger
{
  const { io, s, m } = await onItsWay(); const f = made(await s.makeBackup()); const b = new Device(io), t = await b.open(); await t.restoreBackup(f.file, f.code); block(io); await s.recover(); await t.recover(); await kept(t, m); edit(io, (w) => { w.landOnSubmit = true; });
  const c = await joined(s, m.address); assert.ok((await c.vote('yes')).ok); const g = made(await s.makeBackup()); assert.deepEqual(said(await t.restoreBackup(g.file, g.code)), [true, 'restored']); assert.equal((await held(t, m.address)).state.votes, 1);
  assert.deepEqual(said(await t.restoreBackup(f.file, f.code)), [true, 'backup-same'], 'the first file holds nothing this device has not'); assert.equal((await held(t, m.address)).state.votes, 1); assert.deepEqual(said(await s.restoreBackup(f.file, f.code)), [true, 'backup-same']); s.stop(); t.stop();
  ok('settled on both devices, then used on one: its later backup is brought in on the other; the first one changes nothing any more');
}

{ // the first device still has it open when the other one's later file comes: its key, and a state that calls changed since
  const { io, a, s, m } = await onItsWay(); const f = made(await s.makeBackup()); s.stop(); const b = new Device(io), t = await b.open(); await t.restoreBackup(f.file, f.code); block(io); await t.recover(); edit(io, (w) => { w.landOnSubmit = true; });
  assert.ok((await (await joined(t, m.address)).vote('yes')).ok); const g = made(await t.makeBackup()); t.stop();
  const chain = { ...io.read().landed }; edit(io, (w) => { w.landed = {}; w.landOnSubmit = false; }); // (its indexer is behind, and its watch is off)
  const s2 = await (await a.died()).open(); assert.deepEqual(rows(s2.recovered).map((x) => x[0]), ['pending']); s2.stop(); await new Promise((r) => setTimeout(r, 25)); edit(io, (w) => { w.landed = chain; w.mempool = {}; });
  assert.deepEqual(said(await s2.restoreBackup(g.file, g.code)), [true, 'restored']); assert.equal([...a.deploys.m.values()].length, 1); assert.deepEqual(rows(await s2.recover()), [['stored', 'deployed', m.address]]); assert.deepEqual(await held(s2, m.address), { key: m.key, state: { secret: m.state.secret, votes: 1 } }); s2.stop();
  ok('a later file of the other device is restored while the first still has the deployment open: it is settled, and the newer state stays');
}

// ---- 7. refused by the wallet: it can still land, so it travels
{
  const { io, s, m } = await onItsWay({ refuse: 'after-relay' }); const f = made(await s.makeBackup()); s.stop(); const b = new Device(io), t = await b.open(); await t.restoreBackup(f.file, f.code); assert.deepEqual(rows(await t.recover()), [['pending', 'wallet-refused', m.address]]); block(io);
  const l = await t.recover(); assert.deepEqual(rows(l), [['stored', 'deployed', m.address]]); assert.equal(l[0].advice.text, at(SAY.deployRefusedLanded.en, m.address)); await kept(t, m); t.stop();
  ok('a refused deployment is in the file, and is told on the other device if it landed after all');
}

// ---- 8. something else there for that contract; another account's; another account and another network
{
  const { io, a, s, m } = await onItsWay(); const f = made(await s.makeBackup()); const b = new Device(io), t = await b.open(), wrong = { tag: 'schnorr', value: '99'.repeat(32) }; await t.vault.setSigningKey(m.address as any, wrong as any); block(io);
  const r = await t.restoreBackup(f.file, f.code); assert.equal(r.report!.rows.find((x) => x.target?.deployment)!.outcome, 'conflict'); assert.deepEqual(await held(t, m.address), { key: wrong, state: null }); assert.deepEqual(rows(await t.recover()), [['conflict', 'landed-but-changed', m.address]]); t.stop();
  const other = 'd1'.repeat(32), o = await a.open({}, { coin: () => other }); assert.deepEqual(rows(o.recovered), [['foreign', 'other-account', m.address]]); assert.deepEqual(said(await o.makeBackup()), [false, 'state-missing']); assert.deepEqual(said(await o.restoreBackup(f.file, f.code)), [false, 'backup-other-account']); o.stop();
  edit(io, (w) => { w.genesis = 'cd'.repeat(32); }); const x = await new Device(io).open(); assert.deepEqual(said(await x.restoreBackup(f.file, f.code)), [false, 'backup-other-network']); assert.deepEqual(rows(await x.recover()), []); x.stop();
  edit(io, (w) => { delete w.genesis; }); await s.recover(); edit(io, (w) => { w.landOnSubmit = false; }); s.stop();
  ok('restored where another key is stored for that contract: not replaced, a person is asked; a deployment is in its own account\'s file only, and opens on that account and network only');
}
{ // one made on another network stays behind, and the file says that something is missing
  const { io, a, s, m } = await onItsWay(); const [k, v] = [...a.deploys.m][0]; block(io); await s.recover(); await s.recover(); s.stop(); a.deploys.m.set(k, v.replaceAll(GENESIS, 'cd'.repeat(32)));
  const s2 = await a.open(); assert.deepEqual(rows(s2.recovered), [['foreign', 'other-network', m.address]]); const f = await s2.makeBackup(); leaves.push(f); assert.deepEqual([f.ok, f.advice.code, f.advice.text], [true, 'backup-partial', SAY.partialForGood.en]);
  a.deploys.m.set(k, '{broken'); assert.equal((await s2.makeBackup()).advice.text, SAY.partialForGood.en); s2.stop();
  ok('one that cannot travel (another network, a record that cannot be read): the file is made and says that something is not in it');
}

// ---- 9. all or nothing, a cut anywhere, and then the same file again: one that is open, and the mark of one that landed and was not told
for (const kind of ['open', 'landed'] as const) {
  const io = memoryWorld(), a = new Device(io), s = await a.open(); yes(await s.deploy({ ...SPEC, privateStateId: 'second' })); edit(io, (w) => { w.landOnSubmit = false; }); await s.deploy(SPEC); const m = a.made[1]; secrets.push(...a.made);
  if (kind === 'landed') { block(io); await s.recover(); } const f = made(await s.makeBackup()); s.stop(); block(io); assert.deepEqual((await payloadOf(f)).deployments!.map((e) => !!e.landed), [kind === 'landed']); let cuts = 0;
  const gone = async (t: StartSession) => { for (const x of a.made) assert.deepEqual(await held(t, x.address, x === m ? undefined : 'second'), { key: null, state: null }, 'nothing of the rest'); };
  const whole = async (t: StartSession) => { await kept(t, m); assert.deepEqual(await held(t, a.made[0].address, 'second'), { key: a.made[0].key, state: a.made[0].state }); };
  const tells = async (t: StartSession) => { const h = await t.deploy(SPEC); assert.ok(!h.ok); assert.deepEqual([h.status, h.contractAddress], ['already-done', m.address], 'and it is still told'); assert.equal(sent(io).length, 2); };
  const row = (r: RestoreResult) => r.report!.rows.find((x) => x.target?.deployment)!;
  { const b = new Device(io), t = await b.open(); b.life.on = (x) => { if (x.startsWith('deploys create')) throw new Error('no space'); }; const r = await t.restoreBackup(f.file, f.code); assert.deepEqual([said(r), r.report!.applied, row(r).outcome], [[false, 'restore-unfinished'], 'none', 'error']); await gone(t); assert.deepEqual(await t.recover(), []);
    b.life.on = undefined; assert.deepEqual(said(await t.restoreBackup(f.file, f.code)), [true, 'restored']); await whole(t); await tells(t); t.stop(); }
  { const b = new Device(io), t = await b.open(); const real = t.vault.importRecord; let n = 0; rawVault(t.vault).importRecord = async (...x: any[]) => { if (n++ === 0) throw new Error('no space'); return (real as any)(...x); }; const r = await t.restoreBackup(f.file, f.code); assert.equal(r.report!.applied, 'none'); assert.equal(b.deploys.m.size, 0); assert.equal(row(r).outcome, kind === 'open' ? 'undone' : 'not-written');
    rawVault(t.vault).importRecord = real; assert.deepEqual(said(await t.restoreBackup(f.file, f.code)), [true, 'restored']); await whole(t); t.stop(); }
  for (let k = 0; ; k++) {
    const b = new Device(io), t = await b.open(); b.life.at = b.life.steps.length + k; const r = await t.restoreBackup(f.file, f.code).catch((e) => e); leaves.push(r); t.stop(); if (!b.life.dead) { assert.ok(r.ok); break; } cuts++;
    // what a cut leaves never says more than is there: one told as stored is stored
    const b2 = await b.died(), t2 = await b2.open(); for (const x of t2.recovered) if (x.outcome === 'stored') await kept(t2, m);
    const again = await t2.restoreBackup(f.file, f.code); assert.ok(again.ok, `cut before ${k}: ${again.advice.code}`); await whole(t2); assert.equal((await t2.vault.list()).entries.length, 2); await tells(t2); t2.stop();
  }
  assert.ok(cuts > 12, String(cuts)); ok(`${kind}: a write that fails takes everything back; ${cuts} cuts, one before every write of the restore: nothing is told as stored that is not, the same file again ends it, and the landing is still told once`);
}

// ---- 10. the format: what a file may hold, an import without a journal of deployments, a file without any
{
  const { io, a, s, m } = await onItsWay(); const f = made(await s.makeBackup()), p = await payloadOf(f), [e] = p.deployments!; assert.equal(deploymentFault(e, COIN, GENESIS), null);
  const marker: JournalEntry = { ...e, landed: '2026-12-24T00:00:00.000Z', refused: '' }; delete marker.nextPrivateState; delete marker.tx; assert.equal(deploymentFault(marker, COIN, GENESIS), null); assert.equal(deploymentFault({ ...e, refused: '2026-12-24T00:00:00.000Z' }, COIN, GENESIS), null);
  const st = e.nextPrivateState as any, whole = (n: unknown) => ({ ...e, nextPrivateState: n, nextHash: stateHash(n) });
  const bad: [string, unknown][] = [['null', null], ['a call', { ...e, circuitId: 'vote' }], ['no address', { ...e, contractAddress: 'x' }], ['upper case', { ...e, contractAddress: m.address.toUpperCase() }], ['another scope', { ...e, scope: 'x' }], ['another network', { ...e, network: 'cd' }], ['nothing sent', { ...e, phase: 'built' }], ['no ids', { ...e, txIds: [] }], ['no TTL', { ...e, ttl: undefined }], ['req', { ...e, req: 'x' }],
    ['another key', { ...e, key: 'x' }], ['hash', { ...e, nextHash: 'x' }], ['no signing key', whole({ v: 1, state: st.state })], ['no state', whole({ v: 1, signingKey: st.signingKey, state: null })], ['more than that', whole({ ...st, x: 1 })], ['a marker with a key', { ...e, landed: 'x' }], ['a marker with a transaction', { ...marker, tx: e.tx }], ['moved aside', { ...e, slot: 'x' }], ['refused is no text', { ...e, refused: 1 }]];
  for (const [what, x] of bad) { assert.notEqual(deploymentFault(x, COIN, GENESIS), null, what); const t = await new Device(io).open(); const r = await t.restoreBackup(await sealPayload({ ...p, deployments: [x] } as BackupPayload, f.code), f.code); assert.deepEqual([r.ok, r.advice.code], [false, 'backup-unreadable'], what); assert.deepEqual(await t.recover(), []); t.stop(); }
  for (const list of [{}, 'x', [e, e]]) { const t = await new Device(io).open(); assert.equal((await t.restoreBackup(await sealPayload({ ...p, deployments: list } as any, f.code), f.code)).advice.code, 'backup-unreadable'); t.stop(); }
  const t = await new Device(io).open(); const anchor = { read: async () => ({ height: 3, blockHash: 'b1', chainTime: new Date().toISOString(), genesis: GENESIS }) }; const ctx = { password: f.code, vault: fromVault(t.vault), guard: { pending: () => t.guard.pending(), open: (o: any) => t.guard.open(o), reconcile: () => t.guard.reconcile() }, networkId: 'undeployed', anchor };
  const r = await importBackup(await f.file.text(), ctx as any); assert.deepEqual(r.rows.map((x) => [x.verdict, x.why, x.changed]), [['busy', 'no-deploys', false]]); leaves.push(r);
  const era = await importBackup(await f.file.text(), { ...ctx, era: 'v10', deploys: { journal: () => a.deploys, reconcile: async () => [] } } as any); assert.equal(era.rows[0].why, 'era'); const away = await importBackup(await f.file.text(), { ...ctx, contracts: ['ee'.repeat(32)], deploys: { journal: () => a.deploys, reconcile: async () => [] } } as any); assert.deepEqual([away.rows[0].verdict, away.rows[0].why], ['foreign', 'contract']);
  const x = await exportBackup({ password: f.code, vault: fromVault(s.vault), journal: a.journal, networkId: 'undeployed', anchor, partial: true }); assert.equal((await openFile(x.file, f.code)).deployments, undefined); assert.equal(x.skipped.length, 0); t.stop(); s.stop();
  ok(`format: ${bad.length + 3} payloads that are not a deployment make the whole file unreadable and write nothing; an import that has no journal of deployments, reads another era or takes other contracts says so in that row`);
}

// ---- 11. secrets
{ clean(leaves, secrets); assert.ok(secrets.length >= 10 && leaves.length > 60); ok(`no signing key and no private state in ${leaves.length} results, reports and file names`); }
{ // a contract without private state: the file carries its address and key, the other device ends it
  const io = memoryWorld(); edit(io, (w) => { w.landOnSubmit = false; }); const a = new Device(io), s = await a.open(); const r = await s.deploy({ kind: 'token', compiledContract: SPEC.compiledContract }); assert.ok(!r.ok); const [m] = a.made;
  const f = made(await s.makeBackup()); const b = new Device(io), t = await b.open(); const back = await t.restoreBackup(f.file, f.code); assert.ok(back.ok, back.advice.text); assert.equal(await t.vault.getSigningKey(m.address as any), null);
  block(io); const l = await t.recover(); assert.deepEqual([l.length, l[0].advice.code, l[0].deployment!.contractAddress], [1, 'deployed', m.address]); assert.deepEqual(await t.vault.getSigningKey(m.address as any), m.key); s.stop(); t.stop();
  ok('without private state: a file made midway carries address and key; the restored device ends the deployment and keeps the key');
}
{ // I168: the deployment landed and nobody was told (the page was closed), and a request on that contract is under way: one key in the file, not two
  const { io, a, s, m } = await onItsWay(); s.stop(); block(io); const b = await a.died(), t = await b.open(), c = await joined(t, m.address); assert.equal((await b.deploys.list()).entries.filter((x) => x.landed !== undefined).length, 1);
  const r = await c.vote('yes'); assert.ok(!r.ok); assert.equal(r.status, 'waiting', r.advice.text); const f = made(await t.makeBackup()), p = await payloadOf(f); assert.equal(p.journal.length, 1); assert.equal(p.deployments, undefined); t.stop();
  const e = new Device(io), u = await e.open(); assert.deepEqual(said(await u.restoreBackup(f.file, f.code)), [true, 'restored']); block(io); await u.recover(); const h = await held(u, m.address); assert.deepEqual(h.key, m.key); assert.equal(h.state.votes, 1); u.stop();
  ok('I168: a request on a contract whose deployment landed untold: the file is made, with the request, and another device ends it');
}
console.log(`deploy backup: ${passed} ok`);
