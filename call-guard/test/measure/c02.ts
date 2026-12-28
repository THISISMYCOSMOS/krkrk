// Criterion 2: the backup does not hold a request up. Times: nothing else may run on the machine meanwhile.      node test/measure/c02.ts [--smoke]
// What is taken is the worst of the places (the app's store; a store that answers after 150 ms; the file window), each against `remind` in the same browser.
import { measure, type RunDef, type Said } from './lib.ts';
const T = 'test/backup-first.browser.ts';
const steps = (read: (out: string) => Said) => (smoke: boolean) => [{ id: 'time', cmd: ['node', T, '--part', 'time', '--presses', smoke ? '4' : '30'], env: { MEASURE: '1' }, minutes: 12, read: (out: string) => { const x = read(out), e = /AssertionError.*/.exec(out)?.[0]; return e ? { ...x, red: e.slice(0, 200) } : x; } }];
const added = (cpu: string) => (out: string): Said => {
  const l = [...out.matchAll(/ok 2 press to hand-over, CPU (.*?): (\d+) ms without \(median of (\d+)\); (.*?) adds (-?\d+) ms \(median\), (-?\d+) ms \(95 %\)/g)].filter((m) => m[1] === cpu); if (l.length !== 3) throw new Error(`${l.length} of 3 places for the CPU ${cpu}`);
  return { counts: { on: Math.min(...l.map((m) => +m[3])), off: +l[0][3], medianMs: Math.max(...l.map((m) => +m[5])), p95Ms: Math.max(...l.map((m) => +m[6])) }, with: { places: l.map((m) => `${m[4]}: ${m[5]}/${m[6]} ms`).join('; ') } };
};
const run = (r: string, zero: string, read: (out: string) => Said, more: Partial<RunDef> = {}): RunDef => ({ run: r, share: 'added-time', scripts: [T], zero, steps: steps(read), ...more });
await measure(2, 'test/measure/c02.ts', [run('added-time', 'red', added('as it is')), run('slow-cpu', 'red', added('at a quarter'), { with: () => ({ throttle: '4x (CDP Emulation.setCPUThrottlingRate)' }) }),
  run('key-derivation', 'red', (out) => { const m = /key derivations: .*restore (\d+)/.exec(out); if (!m) throw new Error('no line of the key derivations'); return { counts: { restores: 1, perRestore: +m[1] } }; })]);
