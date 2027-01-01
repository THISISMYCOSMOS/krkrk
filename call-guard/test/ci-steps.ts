// Every step of `npm test`, in its order, for GitHub: it does not stop at the first red one, and says which were red in an annotation (the log of a run is not always readable from outside).
// node test/ci-steps.ts
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const steps = (JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).scripts.test as string).split(' && '), red: string[] = [];
for (const s of steps) {
  const r = spawnSync(s, { shell: true, encoding: 'utf8', maxBuffer: 1 << 28, env: { ...process.env, PATH: `node_modules/.bin:${process.env.PATH}` } }); process.stdout.write(`\n$ ${s}\n${r.stdout}${r.stderr}`);
  if (r.status !== 0) { red.push(s); const l = `${r.stdout}\n${r.stderr}`.split('\n').filter((x) => x.trim()), i = l.findIndex((x) => /^(FAIL|RED|not ok|WRONG)\b|Error|error TS/.test(x)); console.log(`::error title=${s.replace(/[,:]/g, ' ')}::${[...l.slice(Math.max(0, i), i + 6), ...l.slice(-3)].join(' | ').slice(0, 1500)}`); }
}
console.log(`::notice title=npm test::${steps.length - red.length} of ${steps.length} steps passed`); process.exitCode = red.length ? 1 : 0;
