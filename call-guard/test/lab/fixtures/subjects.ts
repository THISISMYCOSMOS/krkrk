// Test subjects for test/lab/report.unit.ts (loaded with --subject-module):
//  call-guard~broken  named as an asserted subject but behaves like plain-sdk (no journal): must give red cells, exit 1
//  leaky              puts the private-state marker into its error text: the plaintext check must find it, exit 3
import { stateHash } from '../../../src/index.ts';
import { plainSdkSubject } from '../../../lab/engine/reference/plain-sdk.ts';
import type { LabSubject } from '../../../lab/engine/contract.ts';

const plain = plainSdkSubject(stateHash);
export const subjects: Record<string, LabSubject> = {
  'call-guard~broken': { ...plain, name: 'call-guard~broken', caps: { journal: true, durableStore: true, backup: false, tabs: true } },
  leaky: { name: 'leaky', caps: { journal: false, durableStore: true, backup: false, tabs: false }, async open(ctx) {
    return { call: async () => ({ ok: false, error: `cannot call with ${ctx.marker} in state` }), recover: async () => ({ outcomes: [] }), stateHash: async () => null, close: async () => {} };
  } },
};
