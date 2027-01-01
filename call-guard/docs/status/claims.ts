// For test/measure/claims.ts (criterion 9): the lines of README, START and EVIDENCE whose numbers have their log elsewhere, or are no measurement.
//   has: words that only that line has      log: the logs that hold its numbers      why: what the number is, when nothing was measured (a limit the code sets, a sum of the row)
export const CLAIMS: Record<string, { has: string; log?: string[]; why?: string }[]> = {
  'README.md': [
    { has: '복구한 5번은 모두 되찾았어요', log: ['test/logs/measure/06-lace.txt'] },
    { has: '| 실제 앱 네 개에 끼우고', log: ['docs/gate3/E1-RESULT.md'] },
    { has: '| 실제 Lace 2.5.3 (0.2.0', log: ['docs/status/records/6.json'] },
    { has: '어디까지 믿어도 되나요', log: ['docs/gate3/CRITERIA-V5-PROPOSAL.md', 'docs/gate3/E1-RESULT.md'] },
    { has: '를 재는 시험. "직접 짠 것보다 더 지킨다"', why: 'the name of a test' },
    { has: 'docs/START.md) (코드 30줄)', why: 'the length of the example in docs/START' },
    { has: '그 거래가 30초 넘게 지나', why: 'a limit the code sets: how long a new transaction waits after a refusal' },
    { has: '운영자 한 곳, 77회', why: 'not our measurement: what one operator reports in midnight-wallet#834' },
    { has: '못한 경우는 8개', log: ['docs/gate3/T3-RESULT.md'] },
    { has: 'AI 개발자의 앱 8개 |', log: ['docs/gate3/CRITERIA-V5-PROPOSAL.md'] },
    { has: '| 독립 합격 시험 2회차', log: ['docs/gate3/ACCEPTANCE-RC3-R2.md'] },
    { has: '앱 그대로 끊은 240회', log: ['docs/gate3/SEALS.md', 'docs/COMPLETION-CRITERIA-V2.md'] },
    { has: '끊긴 5회 중 5회', log: ['docs/gate3/ACCEPTANCE-RC3-R2.md'] },
    { has: '35회 모두 뜻하지 않게', log: ['test/logs/devnet-r7-same-request.txt'] },
    { has: '끊긴 12회 중 저장 10', log: ['test/logs/v010/RESULT-rc4.md'] },
  ],
  'README.en.md': [
    { has: 'How far to trust it', log: ['docs/gate3/E1-RESULT.md'] },
    { has: '| Four real apps with call-guard added', log: ['docs/gate3/E1-RESULT.md'] },
    { has: '| Real Lace 2.5.3 (0.2.0', log: ['docs/status/records/6.json'] },
    { has: '(30 lines of code)', why: 'the length of the example in docs/START' },
    { has: 'more than 30 seconds later', why: 'a limit the code sets: how long a new transaction waits after a refusal' },
    { has: 'one operator, 77 times', why: 'not our measurement: what one operator reports in midnight-wallet#834' },
    { has: 'Worse in 8', log: ['docs/gate3/T3-RESULT.md'] },
    { has: 'In 60 cut runs', log: ['docs/gate3/CRITERIA-V5-PROPOSAL.md'] },
    { has: 'Second independent acceptance round', log: ['docs/gate3/ACCEPTANCE-RC3-R2.md'] },
    { has: '126 of 240 cut runs', log: ['docs/gate3/SEALS.md', 'docs/COMPLETION-CRITERIA-V2.md'] },
    { has: '5 of 5 cut calls', log: ['docs/gate3/ACCEPTANCE-RC3-R2.md'] },
    { has: 'double landings in 35 runs', log: ['test/logs/devnet-r7-same-request.txt'] },
    { has: 'Of 12 cut runs', log: ['test/logs/v010/RESULT-rc4.md'] },
  ],
  'docs/START.md': [
    { has: '(5번 모두 되찾음)', log: ['test/logs/measure/06-lace.txt'] },
    { has: '노리는 것은 직접 짜지 않고도', log: ['docs/gate3/E1-RESULT.md'] },
    { has: '서버 예시 53줄', why: 'the length of the example in docs/BACKUP-STORE' },
    { has: '10초까지 기다려요', why: 'limits the code sets: how long a store may take' },
  ],
  'docs/START.en.md': [
    { has: 'The aim is the **same** protection', log: ['docs/gate3/E1-RESULT.md'] },
    { has: '53 lines', why: 'the length of the example in docs/BACKUP-STORE' },
    { has: 'waited for up to 10 seconds', why: 'limits the code sets: how long a store may take' },
  ],
  'docs/EVIDENCE.md': [
    { has: '끊고 다시 여는 여덟 장면, 로컬 devnet', log: ['docs/status/records/6.json'] },
    { has: '무작위 이야기 30,000개', log: ['docs/status/records/16.json'] },
  ],
  'docs/EVIDENCE.en.md': [
    { has: 'eight scenes that cut and reopen, local devnet', log: ['docs/status/records/6.json'] },
  ],
};
