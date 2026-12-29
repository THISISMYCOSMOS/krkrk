// The situation table (criterion 13) for what a person does on the start path that is no request: a backup, a restore, data moved from an older store, joining for the
// first time, looking again, reading what a request returned, stopping. "In a situation" means: while it holds, or with a request of this device that it struck still
// open. The world, the lines and what every answer is checked for: test/situations.unit.ts.
//   node test/situations.more.unit.ts [part of an id...]
import { timed } from './virtual-clock.ts';
import assert from 'node:assert/strict';
import { ACTS, HOUR, OTHER, PayDevice, SPEC, api, block, codeOf, doc, edit, expire, joined, noDust, rawVault, otherSchema, rejected, sentence, stateKept, statuses, until, upgraded, wait, type Page, ACCOUNT, FRESH, KINDS, NO_KIND, SPELLED, spelled } from './situations.fixture.ts';
import { cells, type Cell, type Job } from './situations.run.ts';
import { SHIPPED, X } from './situations.x.ts';
import { adopting, oldAppOf, pieces } from './situations.old.ts';
import { PW } from './deploy.fixture.ts';
import * as core from '../src/index.ts';
import { fakeProviders } from './start.fixture.ts';
import { node196 } from './transfer.fixture.ts';
import { Fault } from './situations.fixture.ts';
import { MemoryLevel } from 'memory-level';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';

const CALL = ACTS[0], KEY5 = { tag: 'schnorr', value: 'fe'.repeat(32) }, never = new Promise<never>(() => {});
const stateOf = (p: Page) => rawVault(p.s.vault).forContract(SPEC.contractAddress).get(SPEC.privateStateId!) as Promise<any>;
const fresh = (x: X, o: { store?: boolean } = {}) => x.w.page(new PayDevice(x.w.bank), o);
const throwing = (x: X, e: () => Error, what: string) => () => { x.w.hit(what); throw e(); };

/** Leaves x.p in the situation, with the request reveal(1) as far as it got. A function given back ends what is still running. */
const STRUCK: Record<string, (x: X) => Promise<void | (() => Promise<unknown>)>> = {
  async 'cut-before'(x) { await x.start(); await x.cut('before'); await x.again(); },
  async 'cut-after'(x) { await x.start(); await x.cut('after'); await x.again(); },
  async 'cut-landed'(x) { await x.start(); await x.cut('landed'); await x.again(); },
  async power(x) { await x.start(); const disk = await x.w.disk(x.p.d); assert.ok((await x.press()).ok); await wait(20); x.w.hit('the store went back'); await x.again({ level: disk }); },
  async 'w-refuse'(x) { await x.start(); x.f.submit = throwing(x, rejected, 'refused'); await x.press(); },
  async 'w-silent'(x) { x.w.waitMs = 60; await x.start(); x.w.later(); x.f.answer = x.w.never('no answer to the hand-over'); await x.press(); },
  async 'w-gone'(x) { x.w.waitMs = 60; await x.start(); x.w.later(); x.f.relayed = throwing(x, () => api('Disconnected', 'the connection was lost'), 'lost right after it relayed'); await x.press(); x.f.status = { status: 'disconnected' }; },
  async 'w-lied'(x) { x.w.settleMs = 2_000; await x.start(); x.w.later(); x.f.relayed = throwing(x, rejected, 'relayed, and said refused'); await x.press(); },
  async 'w-lied-late'(x) { await x.start(); x.w.later(); x.f.relayed = throwing(x, rejected, 'relayed, and said refused'); await x.press(); x.calm(); await wait(40); assert.ok((await x.press()).ok); block(x.w.io); x.w.hit('in a block after all'); assert.equal(x.sum(), 1, 'the same request, pressed again: the same bytes (I402)'); },
  async 'w-lied-other'(x) { await x.start(); x.w.later(); x.f.relayed = throwing(x, rejected, 'relayed, and said refused'); await x.press(); x.calm(); await wait(40); for (const n of [2, 1]) x.say(codeOf(await x.a.press(x.w, x.p, n))); block(x.w.io); x.w.hit('both in a block'); assert.equal(x.sum(), 2, 'another request between: the one pressed again is a new transaction'); },
  async 'c-node'(x) { await x.start(); x.f.submit = throwing(x, node196, 'refused by the node'); await x.press(); },
  async 'c-part'(x) { await x.start(); let one = ''; x.f.submit = (tx) => { if (!one) { one = tx; statuses.set(tx, 'FailFallible'); x.w.hit('a part of it failed'); } }; await x.press(); },
  async 'c-index'(x) { await x.start(); x.f.relayed = () => { edit(x.w.io, (w) => { w.offline = true; }); x.w.hit('nobody answers any more'); }; await x.press(); },
  async 'c-other'(x) { await x.start(); await x.cut('after'); const was = x.w.io.read(); x.w.io.write({ ...was, landed: {}, mempool: {}, genesis: 'ff'.repeat(32) }); x.w.hit('a chain made anew'); await remade(x, (env) => x.again({ attach: false, env })); return async () => { x.w.io.write(was); await x.again(); }; },
  async 'c-new'(x) { x.w.waitMs = 400; /* (60: on a busy machine it was over before the indexer was asked) */ await x.start(); x.f.relayed = () => { x.w.lies = async () => { x.w.hit('an indexer of another version'); throw otherSchema(); }; }; await x.press(); },
  async 'p-same'(x) { await x.start(); await x.cut('after'); await x.again(); x.w.hit('done three times at once'); },
  async 'p-diff'(x) { x.w.waitMs = 60; await x.start(); x.w.later(); await x.press(); const q = await x.press(x.p, 2); assert.ok(!q.ok); x.w.hit('another one pressed beside it'); },
  async 'p-tab'(x) { await x.start(); await x.cut('after'); await x.again(); x.w.hit('in two tabs at once'); },
  async 'p-device'(x) { await x.start(); await x.cut('after'); x.p.s.stop(); x.p.closed = true; const b = await fresh(x), r = await b.s.restoreBackup(null, x.w.code); x.say(`(there: ${r.advice.code})`); assert.ok(r.ok); x.p = b; await joined(b, false); x.w.hit('on another device'); },
  async 'p-account'(x) { x.w.waitMs = 60; await x.start(); x.w.later(); await x.press(); x.f.account = 'c1'.repeat(32); x.w.hit('another account now'); },
  async 'p-spell'(x) { await x.start(spelled()); await x.cut('after'); await x.again(); x.w.hit('the same account, spelled in another way since'); }, // (and the devices made after this have the new spelling: the backup has the old one)
  async 'p-fresh'(x) { x.a = FRESH.call; await x.start(); await x.cut('after'); await x.again(); x.w.hit('another argument at every press'); },
  async 's-wiped'(x) { await x.start(); await x.cut('after'); x.p.s.stop(); x.p.closed = true; x.p = await fresh(x); x.w.d = x.p.d; x.w.hit('nothing is left on this device'); },
  async 'v-silent'(x) { x.w.stallMs = 20; await x.start(); x.f.prove = x.w.never('no proof'); const p = x.press(x.p, 1, { quiet: true }); await until('it is being proved', () => x.w.hits > 0); return async () => { const row = x.p.s.rows.findLast((r) => r.cancel); await until('a way to stop', () => !!x.p.s.rows.findLast((r) => r.cancel)); await (row ?? x.p.s.rows.findLast((r) => r.cancel))!.cancel!(); await p; }; },
  async 'v-dust'(x) { await x.start(); x.f.dust = { balance: 0n, cap: 0n }; x.w.hit('no DUST'); assert.equal((await x.press()).advice.code, 'not-enough-funds'); },
  async 't-late'(x) { x.w.stallMs = 20; await x.start(); let answer!: () => void; x.f.window = x.w.counted('asked, no answer yet', new Promise<void>((r) => { answer = r; })); const p = x.press(); await x.cancel(); await p; x.calm(); assert.ok((await x.press()).ok); setTimeout(() => { answer(); x.w.hit('the old answer came'); }, 1); },
  async 't-both'(x) { await x.start(); let answer!: () => void; x.f.window = x.w.counted('beside a press', new Promise<void>((r) => { answer = r; })); const p = x.press(x.p, 1, { quiet: true }); await until('the wallet is asked', () => x.w.hits > 0); const { life } = x.p.d; x.w.p.shelf.getting = (by) => { if (by !== life) answer(); }; return async () => { answer(); await p; }; }, // (it answers when another device looks at the store, else when the row has done its own: never before)
  async 't-frozen'(x) { x.w.waitMs = 60; await x.start(); const t = await x.w.page(x.p.d); await joined(t, false); let wake!: () => void; x.f.answer = x.w.counted('another tab stands still', new Promise<void>((r) => { wake = r; })); x.w.later(); const p = x.press(x.p, 1, { quiet: true, alone: false }); await until('handed over', () => x.w.all().length > 0); const slow = x.p; x.p = t; return async () => { block(x.w.io); wake(); await p; slow.f.calm(); await slow.s.recover(); }; },
  async 't-over'(x) { x.w.waitMs = 60; await x.start(); x.w.later(); await x.press(); expire(x.w.io, 2 * HOUR); x.w.hit('its time is over, and it never came'); },
  async 'a-types'(x) { const v = Object.fromEntries(KINDS); await x.start(); x.f.nextState = (c) => ({ ...c, votes: c.votes + 1, extra: v }); await x.cut('after'); x.w.extra = v; await x.again(); x.w.hit('a Map, a Set, a Date and others in the new state (I235)'); },
  async 'a-over'(x) { await x.start(); let e: any; await x.p.s.providers.privateStateProvider.forContract(SPEC.contractAddress).set(SPEC.privateStateId, { votes: 0, secret: 'fresh' }).catch((y: any) => { e = y; }); x.say(e ? '(the write is refused)' : '(written)'); assert.ok((await x.press()).ok); e = undefined; await x.p.s.providers.privateStateProvider.forContract(SPEC.contractAddress).set(SPEC.privateStateId, { votes: 0, secret: 'fresh' }).catch((y: any) => { e = y; }); assert.ok(e, 'the app wrote over a state it has not read'); x.w.hit('the app writes over it'); },
};
/** I245: a chain made anew under the same name: no start beside the data of the one before (the way on: test/aside.unit.ts). Then a wallet that is on another network. */
async function remade<R>(x: X, start: (env: Record<string, unknown>) => Promise<R>): Promise<R> { await start({}).then(() => assert.fail('it started on a chain made anew'), (e) => { assert.ok(e.advice, String(e)); x.say(`(start: ${e.advice.code})`); }); return start({ networkId: 'preview' }); }
/** Everything is well again, and what was still running is over. */
async function well(x: X, end: void | (() => Promise<unknown>)) { if (end) await end(); const mine = x.p.f.account; void mine; x.calm(); x.p.f.account = 'c0'.repeat(32); block(x.w.io); seen.set(x, await x.p.s.recover()); await wait(5); }
const seen = new WeakMap<X, { advice: any }[]>();
/** The wallet refused, another request was made and then this one anew, and the refused one landed later: both are in effect, no backup can change that, and every device has to say so. */
async function twice(x: X, p: Page) { let now = await p.s.recover(); for (let i = 0; i < 5 && now.some((y) => y.advice.code === 'checking'); i++) { await wait(50); now = await p.s.recover(); } /* (the page's own look is under way) */ const rows = [...p.s.recovered, ...p.s.rows, ...now, ...(p === x.p ? seen.get(x) ?? [] : [])].map((r) => r.advice.code); assert.ok(rows.includes('double-landing'), `in effect ${x.sum()} times, and this device says ${rows.join(', ') || 'nothing'}`); x.say('(double-landing)'); x.cell.limit('24'); }
/** A device with nothing on it, what a file (or the store) and the code give it, and whether that is all there is. */
async function worth(x: X, file: any, what: string, late = false) { const v = await fresh(x, { store: false }), r = await v.s.restoreBackup(file, x.w.code); assert.ok(r.ok, `${what}: ${r.advice.code}`); await joined(v, false); await v.s.recover(); if (late) await twice(x, v); else await stateKept(x.w, v).catch((e) => { throw new Error(`${what}, on a device that had nothing: ${e.message}`); }); v.s.stop(); v.closed = true; }

type Do = (x: X, col: string, end: void | (() => Promise<unknown>)) => Promise<void>;
const three = <T>(col: string, x: X, f: (p: Page) => Promise<T>): Promise<T[]> => (col === 'p-same' ? Promise.all([f(x.p), f(x.p), f(x.p)]) : col === 'p-tab' ? x.w.page(x.p.d).then((t) => Promise.all([f(x.p), f(t)])) : f(x.p).then((r) => [r]));
const ROWS: Record<string, Do> = {
  async backup(x, col, end) {
    const rs = await three(col, x, (p) => p.s.makeBackup()); for (const r of rs) { sentence(r.advice); x.cell.also(`${r.ok ? 'file' : 'no file'} ${r.advice.code}`); if (!r.ok && r.advice.kind === 'show') assert.ok(r.advice.code !== 'backup-failed' || x.p.s.recovered.some((y) => y.advice.code === 'other-network'), 'no file, and no reason a person can do anything about'); }
    const up = await x.p.s.setUpBackup(); sentence(up.advice); x.say(`(place: ${up.advice.code})`); await well(x, end); if (col === 's-wiped') return; for (const r of rs) if (r.ok) await worth(x, r.file, 'the file made then', col === 'w-lied-other');
    const later = await x.p.s.makeBackup(); assert.ok(later.ok, `afterwards: ${later.advice.code}`); if (later.ok && col !== 'c-part' && col !== 'w-lied-other') await worth(x, later.file, 'the file made afterwards');
  },
  async restore(x, _col, end) {
    await wait(60); let b = await fresh(x); const rs = await three(_col, { ...x, p: b, w: x.w } as any, (p) => p.s.restoreBackup(null, x.w.code)); for (const r of rs) { sentence(r.advice); x.cell.also(r.advice.code); } await well(x, end);
    if (_col === 'c-other') b = await x.w.again(b); // (that page was opened on the other chain)
    if (!rs.some((r) => r.ok)) { const again = await b.s.restoreBackup(null, x.w.code); x.say(`(again: ${again.advice.code})`); assert.ok(again.ok, again.advice.text); } await joined(b, false); await b.s.recover(); if (_col === 'w-lied-other') return twice(x, b); await stateKept(x.w, b); if (_col === 'c-part') return; if (x.told.includes('ok') || (['p-device', 's-old'].includes(_col) && [...x.p.s.recovered, ...x.p.s.rows].some((r) => r.advice.code === 'saved'))) { assert.equal(x.sum(), 1); return x.say('(it was said to be saved)'); } const once = x.sum() === 1; await x.follow(b); if (once) assert.equal(x.sum(), 1);
  },
  async recover(x, col, end) {
    if (col === 'p-account') { const f = new Fault(); f.account = 'c1'.repeat(32); const o = await x.w.page(x.p.d, { f }); block(x.w.io); const rs = [...o.s.recovered, ...await o.s.recover()]; x.say(`(opened as the other account: ${[...new Set(rs.map((r) => r.advice.code))].join(', ') || 'nothing'})`); for (const r of rs) { sentence(r.advice); assert.notEqual(r.advice.code, 'saved'); } assert.ok(!(await o.s.join(SPEC)).ok, 'the data of one account opened as another'); o.s.stop(); o.closed = true; }
    const rows = (await three(col, x, (p) => p.s.recover())).flat(); x.say(`(${[...new Set(rows.map((r) => r.advice.code))].join(', ') || 'nothing'})`); for (const r of rows) { sentence(r.advice); if (['saved', 'refused-landed'].includes(r.advice.code)) assert.ok(x.sum() >= 1, 'said saved, and it is not on the chain'); if (r.advice.code === 'did-not-land') assert.equal(x.sum(), 0, 'said that it did not land, and it did'); }
    await well(x, end); if (col === 's-wiped') { assert.deepEqual(rows, []); return; } if (col === 'w-lied-other') return twice(x, x.p); if (col === 'c-part') return; if (x.sum() === 1) await stateKept(x.w, x.p); else await x.follow(); await x.end();
  },
  async result(x, col, end) {
    await well(x, end); if (col === 's-wiped') { const back = await x.p.s.restoreBackup(null, x.w.code); x.say(back.advice.code); assert.ok(back.ok); await joined(x.p, false); }
    const got = x.values, rows = [...x.p.s.recovered, ...x.p.s.rows, ...await x.p.s.recover()] as any[]; for (const r of rows) if ('result' in r) got.push(r.result);
    if (col === 'w-lied-other') return twice(x, x.p); if (col === 'c-part') { assert.ok(rows.some((r) => r.advice.code === 'partly-landed')); assert.ok(!got.length); return x.say('(no value: it did not succeed)'); }
    if (x.sum() === 0) await x.press(); if (!got.includes('reveal(1)')) { const r: any = await x.press(); if ('result' in (r.earlier ?? {})) got.push(r.earlier.result); }
    assert.ok(got.includes('reveal(1)'), `landed, and nobody can read what it returned (${got.map(String)})`); x.say('(the value is there)');
  },
};
/** Nothing of a request that was struck: the first joining, and data moved from an older store. */
const OLD = { state: { votes: 41, secret: 'old' }, signingKey: KEY5, journal: null };
/** The person's own data (one request made) is in the backup, and here is a first state or an older one: either the data comes in, or both stay as they are and the person is told. */
async function comesIn(x: X, r: Join, p: Page, back: { ok: boolean; advice: any }) {
  sentence(back.advice); if (r === 'first' || back.ok) { assert.ok(back.ok, `${back.advice.code}: the data of the backup does not come in any more`); assert.equal((await stateOf(p)).votes, 1); return; }
  assert.equal(back.advice.code, 'backup-parted'); await isThere(x, r, p); await wait(60); await p.s.makeBackup(); const c = await fresh(x, { store: false }), y = await c.s.restoreBackup(null, x.w.code); if (y.ok) assert.equal((await stateOf(c)).votes, 1, 'the backup of the other device was written over');
}
const ways = { first: (p: Page, v: any = { votes: 0, secret: 's' }) => p.s.joinAsNew(SPEC, v), adopt: (p: Page, v: any = OLD) => p.s.join(SPEC, { adopt: typeof v === 'function' ? v : async () => v }) }, want = { first: { votes: 0, secret: 's' }, adopt: OLD.state };
type Join = 'first' | 'adopt';
const isThere = async (x: X, r: Join, p = x.p) => { assert.deepEqual(await stateOf(p), want[r]); if (r === 'adopt') assert.deepEqual(await p.s.vault.getSigningKey(SPEC.contractAddress as any), KEY5); };
const go = async (x: X, r: Join, p = x.p, v?: any) => { const j: any = await ways[r](p, v); x.cell.also(j.ok ? 'joined' : j.advice.code); if (!j.ok) sentence(j.advice); return j; };
/** The wallet is asked for its account before anything is stored, and it does not say. */
async function asked(x: X, r: Join, what: string, says: () => Promise<any>) {
  let bad = true; const f = new Fault(), w = x.w.connected(x.w.d, f) as any, real = w.getShieldedAddresses; w.getShieldedAddresses = () => { if (!bad) return real(); x.w.hit(what); return says(); };
  x.p = await x.w.page(undefined, { f, opts: { wallet: w }, timing: { accountMs: 80 } }); const waited = timed(), j = await go(x, r); assert.ok(waited() < (SHIPPED?.accountMs ?? 80) + 2_900, 'it ends');
  if (!j.ok) { assert.equal((await rawVault(x.p.s.vault).list()).entries.length, 0, 'something was written'); bad = false; assert.ok((await go(x, r)).ok); } bad = false; await isThere(x, r);
}
const JOIN: Record<string, (x: X, r: Join) => Promise<void>> = {
  async 'cut-before'(x, r) { // killed before each of its writes
    for (let k = 0; k < 40; k++) { const y = new X(CALL, x.cell); y.p = await y.w.page(); const { life } = y.p.d; life.at = life.steps.length + k; let done = false; void ways[r](y.p).catch(() => {}).finally(() => { done = true; }); for (let i = 0; !life.dead && !done && i < 400; i++) await wait(2); const dead = life.dead; if (dead) x.w.hit('killed'); y.p = await y.w.again(y.p); const j = await go(x, r, y.p); assert.ok(j.ok, `killed at write ${k}: ${j.advice?.code}`); await isThere(y, r, y.p); y.w.stop(); if (!dead) return; }
  },
  async power(x, r) { x.p = await x.w.page(); const disk = await x.w.disk(x.p.d); assert.ok((await go(x, r)).ok); await wait(10); x.w.hit('the store went back'); x.p = await x.w.again(x.p, { level: disk }); const j: any = await x.p.s.join(SPEC); x.say(j.ok ? '(still there)' : `(${j.advice.code})`); assert.ok(j.ok, 'what was stored is gone after a power cut'); await isThere(x, r); },
  async 'w-silent'(x, r) { return asked(x, r, 'the wallet does not say which account it has', () => never); }, // (I199: joining asks for nothing else)
  async 'w-gone'(x, r) { return asked(x, r, 'disconnected', async () => { throw api('Disconnected', 'the connection was lost'); }); },
  async 'w-refuse'(x, r) { return asked(x, r, 'the person does not let it say the account', async () => { throw api('PermissionRejected', 'the user rejected'); }); }, // (there is no approval to refuse here, but there is this one)
  async 'c-index'(x, r) { let down = true; const find = (x.w.env(x.w.d, new Fault(), {}) as any).find; x.p = await x.w.page(undefined, { env: { find: async (...a: any[]) => { if (down) { x.w.hit('nobody answers'); throw new TypeError('fetch failed'); } return find(...a); } } }); const j = await go(x, r); assert.ok(!j.ok); down = false; if (!j.ok) assert.ok((await go(x, r)).ok); await isThere(x, r); },
  async 'c-other'(x, r) { x.p = await x.w.page(); assert.ok((await x.p.s.joinAsNew({ ...SPEC, contractAddress: OTHER }, { votes: 7, secret: 'x' })).ok); const was = x.w.io.read(); x.p.s.stop(); x.w.io.write({ ...was, genesis: 'ff'.repeat(32) }); x.w.hit('another chain'); x.p = await remade(x, (env) => x.w.again(x.p, { env })); assert.deepEqual((await rawVault(x.p.s.vault).list()).entries, [], 'the data of another network is in front of this one'); assert.ok((await go(x, r)).ok); await isThere(x, r); /* (I281: each network has stores of its own) */ x.p.s.stop(); x.w.io.write(was); x.p = await x.w.again(x.p); const mine = (await rawVault(x.p.s.vault).list()).entries.map((e: any) => e.contractAddress); assert.ok(mine.includes(OTHER) && !mine.includes(SPEC.contractAddress), 'stored beside the data of another chain'); assert.ok((await go(x, r)).ok); await isThere(x, r); },
  async 'c-new'(x, r) { let e: Error | undefined; const find = (x.w.env(x.w.d, new Fault(), {}) as any).find; x.p = await x.w.page(undefined, { env: { find: async (...a: any[]) => { if (e) { x.w.hit('of a newer ledger'); throw e; } return find(...a); } } }); for (e of upgraded()) { const j = await go(x, r); assert.ok(!j.ok); assert.equal(j.advice.code, 'app-outdated', `${e.name}: ${j.advice.code}`); } e = undefined; assert.ok((await go(x, r)).ok); await isThere(x, r); },
  async 'p-same'(x, r) { x.p = await x.w.page(); const js = await Promise.all([1, 2, 3].map(() => go(x, r))); x.w.hit('three at once'); assert.ok(js.every((j) => j.ok)); await isThere(x, r); },
  async 'p-diff'(x, r) { x.p = await x.w.page(); const [a, b] = await Promise.all([go(x, r), x.p.s.joinAsNew({ ...SPEC, contractAddress: OTHER }, { votes: 7, secret: 'x' })]); x.w.hit('another contract at once'); assert.ok(a.ok && b.ok); await isThere(x, r); assert.equal(((await rawVault(x.p.s.vault).forContract(OTHER).get(SPEC.privateStateId!)) as any).votes, 7); },
  async 'p-tab'(x, r) { x.p = await x.w.page(); const t = await x.w.page(x.p.d), other = r === 'first' ? { votes: 0, secret: 'of the other tab' } : { state: { votes: 41, secret: 'old' }, signingKey: KEY5, journal: null }, js = await Promise.all([go(x, r), go(x, r, t, other)]); x.w.hit('two tabs at once'); assert.ok(js.every((j) => j.ok)); const s = await stateOf(x.p); assert.deepEqual(await stateOf(t), s); x.p.c = js[0].contract; t.c = js[1].contract; x.w.code = await x.w.p.ready(x.p.s); assert.ok((await x.p.c!.callTx.reveal(1n)).ok); assert.equal((await stateOf(t)).votes, s.votes + 1); },
  async 'p-device'(x, r) { // the person had taken part on another device, and does this here first; then finds the code
    await x.start(); assert.ok((await x.press()).ok); await wait(30); const b = await fresh(x), j = await go(x, r, b); x.w.hit('another device'); assert.ok(j.ok); const back = await b.s.restoreBackup(null, x.w.code); x.say(`(then restored: ${back.advice.code})`); await comesIn(x, r, b, back);
  },
  async 'p-account'(x, r) { x.p = await x.w.page(); x.f.account = 'c1'.repeat(32); x.w.hit('another account now'); const j = await go(x, r); assert.ok(!j.ok, 'stored as the data of the account the page was opened with, while the wallet is on another one'); },
  async 'p-spell'(x, r) { // it joined while the wallet wrote the key in another way; and the older store has the name of the account as it was written then
    x.p = await x.w.page(undefined, { f: spelled() }); const asked: string[] = [], old = r === 'first' ? undefined : async ({ accountId }: any) => { asked.push(accountId); return accountId === ACCOUNT ? OLD : null; }; assert.ok((await go(x, r, x.p, old)).ok); await isThere(x, r); if (old) assert.deepEqual(asked, [SPELLED, ACCOUNT]); x.p = await x.w.again(x.p); x.w.hit('the same account, spelled in another way');
    const j: any = await x.p.s.join(SPEC); x.say(j.ok ? '(still there)' : `(${j.advice.code})`); assert.ok(j.ok, 'what is stored under the other spelling is not found'); await isThere(x, r); assert.ok((await go(x, r)).ok); await isThere(x, r);
  },
  async 'p-fresh'(x, r) { // a first state (or an old value) that is made anew at every press: the first one stays
    x.p = await x.w.page(); let n = 0; const make = () => ({ votes: 41, secret: `drawn ${++n}` }), v = () => (r === 'first' ? make() : async () => ({ state: make(), signingKey: KEY5, journal: null })); assert.ok((await go(x, r, x.p, v())).ok); const first = await stateOf(x.p); x.w.hit('pressed again with another value'); assert.ok((await go(x, r, x.p, v())).ok); x.p = await x.w.again(x.p); assert.ok((await go(x, r, x.p, v())).ok); assert.deepEqual(await stateOf(x.p), first);
  },
  async 's-fail'(x, r) { // each write, once or from there on
    for (const all of [false, true]) for (let k = 1; k < 40; k++) { const y = new X(CALL, x.cell); y.p = await y.w.page(); let i = 0, struck = 0; y.p.d.life.on = (what) => { if (/store put|^key$/.test(what)) return; if (++i === k || (all && i > k)) { struck++; x.w.hit('a write failed'); throw Object.assign(new Error('the disk is full'), { name: 'QuotaExceededError' }); } }; const j = await go(x, r, y.p); y.calm(); if (!struck) { y.w.stop(); break; } if (!j.ok) { y.p = await y.w.again(y.p); const z = await go(x, r, y.p); assert.ok(z.ok, `write ${k}: ${z.advice?.code}`); } await isThere(y, r, y.p); y.w.stop(); }
  },
  async 's-wiped'(x, r) { await x.start(); assert.ok((await x.press()).ok); await wait(30); x.p.s.stop(); x.p.closed = true; x.p = await fresh(x); x.w.hit('nothing is left'); const j: any = await x.p.s.join(SPEC); assert.ok(!j.ok); x.say(`(join: ${j.advice.code})`); sentence(j.advice); assert.ok((await go(x, r)).ok); const back = await x.p.s.restoreBackup(null, x.w.code); x.say(`(then restored: ${back.advice.code})`); await comesIn(x, r, x.p, back); },
  /** While the journal of before has an open request nothing goes past it, and nothing is written; once that app has finished it, its data comes in with what the request did. */
  async 's-old'(x, r) {
    const o = await pieces(x, KEY5); x.p = await x.w.page(); x.w.code = await x.w.p.ready(x.p.s); for (const k of r === 'first' ? ['adopt', 'first'] as const : ['adopt'] as const) { const no = await go(x, k, x.p, k === 'adopt' ? o.give : { votes: 0, secret: 'of a new person' }); assert.ok(!no.ok, 'the old journal was left behind'); } assert.equal((await rawVault(x.p.s.vault).list()).entries.length, 0, 'something was written'); assert.equal(x.w.all().length, 2);
    await o.finish(); assert.equal(o.state.votes, 2); let j = await go(x, 'adopt', x.p, o.give); assert.ok(j.ok); if (r === 'first') { j = await go(x, 'first', x.p, { votes: 0, secret: 'of a new person' }); assert.ok(j.ok); } assert.equal((await stateOf(x.p)).votes, 2, 'written over'); x.p.c = j.contract; const q = await x.press(x.p, 2); assert.ok(q.ok, codeOf(q)); await x.end(x.p, 1, 2);
  },
  async 't-late'(x, r) { // the network answers this joining only after a restore has brought the person's data
    await x.start(); assert.ok((await x.press()).ok); await wait(30); let answer!: () => void; const slow = new Promise<void>((y) => { answer = y; }), find = (x.w.env(x.p.d, x.f, {}) as any).find, b = await x.w.page(new PayDevice(x.w.bank), { env: { find: async (...a: any[]) => { x.w.hit('asked, no answer yet'); await slow; return find(...a); } } }), p = go(x, r, b); await until('it is asked', () => x.w.hits > 0); const back = b.s.restoreBackup(null, x.w.code); await wait(20); answer(); await p; const y = await back; x.say(`(restored: ${y.advice.code})`); await comesIn(x, r, b, y);
  },
  async 't-both'(x, r) { await x.start(); assert.ok((await x.press()).ok); await wait(30); const b = await fresh(x), all = await Promise.all([go(x, r, b), b.s.restoreBackup(null, x.w.code), b.s.recover(), b.s.makeBackup()]); x.w.hit('beside a restore, a recovery and a backup'); let back = all[1]; x.say(`(restored: ${back.advice.code})`); if (!back.ok) { back = await b.s.restoreBackup(null, x.w.code); x.say(`(again: ${back.advice.code})`); } await comesIn(x, r, b, back); },
  async 't-frozen'(x, r) { x.p = await x.w.page(); let answer!: () => void; const slow = new Promise<void>((y) => { answer = y; }), find = (x.w.env(x.p.d, x.f, {}) as any).find, t = await x.w.page(x.p.d, { env: { find: async (...a: any[]) => { x.w.hit('stands still'); await slow; return find(...a); } } }), p = go(x, r, t); await until('it is asked', () => x.w.hits > 0); const j: any = await go(x, r); assert.ok(j.ok); x.p.c = j.contract; x.w.code = await x.w.p.ready(x.p.s); assert.ok((await x.p.c!.callTx.reveal(1n)).ok); answer(); let q: any = await p; if (!q.ok) { /* (on a slow device what the other tab did took longer than the 30 s a join waits: given up, and that was so) */ assert.equal(q.advice.code, 'network-down'); q = await go(x, r, t); } assert.ok(q.ok); assert.equal((await stateOf(t)).votes, want[r].votes + 1, 'the tab that woke up put the first value back'); },
  async 't-over'(x, r) { x.p = await x.w.page(undefined, { timing: { contractWaitMs: 100 }, env: { find: () => { x.w.hit('no answer, ever'); return never; } } }); const t = performance.now(), j: any = await Promise.race([go(x, r), wait(5_000).then(() => null)]); assert.ok(j, 'the network never answers, and neither does this: no sentence after 5 s where the limit is 0.1 s'); x.say(`(${Math.round(performance.now() - t) < 2_000 ? 'in time' : 'late'})`); assert.ok(!j.ok); },
  async 'a-types'(x, r) { // I235
    const given = (v: unknown) => (r === 'first' ? { votes: 0, secret: 's', v } : { state: { votes: 41, secret: 'old', v }, signingKey: KEY5, journal: null }), of = async (p: Page) => (await stateOf(p)).v;
    for (const [what, v] of KINDS) { const y = new X(CALL, x.cell); y.p = await y.w.page(); x.w.hit(what); const j = await go(x, r, y.p, given(v)); assert.ok(j.ok, `${what}: ${j.advice?.code}`); y.p.c = j.contract; const code = await y.w.p.ready(y.p.s); y.w.extra = 0; const c: any = await y.p.c!.callTx.reveal(1n); x.cell.also(codeOf(c)); assert.ok(c.ok, codeOf(c)); assert.deepStrictEqual(await of(y.p), v); const file = await y.p.s.makeBackup(); assert.ok(file.ok, file.advice.code); const b = await y.w.page(new PayDevice(y.w.bank), { store: false }); y.w.disks.set(b.d, new Map()); const back = await b.s.restoreBackup(file.file, code); assert.ok(back.ok, back.advice.code); assert.deepStrictEqual(await of(b), v, `${what} on a new device`); y.w.stop(); }
    const y = new X(CALL, x.cell); y.p = await y.w.page(); x.w.hit('a function'); assert.equal((await go(x, r, y.p, given(NO_KIND))).advice.code, 'app-config'); assert.equal(await stateOf(y.p), null); assert.ok((await go(x, r, y.p)).ok); await isThere(y, r, y.p); y.w.stop();
  },
  async 'a-over'(x, r) { x.p = await x.w.page(); assert.ok((await go(x, r)).ok); await x.again({ attach: false }); let e: any; await x.p.s.providers.privateStateProvider.forContract(SPEC.contractAddress).set(SPEC.privateStateId, { votes: 0, secret: 'fresh' }).catch((y: any) => { e = y; }); x.w.hit('the app writes over it'); assert.ok(e, 'written over'); const j = await go(x, r, x.p, r === 'first' ? { votes: 0, secret: 'once more' } : { state: { votes: 1, secret: 'another' }, signingKey: KEY5, journal: null }) as any; if (r === 'adopt') { assert.ok(!j.ok, 'the old store has something else now (I210)'); assert.ok((await j.choose('here')).ok); } else assert.ok(j.ok); await isThere(x, r); },
};

/** s-old (I344, I347): what the old app has, met by the rows that are no request and no joining. */
const OLD_APP: Record<string, (x: X) => Promise<void>> = {
  /** Before the data came over there is no file, and the sentence says where the data is; afterwards the file has it. */
  async backup(x) {
    const o = await pieces(x, KEY5); await o.finish(); x.p = await x.w.page(); const no = await x.p.s.makeBackup(); assert.ok(!no.ok); sentence(no.advice); x.say(no.advice.code); assert.equal(no.advice.code, 'state-missing'); assert.match(no.advice.text, /open your data in it first/);
    x.w.code = await x.w.p.ready(x.p.s); const last = adopting(x, o); await joined(x.p, false); assert.ok(last.j.ok); const file = await x.p.s.makeBackup(); x.say(`(moved: ${file.advice.code})`); assert.ok(file.ok); await worth(x, file.file, 'the file made after the move');
  },
  /** A backup of this device comes back before the first joining here, and the old store has gone on from it: nobody passes it over. */
  async restore(x) {
    const o = await oldAppOf(x, KEY5); await o.call('vote', [9n]); x.p = await x.w.page(); x.w.code = await x.w.p.ready(x.p.s); adopting(x, o); await joined(x.p, false); await wait(60); const file = await x.p.s.makeBackup(); assert.ok(file.ok);
    await o.lose('reveal', [1n]); await o.finish(); assert.equal(o.state.votes, 2); const b = x.p = await fresh(x), r = await b.s.restoreBackup(file.file, x.w.code); x.say(r.advice.code); assert.ok(r.ok, r.advice.text); const last = adopting(x, o, undefined, b);
    await joined(b, false).then(() => assert.fail('the old store has newer data, and nobody said so'), (e) => { if (!last.j) throw e; }); x.say(`(join: ${last.j.advice.code})`); assert.equal(last.j.advice.code, 'changed-elsewhere'); sentence(last.j.advice); assert.ok((await last.j.choose('old')).ok); await joined(b, false); const asked = await x.press(b, 2); assert.equal(asked.advice?.code, 'backup-gap', 'once, as after every file'); const q = await x.press(b, 2); assert.ok(q.ok, codeOf(q)); await x.end(b, 1, 2);
  },
  /** Looking again names what the old app has under way, for as long as it is; and does nothing of its own with it. */
  async recover(x) {
    const o = await oldAppOf(x, KEY5); await o.call('vote', [9n]); x.p = await x.w.page(); x.w.code = await x.w.p.ready(x.p.s); adopting(x, o); await joined(x.p, false); await o.lose('reveal', [1n]); const n = x.w.all().length, rows = await x.p.s.recover(); for (const r of rows) sentence(r.advice); x.say(`(${rows.map((r) => r.advice.code).join(', ') || 'nothing'})`);
    assert.deepEqual(rows.map((r) => r.advice.code), ['previous-call-open']); assert.equal(x.w.all().length, n); await o.finish(); assert.deepEqual(await x.p.s.recover(), [], 'it is over'); assert.equal(o.state.votes, 2);
  },
};

/** Stopping a request: it waits in the wallet's window (or for the proof), and the situation comes. */
const STOP: Record<string, (x: X, s: { p: Promise<any>; answer(): void; refuse(e: Error): void; row: any }) => Promise<string | void>> = {
  async 'cut-before'(x) { x.p.d.life.dead = true; x.w.hit('the page died while it waited'); await x.again(); assert.equal(x.w.all().length, 0, 'it went by itself'); return 'dead'; },
  async 'cut-after'(x, s) { x.w.later(); x.f.answer = x.w.never('no answer'); s.answer(); await until('handed over', () => x.w.all().length > 0); await s.row.cancel(); return 'late'; },
  async 'cut-landed'(x, s) { x.f.answer = x.w.counted('in a block, the page not told', wait(30)); s.answer(); await until('in a block', () => x.w.all().length > 0); await s.row.cancel(); return 'late'; },
  async power(x, s) { await wait(80); /* (the first backup is up) */ const disk = await x.w.disk(x.p.d); await s.row.cancel(); x.say(codeOf(await s.p)); await wait(5); x.w.hit('the store went back'); await x.again({ level: disk }); assert.equal(x.w.all().length, 0, 'it went by itself'); const q = await x.press(); if (q.ok) return 'done'; const o = await x.p.s.takeOver(); x.say(`(taken over: ${o.advice.code})`); await joined(x.p, false); await x.follow(); assert.notEqual(q.advice.code, 'changed-elsewhere', 'after a power cut the next request is stopped with "another device goes on with this data": there is no other device'); return 'done'; },
  async 'w-refuse'(x, s) { const c = s.row.cancel(); s.refuse(rejected()); x.w.hit('refused in that moment'); await c; },
  async 'w-silent'(x, s) { x.w.hit('the window never answers'); await s.row.cancel(); },
  async 'w-gone'(x, s) { const c = s.row.cancel(); s.refuse(api('Disconnected', 'gone')); x.w.hit('disconnected in that moment'); await c; },
  async 'w-lied'(x, s) { x.w.settleMs = 2_000; x.w.later(); x.f.relayed = throwing(x, rejected, 'relayed, and said refused'); s.answer(); await until('handed over', () => x.w.all().length > 0); await s.row.cancel(); return 'late'; },
  async 'c-node'(x, s) { x.f.submit = throwing(x, node196, 'refused by the node'); s.answer(); await s.p; await s.row.cancel(); return 'late'; },
  async 'c-part'(x, s) { x.f.submit = (id) => { statuses.set(id, 'FailEntirely'); x.w.hit('in a block, failed'); }; x.w.waitMs = 60; s.answer(); await until('handed over', () => x.w.all().length > 0); await s.row.cancel(); await s.p; expire(x.w.io, 2 * HOUR); return 'late'; },
  async 'c-index'(x, s) { edit(x.w.io, (w) => { w.offline = true; }); x.w.hit('nobody answers'); await s.row.cancel(); },
  async 'c-other'(x, s) { const was = x.w.io.read().genesis; edit(x.w.io, (w) => { w.genesis = 'ff'.repeat(32); }); x.w.hit('another chain'); await s.row.cancel(); await s.p; edit(x.w.io, (w) => { w.genesis = was; }); },
  async 'c-new'(x, s) { x.w.lies = async () => { throw otherSchema(); }; const c = s.row.cancel(); s.refuse(upgraded()[0]); x.w.hit('the network is a newer one, said in that moment'); await c; },
  async 'p-same'(x, s) { await Promise.all([s.row.cancel(), s.row.cancel(), s.row.cancel()]); x.w.hit('stopped three times'); },
  async 'p-diff'(x, s) { await s.row.cancel(); await s.p; x.calm(); x.w.hit('another one at once'); const q = await x.press(x.p, 2); assert.ok(q.ok, codeOf(q)); },
  async 'p-tab'(x, s) { const t = await x.w.page(x.p.d); await joined(t, false); const r = await x.press(t, 2, { alone: false }); assert.ok(!r.ok); x.w.hit('another tab waits'); await s.row.cancel(); await s.p; const q = await x.press(t, 2, { alone: false }); assert.ok(q.ok, codeOf(q)); },
  async 'p-device'(x, s) { await s.row.cancel(); await s.p; x.calm(); await until('a backup is there', () => x.w.p.shelf.data.size > 0); const b = await fresh(x), r = await b.s.restoreBackup(null, x.w.code); x.w.hit('another device'); assert.ok(r.ok, r.advice.code); await joined(b, false); await b.s.recover(); assert.equal(x.w.all().length, 0, 'the other device sent what was stopped here'); await x.follow(b); return 'done'; },
  async 'p-account'(x, s) { x.f.account = 'c1'.repeat(32); x.w.hit('another account now'); await s.row.cancel(); await s.p; x.f.account = 'c0'.repeat(32); },
  async 'p-spell'(x, s) { x.f.account = SPELLED; x.w.hit('the same account, spelled in another way'); await s.row.cancel(); },
  async 'p-fresh'(x, s) { await s.row.cancel(); x.w.hit('pressed again with another argument'); }, // (stop() presses until it is done)
  async 's-fail'(x, s) { x.p.d.life.on = (what) => { if (/hand over|store put/.test(what)) return; x.w.hit('a write failed'); throw Object.assign(new Error('the disk is full'), { name: 'QuotaExceededError' }); }; await s.row.cancel(); x.p.d.life.on = undefined; if (!(await Promise.race([s.p.then(() => true), wait(200).then(() => false)]))) { const row: any = x.p.s.rows.findLast((r) => r.cancel); assert.ok(row, 'it could not be stopped, and nothing says so'); x.say(`(row: ${row.advice.code})`); await row.cancel(); } },
  async 's-wiped'(x, s) { x.p.d.journal.m = new Map(); await x.p.d.level.clear().catch(() => {}); x.w.hit('the browser cleared it all'); await s.row.cancel(); s.answer(); const r = await s.p; x.say(codeOf(r)); assert.ok(!r.ok); await wait(20); assert.equal(x.w.all().length, 0, 'stopped by the person, and it went'); return 'done'; },
  async 'v-silent'(x, s) { x.w.hit('no proof'); await s.row.cancel(); },
  async 'v-dust'(x, s) { const c = s.row.cancel(); s.refuse(noDust()); x.w.hit('too little DUST, said in that moment'); await c; },
  async 't-late'(x, s) { await s.row.cancel(); await s.p; s.answer(); x.w.hit('the answer came after all'); await wait(30); assert.equal(x.w.all().length, 0); },
  async 't-both'(x, s) { await Promise.all([s.row.cancel(), x.p.s.recover(), x.p.s.makeBackup(), x.p.s.setUpBackup()]); x.w.hit('beside a recovery and a backup'); },
  async 't-frozen'(x, s) { edit(x.w.io, (w) => { w.chainTime += 3 * HOUR; }); x.w.hit('three hours later'); await s.row.cancel(); },
  async 't-over'(x, s) { const waited = timed(); x.w.hit('timed'); await s.row.cancel(); await s.p; assert.ok(waited() < 1_000, `it took ${Math.round(waited())} ms`); },
  async 'a-types'(x, s) { x.w.hit('a Map, a Set, a Date and others in the state and in what the request makes of it'); await s.row.cancel(); await s.p; const v = await stateOf(x.p); assert.deepStrictEqual(v.extra, x.w.extra); const e = (await rawVault(x.p.s.vault).list()).entries.length; assert.ok(e >= 1); await x.again({ attach: false }); await joined(x.p, false); assert.deepStrictEqual((await stateOf(x.p)).extra, x.w.extra, 'opened again'); }, // (cancel() writes the entry again, with these in it)
  async 'a-over'(x, s) { const app = x.p.s.providers.privateStateProvider.forContract(SPEC.contractAddress); const was = await app.get(SPEC.privateStateId); await app.set(SPEC.privateStateId, { ...was, note: 'of the app' }); x.w.hit('the app changed it, knowing it'); await s.row.cancel(); await s.p; assert.equal((await stateOf(x.p)).note, 'of the app'); },
};
const stop = (col: string) => async (x: X) => {
  x.w.stallMs = 20; if (col === 'p-fresh') x.a = FRESH.call; await x.start(); if (col === 'a-types') { x.w.extra = Object.fromEntries(KINDS); x.f.nextState = (c) => ({ ...c, votes: c.votes + 1, extra: x.w.extra }); assert.ok((await x.press(x.p, 2)).ok); } let answer!: () => void, refuse!: (e: Error) => void; const w = new Promise<void>((ok, no) => { answer = ok; refuse = no; }); w.catch(() => {}); if (col === 'v-silent') x.f.prove = w; else x.f.window = w;
  const p = x.press(x.p, 1, { quiet: true, alone: false }); p.catch(() => {}); let row: any; await until('a way to stop', () => !!(row = x.p.s.rows.findLast((r) => r.cancel))); sentence(row.advice); x.say(`(row: ${row.advice.code})`); const how = await STOP[col](x, { p, answer, refuse, row }); if (how === 'done') return;
  if (how === 'dead') return x.follow(); const r = await p; x.say(codeOf(r)); if (how === 'late') { const late = x.p.s.rows.findLast((y) => y.advice.code === 'cancel-too-late'); if (late) x.say('(cancel-too-late)'); x.calm(); block(x.w.io); return r.ok ? x.end() : x.follow(); }
  assert.ok(!r.ok); assert.equal(r.status, 'not-sent', codeOf(r)); x.calm(); answer(); await wait(10); assert.equal(x.w.landed('reveal(1)').length, 0, 'stopped, and it went'); await x.follow();
};
/** The restore itself cut short, failing, or given a code typed another way. */
const RESTORE: Record<string, (x: X) => Promise<void>> = {
  async power(x) { // it dies in the middle, at each write; and what it had written goes back
    await x.start(); await x.cut('after'); for (const back of [false, true]) for (let k = 0; k < 80; k += back ? 3 : 1) { let b = await fresh(x); const disk = await x.w.disk(b.d), { life } = b.d; life.at = life.steps.length + k; let done = false; void b.s.restoreBackup(null, x.w.code).catch(() => {}).finally(() => { done = true; }); for (let i = 0; !life.dead && !done && i < 400; i++) await wait(3); const dead = life.dead; if (dead) x.w.hit('dead in the middle'); b = await x.w.again(b, back ? { level: disk } : {}); const r = await b.s.restoreBackup(null, x.w.code); x.cell.also(r.advice.code); assert.ok(r.ok, `cut ${k}: ${r.advice.code}`); await joined(b, false); await b.s.recover(); await stateKept(x.w, b); b.s.stop(); b.closed = true; if (!dead) break; }
  },
  async 's-fail'(x) {
    await x.start(); await x.cut('after'); for (const all of [false, true]) for (let k = 1; k < 80; k++) { let b = await fresh(x), i = 0, struck = 0; b.d.life.on = (what) => { if (/store put|^key$/.test(what)) return; if (++i === k || (all && i > k)) { struck++; x.w.hit('a write failed'); throw Object.assign(new Error('the disk is full'), { name: 'QuotaExceededError' }); } }; const r = await b.s.restoreBackup(null, x.w.code); sentence(r.advice); x.cell.also(r.advice.code); b.d.life.on = undefined; if (!struck) { b.s.stop(); b.closed = true; break; } if (!r.ok) { b = await x.w.again(b); const z = await b.s.restoreBackup(null, x.w.code); x.cell.also(z.advice.code); assert.ok(z.ok, `write ${k}: ${z.advice.code}`); } await joined(b, false); await b.s.recover(); await stateKept(x.w, b).catch((e) => { throw new Error(`write ${k} (${r.advice.code}): ${e.message}`); }); b.s.stop(); b.closed = true; }
  },
  async 'a-nfc'(x) { // the only thing a person types: the code, in small letters, with spaces, in full width, in decomposed form
    await x.start(); assert.ok((await x.press()).ok); await wait(30); const wide = (s: string) => [...s].map((c) => (c >= '!' && c <= '~' ? String.fromCharCode(c.charCodeAt(0) + 0xfee0) : c)).join(''); for (const [what, typed] of [['small letters', x.w.code.toLowerCase()], ['spaces', ` ${x.w.code.replaceAll('-', ' ')} `], ['full width', wide(x.w.code)], ['NFD', x.w.code.normalize('NFD')]]) { const b = await fresh(x), r = await b.s.restoreBackup(null, typed); x.w.hit(what); x.cell.also(r.advice.code); assert.ok(r.ok || r.advice.code === 'backup-code-typo', `${what}: ${r.advice.code} ${r.advice.text}`); if (!r.ok) x.say(`(${what} is not taken)`); b.s.stop(); b.closed = true; }
  },
};
/** The app's own old store (the official one) has a password that the person types, and it is typed on another keyboard: nothing comes in and nothing is written; tried in both forms (docs/START-DETAILS.md, `adopt`), it does. */
export async function adoptTyped(x: X) {
  let db!: MemoryLevel<string, string>; const at = SPEC.contractAddress, made = '우리집-Pässwort-19!', old = (typed: string) => levelPrivateStateProvider({ midnightDbName: 'old-app', accountId: 'c0'.repeat(32), privateStoragePasswordProvider: () => typed, levelFactory: () => db } as any) as any;
  for (const form of ['NFC', 'NFD'] as const) {
    db = new MemoryLevel<string, string>(); const was = old(made.normalize(form)); await was.forContract(at).set(SPEC.privateStateId, OLD.state); await was.setSigningKey(at, KEY5); const typed = made.normalize(form === 'NFC' ? 'NFD' : 'NFC'); assert.notEqual(typed, made.normalize(form)); x.w.hit('typed in the other form');
    const read = (pw: string) => async () => { const o = old(pw); return { state: await o.forContract(at).get(SPEC.privateStateId), signingKey: await o.getSigningKey(at), journal: null }; }; const y = new X(CALL, x.cell); y.p = await y.w.page();
    try { const j = await go(x, 'adopt', y.p, read(typed)); assert.ok(!j.ok); assert.equal(j.advice.code, 'join-failed', j.advice.text); assert.equal((await rawVault(y.p.s.vault).list()).entries.length, 0, 'something was written');
      const both = await go(x, 'adopt', y.p, async () => { let e: unknown; for (const pw of new Set([typed, typed.normalize('NFC'), typed.normalize('NFD')])) try { return await read(pw)(); } catch (err) { e = err; } throw e; }); assert.ok(both.ok); await isThere(x, 'adopt', y.p);
    } finally { y.w.stop(); }
  }
}
const FAIL: Record<string, Do> = {
  async backup(x) { await x.start(); await x.cut('after'); await x.again(); for (const read of [false, true]) for (let k = 1; k < 40; k++) { let i = 0, struck = 0; const level: any = x.p.d.level, get = level._get; if (read) level._get = async (...a: unknown[]) => { if (++i === k) { struck++; x.w.hit('a read failed'); throw new Error('the disk cannot be read'); } return get(...a); }; else x.p.d.life.on = (what) => { if (/store put|^key$/.test(what)) return; if (++i === k) { struck++; x.w.hit('a write failed'); throw Object.assign(new Error('the disk is full'), { name: 'QuotaExceededError' }); } }; const r = await x.p.s.makeBackup(); level._get = get; x.p.d.life.on = undefined; sentence(r.advice); x.cell.also(`${r.ok ? 'file' : 'no file'} ${r.advice.code}`); if (r.ok) await worth(x, r.file, `${read ? 'read' : 'write'} ${k} failed`); else { const z = await x.p.s.makeBackup(); assert.ok(z.ok, z.advice.code); } if (!struck) break; } if (!x.w.hits) x.w.hit('none to fail'); },
  async recover(x) { for (const all of [false, true]) for (let k = 1; k < 30; k++) { const y = new X(CALL, x.cell); y.say = x.cell.also; await y.start(); y.w.waitMs = 60; await y.cut('after'); let i = 0, struck = 0; const next = await y.w.again(y.p).catch((e) => { throw e; }); y.p = next; await joined(y.p, false); y.p.s.stop(); void i; edit(y.w.io, () => {}); y.w.stop(); { const z = new X(CALL, x.cell); z.say = x.cell.also; z.w.waitMs = 60; await z.start(); z.w.later(); await z.press(z.p, 1, { quiet: true }); block(z.w.io); z.p.d.life.on = (what) => { if (/store put|^key$|hand over|answered/.test(what)) return; if (++i === k || (all && i > k)) { struck++; x.w.hit('a write failed'); throw Object.assign(new Error('the disk is full'), { name: 'QuotaExceededError' }); } }; const rows = await z.p.s.recover(); for (const r of rows) { sentence(r.advice); x.cell.also(r.advice.code); } z.calm(); if (struck) { await z.p.s.recover(); await stateKept(z.w, z.p).catch((e) => { throw new Error(`write ${k}: ${e.message}`); }); z.say = x.cell.also; await z.follow(); } z.w.stop(); } if (!struck) break; } },
  async result(x) { for (let k = 1; k < 30; k++) { const z = new X(CALL, x.cell); z.say = x.cell.also; await z.start(); let i = 0, struck = 0; z.p.d.life.on = (what) => { if (/store put|^key$|hand over|answered/.test(what)) return; if (++i === k) { struck++; x.w.hit('a write failed'); throw Object.assign(new Error('the disk is full'), { name: 'QuotaExceededError' }); } }; const r = await z.press(z.p, 1, { quiet: true }); z.calm(); if (!struck) { z.w.stop(); break; } if (r.ok) assert.equal(r.result.result, 'reveal(1)'); else { z.p = await z.w.again(z.p); await joined(z.p, false); const rows = z.p.s.recovered; if (z.sum() === 1) assert.ok(rows.some((y) => y.result === 'reveal(1)'), `write ${k}: landed, and what it returned is nowhere (${rows.map((y) => `${y.advice.code} ${y.resultMissing ?? ''}`)})`); } z.w.stop(); } },
};

const COLS = Object.keys(STRUCK).concat('s-fail'); void doc; void PW;
const jobs = [
  ...Object.keys(ROWS).flatMap((row) => COLS.map((col) => ({ row, col, run: async (x: X) => { const own = row === 'restore' ? RESTORE[col] : col === 's-fail' ? (y: X) => FAIL[row](y, col, undefined) : undefined; if (own) return own(x); if (row === 'restore' && col === 's-wiped') await STRUCK['s-wiped'](x).then(() => ROWS.restore(x, col, undefined)); else await ROWS[row](x, col, await STRUCK[col](x)); } }))),
  { row: 'restore', col: 'a-nfc', run: RESTORE['a-nfc'] }, { row: 'adopt', col: 'a-nfc', run: adoptTyped },
  ...(['first', 'adopt'] as const).flatMap((row) => Object.keys(JOIN).map((col) => ({ row, col, run: (x: X) => JOIN[col](x, row) }))),
  ...Object.keys(OLD_APP).map((row) => ({ row, col: 's-old', run: OLD_APP[row] })),
  ...Object.keys(STOP).map((col) => ({ row: 'cancel', col, run: stop(col) })),
];
export const MORE: Job[] = jobs.map((j) => ({ ...j, run: async (cell: Cell) => { const x = new X(CALL, cell); cell.world = x.w; try { await j.run(x); } finally { x.w.stop(); } } }));
if (process.argv[1]?.endsWith('situations.more.unit.ts')) await cells('b', MORE);
