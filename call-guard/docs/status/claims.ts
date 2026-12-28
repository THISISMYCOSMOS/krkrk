// For test/measure/claims.ts (criterion 9): the lines of README, START and EVIDENCE whose numbers have their log elsewhere, or are no measurement.
//   has: words that only that line has      log: the logs that hold its numbers      why: what the number is, when nothing was measured (a limit the code sets, a sum of the row)
export const CLAIMS: Record<string, { has: string; log?: string[]; why?: string }[]> = {
  'README.md': [{ has: '를 재는 시험. "직접 짠 것보다 더 지킨다"', why: 'the name of a test' }],
};
