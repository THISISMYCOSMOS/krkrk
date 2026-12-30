// What a person reads and can do where the last answer used to be "tell the team" or a number nobody can use. One process, the fake chain, the real start path.
//  1. A10: every "about 12 minutes" also says until when, by the clock of this device, also for an app whose transactions live an hour;
//  2. A6: the first "set up a backup first" of a device that holds nothing also says what someone does who has data on another device.
//  3. A14 (I244): a request that landed and that this device cannot finish by itself (the app changed the data meanwhile, a refused one landed after the next one, it
//     landed in part): the person ends it and goes on with what is here; what the request made is put aside, and is offered when the contract refuses the next one;
//  4. A14: a backup that parted from this device: the same press once more takes the backup's side, and this device's is put aside.
//  5. B5 (I246): a contract whose proofs changed while the page is open.
//  6. B6 (I247): a wallet's words, whatever code they come under.
//   node test/say.unit.ts [1|2|...]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ADVICE_CODES, NOTE, SAY, adviceForError, adviceForWallet, backupAdvice, inMinutes, textOf } from '../start/advice.ts';
import { NotSentError, PendingCallError, onlyBalances } from '../src/browser.ts';
import { Person, PSID, SPEC, after, fresh, join, said, state, until, wait } from './backup-first.fixture.ts';
import { Device, block, statuses } from './deploy.fixture.ts';
import { PAYMENT } from '../start/transfer.ts';
import { STEPS } from '../start/steps.ts';
import { edit, fakeProviders, memoryWorld, rawVault, type Hooks } from './start.fixture.ts';

const only = process.argv[2]; let passed = 0; const ok = (msg: string) => { passed++; console.log(`ok ${msg}`); };
const part = async (n: string, f: () => Promise<void> | void) => { if (!only || only === n) await f(); };
const clock = (min: number, now = Date.now()) => { const d = new Date(now + min * 60_000); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

await part('1', async () => {
  const all: [string, string][] = [...ADVICE_CODES.flatMap((c) => (['ko', 'en'] as const).map((l): [string, string] => [`${c} ${l}`, textOf(c, l)])), ...[...Object.entries(SAY), ...Object.entries(NOTE)].flatMap(([k, v]) => (['ko', 'en'] as const).map((l): [string, string] => [`${k} ${l}`, v[l]]))];
  const timed = all.filter(([, t]) => t.includes('{min}')); assert.ok(timed.length >= 12, String(timed.length));
  for (const [k, t] of timed) assert.ok(t.includes('{at}'), `${k}: a number of minutes and no clock time: ${t}`);
  for (const [k, t] of all) assert.ok(!t.includes('{at}') || t.includes('{min}'), k);
  // no sentence has a number of its own for how long a request can last: an app may have set another time
  for (const [k, t] of all) assert.doesNotMatch(t.replace('3분까지', '').replace('up to 3 minutes when the server that reads the chain is behind', '') /* (not how long a request lasts: how far that server can be behind) */, /(약|길면|길어도) ?\d+ ?분|\d+분쯤|about \d+ minutes|up to (about )?\d+ minutes/, `${k}: ${t}`);
  assert.equal(inMinutes('{min} {at}', 62, new Date(2026, 0, 1, 23, 30)), '62 00:32', 'past midnight');
  const c = { lang: 'ko' as const, scope: 'a', recover: async () => {}, minutes: 62 }, held = backupAdvice('previous-call-open', c, 'backupHeld'); assert.match(held.text, /62분쯤, \d\d:\d\d까지/);
  ok(`${timed.length} sentences with a number of minutes: each also says until when, by the clock; none has a fixed number`);
});

await part('2', async () => {
  for (const lang of ['ko', 'en'] as const) {
    const io = memoryWorld(), me = new Person(io), d = new Device(io), s = await me.open(d, { opts: { lang } }), c = await fresh(s), r = await c.vote(1n);
    assert.equal(said(r).split(' ').slice(0, 2).join(' '), 'not-sent backup-first'); assert.equal(r.advice.text, `${textOf('backup-first', lang)} ${NOTE.usedElsewhere[lang]}`, r.advice.text); assert.equal(Object.keys(io.read().landed).length, 0);
    const code = await me.ready(s); assert.ok(code); assert.ok((await c.vote(1n)).ok); s.stop();
    // it did: another device restores, and is not asked that question
    const e = new Device(io), f = await me.open(e, { opts: { lang } }); const b = await f.restoreBackup(null, code); assert.ok(b.ok, b.advice.text); const g = await join(f), x = await g.vote(2n); assert.ok(x.ok || !x.advice.text.includes(NOTE.usedElsewhere[lang]), said(x)); f.stop();
  }
  ok('the first "backup first" of a new device: also what to do with data on another device; not once a backup was set up or brought here');
});

/** A device with one request done, whose next one is in the way: the app wrote meanwhile (changed), it landed in part (part), or it was refused, landed, and another one before it (double). */
const stuck = async (how: 'changed' | 'part' | 'double', hooks: Hooks = {}) => {
  const io = memoryWorld(), me = new Person(io), d = new Device(io), shown: any[] = [], s = await me.open(d, { hooks, opts: { onChange: (rs) => { shown.push(...rs); } } }), code = await me.ready(s), c = await fresh(s); assert.ok((await c.vote(0n)).ok);
  const ps = s.vault.forContract(SPEC.contractAddress), n = Object.keys(io.read().landed).length;
  if (how === 'double') hooks.refuse = 'after-relay';
  edit(io, (w) => { w.landOnSubmit = false; }); const r = await c.vote(1n); assert.ok(!r.ok); delete hooks.refuse; const tx = me.went.at(-1)!.tx;
  if (how === 'changed') { const was = await ps.get(PSID) as any; await ps.set(PSID, { ...was, note: 'written meanwhile' }); }
  if (how === 'double') { edit(io, (w) => { w.landOnSubmit = true; w.mempool = {}; }); hooks.nextState = (x) => ({ ...x, second: true, votes: x.votes + 1 }); const q = await c.vote(2n); assert.ok(q.ok, said(q)); delete hooks.nextState; edit(io, (w) => { w.landed[tx] = 99; }); }
  if (how === 'part') statuses.set(tx, 'FailFallible');
  block(io); edit(io, (w) => { w.landOnSubmit = true; }); assert.ok(Object.keys(io.read().landed).length > n); return { io, me, d, s, c, code, tx, hooks, shown };
};
const CODE = { changed: 'landed-but-changed', part: 'partly-landed', double: 'double-landing' } as const;

await part('3', async () => {
  for (const how of ['changed', 'part', 'double'] as const) {
    const w = await stuck(how), { s, c, io, hooks } = w; const here = await state(s), sent = Object.keys(io.read().landed).length;
    const row = (await s.recover()).find((r) => r.advice.code === CODE[how])!; assert.ok(row, how); assert.match(row.advice.text, /OK/, `${how}: what to do without a team: ${row.advice.text}`); assert.equal(typeof row.acknowledge, 'function', how);
    // the press that meets it says the same, with the same way out
    const r = await c.vote(3n); assert.ok(!r.ok); assert.deepEqual([r.advice.code, r.sendAgain, typeof r.acknowledge], [CODE[how], false, 'function'], how); assert.equal(Object.keys(io.read().landed).length, sent);
    await row.acknowledge!(); assert.deepEqual(await state(s), here, `${how}: this device's data is what it was`);
    assert.deepEqual((await s.recover()).filter((x) => x.advice.code !== 'saved').map((x) => x.advice.code), [], how); assert.equal((await s.guard.pending()).entries.filter((e) => !e.landed).length, 0); await row.acknowledge!(); // once more: nothing
    // the contract refuses what is made with this data: the request's own is offered, back and forth, and none of the two is lost
    hooks.buildThrows = new Error('failed assert: this note is not known'); const no = await c.vote(3n); assert.ok(!no.ok); assert.deepEqual([no.status, no.advice.code, typeof no.acknowledge], ['not-sent', 'contract-refused', 'function'], how); assert.ok(no.advice.text.includes(NOTE.closedData.en), no.advice.text);
    await no.acknowledge!(); const its = await state(s); assert.notDeepEqual(its, here); assert.equal(its.secret, here.secret); assert.equal(its.note, undefined); assert.equal(its.second, undefined);
    const back = await c.vote(3n); assert.ok(!back.ok); await back.acknowledge!(); assert.deepEqual(await state(s), here, `${how}: and back`); await (await c.vote(3n) as any).acknowledge(); assert.deepEqual(await state(s), its);
    delete hooks.buildThrows; assert.ok((await c.vote(3n)).ok, how); assert.equal((await state(s) as any).votes, its.votes + 1); s.stop();
    // kept in the store: the next page offers it as well, and a contract that has nothing put aside says nothing of it
    const s2 = await w.me.open(await w.d.died(), { hooks }), c2 = await join(s2); hooks.buildThrows = new Error('failed assert: no'); assert.equal(typeof (await c2.vote(4n) as any).acknowledge, 'function', `${how}: after a reload`);
    const other = await (await fresh(s2, { ...SPEC, contractAddress: 'b2'.repeat(32) })).vote(1n) as any; assert.deepEqual([other.advice.code, other.acknowledge], ['contract-refused', undefined]); s2.stop();
  }
  ok('landed and changed, in part, twice: the person ends it, the data here stays, what the request made is put aside and offered when the contract refuses');
});

await part('3a', async () => { // what "OK" must never do: end a request that could still land, or on data the person was not shown, or when nobody can ask the chain
  { const { s, io, shown } = await stuck('changed'), row = (await s.recover()).find((r) => r.acknowledge && r.advice.code === 'landed-but-changed')!; edit(io, (w) => { w.offline = true; }); shown.length = 0; await row.acknowledge!(); await wait(20); assert.deepEqual(shown.map((r) => r.advice.code), ['offline'], 'and it is said, not silent');
    edit(io, (w) => { w.offline = false; }); assert.equal((await s.recover()).filter((r) => r.advice.code === 'landed-but-changed').length, 1, 'no connection: nothing was ended, and it is shown again'); s.stop(); }
  // put back meanwhile: the request is saved, not dropped
  { const { s } = await stuck('changed'), row = (await s.recover()).find((r) => r.advice.code === 'landed-but-changed')!; assert.equal(await s.undoChange(SPEC), false); const votes = (await state(s) as any).votes; const ps = s.vault.forContract(SPEC.contractAddress), { note, ...was } = await ps.get(PSID) as any; void note; await ps.set(PSID, was);
    await row.acknowledge!(); assert.equal((await state(s) as any).votes, votes + 1, 'the data is what the request was made on again: it is saved'); s.stop(); }
  // the page dies before any one of the writes of "OK": the request is open as before, or ended; the data is the same, and what the request made is on this device
  let cuts = 0, ended = 0;
  for (let i = 0; ; i++) {
    const w = await stuck('changed'), here = await state(w.s), row = (await w.s.recover()).find((r) => r.advice.code === 'landed-but-changed')!, from = w.d.life.steps.length; w.d.life.at = from + i;
    const e = [...w.d.journal.m.values()].length; void e; await row.acknowledge!(); await wait(1); const cut = w.d.life.dead; w.s.stop();
    const h: Hooks = {}, s2 = await w.me.open(await w.d.died(), { hooks: h }), c2 = await join(s2); assert.deepEqual(await state(s2), here, `cut ${i}`); const open = s2.recovered.find((r) => r.advice.code === 'landed-but-changed'); if (open) await open.acknowledge!(); else ended++;
    h.buildThrows = new Error('failed assert: no'); const no = await c2.vote(3n) as any; assert.equal(no.advice.code, 'contract-refused', `cut ${i}: ${said(no)}`); assert.equal(typeof no.acknowledge, 'function', `cut ${i}: what the request made is still here`); await no.acknowledge(); assert.equal((await state(s2) as any).votes, (here as any).votes + 1); s2.stop();
    if (!cut) break; cuts++;
  }
  assert.ok(cuts >= 2 && ended >= 1, `${cuts} ${ended}`);
  ok(`"OK" with no connection ends nothing; on data that was put back the request is saved; the page dying before each of its ${cuts} writes loses neither side`);
});

await part('4', async () => {
  const io = memoryWorld(), me = new Person(io), ha: Hooks = {}, a = await me.open(new Device(io), { hooks: ha }), code = await me.ready(a), ca = await fresh(a); assert.ok((await ca.vote(1n)).ok); const file = await a.makeBackup(); assert.ok(file.ok); if (!file.ok) return;
  const b = await me.open(new Device(io), { store: false }); assert.ok((await b.restoreBackup(file.file, code)).ok); const cb = await join(b);
  assert.ok((await after(() => cb.vote(2n))).ok); assert.ok((await ca.vote(3n)).ok); assert.ok((await cb.vote(4n)).ok); const fb = await b.makeBackup(); assert.ok(fb.ok); if (!fb.ok) return;
  const mine = await state(a), its = await state(b); assert.notDeepEqual(mine, its);
  const r = await a.restoreBackup(fb.file, code); assert.deepEqual([r.ok, r.advice.code], [false, 'backup-parted']); assert.match(r.advice.text, /once more/); assert.deepEqual(await state(a), mine);
  const again = await a.restoreBackup(fb.file, code); assert.deepEqual([again.ok, again.advice.code], [true, 'restored'], again.advice.text); assert.deepEqual(await state(a), its);
  ha.buildThrows = new Error('failed assert: no'); const no = await after(() => ca.vote(9n)); assert.ok(!no.ok); assert.ok(no.advice.text.includes(NOTE.closedData.en)); await no.acknowledge!(); assert.deepEqual(await state(a), mine, 'and back to the data of this device'); a.stop(); b.stop();
  // what was paid stays paid and what is done stays done, whichever of the two knows of it: only the app's data is one side or the other
  const A = 'c'.repeat(64), pay = (done?: string) => ({ v: 1, paymentId: 'p', outputs: [], at: '2026-01-01', ...(done ? { done } : {}) }), run = (n: number) => ({ v: 1, name: 'n', contractAddress: 'a1'.repeat(32), of: 3, at: '2026-01-01', done: Array.from({ length: n }, (_, i) => ({ id: `${i}` })), going: [], told: 0 });
  for (const [here, there] of [[pay('tx-here'), pay()], [pay(), pay('tx-there')]] as const) for (const [i, j] of [[2, 1], [1, 2]]) {
    const two = memoryWorld(), who = new Person(two), x = await who.open(new Device(two)), y = await who.open(new Device(two), { opts: { backup: 'remind' }, store: false }); await who.ready(x); for (const q of [x, y]) { const r = await (await fresh(q)).vote(1n); assert.ok(r.ok, said(r)); }
    for (const [q, p, r] of [[x, here, run(i)], [y, there, run(j)]] as const) { await rawVault(q.vault).update(A, PAYMENT, () => p); await rawVault(q.vault).update(A, STEPS, () => r); await rawVault(q.vault).update('a1'.repeat(32), PSID, (cur: any) => ({ ...cur, who: q === x ? 'x' : 'y' })); }
    const f = await y.makeBackup(); assert.ok(f.ok, f.advice.text); if (!f.ok) return; assert.equal((await x.restoreBackup(f.file, f.code)).advice.code, 'backup-parted'); const end = await x.restoreBackup(f.file, f.code); assert.ok(end.ok, `${end.advice.code} ${end.advice.text}`);
    assert.equal((await state(x) as any).who, 'y'); assert.equal((await rawVault(x.vault).forContract(A).get(PAYMENT)).done, here.done ?? there.done); assert.equal((await rawVault(x.vault).forContract(A).get(STEPS)).done.length, 2); x.stop(); y.stop();
  }
  ok('a backup that parted: the same press once more goes on with the backup, and this device\'s data is put aside');
});

await part('5', async () => { // B5: the verifier key of a circuit was replaced while the page is open: the node turns every request away
  const { ContractState, ContractOperation } = await import('@midnightntwrk/ledger-v9') as any, { SerializedContractState } = await import('@midnightntwrk/midnight-js-types') as any;
  const key = new Uint8Array(readFileSync(new URL('./lace/contract/rolling/keys/use.verifier', import.meta.url))); // a real one
  const chainHas = (circuits: string[]) => { const s = new ContractState(); for (const c of circuits) { const o = new ContractOperation(); o.verifierKey = key; s.setOperation(c, o); } return { contractState: SerializedContractState.fromBytes('v9', s.serialize()) }; };
  const other = key.slice(); other[other.length - 1] ^= 1; const nodeSaid = () => Object.assign(new Error('Transaction submission error'), { name: 'SubmissionError', _tag: 'SubmissionError', cause: Object.assign(new Error('1010: Invalid Transaction: Custom error: 196'), { name: 'RpcError', code: 1010 }) });
  for (const [what, mine, there, code] of [['the same keys', key, ['vote', 'reveal'], 'node-refused'], ['another key', other, ['vote', 'reveal'], 'wrong-contract'], ['the circuit is gone', key, ['reveal'], 'wrong-contract'], ['nobody can say', undefined, ['vote'], 'node-refused'], ['the indexer says nothing', key, null, 'node-refused']] as const) for (const lang of ['ko', 'en'] as const) {
    const io = memoryWorld(), d = new Device(io), hooks: Hooks = {}, providers = fakeProviders(io, hooks), submit = providers.midnightProvider.submitTx; let no = false, asked: string[][] = [], open = true;
    providers.midnightProvider.submitTx = async (tx: any) => { if (no) throw nodeSaid(); return submit(tx); };
    providers.publicDataProvider = { queryContractState: async () => (open ? {} : there === null ? { contractState: undefined } : chainHas([...there])) };
    providers.zkConfigProvider = { getVerifierKeys: async (ids: string[]) => { asked.push(ids); if (!mine) throw new Error('404'); return ids.map((i) => [i, mine]); } };
    const s = await d.open(hooks, { opts: { providers, lang } }), c = await fresh(s); assert.ok((await c.vote(1n)).ok); assert.deepEqual(asked, [], 'only after a refusal'); no = true; open = false;
    for (let i = 0; i < 2; i++) { const r = await c.vote(2n); assert.deepEqual([r.ok, r.status, r.advice.code, r.sendAgain], [false, 'refused', code, code === 'node-refused'], what); if (code === 'wrong-contract') assert.equal(r.advice.text, SAY.contractUpdated[lang]); }
    assert.deepEqual(asked, [['vote'], ['vote']]);
    const all = await s.guard.pending(); assert.equal(all.entries.length > 0, true, 'and what was refused is still looked at'); s.stop();
  }
  ok('a node that refuses because the contract takes other proofs now: "reload the page", and not "make it again" for ever; the same keys, or no answer, leave it as it was');
});

await part('6', async () => { // B6 (I247): Lace has few codes and many words. Real ones where the log says so (test/logs/lace-real-2026-12-26.txt), else from the issues of lace; other codes and other words for the same must not change what a person reads
  const api = (code: string, reason: string) => Object.assign(new Error(reason), { type: 'DAppConnectorAPIError', code, reason });
  const said: Record<string, [string, string | undefined, string[]]> = {
    'no DUST': ['not-enough-funds', undefined, ['(FiberFailure) Wallet.InsufficientFunds: could not balance dust', 'Insufficient Funds: could not balance dust', 'InsufficientFunds', 'insufficient funds', 'Not enough DUST to pay the fee', 'No dust found', 'not enough balance']],
    'not there': ['wallet-disconnected', undefined, ['Wallet is unavailable', 'Wallet API is not available', 'No active wallet', 'wallet is not connected', 'Channel was closed', 'Remote API channel shutdown: channel shut down', 'Extension context invalidated.']],
    'catching up': ['not-sent', 'walletSyncing', ['Wallet is not synced yet', 'wallet not fully synchronized', 'The wallet is syncing', 'Wallet is still synchronising', 'Malformed(InvalidDustSpendProof)', '1010: Invalid Transaction: InvalidDustSpendProof']],
    'another network': ['other-network', 'walletOtherNetwork', ['wallet is on another network', 'Network mismatch', 'network id mismatch: expected preview', 'Unsupported network']],
    locked: ['wallet-locked', 'lockedNotSent', ['Wallet is locked', 'Please unlock your wallet']],
    'the person said no': ['wallet-refused', 'notApproved', ['User rejected transaction', 'rejected by the user', 'Denied', '']],
  };
  let n = 0; for (const lang of ['ko', 'en'] as const) for (const [what, [code, say, words]] of Object.entries(said)) for (const w of words) for (const c of what === 'the person said no' ? ['Rejected'] : ['InternalError', 'Rejected', 'InvalidRequest', 'ACodeOfALaterVersion']) {
    const ctx = { lang, scope: 'a', recover: async () => {} }, e = api(c, w), at = `${c} "${w}"`, r = adviceForError(new NotSentError(w, { cause: e }), ctx); n++;
    assert.deepEqual([r.status, r.advice.code, r.sendAgain], ['not-sent', code, true], `${what}: ${at}`); assert.equal(r.advice.text, say ? SAY[say as keyof typeof SAY][lang] : textOf(code as any, lang), at);
    const late = adviceForWallet(e, ctx, true); assert.ok(late === undefined || late.advice.code === 'wallet-locked' || late.advice.text === SAY.fundsRefused[lang], `${at}: when the wallet had the finished transaction its words do not say that nothing was sent`);
  }
  // I403: which request got in: this one, or an earlier other one, and then that this one was not sent
  for (const lang of ['ko', 'en'] as const) for (const same of [true, false, undefined]) { const r = adviceForError(new PendingCallError({ id: 'x', circuitId: 'y' } as any, 'z', { key: 'k', outcome: 'conflict', reason: 'double-landing', detail: '', journal: 'kept', ...(same === undefined ? {} : { sameRequest: same }) } as any), { lang, scope: 'a', recover: async () => {} }); assert.equal(r.advice.text, same === false ? SAY.twiceOther[lang] : textOf('double-landing', lang)); assert.equal(r.sendAgain, false); }
  for (const [c, w, code] of [['InsufficientFunds', 'x', 'not-enough-funds'], ['InvalidRequest', 'Invalid transaction hex', 'app-bug'], ['InternalError', 'Something broke', 'not-sent'], ['Rejected', 'Unauthorized', 'wallet-refused'], ['InvalidRequest', 'Unauthorized origin', 'wallet-permission'], ['PermissionRejected', 'no DUST', 'wallet-permission'], ['Disconnected', 'x', 'wallet-disconnected']] as const) assert.equal(adviceForError(new NotSentError(w, { cause: api(c, w) }), { lang: 'en', scope: 'a', recover: async () => {} }).advice.code, code, `${c} "${w}"`);
  // and all the way through a press: nothing went, and the next press goes at once
  for (const [, , words] of Object.values(said).slice(0, 4)) { const io = memoryWorld(), d = new Device(io), providers = fakeProviders(io, {}), balance = providers.walletProvider.balanceTx; let no = true; providers.walletProvider.balanceTx = onlyBalances(async (...a: any[]) => { if (no) throw api('Rejected', words[0]); return balance(...a); });
    const s = await d.open({}, { opts: { providers } }), c = await fresh(s), r = await c.vote(1n); assert.deepEqual([r.status, r.sendAgain], ['not-sent', true]); assert.notEqual(r.advice.code, 'wallet-refused', words[0]); no = false; assert.ok((await c.vote(1n)).ok); assert.equal(Object.keys(io.read().landed).length, 1); s.stop(); }
  ok(`${n} answers of a wallet, by any code: no DUST, not there, still catching up, another network, locked, and a person's own no each read as what they are`);
});

console.log(`say unit: ${passed} ok`);
