// The mutant suites in pieces: the names of a suite's mutants come from its own --check-sites, a piece runs some of them with --only. planted = caught + survived.
// A piece whose copy without a fault does not pass has measured nothing: void, with that said (the tests themselves are run in npm-test and in criterion 13).
import { spawnSync } from 'node:child_process';
import { PKG, type Step } from './lib.ts';
export const SUITES = ['mutants', 'flow.mutants', 'portable.mutants', 'deploy.mutants', 'copies.mutants', 'more.mutants', 'inter.mutants', 'move.mutants', 'once.mutants', 'backup-first.mutants', 'gaps.mutants', 'real.mutants', 'start.backup.mutants', 'given.mutants', 'node.mutants'];
export function mutantSteps(suites: string[], each: number, smoke: boolean, only?: (id: string, suite: string) => boolean): Step[] {
  return suites.flatMap((s) => {
    const out = spawnSync(process.execPath, [`test/${s}.ts`, '--check-sites'], { cwd: PKG, encoding: 'utf8' }).stdout, all = [...out.matchAll(/^([\w.-]+): (ok|ERROR.*)$/gm)], lost = all.filter((m) => m[2] !== 'ok'); if (!all.length) throw new Error(`${s}: no list of mutants`); if (lost.length) throw new Error(`${s}: ${lost.map((m) => m[0]).join('; ')}`);
    let ids = all.map((m) => m[1]).filter((id) => !only || only(id, s)); if (smoke) ids = ids.slice(0, 2);
    return Array.from({ length: Math.ceil(ids.length / each) }, (_, i): Step => { const some = ids.slice(i * each, (i + 1) * each); return { id: `${s} ${some[0]}-${some.at(-1)}`, cmd: ['node', `test/${s}.ts`, '--ref', 'HEAD', '--jobs', '1', '--only', some.join(',')], minutes: 30, read: (o, exit) => {
      const of = [...o.matchAll(/^RESULT .*?: (\d+)\/(\d+) caught(.*)$/gm)], caught = of.reduce((a, m) => a + Number(m[1]), 0), planted = of.reduce((a, m) => a + Number(m[2]), 0);
      if (exit === 2 || !of.length) return { counts: {}, void: `the copy without a fault did not pass: ${(/^ *baseline failure (.*)$/m.exec(o)?.[1] ?? /^ERROR.*$/m.exec(o)?.[0] ?? `exit ${exit}`).slice(0, 200)}` };
      if (planted !== some.length) throw new Error(`${some.length} asked for, ${planted} planted`); const left = of.map((m) => m[3]).join(' ').trim();
      return { counts: { planted, survived: planted - caught }, ...(planted > caught || exit ? { red: left || `exit ${exit}` } : {}) }; } }; });
  });
}
