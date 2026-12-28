// I335: what is said when this device's own store did not answer (a read or a write that failed): that, and nothing about what may be in it. Said of a store that worked before:
// the text of 'storage-unavailable' itself is for a window that can keep nothing at all.
import { adviceForFailure, SAY, textOf, type Advice, type Lang } from './advice.ts';

export function unreadStore(error: unknown, lang: Lang): Advice {
  const advice = adviceForFailure(error, 'storage-unavailable', lang);
  return advice.text === textOf('storage-unavailable', lang) ? { ...advice, text: SAY.storeFailed[lang] } : advice;
}
