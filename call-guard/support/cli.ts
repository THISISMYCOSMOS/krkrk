// node support/cli.ts --journal <dir> [--indexer <url>] [--out file]; bin/call-guard.ts would call collectBundle for `doctor --bundle`.
import { writeFileSync } from 'node:fs';
import { collectBundle } from './bundle.ts';
const argv = process.argv.slice(2);
const flag = (n: string) => { const i = argv.indexOf(`--${n}`); const v = i >= 0 ? argv[i + 1] : undefined; return v && !v.startsWith('--') ? v : undefined; };
const dir = flag('journal'); const pw = process.env.CALL_GUARD_PASSWORD;
if (!dir || !pw) { console.error('usage: CALL_GUARD_PASSWORD=<12+ chars> node support/cli.ts --journal <dir> [--indexer <url>] [--out file]'); process.exit(2); }
try {
  const b = await collectBundle({ journalDir: dir, password: pw, indexer: flag('indexer') });
  const text = JSON.stringify(b, null, 2) + '\n';
  const out = flag('out'); if (out) writeFileSync(out, text); else process.stdout.write(text);
} catch (e) { console.error(`call-guard doctor --bundle: ${String((e as Error)?.message ?? e).slice(0, 200)}`); process.exit(1); }
