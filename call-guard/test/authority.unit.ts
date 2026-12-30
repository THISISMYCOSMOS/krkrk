// start/authority.ts (I100-I103): replaceAuthority() over a fake chain that takes a replacement as the ledger does (test/authority.fixture.ts).
// First one scene after another, then the process killed before every single one of its writes, then random histories of two devices.
//   node test/authority.unit.ts          FC_RUNS=1000 FC_SEED=1 node test/authority.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import * as fc from 'fast-check';
import { authorityTools, NEXT_KEY, type AuthorityOutcome } from '../start/authority.ts';
import { memoryCopies } from '../start/copies.ts';
import type { StartSession } from '../start/index.ts';
import type { Hooks } from './start.fixture.ts';
import { Contracts, drawKey, nameOf } from './authority.fixture.ts';
import { Device, PSID, SPEC, block, chainOf, clean, edit, expire, landed, memoryWorld, sent, type Made } from './deploy.fixture.ts';

const ok = (m: string) => console.log(`ok ${m}`);
const spec = { compiledContract: SPEC.compiledContract };
const next = async (s: StartSession, a: string) => (await s.vault.list()).entries.filter((e) => e.contractAddress === a && e.privateStateId.startsWith(NEXT_KEY)).map((e) => e.privateStateId);
const live = async (s: StartSession, a: string) => (await Promise.all((await next(s, a)).map((id) => s.vault.forContract(a).get(id)))).filter((x) => x !== null) as any[];
const key = (s: StartSession, a: string) => s.vault.getSigningKey(a as any) as Promise<any>;
const code = (r: AuthorityOutcome) => `${r.ok} ${r.advice.code} ${r.ok ? '' : r.sendAgain}`.trim();
const T = { waitMs: 60, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 5, refusedSettleMs: 1 };

/** A device that has deployed one contract. */
async function world(o: Parameters<Contracts['tools']>[0] = {}, timing: Record<string, number> = {}, more_: Record<string, unknown> = {}) {
  const io = memoryWorld(), chain = new Contracts(io), hooks: Hooks = {}, rows: any[] = [], d = { on: new Device(io) };
  const more = { ...more_, authority: chain.tools(o), timing: { ...T, ...timing }, opts: { onChange: (rs: any[]) => { rows.push(...rs.filter((r) => r.authority)); } } };
  const s = await d.on.open(hooks, more), r = await s.deploy(SPEC); assert.ok(r.ok, JSON.stringify(r)); const a = r.contractAddress!, first = await key(s, a);
  chain.at.set(a, { key: nameOf(first), counter: 0n });
  const all: unknown[] = [];
  return { io, chain, hooks, rows, d, s, a, first, more, all, press: async (x: StartSession, signingKey?: unknown) => { const y = await x.replaceAuthority({ ...spec, contractAddress: a, ...(signingKey ? { signingKey } : {}) }); all.push(y); return y; },
    again: async () => { d.on = await d.on.died(); return d.on.open(hooks, more); },
    /** No key in anything that was said. */
    quiet: async (x: StartSession) => clean([all, rows, x.recovered], [{ key: await key(x, a) }, { key: first }] as Made[]) };
}
const until = async (f: () => boolean | Promise<boolean>) => { for (let i = 0; i < 300; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 5)); } assert.fail('it never came'); };

{
  const w = await world(), before = sent(w.io).length; let there: any[] = [];
  w.hooks.beforeSubmit = () => { void live(w.s, w.a).then((x) => { there = x; }); };
  const yes = await w.press(w.s); assert.equal(code(yes), 'true authority-replaced'); assert.doesNotMatch(yes.advice.text, /make a new backup/, 'a backup that is written by itself has the new key already (I162, I328)'); const k = await key(w.s, w.a);
  assert.equal(there.length, 1); assert.deepEqual(there[0].signingKey, k); assert.notDeepEqual(k, w.first); assert.equal(w.chain.now(w.a).key, nameOf(k)); await until(async () => !(await live(w.s, w.a)).length); assert.equal(sent(w.io).length, before + 1);
  const mine = drawKey(); assert.equal(code(await w.press(w.s, mine)), 'true authority-replaced'); assert.deepEqual(await key(w.s, w.a), mine); assert.equal(w.chain.now(w.a).counter, 2n);
  assert.equal(code(await w.press(w.s, mine)), 'true authority-replaced'); assert.equal(w.chain.now(w.a).counter, 2n, 'the key it has already');
  assert.ok((await w.s.join({ contractAddress: w.a, compiledContract: SPEC.compiledContract, privateStateId: PSID })).ok); await w.quiet(w.s); w.s.stop();
  ok('I100, I101: the new key is stored before the hand-over, and takes the place of the old one once the chain shows it; a key given by the app; no key in a result');
}
{ // cut off after the hand-over
  const w = await world({ sent: 'waits' }); edit(w.io, (x) => { x.landOnSubmit = false; });
  assert.equal(code(await w.press(w.s)), 'false authority-checking false'); assert.deepEqual(await key(w.s, w.a), w.first, 'the old key stays until the chain shows the new one'); w.s.stop();
  const s = await w.again(); assert.equal(s.recovered.find((r) => r.authority)?.advice.code, 'authority-checking');
  block(w.io); await until(() => w.rows.some((r) => r.advice.code === 'authority-replaced')); assert.equal(nameOf(await key(s, w.a)), w.chain.now(w.a).key); assert.deepEqual(await live(s, w.a), []); await w.quiet(s);
  assert.equal(w.rows.filter((r) => r.advice.code === 'authority-replaced').length, 1, 'said once'); s.stop();
  // landed while the page was closed, and the first thing done is pressing again: done already, nothing is sent
  const v = await world({ sent: 'waits' }); edit(v.io, (x) => { x.landOnSubmit = false; }); await v.press(v.s); v.s.stop(); edit(v.io, (x) => { x.offline = true; }); const t = await v.again(); assert.equal(t.recovered.find((r) => r.authority)?.outcome, 'offline');
  const n = sent(v.io).length; assert.equal(code(await v.press(t)), 'false network-down true'); block(v.io); edit(v.io, (x) => { x.offline = false; });
  assert.equal(code(await v.press(t)), 'true authority-replaced'); assert.equal(sent(v.io).length, n); assert.equal(nameOf(await key(t, v.a)), v.chain.now(v.a).key); t.stop();
  // the same, and the app draws another key at every press: done already, and it says that this key was not used; pressed once more, it is meant
  const u = await world({ sent: 'waits' }), k1 = drawKey(), k2 = drawKey(); edit(u.io, (x) => { x.landOnSubmit = false; }); await u.press(u.s, k1); u.s.stop(); edit(u.io, (x) => { x.offline = true; }); const z = await u.again(), m = sent(u.io).length; block(u.io); edit(u.io, (x) => { x.offline = false; });
  const said = await u.press(z, k2); assert.equal(code(said), 'false authority-replaced false'); assert.equal((said as any).status, 'already-done'); assert.match(String((said as any).error?.message), /the key given now was not used/); assert.equal(sent(u.io).length, m); assert.deepEqual(await key(z, u.a), k1); edit(u.io, (x) => { x.landOnSubmit = true; });
  assert.equal(code(await u.press(z, k2)), 'true authority-replaced'); assert.deepEqual(await key(z, u.a), k2); await u.quiet(z); z.stop();
  ok('I101: cut off after the hand-over: opened again it waits, stores the new key when it lands and says so once; pressed again first: nothing more is sent');
}
{ // I201: the store takes no writes any more, right when the new key is in its place: it says so, and says it again when it is opened next; and a press after that is another replacement
  const w = await world(), { life } = w.d.on; let full = false;
  life.on = (what) => { if (full && what === 'store') throw Object.assign(new Error('the disk is full'), { name: 'QuotaExceededError' }); };
  const r = await w.press(w.s); full = true; assert.equal(code(r), 'true authority-replaced'); await new Promise((r) => setTimeout(r, 20)); const k = await key(w.s, w.a); assert.equal(nameOf(k), w.chain.now(w.a).key); assert.equal((await live(w.s, w.a)).length, 1, 'its record could not be removed'); w.rows.length = 0; assert.deepEqual([...await w.s.recover(), ...w.rows].filter((r) => r.authority), [], 'said already');
  assert.equal(code(await w.press(w.s)), 'false storage-full true'); life.on = undefined; full = false; w.s.stop();
  const s = await w.again(), told = () => [...s.recovered, ...w.rows].filter((r) => r.authority && r.advice.code === 'authority-replaced').length; await until(() => told() === 1); await until(async () => !(await live(s, w.a)).length); await s.recover(); assert.equal(told(), 1);
  assert.equal(w.chain.now(w.a).counter, 1n); assert.equal(code(await w.press(s)), 'true authority-replaced'); assert.equal(w.chain.now(w.a).counter, 2n, 'this one is meant'); await w.quiet(s); s.stop();
  ok('I201: a store that takes no writes after the key was replaced: it is said, and once more when opened again; the next press is a new one');
}
{ // I202, I203: nothing answers
  let prove!: () => void, proof: Promise<void> | undefined = new Promise<void>((r) => { prove = r; }); const w = await world({ prove: () => proof }, { stallMs: 10 }), n = sent(w.io).length, p = w.press(w.s); await until(() => w.rows.some((r) => r.cancel)); const row = w.rows.findLast((r) => r.cancel);
  assert.equal(row.advice.code, 'not-sent-yet'); assert.equal(row.authority.contractAddress, w.a); await row.cancel(); assert.equal(code(await p), 'false cancelled true'); proof = undefined; prove(); await new Promise((r) => setTimeout(r, 20)); assert.equal(sent(w.io).length, n, 'the proof came after all: nothing goes'); assert.deepEqual(await live(w.s, w.a), []);
  assert.equal(code(await w.press(w.s)), 'true authority-replaced'); w.rows.length = 0; await row.cancel(); assert.deepEqual(w.rows.map((r) => r.advice.code), ['cancel-too-late'].slice(0, w.rows.length)); w.s.stop();
  const v = await world({ silent: () => true }, { chainMs: 20 }), t = performance.now(); assert.equal(code(await v.press(v.s)), 'false network-down true'); assert.ok(performance.now() - t < 2_000); v.s.stop();
  ok('I202, I203: a proof server that says nothing: a row with a way to stop, and nothing goes later; an indexer that says nothing: network-down, nothing was sent');
}
{ // I204: the app has put another key over the one the contract takes: it is kept, and is back at the next replacement
  const w = await world({}, {}, { copies: memoryCopies(new Map()) }); w.s.stop(); const s = await w.again(), app2 = s.providers.privateStateProvider as any; await assert.rejects(app2.setSigningKey(w.a, drawKey()), /has not read it/); await app2.getSigningKey(w.a); await app2.setSigningKey(w.a, drawKey());
  assert.equal(code(await w.press(s)), 'true authority-replaced'); assert.equal(nameOf(await key(s, w.a)), w.chain.now(w.a).key); assert.equal(w.chain.now(w.a).counter, 1n); s.stop();
  ok('I204: a key the app wrote over is kept, and the contract can still be given a new one');
}
{ // never lands
  const w = await world({ sent: 'waits' }); edit(w.io, (x) => { x.landOnSubmit = false; }); await w.press(w.s); assert.equal((await live(w.s, w.a)).length, 1);
  edit(w.io, (x) => { x.chainTime += 600_500; }); await w.s.recover(); assert.equal((await live(w.s, w.a)).length, 1, 'within the margin it can still show up'); w.rows.length = 0; expire(w.io); const heard = await w.s.recover(); const ended = () => [...heard, ...w.rows].filter((r) => r.authority && r.advice.code !== 'authority-checking'); await until(() => ended().length > 0); /* told here, or by the watch if it looked first */ assert.deepEqual(ended().map((r) => [r.advice.code, r.sendAgain]).slice(0, 1), [['authority-not-replaced', true]]);
  await new Promise((r) => setTimeout(r, 20)); w.rows.length = 0; assert.deepEqual([...await w.s.recover(), ...w.rows].filter((r) => r.authority), [], 'said once'); const [kept] = await live(w.s, w.a); assert.ok(kept, 'I531: only the count of the contract takes its key away'); assert.deepEqual(await key(w.s, w.a), w.first);
  edit(w.io, (x) => { x.landOnSubmit = true; }); assert.equal(code(await w.press(w.s)), 'true authority-replaced'); assert.deepEqual(await key(w.s, w.a), kept.signingKey, 'the same new key'); await until(async () => !(await live(w.s, w.a)).length); w.s.stop();
  ok('I102, I531: one that never lands is said to be over only after its TTL and the margin; its key stays, and the old one is still there and works');
}
{ // the wallet says no, and has relayed it or not; pressed again: the same new key
  for (const refuse of ['before', 'after-relay'] as const) {
    const w = await world(); w.hooks.refuse = refuse; edit(w.io, (x) => { x.landOnSubmit = false; }); assert.equal(code(await w.press(w.s)), 'false authority-refused true'); const [one] = await live(w.s, w.a);
    w.hooks.refuse = undefined; edit(w.io, (x) => { x.landOnSubmit = true; }); const p = w.press(w.s); assert.equal(code(await p), 'true authority-replaced'); assert.deepEqual(await key(w.s, w.a), one.signingKey, 'the same new key'); block(w.io); assert.equal(w.chain.now(w.a).counter, 1n, 'replaced once');
    assert.equal(nameOf(await key(w.s, w.a)), w.chain.now(w.a).key); w.s.stop();
  }
  // another key was asked for the second time: whichever lands is the one kept
  const w = await world({ sent: 'waits' }); edit(w.io, (x) => { x.landOnSubmit = false; }); const [a, b] = [drawKey(), drawKey()]; await w.press(w.s, a); const p = w.press(w.s, b); await until(async () => (await live(w.s, w.a)).length === 2); block(w.io);
  assert.equal(code(await p), 'false authority-replaced false'); assert.deepEqual(await key(w.s, w.a), a); await until(async () => !(await live(w.s, w.a)).length); /* (the note of the other one goes right after the answer) */ w.s.stop();
  ok('refused by the wallet, relayed or not, and pressed again: one new key, replaced once; two different keys: the one the chain took is kept');
}
{ // before the hand-over: nothing is left, nothing changed
  const w = await world(); w.hooks.balance = Promise.reject(Object.assign(new Error('Insufficient Funds'), { name: 'InsufficientFundsError' })); (w.hooks.balance as Promise<unknown>).catch(() => {});
  assert.equal(code(await w.press(w.s)), 'false not-enough-funds true'); assert.deepEqual(await live(w.s, w.a), []); assert.deepEqual(await key(w.s, w.a), w.first); w.hooks.balance = undefined;
  await assert.rejects(w.s.replaceAuthority({ contractAddress: '' } as any)); w.s.stop();
  ok('stopped before the hand-over: nothing is sent, nothing is left');
}
{ // another device: the backup made in the middle; and one with the key the contract had before
  const w = await world({ sent: 'waits' }), early = await w.s.makeBackup(); assert.ok(early.ok); edit(w.io, (x) => { x.landOnSubmit = false; }); await w.press(w.s); const mid = await w.s.makeBackup(); assert.ok(mid.ok); w.s.stop(); block(w.io); if (!early.ok || !mid.ok) throw 0;
  const b = new Device(w.io), s = await b.open({}, w.more); assert.ok((await s.restoreBackup(mid.file, mid.code)).ok); assert.equal(nameOf(await key(s, w.a)), w.chain.now(w.a).key); assert.equal(code(await w.press(s)), 'false authority-checking false'); block(w.io); await s.recover(); assert.equal(w.chain.now(w.a).counter, 2n); assert.equal(nameOf(await key(s, w.a)), w.chain.now(w.a).key); s.stop();
  const c = new Device(w.io), t = await c.open({}, w.more), n = sent(w.io).length; assert.ok((await t.restoreBackup(early.file, early.code)).ok); assert.equal(code(await w.press(t)), 'false authority-elsewhere false'); assert.equal(sent(w.io).length, n); assert.deepEqual(await key(t, w.a), w.first, 'nothing is written over'); t.stop();
  ok('I100, I103: a backup made while it was on its way carries the new key, and the device that restores it goes on; a device with an older key sends nothing and says so');
}
{ // two tabs
  const w = await world(), s = await w.d.on.open(w.hooks, w.more), rs = await Promise.all([w.press(w.s), w.press(s)]); assert.deepEqual(rs.map(code).sort(), ['false authority-checking false', 'true authority-replaced']); assert.equal(w.chain.now(w.a).counter, 1n); w.s.stop(); s.stop();
  ok('two tabs at once: one replacement');
}
{ // killed before every one of its writes, then opened again
  let cuts = 0;
  for (const when of ['now', 'later', 'never'] as const) for (let cut = 0; ; cut++) {
    const w = await world(); edit(w.io, (x) => { x.landOnSubmit = when === 'now'; }); const life = w.d.on.life; life.at = life.steps.length + cut;
    const p = w.press(w.s); if (when === 'later') await until(() => life.dead || Object.keys(w.io.read().mempool).length > 0 && (block(w.io), true)); await p; const dead = life.dead; w.s.stop(); if (when === 'never') expire(w.io); const s = await w.again(); await s.recover();
    const now = w.chain.now(w.a), k = await key(s, w.a); assert.equal(nameOf(k), now.key, `${when}, cut ${cut}: the key the contract takes is on the device`); if (now.counter > 0n) assert.deepEqual(await live(s, w.a), []); // else: written, never sent, and that is known only after its TTL
    if (when === 'never') assert.deepEqual(k, w.first);
    edit(w.io, (x) => { x.landOnSubmit = true; }); const r = await w.press(s); assert.ok(r.ok, `${when}, cut ${cut}: ${code(r)} ${(r as any).error?.stack}`); s.stop(); if (!dead) break; cuts++;
  }
  assert.ok(cuts > 8, `${cuts}`); ok(`I100-I102: killed before each of its writes and hand-overs (${cuts} cuts), landed or not: the key the contract takes is on the device, and works`);
}

// ---- I521-I524 (docs/fixes/m1.md). Each on its own: a name as the argument runs those alone
const only = process.argv[2]; let red = 0; const scene = async (name: string, run: () => Promise<void>) => { if (only && !name.includes(only)) return; try { await run(); ok(name); } catch (e) { red++; console.log(`RED ${name}\n    ${String((e as Error).stack).split('\n').filter((l) => l.trim()).slice(0, 10).join('\n    ')}`); } };
const SHARED = /not managed by exactly one key/;
for (const [more, threshold] of [[1, 1], [1, 2], [0, 2]]) await scene(`I521: a contract of ${1 + more} key(s), ${threshold} to sign: refused before the wallet is asked, in words of its own, and nobody is thrown out`, async () => {
  const w = await world(), others = more ? [nameOf(drawKey())] : [], c = w.chain.at.get(w.a)!, n = sent(w.io).length; Object.assign(c, { others, threshold }); let asked = 0; w.hooks.asked = () => { asked++; };
  for (const k of [undefined, drawKey(), w.first]) { const r: any = await w.press(w.s, k); assert.equal(code(r), 'false authority-shared false'); assert.equal(r.status, 'needs-person'); assert.match(r.advice.text, SHARED); }
  assert.equal(asked, 0); assert.equal(sent(w.io).length, n); assert.equal(w.chain.made.size, 0, 'nothing was made'); assert.deepEqual(w.chain.look(w.a).keys, [nameOf(w.first), ...others]); assert.deepEqual(await live(w.s, w.a), []); assert.deepEqual(await key(w.s, w.a), w.first);
  delete c.others; c.threshold = 1; assert.equal(code(await w.press(w.s)), 'true authority-replaced', 'one key again'); w.s.stop();
});
await scene('I521: what the reader and midnight-js itself are told of a contract, by the ledger: every key of it, and how many have to sign', async () => {
  const L: any = await import('@midnightntwrk/ledger-v9'), ks = [1, 2, 3].map(() => L.sampleSigningKey('schnorr')), of = (n: number, threshold: number, counter: bigint) => { const st = new L.ContractState(); st.maintenanceAuthority = new L.ContractMaintenanceAuthority(ks.slice(0, n).map((k) => L.signatureVerifyingKey(k)), threshold, counter); return { contractState: { deserialize: () => st } }; };
  for (const [n, threshold] of [[1, 1], [3, 1], [3, 2]]) { const t = authorityTools(() => ({ queryContractState: async () => of(n, threshold, 5n) })), now = await t.now('x'); assert.deepEqual([now.keys.length, now.threshold, now.counter], [n, threshold, 5n]); assert.equal(now.keys[0], await t.nameOf(ks[0])); }
});
await scene('I522: midnight-js signs for what it reads itself: that is what is looked at, before anybody is asked', async () => {
  const L: any = await import('@midnightntwrk/ledger-v9'), k = L.sampleSigningKey('schnorr'), st = new L.ContractState(), a = L.sampleContractAddress(), seen: any[] = []; st.maintenanceAuthority = new L.ContractMaintenanceAuthority([L.signatureVerifyingKey(k)], 1, 7n);
  const { CompiledContract } = await import('@midnightntwrk/midnight-js-protocol/v9/compact-js') as any, stop = new Error('stopped here'); class C { impureCircuits = {}; provableCircuits = {}; witnesses = {}; initialState() {} }
  class Reader { #v = { contractState: { serialize: () => st.serialize(), deserialize: () => st, ledgerVersion: 'v9', version: 'v9' } }; async queryContractState() { return this.#v; } }
  const p = { publicDataProvider: new Reader(), privateStateProvider: { getSigningKey: async () => k }, walletProvider: { getCoinPublicKey: () => '00'.repeat(32) }, zkConfigProvider: { getArtifactRuntimeVersion: async () => '0.22.0' }, config: { networkId: 'undeployed', ttlSeconds: 600 } };
  await assert.rejects(authorityTools(() => p.publicDataProvider).replace(p, CompiledContract.make('c', C).pipe(CompiledContract.withVacantWitnesses), a, k, (its) => { seen.push(its); throw stop; }), (e) => e === stop || (e as any).cause === stop);
  assert.deepEqual(seen.map((x) => [x.keys.length, x.threshold, x.counter]), [[1, 1, 7n]]);
});
await scene('I521: a second maintainer comes in after the look, before it is made: refused all the same; after it is made: the chain does not take it, and it ends', async () => {
  let when: 'made' | undefined = 'made'; const chain = { on: undefined as Contracts | undefined }, join = () => { const c = [...chain.on!.at.values()][0]; c.others = [nameOf(drawKey())]; c.counter++; };
  const w = await world({ onBuild: () => { if (when) join(); } }); chain.on = w.chain; const n = sent(w.io).length; assert.equal(code(await w.press(w.s)), 'false authority-shared false'); assert.equal(sent(w.io).length, n); assert.deepEqual(await live(w.s, w.a), []); w.s.stop();
  when = undefined; const v = await world(); chain.on = v.chain; v.hooks.beforeSubmit = () => { v.hooks.beforeSubmit = undefined; join(); }; const r = await v.press(v.s); assert.equal(code(r), 'false authority-not-replaced true'); assert.equal(v.chain.look(v.a).keys.length, 2); assert.deepEqual(await key(v.s, v.a), v.first); assert.equal(code(await v.press(v.s)), 'false authority-shared false'); v.s.stop();
});
await scene('I522: another update of the contract (a verifier key) between the look and the making: the key that goes is kept until that very transaction can not land any more', async () => {
  let more = true; const c: { on?: Contracts; at?: string } = {}, w = await world({ sent: 'waits', onBuild: () => { if (more) c.on!.other(c.at!); } }); Object.assign(c, { on: w.chain, at: w.a }); edit(w.io, (x) => { x.landOnSubmit = false; });
  const r = await w.press(w.s); block(w.io); await w.s.recover(); assert.equal(nameOf(await key(w.s, w.a)), w.chain.now(w.a).key, `${code(r)}: nobody has the key of the contract`);
  more = false; edit(w.io, (x) => { x.landOnSubmit = true; }); assert.equal(code(await w.press(w.s)), 'true authority-replaced'); assert.equal(nameOf(await key(w.s, w.a)), w.chain.now(w.a).key); w.s.stop();
});
await scene('I522: the block with an earlier press comes between the look and the making of the next one: it is done, nothing more is sent (found on a devnet)', async () => {
  for (const mine of [undefined, drawKey()]) {
    let io: any, land = false; const w = await world({ sent: 'waits', onBuild: () => { if (land) block(io); } }); io = w.io; edit(io, (x) => { x.landOnSubmit = false; }); assert.equal(code(await w.press(w.s)), 'false authority-checking false'); const n = sent(io).length;
    land = true; const r = await w.press(w.s, mine); assert.equal(code(r), mine ? 'false authority-replaced false' : 'true authority-replaced'); assert.equal(sent(io).length, n); assert.equal(w.chain.now(w.a).counter, 1n); assert.equal(nameOf(await key(w.s, w.a)), w.chain.now(w.a).key); w.s.stop();
  }
});
await scene('I523: what a press that was cancelled, or a row that was read late, clears away is only what it saw: the same key on its way again stays', async () => {
  // cancelled while the wallet is asked for its account right before the hand-over; pressed again; the first one comes back to its cleaning
  let prove!: () => void, proof: Promise<void> | undefined = new Promise<void>((r) => { prove = r; }), free!: () => void, hang: Promise<void> | undefined; const mine = drawKey(); let hung = 0;
  const w = await world({ sent: 'waits', prove: () => proof }, { stallMs: 10, accountMs: 60_000 });
  const s = await w.d.on.open(w.hooks, { ...w.more, timing: { ...w.more.timing, stallMs: 10, accountMs: 60_000 }, opts: { ...w.more.opts, wallet: { getShieldedAddresses: async () => { if (hang) { hung++; await hang; } return { shieldedCoinPublicKey: undefined as any }; } } as any } }); edit(w.io, (x) => { x.landOnSubmit = false; });
  const p = s.replaceAuthority({ ...spec, contractAddress: w.a, signingKey: mine }); await until(() => w.rows.some((r) => r.cancel)); const row = w.rows.findLast((r) => r.cancel);
  w.hooks.asked = () => { hang = new Promise<void>((r) => { free = r; }); }; proof = undefined; prove(); await until(async () => hung > 0 && (await live(s, w.a)).length === 1); await row.cancel(); assert.equal(code(await p), 'false cancelled true');
  w.hooks.asked = undefined; const go = free; hang = undefined; const q = s.replaceAuthority({ ...spec, contractAddress: w.a, signingKey: mine }); await until(() => Object.keys(w.io.read().mempool).length > 0); go(); await new Promise((r) => setTimeout(r, 20));
  assert.equal((await live(s, w.a)).length, 1, 'its key was cleared away while it was on its way'); await q; block(w.io); await s.recover(); assert.equal(nameOf(await key(s, w.a)), w.chain.now(w.a).key); s.stop(); w.s.stop();
  // the row of an attempt that ended is read only after the next one with the same key went
  const v = await world({ sent: 'waits' }), k = drawKey(); edit(v.io, (x) => { x.landOnSubmit = false; }); await v.press(v.s, k); v.s.stop(); expire(v.io); const t = await v.again(); await v.press(t, k); assert.equal((await live(t, v.a)).length, 1);
  void t.recovered; await new Promise((r) => setTimeout(r, 30)); assert.equal((await live(t, v.a)).length, 1, 'reading `recovered` cleared away the key that is on its way'); block(v.io); await t.recover(); assert.equal(nameOf(await key(t, v.a)), v.chain.now(v.a).key); t.stop();
});
await scene('I553: the promised time is one end for all that is read: eleven earlier keys on their way and an indexer that answers slowly do not make 132 s of 120', async () => {
  const w = await world({ sent: 'waits' }); edit(w.io, (x) => { x.landOnSubmit = false; }); for (let i = 0; i < 11; i++) await w.press(w.s, drawKey());
  for (const from of [115_000, 119_900]) {
    const c1: any = chainOf(w.io); let silent = () => false; const nap = (ms: number) => new Promise((r) => setTimeout(r, ms)), slow = { ...c1, observe: async (...x: any[]) => { if (silent()) await nap(900); return c1.observe(...x); } };
    w.s.stop(); w.d.on = await w.d.on.died(); w.s = await w.d.on.open(w.hooks, { ...w.more, chain: slow, authority: w.chain.tools({ sent: 'waits', silent: () => silent() }), timing: { ...T, watchMinMs: 3_600_000, waitMs: 120_000, pollMs: 1_000 } });
    const n = sent(w.io).length, p = w.press(w.s, drawKey()); while (sent(w.io).length === n) await nap(10); const t = performance.now(); silent = () => performance.now() >= t + from; const r = await p, took = performance.now() - t; assert.equal(r.advice.code, 'authority-checking'); assert.ok(took <= 121_500, `${Math.round(took)} ms`);
  }
});
await scene('I524: an indexer that is behind: the key that is in place is not written over for good, and one on its way is kept', async () => {
  let old = false; const w = await world({}, {}, { copies: memoryCopies(new Map()) }), app = w.s.providers.privateStateProvider as any; const was = w.chain.look(w.a), real = w.more.authority.now; w.more.authority.now = async (a: string) => (old ? was : real(a));
  await app.getSigningKey(w.a); await app.setSigningKey(w.a, drawKey()); // (I204: the first one is kept beside)
  assert.equal(code(await w.press(w.s)), 'true authority-replaced'); await until(async () => !(await live(w.s, w.a)).length); assert.equal(nameOf(await key(w.s, w.a)), w.chain.now(w.a).key); old = true; w.hooks.balance = Promise.reject(new Error('the wallet is closed')); (w.hooks.balance as Promise<unknown>).catch(() => {}); const r = await w.press(w.s); assert.equal(r.ok, false);
  old = false; w.hooks.balance = undefined; const y = await w.press(w.s); assert.equal(code(y), 'true authority-replaced', 'the key of the contract is still on this device'); assert.equal(nameOf(await key(w.s, w.a)), w.chain.now(w.a).key); w.s.stop();
});
if (red) process.exit(1); if (only) process.exit(0);

// ---- random histories: two devices, the second one only ever knows what a backup brought
type Op = { t: 'press'; d: 0 | 1; wallet: 'answers' | 'refuses' | 'relays and refuses'; when: 'now' | 'later'; cut: number | null; own: boolean } | { t: 'block' | 'expire' | 'late' | 'offline' } | { t: 'recover' | 'make'; d: 0 | 1; cut: number | null } | { t: 'restore'; d: 0 | 1; f: number; cut: number | null };
const D = fc.constantFrom(0 as const, 0 as const, 0 as const, 1 as const), cut = fc.oneof({ weight: 2, arbitrary: fc.constant(null) }, { weight: 1, arbitrary: fc.nat(9) });
const op: fc.Arbitrary<Op> = fc.oneof(
  { weight: 6, arbitrary: fc.record({ t: fc.constant('press' as const), d: D, wallet: fc.constantFrom('answers' as const, 'answers' as const, 'refuses' as const, 'relays and refuses' as const), when: fc.constantFrom('now' as const, 'later' as const), cut, own: fc.boolean() }) },
  { weight: 3, arbitrary: fc.record({ t: fc.constantFrom('recover' as const, 'make' as const), d: D, cut }) }, { weight: 3, arbitrary: fc.record({ t: fc.constant('restore' as const), d: D, f: fc.nat(9), cut }) }, { weight: 4, arbitrary: fc.record({ t: fc.constantFrom('block' as const, 'block' as const, 'expire' as const, 'late' as const, 'late' as const, 'offline' as const) }) });
const seen = new Map<string, number>(); const count = (k: string) => seen.set(k, (seen.get(k) ?? 0) + 1);
async function run(ops: Op[]) {
  const w = await world({ sent: 'waits' }), ds = [w.d.on, new Device(w.io)], hooks: Hooks[] = [w.hooks, {}], ss = [w.s, await ds[1].open(hooks[1], { ...w.more, timing: { ...T, waitMs: 15 } })]; const files: { file: File; code: string }[] = [];
  const reopen = async (d: number) => { ss[d].stop(); ds[d] = await ds[d].died(); ss[d] = await ds[d].open(hooks[d], { ...w.more, timing: { ...T, waitMs: 15 } }); };
  /** I100, I101: whichever key the contract takes, or could still come to take, is on the device that made it (or in its file). */
  const check = async (what: string) => {
    const now = w.chain.now(w.a), have = await Promise.all(ss.map(async (s) => [...(await live(s, w.a)).map((x) => nameOf(x.signingKey)), ...[await key(s, w.a)].filter(Boolean).map(nameOf)]));
    assert.ok(have.flat().includes(now.key), `${what}: nobody has the key of the contract`);
    for (const [id, m] of w.chain.made) if (w.io.read().mempool[id] !== undefined && m.counter === now.counter && m.by === now.key) assert.ok(have.flat().includes(m.to), `${what}: a key on its way is nowhere`);
  };
  try {
    await reopen(0);
    for (const [i, o] of ops.entries()) {
      const what = `step ${i} ${JSON.stringify(o)}`;
      if (o.t === 'block') block(w.io); else if (o.t === 'expire') expire(w.io); else if (o.t === 'late') edit(w.io, (x) => { x.chainTime += 13 * 60_000; }); /* I531: its time is over, and it can land all the same: whoever paid gave it more */ else if (o.t === 'offline') edit(w.io, (x) => { x.offline = !x.offline; });
      else {
        const life = ds[o.d].life; life.at = o.cut === null ? Infinity : life.steps.length + o.cut;
        if (o.t === 'press') { hooks[o.d].refuse = o.wallet === 'refuses' ? 'before' : o.wallet === 'answers' ? undefined : 'after-relay'; edit(w.io, (x) => { x.landOnSubmit = o.when === 'now'; }); const r = await w.press(ss[o.d], o.own ? drawKey() : undefined); if (!life.dead) { count(code(r)); if (r.ok) assert.equal(nameOf(await key(ss[o.d], w.a)), w.chain.now(w.a).key, `${what}: said to be replaced`); } }
        else if (o.t === 'make') { const r = await ss[o.d].makeBackup(); if (r.ok && !life.dead) files.push(r); }
        else if (o.t === 'restore') { if (files.length) { const f = files[o.f % files.length], r = await ss[o.d].restoreBackup(f.file, f.code); if (!life.dead) count(`restore ${r.advice.code}`); } }
        else await ss[o.d].recover().catch((e) => { if (!life.dead) throw e; });
        if (life.dead) { count('killed'); await reopen(o.d); } else life.at = Infinity;
      }
      await check(what);
    }
    edit(w.io, (x) => { x.offline = false; x.landOnSubmit = true; }); if (ops.length % 2) block(w.io); expire(w.io); for (const d of [0, 1]) { await reopen(d); await ss[d].recover(); await new Promise((r) => setTimeout(r, 5)); assert.deepEqual((await ss[d].recover()).filter((r) => r.authority), [], 'the end: nothing is left to be told'); for (const x of await live(ss[d], w.a)) assert.equal(x.counter, String(w.chain.now(w.a).counter), 'the end: what can not land any more is gone (I531)'); }
    await check('the end'); const now = w.chain.now(w.a); let can = 0; for (const s of ss) { const k = await key(s, w.a); if (k && nameOf(k) === now.key) can++; } assert.ok(can > 0, 'the end: the key in place is the one the contract takes'); await w.quiet(ss[0]);
  } finally { for (const s of ss) s.stop(); }
}
const RUNS = Number(process.env.FC_RUNS ?? 60), SEED = process.env.FC_SEED ? Number(process.env.FC_SEED) : (Date.now() ^ (process.pid << 8)) >>> 0;
await fc.assert(fc.asyncProperty(fc.array(op, { minLength: 1, maxLength: 14, size: 'max' }), run), { numRuns: RUNS, seed: SEED, endOnFailure: !!process.env.FC_FAST });
ok(`I100-I103: ${RUNS} random histories of two devices (seed ${SEED}): ${[...seen].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}`);
