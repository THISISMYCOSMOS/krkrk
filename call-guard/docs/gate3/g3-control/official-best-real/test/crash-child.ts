// Runs one call and SIGKILLs itself at the given step: no finally, no cleanup, like a closed tab.
import { createDurablePrivateState } from '../src/index.ts';
import type { CrashPoint } from '../src/index.ts';
import { ADDR, FakeChain, fakePipeline, level, providersFor, PSID } from './fakes.ts';

const [dir, chainFile, crashAt] = process.argv.slice(2) as [string, string, CrashPoint];
const chain = new FakeChain(chainFile);
const durable = createDurablePrivateState(providersFor(level(dir), chain), {
  pipeline: fakePipeline,
  onStep: (s) => {
    if (s === crashAt) process.kill(process.pid, 'SIGKILL');
  },
});
await durable.call({ compiledContract: {}, contractAddress: ADDR, circuitId: 'increment', privateStateId: PSID });
console.log('call returned (should not happen)');
