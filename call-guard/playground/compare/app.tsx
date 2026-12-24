// The voting app's screen, shared by the two apps. What differs is only how a call is made: see plain.tsx, guarded.tsx.
import { useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { ballot, onOrder, report } from './env.ts';
import type { Choice } from './chain.ts';
import type { Ballot } from './sdk.ts';

export type Act = { do: 'vote'; choice: Choice } | { do: 'reveal' };
export interface CallScreen { message: string; tone?: 'bad' | 'good'; busy: boolean; state: string; journal: number; extra?: ReactNode; press(a: Act): void }

function App({ useCall }: { useCall: (mine: Ballot | null) => CallScreen }) {
  const [mine, setMine] = useState<Ballot | null>(null);
  const [phase, setPhase] = useState<'vote' | 'reveal'>(location.hash.endsWith('reveal') ? 'reveal' : 'vote');
  const call = useCall(mine);
  useEffect(() => { const t = setInterval(() => { ballot().then(setMine, () => {}); }, 250); return () => clearInterval(t); }, []);
  useEffect(() => onOrder((o) => { if (o.do === 'phase') setPhase(o.phase); else call.press(o); }));
  const busy = call.busy || (call.state === 'done' && !mine); // stored, not read back yet
  useEffect(() => { report({ mine: mine?.choice ?? null, journal: call.journal, busy, state: call.state }); }, [mine?.choice, call.journal, busy, call.state]);
  return (
    <main>
      <h1>공원 야간 개방</h1>
      <dl><dt>내 표</dt><dd data-mine={mine?.choice ?? 'none'}>{mine ? (mine.choice === 'yes' ? '찬성' : '반대') : '없음'}{mine?.revealed ? ' (공개)' : ''}</dd></dl>
      <div className="says" role="status" data-tone={call.tone} data-busy={call.busy || undefined}><p>{call.message}</p>{call.extra}</div>
      <div className="acts">
        {phase === 'reveal' ? (mine?.revealed ? null : <button type="button" data-act="reveal" disabled={call.busy} onClick={() => call.press({ do: 'reveal' })}>표 공개</button>)
          : mine ? null : (['yes', 'no'] as const).map((c) => <button key={c} type="button" data-act={c} disabled={call.busy} onClick={() => call.press({ do: 'vote', choice: c })}>{c === 'yes' ? '찬성' : '반대'}</button>)}
      </div>
    </main>
  );
}
export const mount = (useCall: (mine: Ballot | null) => CallScreen) => createRoot(document.getElementById('root')!).render(<App useCall={useCall} />);
