// Makes shapes.json (what unit tests use) of the raw lines of shapes.cjs: one entry per scene, method and answer, with how often it was seen.
//   node test/lace/real/shapes.make.cjs [test/logs/lace-shapes-2026-12-26.jsonl]
const fs = require('node:fs'), path = require('node:path'), here = __dirname, from = process.argv[2] ?? path.join(here, '../../logs/lace-shapes-2026-12-26.jsonl');
/** A wallet whose coins are all booked was first noted under the name of the scene before it. */
const sceneOf = (r) => (r.scene === 'booked-dust-wait' && r.ok && r.method === 'balanceUnsealedTransaction' ? 'booked-dust, three hours later' : r.scene === 'booked-dust-wait' || (r.scene === 'little-dust' && !r.ok) ? 'booked-dust' : r.scene === 'little-dust' ? 'some-dust' : r.scene);
const seen = new Map();
for (const r of fs.readFileSync(from, 'utf8').trim().split('\n').map((l) => JSON.parse(l))) {
  const e = r.error, same = JSON.stringify([sceneOf(r), r.method, r.how, r.ok, e, r.ok && ['getConnectionStatus', 'chain', 'connect'].includes(r.method) ? r.value : null]), was = seen.get(same);
  if (was) { was.times++; was.ms[1] = Math.max(was.ms[1], r.ms); was.ms[0] = Math.min(was.ms[0], r.ms); continue; }
  seen.set(same, { scene: sceneOf(r), method: r.method, ...(r.how ? { person: r.how } : {}), times: 1, ms: [r.ms, r.ms], ...(r.ok ? { answers: r.value ?? null } : { throws: e }) });
}
const cap = (x) => ({ ...(x.isError ? { error: true } : {}), ...x.own, ...(x.cause ? { cause: cap(x.cause) } : {}) });
const shapes = [...seen.values()].map((x) => ({ ...x, ...(x.throws ? { throws: cap(x.throws) } : {}) }));
fs.writeFileSync(path.join(here, 'shapes.json'), `{\n "wallet": "Lace 2.5.3 (store build), DApp connector 4.1.0, Chromium 158 headless, local devnet, 2026-12-26",\n "shapes": [\n${shapes.map((s) => `  ${JSON.stringify(s)}`).join(',\n')}\n ]\n}\n`);
console.log(`${shapes.length} shapes`);
