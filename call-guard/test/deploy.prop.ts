// start/deploy.ts against a model (I60-I65): random histories of two devices of one account and one chain. deploy() from one or two
// tabs for two private state ids, with a wallet that answers, refuses (having relayed it or not) or says nothing; a transaction
// that lands, stays in the pool, fails or is lost; the process killed before any one of its writes or hand-overs; any one write
// failing; no network; a reload; a backup at any moment and any file restored on either device; join(). The model knows the
// chain, what was made for each deployment and which addresses a person was told, and reads no verdict:
//   at every hand-over   the journal has its address, key, first state, ids, TTL and bytes (I60), and no earlier deployment of this device
//                        and id is unheard: landed ones were told, others were refused by the wallet or can never land (I63)
//   after every step     a landed one is in the vault or, whole, in the journal (I61); of one that is not on chain nothing is in the vault
//                        (I62); an address is only ever given out for a contract on chain, "do it again" only when nothing is under way (I65)
//   at the end           with the network back, every landed one is stored exactly on each device that knows it, nothing is left of the
//                        others, and deploy() goes again after telling each landing nobody had heard of (I63); no secret in any result (I65)
//   node test/deploy.prop.ts          FC_RUNS=1000 FC_SEED=1 node test/deploy.prop.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { decode } from '../src/core/codec.ts';
import * as fc from 'fast-check';
import type { DeployOutcome, StartSession } from '../start/index.ts';
import type { JournalEntry } from '../src/browser.ts';
import { isDeploymentState } from '../portable/index.ts';
import type { Hooks } from './start.fixture.ts';
import { Device, SPEC, block, clean, edit, expire, held, memoryWorld, statuses, type Made } from './deploy.fixture.ts';

const RUNS = Number(process.env.FC_RUNS ?? 80), SEED = process.env.FC_SEED ? Number(process.env.FC_SEED) : (Date.now() ^ (process.pid << 8)) >>> 0;
const IDS = ['owner', 'second'];
interface Fact extends Made { dev: number; id: string; refused: boolean; told: Set<number>; knows: Set<number>; /** A restore that failed or was cut left one of the two there: the same file has to end it. */ partly: Map<number, number> }

type Wallet = 'answers' | 'refuses' | 'relays and refuses' | 'silent';
type Op = { t: 'deploy'; d: number; id: number; wallet: Wallet; when: 'now' | 'later'; tabs: 1 | 2; cut: number | null; fail: number | null }
  | { t: 'recover' | 'reload' | 'make' | 'told'; d: number; cut: number | null } | { t: 'restore'; d: number; f: number; cut: number | null; fail: number | null } | { t: 'join'; d: number; n: number }
  | { t: 'block' | 'expire' | 'offline' } | { t: 'fails' };
const D = fc.integer({ min: 0, max: 1 }), maybe = (w: number, n: number) => fc.oneof({ weight: w, arbitrary: fc.constant(null) }, { weight: 1, arbitrary: fc.nat(n) });
const op: fc.Arbitrary<Op> = fc.oneof(
  { weight: 9, arbitrary: fc.record({ t: fc.constant('deploy' as const), d: D, id: fc.constantFrom(0, 0, 0, 1), wallet: fc.constantFrom<Wallet>('answers', 'answers', 'answers', 'refuses', 'relays and refuses', 'silent'), when: fc.constantFrom('now' as const, 'later' as const), tabs: fc.constantFrom(1 as const, 1 as const, 2 as const), cut: maybe(1, 14), fail: maybe(4, 14) }) },
  { weight: 3, arbitrary: fc.record({ t: fc.constantFrom('recover' as const, 'reload' as const, 'told' as const), d: D, cut: maybe(3, 5) }) }, { weight: 3, arbitrary: fc.record({ t: fc.constant('make' as const), d: D, cut: maybe(8, 3) }) },
  { weight: 4, arbitrary: fc.record({ t: fc.constant('restore' as const), d: D, f: fc.nat(30), cut: maybe(3, 12), fail: maybe(6, 10) }) }, { weight: 2, arbitrary: fc.record({ t: fc.constant('join' as const), d: D, n: fc.nat(30) }) },
  { weight: 4, arbitrary: fc.constant({ t: 'block' as const }) }, { weight: 2, arbitrary: fc.constant({ t: 'expire' as const }) }, { weight: 1, arbitrary: fc.constant({ t: 'offline' as const }) }, { weight: 1, arbitrary: fc.constant({ t: 'fails' as const }) });

const seen = new Map<string, number>(); const count = (k: string) => seen.set(k, (seen.get(k) ?? 0) + 1);

async function run(ops: Op[]) {
  const io = memoryWorld(), facts: Fact[] = [], given: unknown[] = [], files: { file: File; code: string; holds: Fact[] }[] = [];
  const devs = [0, 1].map(() => new Device(io)), hooks: Hooks[] = [{}, {}], tabs: StartSession[][] = [[], []]; let broken: unknown = null, wallet: Wallet = 'answers';
  const onChain = (m: Made) => io.read().landed[m.tx] !== undefined && !statuses.has(m.tx), underWay = (m: Made) => io.read().mempool[m.tx] !== undefined;
  const entries = (d: number) => [...devs[d].deploys.m.values()].map((x) => decode<JournalEntry>(x)), entryOf = (d: number, m: Made) => entries(d).find((e) => e.contractAddress === m.address); // read as it lies in the store
  /** Before the bytes go. A check that fails here is kept for later (`broken`): call-guard would turn it into a result. */
  const handOver = (d: number, id: string) => {
    const same = facts.find((x) => x.tx === id); if (same) { assert.ok(!same.refused, 'the wallet refused these bytes'); count('the same bytes again'); return; } // I47: one contract, whatever comes of it
    const m = devs[d].made.find((x) => x.tx === id)!, e = entryOf(d, m); assert.ok(e, 'I60: handed over without an entry');
    const f: Fact = Object.assign(m, { dev: d, id: e.privateStateId, refused: wallet === 'refuses' || wallet === 'relays and refuses', told: new Set<number>(), knows: new Set([d]), partly: new Map<number, number>() });
    assert.deepEqual([e.phase, e.txIds, typeof e.ttl, typeof e.tx], ['submitting', [m.tx], 'string', 'string'], 'I60'); assert.ok(isDeploymentState(e.nextPrivateState) && e.nextPrivateState.signingKey.value === m.key.value && e.nextPrivateState.state.secret === m.state.secret, 'I60: key and state');
    for (const x of facts) if (x.knows.has(d) && x.id === f.id && !(onChain(x) ? x.told.has(d) : x.refused || !underWay(x))) assert.fail(`I63: handed over while ${x.address} is unheard (${onChain(x) ? 'landed' : 'under way'})`);
    facts.push(f);
  };
  const open = async (d: number) => { for (const s of tabs[d]) s.stop(); tabs[d] = []; for (let i = 0; i < 2; i++) tabs[d].push(await devs[d].open(hooks[d], { timing: { waitMs: 150, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 1 } })); given.push(tabs[d].map((s) => s.recovered)); };
  const arm = (d: number, cut: number | null, fail: number | null) => {
    const l = devs[d].life; let n = 0; l.at = cut === null ? Infinity : l.steps.length + cut;
    l.on = (what) => { if (what === 'hand over') { try { handOver(d, l.handing); } catch (e) { broken ??= e; } } else if (what !== 'answered' && fail !== null && n++ === fail) { count('a write failed'); throw new Error('no space'); } };
  };
  const heard = (d: number, address: string | undefined) => { if (!address) return; const m = facts.find((x) => x.address === address); assert.ok(m && onChain(m), 'I65: an address of a contract that is not on chain'); m.told.add(d); };
  /** The process ended if a cut was reached; what it was about to say, nobody heard. */
  const after = async (d: number): Promise<boolean> => {
    const l = devs[d].life; l.at = Infinity; l.on = undefined; if (!l.dead) return false;
    count('killed'); const last = l.steps.at(-1);
    const gone = last === 'deploys remove' ? facts.filter((m) => m.knows.has(d) && onChain(m) && !entries(d).some((e) => e.contractAddress === m.address)) : []; for (const m of gone) m.told.add(d); // killed between that write and the screen
    for (const s of tabs[d]) s.stop(); devs[d] = await devs[d].died(); arm(d, null, null); await open(d); return true;
  };
  const check = async (what: string) => {
    if (broken) throw broken;
    for (const d of [0, 1]) for (const m of facts) {
      const s = tabs[d][0], h = await held(s, m.address, m.id), e = entryOf(d, m), whole = e && e.landed === undefined && isDeploymentState(e.nextPrivateState);
      if (h.key) assert.deepEqual(h.key, m.key, `${what}: I61: another key`); if (h.state) assert.deepEqual(h.state, m.state, `${what}: I61: another state`);
      if (!onChain(m)) assert.deepEqual(h, { key: null, state: null }, `${what}: I62: in the vault, not on chain`);
      else if (m.knows.has(d)) assert.ok((h.key && h.state) || whole, `${what}: I61: landed, and its key or state is nowhere on device ${d}`);
      else if ((h.key || h.state) && !m.partly.has(d)) assert.fail(`${what}: device ${d} never heard of it`);
    }
  };
  /** fresh: what was handed over during this press. */
  const verdict = (d: number, r: DeployOutcome, fresh: Fact[]) => { given.push(r); count(r.ok ? 'deployed' : `deploy: ${r.advice.code}`); heard(d, r.contractAddress); if (!r.ok && r.sendAgain) assert.ok(fresh.every((m) => m.refused || entryOf(d, m)?.noResend !== undefined /* (I47, I470: the next press sends these very bytes, whatever became of them) */ || (!onChain(m) && !underWay(m))), `I65: "do it again" (${r.advice.code}) while it is on its way`); };
  try {
    for (const d of [0, 1]) { arm(d, null, null); await open(d); }
    for (const [n, o] of ops.entries()) {
      const what = `step ${n} ${JSON.stringify(o)}`;
      if (o.t === 'block') block(io); else if (o.t === 'expire') expire(io); else if (o.t === 'offline') edit(io, (w) => { w.offline = !w.offline; });
      else if (o.t === 'fails') { const id = Object.keys(io.read().mempool).find((x) => io.read().landed[x] === undefined); if (id) { statuses.set(id, 'FailEntirely'); edit(io, (w) => { w.landed[id] = 7; delete w.mempool[id]; }); count('failed on chain'); } }
      else if (o.t === 'deploy') {
        wallet = o.wallet; hooks[o.d].refuse = o.wallet === 'refuses' ? 'before' : o.wallet === 'relays and refuses' ? 'after-relay' : undefined; hooks[o.d].answer = o.wallet === 'silent' ? new Promise(() => {}) : undefined; edit(io, (w) => { w.landOnSubmit = o.when === 'now'; });
        const before = facts.length; arm(o.d, o.cut, o.fail); const rs = await Promise.all(tabs[o.d].slice(0, o.tabs).map((s) => s.deploy({ ...SPEC, privateStateId: IDS[o.id] })));
        const recorded = () => { for (const m of facts.slice(before)) m.refused &&= entryOf(o.d, m)?.refused !== undefined; }; recorded(); // killed, or the write failed, before it was recorded: one that was sent, for all this device knows
        const died = await after(o.d); recorded(); /* (a page that opens again sends what was cut off, and the wallet refuses that too: nobody is told so, and a press sends the same bytes: I47) */ if (!died) { for (const r of rs) verdict(o.d, r, facts.slice(before)); if (o.fail === null) { for (let i = 0; i < 60 && rs.some((r) => r.contractAddress && entries(o.d).some((e) => e.contractAddress === r.contractAddress && e.landed)); i++) await new Promise((x) => setTimeout(x, 5)); } /* (I206: a moment later) */ if (o.fail === null) for (const r of rs) assert.ok(!r.contractAddress || !entries(o.d).some((e) => e.contractAddress === r.contractAddress && e.landed), `${what}: told, and it would be held again`); } else given.push(rs);
        assert.ok(facts.length - before <= 1, `${what}: I63: two contracts from one press`); hooks[o.d].refuse = undefined; hooks[o.d].answer = undefined;
      } else if (o.t === 'recover' || o.t === 'told') {
        arm(o.d, o.cut, null); const l = await tabs[o.d][0].recover().catch((e) => { if (!devs[o.d].life.dead) throw e; return []; }); given.push(l);
        for (const r of l) if (r.outcome === 'stored' && r.deployment && !devs[o.d].life.dead) { const h = await held(tabs[o.d][0], r.deployment.contractAddress, r.deployment.privateStateId); assert.ok(h.key && h.state, 'I61: told as stored, and it is not'); }
        for (const r of l) { if (r.deployment?.onChain && !devs[o.d].life.dead) assert.ok(facts.some((m) => m.address === r.deployment!.contractAddress && onChain(m)), 'I65: told as on chain'); if (o.t === 'told' && r.acknowledge) { await r.acknowledge(); if (!devs[o.d].life.dead) { if (r.deployment?.onChain && !entries(o.d).some((e) => e.contractAddress === r.deployment!.contractAddress)) heard(o.d, r.deployment.contractAddress); count('acknowledged'); } } }
        await after(o.d);
      } else if (o.t === 'reload') { for (const s of tabs[o.d]) s.stop(); devs[o.d] = await devs[o.d].died(); arm(o.d, null, null); await open(o.d); }
      else if (o.t === 'make') {
        arm(o.d, o.cut, null); const r = await tabs[o.d][0].makeBackup(); given.push(r); if (!devs[o.d].life.dead) count(`make: ${r.advice.code}`);
        if (r.ok && !devs[o.d].life.dead) { given.push(r.file.name); files.push({ file: r.file, code: r.code, holds: r.advice.code === 'backup-made' ? facts.filter((m) => m.knows.has(o.d)) : [] }); }
        await after(o.d);
      } else if (o.t === 'restore') {
        if (!files.length) continue; const f = files[o.f % files.length]; arm(o.d, o.cut, o.fail); const known = facts.filter((m) => m.knows.has(o.d)), r = await tabs[o.d][0].restoreBackup(f.file, f.code).catch((e) => ({ ok: false as const, advice: { code: 'threw' }, error: e })); given.push(r);
        const dead = devs[o.d].life.dead; if (!dead) { assert.notEqual(r.advice.code, 'threw', String((r as any).error?.stack)); count(`restore: ${r.advice.code}`); } await after(o.d);
        // what the file brought is known here now; of a restore that was cut or failed, whatever arrived
        for (const m of f.holds) if (!m.knows.has(o.d)) { const h = await held(tabs[o.d][0], m.address, m.id); if ((r.ok && !dead && onChain(m)) || (h.key && h.state) || entryOf(o.d, m)) { m.knows.add(o.d); if (onChain(m) && !entryOf(o.d, m)) m.told.add(o.d); } else if (h.key || h.state) { assert.ok(!r.ok || dead); m.partly.set(o.d, o.f % files.length); count('restored in part'); } }
        assert.ok(known.every((m) => m.knows.has(o.d)));
      } else if (o.t === 'join') {
        if (!facts.length) continue; const m = facts[o.n % facts.length], j = await tabs[o.d][0].join({ ...SPEC, privateStateId: m.id, contractAddress: m.address }); if (j.ok) assert.ok(onChain(m) && m.knows.has(o.d), `${what}: joined`); else given.push(j.error); count(j.ok ? 'joined' : `join: ${j.advice.code}`);
      }
      await check(what);
    }
    // the end: the network is back, and what is in the pool lands or never does
    edit(io, (w) => { w.offline = false; w.landOnSubmit = true; }); if (ops.length % 2) block(io); expire(io); wallet = 'answers';
    for (const d of [0, 1]) {
      for (const s of tabs[d]) s.stop(); devs[d] = await devs[d].died(); arm(d, null, null); await open(d); given.push(await tabs[d][0].recover());
      for (const m of facts) if (m.partly.has(d) && !m.knows.has(d)) { const f = files[m.partly.get(d)!], r = await tabs[d][0].restoreBackup(f.file, f.code); assert.ok(r.ok, `the same file again: ${r.advice.code}`); for (const x of f.holds) if (onChain(x) && !x.knows.has(d)) { x.knows.add(d); if (!entryOf(d, x)) x.told.add(d); } }
      await check('the end');
      for (const m of facts) { const h = await held(tabs[d][0], m.address, m.id); assert.deepEqual(h, onChain(m) && m.knows.has(d) ? { key: m.key, state: m.state } : { key: null, state: null }, `the end, device ${d}`); if (!onChain(m)) assert.ok(!JSON.stringify([...devs[d].deploys.m, ...devs[d].journal.m]).includes(m.key.value), 'I62: its key is still in a journal'); }
      for (const id of IDS) {
        const mine = facts.filter((m) => m.knows.has(d) && m.id === id && onChain(m)), unheard = mine.filter((m) => !m.told.has(d)).length, marks = mine.filter((m) => entryOf(d, m)).length; let presses = 1; // marks: also told ones whose mark a failing write left
        for (; ; presses++) { const r = await tabs[d][0].deploy({ ...SPEC, privateStateId: id }); verdict(d, r, []); if (r.ok) break; assert.equal(r.advice.code, 'deployed', `the end: ${r.advice.code} ${String((r.error as any)?.stack)}`); assert.ok(presses <= marks, `I63: held ${presses} times for ${marks} landings`); } assert.ok(presses > unheard, 'I63: each unheard landing is told before the next one goes');
      }
    }
    await check('after the last ones'); clean(given, devs.flatMap((d) => d.made)); count('histories');
  } finally { for (const d of [0, 1]) for (const s of tabs[d]) s.stop(); }
}

const t = performance.now();
// I66: a restore that dies between its writes, at every one of them, then join() and the same file again (found by a random history, 2026-12-24)
for (let cut = 0; cut < 13; cut++) await run([{ t: 'deploy', d: 1, id: 0, wallet: 'answers', when: 'now', tabs: 1, cut: null, fail: null }, { t: 'make', d: 1, cut: null }, { t: 'restore', d: 0, f: 0, cut, fail: null }, { t: 'join', d: 0, n: 0 }, { t: 'restore', d: 0, f: 0, cut: null, fail: null }, { t: 'join', d: 0, n: 0 }]);
// I286: a restore that failed in the middle, a backup made there and restored there, and then the first file again (seed 72710101, 2026-12-27)
await run([{ t: 'deploy', d: 1, id: 0, wallet: 'answers', when: 'now', tabs: 1, cut: null, fail: 5 }, { t: 'make', d: 1, cut: null }, { t: 'deploy', d: 0, id: 0, wallet: 'answers', when: 'now', tabs: 1, cut: null, fail: null }, { t: 'restore', d: 0, f: 0, cut: null, fail: 8 }, { t: 'make', d: 0, cut: null }, { t: 'restore', d: 0, f: 3, cut: null, fail: null }, { t: 'expire' }]);
await fc.assert(fc.asyncProperty(fc.array(op, { minLength: 1, maxLength: 20, size: 'max' }), run), { numRuns: RUNS, seed: SEED, endOnFailure: !!process.env.FC_FAST });
console.log(`deploy model: ${RUNS} histories ok, seed ${SEED} (${((performance.now() - t) / 1000).toFixed(1)} s)`);
console.log([...seen].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', '));
