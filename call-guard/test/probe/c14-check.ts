// C14: run call-guard's I26 check on each DApp's private state as its own code builds it (values copied from the
// lines in test/logs/probe-W0-5-c14-types.txt). Buffer stands for midnight-js-utils fromHex / node crypto randomBytes.
import { randomBytes } from 'node:crypto';
import { assertJournalable, JournalValueError } from '../../src/core/codec.ts';
const u8 = () => crypto.getRandomValues(new Uint8Array(32));
const states: [string, unknown][] = [
  ['sereno initial (createSerenoPrivateState(randomBytes32()))', { secretKey: u8(), notes: [], activeNoteIndex: 0, pendingRandomness: null }],
  ['sereno after shield (note + pendingRandomness)', { secretKey: u8(), notes: [{ amount: 5n, randomness: u8(), mtIndex: null }], activeNoteIndex: 0, pendingRandomness: u8() }],
  ['naval initial, unsafeCryptography (fromHex = Buffer.from)', { secretKey: Buffer.from('ab'.repeat(32), 'hex'), localGameplay: {} }],
  ['naval initial, webCryptoCryptography (Uint8Array)', { secretKey: u8(), localGameplay: { c1: ['1', '0'] } }],
  ['Zktrader createPrivateState()', { secretKey: randomBytes(32), balances: { WBTC: 0n, WETH: 0n, WSOL: 0n, USDC: 0n }, orders: new Map(), nonce: 0n }],
  ['Zktrader with Uint8Array key, still Map orders', { secretKey: u8(), balances: { WBTC: 0n, WETH: 0n, WSOL: 0n, USDC: 0n }, orders: new Map([[1n, { price: 1n, amount: 1n, filled: 0n, status: 0 }]]), nonce: 1n }],
  ['hack-midnight createBBoardPrivateState()', { trueCount: 0n, falseCount: 0n, result: 0 }],
  ['ShadowMarket createInitialPrivateState(sk, new Map())', { secretKey: u8(), receipts: new Map() }],
  ['passport emptyCoinStore + deploymentNetwork', { encSecretKeyHex: 'ab'.repeat(32), coins: {}, version: 2, deploymentNetwork: { caip2Id: 'midnight:x', genesisHash: '00', anchorHeight: '1', anchorHash: '00' } }],
];
for (const [name, s] of states) {
  try { assertJournalable(s, 'state'); console.log(`PASS    ${name}`); }
  catch (e) { if (!(e instanceof JournalValueError)) throw e; console.log(`REJECT  ${name}: ${e.kind} at ${e.path}`); }
}
