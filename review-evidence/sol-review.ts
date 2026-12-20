// Run with node test/sol-review.ts from the call-guard package.
import assert from 'node:assert/strict';
import { createCallGuard, keyOf, MemoryJournalStore, stateHash } from '../src/index.ts';
import type { JournalEntry } from '../src/core/types.ts';

const network = 'g-preview';
const key = keyOf('c1', 'ps');
const initial = { votes: 0 };

function entry(id: string, nextPrivateState: { votes: number }): JournalEntry {
  return {
    id, key, contractAddress: 'c1', privateStateId: 'ps', circuitId: 'vote',
    phase: 'submitted', prevHash: stateHash(initial), nextHash: stateHash(nextPrivateState),
    nextPrivateState, txIds: ['aa'], network, ttl: '2026-12-19T13:00:00.000Z',
    createdAt: '2026-12-19T11:59:00.000Z', updatedAt: '2026-12-19T11:59:00.000Z',
  };
}

function fixture(journal: MemoryJournalStore, startingState = initial) {
  let stored = startingState;
  let sets = 0;
  let submissions = 0;
  const events: any[] = [];
  const providers = { midnightProvider: { submitTx: async () => { submissions += 1; return "bb"; } }, privateStateProvider: { forContract: () => ({
    get: async () => stored,
    set: async (_key: string, state: typeof initial) => { stored = state; sets += 1; },
  }) } };
  const chain = {
    observe: async (ids: string[]) => ({
      time: new Date('2026-12-19T12:00:00.000Z'), network,
      found: { txId: ids[0], status: 'SucceedEntirely' as const, blockHeight: 10 },
    }),
    genesis: async () => network,
  };
  const tx = { id: 'bb', ttl: Date.parse('2026-12-19T13:00:00Z') };
  const sdk = {
    createUnprovenCallTx: async () => ({ private: { nextPrivateState: { votes: 1 }, unprovenTx: tx } }),
    submitTxAsync: async (p: typeof providers, o: { unprovenTx: typeof tx }) => (p.midnightProvider.submitTx as (tx: unknown) => Promise<string>)(o.unprovenTx),
    inspect: () => ({ txIds: [tx.id], ttl: tx.ttl, zswap: [], dust: [] }),
  };
  const guard = createCallGuard(providers, { journal, chain, waitMs: 50, pollMs: 5, sdk: sdk as any, onEvent: event => events.push(event) });
  const call = () => guard.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'vote', args: [] });
  return { guard, call, events, readState: () => stored, writeState: (state: typeof initial) => { stored = state; },
    counts: () => ({ sets, submissions }) };
}

class TransientReadJournal extends MemoryJournalStore {
  failAfterList = true;
  failNextRead = false;
  failures = 0;

  override async list() {
    const result = await super.list();
    assert.equal(result.entries.length, 1);
    assert.deepEqual(result.unreadable, []);
    this.failNextRead = this.failAfterList;
    this.failAfterList = false;
    return result;
  }

  override async get(entryKey: string) {
    if (this.failNextRead) {
      this.failNextRead = false;
      this.failures += 1;
      throw Object.assign(new Error('temporary journal read error'), { code: 'EIO' });
    }
    return super.get(entryKey);
  }
}

{
  const journal = new TransientReadJournal();
  const original = entry('eio-test', { votes: 1 });
  await journal.put(original);
  const { guard, events, readState } = fixture(journal);

  const first = await guard.reconcile();
  assert.equal(journal.failures, 1);
  assert.deepEqual(first, []);
  assert.deepEqual(events, []);
  assert.deepEqual(await journal.get(key), original);
  assert.deepEqual(readState(), initial);

  const retry = await guard.reconcile();
  assert.deepEqual(retry.map(({ outcome }) => outcome), ['stored']);
  assert.equal(await journal.get(key), null);
  assert.deepEqual(readState(), { votes: 1 });
  console.log('EIO after list:', JSON.stringify({
    first, firstEvents: 0, entryPreserved: true, statePreserved: true, retry: retry[0].outcome,
    finalState: readState(), entryRemoved: true,
  }));
}

{
  const journal = new MemoryJournalStore();
  await journal.put(entry('earlier-confirmation', { votes: 1 }));
  const { guard, readState, writeState } = fixture(journal, { votes: 5 });
  const [confirmation] = await guard.reconcile();
  assert.equal(confirmation.outcome, 'conflict');
  assert.equal(confirmation.entry?.id, 'earlier-confirmation');

  await guard.resolve(key, 'drop');
  await journal.put({ ...entry('later-confirmation', { votes: 6 }), prevHash: stateHash(readState()), txIds: ['cc'] });
  writeState({ votes: 9 });
  const [current] = await guard.reconcile();
  assert.equal(current.outcome, 'conflict');
  assert.equal(current.entry?.id, 'later-confirmation');
  await guard.resolve(confirmation.key, 'store');

  assert.deepEqual(readState(), { votes: 6 });
  assert.equal(await journal.get(key), null);
  console.log('Stale confirmation:', JSON.stringify({
    displayedEntry: confirmation.entry?.id, currentEntry: current.entry?.id,
    action: 'store', finalState: readState(), currentEntryRemoved: true,
  }));
}

class TransientRemoveJournal extends MemoryJournalStore {
  failRemove = true;

  override async remove(entryKey: string, id?: string) {
    if (this.failRemove) {
      this.failRemove = false;
      throw Object.assign(new Error('temporary journal remove error'), { code: 'EIO' });
    }
    await super.remove(entryKey, id);
  }
}

{
  const journal = new TransientRemoveJournal();
  const { guard, call, events, readState, counts } = fixture(journal);
  await assert.rejects(call(), (error: any) => error.outcome === 'offline');
  const settled = events.filter(event => event.kind === 'settled').map(event => event.outcome);
  assert.deepEqual(settled, ['offline']);
  const firstState = readState();
  assert.deepEqual(firstState, { votes: 1 });
  assert.equal((await journal.list()).entries.length, 1);
  const firstCounts = counts();
  assert.deepEqual(firstCounts, { sets: 1, submissions: 1 });
  const retry = await guard.reconcile();
  assert.deepEqual(retry.map(({ outcome }) => outcome), ['stored']);
  assert.equal(await journal.get(key), null);
  assert.deepEqual(counts(), firstCounts);
  console.log('EIO during removal:', JSON.stringify({
    callOutcome: settled[0], firstState, entryPreserved: true,
    retry: retry[0].outcome, additionalSets: counts().sets - firstCounts.sets,
    finalState: readState(), submissions: counts().submissions, entryRemoved: true,
  }));
}

class TransientReleaseJournal extends MemoryJournalStore {
  releases = 0;

  async hold() {
    return async () => {
      this.releases += 1;
      if (this.releases === 1) {
        throw Object.assign(new Error('temporary hold release error'), { code: 'EIO' });
      }
    };
  }
}

{
  const journal = new TransientReleaseJournal();
  const { call, events, readState, counts } = fixture(journal);
  await assert.rejects(call(), { code: 'EIO', message: 'temporary hold release error' });
  const settled = events.filter(event => event.kind === 'settled').map(event => event.outcome);
  assert.deepEqual(settled, ['stored']);
  assert.deepEqual(readState(), { votes: 1 });
  assert.deepEqual(counts(), { sets: 1, submissions: 1 });
  assert.equal(journal.releases, 1);
  assert.deepEqual(await journal.list(), { entries: [], unreadable: [] });
  console.log('EIO during release:', JSON.stringify({
    callErrorCode: 'EIO', settled, finalState: readState(), ...counts(), entries: 0,
  }));
}
