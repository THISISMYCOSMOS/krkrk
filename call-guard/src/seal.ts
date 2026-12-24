// call-guard/seal (B9): the journal's envelope and codec, for packages that must write the same bytes (portable's
// backup box, vault side files; CONTRACTS 6.3). No node: or browser-only APIs (WebCrypto through globalThis.crypto).
//  - seal / unseal: envelope v3 { v: 3, kdf: 'pbkdf2-sha256', it, iv, data } (AES-256-GCM), JOURNAL-FORMAT section 5.
//  - deriveKey(password, saltHex, iterations = PBKDF2_ITERATIONS), newSalt(): 32-byte hex salt.
//  - deriveTagKey(password, saltHex), tagWith(key, text): HMAC names for records (I56, I80).
//  - encode / decode: the journal's JSON with bigint ({ $b }) and Uint8Array ({ $u }) kept exactly (I26 range).
// The same functions the journal stores use (no copy), so a box sealed here opens in a FileJournalStore /
// IndexedDbJournalStore with the same key, and the other way round.
export { seal, unseal, deriveKey, deriveTagKey, tagWith, newSalt, PBKDF2_ITERATIONS } from './core/seal.ts';
export { encode, decode } from './core/codec.ts';
