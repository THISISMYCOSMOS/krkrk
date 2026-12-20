// Run with node test/placement.ts from the call-guard package.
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
  const { guard, events, readState, counts } = fixture(journal);

  const first = await guard.reconcile();
  assert.equal(journal.failures, 1);
  assert.deepEqual(first.map(({ key, outcome }) => ({ key, outcome })), [{ key, outcome: 'offline' }]);
  assert.deepEqual(events.filter(event => event.kind === 'settled').map(event => event.outcome), ['offline']);
  assert.deepEqual(await journal.get(key), original);
  assert.deepEqual(readState(), initial);
  assert.deepEqual(counts(), { sets: 0, submissions: 0 });

  const retry = await guard.reconcile();
  assert.deepEqual(retry.map(({ outcome }) => outcome), ['stored']);
  assert.equal(await journal.get(key), null);
  assert.deepEqual(readState(), { votes: 1 });
  assert.deepEqual(counts(), { sets: 1, submissions: 0 });
  console.log('PASS transient journal read');
}

for (const scenario of ['different entry', 'changed state'] as const) {
  const journal = new MemoryJournalStore();
  const original = entry('earlier-confirmation', { votes: 1 });
  await journal.put(original);
  const { guard, readState, writeState, counts } = fixture(journal, { votes: 5 });

  const [confirmation] = await guard.reconcile();
  assert.equal(confirmation.outcome, 'conflict');
  assert.equal(confirmation.entry?.id, original.id);
  const expected = { id: confirmation.entry.id, storedHash: stateHash({ votes: 5 }) };

  const current = scenario === 'different entry' ? entry('later-confirmation', { votes: 6 }) : original;
  if (scenario === 'different entry') {
    await guard.resolve(key, 'drop');
    await journal.put(current);
  } else {
    writeState({ votes: 9 });
  }

  const currentState = readState();
  await assert.rejects(guard.resolveChecked(key, 'store', expected), /stale/i);
  assert.deepEqual(readState(), currentState);
  assert.deepEqual(await journal.get(key), current);
  assert.deepEqual(counts(), { sets: 0, submissions: 0 });

  await guard.resolveChecked(key, 'store', { id: current.id, storedHash: stateHash(currentState) });
  assert.deepEqual(readState(), current.nextPrivateState);
  assert.equal(await journal.get(key), null);
  assert.deepEqual(counts(), { sets: 1, submissions: 0 });
  console.log('PASS checked resolution with ' + scenario);
}

class TransientRemoveJournal extends MemoryJournalStore {
  failRemove = true;

  readonly timing: 'beforeRemove' | 'afterRemove';

  constructor(timing: 'beforeRemove' | 'afterRemove') {
    super();
    this.timing = timing;
  }

  override async remove(entryKey: string, id?: string) {
    if (!this.failRemove) {
      await super.remove(entryKey, id);
      return;
    }

    this.failRemove = false;
    if (this.timing === 'afterRemove') await super.remove(entryKey, id);
    throw Object.assign(new Error('temporary journal remove error'), { code: 'EIO' });
  }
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

for (const scenario of ['beforeRemove', 'afterRemove', 'release'] as const) {
  const journal = scenario === 'release' ? new TransientReleaseJournal() : new TransientRemoveJournal(scenario);
  const { guard, call, events, readState, counts } = fixture(journal);
  await call();
  const stages = events.filter(event => event.kind === 'cleanup').map(event => event.stage);
  assert.deepEqual(stages, [scenario === 'release' ? 'release' : 'remove']);
  assert.deepEqual(events.filter(event => event.kind === 'settled').map(event => event.outcome), ['stored']);
  assert.deepEqual(readState(), { votes: 1 });
  assert.deepEqual(counts(), { sets: 1, submissions: 1 });

  const pending = scenario === 'beforeRemove';
  assert.equal((await journal.list()).entries.length, pending ? 1 : 0);
  const retry = await guard.reconcile();
  assert.deepEqual(retry.map(({ outcome }) => outcome), pending ? ['stored'] : []);
  assert.equal(await journal.get(key), null);
  assert.deepEqual(readState(), { votes: 1 });
  assert.deepEqual(counts(), { sets: 1, submissions: 1 });
  console.log('PASS cleanup error at ' + scenario);
}
