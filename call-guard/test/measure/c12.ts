// Criterion 12: the package as it is.   node test/measure/lace.ts devnet; node test/measure/c12.ts install [--smoke]       (smoke: the SDK is linked and not installed)
// `upgrade` has no runner: 0.2.0 reads no data of 0.1.1 (docs/CHANGES.md; test/format.unit.ts: it is refused with a sentence and left as it is), so there is no table to measure.
import { DEVNET_ENV, measure } from './lib.ts';
import { pin } from './pin.ts';
await measure(12, 'test/measure/c12.ts', [{ run: 'install', scripts: ['test/measure/outside/install.ts', 'test/measure/outside/counter.ts'], zero: 'failed', with: async () => ({ tgz: (await pin()).sha }), steps: (smoke) => [{ id: 'install', cmd: ['node', 'test/measure/outside/install.ts', ...(smoke ? ['--linked'] : [])], env: { ...DEVNET_ENV, SEED_NO: process.env.SEED_NO ?? '2' }, minutes: 20, read: (out) => {
  const m = /^= (\{.*\})$/m.exec(out); if (!m) throw new Error('it did not come to its end'); const counts = JSON.parse(m[1]) as Record<string, number>; return { counts, ...(Object.values(counts).every(Boolean) ? {} : { red: m[1] }) }; } }] }]);
