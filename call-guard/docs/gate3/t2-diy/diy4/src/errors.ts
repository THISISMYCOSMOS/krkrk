export type Outcome = 'applied' | 'discarded' | 'pending';

/** A call is blocked or failed while an earlier transaction's outcome is still unknown. */
export class PendingTransactionError extends Error {
  readonly retryAfter?: number;
  readonly needsDecision: boolean;
  readonly privateStateId: string;
  constructor(privateStateId: string, retryAfter?: number, needsDecision = false) {
    super(`private state "${privateStateId}" has a submitted transaction whose outcome is not known yet`);
    this.privateStateId = privateStateId;
    this.needsDecision = needsDecision;
    this.name = 'PendingTransactionError';
    this.retryAfter = retryAfter;
  }
}

/** A guarded call threw. `outcome` says what the guard decided about the private state. */
export class CallFailedError extends Error {
  readonly outcome: Outcome;
  readonly circuit: string;
  constructor(outcome: Outcome, circuit: string, cause: unknown) {
    super(
      outcome === 'applied'
        ? `call "${circuit}" threw, but the transaction is on chain; private state was advanced`
        : outcome === 'pending'
          ? `call "${circuit}" threw and the transaction may still land; private state is held back`
          : `call "${circuit}" failed; private state unchanged`,
      { cause },
    );
    this.name = 'CallFailedError';
    this.outcome = outcome;
    this.circuit = circuit;
  }
}
