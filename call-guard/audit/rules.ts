// The audit rules. Each one names a place to check, never a vulnerability.
// Categories follow DAPP-SCAN: A private state lost on reload, B no/own backup, C call result not settled,
// D own retry, H tabs/devices. False-positive examples for every rule are in audit/RULES.md.
import type { SourceFile } from './source.ts';

export type Category = 'A' | 'B' | 'C' | 'D' | 'H';

export interface Finding {
  rule: string;
  category: Category;
  file: string;
  line: number;          // 1-based
  message: string;       // Korean, "확인할 곳" wording
  info?: boolean;        // true = a note (e.g. a tab lock is present), not a place to check
}

/** Facts about the whole scanned folder, gathered before the per-file rules run. */
export interface ProjectFacts {
  hasTabLock: boolean;         // navigator.locks / BroadcastChannel anywhere
  usesCallGuard: boolean;      // imports call-guard or calls reconcile()
  usesPrivateStateId: boolean; // some call or deploy passes a privateStateId
}

export interface Rule {
  id: string;
  category: Category;
  title: string;
  run(f: SourceFile, p: ProjectFacts): Finding[];
}

const SECRETISH = /secret|private|priv[_-]?key|credential|cred\b|seed|mnemonic|signing|password|passphrase|nonce|salt|\bsk\b|bid|member|witness/i;
const NOT_IMPL = /not\s*(yet\s*)?implemented|unimplemented|not\s+supported|unsupported|not\s+available/i;
const IMPORT_LINE = /^\s*(import\b|export\s*\{|\}\s*from\b|export\s+\*)/;
// `privateStateProvider: PrivateStateProvider<…>;` in an interface is a type, not a provider in use.
const TYPE_ANNOTATION = /^(ReturnType\b|typeof\b|PrivateStateProvider\b|[A-Z]\w*(<.*>)?\s*;?\s*$)/;
const STORAGE_CALL = /\b(localStorage|sessionStorage|window\.localStorage)\s*\.\s*(setItem|getItem)\s*\(/;

/** True if the file defines a PrivateStateProvider (class or object with the provider's methods). */
export function definesProvider(f: SourceFile): boolean {
  const t = f.code.join('\n');
  if (/implements\s+PrivateStateProvider\b/.test(t)) return true;
  return /(?<![.\w])setSigningKey\s*[(:<]/.test(t) && /(?<![.\w])(get|set)\s*[(:<]/.test(t);
}

export function isBrowserFile(f: SourceFile): boolean {
  if (/\.(tsx|jsx)$/.test(f.rel)) return true;
  return /\b(window|document)\s*[.\[]|\(\s*(window|document)\s+as\b|import\.meta\.env|\blocalStorage\b|\bsessionStorage\b|\bnavigator\./.test(f.code.join('\n'));
}

const at = (f: SourceFile, rule: Rule, i: number, message: string, info = false): Finding =>
  ({ rule: rule.id, category: rule.category, file: f.rel, line: i + 1, message, ...(info ? { info } : {}) });

function eachLine(f: SourceFile, re: RegExp, cb: (i: number, m: RegExpExecArray) => void) {
  for (let i = 0; i < f.code.length; i++) { const m = re.exec(f.code[i]); if (m) cb(i, m); }
}

const near = (arr: string[], i: number, before: number, after: number) =>
  arr.slice(Math.max(0, i - before), i + after + 1).join('\n');

// A1: in-memory private state provider (gone on reload).
const inMemory: Rule = {
  id: 'A-inmemory', category: 'A', title: '메모리에만 있는 비공개 상태 저장소',
  run(f) {
    const out: Finding[] = [];
    eachLine(f, /\b[iI]nMemory\w*PrivateStateProvider\b/, (i) => {
      if (IMPORT_LINE.test(f.code[i])) return;
      out.push(at(f, this, i, '비공개 상태를 메모리에만 둬요. 새로고침·탭 닫기 뒤 상태(서명 키 포함)가 남는지 확인하세요.'));
    });
    if (definesProvider(f) && !/localStorage|indexedDB|IDB|level/i.test(f.code.join('\n'))) {
      const first = f.code.findIndex((l) => /new\s+Map\s*[<(]/.test(l));
      if (first >= 0) [first].forEach((i) => {
        if (!out.some((o) => o.line === i + 1)) out.push(at(f, this, i, '저장소가 Map(메모리)에 상태를 둬요. 새로고침 뒤에도 남아야 하는 값인지 확인하세요.'));
      });
    }
    return out;
  },
};

// A2: secrets (or the provider itself) in localStorage. Non-secret localStorage state goes to H-local.
const lsSecret: Rule = {
  id: 'A-localstorage-secret', category: 'A', title: 'localStorage에 둔 비밀',
  run(f) {
    const out: Finding[] = [];
    const provider = definesProvider(f);
    const fileHint = SECRETISH.test(f.rel.split('/').pop() ?? '') || /\bkeys?\.(t|j)sx?$/.test(f.rel);
    eachLine(f, STORAGE_CALL, (i) => {
      const ctx = near(f.code, i, 4, 4) + '\n' + near(f.comments, i, 4, 1);
      if (provider) out.push(at(f, this, i, 'localStorage로 만든 비공개 상태 저장소예요(평문, 탭 잠금 없음). 암호화·잠금·내보내기를 확인하세요.'));
      else if (fileHint || SECRETISH.test(ctx)) out.push(at(f, this, i, '비밀로 보이는 값을 localStorage에 평문으로 둬요. 브라우저 데이터를 지우거나 기기를 바꾸면 복구할 길이 있는지 확인하세요.'));
    });
    eachLine(f, /\blocalStorage\s*\.\s*clear\s*\(/, (i) => {
      out.push(at(f, this, i, 'localStorage.clear()는 이 출처의 다른 값(다른 저장소·지갑 설정)도 지워요. 지울 범위를 확인하세요.'));
    });
    return out;
  },
};

// A3: the author left a TODO about where private state is stored.
const todoState: Rule = {
  id: 'A-todo', category: 'A', title: '비공개 상태 저장에 대한 TODO',
  run(f) {
    const out: Finding[] = [];
    f.comments.forEach((c, i) => {
      if (/\b(TODO|FIXME|XXX)\b/.test(c) && /private[\s_-]*state|privateState/i.test(c)) out.push(at(f, this, i, '비공개 상태 저장에 대한 TODO가 남아 있어요. 지금 상태가 어디에 남는지 확인하세요.'));
    });
    return out;
  },
};

// B1: export/import that only throws "not implemented".
const exportNotImpl: Rule = {
  id: 'B-export-not-implemented', category: 'B', title: "내보내기 'not implemented'",
  run(f) {
    const out: Finding[] = [];
    eachLine(f, /(^|[^.\w])(exportPrivateStates|importPrivateStates|exportSigningKeys|importSigningKeys)\s*(\(|:|=)/, (i, m) => {
      const body = near(f.code, i, 0, 3);
      if (/\bthrow\b/.test(body) && NOT_IMPL.test(body)) out.push(at(f, this, i, `${m[2]}가 'not implemented'로 던져요. 사용자가 상태를 백업하거나 기기를 옮길 수 없어요.`));
    });
    return out;
  },
};

// B2: backup the app wrote itself (an export inside an app provider, or a downloaded key/backup file).
const ownExport: Rule = {
  id: 'B-own-backup', category: 'B', title: '직접 만든 백업·내보내기',
  run(f) {
    const out: Finding[] = [];
    if (definesProvider(f)) {
      eachLine(f, /^\s*(async\s+)?exportPrivateStates\s*(\(|:)/, (i) => {
        const body = near(f.code, i, 0, 3);
        if (/\bthrow\b/.test(body)) return; // B1 covers 'not implemented'; other throws are not reported (RULES.md)
        out.push(at(f, this, i, '내보내기를 직접 구현했어요. 백업에 대기 중인 호출·세대 정보가 없으면 더 오래된 백업으로 덮을 수 있어요. 형식과 가져오기 충돌 처리를 확인하세요.'));
      });
    }
    const t = f.code.join('\n');
    if (/backup|credential|secret|restore/i.test(t)) {
      eachLine(f, /\bdownload\s*\(|URL\.createObjectURL\s*\(|new\s+Blob\s*\(/, (i) => {
        const ctx = near(f.code, i, 3, 3);
        if (/backup|credential|secret|key|restore/i.test(ctx)) out.push(at(f, this, i, '비밀을 파일로 내려받게 하는 백업을 직접 만들었어요. 그 파일이 낡았는지(체인보다 뒤인지) 알 방법이 있는지 확인하세요.'));
      });
    }
    return out;
  },
};

// B3: a hand-written provider with no export at all.
const noExport: Rule = {
  id: 'B-provider-no-export', category: 'B', title: '내보내기가 없는 저장소',
  run(f) {
    if (!definesProvider(f) || /exportPrivateStates/.test(f.code.join('\n'))) return [];
    let line = f.code.findIndex((l) => /\bclass\s+\w+|implements\s+PrivateStateProvider/.test(l));
    if (line < 0) line = f.code.findIndex((l) => /^\s*(async\s+)?setSigningKey\s*[(:<]/.test(l));
    return [at(f, this, line, '직접 만든 비공개 상태 저장소에 exportPrivateStates가 없어요. 백업·기기 이동 경로를 확인하세요.')];
  },
};

// C: a contract call that writes private state, with nothing that settles it after a cut-off.
const unjournaled: Rule = {
  id: 'C-call-no-journal', category: 'C', title: '일지·reconcile 없이 부르는 호출',
  run(f, p) {
    if (p.usesCallGuard || !p.usesPrivateStateId) return [];
    const out: Finding[] = [];
    eachLine(f, /\bsubmitCallTx\s*\(|\.callTx\s*\.\s*\w+\s*\(|\.callTx\s*\)?\s*\.\s*\w+\s*\(|\bcallTx\s*\[/, (i) => {
      out.push(at(f, this, i, '호출이 끊기면(새로고침·연결 끊김) 체인에 들어갔는지 모른 채 새 비공개 상태를 잃을 수 있어요. 일지와 재시작 뒤 reconcile이 있는지 확인하세요.'));
    });
    return out;
  },
};

// D: retry written by hand (resends without knowing whether the first try landed).
const ownRetry: Rule = {
  id: 'D-own-retry', category: 'D', title: '직접 짠 재시도',
  run(f) {
    const out: Finding[] = [];
    const seen = new Set<number>();
    const add = (i: number, msg: string) => { if (!seen.has(i)) { seen.add(i); out.push(at(f, this, i, msg)); } };
    eachLine(f, /\b(function\s+\w*(retry|backoff)\w*|(const|let)\s+\w*(retry|backoff)\w*\s*=\s*(async\s*)?(\(|function|<))/i, (i) =>
      add(i, '재시도 함수를 직접 만들었어요. 거래 제출을 감싼다면 앞선 제출이 체인에 들어갔는지 확인한 뒤에만 다시 보내는지 확인하세요.'));
    eachLine(f, /(^|[^\w.])retry(When)?\s*\(\s*(\{|\d|\w+\s*\))/, (i) =>
      add(i, 'rxjs retry를 직접 걸었어요. 감싼 것이 제출이라면 두 번 들어갈 수 있는지 확인하세요.'));
    eachLine(f, /\b(for|while)\s*\(.*\b(attempt|retries|retryCount|tries)\b/i, (i) =>
      add(i, '반복 시도 루프가 있어요. 거래 제출을 다시 보내는 루프인지 확인하세요.'));
    return out;
  },
};

// H1: no tab lock where browser code holds a private state provider.
const noTabLock: Rule = {
  id: 'H-no-tab-lock', category: 'H', title: '탭 잠금 없음',
  run(f, p) {
    if (!isBrowserFile(f)) return [];
    const out: Finding[] = [];
    eachLine(f, /\bprivateStateProvider\s*[:=](?!=)\s*(.*)$/, (i, m) => {
      if (TYPE_ANNOTATION.test(m[1])) return;
      if (p.hasTabLock) out.push(at(f, this, i, '탭 잠금(navigator.locks/BroadcastChannel)이 프로젝트에 있어요. 이 저장소의 쓰기도 그 잠금 안에 있는지 확인하세요.', true));
      else out.push(at(f, this, i, '브라우저에서 비공개 상태를 쓰는데 탭 잠금(navigator.locks/BroadcastChannel)이 프로젝트 어디에도 없어요. 두 탭이 같은 상태를 동시에 쓰면 한쪽 쓰기를 잃는지 확인하세요.'));
    });
    eachLine(f, /navigator\s*\.\s*locks\b|\bnew\s+BroadcastChannel\s*\(/, (i) =>
      out.push(at(f, this, i, '탭 잠금을 쓰는 곳이에요. 비공개 상태 쓰기가 모두 이 잠금 안에 있는지 확인하세요.', true)));
    return out;
  },
};

// H2: browser-only app state in localStorage (not a secret, but absent on another browser or device).
const lsLocal: Rule = {
  id: 'H-localstorage-state', category: 'H', title: 'localStorage에만 있는 앱 상태',
  run(f) {
    if (definesProvider(f)) return [];
    const fileHint = SECRETISH.test(f.rel.split('/').pop() ?? '') || /\bkeys?\.(t|j)sx?$/.test(f.rel);
    if (fileHint) return [];
    const out: Finding[] = [];
    eachLine(f, /\b(localStorage|sessionStorage)\s*\.\s*setItem\s*\(/, (i) => {
      const ctx = near(f.code, i, 4, 4) + '\n' + near(f.comments, i, 4, 1);
      if (!SECRETISH.test(ctx)) out.push(at(f, this, i, '앱 상태를 이 브라우저의 localStorage에만 둬요. 다른 브라우저·기기에서는 없고 체인과 대조하지 않아요. 체인에서 다시 읽을 수 있는 값인지 확인하세요.'));
    });
    return out;
  },
};

// H3: stops when this device has no private state (no way to bring it from elsewhere).
const deadEnd: Rule = {
  id: 'H-no-state-dead-end', category: 'H', title: '이 기기에 상태가 없으면 막힘',
  run(f) {
    const out: Finding[] = [];
    eachLine(f, /privateStateProvider\s*(\.\s*forContract\s*\([^)]*\))?\s*\.\s*get\s*\(/, (i) => {
      const after = near(f.code, i, 0, 4);
      if (/(===?\s*null|===?\s*undefined|!\s*\w+\s*\)|\?\?\s*throw)/.test(after) && /\bthrow\b/.test(after)) out.push(at(f, this, i, '이 기기에 비공개 상태가 없으면 오류로 끝나요. 다른 브라우저·기기에서 이어 하려는 사용자가 상태를 가져올 길이 있는지 확인하세요.'));
    });
    return out;
  },
};

// H4: public state mirrored to an off-chain shared index.
const offChainIndex: Rule = {
  id: 'H-offchain-index', category: 'H', title: '체인 밖 공유 색인',
  run(f) {
    const out: Finding[] = [];
    eachLine(f, /from\s+['"](firebase\/(firestore|database)|@supabase\/supabase-js)['"]/, (i) =>
      out.push(at(f, this, i, '체인 상태를 체인 밖 공유 저장소(Firebase·Supabase)에 따로 두고 있어요. 체인과 어긋날 때 어느 쪽을 믿는지 확인하세요.')));
    return out;
  },
};

export const RULES: Rule[] = [inMemory, lsSecret, todoState, exportNotImpl, ownExport, noExport, unjournaled, ownRetry, noTabLock, lsLocal, deadEnd, offChainIndex];

/** Project-wide facts; computed over every readable file before the rules run. */
export function gatherFacts(files: SourceFile[]): ProjectFacts {
  let hasTabLock = false, usesCallGuard = false, usesPrivateStateId = false;
  for (const f of files) {
    const t = f.code.join('\n');
    if (/navigator\s*\.\s*locks\b|\bBroadcastChannel\b/.test(t)) hasTabLock = true;
    if (/from\s+['"]@proof-kit\/call-guard|from\s+['"][^'"]*call-guard[^'"]*['"]|\.reconcile\s*\(/.test(t)) usesCallGuard = true;
    if (/\bprivateStateId\b/.test(t)) usesPrivateStateId = true;
  }
  return { hasTabLock, usesCallGuard, usesPrivateStateId };
}

/** Signs that the folder keeps private state on the device at all (for the "필요 없음" verdict). */
export function privateStateSigns(files: SourceFile[], findings: Finding[]): string[] {
  const signs: string[] = [];
  for (const f of files) {
    const t = f.code.join('\n');
    if (/\bprivateStateId\b/.test(t)) signs.push(`${f.rel}: privateStateId`);
    else if (definesProvider(f)) signs.push(`${f.rel}: 직접 만든 저장소`);
    else if (/\bwitnesses\b/.test(t) && /privateState\b/.test(t)) signs.push(`${f.rel}: 비공개 상태를 쓰는 증인`);
  }
  for (const x of findings) if (x.rule === 'A-localstorage-secret' || x.rule === 'A-inmemory') signs.push(`${x.file}:${x.line}: ${x.rule}`);
  return signs;
}
