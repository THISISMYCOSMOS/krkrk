// Browser page for test/vault.browser.ts (V1, V2, V3, salt races). The real vault over the official Level provider
// (browser-level = IndexedDB), Web Locks of the browser, the fake indexer of the driver. Exposes window.cg.
// `raw.*` uses the bare official provider (same db, account, password): the controls that show what the vault fixes.
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { stateHash, keyOf } from '../src/browser.ts';
import { createVault, META, H, type Vault } from '../vault/index.ts';

const PW = 'Vault-Browser-Pass!7q';
const log = (...a: unknown[]) => console.log('[page]', ...a);
const short = (e: unknown) => `${(e as Error)?.name ?? 'Error'}: ${String((e as Error)?.message ?? e).split('\n')[0].slice(0, 140)}`;
const show = (v: unknown): string => JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? `${x}n` : x instanceof Uint8Array ? `u8:${Array.from(x, (b) => b.toString(16).padStart(2, '0')).join('')}` : x));
const ACCOUNT = 'acct-browser';
let vault: Vault | undefined;
let rawP: ReturnType<typeof levelPrivateStateProvider<string, any>> | undefined;
const V = () => { if (!vault) throw new Error('vault not open'); return vault; };
const bare = (db: string) => levelPrivateStateProvider<string, any>({ midnightDbName: db, accountId: ACCOUNT, privateStoragePasswordProvider: () => PW });
const safe = async <T>(f: () => Promise<T>) => { try { return { ok: true as const, value: await f() }; } catch (e) { return { ok: false as const, error: short(e) }; } };

(window as any).cg = {
  open: (db: string, signingKeys: 'off' | 'include' = 'include') => safe(async () => {
    vault = await createVault({ name: db, accountId: ACCOUNT, password: () => PW, networkId: 'undeployed', indexerUri: location.origin + '/graphql', signingKeys, signingKeyDelegate: signingKeys === 'off' ? null : undefined, onEvent: (e) => log('event', e.code) });
    rawP = bare(db);
    return vault.vaultId;
  }),
  /** V1 pin: Level accepts the META address. */
  metaAccepted: (db: string) => safe(async () => { const b = bare(db); await b.forContract(META).set('pin', { ok: 1 }); return show(await b.forContract(META).get('pin')); }),
  set: (addr: string, id: string, n: number, tag = '') => safe(async () => { await V().forContract(addr).set(id, { n: BigInt(n), tag }); return 'ok'; }),
  /** Start a write and do not wait: the driver cuts the tab right after. */
  setNoWait: (addr: string, id: string, n: number) => { V().forContract(addr).set(id, { n: BigInt(n), tag: 'inflight' }).catch(() => {}); return 'started'; },
  setSkNoWait: (addr: string, hex: string) => { V().setSigningKey(addr as any, { tag: 'schnorr', value: hex } as any).catch(() => {}); return 'started'; },
  get: (addr: string, id: string) => safe(async () => show(await V().forContract(addr).get(id))),
  meta: (addr: string, id: string) => safe(async () => { const m = await V().meta(addr, id); return m && { generation: m.generation, stateHash: m.stateHash, lineage: m.lineage, outsideWrites: m.outsideWrites ?? 0, tombstone: !!m.tombstone }; }),
  /** V-I1 on the raw rows after a settling access: no next mark, H(S) = stateHash. */
  consistent: (addr: string, id: string) => safe(async () => {
    const pre = await rawP!.forContract(META).get('cg~m~' + keyOf(addr.toLowerCase(), id, ACCOUNT));   // before any settling access
    const cutMid = !!(pre?.next || pre?.provisional);
    const m = await V().meta(addr, id); const key = m?.key;
    if (!m) return { meta: false, cutMid, state: show(await rawP!.forContract(addr).get(id)) };
    const row = await rawP!.forContract(META).get('cg~m~' + key); const s = await rawP!.forContract(addr).get(id);
    return { meta: true, cutMid, next: !!row?.next || !!row?.provisional, match: row?.stateHash === H(s), generation: row?.generation };
  }),
  setSk: (addr: string, hex: string) => safe(async () => { await V().setSigningKey(addr as any, { tag: 'schnorr', value: hex } as any); return 'ok'; }),
  getSk: (addr: string) => safe(async () => show(await V().getSigningKey(addr as any))),
  /** V2: n read-modify-writes through update(). */
  bump: (addr: string, id: string, n: number) => safe(async () => { const start = Date.now(); for (let i = 0; i < n; i++) await V().update(addr, id, (c: any) => ({ n: (c?.n ?? 0n) + 1n, tag: c?.tag ?? '' })); return { start, end: Date.now() }; }),
  // ---- controls: the bare official provider, no vault
  raw: {
    open: (db: string) => { rawP = bare(db); return db; },
    set: (addr: string, id: string, n: number) => safe(async () => { await rawP!.forContract(addr).set(id, { n: BigInt(n) }); return 'ok'; }),
    get: (addr: string, id: string) => safe(async () => show(await rawP!.forContract(addr).get(id))),
    setSk: (addr: string, hex: string) => safe(async () => { await rawP!.setSigningKey(addr as any, { tag: 'schnorr', value: hex } as any); return 'ok'; }),
    getSk: (addr: string) => safe(async () => show(await rawP!.getSigningKey(addr as any))),
    /** PROBE-W0 L4: get then set, no lock. */
    bump: (addr: string, id: string, n: number) => safe(async () => { const errs: string[] = []; for (let i = 0; i < n; i++) { try { const s: any = await rawP!.forContract(addr).get(id); await rawP!.forContract(addr).set(id, { ...s, n: s.n + 1n }); } catch (e) { errs.push(short(e)); } } return errs.length; }),
  },
  // ---- V3: markers arrive at runtime (never inside page.js)
  storeMarkers: (db: string) => safe(async () => {
    const MJ = await (await fetch('/m', { cache: 'no-store' })).json();
    const bytes = Uint8Array.from(MJ.bytes as number[]);
    vault = await createVault({ name: db, accountId: ACCOUNT, password: () => PW, networkId: 'undeployed', indexerUri: location.origin + '/graphql', signingKeys: 'include' });
    rawP = bare(db);
    const A = MJ.addr as string;
    await vault.forContract(A).set('secret', { note: MJ.str, blob: bytes, big: BigInt(MJ.big) });
    await vault.update(A, 'secret', (c: any) => ({ ...c, again: MJ.str }));
    await vault.setSigningKey(A as any, { tag: 'schnorr', value: MJ.sk } as any);
    await vault.forContract(A).set('other', { note: MJ.str + '-2' });
    const back: any = await vault.forContract(A).get('secret');
    return { readBack: back?.note === MJ.str && back?.again === MJ.str, sk: (await vault.getSigningKey(A as any) as any)?.value === MJ.sk, hash: stateHash({ note: MJ.str }).slice(0, 8) };
  }),
  readMarkers: (db: string) => safe(async () => {
    const MJ = await (await fetch('/m', { cache: 'no-store' })).json();
    vault = await createVault({ name: db, accountId: ACCOUNT, password: () => PW, networkId: 'undeployed', indexerUri: location.origin + '/graphql', signingKeys: 'include' });
    const back: any = await vault.forContract(MJ.addr).get('secret');
    return back?.note === MJ.str && (await vault.getSigningKey(MJ.addr) as any)?.value === MJ.sk;
  }),
  /** Control for V3: the same markers in a plaintext IndexedDB store (the scanner must find them). */
  storePlain: () => safe(async () => {
    const MJ = await (await fetch('/m', { cache: 'no-store' })).json();
    await new Promise<void>((ok, bad) => { const r = indexedDB.open('plain-control', 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onerror = () => bad(r.error);
      r.onsuccess = () => { const t = r.result.transaction('s', 'readwrite', { durability: 'strict' } as any); t.objectStore('s').put(JSON.stringify({ note: MJ.str, blob: MJ.bytes, big: MJ.big, sk: MJ.sk }), 'k'); t.oncomplete = () => { r.result.close(); ok(); }; t.onerror = () => bad(t.error); }; });
    return 'ok';
  }),
  dump: async () => {
    const dbs = await indexedDB.databases(); const parts: string[] = []; let records = 0; const summary: string[] = [];
    const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
    const flat = (v: any): string => JSON.stringify(v, function (_k: string, x: any) {
      if (typeof x === 'bigint') return x.toString();
      if (x instanceof Uint8Array || x instanceof ArrayBuffer) { const u = x instanceof ArrayBuffer ? new Uint8Array(x) : x; return 'HEX:' + Array.from(u, (b) => b.toString(16).padStart(2, '0')).join('') + ' B64:' + b64(u) + ' LATIN1:' + String.fromCharCode(...u); }
      return x; });
    for (const d of dbs) {
      const db: IDBDatabase = await new Promise((ok, bad) => { const r = indexedDB.open(d.name!); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); });
      for (const sn of Array.from(db.objectStoreNames)) {
        const s = db.transaction(sn).objectStore(sn);
        const [keys, vals]: any[] = await Promise.all([new Promise((ok) => { const r = s.getAllKeys(); r.onsuccess = () => ok(r.result); }), new Promise((ok) => { const r = s.getAll(); r.onsuccess = () => ok(r.result); })]);
        keys.forEach((k: any, i: number) => { parts.push(flat(k), flat(vals[i])); records++; });
        summary.push(d.name + '/' + sn + ':' + keys.length);
      }
      db.close();
    }
    const ls = Object.keys(localStorage).map((k) => k + '=' + localStorage.getItem(k)); const ss = Object.keys(sessionStorage).map((k) => k + '=' + sessionStorage.getItem(k));
    parts.push(...ls, ...ss);
    return { text: parts.join('\n'), records, summary: summary.join(' ') };
  },
};
log('ready');
