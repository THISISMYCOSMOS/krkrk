// Tests only: PBKDF2 with 2 rounds instead of 600,000, in this process, for every caller of WebCrypto (Level, seal.ts). A
// backup or a restore derives some ten keys, a second or more; the rounds are not what these tests are about. Files made in
// such a process open only there. Where the real rounds are run: test/start.backup.kill.ts, test/start.browser.ts, test/portable.*.
const s = globalThis.crypto.subtle as any;
for (const k of ['deriveBits', 'deriveKey'] as const) {
  const real = s[k].bind(s);
  Object.defineProperty(s, k, { configurable: true, value: (alg: any, ...rest: unknown[]) => real(alg?.name === 'PBKDF2' ? { ...alg, iterations: 2 } : alg, ...rest) });
}
export {};
