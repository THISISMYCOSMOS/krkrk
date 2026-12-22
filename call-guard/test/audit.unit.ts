// call-guard audit (FINAL-PLAN ⑥): every rule fires on a small positive case and stays quiet on its near-miss,
// skipped files are counted, "필요 없음" points to WHEN-NOT, wording is "확인할 곳" (never a vulnerability verdict),
// and the audit code makes no network call.
// node test/audit.unit.ts
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { audit } from '../audit/scan.ts';
import { main } from '../audit/cli.ts';
import { RULES, packageRoot, stripStrings } from '../audit/rules.ts';
import { splitComments } from '../audit/source.ts';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let n = 0;
const ok = (name: string, fn: () => void | Promise<void>) => Promise.resolve(fn()).then(() => { n++; console.log(`ok ${name}`); });

function project(files: Record<string, string>): string {
  const d = mkdtempSync(path.join(tmpdir(), 'cg-audit-'));
  for (const [rel, text] of Object.entries(files)) { mkdirSync(path.dirname(path.join(d, rel)), { recursive: true }); writeFileSync(path.join(d, rel), text); }
  return d;
}
const places = (d: string, rule?: string) => audit(d).findings.filter((f) => !f.info && (!rule || f.rule === rule));

const PROVIDER_LS = `import type { PrivateStateProvider } from '@midnight-ntwrk/midnight-js-types';
class LsProvider implements PrivateStateProvider<any> {
  set(key: string, v: any) { localStorage.setItem('ps:' + key, JSON.stringify(v)); return Promise.resolve(); }
  get(key: string) { return Promise.resolve(localStorage.getItem('ps:' + key)); }
  setSigningKey(key: string, k: any) { localStorage.setItem('sk:' + key, k); return Promise.resolve(); }
  clear() { localStorage.clear(); return Promise.resolve(); }
}
`;

await ok('splitComments keeps strings, moves comments', () => {
  const { code, comments } = splitComments(`const a = "// not a comment"; // real\n/* b\n c */ x('/*')`);
  assert.equal(code[0].trim(), 'const a = "// not a comment";');
  assert.equal(comments[0].trim(), 'real');
  assert.equal(comments[1].trim(), 'b');
  assert.match(code[2], /x\('\/\*'\)/);
});

await ok('A-inmemory / A-own-inmemory: call site and Map-backed provider; import line and comment are not reported', () => {
  const d = project({
    'ui/manager.ts': `import { inMemoryPrivateStateProvider } from './mem';\n// inMemoryPrivateStateProvider in a comment\nexport const p = { privateStateProvider: inMemoryPrivateStateProvider() };\n`,
    'ui/mem.ts': `export const mem = () => {\n  const states = new Map();\n  const keys = new Map();\n  return { get: async (k: string) => states.get(k), set: async (k: string, v: any) => { states.set(k, v); }, setSigningKey: async (k: string, s: any) => { keys.set(k, s); } };\n};\n`,
  });
  const hits = places(d, 'A-inmemory').map((f) => `${f.file}:${f.line}`);
  assert.deepEqual(hits, ['ui/manager.ts:3']);
  // the Map-backed hand-written provider is now A-own-inmemory (C32 M5-4)
  assert.deepEqual(places(d, 'A-own-inmemory').map((f) => `${f.file}:${f.line}`), ['ui/mem.ts:2']);
});

await ok('A-localstorage-secret: secret-ish key, localStorage provider, clear(); non-secret goes to H', () => {
  const d = project({
    'web/secrets.ts': `export const save = (s: string) => localStorage.setItem('bidder', s);\n`,
    'web/bid.ts': `const SECRET_KEY = 'x';\nexport const load = () => localStorage.getItem(SECRET_KEY);\n`,
    'web/provider.ts': PROVIDER_LS,
    'web/theme.ts': `export const t = (v: string) => localStorage.setItem('theme', v);\n`,
  });
  const a = places(d, 'A-localstorage-secret').map((f) => `${f.file}:${f.line}`);
  assert.deepEqual(a, ['web/bid.ts:2', 'web/provider.ts:3', 'web/provider.ts:4', 'web/provider.ts:5', 'web/provider.ts:6', 'web/secrets.ts:1']);
  assert.ok(audit(d).findings.some((f) => f.rule === 'A-localstorage-secret' && f.line === 6 && /clear/.test(f.message)));
  assert.deepEqual(places(d, 'H-localstorage-state').map((f) => f.file), ['web/theme.ts']);
});

await ok('A-todo: TODO about private state only', () => {
  const d = project({ 'a.ts': `// TODO: store private state per contract\n// TODO: rename button\nexport {};\n` });
  assert.deepEqual(places(d, 'A-todo').map((f) => f.line), [1]);
});

await ok("B-export-not-implemented: 'not implemented' throw; other throw messages are not reported", () => {
  const d = project({
    'p.ts': `export const p = {\n  async exportPrivateStates() {\n    throw new Error('Not implemented.');\n  },\n  importPrivateStates: async () => { throw new Error('not in test shim'); },\n};\n`,
  });
  assert.deepEqual(places(d, 'B-export-not-implemented').map((f) => f.line), [2]);
});

await ok('B-own-backup: export written in an app provider, and a downloaded credential file', () => {
  const d = project({
    'mem.ts': `const states = new Map();\nexport const p = {\n  get: async (k: string) => states.get(k),\n  set: async (k: string, v: any) => { states.set(k, v); },\n  setSigningKey: async () => {},\n  exportPrivateStates(options?: any) {\n    return Promise.resolve({ format: 'x', encryptedPayload: '', salt: '' });\n  },\n};\n`,
    'App.tsx': `// backup screen\nconst save = (secretKey: string) => download('my-credential.txt', secretKey);\nexport default save;\n`,
    'Report.tsx': `export const csv = (rows: string) => new Blob([rows]);\n`,
  });
  assert.deepEqual(places(d, 'B-own-backup').map((f) => `${f.file}:${f.line}`), ['App.tsx:2', 'mem.ts:6']);
});

await ok('B-provider-no-export: provider class without exportPrivateStates', () => {
  const d = project({ 'p.ts': PROVIDER_LS });
  assert.deepEqual(places(d, 'B-provider-no-export').map((f) => f.line), [2]);
  const withExport = project({ 'p.ts': PROVIDER_LS.replace('clear()', 'exportPrivateStates() { return Promise.resolve({} as any); }\n  clear()') });
  assert.equal(places(withExport, 'B-provider-no-export').length, 0);
});

await ok('C-call-no-journal: only with privateStateId in the folder and no call-guard / reconcile', () => {
  const call = `export const go = (p: any, c: any) => submitCallTx(p, { compiledContract: c, contractAddress: 'a', privateStateId: 'ps', circuitId: 'vote' });\nexport const go2 = (d: any) => d.callTx.vote(1);\n`;
  const w = `export const witnesses = { local: ({ privateState }: any) => [{ ...privateState, n: 1 }, 1] };\n`;
  assert.deepEqual(places(project({ 'a.ts': call, 'w.ts': w }), 'C-call-no-journal').map((f) => f.line), [1, 2]);
  assert.equal(places(project({ 'a.ts': call.replace(/privateStateId: 'ps', /, ''), 'w.ts': w }), 'C-call-no-journal').length, 0, 'no private state: no place');
  assert.equal(places(project({ 'a.ts': call, 'w.ts': w, 'b.ts': `import { createGuard } from '@proof-kit/call-guard';\n` }), 'C-call-no-journal').length, 0, 'call-guard in use');
  assert.equal(places(project({ 'a.ts': call, 'w.ts': `export const witnesses = {};\n` }), 'C-call-no-journal').length, 0, 'no witness sees private state (C3b, private-party)');
});

await ok('D-own-retry: retry function, rxjs retry, attempt loop; onRetry prop is not', () => {
  const d = project({
    'r.ts': `export async function retryWithBackoff(fn: () => Promise<void>) {}\nconst x$ = src.pipe(retry({ delay: 500 }));\nfor (let attempt = 0; attempt < 3; attempt++) {}\nexport const C = ({ onRetry }: any) => onRetry();\n`,
  });
  assert.deepEqual(places(d, 'D-own-retry').map((f) => f.line), [1, 2, 3]);
});

await ok('H-no-tab-lock: browser provider without locks is a place; with navigator.locks only a note; type annotation is not', () => {
  const ui = `interface P { privateStateProvider: PrivateStateProvider<string, any>; }\nexport const providers = { privateStateProvider: idb('x'), origin: window.location.origin };\n`;
  assert.deepEqual(places(project({ 'ui.ts': ui }), 'H-no-tab-lock').map((f) => f.line), [2]);
  const withLock = audit(project({ 'ui.ts': ui, 'lock.ts': `export const l = (f: any) => navigator.locks.request('ps', f);\n` }));
  assert.equal(withLock.findings.filter((f) => f.rule === 'H-no-tab-lock' && !f.info).length, 0);
  assert.ok(withLock.findings.some((f) => f.rule === 'H-no-tab-lock' && f.info));
  assert.equal(places(project({ 'cli.ts': `export const providers = { privateStateProvider: level({}) };\n` }), 'H-no-tab-lock').length, 0, 'not browser code');
});

await ok('H-no-state-dead-end and H-offchain-index', () => {
  const d = project({
    'g.ts': `const s = await providers.privateStateProvider.get(key);\nif (s === null) {\n  throw new Error('No private state found');\n}\n`,
    'g2.ts': `let s = await providers.privateStateProvider.get(key);\nif (!s) s = fresh();\n`,
    'M.tsx': `import { getFirestore } from 'firebase/firestore';\n`,
  });
  assert.deepEqual(places(d, 'H-no-state-dead-end').map((f) => f.file), ['g.ts']);
  assert.deepEqual(places(d, 'H-offchain-index').map((f) => f.file), ['M.tsx']);
});

// ---- C32 (FABLE-MIDNIGHT-QUEUE M5) ----
const WITNESS = `export const witnesses = { localSk: ({ privateState }: WitnessContext<L, PS>) => [privateState, privateState.sk] };\n`;

await ok('A-join-overwrite: initialPrivateState with no look at the store; quiet after get(), joinOnce, fresh id, or with no witness state', () => {
  const join = `export async function join(providers: P, addr: string) {\n  return findDeployedContract(providers, {\n    contractAddress: addr,\n    privateStateId: 'ps',\n    initialPrivateState: fresh(),\n  });\n}\n`;
  const checked = `export async function join(providers: P, addr: string) {\n  const stored = await providers.privateStateProvider.forContract(addr).get('ps');\n  if (stored !== null) return findDeployedContract(providers, { contractAddress: addr, privateStateId: 'ps' });\n  return findDeployedContract(providers, {\n    contractAddress: addr,\n    privateStateId: 'ps',\n    initialPrivateState: fresh(),\n  });\n}\n`;
  const freshId = `export async function join(providers: P, addr: string) {\n  const privateStateId = generatePrivateStateId();\n  await findDeployedContract(providers, {\n    contractAddress: addr,\n    privateStateId,\n    initialPrivateState: fresh(),\n  });\n}\n`;
  const noInit = `export const j = (providers: P, addr: string) => findDeployedContract(providers, {\n  contractAddress: addr,\n  privateStateId: 'ps',\n});\n`;
  const once = `export const j = (providers: P, addr: string) => joinOnce(providers, () => findDeployedContract(providers, {\n  contractAddress: addr,\n  initialPrivateState: fresh(),\n}));\n`;
  const d = project({ 'w.ts': WITNESS, 'join.ts': join, 'checked.ts': checked, 'fresh-id.ts': freshId, 'no-init.ts': noInit, 'once.ts': once, 'imp.ts': `import { findDeployedContract } from '@midnightntwrk/midnight-js-contracts';\n` });
  assert.deepEqual(places(d, 'A-join-overwrite').map((f) => `${f.file}:${f.line}`), ['join.ts:2']);
  assert.equal(places(project({ 'join.ts': join, 'w.ts': `export const witnesses = {};\n` }), 'A-join-overwrite').length, 0, 'no witness reads private state: nothing to lose');
});

// ---- N1 (FINDINGS 2026-12-22 H1–H4): a missing stored state silently replaced by a new one ----
await ok('A-silent-fresh: store read then ?? / if-missing / ternary / present-branch makes a new state; near misses stay quiet', () => {
  const pos: Record<string, string> = {
    // H1 form: return the stored state or a new one with a new random secret
    'p1.ts': `export async function ps(providers: P) {\n  const existingPrivateState = await providers.privateStateProvider.get(KEY);\n  return existingPrivateState ?? createAppPrivateState(utils.randomBytes(32));\n}\n`,
    // H3 form: the fallback object literal draws randomness over several lines
    'p2.ts': `const existing = await this.providers.privateStateProvider.get(id);\nconst ps =\n  existing ??\n  ({\n    localSecretKey: randomBytes(32),\n    round: 0n,\n  } as PS);\n`,
    // H4 form: the fallback is the initialPrivateState given to findDeployedContract
    'p3.ts': `const existing = await providers.privateStateProvider.get(ID);\nreturn findDeployedContract(providers, {\n  contractAddress: addr,\n  privateStateId: ID,\n  initialPrivateState: existing ?? createAppPrivateState(randomBytes32()),\n});\n`,
    // H2 form: if missing, assign a new state (and store it)
    'p4.ts': `let state = await privateStateProvider.get('initial');\nif (state === null) {\n  state = this.createPrivateState(utils.randomBytes(32));\n  await privateStateProvider.set('initial', state);\n}\n`,
    'p5.ts': `const s = (await providers.privateStateProvider.get(k)) ?? fresh();\n`,
    // the reversed RULES.md exclusion: if a state is stored join plainly, else join with a new one
    'p6.ts': `export async function join(providers: P, addr: string) {\n  const stored = await providers.privateStateProvider.forContract(addr).get('ps');\n  if (stored !== null) return findDeployedContract(providers, { contractAddress: addr, privateStateId: 'ps' });\n  return findDeployedContract(providers, {\n    contractAddress: addr,\n    privateStateId: 'ps',\n    initialPrivateState: fresh(),\n  });\n}\n`,
    'p7.ts': `const s = await providers.privateStateProvider.get(k);\nconst ps = s ? s : newSecretState();\n`,
    'p8.ts': `const s = await vault.get(addr, 'ps');\nconst ps = s ?? newSecretState();\n`,
    'p9.ts': `let s = await providers.privateStateProvider.get(k);\nif (!s) return makeInitialState(crypto.getRandomValues(new Uint8Array(32)));\n`,
    'p11.ts': `let s = await providers.privateStateProvider.get(k);\nif (!s) {\n  if (strict) throw new Error('no state');\n  return fresh();\n}\n`,
    'p12.ts': `const s = await providers.privateStateProvider.get(k);\nif (s !== null) return findDeployedContract(providers, { contractAddress: a, privateStateId: 'ps' });\nif (!ready) throw new Error('not ready');\nreturn findDeployedContract(providers, {\n  contractAddress: a,\n  privateStateId: 'ps',\n  initialPrivateState: fresh(),\n});\n`,
    'p10.ts': `const stored = await providers.privateStateProvider.get('ps');\nif (stored) {\n  return findDeployedContract(providers, { contractAddress: a, privateStateId: 'ps' });\n}\nreturn findDeployedContract(providers, {\n  contractAddress: a,\n  privateStateId: 'ps',\n  initialPrivateState: createAppPrivateState(randomBytes(32)),\n});\n`,
  };
  const quiet: Record<string, string> = {
    'q1.ts': `const s = await providers.privateStateProvider.get(k);\nconst ps = s ?? missing('no state');\nif (s === null) throw new Error('No private state found');\n`,
    'q2.ts': `const hit = sessions.get(id) ?? createSessionKey(randomBytes(16));\nconst w = walletProviders.get(name) ?? createDefaultKey();\n`,
    'q3.ts': `const s = await providers.privateStateProvider.get(k);\nreturn s ?? null;\n`,
    'q4.ts': `export const d = (providers: P) => deployContract(providers, { privateStateId: 'ps', initialPrivateState: createAppPrivateState(randomBytes(32)) });\n`,
    'q5.ts': `const s = await providers.privateStateProvider.get(k);\nif (s !== null) return findDeployedContract(providers, { contractAddress: a, privateStateId: 'ps' });\nreturn deployContract(providers, {\n  privateStateId: 'ps',\n  initialPrivateState: fresh(),\n});\n`,
    'q6.ts': `const s = await providers.privateStateProvider.get(k);\nreturn s ?? createAppPrivateState(deriveSecret(wallet.seed));\n`,
    'q7.ts': `const s = await vault.open(addr, 'ps');\nawait vault.create(addr, 'ps', newSecretState());\n`,
    'q8.ts': `// const s = await providers.privateStateProvider.get(k); s ?? createX(randomBytes(32))\nlog('existing ?? createAppPrivateState(randomBytes(32))');\n`,
    'q9.ts': `let s = await providers.privateStateProvider.get(k);\nif (!s) return null;\nif (!s) { s = await importBackup(file); }\nconst t = other ?? createKey(randomBytes(32));\n`,
    'q11.ts': `export async function join(providers: P, a: string) {\n  const s = await providers.privateStateProvider.get(k);\n  if (s !== null) return findDeployedContract(providers, { contractAddress: a, privateStateId: 'ps' });\n  throw new Error('no state here: import a backup');\n}\nexport const first = (providers: P, b: string) => findDeployedContract(providers, {\n  contractAddress: b,\n  privateStateId: 'ps',\n  initialPrivateState: fresh(),\n});\n`,
    'q12.ts': `export async function find(providers: P, a: string) {\n  const s = await providers.privateStateProvider.get(k);\n  if (s !== null) return findDeployedContract(providers, { contractAddress: a, privateStateId: 'ps' });\n  return null;\n}\nexport const first = (providers: P, b: string) => findDeployedContract(providers, {\n  contractAddress: b,\n  privateStateId: 'ps',\n  initialPrivateState: fresh(),\n});\n`,
    'q10.ts': `const s = await providers.privateStateProvider.get(k);\nconst label = s ? 'joined' : 'new';\nif (s) {\n  render(s);\n}\nconst other = createKey(randomBytes(32));\n`,
    'test/p1.test.ts': pos['p1.ts'],
  };
  const d = project({ 'w.ts': WITNESS, ...pos, ...quiet });
  const got = places(d, 'A-silent-fresh').map((f) => `${f.file}:${f.line}`).sort();
  assert.deepEqual(got, ['p1.ts:3', 'p10.ts:8', 'p11.ts:4', 'p12.ts:7', 'p2.ts:3', 'p3.ts:5', 'p4.ts:3', 'p5.ts:1', 'p6.ts:7', 'p7.ts:2', 'p8.ts:2', 'p9.ts:2']);
  const [f] = places(d, 'A-silent-fresh');
  assert.equal(f.category, 'A');
  assert.match(f.message, /오류 없이 새 상태/);
  assert.match(f.message, /open\(\) \/ create\(\)/);
  // the gate is "something reads the stored state" (witness or app code), not A-join-overwrite's witness-only gate: an app
  // can keep its secret in private state and pass it to circuits as an argument (outside run, test/logs/audit-n1-outside.txt)
  const argSecret = `export async function join(providers: P, address: string, initial: () => PS = newPrivateState) {\n  const stored = await providers.privateStateProvider.forContract(address).get(ID);\n  if (stored !== null) {\n    return findDeployedContract(providers, {\n      compiledContract: C,\n      contractAddress: address,\n      privateStateId: ID,\n    });\n  }\n  return findDeployedContract(providers, {\n    compiledContract: C,\n    contractAddress: address,\n    privateStateId: ID,\n    initialPrivateState: initialPrivateState(),\n  });\n}\n`;
  const panel = `export const rsvp = (c: C, ps: PS) => c.callTx.rsvp(ps.secret);\n`;
  assert.deepEqual(places(project({ 'w.ts': `export const witnesses = {};\n`, 'api.ts': argSecret, 'panel.tsx': panel }), 'A-silent-fresh').map((f) => `${f.file}:${f.line}`), ['api.ts:14'], 'no witness, secret passed as a circuit argument; fresh value 12 lines after the if, past the present block');
  const emptyMaker = `export const createInitialPrivateState = (): S => ({});\n`;
  assert.equal(places(project({ 'w.ts': WITNESS, 'contract.ts': emptyMaker, 'api.ts': argSecret.replace('initialPrivateState()', 'createInitialPrivateState()') }), 'A-silent-fresh').length, 0, 'a new state that holds nothing loses nothing');
  assert.equal(places(project({ 'w.ts': `export const witnesses = {};\n`, 'g.ts': `const s = await providers.get(k);\nreturn s ?? createAppPrivateState(randomBytes(32));\n` }), 'A-silent-fresh').length, 0, 'nothing in the folder reads the stored state: nothing to lose');
  assert.equal(places(project({ 'w.ts': WITNESS, 'p3.ts': pos['p3.ts'] }), 'A-join-overwrite').length, 0, 'H4 form: get() first, so A-join-overwrite stays quiet and A-silent-fresh is the one that sees it');
});

// Source: ACCEPTANCE-RC3 leftovers (review 2026-12-22, audit corpus): shapes the first version missed, and its two false positives.
await ok('A-silent-fresh: then / catch / set-in-if / inline-if / flag / isNil / late assignment / vault.update; quiet when the person is asked or the store is another provider', () => {
  const NEW = 'createPrivateState(randomBytes(32))', GET = 'p.privateStateProvider.get(id)';
  const pos: Record<string, [string, number]> = {
    'a.ts': [`export const j = (p: P) =>\n  ${GET}.then((s: PS | null) => s ?? ${NEW});\n`, 2],
    'b.ts': [`const state = await ${GET}\n  .then((s) => s ?? ${NEW});\n`, 1],
    'c.ts': [`let s;\ntry { s = await vault.open(addr, id); } catch { s = ${NEW}; }\n`, 2],
    'd.ts': [`export const j = (a: A) => appVault.open(a, id).catch(() => ${NEW});\n`, 1],
    'e.ts': [`try {\n  return await vault.open(addr, id);\n} catch (e) {\n  if (e.code !== MISSING) throw e;\n  return await vault.create(addr, id, ${NEW});\n}\n`, 5],
    'f.ts': [`await vault.update(addr, id, (cur) => cur ?? ${NEW});\n`, 1],
    'g.ts': [`const s = await ${GET};\nconst isNew = s == null;\nif (isNew) {\n  await p.privateStateProvider.set(id, ${NEW});\n}\n`, 4],
    'h.ts': [`const s = await ${GET};\nif (!s) {\n  log('first time');\n  const x = 1;\n  await p.privateStateProvider.set(id, ${NEW});\n}\n`, 5],
    'i.ts': [`if (!(await ${GET})) {\n  await p.privateStateProvider.set(id, ${NEW});\n}\n`, 2],
    'k.ts': [`let s: PS | null;\ns = await ${GET};\ns ??= ${NEW};\n`, 3],
    'l.ts': [`const s = await ${GET};\nif (_.isNil(s)) return ${NEW};\n`, 2],
  };
  const quiet: Record<string, string> = {
    'q1.ts': `const s = await ${GET};\nif (!s) {\n  if (!(await confirmNewParticipant())) throw new Error('bring your backup');\n  return ${NEW};\n}\n`,
    'q2.ts': `const s = await ${GET};\nif (!s) {\n  await askPerson('new here?');\n  await p.privateStateProvider.set(id, ${NEW});\n}\n`,
    'q3.ts': `const s = await providers.cacheProvider.get('session');\nreturn s ?? randomUUID();\n`,
    'q4.ts': `try { return await vault.open(addr, id); }\ncatch (e) { if (e.code !== MISSING) throw e; }\nif (!(await askPerson('new?'))) throw new Error('bring your backup');\nreturn vault.create(addr, id, ${NEW});\n`,
    'q5.ts': `const s = await ${GET};\nif (s) throw new Error('already registered');\nconst first = ${NEW};\nawait p.privateStateProvider.set(id, first);\n`,
    'q6.ts': `await vault.update(addr, id, (cur) => ({ ...cur, n: cur.n + 1 }));\nconst r = await ${GET}.then((s) => s ?? null);\n`,
    'q7.ts': `const db = await vault.open(addr, id);\nrender(db);\ntry { other(); } catch { key = ${NEW}; }\n`,
  };
  const d = project({ 'w.ts': WITNESS, ...Object.fromEntries(Object.entries(pos).map(([k, [t]]) => [k, t])), ...quiet });
  assert.deepEqual(places(d, 'A-silent-fresh').map((f) => `${f.file}:${f.line}`).sort(), Object.entries(pos).map(([k, [, n]]) => `${k}:${n}`).sort());
});

await ok('C-call-no-journal: quiet only when every witness hands the private state back unchanged', () => {
  const api = `const o = { privateStateId: 'ps' };\nawait deployed.callTx.post(1n);\n`;
  const hits = (w: string) => places(project({ 'api.ts': api, 'w.ts': w }), 'C-call-no-journal').length;
  const ro = `localSk: ({ privateState }: WitnessContext<L, PS>): [PS, Uint8Array] => [privateState, privateState.sk]`;
  assert.equal(hits(`export const witnesses = { ${ro}, };\n`), 0, 'read-only witness: no new state to lose');
  assert.equal(hits(`export const w = {\n  a(ctx: WitnessContext<L, PS>): [PS, bigint] {\n    return [ctx.privateState, 1n];\n  },\n};\n`), 0);
  assert.equal(hits(`export const w = { ${ro},\n  roll: ({ privateState }: WitnessContext<L, PS>) => [{ ...privateState, n: 1n }, 1n] };\n`), 1, 'one witness changes it');
  assert.equal(hits(`export const w = { roll: ({ privateState }: WitnessContext<L, PS>) => { privateState.n += 1n; return [privateState, 1n]; } };\n`), 1, 'changed in place');
  assert.equal(hits(`export const w = { roll: ({ privateState }: WitnessContext<L, PS>) => { privateState.used.push(1); return [privateState, 1n]; } };\n`), 1, 'changed in place by a method');
  assert.equal(hits(`export const w = { ${ro},\n  roll: (ctx: WitnessContext<L, PS>) => step(ctx) };\n`), 1, 'cannot see what it returns');
  assert.equal(hits(`export const w = { ${ro},\n  roll: ({ privateState }: WitnessContext<L, PS>) => { if (x) return [next(privateState), 0n]; return [privateState, 1n]; } };\n`), 1, 'one return changes it');
});

await ok('C-deploy-no-unload-guard: browser deploy without beforeunload; quiet with a warning, in a CLI package, or a split deploy', () => {
  const api = `import { deployContract } from '@midnightntwrk/midnight-js-contracts';\nexport const deploy = (p: P) => deployContract(p, { compiledContract: C, privateStateId: 'ps', initialPrivateState: s });\n`;
  const d = project({ 'ui/src/api.ts': api, 'ui/src/App.tsx': `export const App = () => null;\n`, 'cli/src/api.ts': api });
  assert.deepEqual(places(d, 'C-deploy-no-unload-guard').map((f) => `${f.file}:${f.line}`), ['ui/src/api.ts:2'], 'browser package only; import line skipped');
  const warned = project({ 'ui/src/api.ts': api, 'ui/src/App.tsx': `window.addEventListener('beforeunload', (e) => e.preventDefault());\n` });
  assert.equal(places(warned, 'C-deploy-no-unload-guard').length, 0);
  const split = project({ 'ui/src/api.ts': api + `export const d2 = () => submitDeployTx(p, o);\n`, 'ui/src/App.tsx': `export const App = () => null;\n` });
  assert.equal(places(split, 'C-deploy-no-unload-guard').length, 0);
  assert.equal(packageRoot('packages/web/src/x.ts'), 'packages/web');
  assert.equal(packageRoot('App.tsx'), '');
});

await ok('C-scoped-call: scoped transaction call or bind, even with call-guard; type, string and import are not', () => {
  const d = project({
    'a.ts': `import { callTx } from '@proof-kit/call-guard';\nawait withContractScopedTransaction(providers, async (ctx) => {});\n`,
    'b.mts': `interface C { withContractScopedTransaction?(p: unknown): Promise<unknown>; }\nconst s = contracts?.withContractScopedTransaction?.bind(contracts);\nthrow new Error('withContractScopedTransaction( not found');\n`,
    'c.ts': `import { withLedger9ContractScopedTransaction } from '@midnightntwrk/midnight-js-contracts';\nawait withLedger9ContractScopedTransaction<C>(p, fn);\n`,
  });
  assert.deepEqual(places(d, 'C-scoped-call').map((f) => `${f.file}:${f.line}`), ['a.ts:2', 'b.mts:2', 'c.ts:2']);
  assert.equal(stripStrings(`f('a(b)', "x") + \`y\``), `f('    ', " ") + \` \``);
});

await ok('A-own-inmemory: hand-written Map provider; quiet when the file persists (localStorage/IndexedDB/level)', () => {
  const mem = `export const mem = () => {\n  const states = new Map();\n  return { get: async (k: string) => states.get(k), set: async (k: string, v: any) => { states.set(k, v); }, setSigningKey: async () => {} };\n};\n`;
  assert.deepEqual(places(project({ 'mem.ts': mem }), 'A-own-inmemory').map((f) => f.line), [2]);
  assert.equal(places(project({ 'mem.ts': mem.replace('return {', 'const db = indexedDB.open("x");\n  return {') }), 'A-own-inmemory').length, 0);
  assert.equal(places(project({ 'cache.ts': `const cache = new Map();\nexport const get = (k: string) => cache.get(k);\n` }), 'A-own-inmemory').length, 0, 'not a provider');
});

await ok("B-export-not-implemented advice names the official export or vault (C32)", () => {
  const d = project({ 'p.ts': `export const p = {\n  exportPrivateStates: async () => { throw new Error('Not implemented'); },\n};\n` });
  const [f] = places(d, 'B-export-not-implemented');
  assert.match(f.message, /공식 내보내기.*vault/);
});

// ---- C3b tuning (after the untuned record in test/logs/audit-outside-midnight-examples.txt) ----
await ok('C3b: A-inmemory ignores the name inside a string; H-no-state-dead-end sees a PrivateState/Secret wrapper', () => {
  const d = project({
    'm.ts': 'const e = (m: string) => new Error(`inMemoryPrivateStateProvider does not support ${m}`);\nexport const p = inMemoryPrivateStateProvider();\n',
    'g.ts': `const base = await readPrivateState(providers, addr);\nif (!base) throw new Error('No private state for this table');\n`,
    'g2.ts': `const sk = await readHouseSecret(p, a);\nif (!sk) {\n  throw new Error('no house key');\n}\n`,
    'g3.ts': `const base = await readPrivateState(providers, addr);\nif (!base) return fresh();\n`,
  });
  assert.deepEqual(places(d, 'A-inmemory').map((f) => `${f.file}:${f.line}`), ['m.ts:2']);
  assert.deepEqual(places(d, 'H-no-state-dead-end').map((f) => `${f.file}:${f.line}`), ['g.ts:1', 'g2.ts:1']);
});

await ok('B-no-backup-path: Level store and no exportPrivateStates call; quiet with a call or with no witness state', () => {
  const lvl = `import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';\nexport const p = levelPrivateStateProvider({ midnightDbName: 'x', privateStoragePasswordProvider: () => pw });\n`;
  const w = `export const witnesses = { local: ({ privateState }: any) => [privateState, 1] };\n`;
  assert.deepEqual(places(project({ 'p.ts': lvl, 'w.ts': w }), 'B-no-backup-path').map((f) => `${f.file}:${f.line}`), ['p.ts:2']);
  assert.equal(places(project({ 'p.ts': lvl, 'w.ts': w, 'b.ts': `export const backup = () => provider.exportPrivateStates({ password });\n` }), 'B-no-backup-path').length, 0);
  assert.equal(places(project({ 'p.ts': lvl, 'w.ts': `export const witnesses = {};\n` }), 'B-no-backup-path').length, 0);
});

await ok('skips node_modules / managed / tests, counts unreadable, large and binary files', () => {
  const d = project({
    'src/a.ts': `export {};\n`, 'src/bad.ts': `export {};\n`, 'src/bin.js': 'a\u0000b',
    'node_modules/x/index.ts': `inMemoryPrivateStateProvider();\n`, 'contract/managed/c/index.js': `inMemoryPrivateStateProvider();\n`,
    'src/a.test.ts': `inMemoryPrivateStateProvider();\n`, 'src/big.ts': 'x'.repeat(1_000_001),
  });
  const r = audit(d, { readFile: (abs) => { if (abs.endsWith('bad.ts')) { const e = new Error('denied') as NodeJS.ErrnoException; e.code = 'EACCES'; throw e; } return readFileSync(abs); } });
  assert.equal(r.filesScanned, 1);
  assert.deepEqual(r.skipped.map((s) => s.file).sort(), ['src/bad.ts', 'src/big.ts', 'src/bin.js']);
  assert.match(r.skipped.find((s) => s.file === 'src/bad.ts')!.reason, /EACCES/);
  assert.equal(r.findings.length, 0);
  assert.equal(audit(d, { includeTests: true }).findings.filter((f) => f.rule === 'A-inmemory').length, 1, '--include-tests adds src/a.test.ts');
});

await ok('"필요 없음" with WHEN-NOT on a folder with no private state; not on one with privateStateId', async () => {
  const out: string[] = [];
  assert.equal(await main(['audit', path.join(ROOT, 'audit/fixtures/no-private-state')], (s) => out.push(s), () => {}), 0);
  assert.match(out.join('\n'), /필요 없음/);
  assert.match(out.join('\n'), /docs\/WHEN-NOT\.md/);
  assert.match(out.join('\n'), /건너뛴 파일 0개/);
  const d = project({ 'a.ts': `submitCallTx(p, { privateStateId: 'x' });\n` });
  const out2: string[] = [];
  await main([d], (s) => out2.push(s));
  assert.doesNotMatch(out2.join('\n'), /필요 없음/);
});

await ok('main: usage errors exit 2, --json parses, --help exits 0', async () => {
  const err: string[] = [];
  assert.equal(await main(['audit'], () => {}, (s) => err.push(s)), 2);
  assert.equal(await main(['audit', '/no/such/folder-cg'], () => {}, (s) => err.push(s)), 2);
  assert.equal(await main(['audit', '.', '--bogus'], () => {}, (s) => err.push(s)), 2);
  assert.equal(await main(['--help'], () => {}), 0);
  const out: string[] = [];
  assert.equal(await main(['audit', path.join(ROOT, 'audit/fixtures/no-private-state'), '--json'], (s) => out.push(s)), 0);
  const j = JSON.parse(out.join(''));
  assert.equal(j.notNeeded, true);
  assert.equal(j.whenNot, 'docs/WHEN-NOT.md');
  assert.deepEqual(j.skipped, []);
});

await ok('wording: every message says what to check, none calls a place vulnerable', () => {
  const d = project({ 'web/provider.ts': PROVIDER_LS, 'ui.tsx': `export const p = { privateStateProvider: inMemoryPrivateStateProvider() };\nretry(3);\n` });
  const r = audit(d);
  assert.ok(r.findings.length >= 5);
  for (const f of r.findings) { assert.doesNotMatch(f.message, /취약/); assert.match(f.message, /확인하세요/); }
  for (const rule of RULES) assert.ok(readFileSync(path.join(ROOT, 'audit/RULES.md'), 'utf8').includes(`## ${rule.id} `), `RULES.md documents ${rule.id}`);
  assert.ok(readFileSync(path.join(ROOT, 'audit/RULES.md'), 'utf8').split('**거짓 양성 예:**').length - 1 >= RULES.length, 'a false-positive example per rule');
});

await ok('no network call in audit/**: 0 occurrences of fetch, http(s) modules, sockets', () => {
  const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = path.join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
  const code = walk(path.join(ROOT, 'audit')).filter((p) => /\.[cm]?[jt]sx?$/.test(p) && !p.includes(`${path.sep}fixtures${path.sep}`));
  assert.ok(code.length >= 4);
  for (const p of code) assert.doesNotMatch(readFileSync(p, 'utf8'), /\bfetch\b|node:(http|https|net|tls|dgram)|XMLHttpRequest|WebSocket/, p);
});

console.log(`audit.unit: ${n} ok`);
