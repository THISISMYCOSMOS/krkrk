// I150: a call the chain recorded as FailFallible is let go by itself only when the entry names every segment the call has anything in
// and the answer names each of them as failed. On the real devnet: test/devnet/partly.ts.
//   node test/empty.unit.ts
import assert from 'node:assert/strict';
import { fallibleOnly } from '../src/core/nullifiers.ts';
import { decide, noEffect, landedShown } from '../src/core/decide.ts';

const F = { guaranteedTranscript: undefined, fallibleTranscript: {} }, GF = { guaranteedTranscript: {}, fallibleTranscript: {} }, G = { guaranteedTranscript: {}, fallibleTranscript: undefined };
const tx = (...segments: [unknown, unknown[]][]) => ({ intents: new Map(segments.map(([id, actions]) => [id, { actions }])) });
for (const [t, want, why] of [
  [tx([12112, [F]]), [12112], 'all in the fallible part'],
  [tx([7, [F]], [9, [F, F]], [11, []]), [7, 9], 'every segment that holds a call; one with none (the fee) does not count'],
  [tx([7, [GF]]), undefined, 'kernel.checkpoint(): the first part stays'],
  [tx([7, [F]], [9, [G]]), undefined, 'one call of the two is in the guaranteed part'],
  [tx([7, [F, GF]]), undefined, 'two calls in one segment, one with a first part'],
  [tx([0, [F]]), undefined, 'segment 0 is the guaranteed one'],
  [tx([7, [{ fallibleTranscript: {} }]]), undefined, 'an action that does not say whether it has a first part'],
  [tx([7, []]), undefined, 'no call'], [{}, undefined, 'no intents'], [null, undefined, 'nothing'],
  [{ get intents() { throw new Error('freed'); } }, undefined, 'cannot be read'],
] as const) assert.deepEqual(fallibleOnly(t), want, why);
console.log('ok I150: the segments are named only when nothing of the call is in the guaranteed part');

const found = (segments: unknown, status = 'FailFallible') => ({ status, txHash: 'ab'.repeat(32), blockHeight: 5, segments }) as any;
const seg = (id: number, success: boolean) => ({ id, success });
const ttl = new Date(600_000).toISOString(), e = { id: 'e1', phase: 'submitted', network: 'aa', txIds: ['01'], ttl, prevHash: 'p', nextHash: 'n' };
const judge = (fallibleIn: number[] | undefined, f: any, more: object = {}) => decide({ ...e, ...(fallibleIn ? { fallibleIn } : {}), ...more } as any, { pre: false, storedHash: 'p', chain: { ok: true, network: 'aa', answer: { found: f, time: new Date(1_000) } } } as any, 60_000);
for (const [ids, f, gone, why] of [
  [[7], found([seg(0, true), seg(7, false)]), true, 'its only segment failed'],
  [[7, 9], found([seg(7, false), seg(9, false)]), true, 'both failed'],
  [[7, 9], found([seg(7, false), seg(9, true)]), false, 'one of the two is on chain'],
  [[7, 9], found([seg(7, false)]), false, 'one of the two is not named'],
  [[7], found([seg(0, true)]), false, 'not named'], [[7], found([]), false, 'no segments'], [[7], found(null), false, 'the indexer gives none'], [[7], found(undefined), false, 'an app-made chain source gives none'],
  [[7], found([seg(7, false), seg(7, true)]), false, 'the answer contradicts itself'],
  [undefined, found([seg(7, false)]), false, 'the entry does not name its segments (written by an earlier version)'],
  [[], found([seg(7, false)]), false, 'an empty list'],
] as [number[] | undefined, any, boolean, string][]) {
  assert.equal(noEffect({ fallibleIn: ids }, f), gone, why); assert.equal(landedShown({ fallibleIn: ids }, f), !gone, why);
  const d = judge(ids, f); assert.deepEqual([d.outcome, d.action, d.reason], gone ? ['dropped', 'delete', 'no-effect'] : ['undecidable', 'none', 'fail-fallible'], why);
}
assert.equal(judge([7], found([seg(7, false)], 'SucceedEntirely')).outcome, 'stored', 'a success is a success, whatever else is said');
assert.equal(judge([7], found([seg(7, false)]), { refused: ttl }).outcome, 'dropped', 'one the wallet refused, just the same');
console.log('ok I150: dropped only when each of its segments is named as failed; anything less stays for a person');
