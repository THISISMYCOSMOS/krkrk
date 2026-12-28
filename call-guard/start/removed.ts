// call-guard/start: the way back after the app itself removed a private state (cg.vault: remove(), clear(), clearAll()). A removal is a change like any other: it is newer
// than every backup made before it, so a restore said "this device is newer, just go on", and join() said "restore your backup first" (INVARIANTS I356). A person who is
// told either way gets the data back by a button: the value the device kept beside it (I84), or else the one of the backup.
import type { ImportChoice, ImportReport, ImportRow } from '../portable/index.ts';
import { ABSENT, type Vault } from '../vault/index.ts';

/** What the app may have removed: a private state of its own, not a record of this path. */
const ofApp = (r: ImportRow): boolean => r.key !== undefined && r.target?.privateStateId !== undefined && !r.target.signingKey && !r.target.privateStateId.startsWith('(');
const gone = (r: ImportRow): boolean => r.device?.stateHash === ABSENT;

/** Is the last thing that happened to it here a removal, and is the value from before it still beside it? */
export async function canPutBack(vault: Vault, address: string, id: string): Promise<boolean> {
  return (await vault.meta(address, id))?.stateHash === ABSENT && (await vault.keptState(address, id)) !== null; // (thrown, I335: not known now)
}
/** The state as it was right before it was removed, and the contract's signing key where that was removed too. false: nothing here to put back. */
export async function putBack(vault: Vault, address: string, id: string): Promise<boolean> {
  // (the key first: once the state is there join() goes on, and midnight-js draws another key where there is none)
  if ((await vault.meta(address, id))?.stateHash !== ABSENT || (await vault.keptState(address, id)) === null) return false;
  await keyBack(vault, address); return vault.putBack(address, id);
}
async function keyBack(vault: Vault, address: string): Promise<boolean> {
  if ((await vault.signingKeyMeta(address))?.stateHash !== ABSENT) return false;
  const k = await vault.keptSigningKey(address); if (k === null) return false; await vault.setSigningKey(address as never, k as never); return true;
}

/**
 * A restore, after the backup was looked at: what of it is not here because it was removed here. byHand: the person gave this very file, so it is asked for; else (the store, the folder)
 * only for a contract this page could not join for want of it, for a device that takes over does not ask for what its app threw away.
 * put: is back as it was here; choices: to be taken from the backup, for nothing was kept here.
 */
export async function bringBack(vault: Vault, report: ImportReport, o: { byHand: boolean; missing: ReadonlySet<string> }): Promise<{ put: Set<string>; choices: Record<string, ImportChoice> }> {
  const put = new Set<string>(), choices: Record<string, ImportChoice> = {}, back = new Set<string>(), take = (r: ImportRow) => { if (r.verdict === 'older' && r.seen && !r.carriedHash && r.backup?.stateHash !== ABSENT) choices[r.key!] = { allowRollback: true, reason: 'the app removed it on this device, and the person asked for it back', seen: r.seen }; };
  const its = report.rows.filter((r) => { if (!ofApp(r) || !gone(r) || (r.verdict !== 'older' && r.verdict !== 'same')) return false; return o.missing.has(r.target!.contractAddress.toLowerCase()) || (o.byHand && r.verdict === 'older' && r.backup?.stateHash !== ABSENT); });
  for (const r of its) back.add(r.target!.contractAddress.toLowerCase());
  // (the keys first, as in putBack())
  for (const r of report.rows) if (r.target?.signingKey && r.key && gone(r) && back.has(r.target.contractAddress.toLowerCase())) { if (await keyBack(vault, r.target.contractAddress)) put.add(r.key); else take(r); }
  for (const r of its) if (await vault.putBack(r.target!.contractAddress, r.target!.privateStateId!)) put.add(r.key!); else take(r);
  return { put, choices };
}
/** The backup knows of private data that was removed, and holds none of what is asked for here: none at all, or none for a contract this page wants. */
export const onlyRemoved = (report: ImportReport, missing: ReadonlySet<string>): boolean => {
  const its = report.rows.filter(ofApp), no = (r: ImportRow) => r.backup?.stateHash === ABSENT && (!r.device || gone(r)), wanted = its.filter((r) => missing.has(r.target!.contractAddress.toLowerCase()));
  return (wanted.length ? wanted : its).length > 0 && (wanted.length ? wanted : its).every(no);
};
