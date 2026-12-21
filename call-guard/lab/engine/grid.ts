// lab grid: subjects × (baseline + scenes 1–9 × methods × variants + scenes 10–18 × variants + scenes 19–26 × their
// methods × variants) × runs. Scenes 1–9 and 19–26 run on the host of their method (block: in-process, kill: child
// process, tab: Chromium; a 19–26 scene only for the methods it lists, e.g. 21 not @block); baseline and scenes 10–18
// run in-process. Every cell gets a fresh fake chain and contract address (scenes.ts runCell). Opt-in scenes (contract.ts
// OPT_IN_SCENES, 28) run only when `scenes` names them.
import { SCENES, OPT_IN_SCENES, type LabSubject, type Method } from './contract.ts';
import { runCell, type CellRecord } from './scenes.ts';
import type { Host, LabRun } from './host.ts';

export interface GridOptions {
  subjects: LabSubject[];
  methods: Method[];
  /** Scene names to run (default all and baseline). `name` = the scene with all its variants, `name#v` = one variant, `name#` = no variant (aliases: cli.ts resolves them). */
  scenes?: string[];
  runs: number;
  lab: LabRun;
  table: Map<string, number>;
  host(method: Method, subject: LabSubject): Promise<Host>;
  onCell?(r: CellRecord): void;
}

export async function runGrid(o: GridOptions): Promise<CellRecord[]> {
  const out: CellRecord[] = [];
  const want = (n: string) => !o.scenes || o.scenes.some((x) => x === n || x.startsWith(`${n}#`));
  const wantV = (n: string, v: string) => !o.scenes || o.scenes.includes(n) || o.scenes.includes(`${n}#${v}`);
  for (const subject of o.subjects) {
    const hosts = new Map<Method, Host>();
    const host = async (m: Method) => { let h = hosts.get(m); if (!h) hosts.set(m, (h = await o.host(m, subject))); return h; };
    try {
      for (let run = 1; run <= o.runs; run++) {
        const push = (r: CellRecord) => { out.push(r); o.onCell?.(r); };
        if (want('baseline')) push(await runCell({ lab: o.lab, host: await host('block'), subject, table: o.table, spec: { scene: 'baseline', run } }));
        for (const s of [...SCENES, ...OPT_IN_SCENES.filter((x) => o.scenes && want(x.name))]) {
          if (!want(s.name)) continue;
          for (const v of s.variants ?? ['']) {
            if (!wantV(s.name, v)) continue;
            if (s.point || s.methods) { for (const m of o.methods.filter((m) => !s.methods || s.methods.includes(m))) push(await runCell({ lab: o.lab, host: await host(m), subject, table: o.table, spec: { scene: s, method: m, variant: v, run } })); }
            else push(await runCell({ lab: o.lab, host: await host('block'), subject, table: o.table, spec: { scene: s, variant: v, run } }));
          }
        }
      }
    } finally { for (const h of hosts.values()) await h.dispose().catch(() => {}); }
  }
  return out;
}
