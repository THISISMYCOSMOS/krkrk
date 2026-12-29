// Criterion 3: the store behaves badly, and two devices (test/measure/c03.scenes.ts). One process each, no devnet, time stands still: beside anything.
// The clock is a virtual one, so the same round again gives the same answer: a round is there for its shape (which way the store is down, how far the device had come), and every shape is done once.      node test/measure/c03.ts [run ...] [--smoke]
import { measure, type Counts, type RunDef } from './lib.ts';
const T = 'test/measure/c03.scenes.ts';
const run = (name: string, part: string, full: number, few: number, zero: string): RunDef => ({ run: name, scripts: [T], zero, steps: (smoke) => [{ id: part, cmd: ['node', T, part, '--rounds', String(smoke ? few : full)], minutes: 9, read: (out) => {
  const m = /^= (\{.*\})$/m.exec(out); if (!m) throw new Error('it did not come to its end'); const { wrong, ...counts } = JSON.parse(m[1]) as Counts, bad = [...out.matchAll(/^WRONG .*/gm)].map((x) => x[0].slice(0, 200)); return { counts: { ...counts, wrong }, ...(bad.length ? { red: bad.slice(0, 5).join(' | ') } : {}) }; } }] });
await measure(3, 'test/measure/c03.ts', [run('store-table', 'table', 12, 3, 'wrong'), run('bad-envelopes', 'envelopes', 6, 2, 'overwritten'), run('plaintext', 'plaintext', 1, 1, 'found'), run('old-device', 'old-device', 10, 3, 'sent')]);
