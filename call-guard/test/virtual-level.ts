// For tests on virtual-clock.ts whose stores are real folders (the Node start path): classic-level works in threads of its own, and the clock stands still until they have answered.
import { outside } from './virtual-clock.ts';
import { Level } from 'level';

outside(Level.prototype, ['_open', '_close', '_get', '_getMany', '_has', '_hasMany', '_put', '_del', '_batch', '_clear'].filter((k) => typeof (Level.prototype as any)[k] === 'function'));
const was = (Level.prototype as any)._iterator, seen = new WeakSet<object>();
(Level.prototype as any)._iterator = function (...a: unknown[]) { const i = was.apply(this, a), its = Object.getPrototypeOf(i); if (!seen.has(its)) { seen.add(its); outside(its, ['_next', '_nextv', '_close'].filter((k) => typeof its[k] === 'function')); } return i; };
