// I235: what the official private state store gives back as it was, call-guard carries through its journal, its hashes, the second copy and a backup:
// Map, Set, Date, URL, RegExp, the typed arrays, Buffer, NaN, the infinities, -0. The official store is asked itself, with values made at random. What
// was written before reads and hashes as it did, and 0.1.1-rc5 stops on the new text instead of reading it as something else.
//   node test/values.unit.ts [part of a name]        SEED=<n> ROUNDS=<n>
import './fast-kdf.ts';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { MemoryLevel } from 'memory-level';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { assertJournalable, canonical, decode, encode, JournalValueError } from '../src/core/codec.ts';
import { stateHash } from '../src/core/hash.ts';
import { KINDS, Fault, PayDevice, SPEC, World, block, rawVault, stateKept, wait, type Page } from './situations.fixture.ts';
import { PW, pageLiveness } from './deploy.fixture.ts';
import { fakeProviders } from './start.fixture.ts';

const only = process.argv[2], tests: [string, () => Promise<void>][] = [], test = (name: string, f: () => Promise<void>) => { if (!only || name.includes(only)) tests.push([name, f]); };
const official = () => { const l = new MemoryLevel(); return (levelPrivateStateProvider({ midnightDbName: 'official', privateStoragePasswordProvider: () => 'Start-Test-Pass!x9Q', accountId: 'ab'.repeat(32), levelFactory: () => l } as any) as any).forContract('ab'.repeat(32)); };
const carried = (x: unknown) => { try { assertJournalable(x); return true; } catch (e) { assert.ok(e instanceof JournalValueError); return false; } };
/** Values: `wild` ones are of kinds that some of the two do not keep. */
function values(seed: number) {
  let s = seed >>> 0; const rnd = (n: number) => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return Math.floor((s / 2 ** 32) * n); }, pick = <T>(l: readonly T[]) => l[rnd(l.length)], bytes = (n: number) => Uint8Array.from({ length: n }, () => rnd(256));
  const views = [Int8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array, Float32Array, Float64Array], key = () => pick(['a', 'b', 'c d', '$b', '$u', '$m', '$o', '$s', '$d', '$n', '$t', 'json', 'meta', 'é', '0', '10', 'x.y', 'x\\y']);
  const one = (depth: number, wild: boolean): unknown => {
    const deep = depth > 0, k = rnd(deep ? 24 : 15);
    switch (k) {
      case 0: return null; case 1: return rnd(2) === 1; case 2: return pick(['', 'a', '12', 'ff', 'cg2:{}', '\u{1F600}', 'Map[]']); case 3: return rnd(1000) - 500; case 4: return pick([1.5, -0, NaN, Infinity, -Infinity, 1e300, 5e-324, 2 ** 53]);
      case 5: return BigInt(rnd(1000)) - 500n; case 6: return 2n ** BigInt(rnd(300)); case 7: return bytes(rnd(4)); case 8: return new Date(pick([0, 5, -1, 8.64e15, 1766700000000 + rnd(1e6)])); case 9: return Buffer.from(bytes(rnd(4)));
      case 10: { const c = pick(views), n = rnd(4); return (c as typeof Float64Array).from({ length: n }, () => pick([0, -0, NaN, 1.5, -1, 300, rnd(2 ** 31), Infinity, 0.1, 5e-324])); } case 11: return new Uint16Array([1, 2, 3, 4]).subarray(1, 1 + rnd(3)); case 12: return new URL(pick(['http://a.b/c?d=é', 'data:,x', 'https://user@h:8/#z']));
      case 13: return pick([/a/gi, /[/]\n/u, new RegExp(''), /\u{1F600}/v]); case 14: return wild ? pick<unknown>([undefined, new BigInt64Array(1), new Date(NaN), new ArrayBuffer(1), () => 1, Symbol('x'), new Error('x'), new (class P { x = 1; })()]) : 0;
      case 15: case 16: return new Map(Array.from({ length: rnd(4) }, () => [one(depth - 1, wild), one(depth - 1, wild)])); case 17: case 18: return new Set(Array.from({ length: rnd(4) }, () => one(depth - 1, wild)));
      case 19: case 20: return Array.from({ length: rnd(4) }, () => one(depth - 1, wild)); case 21: return { [pick(['$b', '$u', '$m', '$o', '$s', '$d', '$n', '$t', '$f', '$l', '$r', '$zz'])]: one(depth - 1, wild) };
      default: return Object.fromEntries(Array.from({ length: rnd(4) }, () => [key(), one(depth - 1, wild)]));
    }
  };
  return { rnd, one };
}
const SEED0 = Number(process.env.SEED ?? randomBytes(3).readUIntBE(0, 3)), ROUNDS = Number(process.env.ROUNDS ?? 3000);

test('whatever the official store gives back as it was is carried, but undefined inside a value; what it refuses is not', async () => {
  const store = official(); let kept = 0, refused = 0, left = 0;
  for (let i = 0; i < ROUNDS / 3; i++) {
    const { one, rnd } = values(SEED0 + i * 7919), v = one(1 + rnd(4), true); if (v === null || v === undefined) continue; let back: unknown, its = true;
    try { await store.set('v', v); back = await store.get('v'); try { assert.deepStrictEqual(back, v); } catch { its = false; } } catch { its = false; }
    try {
      if (its && !hasUndefined(v)) { assert.ok(carried(v), 'the official store keeps it, call-guard does not'); assert.deepStrictEqual(decode(encode(v)), v); assert.deepStrictEqual(decode(encode(back)), v); assert.equal(stateHash(back), stateHash(v), 'the hash of what the store gives is another one'); kept++; }
      else { assert.equal(carried(v), false, 'call-guard takes what the official store does not keep'); if (its) left++; else refused++; }
    } catch (e) { console.log(`SEED=${SEED0 + i * 7919}`, v); throw e; }
  }
  assert.ok(kept > ROUNDS / 10 && refused > 20, `${kept} ${refused}`); console.log(`   ${kept} values kept by both, ${refused} by none, ${left} with undefined inside (SEED=${SEED0})`);
});
function hasUndefined(x: any): boolean { if (x === undefined) return true; if (x === null || typeof x !== 'object') return false; if (x instanceof Map) return [...x].some(([k, v]) => hasUndefined(k) || hasUndefined(v)); if (x instanceof Set || Array.isArray(x)) return Array.from(x as Iterable<unknown>).some(hasUndefined); return Object.getPrototypeOf(x) === Object.prototype && Object.values(x).some(hasUndefined); }
/** Equal as the journal has it: a Buffer is its bytes, and the order of the keys of an object says nothing. */
const plain = (x: any): any => (x instanceof Uint8Array ? new Uint8Array(x) : x instanceof Map ? new Map([...x].map(([k, v]) => [plain(k), plain(v)])) : x instanceof Set ? new Set([...x].map(plain)) : Array.isArray(x) ? x.map(plain) : x && Object.getPrototypeOf(x) === Object.prototype ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, plain(v)])) : x);
const same = (a: unknown, b: unknown) => { const order = (x: any): any => (x instanceof Map || x instanceof Set ? [x.constructor.name, ...[...x].map(order)] : Array.isArray(x) ? x.map(order) : x && Object.getPrototypeOf(x) === Object.prototype ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, order(v)])) : x); try { assert.deepStrictEqual(order(plain(a)), order(plain(b))); return true; } catch { return false; } };

test('two values have the same hash exactly when they are the same; a value of before has the text and the hash of before', async () => {
  const seen = new Map<string, unknown>(); let old = 0, more = 0; const old5 = await (await import('./rc5.ts')).rc5<any>('src/core/codec.ts');
  for (let i = 0; i < ROUNDS; i++) {
    const { one, rnd } = values(SEED0 + i * 104729), v = one(rnd(4), false); if (!carried(v)) continue; const h = canonical(v), t = encode(v);
    if (seen.has(h)) assert.ok(same(seen.get(h), v), `one hash for two: ${h}`); else seen.set(h, v);
    let was = true; try { old5.assertJournalable(v); } catch { was = false; }
    if (was) { old++; assert.deepEqual([t, h], [old5.encode(v), old5.canonical(v)], 'the text or the hash of before has changed'); assert.deepStrictEqual(decode(old5.encode(v)), v); }
    else { more++; assert.ok(t.startsWith('cg2:'), t); assert.throws(() => old5.decode(t), SyntaxError); let bytes = true; try { old5.assertJournalable(plain(v)); } catch { bytes = false; } if (!bytes) assert.throws(() => JSON.parse(h), SyntaxError, `the hash of before can be one of ${h}`); } // (a Buffer hashes as the bytes it is)
    assert.deepStrictEqual(decode(t), v);
  }
  const list = [...seen.values()]; for (let i = 0; i < 20_000; i++) { const a = list[(i * 7) % list.length], b = list[(i * 13 + 1) % list.length]; if (same(a, b)) assert.equal(canonical(a), canonical(b)); }
  assert.ok(old > 100 && more > 300, `${old} ${more}`); console.log(`   ${seen.size} different values: ${old} that versions before could carry, ${more} they could not`);
});
test('by hand: the ones that are close to each other, and to the tags', async () => {
  const one = [new Map(), new Set(), {}, [], new Map([[1, 2], [3, 4]]), new Map([[3, 4], [1, 2]]), new Set([1, 2]), new Set([2, 1]), [[1, 2], [3, 4]], new Map<unknown, unknown>([[1, 'a'], ['1', 'b']]), new Date(5), 5, '5', 5n, { $b: '5' }, { $o: { $b: '5' } }, { $o: 5n }, { $m: [[1, 2], [3, 4]] }, { $s: [1, 2] }, { $d: 5 }, { $n: 'NaN' }, NaN, 'NaN', null, 0, -0, Infinity, -Infinity,
    { $u: 'ff' }, { $u: 1 }, { $b: new Map() }, { $b: null }, new Float32Array([1]), new Float64Array([1]), new Float32Array(0), new Float32Array([0]), new Float32Array([-0]), new Uint8Array([255]), new Uint8ClampedArray([255]), new Int8Array([-1]), { $t: ['Int8Array', '-1'] }, new Uint16Array([1]), new Int16Array([1]), new URL('http://a.b/'), 'http://a.b/', { $l: 'http://a.b/' }, /a/g, /a/, '/a/', { $r: ['a', 'g'] }, { $f: 'ff' }, 'cg2:null', { a: { $b: '5' } }, { a: 5n }, { a: { $b: 5n } }];
  for (const v of one) { assert.ok(carried(v)); assert.deepStrictEqual(decode(encode(v)), v); } assert.equal(new Set(one.map(stateHash)).size, one.length, 'two of them have one hash');
  assert.equal(stateHash(Buffer.from([255])), stateHash(new Uint8Array([255])), 'a Buffer is its bytes'); assert.ok(Buffer.isBuffer(decode(encode({ a: Buffer.from([1]) }) as string).a as any)); assert.equal(decode(encode({ a: new Uint8Array([1]), b: new Set() }) as string).a.constructor, Uint8Array);
  const strange = new Float32Array(new Uint32Array([0x7fa00001]).buffer), store = official(); await store.set('v', strange); assert.equal(stateHash(await store.get('v')), stateHash(strange), 'a NaN with other bits comes back as the usual one');
  assert.equal(encode({ a: undefined, when: 1 }), '{"when":1}', 'a field of the journal that is not there'); assert.deepStrictEqual(decode(encode({ a: undefined, m: new Map() })), { m: new Map() }); assert.throws(() => decode('cg2:{"a":{"$q":1}}'), /later version/);
  assert.deepStrictEqual(Object.keys(decode(encode(JSON.parse('{"__proto__":{"$b":"1"},"a":1}'))) as object), ['__proto__', 'a']);
  for (const [v, path] of [[{ a: new Map([['k', undefined]]) }, 'state{#1}{#1}'], [{ a: new Set([undefined]) }, 'state{#1}{#1}'], [Object.assign(new Map(), { x: 1 }), 'state'], [Object.assign(/a/g, { lastIndex: 1 }), 'state'], [new Date(NaN), 'state'], [new (class M extends Map {})(), 'state'], [new Map([[1, () => 1]]), 'state{#1}']] as const) assert.throws(() => assertJournalable(v), (e: any) => e.path === path, String(path));
  const cyc = new Map<string, unknown>(); cyc.set('me', cyc); assert.throws(() => assertJournalable(cyc), /a cycle/);
});

const V = Object.fromEntries(KINDS), A = SPEC.contractAddress, ID = SPEC.privateStateId!, stateOf = (p: Page) => rawVault(p.s.vault).forContract(A).get(ID) as Promise<any>, metaOf = (p: Page) => rawVault(p.s.vault).meta(A, ID) as Promise<any>;
/** A person whose state has all of them, after one request. */
async function used() { const w = new World(); w.extra = V; const p = await w.page(), j = await p.s.joinAsNew(SPEC, { votes: 0, secret: 's', extra: V }); assert.ok(j.ok); p.c = j.contract; w.code = await w.p.ready(p.s); assert.ok((await p.c.callTx.reveal(1n)).ok); await stateKept(w, p); return { w, p }; }
async function rc5Page(w: World, d: PayDevice) {
  const { rc5 } = await import('./rc5.ts'), old = await rc5<typeof import('../start/index.ts')>('start/index.ts'), { MemoryJournalStore } = await rc5<any>('src/index.ts'), f = new Fault(), hooks = w.hooksOf(d, f);
  const its = (j: any) => { const own = new MemoryJournalStore(); own.m = j.m; if (j.tagKey !== undefined) own.tagKey = j.tagKey; return own; }; // (its own reading of the text that is there)
  return old.startCallGuard({ providers: fakeProviders(w.io, hooks), name: 'unit-dapp', indexerUri: 'http://indexer.test/api/v4/graphql', lang: 'en' } as any, { journal: its(d.journal), deployJournal: its(d.deploys), liveness: pageLiveness(d.locks), locks: d.locks, levelFactory: () => d.level, password: () => PW, ...w.env(d, f, hooks), timing: { waitMs: 300, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5 } } as any);
}
test('the last write of the store is lost in a power cut: the second copy has the value, whole', async () => {
  const { w, p } = await used(), level = await w.disk(p.d); assert.ok((await p.c!.callTx.reveal(2n)).ok); await wait(20); const q = await w.again(p, { level }); assert.ok((await q.s.join(SPEC)).ok); await stateKept(w, q); w.stop();
});
test('0.1.1-rc5 opens a device with such a value: it sends nothing, changes nothing and says so; this version goes on there', async () => {
  const { w, p } = await used(); p.s.stop(); p.closed = true; const old = await rc5Page(w, p.d), n = w.all().length, j: any = await old.join(SPEC);
  if (j.ok) { const r: any = await j.contract.callTx.reveal(2n); assert.ok(!r.ok); assert.equal(r.status, 'not-sent'); console.log(`   (it says ${r.advice.code}: ${r.advice.text})`); } else console.log(`   (it says ${j.advice.code}: ${j.advice.text})`);
  assert.equal(w.all().length, n); old.stop(); const q = await w.page(p.d); assert.ok((await q.s.join(SPEC)).ok); await stateKept(w, q); q.c = (await q.s.join(SPEC) as any).contract; assert.ok((await q.c!.callTx.reveal(3n)).ok); await stateKept(w, q); w.stop();
});
test('0.1.1-rc5 and a request under way with such a value in its journal: it calls the record damaged, and removes nothing; this version settles it', async () => {
  const { w, p } = await used(); w.later(); assert.ok(!(await p.c!.callTx.reveal(2n)).ok); p.s.stop(); p.closed = true; const [text] = [...(p.d.journal as any).m.values()]; assert.ok(String(text).startsWith('cg2:'));
  const old = await rc5Page(w, p.d), n = w.all().length, codes = old.recovered.map((r: any) => r.advice.code), j: any = await old.join(SPEC); if (j.ok) { const r: any = await j.contract.callTx.reveal(3n); assert.ok(!r.ok); codes.push(r.advice.code); } else codes.push(j.advice.code); console.log(`   (it says ${codes.join(', ')})`); assert.ok(codes.includes('unreadable'), codes.join()); assert.equal(w.all().length, n); old.stop();
  assert.equal([...(p.d.journal as any).m.values()][0], text); block(w.io); w.later(false); const q = await w.page(p.d); assert.ok(q.s.recovered.some((r) => r.advice.code === 'saved')); assert.ok((await q.s.join(SPEC)).ok); await stateKept(w, q); w.stop();
});
test('0.1.1-rc5 is given a backup with such a value, and one with a request under way in it: not taken, nothing is stored', async () => {
  for (const open of [false, true]) {
    const { w, p } = await used(); if (open) { w.later(); assert.ok(!(await p.c!.callTx.reveal(2n)).ok); } const file = await p.s.makeBackup(); assert.ok(file.ok); const d = new PayDevice(w.bank); w.disks.set(d, new Map()); const old = await rc5Page(w, d), r: any = await old.restoreBackup(file.file, w.code); assert.ok(!r.ok); console.log(`   (it says ${r.advice.code}: ${r.advice.text})`); assert.equal((await old.vault.list()).entries.length, 0); old.stop();
    const b = await w.page(new PayDevice(w.bank), { store: false }); assert.ok((await b.s.restoreBackup(file.file, w.code)).ok); block(w.io); w.later(false); await b.s.recover(); assert.ok((await b.s.join(SPEC)).ok); await stateKept(w, b); w.stop();
  }
});
test('a value that an older version stored without a hash has one now: the same value, not a change from outside', async () => {
  const { w, p } = await used(); p.s.stop(); p.closed = true; const old = await rc5Page(w, p.d); await old.vault.list(); const m0 = await (old.vault as any).meta(A, ID); assert.equal(m0.stateHash, 'opaque'); old.stop(); const q = await w.page(p.d), m = await metaOf(q); assert.equal(m.stateHash, stateHash(await stateOf(q))); assert.deepEqual([m.generation, m.outsideWrites, 'opaqueHash' in m], [m0.generation, m0.outsideWrites, false]); assert.ok((await q.s.makeBackup()).ok); await stateKept(w, q); w.stop();
});
test('a page that has no Buffer of its own takes the one of the official store; without one, the bytes', async () => {
  const had = globalThis.Buffer, text = encode({ a: Buffer.from('hi') }); let codec: typeof import('../src/core/codec.ts');
  codec = await import(new URL('../src/core/codec.ts?no-buffer', import.meta.url).href); const read = () => { delete (globalThis as any).Buffer; try { return codec.decode<any>(text).a; } finally { globalThis.Buffer = had; } };
  assert.equal(read().constructor, Uint8Array); assert.equal(codec.canonical(read()), canonical(Buffer.from('hi'))); codec.useBuffer(new Uint8Array(1)); assert.equal(read().constructor, Uint8Array); assert.ok(had.isBuffer(codec.decode<any>(text).a), 'the one of the page'); codec.useBuffer(had.from('')); assert.ok(had.isBuffer(read())); assert.equal(read().toString(), 'hi');
});

for (const [name, f] of tests) { const t = performance.now(); try { await f(); console.log(`ok I235 ${name} (${Math.round(performance.now() - t)} ms)`); } catch (e) { console.log(`FAIL ${name}`); console.log(e); process.exitCode = 1; } }
