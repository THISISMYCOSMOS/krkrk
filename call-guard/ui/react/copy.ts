// Screen copy for the React components: every key is read from ui/core/copy.ts (COPY / text). The few keys the
// backup panel needs that ui/core/copy.ts does not have yet are below, in the same style; they are named in the C11
// report as a request to move into ui/core/copy.ts (ui/core is not this lane's), after which this table is deleted.
import { COPY, text, type Lang } from '../core/index.ts';

const PENDING_CORE_KEYS: Readonly<Record<Lang, Readonly<Record<string, string>>>> = {
  ko: {
    'action.export': '백업 만들기',
    'export-done': '백업 파일을 만들었어요. 안전한 곳에 저장해 두세요.',
    'export-error': '백업을 만들지 못했어요. 바뀐 것은 없어요.',
    'action.download': '백업 파일 저장',
    'label.backup-password': '백업 비밀번호',
    'label.password': '비밀번호',
    'label.rollback-reason': '되돌리는 이유',
    'action.cancel': '취소',
  },
  en: {
    'action.export': 'Make a backup',
    'export-done': 'The backup file is ready. Keep it somewhere safe.',
    'export-error': 'The backup could not be made. Nothing changed.',
    'action.download': 'Save backup file',
    'label.backup-password': 'Backup password',
    'label.password': 'Password',
    'label.rollback-reason': 'Reason for going back',
    'action.cancel': 'Cancel',
  },
};

/** ui/core text() first; a key it does not know comes from the pending table. */
export function t(lang: Lang, key: string, vars?: Record<string, string | number>): string {
  if (COPY[lang][key] !== undefined || key.includes('.') && COPY[lang][key.slice(0, key.lastIndexOf('.'))] !== undefined) return text(lang, key, vars);
  return PENDING_CORE_KEYS[lang][key] ?? text(lang, key, vars);
}
export const PENDING_KEYS = Object.keys(PENDING_CORE_KEYS.ko);
