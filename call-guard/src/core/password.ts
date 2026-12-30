// I590: the one place that knows how a typed password counts. The same letters (Korean, Vietnamese, accented) are other code points from one keyboard to the next: composed (NFC, Windows and Android),
// decomposed (NFD, some macOS input), or some of each in one word. Whatever takes a password or a passphrase goes through here; test/doors.unit.ts has a row for each and finds one that has none.

/** The form everything new is written under, so that every way of typing it opens it. */
export const passwordForm = (typed: string): string => typed.normalize('NFC');

/** What to try on something that is there already: the form above, then as it was typed, then NFD: the official midnight-js seals under what it is given. One alone where they do not differ (ASCII). */
export const passwordForms = (typed: string): string[] => [...new Set([passwordForm(typed), typed, typed.normalize('NFD')])];

/** Of a journal or of second copies: 12 characters or more, counted in the form it is written under, so that it is not long enough from one keyboard and too short from another. */
export function checkPassword(typed: string): void {
  if (typeof typed !== 'string' || passwordForm(typed).length < 12) throw new Error('journal password must be at least 12 characters');
}
