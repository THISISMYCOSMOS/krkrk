// transfer() on a real devnet (INVARIANTS I183-I186), cut off at every row of its table (docs/product/NEXT-FEATURES.md, 4); results:
// test/logs/transfer-devnet.txt. What is asked each time: did the recipient get it exactly once, and how many presses did it take?
//
//   node test/devnet/transfer.ts run [--rounds 3] [--cells window,made,...] [--log FILE (added to)]     env: SEED_NO, INDEXER, NODE_URL, PROOF
//
// This process is the wallet (the testkit's connector adapter with makeTransfer in Lace's steps, test/devnet/connector.ts), and the
// recipient's wallet, whose balance is the judge. A page is a process with a folder of its own, killed with SIGKILL. The payment goes
// round: unshielded, shielded, both in one. Cells:
//   window    killed while the wallet makes the transaction          made      killed when it was given, before it is written down
//   written   written down, killed before it is handed over          handed    killed right after the wallet took it
//   landed    the same, opened only when it is in a block            silent    never relayed, no answer; pressed again in the same page
//   locked    submitTransaction: Rejected, not relayed; again        elsewhere as written, but a backup is opened on another device
//   gone      never relayed and its TTL over: a new transaction      other     as handed, then pressed with another amount
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { onlyBalances } from '../../src/providers.ts';

const args = process.argv.slice(2), opt = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
function big(this: any, k: string, v: unknown) { return typeof this[k] === 'bigint' ? `${this[k]}n` : v; } // (a library may have given BigInt a toJSON)
const small = (_k: string, v: unknown) => (typeof v === 'string' && /^\d+n$/.test(v) ? BigInt(v.slice(0, -1)) : v);

// ---------------------------------------------------------------- a page: node transfer.ts page <folder> <wallet url> <payment id> <outputs> <step>...
async function page(dir: string, wallet: string, paymentId: string, outputs: any[], steps: string[]) {
  const { INDEXER } = await import('./connector.ts');
  const [{ startCallGuard }, { FileJournalStore, nodeLiveness }, { memoryLocks }, { Level }] = await Promise.all([import('../../start/index.ts'), import('../../src/index.ts'), import('../../vault/index.ts'), import('level' as string)]) as any[];
  const ask = async (p: string, b?: unknown) => { const r = await fetch(wallet + p, { method: 'POST', body: JSON.stringify(b ?? {}, big) }), j: any = await r.json(); if (!r.ok) throw Object.assign(new Error(j.error), j.code ? { type: 'DAppConnectorAPIError', code: j.code, reason: j.error } : {}); return j; };
  const say = (s: string, x: unknown) => console.log(`@ ${s} ${JSON.stringify(x)}`), die = () => { process.kill(process.pid, 'SIGKILL'); return new Promise<never>(() => {}); };
  const k = await ask('/keys'); let kill = '', file = '';
  const api = { getShieldedAddresses: () => ask('/addresses'),
    makeTransfer: async (o: any[], options: any) => { const go = ask('/make', { outputs: o, options }); if (kill === 'window') { await sleep(150); return die(); } const r = await go; if (kill === 'made') return die(); return r; },
    submitTransaction: async (tx: string) => { if (file) { const b = await cg.makeBackup(); if (!b.ok) throw new Error('no backup'); fs.writeFileSync(file, JSON.stringify({ file: await b.file.text(), code: b.code })); } if (kill === 'written') return die(); const go = ask('/submit', { tx, paymentId }); if (kill === 'handed') { await sleep(400); return die(); } await go; } };
  const levels = new Map<string, unknown>(), PW = 'Device-Journal-Pass#2026!', w = { getCoinPublicKey: () => k.coin, getEncryptionPublicKey: () => k.enc, balanceTx: onlyBalances(async () => { throw new Error('not used'); }), submitTx: async () => { throw new Error('not used'); } }; fs.mkdirSync(dir, { recursive: true });
  const quick = steps.find((s) => s.startsWith('margin=')), cg: any = await startCallGuard({ backup: 'remind', providers: { zkConfigProvider: {}, publicDataProvider: {}, proofProvider: {}, walletProvider: w, midnightProvider: w, config: { networkId: 'undeployed', ttlSeconds: 600 } } as any, name: 'pay-dev', indexerUri: INDEXER, lang: 'ko', wallet: api },
    { journal: new FileJournalStore(path.join(dir, 'journal'), PW), transferJournal: new FileJournalStore(path.join(dir, 'payments'), PW), liveness: nodeLiveness(), locks: memoryLocks(), password: () => 'Device-Store-Pass#2026!x', levelFactory: (n: string) => { let l = levels.get(n); if (!l) levels.set(n, l = new Level(path.join(dir, `level-${n}`))); return l; },
      timing: { waitMs: 45_000, ...(steps.includes('hurry') ? { waitMs: 4_000 } : {}), ...(quick ? { ttlMarginMs: Number(quick.slice(7)) } : {}) } });
  say('opened', cg.recovered.filter((r: any) => r.payment).map((r: any) => [r.outcome, r.advice.code, r.sendAgain, r.payment.paymentId === paymentId]));
  for (const [i, s] of steps.entries()) {
    const [what, arg] = s.split('=');
    if (what === 'kill') kill = arg; else if (what === 'backup') file = arg;
    else if (what === 'press' || what === 'more') { const t = Date.now(), r = await cg.transfer({ paymentId, outputs: what === 'more' ? outputs.map((o) => ({ ...o, value: o.value + 1n })) : outputs }); say(`${what}${i}`, [r.ok ? 'paid' : r.status, r.ok ? '' : r.advice.code, r.txId?.slice(0, 8) ?? null, Math.round((Date.now() - t) / 1000)]); if (!r.ok && !['checking', 'saved', 'wallet-refused', 'did-not-land', 'app-bug'].includes(r.advice.code)) console.error((r.error as any)?.stack); }
    else if (what === 'restore') { const f = JSON.parse(fs.readFileSync(arg, 'utf8')), r = await cg.restoreBackup(f.file, f.code); say('restore', [r.ok, r.advice.code]); }
    else if (what === 'gone') { let r: any; for (let n = 0; n < 60 && r?.outcome !== 'dropped'; n++) { await sleep(3000); r = (await cg.recover()).find((x: any) => x.payment); } say('gone', [r?.outcome, r?.advice.code]); }
  }
  cg.stop(); process.exit(0);
}

// ---------------------------------------------------------------- the wallet, the recipient and the cells
const CELLS = ['window', 'made', 'written', 'handed', 'landed', 'silent', 'locked', 'elsewhere', 'other', 'gone'] as const;
async function run(rounds: number, cells: readonly string[]) {
  const { INDEXER, LACE_TTL_MS, NIGHT, devnetThere, wallet } = await import('./connector.ts'), { indexerChain } = await import('../../src/index.ts'), { loadSdk } = await import('../../src/guard.ts');
  const t0 = performance.now(), out: string[] = [], log = (...a: unknown[]) => { const l = `${((performance.now() - t0) / 1000).toFixed(1).padStart(6)}s ${a.join(' ')}`; out.push(l); console.log(l); };
  await devnetThere(); const chain = indexerChain(INDEXER), sdk = await loadSdk(), root = fs.mkdtempSync(path.join(tmpdir(), 'cg-pay-devnet-'));
  const seed = Buffer.from(`pay ${Date.now()}`).toString('hex').slice(0, 40); log(`wallets: starting (recipient ${seed})`); const [a, b] = await Promise.all([wallet(process.env.SEED_NO ?? '3'), wallet(seed, false)]); log('wallets: ready');
  const un = (await b.api.getUnshieldedAddress()).unshieldedAddress, sh = (await b.api.getShieldedAddresses()).shieldedAddress, token = Object.entries(await a.api.getShieldedBalances() as Record<string, bigint>).find(([, v]) => v > 1000n)![0];
  const got = async () => { await b.w.wallet.waitForSyncedState(); return [(await b.api.getUnshieldedBalances() as any)[NIGHT] ?? 0n, (await b.api.getShieldedBalances() as any)[token] ?? 0n] as bigint[]; };
  /** relay: false: the node never sees it. answer: false: the page is never answered. */ const way = { relay: true, answer: true, locked: false }, handed = new Map<string, string[]>(), lost: string[] = []; let given: string[] = [];
  const server = http.createServer(async (req, res) => {
    try {
      let s = ''; for await (const c of req) s += c; const j = JSON.parse(s || '{}', small); let r: any = {};
      if (req.url === '/keys') r = { coin: String(a.w.getCoinPublicKey()), enc: String(a.w.getEncryptionPublicKey()) }; else if (req.url === '/addresses') r = await a.api.getShieldedAddresses();
      else if (req.url === '/make') { r = await a.api.makeTransfer(j.outputs, j.options); given.push(r.tx); }
      else { handed.set(j.paymentId, [...(handed.get(j.paymentId) ?? []), j.tx]); if (way.locked) { res.statusCode = 500; return void res.end(JSON.stringify({ error: 'the wallet is locked', code: 'Rejected' })); } if (way.relay) await a.api.submitTransaction(j.tx); else lost.push(j.tx); if (!way.answer) return; }
      if (!res.writableEnded) res.end(JSON.stringify(r));
    } catch (e) { res.statusCode = 500; res.end(JSON.stringify({ error: String(e).slice(0, 400) })); }
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${(server.address() as any).port}`;
  let bad = 0, n = 0; const sum = [0n, 0n], presses: Record<string, number[]> = {};
  try {
    for (let i = 1; i <= rounds; i++) for (const cell of cells) {
      n++; const id = `${cell}-${i}-${Date.now()}`, kind = n % 3, v = [1_000_000n + BigInt(n), 100n + BigInt(n)], outputs: any[] = [...(kind !== 2 ? [{ kind: 'unshielded', type: NIGHT, value: v[0], recipient: un }] : []), ...(kind !== 1 ? [{ kind: 'shielded', type: token, value: v[1], recipient: sh }] : [])];
      const pg = (dir: string, ...steps: string[]) => new Promise<Record<string, any>>((done) => {
        const p = spawn(process.execPath, [fileURLToPath(import.meta.url), 'page', path.join(root, dir), url, id, JSON.stringify(outputs, big), ...steps], { stdio: ['ignore', 'pipe', 'pipe'], env: process.env }); let o = '', err = '';
        p.stdout.on('data', (d) => { o += d; }); p.stderr.on('data', (d) => { err += d; });
        p.on('close', (code, signal) => { const r: Record<string, any> = { exit: signal ?? code }; for (const l of o.split('\n')) { const m = /^@ (\S+) (.*)$/.exec(l); if (m) r[m[1]] = JSON.parse(m[2]); } if (code || err.trim()) r.error = err.trim().split('\n').slice(0, 4).join(' | ').slice(0, 600); log(`  ${dir}: ${JSON.stringify(r)}`); done(r); });
      });
      const before = await got(); way.relay = way.answer = true; way.locked = false; a.api.ttlMs = LACE_TTL_MS; given = []; const dir = `${cell}${i}`, f = path.join(root, `${dir}.json`); let r: Record<string, any>, first: Record<string, any> = {}, want = 1, making = 1;
      if (cell === 'silent') { way.relay = way.answer = false; setTimeout(() => { way.relay = way.answer = true; }, 0); way.relay = way.answer = false; const p = pg(dir, 'hurry', 'press', 'press', 'press', 'press', 'press', 'press', 'press', 'press'); const off = setInterval(() => { if ((handed.get(id) ?? []).length) { clearInterval(off); setTimeout(() => { way.relay = way.answer = true; }, 1500); } else way.relay = way.answer = false; }, 50); r = await p; clearInterval(off); }
      else if (cell === 'locked') { way.locked = true; first = await pg(dir, 'press'); way.locked = false; r = await pg(dir, 'press'); }
      else if (cell === 'gone') { a.api.ttlMs = 50_000; way.relay = way.answer = false; first = await pg(dir, 'margin=15000', 'hurry', 'press', 'gone'); a.api.ttlMs = LACE_TTL_MS; way.relay = way.answer = true; for (const tx of [...lost]) await a.w.wallet.revertTransaction?.(sdk.fromBytes ? await sdk.fromBytes(Buffer.from(tx, 'hex'), 'v9') : tx).catch(() => {}); making = 2; r = await pg(dir, 'margin=15000', 'press'); }
      else if (cell === 'elsewhere') { first = await pg(dir, `backup=${f}`, 'kill=written', 'press'); r = await pg(`${dir}B`, `restore=${f}`, 'press', 'press'); }
      else { first = await pg(dir, `kill=${cell === 'landed' || cell === 'other' ? 'handed' : cell}`, 'press'); if (cell === 'window' || cell === 'made') making = 2; if (cell === 'landed') await sleep(35_000); r = await pg(dir, ...(cell === 'other' ? ['more'] : []), 'press', ...(cell === 'handed' ? ['press'] : [])); }
      // the judge: the recipient's wallet, and what the chain says of every transaction the wallet made for it
      const need = [kind !== 2 ? v[0] : 0n, kind !== 1 ? v[1] : 0n]; let now = await got(); for (let t = 0; t < 30 && (now[0] - before[0] < need[0] || now[1] - before[1] < need[1]); t++) { await sleep(2000); now = await got(); } await sleep(7000); now = await got();
      const landed = (await Promise.all(given.map(async (tx) => (await chain.observe(sdk.inspect(await sdk.fromBytes!(Buffer.from(tx, 'hex'), 'v9')).txIds)).found))).filter(Boolean).length;
      const said = Object.entries(r).filter(([k]) => k.startsWith('press')).map(([, x]) => x as any[]), won = said.findIndex((x) => x[0] === 'paid' || x[0] === 'already-done') + 1; (presses[cell] ??= []).push(won);
      const once = need.every((x, k) => now[k] - before[k] === x) && landed === want, right = once && won > 0 && (cell === 'silent' ? won >= 2 : won === 1) && given.length <= making && new Set(handed.get(id)).size === (cell === 'gone' ? 2 : 1) && (cell !== 'other' || r.more1?.[1] === 'app-bug' || Object.entries(r).some(([k, x]) => k.startsWith('more') && (x as any[])[1] === 'app-bug'));
      need.forEach((x, k) => { sum[k] += x; }); if (!right) bad++;
      log(`${right ? 'PASS' : 'FAIL'} ${cell} ${i} (${['both', 'unshielded', 'shielded'][kind]}): recipient +${now[0] - before[0]} / +${now[1] - before[1]}, made ${given.length}, handed over ${(handed.get(id) ?? []).length} time(s) as ${new Set(handed.get(id)).size}, in blocks ${landed}; presses after the cut until it was said to be paid: ${won}`); void first;
      await a.w.wallet.waitForSyncedState();
    }
    await sleep(20_000); const end = await got(); if (end[0] !== sum[0] || end[1] !== sum[1]) bad++; log(`${end[0] === sum[0] && end[1] === sum[1] ? 'PASS' : 'FAIL'} the recipient has ${end[0]} and ${end[1]}, asked for ${sum[0]} and ${sum[1]}`);
  } catch (e) { bad++; log(`STOPPED: ${(e as Error)?.stack}`); } finally { server.close(); fs.rmSync(root, { recursive: true, force: true }); }
  log(`transfer on a devnet: ${n} payment(s), ${bad} failed; presses ${JSON.stringify(presses)}`);
  const file = opt('--log'); if (file) fs.appendFileSync(file, `${out.join('\n')}\n`);
  process.exit(bad ? 1 : 0);
}

if (args[0] === 'page') await page(args[1], args[2], args[3], JSON.parse(args[4], small), args.slice(5));
else if (args[0] === 'run') await run(Number(opt('--rounds') ?? 3), opt('--cells')?.split(',') ?? CELLS);
else { console.error(`usage: node test/devnet/transfer.ts run [--rounds 3] [--cells ${CELLS.join(',')}] [--log FILE]`); process.exit(2); }
