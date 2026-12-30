// Browser producer: same buildBundle() as the CLI. Used by test/lace/page.ts "export log" (no node imports here).
import { browserChecks, buildBundle, vaultSection, type VaultProbe } from './schema.ts';

export interface BrowserExportInput {
  g: any;                                   // window (injectable)
  callGuardVersion: string; build?: string;
  networkId?: string | null; genesis?: string | null; indexer?: string | null;
  entries: readonly object[]; unreadable?: readonly { key: string; error: string; retry?: true }[];
  /** Why the journal was not read, where it was not (I642): an empty `entries` is not "nothing there" then. */
  entriesNotRead?: string;
  vault?: VaultProbe;
  extra?: Record<string, unknown>;          // wallet, calls, marks: scanned and stripped of forbidden keys
  secrets?: readonly string[];              // e.g. the journal password the page holds
  now?: Date;
}
export async function browserBundle(i: BrowserExportInput) {
  const checks = await browserChecks(i.g);
  return buildBundle({
    producer: 'browser', version: { callGuard: i.callGuardVersion, ...(i.build ? { build: i.build } : {}), userAgent: String(i.g.navigator?.userAgent ?? '') },
    network: { source: 'wallet', networkId: i.networkId ?? null, genesis: i.genesis ?? null, indexer: i.indexer ?? null },
    entries: i.entries, unreadable: i.unreadable, ...(i.entriesNotRead === undefined ? {} : { entriesNotRead: i.entriesNotRead }), vault: await vaultSection(i.vault), checks, extra: i.extra, secrets: i.secrets, now: i.now,
  });
}
