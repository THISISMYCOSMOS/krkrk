// The maintenance signing key of a contract: join({ signingKey }) stores the one the app gives (INVARIANTS I480, docs/fixes/m1.md), also together with replaceAuthority(). A fake chain says which key a contract takes (test/authority.fixture.ts).      node test/signingkey.unit.ts [part of a name]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { memoryCopies } from '../start/copies.ts';
import { Contracts, drawKey, nameOf } from './authority.fixture.ts';
import { NEXT_KEY } from '../start/authority.ts';
import { Device, block, edit, expire, memoryWorld } from './deploy.fixture.ts';
import { ADDR } from './start.fixture.ts';

const only = process.argv[2]; let red = 0, n = 0;
const scene = async (name: string, run: () => Promise<void>) => { if (only && !name.includes(only)) return; try { await run(); n++; console.log(`ok  ${name}`); } catch (e) { red++; console.log(`RED ${name}\n    ${String((e as Error).stack).split('\n').filter((l) => l.trim()).slice(0, 14).join('\n    ')}`); } };
const OF: any = { contractAddress: ADDR, privateStateId: 'voter', compiledContract: {} };
const T = { contractWaitMs: 40 }, key = async (s: any) => s.vault.getSigningKey(ADDR);
async function world(takes?: unknown, o: Parameters<Contracts['tools']>[0] = {}) {
  const io = memoryWorld(), chain = new Contracts(io); if (takes) chain.at.set(ADDR, { key: nameOf(takes), counter: 0n });
  const more = { authority: chain.tools(o), timing: { waitMs: 60, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5, ...T } } as any;
  return { io, chain, more, open: async (d = new Device(io), copies = new Map<string, string>()) => { const s: any = await d.open({}, { ...more, copies: memoryCopies(copies) }); return { d, s }; } };
}
const yes = (r: any) => { assert.ok(r.ok, r.ok ? '' : `${r.advice?.code}: ${r.advice?.text}`); return r; };

for (const how of ['joinAsNew', 'join', 'without a private state'] as const) await scene(`I480: ${how}: the signing key the app gives is the one that is kept, and another device has it from the backup`, async () => {
  const k = drawKey(), w = await world(k), { s } = await w.open(), given = { ...k };
  if (how === 'joinAsNew') { const press = s.joinAsNew({ ...OF, signingKey: given }, { votes: 0, secret: 's' }); given.value = '00'.repeat(32); /* (an app that wipes it: I342) */ yes(await press); }
  else if (how === 'join') { yes(await s.joinAsNew(OF, { votes: 0, secret: 's' })); assert.notDeepEqual(await key(s), k, 'midnight-js made one of its own'); yes(await s.join({ ...OF, signingKey: given })); }
  else yes(await s.join({ contractAddress: ADDR, compiledContract: {}, signingKey: given }));
  assert.deepEqual(await key(s), k); if (how === 'without a private state') return s.stop();
  const b = yes(await s.makeBackup()); s.stop(); const { s: t } = await w.open(); yes(await t.restoreBackup(b.file, b.code)); yes(await t.join(OF)); assert.deepEqual(await key(t), k); t.stop();
});
await scene('I480: a stored key the contract takes is not written over by one it does not take; one it does not take is, and is kept beside (I204)', async () => {
  const first = drawKey(), next = drawKey(), w = await world(first), { s } = await w.open(); yes(await s.joinAsNew({ ...OF, signingKey: first }, { votes: 0 }));
  await key(s); await s.vault.setSigningKey(ADDR, next); w.chain.at.set(ADDR, { key: nameOf(next), counter: 1n }); // the app changed the key by itself, with midnight-js
  yes(await s.join({ ...OF, signingKey: first })); assert.deepEqual(await key(s), next, 'an app that gives the first key at every join');
  w.chain.at.set(ADDR, { key: nameOf(first), counter: 0n }); yes(await s.join({ ...OF, signingKey: first })); assert.deepEqual(await key(s), first); assert.deepEqual(await s.vault.keptSigningKey(ADDR), next); s.stop();
});
for (const landed of [true, false]) await scene(`I480: an app that changes the key by itself, and keeps the new one in its private state first: cut off at the change, which ${landed ? 'went in' : 'did not go in'}, the key the contract takes is there again, on another device too`, async () => {
  const k = drawKey(), next = drawKey(), w = await world(k), { d, s } = await w.open(); yes(await s.joinAsNew({ ...OF, signingKey: k }, { votes: 0 }));
  await s.vault.forContract(ADDR).set('next-key', { signingKey: next }); const b = yes(await s.makeBackup()); if (landed) w.chain.at.set(ADDR, { key: nameOf(next), counter: 1n }); s.stop(); // (midnight-js stores the new key only after it has seen it)
  for (const how of ['the same device', 'another device']) {
    const { s: t } = await w.open(how === 'the same device' ? await d.died() : undefined); if (how === 'another device') yes(await t.restoreBackup(b.file, b.code));
    const kept = await t.vault.forContract(ADDR).get('next-key'); yes(await t.join({ ...OF, signingKey: kept.signingKey })); assert.deepEqual(await key(t), landed ? next : k, how); t.stop();
  }
});
await scene('I480: nobody says which key the contract takes: join() says so, keeps what was there, and is right the next time; with nothing stored it needs nobody', async () => {
  let silent = false; const had = drawKey(), k = drawKey(), w = await world(k, { silent: () => silent }), { s } = await w.open(); silent = true;
  yes(await s.joinAsNew({ ...OF, signingKey: had }, { votes: 0 })); assert.deepEqual(await key(s), had);
  const no = await s.join({ ...OF, signingKey: k }); assert.equal(no.ok, false); assert.match(no.advice.code, /^(network-down|indexer-)/); assert.deepEqual(await key(s), had);
  silent = false; yes(await s.join({ ...OF, signingKey: k })); assert.deepEqual(await key(s), k); s.stop();
});
await scene('I480: signingKey: null, or what is no signing key, does not pass for a yes, and nothing is stored', async () => {
  const w = await world(), { s } = await w.open(); await assert.rejects(async () => s.join({ ...OF, signingKey: null }), /signingKey is null/);
  yes(await s.joinAsNew(OF, { votes: 0 })); const had = await key(s), no = await s.join({ ...OF, signingKey: { tag: 'schnorr' } }); assert.equal(no.ok, false); assert.deepEqual(await key(s), had); s.stop();
});

for (const how of ['the indexer was behind at the first join', 'nobody to ask', 'the app had removed it'] as const) await scene(`I530: ${how}: a given key the contract does not take is not stored over another one, that is said, and the key the contract takes is still on the device`, async () => {
  const [k0, k1, kz] = [drawKey(), drawKey(), drawKey()], w = await world(k1), real = w.more.authority.now, texts: string[] = [], hear = (x: any) => { if (x.code === 'CALL_GUARD_KEY_NOT_STORED') texts.push(x.message); }; process.on('warning', hear); let behind = false;
  if (how === 'nobody to ask') delete w.more.authority; else w.more.authority.now = async (a: string) => (behind ? { keys: [nameOf(k0)], threshold: 1, counter: 0n } : real(a));
  const { s } = await w.open(); yes(await s.joinAsNew({ ...OF, signingKey: k1 }, { votes: 0 })); behind = true;
  if (how === 'the app had removed it') { const app = s.providers.privateStateProvider; await app.getSigningKey(ADDR); await app.removeSigningKey(ADDR); behind = false; } else yes(await s.join({ ...OF, signingKey: k0 }));
  behind = false; for (let i = 0; i < 2; i++) yes(await s.join({ ...OF, signingKey: kz })); await new Promise((r) => setTimeout(r, 5)); process.off('warning', hear);
  assert.ok([await key(s), await s.vault.keptSigningKey(ADDR)].some((k) => k && nameOf(k) === nameOf(k1)), 'the key the contract takes is nowhere'); if (how === 'the app had removed it') return s.stop();
  assert.equal(texts.length, how === 'nobody to ask' ? 2 : 1, 'said, once for each key'); for (const k of [k0, k1, kz]) assert.ok(!texts[0].includes(k.value), 'no key in it');
  if (how !== 'nobody to ask') { assert.equal((await s.replaceAuthority({ contractAddress: ADDR, compiledContract: {} })).advice.code, 'authority-replaced'); assert.equal(nameOf(await key(s)), w.chain.now(ADDR).key); } s.stop();
});

/** join() with the key of another place, then replaceAuthority(): cut off at every write of the way; the file made in between is opened on an empty device. */
await scene('I480: join({ signingKey }), then replaceAuthority(), cut off at every stage, with a backup in between: the key the contract takes is on the device or in the file, and works', async () => {
  let cuts = 0; const spec = { contractAddress: ADDR, compiledContract: {} }, wait = () => new Promise((r) => setTimeout(r, 20));
  for (const when of ['now', 'later'] as const) for (let cut = 0; ; cut++) {
    const what = `${when}, cut ${cut}`, k = drawKey(), w = await world(k), { d, s } = await w.open(); edit(w.io, (x) => { x.landOnSubmit = when === 'now'; }); d.life.at = d.life.steps.length + cut;
    const j = await s.joinAsNew({ ...OF, signingKey: k }, { votes: 0 }).catch(() => ({ ok: false })), r = j.ok ? await s.replaceAuthority(spec) : undefined, dead = d.life.dead; if (!dead) d.life.at = Infinity; const mid = dead ? undefined : yes(await s.makeBackup()); s.stop(); block(w.io); const took = w.chain.now(ADDR).key;
    const { s: t } = await w.open(await d.died()); await t.recover(); await wait(); edit(w.io, (x) => { x.landOnSubmit = true; }); yes(await t.joinAsNew({ ...OF, signingKey: k }, { votes: 0 })); // (the app gives the first key every time)
    assert.equal(nameOf(await key(t)), w.chain.now(ADDR).key, `${what}: after ${r?.advice?.code}`); yes(await t.replaceAuthority(spec)); assert.equal(nameOf(await key(t)), w.chain.now(ADDR).key, what); const late = yes(await t.makeBackup()); t.stop();
    const { s: u } = await w.open(); yes(await u.restoreBackup(late.file, late.code)); yes(await u.join({ ...OF, signingKey: k })); yes(await u.replaceAuthority(spec)); assert.equal(nameOf(await key(u)), w.chain.now(ADDR).key, `${what}: another device`); u.stop();
    if (mid) { const early = await world(k), { s: v } = await early.open(); yes(await v.restoreBackup(mid.file, mid.code)); const has = [await key(v), ...await Promise.all((await v.vault.list()).entries.filter((e: any) => e.privateStateId.startsWith(NEXT_KEY)).map(async (e: any) => (await v.vault.forContract(ADDR).get(e.privateStateId))?.signingKey))];
      assert.ok(has.filter(Boolean).map(nameOf).includes(took), `${what}: the file made in between holds what was on its way`); v.stop(); break; }
    cuts++;
  }
  assert.ok(cuts > 20, `${cuts}`);
});
await scene('I480, I521: join({ signingKey }) with a key of a contract of several: stored, and replaceAuthority() says why it does not go', async () => {
  const k = drawKey(), w = await world(k), { s } = await w.open(); w.chain.at.get(ADDR)!.others = [nameOf(drawKey())]; yes(await s.joinAsNew({ ...OF, signingKey: k }, { votes: 0 })); assert.deepEqual(await key(s), k);
  const r = await s.replaceAuthority({ contractAddress: ADDR, compiledContract: {} }); assert.deepEqual([r.ok, r.sendAgain, r.advice.code], [false, false, 'authority-shared']); s.stop();
});
await scene('I480: join() with the new key itself while its replacement is on its way: nothing is written over before the chain shows it', async () => {
  const k = drawKey(), next = drawKey(), w = await world(k, { sent: 'waits' }), { d, s } = await w.open(); yes(await s.joinAsNew({ ...OF, signingKey: k }, { votes: 0 })); edit(w.io, (x) => { x.landOnSubmit = false; });
  assert.equal((await s.replaceAuthority({ contractAddress: ADDR, compiledContract: {}, signingKey: next })).advice.code, 'authority-checking'); yes(await s.join({ ...OF, signingKey: next })); assert.deepEqual(await key(s), k); s.stop(); expire(w.io);
  const { s: t } = await w.open(await d.died()); yes(await t.join({ ...OF, signingKey: next })); assert.deepEqual(await key(t), k, 'it never went in'); t.stop();
});

console.log(red ? `signingkey.unit: ${red} RED, ${n} passed` : `signingkey.unit: ${n} passed`); process.exit(red ? 1 : 0);
