// U3: one vote page twice: plain.tsx as a plain DApp writes it (midnight-js submitCallTx, the official Level store); guarded.tsx the same page with call-guard and its screen (the diff is the integration).
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { providers, sdk, contract, myVotes, chainVotes } from './env.ts';

function VotePage() {
  const [counts, setCounts] = useState({ mine: 0, chain: 0 });
  const [status, setStatus] = useState('');
  useEffect(() => { const t = setInterval(() => myVotes().then((mine) => setCounts({ mine, chain: chainVotes() })), 400); return () => clearInterval(t); }, []);
  const vote = () => { setStatus('Sending…'); sdk.submitCallTx(providers, contract).then(() => setStatus('Done.'), (e) => setStatus(String(e.message))); };
  return (
    <main>
      <h1>Vote</h1>
      <p>My votes: <b data-count="mine">{counts.mine}</b> · On chain: <b data-count="chain">{counts.chain}</b></p>
      <button type="button" data-action="vote" onClick={vote}>Vote yes</button>
      <p data-part="status">{status}</p>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<VotePage />);
console.log('[vote] ready');
