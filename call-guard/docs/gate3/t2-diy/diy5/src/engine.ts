import { createCallTxOptions, createUnprovenCallTx, submitTxAsync, TxFailedError } from '@midnightntwrk/midnight-js-contracts';
import type { Engine } from './types.ts';

/** Default engine: the official midnight-js-contracts 6.x functions, from whichever copy this resolves to. */
export const engine: Engine = { createCallTxOptions, createUnprovenCallTx, submitTxAsync, TxFailedError } as Engine;
