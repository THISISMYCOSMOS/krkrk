// Criterion 6: the store build of Lace in Chromium, a devnet of its own, the page built from the packed call-guard: eight scenes, five rounds each, one after the
// other (one wallet).   node test/measure/lace.ts up; node test/measure/c06.ts [--smoke]; node test/measure/lace.ts down        what runs beside it: anything not Chromium
import { measure, type RunDef } from './lib.ts';
import { laceVersion } from './lace.ts';
import { pin } from './pin.ts';
const SCENES = ['call', 'refuse', 'locked', 'tab', 'window', 'two', 'cut', 'newdevice'];
const def: RunDef = { run: 'lace', scripts: ['test/lace/real/eight.cjs', 'test/lace/real/lace.cjs', 'test/lace/real/page.ts', 'test/lace/real/onboard.cjs', 'test/measure/lace.ts'], zero: 'silent', join: { perScene: 'min' },
  steps: (smoke) => SCENES.map((s) => { const n = smoke ? 1 : 5; return { id: s, cmd: ['node', 'test/lace/real/eight.cjs', s, String(n)], env: { DAPP: 'http://localhost:3100' }, minutes: 25, read: (out, exit) => {
    const rows = [...out.matchAll(/^ROUND (\{.*\})$/gm)].map((m) => JSON.parse(m[1])); if (rows.length !== n) throw new Error(`${rows.length} of ${n} rounds: ${out.trim().split('\n').at(-1)?.slice(0, 200)}`);
    const add = (k: string) => rows.reduce((a, r) => a + r[k], 0), counts = { scenes: 1, perScene: n, rounds: n, lost: add('lost'), twice: add('twice'), silent: add('silent'), falseRefusal: add('falseRefusal') }, bad = rows.filter((r) => r.lost + r.twice + r.silent + r.falseRefusal);
    return { counts, ...(bad.length || exit ? { red: JSON.stringify(bad[0] ?? `exit ${exit}`).slice(0, 400) } : {}) }; } }; }),
  with: async () => ({ lace: laceVersion(), tgz: (await pin()).sha }) };
await measure(6, 'test/measure/c06.ts', [def]);
