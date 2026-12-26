// What a person reads and can do where the last answer used to be "tell the team" or a number nobody can use. One process, the fake chain, the real start path.
//  1. A10: every "about 12 minutes" also says until when, by the clock of this device, also for an app whose transactions live an hour;
//  2. A6: the first "set up a backup first" of a device that holds nothing also says what someone does who has data on another device.
//   node test/say.unit.ts [1|2|...]
import './fast-kdf.ts';
import assert from 'node:assert/strict';
import { ADVICE_CODES, NOTE, SAY, backupAdvice, inMinutes, textOf } from '../start/advice.ts';
import { Person, SPEC, fresh, join, said } from './backup-first.fixture.ts';
import { Device } from './deploy.fixture.ts';
import { edit, memoryWorld } from './start.fixture.ts';

const only = process.argv[2]; let passed = 0; const ok = (msg: string) => { passed++; console.log(`ok ${msg}`); };
const part = async (n: string, f: () => Promise<void> | void) => { if (!only || only === n) await f(); };
const clock = (min: number, now = Date.now()) => { const d = new Date(now + min * 60_000); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

await part('1', async () => {
  const all: [string, string][] = [...ADVICE_CODES.flatMap((c) => (['ko', 'en'] as const).map((l): [string, string] => [`${c} ${l}`, textOf(c, l)])), ...[...Object.entries(SAY), ...Object.entries(NOTE)].flatMap(([k, v]) => (['ko', 'en'] as const).map((l): [string, string] => [`${k} ${l}`, v[l]]))];
  const timed = all.filter(([, t]) => t.includes('{min}')); assert.ok(timed.length >= 12, String(timed.length));
  for (const [k, t] of timed) assert.ok(t.includes('{at}'), `${k}: a number of minutes and no clock time: ${t}`);
  for (const [k, t] of all) assert.ok(!t.includes('{at}') || t.includes('{min}'), k);
  // no sentence has a number of its own for how long a request can last: an app may have set another time
  for (const [k, t] of all) assert.doesNotMatch(t, /(약|길면|길어도) ?\d+ ?분|\d+분쯤|about \d+ minutes|up to (about )?\d+ minutes/, `${k}: ${t}`);
  assert.equal(inMinutes('{min} {at}', 62, new Date(2026, 0, 1, 23, 30)), '62 00:32', 'past midnight');
  const c = { lang: 'ko' as const, scope: 'a', recover: async () => {}, minutes: 62 }, held = backupAdvice('previous-call-open', c, 'backupHeld'); assert.match(held.text, /62분쯤, \d\d:\d\d까지/);
  ok(`${timed.length} sentences with a number of minutes: each also says until when, by the clock; none has a fixed number`);
});

await part('2', async () => {
  for (const lang of ['ko', 'en'] as const) {
    const io = memoryWorld(), me = new Person(io), d = new Device(io), s = await me.open(d, { opts: { lang } }), c = await fresh(s), r = await c.vote(1n);
    assert.equal(said(r).split(' ').slice(0, 2).join(' '), 'not-sent backup-first'); assert.equal(r.advice.text, `${textOf('backup-first', lang)} ${NOTE.usedElsewhere[lang]}`, r.advice.text); assert.equal(Object.keys(io.read().landed).length, 0);
    const code = await me.ready(s); assert.ok(code); assert.ok((await c.vote(1n)).ok); s.stop();
    // it did: another device restores, and is not asked that question
    const e = new Device(io), f = await me.open(e, { opts: { lang } }); const b = await f.restoreBackup(null, code); assert.ok(b.ok, b.advice.text); const g = await join(f), x = await g.vote(2n); assert.ok(x.ok || !x.advice.text.includes(NOTE.usedElsewhere[lang]), said(x)); f.stop();
  }
  ok('the first "backup first" of a new device: also what to do with data on another device; not once a backup was set up or brought here');
});

console.log(`say unit: ${passed} ok`);
