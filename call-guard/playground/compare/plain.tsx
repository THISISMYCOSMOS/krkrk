// The app as the official guide has it: submitCallTx and the official private-state store.
import { useState } from 'react';
import { providers, sdk, spec } from './env.ts';
import { mount, type CallScreen } from './app.tsx';

mount((mine) => {
  const [s, set] = useState<Pick<CallScreen, 'message' | 'tone' | 'state'>>({ message: '', state: 'idle' });
  return {
    ...s, message: s.message || (mine ? '투표했어요.' : '아직 투표하지 않았어요.'), busy: s.state === 'busy', journal: 0,
    press(a) {
      set({ message: a.do === 'vote' ? '투표를 보내고 있어요.' : '표를 공개하고 있어요.', state: 'busy' });
      sdk.submitCallTx(providers, spec(a)).then(() => set({ message: '완료됐어요.', tone: 'good', state: 'done' }), (e) => set({ message: /FailEntirely/.test(e.message) ? '거래가 체인에서 거절됐어요.' : String(e.message), tone: 'bad', state: 'error' }));
    },
  };
});
