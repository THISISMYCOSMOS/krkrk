// The demo page (MASTER-PLAN C11, FINAL-PLAN ⑤ U4): left = in-memory store + plain SDK, right = vault + call-guard,
// on one in-page fake chain. Runs fully in the browser; nothing leaves the page. URL: ?dev=a|b&acct=acct-1&lang=ko|en&role=user|operator
import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { callView, deviceView, type CallModel, type Lang, type Role } from '../ui/core/index.ts';
import { useCallGuard, StatusBanner, DecisionDialog, useCloseWarning, BackupPanel, type ActOptions } from '../ui/react/index.ts';
import { browserBundle } from '../support/browser.ts';
import { DemoChain } from './chain.ts';
import { leftDevice, rightDevice, JOURNAL_PW, CONTRACT, LEFT_ID, RIGHT_ID, type RightDevice } from './stack.ts';

const q = new URLSearchParams(location.search);
const DEV = q.get('dev') ?? 'a';
const LANG: Lang = q.get('lang') === 'en' ? 'en' : 'ko';
const chain = new DemoChain();
(window as any).demoChain = chain; // for the Playwright scenarios (test/ui/scenarios): read-only checks and the knobs

// Demo page text (not product copy: the product copy is ui/core/copy.ts, used by the components).
const D = {
  ko: {
    title: 'call-guard 시연', device: '기기', account: '계정', role: '보는 사람', user: '사용자', operator: '운영자',
    left: '왼쪽: 인메모리 저장 + 일반 SDK', right: '오른쪽: vault + call-guard',
    mine: '이 기기에 저장된 내 투표', onChain: '체인에 반영된 투표', vote: '투표하기',
    leftIdle: '준비됐어요.', leftBusy: '보내는 중이에요.', leftDone: '완료됐어요.', leftError: '오류:',
    knobs: '시연용 체인 조작 (앱의 일부가 아님)', slow: '블록이 늦게 나옴', offline: '인덱서 끊김', partial: '다음 거래는 일부만 반영', swallow: '다음 거래는 받기만 하고 버림',
    plus5: '체인 시간 +5분', pastTtl: '유효 시간 넘기기', otherTab: '다른 창에서 투표', otherWrite: '다른 창에서 값 바꾸기',
    wrongPw: '일지를 틀린 비밀번호로 다시 열기', switchAcct: '계정 바꾸기', reset: '처음부터', toB: '기기 B 열기', toA: '기기 A 열기',
    pwPrompt: '일지 비밀번호를 입력해 주세요.', pwOk: '열기', other: '이 기기의 다른 항목', backup: '백업과 복원', loading: '여는 중이에요.',
  },
  en: {
    title: 'call-guard demo', device: 'Device', account: 'Account', role: 'Viewer', user: 'User', operator: 'Operator',
    left: 'Left: in-memory store + plain SDK', right: 'Right: vault + call-guard',
    mine: 'My votes saved on this device', onChain: 'Votes on the chain', vote: 'Vote',
    leftIdle: 'Ready.', leftBusy: 'Sending.', leftDone: 'Done.', leftError: 'Error:',
    knobs: 'Demo chain controls (not part of the app)', slow: 'Blocks come late', offline: 'Indexer down', partial: 'Next tx applies only in part', swallow: 'Next tx is accepted, then lost',
    plus5: 'Chain time +5 min', pastTtl: 'Go past the TTL', otherTab: 'Vote from another tab', otherWrite: 'Change the value from another tab',
    wrongPw: 'Reopen the journal with a wrong password', switchAcct: 'Switch account', reset: 'Start over', toB: 'Open device B', toA: 'Open device A',
    pwPrompt: 'Enter the journal password.', pwOk: 'Open', other: 'Other items on this device', backup: 'Backup and restore', loading: 'Opening.',
  },
}[LANG];

function useTick(ms: number) { const [n, set] = useState(0); useEffect(() => { const t = setInterval(() => set((x) => x + 1), ms); return () => clearInterval(t); }, [ms]); return n; }

function Left() {
  const dev = useMemo(() => leftDevice(chain), []);
  const [status, setStatus] = useState<{ s: 'idle' | 'busy' | 'done' | 'error'; e?: string }>({ s: 'idle' });
  const [mine, setMine] = useState(0);
  const tick = useTick(400);
  useEffect(() => { dev.count().then(setMine); }, [tick, dev]);
  const vote = async () => {
    setStatus({ s: 'busy' });
    try { await dev.vote(); setStatus({ s: 'done' }); } catch (e) { setStatus({ s: 'error', e: String((e as Error)?.message ?? e).slice(0, 120) }); }
  };
  return (
    <section className="col" data-side="left">
      <h2>{D.left}</h2>
      <p>{D.mine}: <b data-count="left-mine">{mine}</b></p>
      <p>{D.onChain}: <b data-count="left-chain">{chain.votes(CONTRACT, LEFT_ID)}</b></p>
      <p data-left-status={status.s}>{status.s === 'idle' ? D.leftIdle : status.s === 'busy' ? D.leftBusy : status.s === 'done' ? D.leftDone : `${D.leftError} ${status.e}`}</p>
      <button type="button" data-action="left-vote" disabled={status.s === 'busy'} onClick={vote}>{D.vote}</button>
    </section>
  );
}

function RightPane(p: { dev: RightDevice; role: Role; account: string; onAskPassword: () => void; onSwitchAccount: () => void }) {
  const { dev, role } = p;
  const [applying, setApplying] = useState(false);
  const screen = useCallGuard({
    guard: dev.guard, key: dev.key, call: dev.call, events: dev.bus.subscribe, lang: LANG, importBlocking: applying,
    watch: { minMs: 300, maxMs: 1500, offlineMs: 1000 },
    onAskPassword: p.onAskPassword, onSwitchAccount: p.onSwitchAccount, onDoctorBundle: () => { void saveBundle(dev); },
  });
  useCloseWarning(screen.models, { lang: LANG });
  const tick = useTick(400);
  const [facts, setFacts] = useState<{ mine: number; meta: 'present' | 'absent' | 'tombstone'; pending: boolean }>({ mine: 0, meta: 'absent', pending: false });
  useEffect(() => {
    let live = true;
    (async () => {
      const [mine, meta, pend] = await Promise.all([dev.count(), dev.meta(), dev.guard.pending().catch(() => ({ entries: [] as any[] }))]);
      if (live) setFacts({ mine, meta: !meta ? 'absent' : meta.tombstone ? 'tombstone' : 'present', pending: pend.entries.some((e: any) => e.key === dev.key) });
    })().catch(() => {});
    return () => { live = false; };
  }, [tick, dev]);
  const device = deviceView({ unlocked: true, meta: facts.meta, pendingEntry: facts.pending }, { lang: LANG, role });
  const backupRef = useRef<HTMLDivElement>(null);
  const toBackup = (field: string) => backupRef.current?.querySelector<HTMLInputElement>(`[data-field="${field}"]`)?.focus();
  const others = screen.models.slice(1);
  return (
    <section className="col" data-side="right">
      <h2>{D.right}</h2>
      <p>{D.mine}: <b data-count="right-mine">{facts.mine}</b></p>
      <p>{D.onChain}: <b data-count="right-chain">{chain.votes(CONTRACT, RIGHT_ID)}</b></p>
      <p data-device-state={device.state}>{device.message}</p>
      <StatusBanner view={screen.view} onAction={(id) => screen.act(id)} />
      {role === 'operator' ? <DecisionDialog model={screen.model} lang={LANG} act={screen.act} deviceEmpty={facts.meta !== 'present'} onImportBackup={() => toBackup('backup-file')} onBackup={() => toBackup('export-password')} /> : null}
      {others.length ? (
        <div data-part="other-keys">
          <h3>{D.other}</h3>
          {others.map((m) => (
            <div key={m.key} data-key={m.key.slice(0, 12)}>
              <OtherKey model={m} act={screen.act} role={role} />
            </div>
          ))}
        </div>
      ) : null}
      <div ref={backupRef}>
        <h3>{D.backup}</h3>
        <BackupPanel port={dev.backup} lang={LANG} role={role} onApplyingChange={setApplying} fileName={`call-guard-backup-${DEV}.json`} />
      </div>
    </section>
  );
}

/** What an app does with "진단 파일 만들기": the support bundle (no private state in it), saved as a file. */
async function saveBundle(dev: RightDevice) {
  const p = await dev.guard.pending();
  const b = await browserBundle({ g: window, callGuardVersion: 'demo', entries: p.entries, unreadable: p.unreadable });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(b, null, 2)], { type: 'application/json' })); a.download = 'call-guard-diagnostics.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

function OtherKey(p: { model: CallModel; act: (id: any, o?: ActOptions) => void; role: Role }) {
  const view = callView(p.model, { lang: LANG });
  return (
    <>
      <StatusBanner view={view} onAction={(id) => p.act(id, { key: p.model.key })} />
      {p.role === 'operator' ? <DecisionDialog model={p.model} lang={LANG} act={p.act} /> : null}
    </>
  );
}

function Knobs(p: { dev?: RightDevice; onWrongPassword: () => void; onSwitchAccount: () => void }) {
  useTick(400);
  const k = chain.knobs;
  const box = (name: keyof typeof k, label: string) => (
    <label><input type="checkbox" data-knob={name} checked={k[name]} onChange={(e) => chain.set({ [name]: e.target.checked })} /> {label}</label>
  );
  return (
    <section className="knobs">
      <h2>{D.knobs}</h2>
      {box('slow', D.slow)} {box('offline', D.offline)} {box('partial', D.partial)} {box('swallow', D.swallow)}
      <div>
        <button type="button" data-knob="plus5" onClick={() => chain.advance(5 * 60_000)}>{D.plus5}</button>
        <button type="button" data-knob="past-ttl" onClick={() => chain.advancePastTtl(60_000)}>{D.pastTtl}</button>
        <button type="button" data-knob="other-tab" onClick={() => { p.dev?.otherTabCall().catch(() => {}); }}>{D.otherTab}</button>
        <button type="button" data-knob="other-write" onClick={() => { p.dev?.otherTabWrite().catch(() => {}); }}>{D.otherWrite}</button>
        <button type="button" data-knob="wrong-password" onClick={p.onWrongPassword}>{D.wrongPw}</button>
        <button type="button" data-knob="switch-account" onClick={p.onSwitchAccount}>{D.switchAcct}</button>
      </div>
    </section>
  );
}

function App() {
  const [account, setAccount] = useState(q.get('acct') ?? 'acct-1');
  const [journalPassword, setJournalPassword] = useState(JOURNAL_PW);
  const [role, setRole] = useState<Role>(q.get('role') === 'operator' ? 'operator' : 'user');
  const [dev, setDev] = useState<RightDevice | undefined>();
  const [asking, setAsking] = useState(false);
  const [pw, setPw] = useState('');
  useEffect(() => {
    let live = true; setDev(undefined);
    rightDevice({ device: DEV, account, journalPassword, chain }).then((d) => { if (live) setDev(d); }, (e) => console.error('[demo] right device', e));
    return () => { live = false; };
  }, [account, journalPassword]);
  const other = account === 'acct-1' ? 'acct-2' : 'acct-1';
  return (
    <main>
      <h1>{D.title}</h1>
      <p>
        {D.device} {DEV.toUpperCase()} · {D.account} <span data-account={account}>{account}</span> · {D.role}{' '}
        <label><input type="radio" name="role" data-role="user" checked={role === 'user'} onChange={() => setRole('user')} /> {D.user}</label>{' '}
        <label><input type="radio" name="role" data-role="operator" checked={role === 'operator'} onChange={() => setRole('operator')} /> {D.operator}</label>
      </p>
      <div className="cols">
        <Left />
        {dev ? <RightPane key={`${account}|${journalPassword}`} dev={dev} role={role} account={account} onAskPassword={() => setAsking(true)} onSwitchAccount={() => setAccount(other)} />
          : <section className="col" data-side="right"><h2>{D.right}</h2><p>{D.loading}</p></section>}
      </div>
      {asking ? (
        <form className="password" data-part="password-prompt" onSubmit={(e) => { e.preventDefault(); setAsking(false); setJournalPassword(pw); setPw(''); }}>
          <p>{D.pwPrompt}</p>
          <input type="password" data-field="journal-password" value={pw} onChange={(e) => setPw(e.target.value)} />
          <button type="submit" data-action="journal-password-ok">{D.pwOk}</button>
        </form>
      ) : null}
      <Knobs dev={dev} onWrongPassword={() => setJournalPassword('wrong-journal-word-7q')} onSwitchAccount={() => setAccount(other)} />
      <p><a href={`?dev=${DEV === 'a' ? 'b' : 'a'}&lang=${LANG}`} data-link="device">{DEV === 'a' ? D.toB : D.toA}</a></p>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
console.log('[demo] ready');
