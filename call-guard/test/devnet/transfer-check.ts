// NEXT-FEATURES 4, the three checks that come before cg.transfer: is the transaction of the connector's makeTransfer found on the
// indexer by an id read from it; does the wallet send it by itself; can its ttl be read. Results: test/logs/transfer-check-devnet.txt.
//   node test/devnet/transfer-check.ts [--rounds 3] [--log FILE]      env: SEED_NO, INDEXER, NODE_URL, PROOF (test/devnet/connector.ts)
import fs from 'node:fs';
import { LedgerTransaction } from '@midnightntwrk/midnight-js-types';
import { Transaction } from '@midnightntwrk/ledger-v9';
import { indexerChain } from '../../src/index.ts';
import { loadSdk } from '../../src/guard.ts';
import { INDEXER, LACE_TTL_MS, NIGHT, devnetThere, wallet } from './connector.ts';

const args = process.argv.slice(2), opt = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const t0 = performance.now(), out: string[] = [], log = (...a: unknown[]) => { const l = `${((performance.now() - t0) / 1000).toFixed(1).padStart(6)}s ${a.join(' ')}`; out.push(l); console.log(l); };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)), secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
await devnetThere();
const chain = indexerChain(INDEXER), sdk = await loadSdk(), rounds = Number(opt('--rounds') ?? 3);
log('wallets: starting'); const [a, b] = await Promise.all([wallet(process.env.SEED_NO ?? '3'), wallet('7e57', false)]); log('wallets: ready');
const un = (await b.api.getUnshieldedAddress()).unshieldedAddress, sh = (await b.api.getShieldedAddresses()).shieldedAddress;
const shieldedType = Object.entries(await a.api.getShieldedBalances() as Record<string, bigint>).find(([, v]) => v > 1000n)?.[0];
log('shielded token of the sender:', shieldedType ?? 'none');
const u = { kind: 'unshielded', type: NIGHT, value: 1_000_000n, recipient: un }, s = { kind: 'shielded', type: shieldedType, value: 100n, recipient: sh };
const kinds: [string, any[], any?][] = [['unshielded', [u]], ...(shieldedType ? [['shielded', [s]], ['both', [u, s]], ['shielded, payFees false', [s], { payFees: false }], ['unshielded, payFees false', [u], { payFees: false }]] as any : [])];
const n: Record<string, number> = { made: 0, sentByItself: 0, submitted: 0, foundByEveryId: 0, ttlRead: 0, ttlRight: 0 };
for (let i = 1; i <= rounds; i++) for (const [name, outputs, options] of kinds) {
  try {
    const t = Date.now(), { tx } = await a.api.makeTransfer(outputs, options), took = Date.now() - t; n.made++;
    const f = LedgerTransaction.fromBytes('v9' as any, 'Finalized' as any, Buffer.from(tx, 'hex')), raw: any = (f as any).deserialize({ v9: Transaction });
    if (!raw.intents) { log(`${name} ${i}: made in ${secs(took)}, ${tx.length / 2} bytes; no intent in it, so no ttl (without the fee only; cg.transfer always asks for the fee)`); continue; }
    const info = sdk.inspect(f);
    const parts = [...(raw.intents ?? [])].map(([seg, x]: any) => `segment ${seg}: ${[x.guaranteedUnshieldedOffer && `guaranteed unshielded ${x.guaranteedUnshieldedOffer.outputs.length}`, x.fallibleUnshieldedOffer && `fallible unshielded ${x.fallibleUnshieldedOffer.outputs.length}`, x.dustActions && 'dust'].filter(Boolean).join(', ')}`);
    if (raw.guaranteedOffer) parts.push(`guaranteed shielded ${raw.guaranteedOffer.outputs.length}`); if (raw.fallibleOffer?.size) parts.push(`fallible shielded in ${[...raw.fallibleOffer.keys()]}`);
    const ttl = info.ttl === undefined ? 'none' : secs(info.ttl - t); if (info.ttl !== undefined) { n.ttlRead++; if (Math.abs(info.ttl - t - LACE_TTL_MS) < took + 2000) n.ttlRight++; }
    log(`${name} ${i}: made in ${secs(took)}, ${tx.length / 2} bytes, ${info.txIds.length} id(s), ttl ${ttl} from asking; ${parts.join('; ')}`);
    if (options?.payFees === false) { log('  not submitted (no fee in it)'); continue; }
    await sleep(20_000); const before = (await chain.observe(info.txIds)).found; if (before) n.sentByItself++; log(`  20 s later, not submitted: ${before ? `ON CHAIN ${before.status}` : 'not on chain'}`);
    const t1 = Date.now(); let answered = 0; const sub = a.api.submitTransaction(tx).then(() => { answered = Date.now(); }); let found: any = null; for (; !found && Date.now() - t1 < 90_000;) { found = (await chain.observe(info.txIds)).found; if (!found) await sleep(500); }
    const seen = Date.now() - t1; n.submitted++; const each = await Promise.all(info.txIds.map(async (id) => (await chain.observe([id])).found?.status ?? 'NOT FOUND')); if (each.every((x) => x === 'SucceedEntirely')) n.foundByEveryId++;
    await Promise.race([sub, sleep(60_000)]); log(`  submitted: on the indexer after ${secs(seen)}; by each id: ${each.join(', ')}; segments ${JSON.stringify(found?.segments)}; the wallet answered after ${answered ? secs(answered - t1) : 'more than 60 s'}`);
    await a.w.wallet.waitForSyncedState();
  } catch (e) { log(`  FAILED ${name} ${i}: ${String((e as Error)?.stack ?? e).slice(0, 600)} ${String((e as any)?.cause ?? '').slice(0, 200)}`); }
}
log(`checks: ${JSON.stringify(n)}`);
const file = opt('--log'); if (file) fs.writeFileSync(file, `${out.join('\n')}\n`);
process.exit(0);
