// start/backup.ts (I51-I53): makeBackup(), restoreBackup() and onBackup of the start path, in one process, over the fake
// world of start.fixture.ts and the real vault, guard and portable. Each device has storage of its own; the chain is shared.
//   node test/start.backup.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { MemoryLevel } from 'memory-level';
import { startCallGuard, type StartEnvironment, type StartSession, type JoinSpec, type BackupResult, type RestoreResult } from '../start/index.ts';
import { drawCode, labelOf, readCode } from '../start/code.ts';
import { sayOfReport } from '../start/backup.ts';
import { ADVICE_CODES, inMinutes, NOTE, SAY, textOf, type Advice, type AdviceCode, type Lang } from '../start/advice.ts';
import { PROGRAM } from '../start/program.ts';
import { MemoryJournalStore, keyOf } from '../src/browser.ts';
import { nodeLiveness } from '../src/index.ts';
import { isolatedLocks } from '../vault/locks.ts';
import { fromVault, inspectBackup } from '../portable/index.ts';
import { browserBundle } from '../support/browser.ts';
import { ADDR, PSID, COIN, PW, GENESIS, memoryWorld, edit, fakeChain, fakeProviders, fakeSdk, fakeFind, type Hooks, type WorldIo, rawVault, bare } from './start.fixture.ts';

let passed = 0;
const T0 = performance.now();
const ok = (msg: string) => { passed++; console.log(`ok ${msg}`); if (process.env.TIMES) console.log(`   ${((performance.now() - T0) / 1000).toFixed(1)} s`); };
const SPEC: JoinSpec = { contractAddress: ADDR, privateStateId: PSID, compiledContract: { name: 'Voting' } };
const SPEC2: JoinSpec = { ...SPEC, contractAddress: 'b2'.repeat(32) };
const SLOT = keyOf(ADDR, PSID, COIN);
const NAME = /^unit-dapp-[0-9A-HJKMNP-TV-Z]{4}-\d{4}-\d\d-\d\d-\d{4}\.cgbackup$/;
const CODE = /^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){6}$/;

// everything any device says to a log goes here too (the leak check at the end)
const logged: string[] = [];
for (const k of ['log', 'info', 'warn', 'error', 'debug'] as const) { const f = console[k]; console[k] = (...a: unknown[]) => { logged.push(a.map((x) => (x instanceof Error ? `${x.stack} ${JSON.stringify(x)}` : typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); f(...a); }; }

type Opened = StartSession & { notices: (string | null)[]; texts: (string | null)[] };
interface Device { name: string; db: MemoryLevel<string, string>; journal: MemoryJournalStore; open(hooks?: Hooks, extra?: Partial<StartEnvironment>, more?: { coin?: string; lang?: Lang; networkId?: string }): Promise<Opened> }
let nth = 0;
/** One device: storage that outlives a session. The state after a call names the device, so two devices never hold the same value by chance. */
function device(io: WorldIo, name = `D${++nth}`): Device {
  const db = new MemoryLevel<string, string>(); const journal = new MemoryJournalStore(); const locks = isolatedLocks(); // another machine: other locks
  return { name, db, journal, async open(hooks = {}, extra = {}, more = {}) {
    const h = hooks; h.nextState ??= (c: any) => ({ ...c, votes: (c?.votes ?? 0) + 1, at: `${c?.at ?? ''}${name}` });
    const providers = fakeProviders(io, h, { networkId: more.networkId ?? 'undeployed' }); if (more.coin) providers.walletProvider.getCoinPublicKey = () => more.coin!;
    const notices: (string | null)[] = [], texts: (string | null)[] = [];
    const s = await startCallGuard({ backup: 'remind', providers, name: 'unit-dapp', indexerUri: 'http://indexer.test/api/v4/graphql', lang: more.lang ?? 'en', onBackup: (a) => { notices.push(a?.code ?? null); texts.push(a?.text ?? null); } },
      { journal, liveness: nodeLiveness(), locks, levelFactory: () => db, password: () => PW, chain: fakeChain(io), sdk: fakeSdk(io, h), find: find(name), timing: { waitMs: 60, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5 }, ...extra });
    return Object.assign(s, { notices, texts });
  } };
}
/** midnight-js find writes a random signing key when none is stored: another one on every device. */
const find = (name: string) => fakeFind({ n: 0 }, { tag: 'schnorr', value: Buffer.from(name.padEnd(32, '.')).toString('hex') });
/** {min} as this file's timing makes it: a TTL of 600 s and a margin of 1 s. */
const at = (t: string) => inMinutes(t, 11);
const oneSentence = (a: Advice) => { assert.ok(a.text.length > 10 && !/[\n{}]/.test(a.text), a.text); assert.equal(a.kind, a.code === 'previous-call-open' || a.code === 'checking' ? 'auto' : 'show', a.code); };
const made = (r: BackupResult) => { oneSentence(r.advice); assert.ok(r.ok, r.advice.text + String((r as any).error ?? '')); return r as Extract<BackupResult, { ok: true }>; };
const said = (r: BackupResult | RestoreResult) => { oneSentence(r.advice); return [r.ok, r.advice.code]; };
const settled = async (s: Opened) => { for (let i = 0, n = -1; i < 40; i++) { await new Promise((r) => setTimeout(r, 10)); if (n === s.notices.length && i > 4) return s.notices; n = s.notices.length; } return s.notices; };
const state = (s: StartSession, a = ADDR) => s.vault.forContract(a).get(PSID) as Promise<any>;
const joined = async (s: StartSession, spec = SPEC) => { const j = await s.join(spec); assert.ok(j.ok, j.ok ? '' : j.advice.text); return (j as any).contract.callTx as Record<string, (...a: unknown[]) => Promise<any>>; };
const newcomer = async (s: StartSession, spec = SPEC, secret = 'mine') => { const j = await s.joinAsNew(spec, { votes: 0, secret }); assert.ok(j.ok); return (j as any).contract.callTx as Record<string, (...a: unknown[]) => Promise<any>>; };

// ---- 1. the code
{
  const codes: string[] = []; for (let i = 0; i < 12; i++) codes.push(await drawCode());
  assert.equal(new Set(codes).size, codes.length); for (const c of codes) assert.match(c, CODE);
  assert.equal(new Set(codes.join('').replaceAll('-', '')).size, 32, 'the whole alphabet turns up');
  assert.ok(codes.some((c) => c.includes('0')) && codes.some((c) => c.includes('1')));
  for (const c of codes) { const bare = c.replaceAll('-', '');
  for (const typed of [c, c.toLowerCase(), bare, ` ${c.replaceAll('-', ' ')}\n`, c.replaceAll('-', ' – '), bare.replaceAll('0', 'o').replaceAll('1', 'l'), bare.replaceAll('0', 'O').replaceAll('1', 'I'), bare.replace(/(.{7})/g, '$1\n'),
    [...c].map((x) => (/[0-9A-Z]/.test(x) ? String.fromCharCode(x.charCodeAt(0) + 0xfee0) : x)).join(''), c.replaceAll('-', '−')]) assert.equal(await readCode(typed), c, JSON.stringify(typed)); }
  let typos = 0, passedBy = 0;
  for (const code of codes.slice(0, 4)) {
    const s = code.replaceAll('-', '');
    for (let i = 0; i < s.length; i++) {
      const wrong = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'.replace(s[i], '')[randomInt(31)];
      for (const t of [s.slice(0, i) + wrong + s.slice(i + 1), s.slice(0, i) + s.slice(i + 1), ...(i && s[i] !== s[i - 1] ? [s.slice(0, i - 1) + s[i] + s[i - 1] + s.slice(i + 1)] : [])]) { typos++; if (await readCode(t) !== null) passedBy++; }
    }
  }
  assert.ok(passedBy <= 1, `${passedBy} of ${typos} typing mistakes passed the check characters`); // each passes once in 2^20
  for (const x of [undefined, null, 7, '', 'U'.repeat(28), 'x'.repeat(5000), {}]) assert.equal(await readCode(x), null);
  ok(`I52: the code: 7 groups of 4, 120 random bits + 4 check characters, no I L O U; case, spaces, line breaks, any dash, full-width letters, O for 0 and I / l for 1 are read as the same; ${typos} typing mistakes (wrong, missing or swapped character): ${passedBy} pass`);
}

// ---- 2. the notice, the first file, one code for the device
const io = memoryWorld();
const A = device(io, 'A'); let fileA: File, codeA = '', a = await A.open();
{
  assert.deepEqual(await settled(a), [], 'nothing stored: nothing to say');
  assert.deepEqual(said(await a.makeBackup()), [false, 'state-missing'], 'nothing to back up');
  const call = await newcomer(a);
  assert.deepEqual(await settled(a), ['backup-missing'], 'right after taking part'); assert.equal(a.texts[0], textOf('backup-missing', 'en'));
  const b1 = made(await a.makeBackup()); codeA = b1.code;
  assert.equal(b1.advice.code, 'backup-made'); assert.match(b1.code, CODE); assert.ok(b1.file instanceof File); assert.match(b1.file.name, NAME); assert.equal(b1.file.name.split('-')[2], await labelOf(codeA));
  assert.deepEqual(await settled(a), ['backup-missing', null]);
  assert.ok((await call.vote('yes')).ok); assert.deepEqual(await settled(a), ['backup-missing', null, 'backup-stale'], 'the stored state changed: the file is old');
  assert.ok((await call.vote('no')).ok); assert.deepEqual((await settled(a)).slice(3), ['backup-stale'], 'and again after the next change');
  const b2 = made(await a.makeBackup()); fileA = b2.file; assert.equal(b2.code, codeA, 'the same code, not a new one'); assert.equal((await settled(a)).at(-1), null);
  a.stop(); a = await A.open(); assert.deepEqual(await settled(a), [], 'a reload: the file still holds everything');
  assert.equal(made(await a.makeBackup()).code, codeA, 'and the code is kept across a reload');
  const other = device(io, 'A2'); const t1 = await other.open(), t2 = await other.open(); await newcomer(t1);
  const [x, y] = await Promise.all([t1.makeBackup(), t2.makeBackup()]); assert.equal(made(x).code, made(y).code, 'two tabs making the first file at once: one code'); assert.notEqual(made(x).code, codeA, 'another device draws its own'); t1.stop(); t2.stop();
  ok('I51: nothing stored -> no notice, no file (state-missing); after joinAsNew -> backup-missing; a file -> null; after every stored change -> backup-stale; the same code for every file, after a reload and from two tabs at once');
}

// ---- 3. another device: restore, join, the code goes along
/** Without the sentence on when the file was made (I273). */
const unmade = (t: string) => { const m = t.replace(/ This data comes from a backup made on [^;]+; requests made after that may be missing from it\./, ''); assert.notEqual(m, t, t); return m; };
let fileMid: File; const B = device(io, 'B');
{
  const b = await B.open(); const j = await b.join(SPEC); assert.ok(!j.ok && j.advice.code === 'state-missing'); if (!j.ok) assert.match(j.advice.text, /restore your backup first, with the file or the recovery code; join as new only if/);
  assert.deepEqual(said(await b.makeBackup()), [false, 'state-missing'], 'no file, so no code of its own either (seen below: it takes over the one it restores with)');
  const r = await b.restoreBackup(fileA!, codeA.toLowerCase().replaceAll('-', ' ')); assert.deepEqual(said(r), [true, 'restored']); assert.ok(r.advice.text.startsWith(`${textOf('restored', 'en')} This data comes from a backup made on `) && r.advice.text.endsWith('; requests made after that may be missing from it.'), r.advice.text); /* I273, and no other note */
  assert.deepEqual(await state(b), await state(a)); assert.deepEqual(await b.vault.getSigningKey(ADDR), await a.vault.getSigningKey(ADDR), 'the contract signing key too');
  const call = await joined(b); assert.deepEqual(await settled(b), [], 'the file it was restored from holds everything: no notice');
  assert.deepEqual(await b.vault.getSigningKey(ADDR), await a.vault.getSigningKey(ADDR), 'join kept the restored key');
  assert.deepEqual(said(await b.restoreBackup(fileA!, codeA)), [true, 'backup-same'], 'the file again: a way to check a file and its code');
  assert.ok((await call.vote('yes')).ok); assert.deepEqual(await settled(b), ['backup-stale']);
  const mine = made(await b.makeBackup()); assert.equal(mine.code, codeA, 'this device goes on with the code it restored with');
  // the newer file onto the device it came from, which did nothing since; then the old file there
  assert.deepEqual(said(await a.restoreBackup(mine.file, codeA)), [true, 'restored'], 'a later point of the same history'); assert.deepEqual(await state(a), await state(b));
  assert.deepEqual(said(await a.restoreBackup(fileA!, codeA)), [true, 'backup-older']); assert.deepEqual(await state(a), await state(b), 'an older file changes nothing'); assert.deepEqual((await settled(a)).filter(Boolean), [], 'nor what the newer file is known to hold');
  // both used now: they part, and neither file overwrites the other
  await (await joined(a)).vote('yes'); await (await joined(b)).vote('yes');
  const [sa, sb] = [await state(a), await state(b)]; assert.notDeepEqual(sa, sb);
  const [fa, fb] = [made(await a.makeBackup()), made(await b.makeBackup())];
  assert.deepEqual(said(await a.restoreBackup(fb.file, codeA)), [false, 'backup-parted']); assert.deepEqual(said(await b.restoreBackup(fa.file, codeA)), [false, 'backup-parted']);
  assert.deepEqual([await state(a), await state(b)], [sa, sb], 'nothing overwritten');
  b.stop();
  ok("I53: another device: restore -> state and signing key as they were, join works, no notice, the next file has the SAME code; the same file again -> backup-same; the other device's later file -> restored, an older file -> backup-older; one backup on two devices, both used -> backup-parted on both, nothing overwritten");
}

// ---- 4. the middle of a call: a file made after the submit, the device gone, the block after, another device
{
  const w = memoryWorld(); const D = device(w), E = device(w), F = device(w);
  const PAID = [{ no: 2n ** 70n, tag: new Uint8Array([7]) }], d = await D.open({ returns: { value: PAID }, bytes: true }); const call = await newcomer(d); edit(w, (x) => { x.landOnSubmit = false; });
  const r = await call.vote('yes'); assert.equal(r.status, 'waiting');
  const mid = made(await d.makeBackup()); fileMid = mid.file;
  assert.equal((await settled(d)).at(-1), null, 'the file leads to the state this call will store'); d.stop(); // gone
  const f = await F.open({ bytes: true }); for (const what of ['before the block', 'and again: the same open call, once']) { const t = bare((await f.restoreBackup(mid.file, mid.code)).advice.text); assert.equal(what === 'before the block' ? unmade(t) : t, `${textOf('restored', 'en')} ${SAY.carriedUnsent.en}`, `${what} (I602)`); }
  { const [r0] = await f.recover(); assert.deepEqual([r0.advice.code, r0.sendAgain, r0.advice.text.startsWith(SAY.carriedUnsent.en)], ['checking', true, true], 'I152: which request, and that pressing it goes on with it'); }
  const fcall = await joined(f); { const other = await fcall.vote('no'); assert.deepEqual([other.ok, other.advice.code, other.sendAgain, [9, 10, 11].some((m) => other.advice.text === inMinutes(SAY.carriedUnsentOther.en, m))], [false, 'previous-call-open', false, true], other.advice.text); }
  const held = await fcall.vote('yes'); assert.deepEqual([held.ok, held.status, held.sendAgain, held.advice.text], [false, 'waiting', false, SAY.sentOn.en], 'I152: pressed again there: the same transaction goes on, no new one, and that is what it says');
  assert.equal(Object.keys(w.read().mempool).length, 1, 'one transaction');
  edit(w, (x) => { for (const id of Object.keys(x.mempool)) x.landed[id] = 9; x.mempool = {}; x.landOnSubmit = true; });
  { const d2 = await D.open(); assert.equal((await state(d2)).votes, 1); assert.deepEqual(await settled(d2), [], 'the device itself: the state this call stored is in reach of that file, no reminder'); d2.stop(); }
  const e = await E.open(); const re = await e.restoreBackup(mid.file, mid.code); assert.deepEqual(said(re), [true, 'restored']); assert.equal(unmade(re.advice.text), textOf('restored', 'en')); // after the block
  assert.equal((await state(e)).votes, 1, 'the interrupted call is finished on the new device'); assert.deepEqual((await e.recover()).map((x) => x.result), [PAID], 'I55: with what the circuit returned'); assert.deepEqual(await settled(e), [], 'the file led there: no notice');
  const ecall = await joined(e); const again = await ecall.vote('yes'); assert.deepEqual([again.ok, again.status], [false, 'already-done'], 'nobody was told there: the next press of this circuit stops once'); assert.ok((await ecall.vote('yes')).ok);
  assert.deepEqual((await f.recover()).map((x) => [x.advice.code, x.result]), [['saved', PAID]]); assert.equal((await state(f)).votes, 1); assert.equal(Object.keys(w.read().landed).length, 2);
  // never landed: the file holds the state before the call; the time passes; dropped, nothing invented
  const g = device(w), gs = await g.open(); const w2 = w.read().landed; edit(w, (x) => { x.landed = {}; x.chainTime += 3_600_000; });
  assert.deepEqual(said(await gs.restoreBackup(mid.file, mid.code)), [true, 'restored']); assert.equal((await state(gs)).votes, 0); assert.equal((await gs.guard.pending()).entries.length, 0); edit(w, (x) => { x.landed = w2; });
  e.stop(); f.stop(); gs.stop();
  ok('I51: a file made between the submit and the block, the device gone: restored before the block -> the call stays open there, a second press is not sent, saved when it lands; restored after the block -> the state is the next one at once; never landed -> the state before it. One transaction');
}

// ---- 5. what a person can get wrong; nothing changes, one recommendation each
{
  const D = device(io), d = await D.open(); await newcomer(d, SPEC, 'other'); const before = JSON.stringify([await state(d), (await D.db.keys().all()).filter((k) => !k.includes('cg~r~'))]);
  const text = await fileA!.text(), foreign = await drawCode(), film = { size: 3e9, read: 0, slice() { return { text: async () => '' }; }, async text() { this.read++; return ''; } }, rows: [string, unknown, unknown, AdviceCode][] = [
    ['a typing mistake', fileA!, codeA.replace(/^./, (c) => (c === '7' ? '8' : '7')), 'backup-code-typo'], ['no code', fileA!, '', 'backup-code-typo'], ['no code at all', fileA!, undefined, 'backup-code-typo'],
    ["another file's code", fileA!, foreign, 'backup-code-other'], ['a damaged file', new File([text.replace(/("data\\":\\")(.{40})/, (_m, p, q) => p + [...q].reverse().join(''))], 'x.cgbackup'), codeA, 'backup-code-other'],
    ['a cut-off file', new File([text.slice(0, -200)], 'x.cgbackup'), codeA, 'backup-unreadable'], ['a picture', new File([new Uint8Array(4000)], 'x.png'), codeA, 'backup-unreadable'], ['an empty file', new File([], 'x'), codeA, 'backup-unreadable'],
    ['no file', undefined, codeA, 'backup-unreadable'], ['no file (null)', null, codeA, 'backup-unreadable'], ['a file that cannot be read', { size: 1, slice: () => ({ text: async () => { throw new Error('gone'); } }), text: async () => '' }, codeA, 'backup-unreadable'],
    ['a film', film, codeA, 'backup-unreadable'],
  ];
  for (const [what, f, c, code] of rows) { const r = await d.restoreBackup(f as File, c as string); assert.deepEqual(said(r), [false, code], what); assert.equal(JSON.stringify([await state(d), (await D.db.keys().all()).filter((k) => !k.includes('cg~r~'))]), JSON.stringify([JSON.parse(before)[0], JSON.parse(before)[1]]), what); }
  assert.equal(film.read, 0, 'not read'); { let whole = 0; const pic = new File([new Uint8Array(4000)], 'x.png'); pic.text = async () => { whole++; return ''; }; await d.restoreBackup(pic, codeA); assert.equal(whole, 0, 'told from its first bytes'); }
  assert.equal((await d.restoreBackup('﻿' + text, codeA)).advice.code, 'restored', 'a text with a byte order mark opens; this device joined as new by mistake and did nothing since: the file takes its place'); assert.notEqual((await state(d)).secret, 'other');
  assert.deepEqual(Object.values((await d.vault.record<any>('fresh')).made).map((x: any) => x.was?.secret), ['other'], 'what was there is kept'); await joined(d);
  { // the same press after a request of its own landed, or after the app changed the state: that one went another way
    for (const how of ['a request', 'the app'] as const) {
      const u = await device(memoryWorld()).open(), calls = await newcomer(u, SPEC, 'other');
      if (how === 'a request') assert.ok((await calls.vote('yes')).ok); else await u.vault.update(ADDR, PSID, (s: any) => ({ ...s, votes: 0, secret: 'other', note: 1 }));
      assert.equal((await u.restoreBackup(text, codeA)).advice.code, 'backup-parted', how); assert.equal((await state(u)).secret, 'other');
      assert.equal(made(await u.makeBackup()).code === codeA, false, 'a file that was not taken does not change the code'); u.stop();
    }
  }
  d.stop();
  const alien = device(io), al = await alien.open({}, {}, { coin: 'dd'.repeat(32) }); assert.deepEqual(said(await al.restoreBackup(fileA!, codeA)), [false, 'backup-other-account']); al.stop();
  const net = device(io), ns = await net.open({}, {}, { networkId: 'preview' }); const rn = await ns.restoreBackup(fileA!, codeA); assert.deepEqual(said(rn), [false, 'backup-other-network']); assert.match(rn.advice.text, /switch the wallet to that network/); ns.stop();
  const wr = memoryWorld(); edit(wr, (x) => { x.genesis = 'cd'.repeat(32); }); const rs = await device(wr).open(); const rr = await rs.restoreBackup(fileA!, codeA); assert.deepEqual(said(rr), [false, 'backup-other-network']); assert.equal(rr.advice.text, SAY.networkRestarted.en); rs.stop();
  const off = device(io), os = await off.open(); await newcomer(os); edit(io, (x) => { x.offline = true; });
  { const r = await os.restoreBackup(fileA!, codeA), m = await os.makeBackup(); for (const x of [r, m]) assert.deepEqual([...said(x), x.advice.text], [false, 'network-down', SAY.downNow.en], 'I631'); } assert.deepEqual(said(await os.restoreBackup(fileA!, foreign)), [false, 'backup-code-other'], 'the code is checked without a connection');
  edit(io, (x) => { x.offline = false; }); assert.equal((await os.vault.record<any>('backup'))?.restoring, undefined); os.stop();
  ok(`I53: ${rows.length} wrong files and codes (typing mistake / another file's code / not a backup file told apart; a 3 GB film is not read), another account, another network, a network started over, no connection: one recommendation each, nothing changed; joined as new by mistake: the file takes its place while nothing was done with the new state, and is backup-parted after`);
}

// ---- 6. a call that is not settled: told, never a file that looks whole
{
  const w = memoryWorld(); const D = device(w); const hooks: Hooks = {}; const d = await D.open(hooks); const call = await newcomer(d); edit(w, (x) => { x.landOnSubmit = false; });
  hooks.refuse = 'before'; assert.equal((await call.vote('yes')).status, 'refused'); delete hooks.refuse;
  // I151: a refused call travels: the file is whole, the restored device presses on and hears of nothing that is under way
  const whole = made(await d.makeBackup()); assert.equal(whole.advice.code, 'backup-made'); assert.equal((await settled(d)).at(-1), null);
  { const T = device(w), t = await T.open(); const x = await t.restoreBackup(whole.file, whole.code); assert.deepEqual(said(x), [true, 'restored']); assert.equal(unmade(x.advice.text), textOf('restored', 'en'));
    const [e] = (await T.journal.list()).entries; assert.ok(e.refused && e.key === SLOT && e.id === (await D.journal.list()).entries[0].id, 'watched here too'); assert.equal((await state(t)).votes, 0);
    const again = await (await joined(t)).vote('no'); assert.notEqual(again.advice.code, 'previous-call-open', again.advice.text); assert.ok((await T.journal.list()).entries.some((y) => y.id === e.id && y.slot === SLOT), 'stepped aside, still watched'); t.stop(); }
  // a call that is being made this moment has nothing to carry yet
  const refused = (await D.journal.list()).entries[0], { refused: _r, txIds: _t, ttl: _l, ...making } = refused as any;
  await D.journal.remove(refused.key, refused.id); await D.journal.create({ ...making, phase: 'built' });
  let r = await d.makeBackup(); assert.deepEqual(said(r), [false, 'previous-call-open']); assert.equal(r.advice.text, SAY.backupHeldUnsent.en, 'the only state is held: no file, and where it ends (I603: nothing was handed over, so no time)');
  await newcomer(d, SPEC2); const part = made(await d.makeBackup()); assert.equal(part.advice.code, 'backup-partial'); assert.equal(part.advice.text, SAY.partialUnsent.en); assert.equal((await settled(d)).at(-1), 'backup-stale', 'the notice stays: that file does not hold everything');
  { const t = await device(w).open(); const x = await t.restoreBackup(part.file, part.code); assert.deepEqual(said(x), [true, 'restored']); assert.deepEqual([await state(t), (await state(t, SPEC2.contractAddress)).votes], [null, 0]); t.stop(); }
  edit(w, (x) => { x.chainTime += 3_600_000; }); await d.recover(); assert.equal(made(await d.makeBackup()).advice.code, 'backup-made', 'nothing is held any more: a whole file'); assert.equal((await settled(d)).at(-1), null);
  // a refused call that landed and was not told: the file holds it and says so; a restore onto that device tells first
  edit(w, (x) => { x.landOnSubmit = true; }); hooks.refuse = 'after-relay'; await call.vote('no'); delete hooks.refuse; await d.recover();
  const u = made(await d.makeBackup()); assert.equal(u.advice.text, `${textOf('backup-made', 'en')} ${NOTE.untold.en}`); assert.equal((await state(d)).votes, 1);
  r = await d.restoreBackup(u.file, u.code) as any; assert.deepEqual(said(r), [false, 'refused-landed']); assert.equal(r.advice.text, SAY.refusedLandedFirst.en);
  assert.deepEqual(said(await d.restoreBackup(u.file, u.code)), [true, 'backup-same'], 'told by that result: the next one goes on');
  // an entry nobody can read, a call of another network, a value no file can hold
  const e = { ...(await (async () => { edit(w, (x) => { x.landOnSubmit = false; }); await (await joined(d)).vote('yes'); return (await D.journal.list()).entries[0]; })()) };
  await D.journal.put({ ...e, network: 'ee'.repeat(32) }); r = await d.makeBackup(); assert.equal(made(r).advice.text, SAY.partialForGood.en); await D.journal.remove(e.key, e.id).catch(() => {});
  d.stop();
  const O = device(w), o = await O.open(); await Object.getPrototypeOf(o.vault).forContract(ADDR).set(PSID, { odd: { a: undefined } }); /* (as midnight-js stores what a landed call led to; the app's own way refuses it: V-I20) */ const no = await o.makeBackup(); assert.deepEqual(said(no), [false, 'backup-failed']); assert.equal(no.advice.text, SAY.notForBackup.en); await newcomer(o, SPEC2); assert.equal(made(await o.makeBackup()).advice.text, SAY.partialForGood.en); assert.equal((await settled(o)).at(-1), null, 'no endless reminder about what no file can hold'); o.stop();
  // a restore while a call is being built in another tab, and two restores at once
  const wb = memoryWorld(), P = device(wb); let go = () => {}; const p1 = await P.open({ beforeSubmit: () => {} }), p2 = await P.open(); const pc = await newcomer(p1); const f1 = made(await p1.makeBackup());
  (p1.providers.midnightProvider as any).submitTx = async () => { await new Promise<void>((x) => { go = x; }); throw new Error('no'); };
  const running = pc.vote('yes'); for (let i = 0; i < 200 && !(await P.journal.list()).entries.some((x) => x.phase === 'submitting'); i++) await new Promise((x) => setTimeout(x, 5));
  r = await p2.restoreBackup(f1.file, f1.code) as any; assert.deepEqual(said(r), [false, 'previous-call-open']); assert.equal(r.advice.text, SAY.restoreHeld.en); go(); await running;
  const Q = device(wb), q1 = await Q.open(), q2 = await Q.open(); const both = await Promise.all([q1.restoreBackup(f1.file, f1.code), q2.restoreBackup(f1.file, f1.code)]);
  assert.deepEqual(both.map((x) => x.advice.code).sort(), ['previous-call-open', 'restored']); assert.deepEqual(said(await q2.restoreBackup(f1.file, f1.code)), [true, 'backup-same']);
  for (const s of [p1, p2, q1, q2]) s.stop();
  ok('I51: a refused call that may still land: no file when nothing else is stored, else backup-partial and the reminder stays; whole again once it cannot land; a refused call that landed untold: the file says so, a restore there tells it first; a call of another network, a value no file can hold: keep this device; a restore beside a running call, or two at once: one waits');
}

// ---- 7. two codes: a device that has handed out its own keeps it, and says so
{
  const w = memoryWorld(); const D = device(w), E = device(w); const d = await D.open(), e = await E.open(); await newcomer(d); await newcomer(e, SPEC2);
  const fd = made(await d.makeBackup()), fe = made(await e.makeBackup()); assert.notEqual(fd.code, fe.code);
  const r = await e.restoreBackup(fd.file, fd.code); assert.deepEqual(said(r), [true, 'restored']); assert.equal(unmade(r.advice.text), `${textOf('restored', 'en')} ${NOTE.ownCode.en}`);
  const all = made(await e.makeBackup()); assert.equal(all.code, fe.code); assert.equal((await settled(e)).at(-1), null, 'one file for both contracts');
  const n = await device(w).open(); assert.deepEqual(said(await n.restoreBackup(all.file, fe.code)), [true, 'restored']); assert.deepEqual([(await state(n)).votes, (await state(n, SPEC2.contractAddress)).votes], [0, 0]); n.stop();
  // a file with nothing for the contract this page uses (another app's, another contract's): taken in, and said; the right one after it
  { const p = await device(w).open(); assert.equal((await p.join(SPEC2) as any).advice.code, 'state-missing'); const x = await p.restoreBackup(fd.file, fd.code); assert.deepEqual(said(x), [true, 'restored']); assert.equal(unmade(x.advice.text), SAY.restoredOther.en);
    const y = await p.restoreBackup(fe.file, fe.code); assert.ok(y.advice.text.startsWith(textOf('restored', 'en'))); assert.ok((await p.join(SPEC2)).ok); assert.ok((await p.join(SPEC)).ok); p.stop(); }
  // another signing key on the device for the same contract: the state comes, the key stays, and it is said
  const G = device(w), g = await G.open(); await newcomer(g, { ...SPEC, privateStateId: 'someone' }); const key = await g.vault.getSigningKey(ADDR);
  const k = await g.restoreBackup(fd.file, fd.code); assert.deepEqual(said(k), [true, 'restored']); assert.equal(unmade(k.advice.text), `${textOf('restored', 'en')} ${NOTE.otherKey.en}`); assert.deepEqual(await g.vault.getSigningKey(ADDR), key); assert.deepEqual(await state(g), await state(d));
  d.stop(); e.stop(); g.stop();
  ok("I52: a device that made files with its own code keeps it after restoring another device's file, both files stay openable, and the sentence says which code is for what; another signing key on the device is not replaced, and that is said; a file with nothing for the contract this page asked for says so");
}

// ---- 8. a write that fails half-way: put back (all or nothing), the same file again finishes; a mark without a running restore is a cut
{
  const w = memoryWorld(); const D = device(w); const d = await D.open(); await newcomer(d); await newcomer(d, SPEC2); const f = made(await d.makeBackup()); d.stop();
  const E = device(w), e = await E.open(); const v = rawVault(e.vault), real = v.importRecord; let n = 0; v.importRecord = async (...x: unknown[]) => { if (++n === 2) throw new Error('disk full'); return real(...x); };
  const r = await e.restoreBackup(f.file, f.code); assert.deepEqual(said(r), [false, 'restore-unfinished']); assert.equal(r.report!.applied, 'none'); assert.deepEqual([await state(e), await state(e, SPEC2.contractAddress)], [null, null]);
  assert.equal((await e.vault.record<any>('backup')).restoring, undefined, 'all put back: no mark'); v.importRecord = real;
  // the page dies in the middle: the mark is there and nobody restores
  await e.vault.record<any>('backup', (k) => ({ ...(k ?? { v: 1 }), restoring: { code: f.code, keys: [SLOT] } })); e.stop(); const e2 = await E.open(); assert.deepEqual(await settled(e2), ['restore-unfinished']);
  const j = await e2.join(SPEC); assert.ok(!j.ok && j.advice.code === 'restore-unfinished', 'join: not "are you new here?"');
  assert.deepEqual(said(await e2.restoreBackup(fileA!, await drawCode())), [false, 'backup-code-other']); assert.ok((await e2.vault.record<any>('backup')).restoring, 'a file that did nothing does not end it');
  assert.deepEqual(said(await e2.restoreBackup(f.file, f.code)), [true, 'restored']); assert.ok((await e2.join(SPEC)).ok); assert.equal((await settled(e2)).at(-1), null); e2.stop();
  // the person goes on as new instead: the reminder ends; the code they typed is this device's
  const G = device(w), g0 = await G.open(); await g0.vault.record<any>('backup', () => ({ v: 1, restoring: { code: f.code, keys: [SLOT] } })); g0.stop(); const g = await G.open(); await newcomer(g); assert.deepEqual((await settled(g)).filter((x, i, all) => i === 0 || x !== all[i - 1]), ['restore-unfinished', 'backup-missing'], 'twice when a look fell between the new state and its signing key: another content, the same sentence'); assert.equal(made(await g.makeBackup()).code, f.code); g.stop();
  // a part is written and cannot be put back: it stays marked, the device goes on with that file's code, the same file ends it
  { const h = await device(w).open(); const vh = rawVault(h.vault), keepReal = vh.importRecord; let k = 0; vh.importRecord = async (...x: unknown[]) => { if (++k > 1) throw new Error('disk full'); return keepReal(...x); };
    const p = await h.restoreBackup(f.file, f.code); assert.deepEqual([...said(p), p.report!.applied], [false, 'restore-unfinished', 'partial']); vh.importRecord = keepReal;
    assert.equal((await settled(h)).at(-1), 'restore-unfinished'); const part = made(await h.makeBackup()); assert.equal(part.code, f.code, 'no second code');
    assert.equal((await settled(h)).at(-1), 'restore-unfinished', 'a file of the part does not end the reminder'); assert.deepEqual(said(await h.restoreBackup(f.file, f.code)), [true, 'restored']); assert.equal((await settled(h)).at(-1), null); assert.deepEqual([(await state(h)).votes, (await state(h, SPEC2.contractAddress)).votes], [0, 0]); h.stop(); }
  // the same in the middle of a call: the carried call is journaled, its state is not there: not "a value changed elsewhere"
  { const m = memoryWorld(), src = await device(m).open(), sc = await newcomer(src); edit(m, (x) => { x.landOnSubmit = false; }); await sc.vote('yes'); const mid = made(await src.makeBackup()); src.stop();
    const H = device(m), h = await H.open(); const vh = rawVault(h.vault), keepReal = vh.importRecord; vh.importRecord = async () => { throw new Error('disk full'); };
    const p = await h.restoreBackup(mid.file, mid.code); assert.deepEqual([...said(p), p.report!.applied], [false, 'restore-unfinished', 'partial']); h.stop();
    edit(m, (x) => { for (const id of Object.keys(x.mempool)) x.landed[id] = 9; x.mempool = {}; x.landOnSubmit = true; });
    const h2 = await H.open(); assert.deepEqual(h2.recovered.map((x) => [x.outcome, x.advice.code, x.sendAgain]), [['conflict', 'restore-unfinished', false]]); assert.deepEqual(await settled(h2), ['restore-unfinished']);
    assert.deepEqual(said(await h2.restoreBackup(mid.file, mid.code)), [true, 'restored']); assert.equal((await state(h2)).votes, 1); assert.ok((await h2.join(SPEC)).ok); h2.stop(); }
  // I475: the other device went on before this one was opened again: what it wrote later has that call done, and the record the cut-off restore left here is not in its way. A file from before is no such thing
  for (const more of [0, 1]) { const m = memoryWorld(), src = await device(m).open(), sc = await newcomer(src), early = made(await src.makeBackup()); edit(m, (x) => { x.landOnSubmit = false; }); await sc.vote('yes'); const mid = made(await src.makeBackup());
    const H = device(m), h = await H.open(); const vh = rawVault(h.vault), keepReal = vh.importRecord; vh.importRecord = async () => { throw new Error('disk full'); }; assert.deepEqual(said(await h.restoreBackup(mid.file, mid.code)), [false, 'restore-unfinished']); vh.importRecord = keepReal; h.stop();
    edit(m, (x) => { for (const id of Object.keys(x.mempool)) x.landed[id] = 9; x.mempool = {}; x.landOnSubmit = true; }); await src.recover(); for (let i = 0; i < more; i++) assert.ok((await sc.vote('no')).ok); const later = made(await src.makeBackup()); assert.equal((await state(src)).votes, 1 + more); src.stop();
    const h2 = await H.open(); assert.deepEqual(said(await h2.restoreBackup(early.file, early.code)), [false, 'restore-unfinished']); assert.equal((await h2.recover())[0]?.advice.code, 'restore-unfinished', 'the record is still there');
    assert.deepEqual(said(await h2.restoreBackup(later.file, later.code)), [true, 'restored'], `I475, ${more} more`); assert.equal((await state(h2)).votes, 1 + more); assert.equal((await h2.vault.record<any>('backup')).restoring, undefined); assert.deepEqual((await h2.recover()).filter((x) => x.outcome === 'conflict'), []); assert.ok((await h2.join(SPEC)).ok); h2.stop(); }
  // a call pressed while a restore runs waits for it, and starts from what it brought
  { const m = memoryWorld(), src = await device(m).open(), sc = await newcomer(src), H = device(m); let gate: Promise<void> | undefined, atGate = () => {}; const chain = fakeChain(m), anchor = chain.anchor;
    const h = await H.open({}, { chain: { ...chain, anchor: async () => { if (gate) { atGate(); await gate; } return anchor(); } } }); const first = made(await src.makeBackup()); assert.deepEqual(said(await h.restoreBackup(first.file, first.code)), [true, 'restored']); const hc = await joined(h);
    await sc.vote('yes'); const later = made(await src.makeBackup()); src.stop(); const n = Object.keys(m.read().landed).length;
    let open = () => {}; gate = new Promise((r) => { open = r; }); const reached = new Promise<void>((r) => { atGate = r; }); const restoring = h.restoreBackup(later.file, later.code); await reached;
    const pressed = hc.vote('no'); await new Promise((r) => setTimeout(r, 40)); assert.equal(Object.keys(m.read().landed).length, n, 'nothing is sent while a restore runs'); gate = undefined; open();
    assert.deepEqual(said(await restoring), [true, 'restored']); assert.ok((await pressed).ok); assert.deepEqual((await state(h)).votes, 2); h.stop(); }
  ok('I53: a write that fails half-way -> restore-unfinished, both contracts put back; what cannot be put back stays marked and the same file ends it, also with a carried call; a call pressed during a restore waits for it; a restore cut off by a closed page -> the notice and join() say restore-unfinished until the same file went through (or the person joined as new)');
}

// ---- 8b. independent review 2026-12-23
{ // two wallet accounts in one browser: a code each, a file each, told apart by the name; neither file holds anything of the other
  const w = memoryWorld(), D = device(w), other = 'dd'.repeat(32); const a1 = await D.open(), a2 = await D.open({}, {}, { coin: other });
  await newcomer(a1, SPEC, 'of one'); await newcomer(a2, SPEC, 'of two'); const f1 = made(await a1.makeBackup()), f2 = made(await a2.makeBackup()); assert.notEqual(f1.code, f2.code, 'a code per account');
  const label = (f: File) => f.name.split('-')[2]; assert.notEqual(label(f1.file), label(f2.file)); assert.equal(label(made(await a1.makeBackup()).file), label(f1.file)); for (const f of [f1, f2]) { assert.match(f.file.name, NAME); for (const c of [other.slice(0, 4), COIN.slice(0, 4), ...f.code.split('-')]) assert.notEqual(label(f.file).toLowerCase(), c.toLowerCase()); }
  assert.deepEqual([await settled(a1), await settled(a2)].map((x) => x.at(-1)), [null, null]); assert.deepEqual(said(await a2.restoreBackup(f1.file, f1.code)), [false, 'backup-other-account']); assert.equal((await state(a2)).secret, 'of two');
  const E = device(w), e1 = await E.open(); assert.deepEqual(said(await e1.restoreBackup(f1.file, f2.code)), [false, 'backup-code-other']); assert.match((await e1.restoreBackup(f1.file, f2.code)).advice.text, /Each wallet account has its own code/);
  assert.deepEqual(said(await e1.restoreBackup(f1.file, f1.code)), [true, 'restored']); assert.equal((await state(e1)).secret, 'of one'); assert.equal(label(made(await e1.makeBackup()).file), label(f1.file), 'the same code, the same four characters on the new device');
  const e2 = await E.open({}, {}, { coin: other }); assert.equal((await e2.join(SPEC) as any).advice.code, 'state-missing', 'one file does not bring the other account');
  const g1 = await device(w).open(); await newcomer(g1, SPEC, 'of one, apart'); assert.notEqual(label(made(await g1.makeBackup()).file), label(f1.file), 'the characters go with the code, not with the account'); for (const x of [a1, a2, e1, e2, g1]) x.stop();
  ok('I52: two wallet accounts in one browser: a recovery code and a file each, four characters in the file name tell them apart (the same on another device, no part of the account or the code); one does not open or bring the other');
}
{ // a file with a call that was open then, on a device that is past the state in it
  const w = memoryWorld(), D = device(w), E = device(w), F = device(w); const d = await D.open(), call = await newcomer(d); const start = made(await d.makeBackup());
  const e = await E.open(), f = await F.open(); assert.ok((await e.restoreBackup(start.file, start.code)).ok); edit(w, (x) => { x.landOnSubmit = false; }); await call.vote('yes'); const mid = made(await d.makeBackup());
  assert.ok((await f.restoreBackup(mid.file, mid.code)).ok); edit(w, (x) => { for (const id of Object.keys(x.mempool)) x.landed[id] = 9; x.mempool = {}; x.landOnSubmit = true; }); await d.recover(); await f.recover();
  await (await joined(e)).vote('no'); // this device never heard of the call in that file
  const r = await e.restoreBackup(mid.file, mid.code); assert.deepEqual(said(r), [false, 'backup-parted'], 'the chain shows that call: the backup has something this device lacks (I272)'); assert.equal(r.advice.text, textOf('backup-parted', 'en'), 'not "newer"'); assert.equal((await state(e)).votes, 1);
  // the device that made it, and one that brought the call along earlier: they settled it themselves
  assert.deepEqual(said(await d.restoreBackup(mid.file, mid.code)), [true, 'backup-older']); const g = await joined(f); await g.vote('no'); await g.vote('no'); assert.ok((await state(f)).votes >= 2);
  const again = await f.restoreBackup(mid.file, mid.code); assert.deepEqual(said(again), [true, 'backup-older']); assert.equal(again.advice.text, textOf('backup-older', 'en')); await call.vote('no'); assert.deepEqual(said(await d.restoreBackup(mid.file, mid.code)), [true, 'backup-older']); for (const x of [d, e, f]) x.stop();
  ok('I53: a file older than the device that carries a call which was open: "just go on" only where this device knows what became of that call (it made the file, holds just that result, or took the call along); else the chain is asked, and it is the person who chooses');
}
{ // a file of which one contract parts and the other is new here: both said, the code and the reminder follow
  const w = memoryWorld(), D = device(w), E = device(w); const d = await D.open(); await newcomer(d, SPEC, 'first'); await newcomer(d, SPEC2, 'second'); const f = made(await d.makeBackup());
  const e = await E.open(); assert.ok((await (await newcomer(e, SPEC, 'by mistake')).vote('no')).ok); const r = await e.restoreBackup(f.file, f.code); assert.deepEqual(said(r), [false, 'backup-parted']); assert.equal(r.advice.text, `${textOf('backup-parted', 'en')} ${NOTE.restRestored.en}`);
  assert.deepEqual([(await state(e)).secret, (await state(e, SPEC2.contractAddress)).secret], ['by mistake', 'second']); assert.equal((await e.vault.record<any>('backup')).restoring, undefined, 'it came to its end');
  assert.equal((await settled(e)).at(-1), 'backup-stale', 'no file holds what this device has now'); assert.equal(made(await e.makeBackup()).code, f.code, 'what came from the file goes on under its code'); assert.equal((await settled(e)).at(-1), null);
  // nothing taken in: nothing of that file is kept, its code neither
  const g = await device(w).open(); for (const [spec, name] of [[SPEC, 'x'], [SPEC2, 'y']] as const) assert.ok((await (await newcomer(g, spec, name)).vote('no')).ok); const no = await g.restoreBackup(f.file, f.code); assert.equal(no.advice.text, textOf('backup-parted', 'en')); assert.equal(await g.vault.record<any>('backup'), null); assert.equal((await settled(g)).at(-1), 'backup-missing'); for (const x of [d, e, g]) x.stop();
  ok('I53: one contract of the file parted, the other restored: the sentence says both, the device takes over the code, and the reminder asks for a new file; when nothing was taken in, nothing is kept of it');
}
{ // the mark of a running restore: only once the file has opened and something will be written, with the keys; no other conflict reads as one
  const w = memoryWorld(), D = device(w), d = await D.open(); await newcomer(d); await newcomer(d, SPEC2); const f = made(await d.makeBackup()), K2 = keyOf(SPEC2.contractAddress, PSID, COIN);
  const E = device(w), e = await E.open(), marks: any[] = []; const rec = e.vault.record.bind(e.vault); rawVault(e.vault).record = async (n: string, fn?: (x: any) => any) => (fn ? rec(n, (k: any) => { const y = fn(k); if (y?.restoring) marks.push(y.restoring); return y; }) : rec(n));
  await e.restoreBackup(f.file, await drawCode()); assert.deepEqual([marks.length, await rec('backup')], [0, null], 'a code that opens nothing is not kept'); assert.ok((await e.restoreBackup(f.file, f.code)).ok);
  assert.ok(marks.length >= 1); assert.equal(marks[0].code, f.code); assert.ok([SLOT, K2].every((k) => marks[0].keys.includes(k)), JSON.stringify(marks[0])); marks.length = 0; assert.deepEqual(said(await e.restoreBackup(f.file, f.code)), [true, 'backup-same']); assert.equal(marks.length, 0, 'nothing to write: nothing to mark');
  // a restore of the second contract was cut off; a value of the first one was changed elsewhere: that conflict is not the restore's
  const call = await joined(e); edit(w, (x) => { x.landOnSubmit = false; }); await call.vote('yes'); await rawVault(e.vault).forContract(ADDR).set(PSID, { votes: 70 }); edit(w, (x) => { for (const id of Object.keys(x.mempool)) x.landed[id] = 9; x.mempool = {}; x.landOnSubmit = true; });
  await rec('backup', (k: any) => ({ ...k, restoring: { code: f.code, keys: [K2] } })); e.stop(); const e2 = await E.open(); assert.deepEqual(e2.recovered.map((x) => [x.outcome, x.advice.code]), [['conflict', 'landed-but-changed']]); assert.deepEqual(await settled(e2), ['restore-unfinished']);
  await e2.vault.record<any>('backup', (k) => ({ ...k, restoring: { code: f.code, keys: [SLOT] } })); assert.ok(await (async () => { e2.stop(); const e3 = await E.open(); const c = e3.recovered[0].advice.code; e3.stop(); return c === 'restore-unfinished'; })()); d.stop();
  ok('I53: the mark of a restore is written only for a file that opened and has something to write, with the keys; a conflict on another key stays "changed elsewhere"');
}
{ // the reminder ends only once the caller has had the file: a page that dies in between asks again
  const D = device(memoryWorld()), d = await D.open(); await newcomer(d); const rec = d.vault.record.bind(d.vault); const wrote: any[] = []; rawVault(d.vault).record = async (n: string, fn?: (x: any) => any) => rec(n, fn && ((k: any) => { const y = fn(k); wrote.push(y); return y; }));
  const b = made(await d.makeBackup()); assert.deepEqual(wrote.filter((y) => y.code).map((y) => [y.code, y.holds]), [[b.code, undefined]], 'the code is kept before the file is out, what it holds after'); await new Promise((r) => setTimeout(r, 30)); assert.ok((await rec<any>('backup')).holds[SLOT]);
  // another tab or a restore wrote down more in that moment: this file's list does not replace it
  await d.makeBackup(); await rec('backup', (k: any) => ({ ...k, holds: { 'signing-key:x': ['newer'] } })); await new Promise((r) => setTimeout(r, 30)); assert.deepEqual((await rec<any>('backup')).holds, { 'signing-key:x': ['newer'] });
  const P = device(memoryWorld()), p = await P.open(); await newcomer(p); const real = globalThis.setTimeout; (globalThis as any).setTimeout = () => 0; let q!: BackupResult; try { q = await p.makeBackup(); } finally { globalThis.setTimeout = real; } p.stop(); // the page is gone at that moment
  const p2 = await P.open(); assert.deepEqual(await settled(p2), ['backup-missing']); assert.equal(made(await p2.makeBackup()).code, made(q).code, 'and the code is the one that file was sealed with'); d.stop(); p2.stop();
  ok('I51: what a file holds is written down after the caller has had it: a page that dies in between keeps the reminder, with the same code');
}
{ // a request that landed and nobody was told of travels in the file as "untold": the new device says so
  const w = memoryWorld(), D = device(w), d = await D.open(), call = await newcomer(d); edit(w, (x) => { x.landOnSubmit = false; }); await call.vote('yes'); edit(w, (x) => { for (const id of Object.keys(x.mempool)) x.landed[id] = 9; x.mempool = {}; x.landOnSubmit = true; }); await d.recover();
  const u = made(await d.makeBackup()); assert.equal(u.advice.text, `${textOf('backup-made', 'en')} ${NOTE.untold.en}`); const e = await device(w).open(); const r = await e.restoreBackup(u.file, u.code); assert.deepEqual(said(r), [true, 'restored']); assert.equal(unmade(r.advice.text), `${textOf('restored', 'en')} ${NOTE.untoldThere.en}`);
  assert.equal((await e.restoreBackup(u.file, u.code)).advice.text, textOf('backup-same', 'en'), 'said once, where it was brought in'); assert.ok((await (await joined(e)).vote('yes')).ok, 'its guard has never seen that request: it is sent (limit 11)'); assert.equal((await state(e)).votes, 2); d.stop(); e.stop();
  ok('I53: a file that holds a request nobody was told of says so where it is restored (the call guard there cannot stop the same request)');
}

// ---- 9. the table of rows -> one recommendation, worst first; every code and note in both languages
{
  const row = (verdict: string, x: object = {}) => ({ key: 'k', target: { contractAddress: ADDR, privateStateId: 'p' }, verdict, changed: false, detail: '', ...x }) as any, key = (verdict: string) => row(verdict, { target: { contractAddress: ADDR, signingKey: true } });
  const say = (rows: any[], applied: any = 'all') => { const s = sayOfReport({ rows, applied }); return [s.ok, s.code, s.mark, ...(s.what ? [s.what] : []), ...(s.notes?.length ? [s.notes.join()] : [])].join(' '); };
  const table: [string, any[], any?][] = [
    ['true backup-same none', [row('same'), key('same')]], ['true restored none', [row('same'), row('fresh')]], ['true restored none', [row('older'), row('newer')]], ['true backup-older none', [row('older'), row('same')]],
    ['false backup-parted none', [row('fresh'), row('diverged')]], ['false backup-parted none restRestored', [row('fresh', { changed: true }), row('diverged')]], ['false backup-parted none restRestored,underWay', [row('carried', { changed: true, outcome: 'pending' }), row('unknown')]], ['false previous-call-open before restoreWaits restRestored', [row('newer', { changed: true }), row('busy', { why: 'open-call' })]],
    ['false backup-older none olderCall', [row('older', { carriedHash: 'h', device: { stateHash: 'x' } })]], ['false backup-older none olderCall', [row('older', { asideHashes: ['g', 'h'], device: { stateHash: 'g' } })]], ['true backup-older none', [row('older', { carriedHash: 'h', device: { stateHash: 'h' } })]], ['true restored none untoldThere', [row('fresh', { changed: true, untold: true })]], ['true backup-same none', [row('same', { untold: true })]], ['false backup-parted none', [row('unknown')]], ['false backup-parted none', [row('newer', { needs: 'allowDelete' })]],
    ['false previous-call-open before restoreWaits', [row('diverged'), row('busy', { why: 'open-call' })]], ['false store-other-network before', [row('busy', { why: 'open-call' }), row('busy', { why: 'other-network' })]], ['false unreadable before', [row('busy', { why: 'entry-unreadable' })]], ['false app-config before', [row('busy', { why: 'era' })]],
    ['false refused-landed before refusedLandedFirst', [row('busy', { why: 'tell-first' })]], ['false restore-unfinished stays', [row('fresh')], 'partial'], ['false restore-unfinished before', [row('fresh')], 'none'],
    ['true restored none underWay', [row('carried', { outcome: 'pending' })]], ['true restored none', [row('carried', { outcome: 'stored' })]], ['true restored none otherKey', [row('fresh'), key('diverged')]], ['true backup-same none otherKey', [row('same'), key('unknown')]], ['true restored none', [key('fresh')]], ['false backup-parted none', [key('diverged')]],
  ];
  for (const [want, rows, applied] of table) assert.equal(say(rows, applied), want);
  for (const [fate, want] of [['landed', 'backup-parted'], ['open', 'backup-older olderCall'], ['gone', 'backup-older']] as const) { const s = sayOfReport({ rows: [row('older', { carriedHash: 'h', device: { stateHash: 'x' } })], applied: 'all' }, () => false, () => fate); assert.equal([s.code, ...(s.what ? [s.what] : [])].join(' '), want); assert.equal(s.ok, fate === 'gone'); } // I272
  for (const [why, want] of Object.entries({ file: 'backup-unreadable', contents: 'backup-unreadable', password: 'backup-code-other', account: 'backup-other-account', network: 'backup-other-network', restarted: 'backup-other-network' })) assert.equal(sayOfReport({ rows: [{ verdict: 'foreign', changed: false, detail: '', why }] as any, applied: 'none' }).code, want);
  for (const lang of ['ko', 'en'] as const) for (const t of [...ADVICE_CODES.map((c) => textOf(c, lang)), ...Object.values(SAY).map((x) => x[lang]), ...Object.values(NOTE).map((x) => x[lang]), ...Object.values(PROGRAM).flatMap((x) => (x ? [x[lang]] : []))]) {
    assert.ok(!t.includes('\n') && t.length > 10); assert.ok(!/you are backed up|is backed up|safely saved|백업됐|백업되었|안전하게 저장/.test(t), `honest wording: ${t}`);
  }
  const ko = await device(memoryWorld()).open({}, {}, { lang: 'ko' }); await newcomer(ko); assert.equal(made(await ko.makeBackup()).advice.text, textOf('backup-made', 'ko')); ko.stop();
  ok(`I53: ${table.length} report shapes and 6 whole-file reasons -> one recommendation, the worst row first; no text says that the person is backed up`);
}

// ---- 10. the code and the states are nowhere but in the vault, encrypted; the file opens with portable alone
{
  const spots: [string, string][] = []; const codes = [codeA, codeA.replaceAll('-', ''), codeA.slice(0, 14)];
  await A.db.open(); const raw = await A.db.iterator().all(); await A.db.close(); for (const [k, v] of raw) spots.push([`A store ${k}`, k + v]); assert.ok(raw.some(([k]) => k.includes('cg~r~backup')), 'control: the row is there');
  for (const e of (await A.journal.list()).entries) spots.push(['A journal', JSON.stringify(e)]);
  spots.push(['the file', await fileA!.text()], ['its name', fileA!.name], ['a mid-call file', await fileMid!.text()], ['the log', logged.join('\n')]);
  spots.push(['the support bundle', JSON.stringify(await browserBundle({ g: { crypto: globalThis.crypto }, callGuardVersion: 'x', entries: [...(await a.guard.pending()).entries, ...(await A.journal.list()).entries], unreadable: [], vault: { generations: async () => [] }, extra: { stored: raw.map(([k]) => k), environment: await a.vault.environment() } }))]);
  const bad = await a.restoreBackup(fileA!, codeA + 'X'), good = await a.restoreBackup(fileA!, codeA), off = await (async () => { edit(io, (x) => { x.offline = true; }); const r = await a.restoreBackup(fileA!, codeA); const m = await a.makeBackup(); edit(io, (x) => { x.offline = false; }); return [r, m]; })();
  for (const r of [bad, good, ...off]) spots.push(['a result', JSON.stringify(r) + String((r as any).error?.stack) + JSON.stringify((r as any).error, Object.getOwnPropertyNames((r as any).error ?? {}))]);
  for (const [where, s] of spots) for (const c of codes) assert.ok(!s.toUpperCase().includes(c), `${where} holds the code`);
  assert.ok(spots.some(([w]) => w.startsWith('A store')) && !spots.some(([w, s]) => w === 'the file' && /votes|mine|voter/.test(s)));
  assert.equal((await a.vault.record<any>('backup')).code, codeA, 'control: the vault does hold it');
  const C = await device(io).open(); const rep = await inspectBackup(await fileA!.text(), { password: codeA, vault: fromVault(C.vault), guard: C.guard as any, networkId: 'undeployed', anchor: { read: async () => ({ genesis: GENESIS, height: 1, blockHash: 'x', chainTime: new Date().toISOString() }) } });
  assert.deepEqual(rep.rows.map((r) => r.verdict), ['fresh', 'fresh'], 'the shown code is the password: portable opens the file without the start path');
  assert.ok(!(await C.vault.list()).entries.length); C.stop(); a.stop();
  ok(`I52: the code is in none of ${spots.length} places (raw store, journal, files, file names, console, results and errors, support bundle), except encrypted in the vault; portable alone opens the file with it`);
}
console.log(`start backup: ${passed} ok (${((performance.now() - T0) / 1000).toFixed(1)} s)`);
