// The start path on the real Lace (README.md): each scene presses in the page(s) of page.ts and answers Lace's windows as a person would.
//   DAPP=http://localhost:3100 node test/lace/real/start.cjs <scene> [times]
// scenes: overlap (I171), errors (I172, STEP=balance|submit), again (I170), check (I173, a funded wallet), nodust (a wallet without DUST), prover (no proof server)
const { lace, log, sleep } = require('./lace.cjs');
const med = (x) => [...x].sort((a, b) => a - b)[Math.floor(x.length / 2)], secs = (x) => (x / 1000).toFixed(1);
(async () => {
  const L = await lace(), scene = process.argv[2], N = Number(process.argv[3] ?? 10); let bad = 0; const fail = (...a) => { bad++; log('NOT OK', ...a); };
  const T = (p, k, ...a) => p.evaluate(([k, a]) => (typeof window.T[k] === 'function' ? window.T[k](...a) : window.T[k]), [k, a]);
  const page = async (o, fresh) => { const p = await L.dapp(fresh); await p.waitForFunction(() => !!window.T); await T(p, 'start', o ?? { check: true } /* the wallet is given, as the documents say: without it a balanceTx may be one that sends (I460) and a refusal there is no "not sent" */); return p; };
  const reload = async (p, o, a) => { await p.reload(); await p.waitForFunction(() => !!window.T); await L.connect(p); const s = await T(p, 'start', o ?? { check: true }); if (a) { const j = await T(p, 'join', a); if (!j.ok) throw new Error(`join: ${JSON.stringify(j)}`); } return s; };
  /** The person: approves (or refuses) every window that comes up, until stopped. most: how many were open at once. */
  const person = (how = 'approve') => { const w = { stop: false, seen: 0, most: 0, how }, known = new WeakSet(); w.done = (async () => { while (!w.stop) { w.most = Math.max(w.most, L.windows().length); const x = await L.waitWindow(400); if (!x || /authorize/i.test(x.url())) { await sleep(50); continue; } /* (connecting is lace.cjs's) */ if (!known.has(x)) { known.add(x); w.seen++; } try { await (w.how === 'approve' ? L.approve(x) : L.deny(x)); } catch { /* gone */ } for (let i = 0; i < 100 && L.windows().includes(x); i++) { w.most = Math.max(w.most, L.windows().length); await sleep(50); } } })(); return w; };
  const made = async (p) => { let r = await T(p, 'deploy'); if (r.status === 'already-done') r = await T(p, 'deploy'); /* one of a run that was stopped: told now */ if (!r.ok) throw new Error(`deploy: ${JSON.stringify(r)}`); return r.address; };
  const agree = async (p, a, want, what) => { let b; for (let i = 0; i < 120; i++) { b = await T(p, 'books', a); if (b.chain === want && b.device === want && !b.open.length) return true; if (i % 6 === 5) await T(p, 'recover'); /* sooner than the watch would look */ await sleep(500); } fail(what, 'the books do not agree', b, 'wanted', want); return false; };
  for (const w of L.windows()) await w.close();

  if (scene === 'overlap') { // two tabs, two contracts, pressed within 0.1 s
    const who = person(), p = await page(), a = await made(p), q = await page({}, true), b = await made(q), gaps = [], waits = [], took = [];
    const seen0 = who.seen; who.most = 0;
    for (let i = 0; i < N; i++) {
      const first = i % 2 ? [q, p] : [p, q], x = T(first[0], 'press'); await sleep(i % 3 ? 0 : 100); const y = T(first[1], 'press'), r = await Promise.all([x, y]);
      if (!r.every((z) => z.ok)) fail(`#${i + 1}`, r.map((z) => [z.code, z.text, z.error]));
      for (const z of r) { const at = (k) => z.log.find((m) => m.kind === k)?.t, w = at('asked') - at('proved'); (z.log.some((m) => m.kind === 'rows' && m.codes.includes('not-sent-yet')) ? waits : gaps).push(w); took.push(z.ms); }
    }
    await agree(p, a, N, 'contract A'); await agree(q, b, N, 'contract B'); who.stop = true; await who.done;
    log(`overlap: ${N} pairs in two tabs: ${2 * N - bad} landed, ${bad} not; ${who.seen - seen0} windows, at most ${who.most} open at once; proof to window of a request that found no other one: median ${med(gaps)} ms, most ${Math.max(...gaps)} ms (${gaps.length}); of one that waited: ${waits.length ? `median ${secs(med(waits))} s` : '-'} (${waits.length}); press to saved: median ${secs(med(took))} s`);
  }
  if (scene === 'errors') { // the five codes (and Lace's own words for a locked wallet), put into the adapter, at one step
    const step = process.env.STEP ?? 'balance', who = person(), p = await page(), a = await made(p); let uses = 0;
    const E = { Rejected: 'User rejected transaction', PermissionRejected: 'not allowed', Disconnected: 'connection lost', InternalError: 'internal', InvalidRequest: 'cannot read it' }, only = process.env.ONLY?.split(',') ?? Object.keys(E);
    const want = { balance: { Rejected: 'not-sent wallet-refused true', PermissionRejected: 'not-sent wallet-permission false', Disconnected: 'not-sent wallet-disconnected true', InternalError: 'not-sent not-sent true', InvalidRequest: 'not-sent app-bug false' },
      submit: { Rejected: 'refused wallet-refused true', PermissionRejected: 'refused wallet-permission false', Disconnected: 'waiting checking false', InternalError: 'waiting checking false', InvalidRequest: 'waiting app-bug false' } }[step];
    for (const code of only) { const said = {}, next = [];
      for (let i = 0; i < N; i++) {
        const relay = step === 'submit' && i % 2 === 0; await p.evaluate((x) => { window.T.inject = x; }, { step, code, reason: E[code], relay }); const r = await T(p, 'press'), s = r.ok ? 'landed, saved' : `${r.status} ${r.code} ${r.sendAgain}`; said[s] = (said[s] ?? 0) + 1;
        // a relayed one may be seen on the chain before the answer is told: saved, once
        if (s !== want[code] && !(relay && r.ok)) fail(code, step, r); if (!r.ok && step === 'submit' && /\bnot sent\b(?! twice)/i.test(r.text)) fail('says not sent', r.text);
        if (step === 'balance') { const b = await T(p, 'books', a); if (b.open.length || b.chain !== uses || b.device !== uses) fail('left something', b); if (i === 0) { const t = Date.now(), y = await T(p, 'press'); if (!y.ok) fail('the next press', y); else uses++; next.push(Date.now() - t, y.log.find((m) => m.kind === 'handed').t - y.log.find((m) => m.kind === 'approved').t); } }
        else { if (!r.ok && !relay) { const y = await T(p, 'press'); if (!y.ok && !['already-done', 'waiting'].includes(y.status)) fail('the press after it', y); } uses++; if (!await agree(p, a, uses, `${code} #${i + 1}${relay ? ' relayed' : ''}`)) return process.exit(1); await T(p, 'recover'); await T(p, 'seen'); }
      }
      log(`${step} ${code.padEnd(18)} ${N} x: ${Object.entries(said).map(([s, n]) => `${n} x ${s}`).join(', ')}${next.length ? `; the next press landed in ${secs(next[0])} s, ${next[1]} ms from the wallet's yes to the hand-over` : ''}; chain ${uses}, device ${uses}`);
    }
    who.stop = true; await who.done;
  }
  if (scene === 'again') { // I170: refused at the submit step (relayed or not), then the same press; every second one after a reload
    const who = person(), p = await page(); const a = await made(p), took = { stays: [], reload: [] }; let uses = 0;
    for (let i = 0; i < N; i++) {
      const relay = i % 4 >= 2, re = i % 2 === 1; await p.evaluate((x) => { window.T.inject = x; }, { step: 'submit', code: 'Rejected', reason: 'User rejected transaction', relay }); const r = await T(p, 'press');
      if (r.ok ? !relay : r.code !== 'wallet-refused') { fail('the refusal', r); continue; } if (r.ok) { uses++; await agree(p, a, uses, `#${i + 1}`); log(`#${i + 1} it was on the chain already`); continue; }
      if (re) await reload(p, {}, a); const seen0 = who.seen, y = await T(p, 'press'); uses++; const id = r.log.find((m) => m.kind === 'handed').id, id2 = y.log.find((m) => m.kind === 'handed')?.id;
      if (!y.ok && y.status !== 'already-done') fail('the press after it', y); if (id2 && id2 !== id) fail('another transaction went', id, id2); await agree(p, a, uses, `#${i + 1}`); await T(p, 'recover'); await T(p, 'seen'); took[re ? 'reload' : 'stays'].push(y.ms);
      log(`#${i + 1} refused ${relay ? 'after the bytes went' : 'and nothing went'}${re ? ', reloaded' : ''}; pressed again: ${y.ok ? 'saved' : y.code} in ${secs(y.ms)} s, ${id2 ? 'the same transaction' : 'nothing sent'}, ${who.seen - seen0} windows`);
    }
    who.stop = true; await who.done; log(`again: ${N} refusals, chain ${uses} = device ${uses}; press to saved: ${Object.entries(took).map(([k, v]) => `${k} ${v.length ? `median ${secs(med(v))} s, most ${secs(Math.max(...v))} s` : '-'}`).join('; ')}`);
  }
  if (scene === 'check') { // a funded wallet: nothing may be stopped. N presses, every fourth on a page that has just been loaded and connected
    const who = person(), o = { check: true }, p = await page(o), a = await made(p), added = [], cold = []; let uses = 0;
    for (let i = 0; i < N; i++) { const re = i % 4 === 3; if (re) await reload(p, o, a); const r = await T(p, 'press'); if (!r.ok) fail(`#${i + 1}${re ? ' cold' : ''}`, r); else uses++; }
    for (let i = 0; i < 60; i++) { const ms = await p.evaluate(async () => { const t = performance.now(); await Promise.all([window.A.getConnectionStatus(), window.A.getDustBalance(), fetch('http://localhost:8088/api/v4/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"query":"{ __typename }"}' })]); return performance.now() - t; }); (i < 30 ? added : cold).push(ms); }
    await agree(p, a, uses, 'check'); who.stop = true; await who.done; const all = [...added, ...cold]; log(`check: ${N} presses with DUST, ${bad} stopped wrongly; the three questions: median ${med(all).toFixed(0)} ms, most ${Math.max(...all).toFixed(0)} ms (60)`);
  }
  if (scene === 'nodust' || scene === 'prover') { // JOIN: a contract to press on; it is joined as new: nothing gets as far as reading it
    const who = person('deny'), dead = scene === 'prover', p = await page(dead ? { prover: 'http://localhost:6399' } : { check: true }), a = process.env.JOIN ?? await (async () => { who.how = 'approve'; await T(p, 'stop'); await T(p, 'start', {}); const x = await made(p); await T(p, 'stop'); await T(p, 'start', { prover: 'http://localhost:6399' }); return x; })();
    const j = await T(p, 'join', a, scene === 'nodust'); if (!j.ok) throw new Error(JSON.stringify(j)); const n = (await p.evaluate(() => window.T.log.length)) && j.n, ms = [], seen0 = who.seen; let proofs = 0;
    for (let i = 0; i < N; i++) { const r = await T(p, 'press', n); ms.push(r.ms); proofs += r.log.filter((m) => m.kind === 'proved').length; if (r.ok || r.code !== (dead ? 'network-down' : 'not-enough-funds') || r.status !== 'not-sent' || !r.sendAgain || r.log.some((m) => m.kind === 'asked' || (!dead && m.kind === 'proving'))) fail(r); if (!i) log(r.text); }
    const b = await p.evaluate(async () => { const d = await window.A.getDustBalance(); return [String(d.balance), String(d.cap)]; }); who.stop = true; await who.done;
    log(`${scene}: ${N} presses: ${N - bad} x ${dead ? 'network-down, the proof server named' : 'not-enough-funds'}; press to sentence median ${med(ms)} ms, most ${Math.max(...ms)} ms; ${proofs} proofs made, ${who.seen - seen0} wallet windows; DUST [balance, cap] ${b}`);
  }
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
