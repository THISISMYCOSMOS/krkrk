// I297: every answer with sendAgain true, by the sentence it carries: may a program that calls again by itself do so (`again`), or does something have to happen first (advice.first)? The producers of
// start/advice.ts are asked everything they can be asked, and what comes out has to be this table, both ways. Then REFERENCE, START-NODE and the sentences for a program (start/program.ts).
// What the answers do when a program follows the rule of START-NODE is played in test/node.unit.ts.   node test/first.unit.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ADVICE_CODES, BackupFirstError, NOTE, SAY, adviceForDeployError, adviceForDeployment, adviceForError, adviceForOutcome, adviceForPayment, adviceForPaymentError, adviceForPrecheck, adviceForWallet, authorityAdvice, backupAdvice, stepsAdvice, textOf,
  type Advice, type AdviceCode, type AdviceContext, type First } from '../start/advice.ts';
import { AccountChangedError, WalletSilentError } from '../start/account.ts';
import { SDK_ERRORS } from '../start/sdk-errors.ts';
import { PROGRAM } from '../start/program.ts';
import { CallCancelledError, CallNotStoredError, InvariantError, JournalValueError, NotSentError, PendingCallError, RefusedCallLandedError, TooLateError, WalletRefusedError, type Outcome } from '../src/browser.ts';

const ok = (m: string) => console.log(`ok ${m}`);
type Key = keyof typeof SAY;
/** code or code/sentence -> what a program does: 'again' (it passes by itself, or by the next call), or what comes first. */
const TABLE: Record<string, First | 'again'> = {
  // of a request
  'not-sent': 'again', 'not-sent/notSentWhy': 'again', 'not-sent/tooLate': 'again', 'not-sent/walletSyncing': 'again', 'refused-landed/refusedLandedOther': 'again', 'did-not-land': 'again', 'did-not-land/neverSent': 'again', 'node-refused': 'again',
  'checking/carriedUnsent': 'again', // the same transaction is sent on
  'network-down': 'again', 'network-down/proverDown': 'again', 'network-down/proverBusy': 'again', 'network-down/indexerDown': 'again', 'network-down/filesDown': 'again', 'network-down/walletSyncs': 'again',
  'changed-elsewhere': 'again', // VaultRaceError: the next call reads the value anew
  cancelled: 'person',
  'storage-full/fullNotSent': 'space',
  'previous-call-open/refusedNotOnNow': 'again', // (I542: the same transaction is sent on)
  'previous-done': 'again', // (a row of onChange)
  // of the wallet
  'wallet-refused': 'wallet', 'wallet-refused/notApproved': 'wallet', 'wallet-refused/handOverRefused': 'wallet', 'wallet-refused/refusedOrStopped': 'wallet', 'wallet-locked/lockedNotSent': 'wallet', 'wallet-locked/lockedRefused': 'wallet', 'not-enough-funds/fundsRefused': 'wallet',
  'wallet-locked/accountUnknown': 'wallet', 'wallet-disconnected': 'wallet', 'wallet-disconnected/connectAgain': 'wallet', 'wallet-permission/siteRemoved': 'wallet', 'not-enough-funds': 'wallet', 'not-enough-funds/noDustNow': 'wallet',
  'other-account/accountChanged': 'wallet', 'other-network/walletNetwork': 'wallet', 'other-network/walletOtherNetwork': 'wallet',
  // of the backup
  'backup-first': 'backup', 'backup-first/confirmFirst': 'backup', 'backup-first/fileFirst': 'backup', 'backup-first/fileNotSaved': 'backup', 'backup-first/fileNow': 'backup', 'backup-first/storeLost': 'backup',
  'backup-first/folderFirstAllow': 'backup', 'backup-first/folderLost': 'backup', 'backup-first/notWritten': 'again',
  'changed-elsewhere/otherDevice': 'takeOver', 'changed-elsewhere/apart': 'takeOver', 'changed-elsewhere/otherLost': 'takeOver',
  // of steps, a deployment, a payment, a change of the authority key
  'steps-left': 'again',
  'did-not-land/deployGone': 'again', 'did-not-land/deployNeverSent': 'again', 'node-refused/deployNodeRefused': 'again', 'wallet-refused/deployRefused': 'wallet', 'wallet-refused/deployRefusedOrStopped': 'wallet', 'wallet-refused/deployHandOverRefused': 'wallet', // (the same transaction goes again)
  'checking/deployCarried': 'again', // (the same transaction is sent on)
  'did-not-land/payGone': 'again', 'node-refused/payNodeRefused': 'again', 'wallet-refused/payRefused': 'wallet', 'checking/paySendOn': 'again', // the same transaction is sent on
  'authority-not-replaced': 'again', 'authority-refused': 'person',
};

const c: AdviceContext = { lang: 'en', scope: 'me', recover: async () => {} };
type Said = { advice: Advice; sendAgain: boolean };
/** Which sentence it is: SAY's own holes ({at}, {name}...) stand for anything. */
const patterns = Object.entries(SAY).map(([k, v]) => [k as Key, new RegExp(`^${v.en.replace(/ ?\([^()]*\{name\}\)/, '').replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\w+\}/g, '.*')}`)] as const);
const whatOf = (a: Advice): string => { if (a.text.startsWith(textOf(a.code, 'en').split('{')[0])) return a.code; const k = patterns.filter(([, re]) => re.test(a.text)).sort((x, y) => SAY[y[0]].en.length - SAY[x[0]].en.length)[0]; assert.ok(k, `${a.code}: whose sentence is this? ${a.text}`); return `${a.code}/${k[0]}`; };

{ // everything the producers say
  const seen = new Map<string, First | 'again'>(), hear = (r: Said | undefined, by: string) => {
    if (!r) return; if (!r.sendAgain) return; const k = whatOf(r.advice), is = r.advice.first ?? 'again';
    assert.ok(k in TABLE, `${by}: "${k}" may be sent again and is not in the table`); assert.equal(is, TABLE[k], `${by}: ${k}: ${r.advice.text}`); seen.set(k, is);
  };
  const OUT: Outcome[] = ['stored', 'dropped', 'pending', 'offline', 'undecidable', 'conflict', 'busy', 'unreadable', 'foreign'];
  const reasons = [undefined, 'refused-until-ttl', 'node-refused', 'hand-over-refused', 'carried-unsent', 'invariant', 'no-wallet-answer', 'not-on-chain', 'resent', 'double-landing', 'refused-landed', 'landed-untold', 'cross-era', 'never-sent'];
  const flags = [{}, { refused: true }, { refused: true, node: true }, { node: true }, { refused: true, aside: true }, { plain: true }, { passed: true }, { refused: true, passed: true }];
  const faults = [undefined, 'VaultNetworkError', 'VaultOfflineError', 'QuotaExceededError', 'VaultOutdatedError'];
  for (const outcome of OUT) for (const reason of reasons) for (const f of flags) for (const fault of faults) {
    const d = { ...f, ...(reason ? { reason } : {}), ...(fault ? { fault } : {}) }, by = `${outcome} ${JSON.stringify(d)}`;
    hear(adviceForOutcome(outcome, 'me', c, d), by); hear(adviceForDeployment({ outcome, address: 'a1', ...d }, c), `deployment ${by}`); hear(adviceForPayment({ outcome, ...d }, c), `payment ${by}`);
  }
  for (const stop of ['disconnected', 'lost', 'removed', 'locked', 'network', 'no-dust', 'indexer'] as const) hear(adviceForPrecheck(stop, c, 'preprod'), `precheck ${stop}`);
  // what an error can be: the wallet's own words, the classes of this package, what the SDK and a browser throw
  const named = (name: string, more: object = {}) => Object.assign(new Error(name), { name }, more), wallet = (code: string, reason = 'x') => Object.assign(new Error(reason), { type: 'DAppConnectorAPIError', code, reason });
  const said = [...['Rejected', 'PermissionRejected', 'Disconnected', 'InvalidRequest', 'InsufficientFunds', 'InternalError'].map((x) => wallet(x)), wallet('Rejected', 'Wallet is locked'), wallet('InvalidRequest', 'Unauthorized'), wallet('InvalidRequest', 'No account is connected'),
    wallet('InternalError', 'Wallet is not synced'), wallet('InternalError', 'Network ID mismatch')];
  for (const code of ['Rejected', 'Disconnected', 'InvalidRequest', 'InternalError']) for (const words of ['wallet is locked', 'unlock the wallet', 'not synced', 'still syncing', 'network id mismatch', 'wrong network', 'unauthorized']) said.push(wallet(code, words));
  for (const e of said) for (const submitting of [false, true]) hear(adviceForWallet(e, c, submitting), `wallet ${e.code} ${e.message} ${submitting}`);
  const e1: any = { id: 'r1', circuitId: 'vote', scope: 'me', phase: 'submitted', refused: '2026-12-22T00:00:00.000Z' }, settled = (outcome: Outcome, more: object = {}): any => ({ key: 'k', entry: e1, outcome, detail: '', ms: 1, journal: 'kept', ...more });
  const causes: unknown[] = [undefined, ...said, new Error('no idea'), new TypeError('Failed to fetch'), new Error('failed assert: closed'), new Error('expected header tag'), new CallCancelledError(e1), new AccountChangedError('mn_addr1'), new WalletSilentError(), new JournalValueError('x', 'a function'),
    ...['VaultNetworkError', 'VaultStateMissingError', 'VaultStateMismatchError', 'VaultRaceError', 'VaultOfflineError', 'VaultConfigError', 'VaultSigningKeysOffError', 'VaultSecretError', 'NoAnswerError', 'TimeoutError', 'TurnCancelledError', 'QuotaExceededError', 'SecurityError', 'ChunkLoadError', 'ProviderFailedError',
      'InsufficientFunds', 'VaultOutdatedError'].map((n) => named(n)), named('ProviderFailedError', { method: 'proveTx', cause: new TypeError('fetch failed') }), ...Object.keys(SDK_ERRORS).flatMap((n) => [{}, { status: 400 }, { status: 503 }].map((more) => named(n, more)))];
  const errors = causes.flatMap((cause) => [cause, new NotSentError('x', { cause })]).concat(new TooLateError(0, 'wallet'), new WalletRefusedError(wallet('Rejected') as any, e1, 'kept', undefined, ''), new WalletRefusedError(wallet('Rejected', 'Wallet is locked') as any, e1, 'kept', undefined, ''), new InvariantError('I1', 'x'));
  for (const outcome of OUT) for (const reason of reasons) { errors.push(new CallNotStoredError(e1, outcome, '', undefined, { reason } as any)); for (const sameRequest of [true, false, undefined]) errors.push(new PendingCallError(e1, 'x', settled(outcome, { reason, sameRequest })), new RefusedCallLandedError(e1, settled(outcome, { reason, sameRequest }))); }
  for (const e of errors) { const by = `error ${(e as any)?.name}: ${(e as any)?.cause?.message ?? (e as any)?.message}`; hear(adviceForError(e, c), by); hear(adviceForDeployError(e, c, 'a1'), `deployment ${by}`); hear(adviceForPaymentError(e, c), `payment ${by}`); }
  // the backup: every sentence that start/backup.ts gives to a request it stops
  const backup = readFileSync(new URL('../start/backup.ts', import.meta.url), 'utf8'), stops = new Set([...backup.matchAll(/code: '(backup-first|changed-elsewhere|backup-gap)'(?:, what: '(\w+)'| *\})/g)].map((m) => `${m[1]} ${m[2] ?? ''}`));
  for (const s of [...stops, 'changed-elsewhere apart', 'changed-elsewhere otherLost']) { const [code, what] = s.split(' '); if (['notYours', 'notShared', 'noFolderChosen', 'pressAgain'].includes(what)) continue; // (answers of forgetBackup() and of the backup button, not of a request)
    hear(adviceForError(new BackupFirstError(backupAdvice(code as AdviceCode, c, (what || undefined) as Key | undefined), true), c), `backup ${s}`); }
  hear({ advice: stepsAdvice(c, 'left', 1, 3), sendAgain: true }, 'steps'); // start/steps.ts row(); (its call that was held for another request, 'already-done', goes at the next one: that was told)
  for (const code of ['authority-not-replaced', 'authority-refused', 'previous-done'] as const) hear({ advice: authorityAdvice(code, c), sendAgain: true }, code); // (start/authority.ts, start/index.ts)
  assert.deepEqual(Object.keys(TABLE).filter((k) => !seen.has(k)), [], 'in the table, and nobody says it');
  // what waits for a person has it too, where the flag is false already (I273)
  assert.deepEqual((({ advice, sendAgain }) => [advice.first, sendAgain])(adviceForError(new BackupFirstError(backupAdvice('backup-gap', c), true), c)), ['person', false]);
  for (const k of ['checking', 'offline', 'saved', 'app-config', 'contract-refused', 'previous-call-open'] as const) assert.equal(authorityAdvice(k, c).first, undefined, `${k}: nothing a program could wait for`);
  ok(`I297: ${seen.size} sentences may be sent again; ${[...seen.values()].filter((x) => x === 'again').length} of them by a program itself, the others say what comes first`);
}

{ // the documents say the same
  const byCode = new Map<string, Set<string>>(); for (const [k, v] of Object.entries(TABLE)) { const code = k.split('/')[0]; byCode.set(code, (byCode.get(code) ?? new Set()).add(v)); }
  for (const f of ['docs/REFERENCE.md', 'docs/REFERENCE.en.md']) {
    const rows = [...readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').matchAll(/^\| `([a-z-]+)` \|(.*)\| `(?:auto|show)` \| (예|yes|아니요|no|–)(?: \(`([a-zA-Z]+)`\))? \|$/gm)]; assert.ok(rows.length > 70, f);
    for (const [, code, when, yes, first] of rows) { if (first) { assert.ok(yes === '예' || yes === 'yes', `${f}: ${code}`); assert.ok(byCode.get(code)?.has(first), `${f}: ${code} says ${first}, the code says ${[...byCode.get(code) ?? []]}`); if (byCode.get(code)!.has('again')) assert.match(when, /`first`/, `${f}: ${code}: sometimes there is no first, and the row does not say when`); }
      else if (yes === '예' || yes === 'yes') assert.deepEqual([...byCode.get(code) ?? []], ['again'], `${f}: ${code}: "yes" without what comes first`); }
  }
  const firsts = new Set(Object.values(TABLE).filter((x) => x !== 'again'));
  for (const f of ['docs/START-NODE.md', 'docs/START-NODE.en.md']) { const t = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'); assert.deepEqual(new Set([...t.matchAll(/^\| `(\w+)` \|/gm)].map((m) => m[1])), firsts, f); assert.match(t, /`cg\.setUpBackup\(\)`/); assert.match(t, /`cg\.takeOver\(\)`/); }
  ok('REFERENCE says it in both languages, code by code, and START-NODE names what to do for each');
}

{ // a program has no button: every sentence that names one has another for it, except those only a browser's window for a folder or a share sheet can lead to
  const WINDOW = new Set(['pressAgain', 'noFolderChosen', 'folderFirstAllow', 'folderLost', 'folderRefused', 'notShared', 'auto-backup-paused', 'auto-backup-lost', /* any same button, or "if there is no button" */ 'steps-left']);
  const all: [string, Record<'ko' | 'en', string>][] = [...Object.entries(SAY), ...Object.entries(NOTE), ...ADVICE_CODES.map((x) => [x, { ko: textOf(x, 'ko'), en: textOf(x, 'en') }] as [string, Record<'ko' | 'en', string>])];
  for (const [k, v] of all) if (/button/i.test(v.en) || /버튼/.test(v.ko)) assert.ok(WINDOW.has(k) !== k in PROGRAM, `${k}: a program is told to press a button: ${v.en}`);
  for (const [k, v] of Object.entries(PROGRAM)) for (const lang of ['ko', 'en'] as const) { assert.doesNotMatch(v![lang], /button|버튼|누르|눌러|this page|페이지/i, `${k} ${lang}`); assert.ok(all.some(([x]) => x === k), `${k}: no such sentence`); }
  // a sentence that stops a request until something is done names the function that does it
  for (const [k, first] of Object.entries(TABLE)) { const [code, what = code] = k.split('/'); if ((first !== 'backup' && first !== 'takeOver') || WINDOW.has(what) || what === 'fileNotSaved') continue;
    for (const lang of ['ko', 'en'] as const) assert.match(backupAdvice(code as AdviceCode, { ...c, lang, program: PROGRAM }, what === code ? undefined : what as Key).text, /cg\.(setUpBackup|takeOver|makeBackup)\(\)/, `${k} ${lang}`); }
  assert.match(backupAdvice('backup-first', { ...c, program: PROGRAM }, 'notWritten', ['otherWay']).text, /could not be saved first.*backupDir or backupStore.*cg\.continueWithout\(\)/);
  assert.equal(backupAdvice('backup-first', c).text, textOf('backup-first', 'en'), 'a page keeps its own words');
  ok(`I298: the ${Object.keys(PROGRAM).length} sentences for a program: no button in them, and the function to call`);
}
