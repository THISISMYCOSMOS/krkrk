// The indexer does not understand what is asked any more, or answers in a shape this package does not know (I241): it is another version than the one this
// package was made for, or the address is not an indexer's now. Not "no connection": the same question gets the same answer until the app is brought up to date.
// Read by every reader of the chain in this package (src/chain/indexer.ts, portable/anchor.ts, vault/vault.ts), known to start/ by its class name.

/** A GraphQL server that does not know what is asked. (The words of async-graphql, Apollo and graphql-js. Anything else it says is "no answer".) */
export const SCHEMA_WORDS = /\bunknown (field|argument|type|operation|directive|fragment)\b|\bcannot query field\b|\bfield\b.*\b(doesn't|does not) exist\b|\bis not defined by (type|field|input)\b|\binvalid value for argument\b|\bfailed to parse "[A-Z]\w+"/i;
/** The path is not there, or the request is not understood. */
export const SCHEMA_HTTP = (n: number) => n === 400 || n === 404 || n === 405 || n === 410 || n === 415 || n === 422;

export class IndexerSchemaError extends Error {
  readonly name = 'IndexerSchemaError';
  constructor(what: string) { super(`${what}: the indexer is another version than this app was made for, or this is not its address; no answer`); }
}
/** For an HTTP status that is no success. */
export const httpError = (status: number): Error => (SCHEMA_HTTP(status) ? new IndexerSchemaError(`indexer HTTP ${status}`) : new Error(`indexer HTTP ${status}`));
/** For the errors of a GraphQL answer; undefined: it has none. */
export function graphqlError(errors: unknown): Error | undefined {
  if (!Array.isArray(errors) || !errors.length) return undefined;
  const words = errors.map((x) => String((x as { message?: unknown } | null)?.message ?? 'unknown')), what = `indexer error: ${words[0].slice(0, 120)}`;
  return words.some((w) => SCHEMA_WORDS.test(w)) ? new IndexerSchemaError(what) : new Error(what);
}
/** "IndexerSchemaError", when that is what is behind an error (at most 5 deep). */
export function schemaFault(err: unknown): string | undefined {
  for (let x = err as { name?: unknown; cause?: unknown } | null | undefined, i = 0; x && typeof x === 'object' && i < 5; x = x.cause as typeof x, i++) if (x.name === 'IndexerSchemaError') return x.name;
  return undefined;
}
