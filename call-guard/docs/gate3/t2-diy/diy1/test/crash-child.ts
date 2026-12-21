// Child process: start a call and SIGKILL itself at a chosen point.
// argv: profileDir chainFile where  (where = after-accept | before-node)
import { FakeChain } from './fake-chain.ts';
import { openProfile } from './helpers.ts';

const [profileDir, chainFile, where] = process.argv.slice(2) as [string, string, string];
const die = () => process.kill(process.pid, 'SIGKILL');
const { durable } = openProfile(profileDir, new FakeChain(chainFile), {
  afterAccept: where === 'after-accept' ? die : undefined,
  beforeNode: where === 'before-node' ? die : undefined,
});
await durable.call('increment');
console.log('NOT KILLED');
