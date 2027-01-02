// The outer page: the chain, the two devices (one iframe each) and the buttons that drive both at once.
// "앱 끄기" removes the iframes: their JavaScript, timers and locks end at once, as when a tab is killed. What each
// app had written to IndexedDB stays, and the chain here goes on.
import { useEffect, useReducer, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CompareChain, type Choice, type Ledger, type Side, type Stage } from './chain.ts';

interface Seen { mine: Choice | null; journal: number; busy: boolean; state: string }
const SIDES: Side[] = ['plain', 'guarded'];
const NAME: Record<Side, string> = { plain: '일반 앱', guarded: 'call-guard 적용 앱' };
const WORD: Record<Choice, string> = { yes: '찬성', no: '반대' };
const FRESH: Seen = { mine: null, journal: 0, busy: false, state: '' };
const newRun = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => b.toString(16).padStart(2, '0')).join('');

/** Databases of runs that are over (reset, reloaded page). */
async function sweep(run: string) {
  try { for (const d of await indexedDB.databases()) if (d.name?.includes('compare-') && !d.name.includes(run)) indexedDB.deleteDatabase(d.name); } catch { /* a browser without databases(): they stay */ }
}

const STEPS = ['증명', '블록 대기', '기기 저장'];
/** Steps done (0..3) and whether the next one is running. */
function progress(stage: Stage, l: Ledger, seen: Seen, on: boolean, reveal: boolean) {
  const landed = reveal ? !!l.revealed : !!l.commitment;
  const saved = landed && !!seen.mine && !seen.busy;
  const done = saved ? 3 : landed ? 2 : stage === 'block' ? 1 : 0;
  return { done, live: done === 1 || (on && (stage === 'proving' || (done === 2 && seen.busy))) };
}

function Device(p: { side: Side; run: string; boot: number; on: boolean; seen: Seen; chain: CompareChain; reveal: boolean; frame: (el: HTMLIFrameElement | null) => void }) {
  const { side, seen, on } = p;
  const l = p.chain.ledger(side), pr = progress(p.chain.stage[side], l, seen, on, p.reveal);
  const lost = !!l.commitment && !seen.mine && !(on && seen.busy) && (on ? seen.state !== '' : side === 'plain');
  const ok = !!l.commitment && !!seen.mine;
  return (
    <section className="device" data-side={side} data-on={on} data-lost={lost || undefined}>
      <h2>{NAME[side]}</h2>
      <ol className="steps">{STEPS.map((s, i) => <li key={s} data-s={i < pr.done ? 'done' : i === pr.done && pr.live ? 'live' : undefined}>{s}</li>)}</ol>
      <div className="screen">
        {on ? <iframe key={p.boot} ref={p.frame} title={NAME[side]} src={`./${side}.html#${side}-${p.run}${p.reveal ? '-reveal' : ''}`} /> : <p>꺼짐</p>}
      </div>
      <table>
        <tbody>
          <tr><th>체인</th><td data-cell="chain">{l.revealed ? `공개된 표: ${WORD[l.revealed]}` : l.commitment ? '봉인된 표 1건' : p.chain.stage[side] === 'block' ? '블록 대기 중' : '없음'}</td></tr>
          <tr><th>기기의 내 표</th><td data-cell="mine" data-bad={lost || undefined}>{seen.mine ? WORD[seen.mine] : '없음'}</td></tr>
          <tr><th>기기의 일지</th><td data-cell="journal">{side === 'plain' ? '기능 없음' : seen.journal ? `진행 중 ${seen.journal}건` : '비어 있음'}</td></tr>
        </tbody>
      </table>
      <p className="verdict" data-v={lost ? 'bad' : ok ? 'good' : undefined}>
        {p.reveal && !seen.busy && l.commitment ? (l.revealed ? '집계 포함' : '공개 불가, 집계 제외') : lost ? '체인에는 투표, 기기에는 없음' : ok ? '체인과 기기 일치' : '\u00a0'}
      </p>
    </section>
  );
}

function Page() {
  const [run, setRun] = useState(newRun);
  const [chain, setChain] = useState(() => new CompareChain());
  const [on, setOn] = useState(true);
  const [boot, setBoot] = useState(0);
  const [reveal, setReveal] = useState(false);
  const [seen, setSeen] = useState<Record<Side, Seen>>({ plain: FRESH, guarded: FRESH });
  const frames = useRef<Record<Side, HTMLIFrameElement | null>>({ plain: null, guarded: null });
  const [, redraw] = useReducer((x: number) => x + 1, 0);
  useEffect(() => { void sweep(run); }, [run]);
  useEffect(() => { const t = setInterval(() => { chain.sync(); redraw(); }, 150); return () => clearInterval(t); }, [chain]);
  useEffect(() => {
    const hear = async (e: MessageEvent) => {
      const m = e.data;
      const side = SIDES.find((s) => frames.current[s]?.contentWindow === e.source);
      if (!side || m?.run !== run) return;
      if (m.report) { setSeen((x) => ({ ...x, [side]: m.report })); return; }
      const from = e.source as Window;
      let a: object;
      try { a = { re: m.id, value: await chain.serve(side, m.op, m.args) }; } catch (err) { a = { re: m.id, error: String((err as Error).message) }; }
      if (frames.current[side]?.contentWindow === from) from.postMessage(a, '*');
    };
    addEventListener('message', hear);
    return () => removeEventListener('message', hear);
  }, [chain, run]);

  /** An order to both apps; they count as busy from here on (their own report follows). */
  const send = (o: { do: string; [k: string]: unknown }) => {
    if (o.do !== 'phase') setSeen((x) => ({ plain: { ...x.plain, busy: true }, guarded: { ...x.guarded, busy: true } }));
    for (const s of SIDES) frames.current[s]?.contentWindow?.postMessage(o, '*');
  };
  const off = () => { for (const s of SIDES) chain.off(s); setOn(false); setSeen((x) => ({ plain: { ...x.plain, busy: false, state: '' }, guarded: { ...x.guarded, busy: false, state: '' } })); };
  const start = () => { setBoot((b) => b + 1); setOn(true); };
  const reset = () => { setRun(newRun()); setChain(new CompareChain()); setSeen({ plain: FRESH, guarded: FRESH }); setReveal(false); start(); };
  const open = () => { setReveal(true); send({ do: 'phase', phase: 'reveal' }); send({ do: 'reveal' }); };

  const stages = SIDES.map((s) => chain.stage[s]), ledgers = SIDES.map((s) => chain.ledger(s));
  const ready = SIDES.every((s) => seen[s].state), busy = SIDES.some((s) => seen[s].busy), voted = ledgers.some((l) => l.commitment);
  const finished = reveal && ready && !busy;
  let note: string, buttons;
  if (!on) {
    note = stages.includes('block') ? '두 앱 꺼짐 · 체인은 계속 진행 중' : voted ? '두 앱 꺼짐 · 투표는 체인에 포함됨' : '두 앱 꺼짐 · 보낸 것 없음';
    buttons = <button id="on" className="main" onClick={start}>두 앱 다시 켜기</button>;
  } else if (!ready) { note = '앱 여는 중'; buttons = <button className="main" disabled>잠시 대기</button>;
  } else if (reveal) { note = finished ? '표 공개 끝남' : '표 공개 중'; buttons = finished ? <button id="again" className="main" onClick={reset}>처음부터 다시</button> : <button className="main" disabled>표 공개 중</button>;
  } else if (busy) {
    note = stages.includes('proving') ? '증명 중 · 아직 보낸 것 없음' : stages.includes('block') ? '블록 대기 중 · 보냈지만 기기에 저장 전' : '결과 확인 중';
    buttons = <button id="off" className="main danger" onClick={off}>두 앱 지금 끄기</button>;
  } else if (voted) { note = ledgers.every((l) => l.commitment) ? '두 투표 모두 체인에 포함됨' : '투표 끝남'; buttons = <button id="reveal" className="main" onClick={open}>투표 마감, 표 공개</button>;
  } else {
    note = '두 앱에 같은 표 보내기';
    buttons = (['yes', 'no'] as const).map((c) => <button key={c} id={c} className="main" onClick={() => send({ do: 'vote', choice: c })}>{WORD[c]} 투표</button>);
  }
  return (
    <>
      <div className="control" data-hot={(on && busy && stages.includes('block')) || undefined}>
        <p id="note" role="status">{note}</p>
        <div>{buttons}{finished || (on && !busy && !voted) ? null : <button id="reset" className="quiet" onClick={reset}>처음부터</button>}</div>
      </div>
      <div className="devices">
        {SIDES.map((s) => <Device key={s} side={s} run={run} boot={boot} on={on} seen={seen[s]} chain={chain} reveal={reveal} frame={(el) => { frames.current[s] = el; }} />)}
      </div>
    </>
  );
}
createRoot(document.getElementById('root')!).render(<Page />);
