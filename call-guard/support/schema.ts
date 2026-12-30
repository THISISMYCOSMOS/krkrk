// Support bundle schema (FINAL-PLAN 3 6, A3): ONE shape for `doctor --bundle` (producer 'cli') and the Lace test page's
// "export log" (producer 'browser'). Pure TypeScript, no node:/DOM imports, so the browser page bundles it as is.
// No password, key or plaintext private state is put in: entries are EntryInfo (no nextPrivateState), build() removes any forbidden key name, takes the
// login and the query off the indexer's address, and refuses a text that holds a secret string the caller gave. What the caller puts into `extra` under
// another name, and has not named as a secret, is not recognised.
export const FORMAT = 'call-guard-support/1';

const str = { type: 'string' } as const;
const optStr = { type: ['string', 'null'] } as const;
const entryInfoSchema = {
  type: 'object', required: ['key', 'id', 'contractAddress', 'privateStateId', 'circuitId', 'phase', 'createdAt', 'updatedAt'], additionalProperties: false,
  properties: {
    key: str, id: str, contractAddress: str, privateStateId: str, circuitId: str, phase: str, prevHash: str, nextHash: str, ttl: str, network: str, origin: str, scope: str, era: str,
    // I35: when the wallet said it refused this call (ISO time) / that call was seen landed and its state is saved: the app
    // has not told the user yet. Without them a marker reads as a call still waiting for the chain.
    refused: str, refusedBy: str, landed: str,
    // I565: it can be cancelled / a person stopped it before anything was handed over (ISO time) / it came with a backup and nothing of it was sent from this device.
    mayCancel: { type: 'boolean' }, cancelled: str, carried: { type: 'boolean' },
    // I47: how often its journaled bytes were sent again / when the wallet refused the last hand-over after the call had ended (ISO time):
    // why an entry still open waits for a press. A count and a time: no wallet text, no tx bytes (`tx` stays out).
    resent: { type: 'integer', minimum: 0 }, noResend: str,
    // I35 (S8): a refused call that a later one went past: the slot it was moved out of, the later call's id, and (on the later
    // call) the ids it went past. Without them a 'double-landing' cannot be explained from a bundle. (`req`, I50, never goes in.)
    slot: str, passedBy: str, passedRefused: { type: 'array', items: str },
    createdAt: str, pressedAt: str, updatedAt: str,
    txIds: { type: 'array', items: str },
    owner: { type: 'object', additionalProperties: false, properties: { pid: { type: 'number' }, host: str, run: str } },
  },
} as const;

export const SUPPORT_SCHEMA = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  $id: 'call-guard-support/1',
  type: 'object',
  required: ['format', 'producer', 'exportedAt', 'version', 'network', 'entries', 'unreadable', 'environment'],
  additionalProperties: false,
  properties: {
    format: { const: FORMAT },
    producer: { enum: ['cli', 'browser'] },
    exportedAt: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}T' },
    version: { type: 'object', required: ['callGuard'], additionalProperties: false, properties: { callGuard: str, build: str, node: str, userAgent: str } },
    network: { type: 'object', required: ['source'], additionalProperties: false, properties: { source: str, genesis: optStr, networkId: optStr, indexer: optStr, note: str } },
    entries: { type: 'array', items: entryInfoSchema },
    // I642: only when the journal was not read: why. `entries` and `unreadable` are empty then because nobody looked, not because nothing is there.
    entriesNotRead: str,
    unreadable: { type: 'array', items: { type: 'object', required: ['key', 'error'], additionalProperties: false, properties: { key: str, error: str, /* I334: it could not be read just now: not damaged */ retry: { type: 'boolean' } } } },
    // Optional: only when a vault is present (generation numbers, lineage ids; never the state).
    vault: {
      type: 'object', required: ['present', 'generations'], additionalProperties: false,
      properties: { present: { type: 'boolean' }, generations: { type: 'array', items: { type: 'object', required: ['id', 'generation'], additionalProperties: false, properties: { id: str, generation: { type: 'integer', minimum: 0 }, lineage: str, stateHash: str } } }, note: str },
    },
    environment: { type: 'object', required: ['checks'], additionalProperties: false, properties: { checks: { type: 'array', items: { type: 'object', required: ['name', 'status', 'detail'], additionalProperties: false, properties: { name: str, status: { enum: ['ok', 'warn', 'fail', 'unknown'] }, detail: str } } } } },
    // producer-specific payload (the Lace page puts wallet, calls and marks here); scanned like everything else.
    extra: { type: 'object' },
    redactions: { type: 'integer', minimum: 0 },
  },
} as const;

// ---- a small validator for the subset used above (type, const, enum, required, properties, additionalProperties, items, pattern, minimum)
export function validate(value: unknown, schema: any = SUPPORT_SCHEMA, at = '$'): string[] {
  const errs: string[] = [];
  const typeOf = (v: unknown) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);
  if ('const' in schema && value !== schema.const) errs.push(`${at}: must be ${JSON.stringify(schema.const)}`);
  if (schema.enum && !schema.enum.includes(value)) errs.push(`${at}: not one of ${schema.enum.join('|')}`);
  if (schema.type) {
    const ts: string[] = Array.isArray(schema.type) ? schema.type : [schema.type];
    const t = typeOf(value);
    if (!ts.includes(t) && !(t === 'integer' && ts.includes('number'))) { errs.push(`${at}: expected ${ts.join('|')}, got ${t}`); return errs; }
  }
  if (typeof value === 'string' && schema.pattern && !new RegExp(schema.pattern).test(value)) errs.push(`${at}: does not match ${schema.pattern}`);
  if (typeof value === 'number' && schema.minimum !== undefined && value < schema.minimum) errs.push(`${at}: below ${schema.minimum}`);
  if (Array.isArray(value) && schema.items) value.forEach((v, i) => errs.push(...validate(v, schema.items, `${at}[${i}]`)));
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const o = value as Record<string, unknown>;
    for (const r of schema.required ?? []) if (!(r in o) || o[r] === undefined) errs.push(`${at}.${r}: missing`);
    for (const [k, v] of Object.entries(o)) {
      if (v === undefined) continue;
      if (schema.properties?.[k]) errs.push(...validate(v, schema.properties[k], `${at}.${k}`));
      else if (schema.additionalProperties === false) errs.push(`${at}.${k}: not allowed`);
    }
  }
  return errs;
}

// ---- no secrets
const FORBIDDEN_KEY = /^(password|passphrase|pass|pw|nextPrivateState|privateState|secret\w*|seed\w*|mnemonic|signingKey|secretKey|privateKey|sk|token|authorization)$/i;

/** Deep copy without forbidden keys and without bigint/Uint8Array surprises. Returns the copy and how many keys were dropped. */
export function redact<T>(v: T): { value: T; dropped: number } {
  let dropped = 0;
  const go = (x: any, depth: number): any => {
    if (depth > 12) return '[too deep]';
    if (typeof x === 'bigint') return String(x);
    if (x instanceof Uint8Array) return `[${x.length} bytes omitted]`;
    if (Array.isArray(x)) return x.map((y) => go(y, depth + 1));
    if (x && typeof x === 'object') {
      const o: Record<string, unknown> = {};
      for (const [k, y] of Object.entries(x)) { if (FORBIDDEN_KEY.test(k)) { dropped++; continue; } o[k] = go(y, depth + 1); }
      return o;
    }
    return x;
  };
  return { value: go(v, 0), dropped };
}

/** Secret strings (the journal password, test markers) that appear anywhere in the text: [] means clean. */
export const findSecrets = (text: string, secrets: readonly string[]): string[] => secrets.filter((s) => s.length > 0 && (text.includes(s) || text.includes(JSON.stringify(s).slice(1, -1)))); // (as JSON writes it: a quote, a backslash)
/** Web addresses in a text without what can be a secret in them: the login, the query, the fragment. For a message before it is cut: half an address is not recognised. */
export const plainAddresses = (text: string): string => text.replace(/\b(?:https?|wss?):\/\/[^\s"'<>]+/gi, (a) => { try { const u = new URL(a); return `${u.protocol}//${u.host}${u.pathname}`; } catch { return '[an address]'; } });

export interface BundleInput {
  producer: 'cli' | 'browser';
  version: { callGuard: string; build?: string; node?: string; userAgent?: string };
  network: { source: string; genesis?: string | null; networkId?: string | null; indexer?: string | null; note?: string };
  entries: readonly object[];
  unreadable?: readonly { key: string; error: string; retry?: true }[];
  /** I642: the journal was not read, and why. */
  entriesNotRead?: string;
  vault?: { present: boolean; generations: readonly { id: string; generation: number; lineage?: string; stateHash?: string }[]; note?: string };
  checks: readonly { name: string; status: 'ok' | 'warn' | 'fail' | 'unknown'; detail: string }[];
  extra?: Record<string, unknown>;
  /** strings that must not appear anywhere in the bundle (the journal password, ...). build() throws if one does. */
  secrets?: readonly string[];
  now?: Date;
}

const ENTRY_KEYS = Object.keys(SUPPORT_SCHEMA.properties.entries.items.properties);
/** EntryInfo allow-list: even a full JournalEntry passed by mistake loses nextPrivateState. */
export function pickEntryInfo(e: any): Record<string, unknown> {
  const o: Record<string, unknown> = {};
  for (const k of ENTRY_KEYS) if (e?.[k] !== undefined && !(k === 'refused' && e[k] === '')) o[k] = k === 'txIds' || k === 'passedRefused' ? [...e[k]].map(String) : k === 'owner' ? { pid: e.owner.pid, host: e.owner.host, run: e.owner.run } : e[k];
  return o;
}

/** The one builder both producers call. Throws if the result does not validate or holds a given secret. */
export function buildBundle(i: BundleInput) {
  const { value: extra, dropped } = redact(i.extra ?? {});
  const out: Record<string, unknown> = {
    format: FORMAT, producer: i.producer, exportedAt: (i.now ?? new Date()).toISOString(), version: i.version, network: { ...i.network, ...(typeof i.network.indexer === 'string' ? { indexer: plainAddresses(i.network.indexer) } : {}) },
    entries: i.entries.map(pickEntryInfo), ...(i.entriesNotRead === undefined ? {} : { entriesNotRead: i.entriesNotRead }), unreadable: (i.unreadable ?? []).map(({ key, error, retry }) => ({ key, error, ...(retry ? { retry } : {}) })), environment: { checks: [...i.checks] }, redactions: dropped,
  };
  if (i.vault) out.vault = i.vault;
  if (Object.keys(extra).length) out.extra = extra;
  const text = JSON.stringify(out);
  const hit = findSecrets(text, i.secrets ?? []);
  if (hit.length) throw new Error(`support bundle holds ${hit.length} forbidden string(s); refusing to produce it`);
  const errs = validate(out);
  if (errs.length) throw new Error(`support bundle does not match ${FORMAT}: ${errs.slice(0, 5).join('; ')}`);
  return out as unknown as SupportBundle;
}
export interface SupportBundle { format: typeof FORMAT; producer: 'cli' | 'browser'; exportedAt: string; entries: Record<string, unknown>[]; entriesNotRead?: string; [k: string]: unknown }

/** Optional vault section: the vault (built in parallel) implements this; absent => no `vault` section. */
export interface VaultProbe { generations(): Promise<{ id: string; generation: number; lineage?: string; stateHash?: string }[]> }
export async function vaultSection(p?: VaultProbe) {
  if (!p) return undefined;
  try { return { present: true, generations: await p.generations() }; } catch (e) { return { present: true, generations: [], note: `vault unreadable: ${String((e as Error)?.message ?? e).slice(0, 120)}` }; }
}

// ---- environment checks shared by browser and node
type Check = { name: string; status: 'ok' | 'warn' | 'fail' | 'unknown'; detail: string };
/** Browser-side checks; `g` is window/globalThis (injectable for tests). Never reads any storage content. */
export async function browserChecks(g: any): Promise<Check[]> {
  const c: Check[] = [];
  const has = (name: string, ok: boolean, detail: string, bad: 'warn' | 'fail' = 'fail') => c.push({ name, status: ok ? 'ok' : bad, detail });
  has('secure-context', !!g.isSecureContext, String(!!g.isSecureContext));
  has('indexeddb', !!g.indexedDB, g.indexedDB ? 'available' : 'missing');
  has('web-locks', !!g.navigator?.locks, g.navigator?.locks ? 'available' : 'missing (the vault/journal cannot lock tabs)');
  has('subtle-crypto', !!g.crypto?.subtle, g.crypto?.subtle ? 'available' : 'missing');
  try { const p = await g.navigator?.storage?.persisted?.(); c.push({ name: 'storage-persisted', status: p === true ? 'ok' : p === false ? 'warn' : 'unknown', detail: p === undefined ? 'not reported' : String(p) }); } catch { c.push({ name: 'storage-persisted', status: 'unknown', detail: 'query failed' }); }
  try { const e = await g.navigator?.storage?.estimate?.(); if (e) c.push({ name: 'storage-quota', status: 'ok', detail: `usage ${e.usage ?? '?'} of ${e.quota ?? '?'} bytes` }); } catch { /* optional */ }
  return c;
}
