/**
 * Wrap compiled-contract witnesses so the guard sees every private state they return.
 * The last state returned during a circuit run is the state the call will store on success.
 * Pass the result to `CompiledContract.withWitnesses(...)` instead of the raw witnesses.
 */
export function captureWitnesses<W extends Record<string, (...a: any[]) => any>>(
  witnesses: W,
  onState: (state: unknown) => void,
): W {
  const out: Record<string, unknown> = {};
  for (const [name, fn] of Object.entries(witnesses)) {
    out[name] = (...args: unknown[]) => {
      const r = fn(...args);
      if (r instanceof Promise) return r.then((x) => (onState(x[0]), x));
      onState(r[0]);
      return r;
    };
  }
  return out as W;
}
