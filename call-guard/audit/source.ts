// Reads one source file into lines, with comments split from code so rules can look at either.
// Strings stay in the code view (rules need storage keys and error messages); only comments move out.
// This is a line scanner, not a parser: regex literals and nested template expressions are not tracked.

export interface SourceFile {
  rel: string;          // path relative to the scanned folder, '/'-separated
  text: string;
  lines: string[];      // raw lines
  code: string[];       // same lines with comments blanked
  comments: string[];   // comment text found on each line ('' if none)
}

export function splitComments(text: string): { code: string[]; comments: string[] } {
  const code: string[] = [];
  const comments: string[] = [];
  let c = '';
  let k = '';
  let mode: 'code' | 'line' | 'block' | 'sq' | 'dq' | 'tpl' = 'code';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const nx = text[i + 1];
    if (ch === '\n') {
      code.push(c); comments.push(k); c = ''; k = '';
      if (mode === 'line' || mode === 'sq' || mode === 'dq') mode = 'code';
      continue;
    }
    if (mode === 'code') {
      if (ch === '/' && nx === '/') { mode = 'line'; i++; continue; }
      if (ch === '/' && nx === '*') { mode = 'block'; i++; continue; }
      if (ch === "'") mode = 'sq';
      else if (ch === '"') mode = 'dq';
      else if (ch === '`') mode = 'tpl';
      c += ch;
    } else if (mode === 'line') {
      k += ch;
    } else if (mode === 'block') {
      if (ch === '*' && nx === '/') { mode = 'code'; i++; continue; }
      k += ch;
    } else {
      c += ch;
      if (ch === '\\') { if (nx !== undefined && nx !== '\n') { c += nx; i++; } continue; }
      if ((mode === 'sq' && ch === "'") || (mode === 'dq' && ch === '"') || (mode === 'tpl' && ch === '`')) mode = 'code';
    }
  }
  code.push(c); comments.push(k);
  return { code, comments };
}

export function readSource(rel: string, text: string): SourceFile {
  const lines = text.split('\n');
  const { code, comments } = splitComments(text);
  return { rel, text, lines, code, comments };
}
