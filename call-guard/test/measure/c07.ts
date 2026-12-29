// Criterion 7: the evidence run (docs/gate3/E1-PLAN.md). The four apps of 2026-12-22 are cut as they were then: 240 times with call-guard, and 60 times as they are, in between. The rig is not here and
// takes 10 to 15 hours (docs/status/MEASURE.md); this reads what it wrote, once all of it is there, and writes the record.       EVIDENCE=<folder> node test/measure/c07.ts [guarded|plain] [--smoke]
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { measure, type Counts, type RunDef } from './lib.ts';
import { DIR, planned, type ARMS } from './evidence.ts';
const file = path.join(DIR, 'judged.jsonl'), text = existsSync(file) ? readFileSync(file, 'utf8') : '', lines = text.split('\n').filter(Boolean).length, all = planned('guarded').length + planned('plain').length;
const run = (name: keyof typeof ARMS): RunDef => ({ run: name, scripts: ['test/measure/evidence.ts'], zero: 'offPlan', /* (another run of the rig is another step: that which was void stays in the log) */ steps: (smoke) => [{ id: `${name} ${createHash('sha256').update(text).digest('hex').slice(0, 8)}`, cmd: ['node', 'test/measure/evidence.ts', name, '--dir', DIR, ...(smoke ? ['--smoke'] : [])], minutes: 5,
  early: () => (!lines ? `${file} is not there` : lines < all && !smoke ? `${lines} of ${all} runs are there: nobody looks before the end` : undefined),
  read: (out) => { const counts = JSON.parse(/^= (\{.*\})$/m.exec(out)![1]) as Counts, off = [...out.matchAll(/^OFF (.*)$/gm)].map((m) => m[1]); return { counts: { ...counts, offPlan: off.length }, with: JSON.parse(/^WITH (\{.*\})$/m.exec(out)![1]), ...(off.length ? { red: off.join('; ').slice(0, 500) } : {}) }; } }] });
await measure(7, 'test/measure/c07.ts', [run('guarded'), run('plain')]);
