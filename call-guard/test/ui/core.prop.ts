// ui/core properties over random input sequences (fast-check): no "retry" outside not-sent / dropped, no decision
// sent without the seen the model holds (and its two steps), close warning only in submitting / waiting, unknown or
// unmarked errors never read as "not sent". node test/ui/core.prop.ts [runs]
import assert from 'node:assert/strict';
import * as fc from 'fast-check';
import { stepCall, initialCall, callActions, callView, closeWarning, seenMatches, COPY, RETRY_CLAIMS, RETRY_CLAIM_PREFIXES, CALL_STATES, markedNotSent, markedRefused, type CallInput, type CallModel, type CallEffect, type Lang } from '../../ui/core/index.ts';
import { K, H1, H2, info, refusedInfo, settled, result, official, errors, COLUMNS } from './core.fixtures.ts';

const RUNS = Number(process.argv[2] ?? 3000);
const IDS = ['A', 'B', 'Z'];
const HASHES = [H1, H2, undefined];
const OUTS = ['stored', 'dropped', 'pending', 'offline', 'undecidable', 'conflict', 'busy', 'unreadable', 'foreign'] as const;

const arbId = fc.constantFrom(...IDS);
const arbSeen = fc.record({ id: fc.option(arbId, { nil: undefined }), storedHash: fc.constantFrom(...HASHES) }, { requiredKeys: [] });
const arbChoice = fc.constantFrom<'store' | 'drop'>('store', 'drop');
const arbInput: fc.Arbitrary<CallInput> = fc.oneof(
  fc.constantFrom(...COLUMNS.map(([, i]) => i)),
  fc.record({ id: arbId, phase: fc.constantFrom('reserved', 'built', 'submitting', 'submitted') as fc.Arbitrary<'built'>, kind: fc.constantFrom('journal', 'beforeSubmit', 'submitted') })
    .map(({ id, phase, kind }) => ({ type: 'event', event: { kind, entry: info(id, phase) } } as CallInput)),
  fc.record({ o: fc.constantFrom(...OUTS), id: fc.option(arbId, { nil: null }), h: fc.constantFrom(...HASHES), fe: fc.boolean() })
    .map(({ o, id, h, fe }) => ({ type: 'event', event: settled(o, id, { storedHash: h, detail: fe ? 'landed as FailEntirely' : 'x' } as never) } as CallInput)),
  // S8 (I35 / I47): results of an entry the wallet refused, and the new reasons
  fc.record({ o: fc.constantFrom('stored', 'pending', 'dropped', 'conflict', 'undecidable') as fc.Arbitrary<'stored'>, id: arbId, h: fc.constantFrom(...HASHES), why: fc.constantFrom('refused-until-ttl', 'resent', 'no-wallet-answer', 'hand-over-refused', 'landed-untold', 'double-landing', 'expired', undefined), refused: fc.boolean() })
    .map(({ o, id, h, why, refused }) => ({ type: 'event', event: { ...settled(o, id, { storedHash: h, ...(why ? { reason: why } : {}) } as never), ...(refused ? { entry: refusedInfo(id) } : {}) } } as CallInput)),
  fc.array(fc.record({ o: fc.constantFrom(...OUTS), id: fc.option(arbId, { nil: null }), h: fc.constantFrom(...HASHES) }), { maxLength: 2 })
    .chain((rs) => fc.boolean().map((complete) => ({ type: 'reconciled', complete, results: rs.map(({ o, id, h }) => result(o, id, { storedHash: h })) } as CallInput))),
  fc.constantFrom(...Object.values(errors), ...Object.values(official)).map((error) => ({ type: 'callFailed', error } as CallInput)),
  fc.constantFrom(...Object.values(errors), ...Object.values(official)).map((error) => ({ type: 'decisionFailed', error } as CallInput)),
  fc.boolean().map((on) => ({ type: 'importApplying', on } as CallInput)),
  fc.record({
    action: fc.constantFrom('call', 'retry', 'confirm', 'recheck', 'resolve', 'discard', 'reenter-password', 'switch-account', 'doctor-bundle'),
    role: fc.constantFrom('user', 'operator'), seen: arbSeen, choice: arbChoice, confirm: fc.boolean(),
  }).map((u) => ({ type: 'user', ...u } as CallInput)),
  // the "real" screen acting: repeat exactly what the model holds (so decisions do get sent in some runs)
  fc.record({ action: fc.constantFrom('resolve', 'discard'), choice: arbChoice, confirm: fc.boolean() }).map((u) => ({ type: 'user', role: 'operator', ...u, seen: 'HELD' } as unknown as CallInput)),
);
// a person deciding on what is on screen: step 1 then step 2 with the held seen (expanded in the loop)
const arbDecide = fc.record({ action: fc.constantFrom('resolve', 'discard'), choice: arbChoice }).map((u) => ({ type: 'DECIDE', ...u } as unknown as CallInput));
const arbStep = fc.oneof({ arbitrary: arbInput, weight: 8 }, { arbitrary: arbDecide, weight: 2 });

let decisions = 0; let retries = 0; let steps = 0; let landedDrops = 0;
const claims = (l: Lang, key: string) => RETRY_CLAIMS[l].some((re) => re.test(COPY[l][key] ?? COPY[l][key.split('.')[0]] ?? ''));

await fc.assert(fc.property(fc.array(arbStep, { minLength: 5, maxLength: 40, size: 'medium' }), (inputs) => {
  let m: CallModel = initialCall(K);
  const seq: CallInput[] = inputs.flatMap((i) => ((i as { type: string }).type === 'DECIDE'
    ? [{ ...i, type: 'user', role: 'operator', seen: 'HELD' }, { ...i, type: 'user', role: 'operator', seen: 'HELD', confirm: true }] as unknown as CallInput[] : [i]));
  for (let input of seq) {
    if (input.type === 'user' && (input as { seen?: unknown }).seen === 'HELD') input = { ...input, seen: m.seen ? { ...m.seen } : undefined };
    const before = m;
    const { model, effects } = stepCall(m, input);
    m = model; steps++;
    // P1 (I35): "retry" exists only in not-sent / dropped, as a button and as a callTx that a retry click caused
    for (const role of ['user', 'operator'] as const) if (callActions(m, role).includes('retry')) assert.ok(m.state === 'not-sent' || m.state === 'dropped', `retry shown in ${m.state}`);
    if (input.type === 'user' && input.action === 'retry' && effects.length) { assert.ok(before.state === 'not-sent' || before.state === 'dropped'); retries++; }
    // P1b: the words "fine to do it again" only on not-sent / dropped screens
    for (const l of ['ko', 'en'] as Lang[]) {
      const v = callView(m, { lang: l, role: 'operator' });
      if (claims(l, v.copyKey)) assert.ok(RETRY_CLAIM_PREFIXES.some((p) => v.state === p), `${l} retry claim on ${v.state}`);
    }
    // P2 (I32): every decision carries exactly the seen the model held, came from the operator, and was the 2nd step
    for (const e of effects as CallEffect[]) {
      if (e.kind !== 'resolve' && e.kind !== 'discard') continue;
      decisions++;
      assert.ok(input.type === 'user' && input.role === 'operator' && input.confirm === true, 'decision only on an operator 2nd step');
      assert.ok(before.confirm && before.confirm.action === e.kind, 'decision only after the 1st step');
      if (e.kind === 'resolve') {
        assert.ok(seenMatches(before.seen, e.seen, 'resolve') && seenMatches(before.seen, input.type === 'user' ? input.seen : undefined, 'resolve'), 'resolve seen = held seen = shown seen');
        assert.equal(before.state, 'needs-decision');
        // I32 (다): allowLanded exactly on 'drop' over a conflict (landed; S8: a double-landing conflict too), only after
        // the step that said so; never otherwise
        const landedDrop = e.action === 'drop' && (before.reason === 'conflict' || before.reason === 'double-landing');
        assert.equal(e.allowLanded === true, landedDrop, 'allowLanded only for drop over a conflict');
        if (landedDrop) { assert.equal(before.confirm?.landed, true); landedDrops++; }
      } else {
        assert.equal(e.opts.id, before.seen?.id); assert.ok(seenMatches(before.seen, input.type === 'user' ? input.seen : undefined, 'discard'));
        assert.ok(before.state === 'locked' || before.state === 'foreign');
      }
    }
    // P3 (5.1.1): close warning only while submitting / waiting
    if (closeWarning([m])) assert.ok(m.state === 'submitting' || m.state === 'waiting');
    // P4 (I35): a callFailed error without the not-sent (or refused, ACCEPTANCE-RC3 #3) mark never lands on not-sent; a
    // refused one only on not-sent.wallet-refused (its copy never says nothing changed)
    if (input.type === 'callFailed' && m.state === 'not-sent') assert.ok(markedNotSent(input.error) || (markedRefused(input.error) && m.reason === 'wallet-refused'));
    // P5: no callTx while a backup is being written
    if (effects.some((e) => e.kind === 'callTx')) assert.equal(before.importBlocking, false);
    // P6: the model is always one of the 15 states; a held seen only on screens that decide
    assert.ok((CALL_STATES as readonly string[]).includes(m.state));
    if (m.seen) assert.ok(['needs-decision', 'locked', 'foreign'].includes(m.state), `seen held on ${m.state}`);
  }
}), { numRuns: RUNS });

assert.ok(landedDrops > 0, 'some runs dropped over a conflict');
assert.ok(decisions > 0, 'some runs reached a decision (the property is not vacuous)');
assert.ok(retries > 0, 'some runs retried');
console.log(`ok ${RUNS} random sequences (${steps} steps): retry only in not-sent/dropped (${retries} retries sent), ${decisions} decisions all with the held seen after 2 steps (${landedDrops} drops over a landed call, allowLanded only there), close warning only submitting/waiting, unmarked errors never not-sent`);
