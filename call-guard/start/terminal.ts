// call-guard/start/node: the backup screen of a terminal (BackupScreen). The code is on the terminal's second screen only, so it is gone
// from the window and from its scrollback once the person says that it is written down.
import { createInterface } from 'node:readline/promises';
import type { BackupScreen } from './backup.ts';
import type { Lang } from './advice.ts';

const ENTER = { ko: '적어 두었으면 Enter를 누르세요. 화면에서 지워져요.', en: 'Press Enter once it is written down. It is then taken off the screen.' };
export function terminalScreen(o: { lang?: Lang; input?: NodeJS.ReadableStream; output?: NodeJS.WritableStream } = {}): Required<Pick<BackupScreen, 'showCode' | 'ask'>> {
  const input = o.input ?? process.stdin, output = o.output ?? process.stdout, lang = o.lang ?? 'en';
  /** null: the person closed the input (Ctrl-D). */
  const line = async (text: string): Promise<string | null> => {
    const rl = createInterface({ input, output, historySize: 0 });
    try { return await new Promise<string | null>((ok, no) => { rl.once('close', () => ok(null)); rl.question(text).then(ok, no); }); } finally { rl.close(); }
  };
  return {
    async showCode(code, text) {
      output.write('\x1b[?1049h\x1b[H\x1b[2J');
      try { await line(`${text}\n\n    ${code}\n\n${ENTER[lang]} `); } finally { output.write('\x1b[2J\x1b[H\x1b[?1049l'); }
    },
    ask: (question) => line(`${question} `),
  };
}
