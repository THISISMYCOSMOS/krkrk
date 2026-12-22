// L4: the lab must not give a false green. Broken guards are built the way test/mutants.ts builds them: a TEMPORARY
// copy of src/, exact text replacements (each must be found exactly once, else ERROR, never "caught"), and the
// runtime checkDecision(...) call removed as for every mutation there. The copy's own public entry point
// (src/index.ts) is imported and driven through the same "call-guard" subject. The real src/ is never touched.
// The patch texts are copied from test/mutants.ts (same ids); a moved line shows up as ERROR here too.
import { mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PKG = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
interface Patch { file: string; from: string; to: string }
export interface LabMutant { id: string; name: string; patches: Patch[]; alt?: Patch[][] }
const G = 'src/guard.ts', D = 'src/core/decide.ts';
const NO_CHECK_DECISION: Patch = { file: G, from: '    checkDecision(e, o, d, margin);\n', to: '' };

/** Mutations of test/mutants.ts that touch a verdict the lab grid can see (L4: at least 5). */
export const LAB_MUTANTS: LabMutant[] = [
  { id: 'M1', name: 'TTL 전에 버리기 (빈 답이면 시간과 상관없이 버림)', patches: [
    { file: D, from: '  if (late) {\n    return { outcome: \'dropped\'', to: '  if (true) {\n    return { outcome: \'dropped\'' }] },
  { id: 'M3', name: '덮어쓰기 (저장 상태가 바뀌었어도 conflict 없이 저장)', patches: [
    { file: D, from: 'if (o.storedHash !== e.prevHash) return { outcome: \'conflict\'', to: 'if (false) return { outcome: \'conflict\'' }] },
  { id: 'M4', name: '답 없을 때 버리기 (체인 무응답 = dropped)', patches: [
    { file: D, from: 'if (!o.chain.ok) return { outcome: \'offline\', action: \'none\',', to: 'if (!o.chain.ok) return { outcome: \'dropped\', action: \'delete\',' }] },
  { id: 'M6', name: '다른 망 버리기 (망 비교 없앰)', patches: [
    { file: D, from: 'if (e.network && o.chain.network && e.network !== o.chain.network) {', to: 'if (false) {' }] },
  { id: 'M7', name: '저장 전 삭제 (일지 지운 뒤 저장)', patches: [
    { file: G, from: "    if (d.action === 'save') {\n      await ps(e.contractAddress).set(e.privateStateId, e.nextPrivateState);\n      invariant(stateHash(await ps(e.contractAddress).get(e.privateStateId)) === e.nextHash, 'I5', 'private state not saved, journal entry kept');\n    }\n    if (d.action !== 'none') await journal.remove(e.key, e.id);\n",
      to: "    if (d.action !== 'none') await journal.remove(e.key, e.id);\n    if (d.action === 'save') {\n      await ps(e.contractAddress).set(e.privateStateId, e.nextPrivateState);\n      invariant(stateHash(await ps(e.contractAddress).get(e.privateStateId)) === e.nextHash, 'I5', 'private state not saved, journal entry kept');\n    }\n" }],
    alt: [[{ file: G, from: "    if (d.action === 'save') {\n      const gate = await scopeHere('before saving its private state');", to: "    if (d.action === 'save') {\n      await journal.remove(e.key, e.id);\n      const gate = await scopeHere('before saving its private state');" }],
      [{ file: G, from: "    if (d.action === 'save') {\n      if (!held()) return lostHold('before saving its private state'); // I34\n", to: "    if (d.action === 'save') {\n      await journal.remove(e.key, e.id);\n      if (!held()) return lostHold('before saving its private state'); // I34\n" }]] },
  { id: 'M9', name: '전송 오류 뒤 버리기 (제출 호출이 던지면 바로 지움)', patches: [
    { file: G, from: '      if (isPreSubmit(entry)) { await journal.remove(key, entry.id)', to: '      if (true) { await journal.remove(key, entry.id)' }] },
  { id: 'X42', name: '다른 원장 시대의 빈 답·FailEntirely로 삭제', patches: [
    { file: D, from: '  if (late && cross) return crossEra(', to: '  if (false) return crossEra(' },
    { file: D, from: '      if (cross && late) return crossEra(', to: '      if (false) return crossEra(' },
    { file: D, from: '      if (late && !cross) return', to: '      if (late) return' }] },
];

function applySet(dir: string, patches: Patch[]): string | undefined {
  const orig = new Map<string, string>();
  for (const p of [NO_CHECK_DECISION, ...patches]) {
    const f = path.join(dir, p.file);
    if (!orig.has(p.file)) orig.set(p.file, readFileSync(f, 'utf8'));
    const cur = readFileSync(f, 'utf8'); const n = cur.split(p.from).length - 1;
    if (n !== 1) { for (const [k, s] of orig) writeFileSync(path.join(dir, k), s); return `patch site found ${n} times in ${p.file}: ${JSON.stringify(p.from.slice(0, 60))}`; }
    writeFileSync(f, cur.replace(p.from, () => p.to));
  }
  return undefined;
}

/** A copy of src/ with the mutation applied (or none: the control, checkDecision call removed only), imported through its own index.ts. */
export async function loadGuardCopy(m?: LabMutant): Promise<{ mod?: any; dir: string; variant?: number; error?: string; dispose(): void }> {
  const dir = mkdtempSync(path.join(tmpdir(), `cg-lab-${m?.id ?? 'control'}-`));
  cpSync(path.join(PKG, 'src'), path.join(dir, 'src'), { recursive: true });
  const dispose = () => rmSync(dir, { recursive: true, force: true });
  if (m) {
    const sets = [m.patches, ...(m.alt ?? [])]; let error: string | undefined; let variant: number | undefined;
    for (let i = 0; i < sets.length; i++) { const e = applySet(dir, sets[i]); if (!e) { variant = i; error = undefined; break; } error ??= e; }
    if (variant === undefined) return { dir, error, dispose };
    return { mod: await import(pathToFileURL(path.join(dir, 'src', 'index.ts')).href), dir, variant, dispose };
  }
  // the control: the same copy with only the runtime checkDecision call removed, so a red cell of a mutant comes from
  // its mutation, not from that check being off
  const error = applySet(dir, []);
  if (error) return { dir, error, dispose };
  return { mod: await import(pathToFileURL(path.join(dir, 'src', 'index.ts')).href), dir, dispose };
}
