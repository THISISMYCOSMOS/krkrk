// NOT LACE. Injected by pretest.ts (Playwright addInitScript) before the page runs: registers a DApp Connector API v4
// InitialAPI under window.midnight[<uuid>] with rdns 'test.call-guard.stub', forwarding every ConnectedAPI call to
// connector-daemon.ts (testkit DAppConnectorWalletAdapter over the devnet wallet). The page only takes it with
// ?wallet=any and then shows "not Lace" and logs rdns, so its records can never pass as a Lace test.
(() => {
  const URL_ = 'http://127.0.0.1:7788';
  const post = async (p, b) => { const r = await fetch(URL_ + p, { method: 'POST', body: JSON.stringify(b) }); const j = await r.json(); if (!r.ok) throw new Error('stub wallet: ' + j.error); return j; };
  const rpc = async (method, ...args) => { const j = await post('/rpc', { method, args }); if (j.apiError) throw Object.assign(new Error(j.apiError.reason), j.apiError); return j.result; };
  const toHex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  const fromHex = (h) => Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16));
  const connected = {
    getShieldedAddresses: () => rpc('getShieldedAddresses'), getUnshieldedAddress: () => rpc('getUnshieldedAddress'), getDustAddress: () => rpc('getDustAddress'),
    getDustBalance: () => rpc('getDustBalance'), getShieldedBalances: () => rpc('getShieldedBalances'), getUnshieldedBalances: () => rpc('getUnshieldedBalances'),
    getConfiguration: () => rpc('getConfiguration'), getConnectionStatus: () => rpc('getConnectionStatus'),
    balanceUnsealedTransaction: (tx, options) => rpc('balanceUnsealedTransaction', tx, options),
    submitTransaction: (tx) => rpc('submitTransaction', tx),
    hintUsage: async () => {},
    getProvingProvider: async (kmp) => {
      const material = async (loc) => { const [ir, pk, vk] = await Promise.all([kmp.getZKIR(loc), kmp.getProverKey(loc), kmp.getVerifierKey(loc)]); return { ir: toHex(ir), pk: toHex(pk), vk: toHex(vk) }; };
      return {
        check: async (preimage, keyLocation) => (await post('/prove', { op: 'check', preimage: toHex(preimage), keyLocation, ...(await material(keyLocation)) })).result.map((x) => (x == null ? undefined : BigInt(x))),
        prove: async (preimage, keyLocation, binding) => fromHex((await post('/prove', { op: 'prove', preimage: toHex(preimage), keyLocation, binding: binding === undefined ? undefined : String(binding), ...(await material(keyLocation)) })).result),
      };
    },
  };
  window.midnight ??= {};
  window.midnight[crypto.randomUUID()] = { rdns: 'test.call-guard.stub', name: 'STUB connector (not Lace)', icon: '', apiVersion: '4.1.0', connect: async () => connected };
})();
