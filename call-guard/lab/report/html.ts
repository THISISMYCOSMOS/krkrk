// lab report as ONE self-contained HTML page (no scripts, no external resources). Built only from the LabReport JSON,
// so it can hold nothing the JSON does not (L6). Every value is escaped.
import { CELL_RESULTS, type CellResult } from '../engine/contract.ts';
import type { LabReport } from './report.ts';

const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const COLOR: Record<CellResult, string> = { ok: '#1f7a3a', lost: '#b3261e', double: '#7a1fa2', stuck: '#b35c00', 'wrong-verdict': '#8c1d18', 'not-run': '#444', unverified: '#6b6b00', incomplete: '#555' };
const MEANING: Record<CellResult, string> = {
  ok: 'chain = device, no double, next call ok, verdict right',
  lost: 'the device holds fewer landed calls than the chain',
  double: 'more landed calls than the lab made',
  stuck: 'next call still fails after chain time passed TTL + margin + 30 s',
  'wrong-verdict': 'the device holds a call the chain does not, or a scene verdict is wrong',
  'not-run': 'the subject went around the lab proxy (or could not run)',
  unverified: 'the injection point was not reached (R-6: neither pass nor fail)',
  incomplete: 'a value the verdict needs was missing or unreadable (R-6: neither pass nor fail)',
};

export function renderHtml(r: LabReport): string {
  const s = r.summary;
  const vs = (sc: LabReport['scenes'][number]) => (sc.variants?.length ? ['', ...sc.variants].filter((v, i, a) => a.indexOf(v) === i).map((v) => (v ? `#${v}` : '')) : ['']);
  // scenes 1–9 and 19–26: one column per method; a scene with variants there gets one row per variant (cols = methods)
  const byMethod = (sc: LabReport['scenes'][number]) => !!(sc.point || sc.methods);
  const cols = (sc: LabReport['scenes'][number]) => (byMethod(sc) ? r.methods.map((m) => `@${m}`) : vs(sc));
  const byId = new Map<string, LabReport['cells']>();
  for (const c of r.cells) { const l = byId.get(c.id) ?? []; l.push(c); byId.set(c.id, l); }
  const cell = (id: string) => {
    const l = byId.get(id);
    if (!l?.length) return '<td class="none">—</td>';
    const counts = new Map<CellResult, number>(); for (const c of l) counts.set(c.result, (counts.get(c.result) ?? 0) + 1);
    const main = [...counts].sort((a, b) => b[1] - a[1])[0][0];
    const red = l.some((c) => c.red); const note = l.map((c) => c.note).filter(Boolean)[0] ?? '';
    const k = l[0].counts; const h = l[0].human;
    const iv = l.reduce((a, c) => a + (c.interventions ?? 0), 0);
    const person = h && (h.words.length || h.actions.length || h.after) ? `\nperson: saw ${h.words.join(', ') || '-'}; did ${h.actions.join(', ') || '-'}; after: ${h.after ?? '-'}` : '';
    const title = `${id}\nchain ${k.chain ?? '?'} / device ${k.device ?? '?'} / calls ${k.intended}${l[0].outcomes.length ? `\noutcomes: ${l[0].outcomes.join(', ')}` : ''}${l[0].verdicts.length ? `\nverdicts: ${l[0].verdicts.join(', ')}` : ''}${iv ? `\ninterventions: ${iv} in ${l.length} run(s)` : ''}${person}${l[0].inCaps ? '' : '\noutside caps: lost/stuck is a comparison result'}${note ? `\n${note}` : ''}`;
    const txt = [...counts].map(([res, n]) => (r.runs > 1 ? `${res} ${n}/${l.length}` : res)).join('<br>') + (iv ? `<br><small class="iv">interventions ${iv}${h?.after ? ` · after ${esc(h.after)}` : ''}</small>` : '');
    return `<td style="background:${COLOR[main]}" class="${red ? 'red' : ''}${l[0].inCaps ? '' : ' out'}" title="${esc(title)}">${txt}</td>`;
  };
  const tables = r.subjects.map((sub) => {
    const rows = [`<tr><td>0</td><td>baseline</td><td>no injection</td>${cell(`${sub.name}/baseline`)}</tr>`];
    for (const sc of r.scenes) {
      if (byMethod(sc) && sc.variants?.length) {
        for (const v of vs(sc)) {
          const cs = cols(sc).map((c) => cell(`${sub.name}/${sc.name}${c}${v}`));
          if (v && !cs.some((x) => !x.includes('class="none"'))) continue; // a variant this run did not include
          rows.push(`<tr><td>${sc.n}</td><td>${esc(sc.name + v)}</td><td>${v ? `variant ${esc(v.slice(1))}` : esc(sc.inject)}</td>${cs.join('')}</tr>`);
        }
        continue;
      }
      const cs = cols(sc).map((c) => cell(`${sub.name}/${sc.name}${c}`));
      rows.push(`<tr><td>${sc.n}</td><td>${esc(sc.name)}</td><td>${esc(sc.inject)}</td>${cs.join('')}</tr>`);
    }
    const x = s.subjects[sub.name];
    return `<h2>${esc(sub.name)} ${sub.asserted ? '<small>(pass statements asserted)</small>' : '<small>(comparison)</small>'}</h2>
<p>caps: ${Object.entries(sub.caps).map(([k, v]) => `${esc(k)} ${v ? 'yes' : 'no'}`).join(', ')}. ${x ? `Loses in: ${esc(x.losesIn.join(' ') || 'nowhere')}. Stuck in: ${esc(x.stuckIn.join(' ') || 'nowhere')}. Interventions: ${x.interventions} in ${x.interventionRuns} cell run(s), person actions ${x.personActions}. Red: ${x.red}.` : ''}</p>
<table><tr><th>#</th><th>scene</th><th>injection</th><th colspan="${Math.max(r.methods.length, 3)}">cells (${esc(r.methods.map((m) => '@' + m).join(' '))} / variants)</th></tr>${rows.join('\n')}</table>`;
  }).join('\n');
  const legend = CELL_RESULTS.map((k) => `<li><span class="sw" style="background:${COLOR[k]}"></span><b>${k}</b>: ${esc(MEANING[k])}</li>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>call-guard lab report</title>
<style>body{font:14px system-ui,sans-serif;margin:24px;color:#111}table{border-collapse:collapse;margin:8px 0 24px}td,th{border:1px solid #ccc;padding:4px 8px;text-align:left;vertical-align:top}
td[style]{color:#fff;font-weight:600;min-width:90px}small.iv{color:#fff;font-weight:400}td.red{outline:3px solid #000;outline-offset:-3px}td.out{opacity:.75}td.none{color:#999}.sw{display:inline-block;width:12px;height:12px;margin-right:6px;vertical-align:middle}small{font-weight:400;color:#555}</style></head><body>
<h1>call-guard lab report</h1>
<p>chain <b>${esc(r.chain)}</b> · runners ${esc(r.runners.join(', '))} · methods ${esc(r.methods.join(', '))} · runs per cell ${r.runs} · ${(r.durationMs / 1000).toFixed(1)} s · ${esc(r.createdAt)} · schema ${esc(r.schema)}</p>
<p><b>exit ${s.exitCode}</b> · cells ${s.total} · red ${s.red} · not-run ${s.notRun} · unverified ${s.unverified} · incomplete ${s.incomplete} (R-6: counted apart, neither pass nor fail) · interventions ${s.interventions}</p>
<p>Interventions (LAB3): per cell run, how many times a person had to act — a recovery that left an entry to a person (conflict, undecidable, foreign, unreadable, a failed recover(), a busy past TTL + margin + 30 s), a person action the lab took (the subject's resolve()), or a next call that stayed blocked. "after" is the counts verdict once the lab acted as the person (none: the subject has no way out). Scenes run as aliases: ${r.aliases.map((a) => `${a.n} ${esc(a.name)} = ${esc(a.target)}`).join('; ') || '-'}. Not built: ${r.skipped.map((x) => `${x.n} ${esc(x.name)} (${esc(x.why)})`).join('; ') || '-'}.</p>
${s.redCells.length ? `<p>red cells: ${s.redCells.map(esc).join(', ')}</p>` : ''}
<ul>${legend}</ul>
<p>Cell id <code>&lt;subject&gt;/&lt;scene&gt;@&lt;method&gt;[#variant]</code>. A black frame marks a red cell (asserted subject, a wrong result; lost/stuck only inside its caps). Faded cells are outside the subject's caps: their lost/stuck is a comparison result. Hover a cell for chain / device / call counts and the subject's outcome words.</p>
${tables}
</body></html>
`;
}
