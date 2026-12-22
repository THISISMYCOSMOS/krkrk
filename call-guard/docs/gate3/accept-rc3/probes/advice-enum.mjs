// every error class the package exports + every outcome × reason -> the start path's one advice
import * as src from '/home/user/wt/accept/call-guard/src/index.ts';
import * as v from '/home/user/wt/accept/call-guard/vault/index.ts';
import { adviceForError, adviceForOutcome, ADVICE_CODES, textOf } from '/home/user/wt/accept/call-guard/start/advice.ts';
const c = { lang: 'en', scope: 'me', recover: async () => {} };
const mk = (K) => { const e = Object.create(K.prototype); Object.defineProperty(e, 'message', { value: 'x' }); return e; };
for (const [mod, m] of [['src', src], ['vault', v]]) for (const [n, K] of Object.entries(m)) if (/Error$/.test(n) && typeof K === 'function') {
  let r; try { const e = mk(K); if (n === 'CallNotStoredError') Object.assign(e, { outcome: 'pending' }); r = adviceForError(e, c); } catch (x) { console.log(mod, n, 'THREW', x.message); continue; }
  console.log(mod, n.padEnd(28), 'callTx ->', r.advice.kind, r.advice.code, 'sendAgain', r.sendAgain);
}
console.log('codes', ADVICE_CODES.length, 'text missing', ADVICE_CODES.filter((k) => !textOf(k, 'ko') || !textOf(k, 'en')).length);
for (const o of ['stored','dropped','pending','offline','busy','conflict','undecidable','foreign','unreadable']) for (const reason of [undefined,'refused-until-ttl','resent','double-landing','cross-era','no-tx-ids-or-ttl','invariant']) { const r = adviceForOutcome(o, 'me', c, { reason }); if (reason === undefined || r.advice.code !== adviceForOutcome(o,'me',c).advice.code) console.log(o.padEnd(12), String(reason).padEnd(18), r.advice.kind, r.advice.code, r.sendAgain); }
