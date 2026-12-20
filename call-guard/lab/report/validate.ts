// A small JSON-schema checker for the subset lab/report/schema.json uses (draft 2020-12 keywords: type, enum, const,
// required, properties, additionalProperties, patternProperties, items, $ref to #/$defs, pattern, minimum, maximum,
// minItems, maxItems, maxLength). No dependency; returns the paths that do not match.
/** root: the document $refs resolve in (when checking a part of it, e.g. schema.$defs.cell). */
export function validate(schema: any, value: unknown, root: any = schema): string[] {
  const errs: string[] = [];
  const ref = (s: any) => (s?.$ref ? s.$ref.replace(/^#\//, '').split('/').reduce((o: any, k: string) => o[k], root) : s);
  const typeOf = (v: unknown) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);
  const isType = (v: unknown, t: string) => typeOf(v) === t || (t === 'number' && typeof v === 'number');
  function walk(s0: any, v: any, p: string) {
    const s = ref(s0); if (!s) return;
    if (s.type) { const ts = Array.isArray(s.type) ? s.type : [s.type]; if (!ts.some((t: string) => isType(v, t))) { errs.push(`${p}: type ${typeOf(v)}, want ${ts.join('|')}`); return; } }
    if (s.enum && !s.enum.includes(v)) errs.push(`${p}: ${JSON.stringify(v)} not in enum`);
    if ('const' in s && s.const !== v) errs.push(`${p}: not ${JSON.stringify(s.const)}`);
    if (typeof v === 'string') { if (s.pattern && !new RegExp(s.pattern).test(v)) errs.push(`${p}: does not match ${s.pattern}`); if (s.maxLength !== undefined && v.length > s.maxLength) errs.push(`${p}: longer than ${s.maxLength}`); }
    if (typeof v === 'number') { if (s.minimum !== undefined && v < s.minimum) errs.push(`${p}: < ${s.minimum}`); if (s.maximum !== undefined && v > s.maximum) errs.push(`${p}: > ${s.maximum}`); }
    if (Array.isArray(v)) {
      if (s.minItems !== undefined && v.length < s.minItems) errs.push(`${p}: fewer than ${s.minItems} items`);
      if (s.maxItems !== undefined && v.length > s.maxItems) errs.push(`${p}: more than ${s.maxItems} items`);
      if (s.items) v.forEach((x, i) => walk(s.items, x, `${p}[${i}]`));
    }
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      for (const k of s.required ?? []) if (!(k in v)) errs.push(`${p}: missing ${k}`);
      for (const [k, x] of Object.entries(v)) {
        if (s.properties?.[k]) { walk(s.properties[k], x, `${p}.${k}`); continue; }
        const pp = Object.entries(s.patternProperties ?? {}).find(([re]) => new RegExp(re).test(k));
        if (pp) { walk(pp[1], x, `${p}.${k}`); continue; }
        if (s.additionalProperties === false) errs.push(`${p}: unexpected ${k}`);
        else if (s.additionalProperties && typeof s.additionalProperties === 'object') walk(s.additionalProperties, x, `${p}.${k}`);
      }
    }
  }
  walk(schema, value, '$');
  return errs;
}
