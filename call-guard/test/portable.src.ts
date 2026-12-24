// The call-guard surface the portable tests use, from the public entry points only (src/index.ts, src/seal.ts).
export { createCallGuard, MemoryJournalStore, keyOf, sideKey, lockKeyOf, stateHash, LEDGER_ERA, type JournalEntry } from '../src/index.ts';
export { encode, decode, seal, unseal, deriveKey, newSalt } from '../src/seal.ts';
