// Q1 probe page (scratch): page.ts (call-guard browser entry + fake SDK + Level provider) plus helpers that drive the
// official PrivateStateProvider export/import members. Loaded via test/probe/q1-run.ts.
import './page.ts';
import { Buffer } from 'buffer';
import { levelPrivateStateProvider, StorageEncryption } from '@midnightntwrk/midnight-js-level-private-state-provider';

const I: any = (window as any).__cgInternals;
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
/** JSON-safe description of a value, keeping the type visible (the point of the Map/Date/Buffer checks). */
const desc = (v: any): any => {
  if (v === null || v === undefined) return String(v);
  if (typeof v === 'bigint') return `bigint:${v}`;
  if (v instanceof Date) return `Date:${v.toISOString()}`;
  if (v instanceof Map) return { Map: [...v].map(([k, x]) => [desc(k), desc(x)]) };
  if (v instanceof Set) return { Set: [...v].map(desc) };
  if (v instanceof Uint8Array) return `${(v as any).constructor?.name}:${hex(v)}`;
  if (Array.isArray(v)) return v.map(desc);
  if (typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, desc(x)]));
  return v;
};
const err = (e: any) => ({ ok: false, name: e?.constructor?.name, code: e?.code, message: String(e?.message ?? e).slice(0, 200), cause: e?.cause ? String(e.cause?.message ?? e.cause).slice(0, 120) : undefined });
const wrap = async (f: () => Promise<any>) => { try { return { ok: true, value: await f() }; } catch (e) { return err(e); } };

const store: Record<string, any> = {};
(window as any).q1 = {
  mk: (db: string, acct: string, pw: string) => { I.psp = levelPrivateStateProvider({ midnightDbName: db, privateStoragePasswordProvider: () => pw, accountId: acct }); return 'ok'; },
  members: () => {
    const names = (o: any) => { const s = new Set<string>(); for (let p = o; p && p !== Object.prototype; p = Object.getPrototypeOf(p)) for (const k of Object.getOwnPropertyNames(p)) s.add(k); return [...s].sort(); };
    return { provider: names(I.psp), view: names(I.psp.forContract(I.ADDR)) };
  },
  /** Seed: states under `ids` for contract `addr` (rich types), plus a signing key for `addr`. */
  seed: (addr: string, ids: string[], sk: any) => wrap(async () => {
    const v = I.psp.forContract(addr);
    for (const id of ids) await v.set(id, { secretKey: Uint8Array.from({ length: 32 }, (_, i) => i + 1), votes: 3n, tag: id, when: new Date(Date.UTC(2026, 11, 20)), m: new Map([[1n, 'a']]), s: new Set([1, 2]), buf: Buffer.from([1, 2, 3]) });
    if (sk) await I.psp.setSigningKey(addr, sk);
    return ids.length;
  }),
  setState: (addr: string, id: string, votes: number) => wrap(async () => I.psp.forContract(addr).set(id, { secretKey: I.rnd(), votes: BigInt(votes), tag: 'x' })),
  dump: (addr: string, ids: string[]) => wrap(async () => {
    const o: any = { states: {} };
    for (const id of ids) { const r = await wrap(() => I.psp.forContract(addr).get(id)); o.states[id] = r.ok ? desc(r.value) : r; }
    o.signingKey = await wrap(() => I.psp.getSigningKey(addr)).then((r: any) => (r.ok ? r.value : r));
    return o;
  }),
  export: (addr: string, opts?: any) => wrap(() => I.psp.forContract(addr).exportPrivateStates(opts)),
  exportSK: (opts?: any) => wrap(() => I.psp.exportSigningKeys(opts)),
  import: (addr: string, exp: any, opts?: any) => wrap(() => I.psp.forContract(addr).importPrivateStates(exp, opts)),
  importSK: (exp: any, opts?: any) => wrap(() => I.psp.importSigningKeys(exp, opts)),
  clearAll: () => wrap(() => I.psp.clearAll()),
  clearSK: () => wrap(() => I.psp.clearSigningKeys()),
  /** Decrypt an export the way the library does, to see what is inside; also look for plaintext in the base64 body. */
  inspect: (exp: any, pw: string, needles: string[]) => wrap(async () => {
    const salt = Uint8Array.from(exp.salt.match(/../g).map((h: string) => parseInt(h, 16)));
    const enc = await StorageEncryption.create(pw, { existingSalt: salt });
    const json = await enc.decrypt(exp.encryptedPayload);
    const payload = JSON.parse(json);
    const raw = atob(exp.encryptedPayload); // outer layer, before decryption
    return {
      outerKeys: Object.keys(exp), saltHexLen: exp.salt.length, encryptedPayloadLen: exp.encryptedPayload.length,
      encVersion: StorageEncryption.getVersion(exp.encryptedPayload), rawBytes: raw.length, rawHead: Array.from(raw.slice(0, 8), (c) => c.charCodeAt(0)),
      payloadTopKeys: Object.keys(payload), version: payload.version, exportedAt: payload.exportedAt, stateCount: payload.stateCount, keyCount: payload.keyCount,
      stateIds: payload.states ? Object.keys(payload.states) : undefined, keyAddresses: payload.keys ? Object.keys(payload.keys) : undefined,
      hasNetworkOrAddressField: ['network', 'networkId', 'contractAddress', 'address', 'genesis'].filter((k) => k in payload),
      sample: payload.states ? Object.values(payload.states)[0] : Object.values(payload.keys ?? {})[0],
      needlesInOuterBytes: needles.map((n) => raw.includes(n)), needlesInPlainJson: needles.map((n) => json.includes(n)),
    };
  }),
  stash: (k: string, v: any) => { store[k] = v; return 'ok'; },
  get: (k: string) => store[k],
};
console.log('[page] q1 ready');
