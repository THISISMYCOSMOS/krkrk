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
  hasUnloadWarning: boolean;   // a beforeunload handler anywhere (C-deploy-no-unload-guard)
  witnessReadsPrivateState: boolean; // some witness takes privateState (else calls cannot change it: C-call-no-journal)
  privateStateRead: boolean;   // a witness or app code reads the stored private state (else losing it loses nothing)
  callsExport: boolean;        // some code calls .exportPrivateStates( (B-no-backup-path)
  browserRoots: Set<string>;   // package roots that hold a .tsx/.jsx file (C-deploy-no-unload-guard)
  witnessesKeepState?: boolean; // every witness hands the private state back unchanged: no call changes it (C-call-no-journal)
  emptyStateMakers?: Set<string>; // names defined as `() => ({})` / `return {}`: a "new" state that holds nothing (A-silent-fresh)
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

/** The line with the contents of string literals blanked (quotes kept). Single-line only. */
export const stripStrings = (l: string) => l.replace(/(['"`])((?:\\.|(?!\1)[^\\])*)\1/g, (_m, q: string, body: string) => q + ' '.repeat(body.length) + q);

const near = (arr: string[], i: number, before: number, after: number) =>
  arr.slice(Math.max(0, i - before), i + after + 1).join('\n');

// A1: in-memory private state provider (gone on reload). A hand-written Map store is A-own-inmemory (C32).
const inMemory: Rule = {
  id: 'A-inmemory', category: 'A', title: '메모리에만 있는 비공개 상태 저장소',
  run(f) {
    const out: Finding[] = [];
    eachLine(f, /\b[iI]nMemory\w*PrivateStateProvider\b/, (i) => {
      if (IMPORT_LINE.test(f.code[i]) || !/\b[iI]nMemory\w*PrivateStateProvider\b/.test(stripStrings(f.code[i]))) return; // the name inside an error message (C3b)
      out.push(at(f, this, i, '비공개 상태를 메모리에만 둬요. 새로고침·탭 닫기 뒤 상태(서명 키 포함)가 남는지 확인하세요.'));
    });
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
      if (/\bthrow\b/.test(body) && NOT_IMPL.test(body)) out.push(at(f, this, i, `${m[2]}가 'not implemented'로 던져요. 사용자가 상태를 백업하거나 기기를 옮길 수 없어요. 공식 내보내기(levelPrivateStateProvider의 exportPrivateStates) 또는 vault를 쓸 수 있는지 확인하세요.`));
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
    if (p.witnessesKeepState) return []; // read-only witnesses (example-bboard): there is no new state to lose
    if (p.usesCallGuard || !p.usesPrivateStateId || !p.witnessReadsPrivateState) return []; // no witness sees private state: calls cannot change it (C3b)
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
    // a wrapper named for the private state or a secret: `const base = await readPrivateState(…); if (!base) throw` (C3b)
    eachLine(f, /(const|let)\s+(\w+)\s*=\s*await\s+[\w.]*?(PrivateState|Secret)\w*\s*\(/, (i, m) => {
      if (/privateStateProvider/.test(f.code[i])) return; // the direct form below
      const v = m[2];
      const after = near(f.code, i, 0, 2);
      if (new RegExp(`(!\\s*${v}\\b|\\b${v}\\s*===?\\s*(null|undefined))[^\\n]*\\)\\s*\\{?\\s*(\\n\\s*)?throw\\b`).test(after)) out.push(at(f, this, i, '이 기기에 비공개 상태(또는 비밀)가 없으면 오류로 끝나요. 다른 브라우저·기기에서 이어 하려는 사용자가 상태를 가져올 길이 있는지 확인하세요.'));
    });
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


// B4 (C3b): the official Level store has exportPrivateStates, but nothing in the app ever calls it.
const noBackupPath: Rule = {
  id: 'B-no-backup-path', category: 'B', title: '내보내기가 있는 저장소인데 백업 경로 없음',
  run(f, p) {
    if (p.callsExport || !p.privateStateRead) return [];
    const out: Finding[] = [];
    eachLine(f, /(^|[^\w.])levelPrivateStateProvider\s*(<[^>]*>)?\s*\(/, (i) => {
      if (IMPORT_LINE.test(f.code[i]) || /\bfunction\s+levelPrivateStateProvider\b/.test(f.code[i])) return;
      out.push(at(f, this, i, '공식 Level 저장소는 exportPrivateStates로 내보낼 수 있는데, 앱 어디에서도 부르지 않아요. 브라우저 데이터를 지우거나 비밀번호를 잊거나 기기를 바꾸면 상태를 되살릴 길이 있는지 확인하세요.'));
    });
    return out;
  },
};

// ---- C32 (FABLE-MIDNIGHT-QUEUE M5): four rules where the official docs describe the behaviour but give no tool. ----

/** Package root of a path: up to and including the first segment that is not packages/apps/examples. */
export function packageRoot(rel: string): string {
  const seg = rel.split('/');
  let i = 0;
  while (i < seg.length - 1 && /^(packages|apps|examples)$/.test(seg[i])) i++;
  return seg.slice(0, Math.min(i + 1, seg.length - 1)).join('/');
}

// M5-1: findDeployedContract with initialPrivateState and no look at what is stored overwrites the stored state
// (the official guide warns about this). Quiet when the code reads the stored state first or uses joinOnce().
const STORED_CHECK = /privateStateProvider[\s\S]*?\.get\s*\(|\b(get|read|load)\w*PrivateState\w*\s*\(|\bjoinOnce\s*\(/;
const joinOverwrite: Rule = {
  id: 'A-join-overwrite', category: 'A', title: 'join이 저장된 비공개 상태를 덮어씀',
  run(f, p) {
    if (!p.privateStateRead) return [];
    const out: Finding[] = [];
    eachLine(f, /(^|[^\w.])findDeployedContract\s*(<[^>]*>)?\s*\(/, (i) => {
      if (IMPORT_LINE.test(f.code[i])) return;
      const args = f.code.slice(i, i + 9);
      const end = args.findIndex((l, k) => k > 0 && /^\s*\}\s*\)/.test(l));
      const block = /\}\s*\)/.test(args[0]) ? args[0] : (end > 0 ? args.slice(0, end + 1) : args).join('\n');
      if (!/\binitialPrivateState\b/.test(block)) return;
      const before = near(f.code, i, 15, 0);
      if (STORED_CHECK.test(before + '\n' + block)) return;
      // a fresh private state id per join (generatePrivateStateId(), randomUUID()) has nothing stored to overwrite
      const id = /\bprivateStateId\s*(?::\s*(\w+))?\s*[,}\n]/.exec(block);
      const idVar = id ? (id[1] ?? 'privateStateId') : null;
      if (idVar && new RegExp(`\\b${idVar}\\s*=\\s*(await\\s+)?[\\w.]*(generate|random|uuid|fresh|new)\\w*\\s*\\(`, 'i').test(before + '\n' + block)) return;
      out.push(at(f, this, i, 'findDeployedContract에 initialPrivateState를 넘기면 이 기기에 저장된 비공개 상태를 덮어써요(공식 가이드의 경고). 저장된 상태가 있으면 넘기지 않는지(joinOnce 또는 먼저 get) 확인하세요.'));
    });
    return out;
  },
};

// N1 (FINDINGS 2026-12-22 H1–H4; reverses the RULES.md H-no-state-dead-end note that left this out as "the official
// way"): a value is read from the private-state store and, when it is absent, a NEW state is made in its place with
// no error — `existing ?? createXPrivateState(randomBytes(32))`, `existing ?? { secretKey: randomBytes(32), … }`,
// `if (!s) s = freshState()`, `s ? s : fresh()`, or `if (s !== null) return find(…); return find({ initialPrivateState:
// fresh() })`. On another device, after a wiped store or a changed store password, a returning participant silently
// starts with a new secret. Found by the mechanism (a store read, then a fallback / if-missing branch whose value makes
// a new state or draws randomness), never by an app's names. Quiet when the fallback throws, keeps a constant, or
// derives the state again from a seed (`deriveX(seed)` with no randomness: the same secret comes back).
const STORE_GET = /(?:\b[pP]rivateState\w*|\bproviders?\b|\bprovider\w*|\bprivateStates\b|\bvault\b|\bforContract\s*\([^)]*\))[\w$.?!\s]*\.\s*get\s*\(/;
// `providers.cacheProvider.get(`: another provider's get is not the private-state store
const OTHER_PROVIDER = /\.\s*(\w+Provider)\s*[?!]?\s*\.\s*get\s*\($/;
const storeGet = (t: string) => {
  const m = STORE_GET.exec(t);
  if (!m) return false;
  const o = OTHER_PROVIDER.exec(m[0]);
  return !o || /state|vault|secret/i.test(o[1]);
};
const READ_INTO = /(?:(?:const|let|var)\s+(?=\w+\b[^=]*=)|^\s*(?=\w+\s*=(?![=>])))(\w+)\b[^=]*=\s*(?:await\s+)?\(?\s*(?:await\s+)?(.*)$/;
const VAULT_OPEN = /\b\w*[vV]ault\w*\s*[?!]?\s*\.\s*open\s*\(/;
// the person is asked before the new state is made ("new participant?"): not silent
const ASKS = /\b(?:ask|confirm|prompt)\w*\s*\(/i;
/** From the `{` at or after offset `from` on line k: the last line of that block (-1: not closed within 40 lines). */
const blockEnd = (code: string[], k: number, from: number) => {
  let depth = 0, opened = false;
  for (let j = k; j < Math.min(code.length, k + 40); j++) {
    for (const ch of j === k ? code[j].slice(from) : code[j]) {
      if (ch === '{') { depth++; opened = true; } else if (ch === '}') { depth--; if (opened && depth === 0) return j; }
    }
  }
  return -1;
};
const READ_WRAPPED = /(?:const|let|var)\s+(\w+)\b[^=]*=\s*await\s+[\w.]*?(?:get|read|load)\w*PrivateState\w*\s*\(/;
// a value that makes a new state or a new secret: a create / new / init / fresh / empty / default … PrivateState|State|
// Secret|Key call or name, `new XState(`, or randomness (randomBytes, getRandomValues, randomUUID, random…()), or fresh()
const FRESH = /\b(?:create|new|init|initial|fresh|make|empty|default|gen(?:erate)?)\w*(?:PrivateState|State|Secret|Key)\w*\b|\bnew\s+\w*(?:PrivateState|State|Secret)\w*\s*\(|\brandom\w*\s*\(|\bgetRandomValues\s*\(|\brandomUUID\s*\(|\bfresh\s*\(/i;
const RANDOM = /\brandom\w*\s*\(|\bgetRandomValues\s*\(|\brandomUUID\s*\(/i;
const makesNew = (rhs: string, empty?: Set<string>) => {
  if (!FRESH.test(rhs) || /\bthrow\b/.test(rhs)) return false;
  if (/\bderive\w*\s*\(/i.test(rhs) && !RANDOM.test(rhs)) return false; // derived again from a seed: the same secret
  const call = /^\s*(?:[\w$]+\.)*([\w$]+)\s*\(\s*\)\s*$/.exec(rhs);
  if (call && empty?.has(call[1])) return false; // a maker defined as `() => ({})`: a new state that holds nothing loses nothing
  return true;
};
/** The line where the if statement starting on line k ends: its block's closing brace, or its single statement's `;`. */
const branchEnd = (code: string[], k: number) => {
  let depth = 0, opened = false;
  const from = code[k].search(/\bif\s*\(/);
  for (let j = k; j < Math.min(code.length, k + 40); j++) {
    const t = j === k ? code[j].slice(from) : code[j];
    for (const ch of t) {
      if (ch === '{') { depth++; opened = true; } else if (ch === '}') { depth--; if (opened && depth === 0) return j; }
    }
    if (!opened && /;\s*$/.test(t)) return j;
  }
  return -1;
};
/** The text from `from` on line i to the end of the statement (the first `;`), at most 5 lines. */
const rhsOf = (code: string[], i: number, from: number) => {
  const t = [code[i].slice(from), ...code.slice(i + 1, i + 5)].join('\n');
  const semi = t.indexOf(';');
  return semi >= 0 ? t.slice(0, semi) : t;
};
/** The line of the `catch` whose try block holds offset `from` of line i (the block closes within 12 lines), or -1. */
const catchOf = (code: string[], i: number, from: number) => {
  let depth = 0;
  for (let j = i; j < Math.min(code.length, i + 13); j++) {
    for (let c = j === i ? from : 0; c < code[j].length; c++) {
      if (code[j][c] === '{') depth++;
      else if (code[j][c] === '}' && --depth < 0) {
        if (/^\s*catch\b/.test(code[j].slice(c + 1))) return j;
        return /^\s*$/.test(code[j].slice(c + 1)) && /^\s*catch\b/.test(code[j + 1] ?? '') ? j + 1 : -1;
      }
    }
  }
  return -1;
};
const MAKES = /\b\w+\s*=(?![=>])|\breturn\b|\.\s*(?:set|create)\s*\(/;
const silentFresh: Rule = {
  id: 'A-silent-fresh', category: 'A', title: '저장된 비공개 상태가 없으면 조용히 새로 만듦',
  run(f, p) {
    // nothing (witness or app code) reads the stored private state: a new one loses nothing. Not the witness-only gate
    // of A-join-overwrite: an app can keep its secret in private state and pass it to circuits as an argument.
    if (!p.privateStateRead) return [];
    const empty = p.emptyStateMakers;
    const isNew = (rhs: string) => makesNew(rhs, empty);
    const out: Finding[] = [];
    const seen = new Set<number>();
    const add = (i: number) => {
      if (seen.has(i)) return;
      seen.add(i);
      out.push(at(f, this, i, '저장된 비공개 상태가 없으면 오류 없이 새 상태(새 비밀)를 만들어요. 다른 기기·지운 저장소·바뀐 저장소 비밀번호에서 기존 참가자가 이 길로 들어오면 체인에 올린 약속과 손에 든 비밀이 소리 없이 갈라져요. 없을 때 멈추고 사람에게 묻는지(원래 기기·백업 가져오기, 또는 새 참가자임을 따로 밝히기. 예: vault open() / create()) 확인하세요.'));
    };
    const code = f.code.map(stripStrings);
    // the if on line k (the state is missing): its branch stores a new state with .set( or .create(, without asking first
    const madeInBranch = (k: number) => {
      const end = branchEnd(code, k);
      for (let j = k; j <= end; j++) {
        const st = /\.\s*(?:set|create)\s*\(/.exec(code[j]);
        if (st && isNew(rhsOf(code, j, st.index + st[0].length)) && !ASKS.test(code.slice(k, j + 1).join('\n'))) { add(j); return true; }
      }
      return false;
    };
    for (let i = 0; i < code.length; i++) {
      const l = code[i];
      // inline: (await provider.get(k)) ?? fresh
      const inl = /\.\s*get\s*\([^)]*\)\s*\)?\s*(\?\?=?|\|\|)/.exec(l);
      if (inl && storeGet(l.slice(0, inl.index + inl[0].length)) && isNew(rhsOf(code, i, inl.index + inl[0].length))) add(i);
      // get(k).then((s) => s ?? fresh), and vault.update(…, (cur) => cur ?? fresh): the read value is a callback argument
      const isGet = storeGet(l);
      if (isGet || /\b\w*[vV]ault\w*\s*\.\s*update\s*\(/.test(l)) {
        const stmt = rhsOf(code, i, 0);
        const cb = (isGet ? /\.\s*then\s*\(\s*(?:async\s*)?\(?\s*(\w+)\b[^=]*=>/ : /,\s*(?:async\s*)?\(?\s*(\w+)\b[^=,]*=>/).exec(stmt);
        const fb = cb && new RegExp(`\\b${cb[1]}\\s*(?:\\?\\?=?|\\|\\|)`).exec(stmt.slice(cb.index + cb[0].length));
        if (cb && fb && isNew(stmt.slice(cb.index + cb[0].length + fb.index + fb[0].length))) add(i);
      }
      // if (!(await provider.get(k))) { … set(k, fresh) … }
      const inIf = /\bif\s*\(\s*!\s*\(\s*await\b/.exec(l);
      if (inIf && isGet) madeInBranch(i);
      // vault.open(…).catch(() => fresh), try { … vault.open(…) … } catch { … fresh … }: "no state here" answered with a new one
      if (VAULT_OPEN.test(l)) {
        const stmt = rhsOf(code, i, 0);
        const c = /\.\s*catch\s*\(/.exec(stmt);
        if (c && isNew(stmt.slice(c.index)) && !ASKS.test(stmt)) add(i);
        const k = c ? -1 : catchOf(code, i, l.search(VAULT_OPEN));
        const t = k >= 0 ? /\bcatch\b/.exec(code[k]) : null;
        if (t) {
          const end = blockEnd(code, k, t.index);
          for (let j = k; j <= end; j++) {
            const u = j === k ? code[j].slice(t.index) : code[j];
            const as = MAKES.exec(u);
            if (as && !ASKS.test(code.slice(k, j + 1).join('\n')) && isNew(rhsOf(code, j, (j === k ? t.index : 0) + as.index + as[0].length))) { add(j); break; }
          }
        }
      }
      // a store read into a variable v, then within the next 12 lines a fallback for a missing v that makes a new state
      const m = READ_INTO.exec(l);
      const w = READ_WRAPPED.exec(l);
      const v = w ? w[1] : m && storeGet(m[2]) && !/\.\s*then\s*\(/.test(m[2]) ? m[1] : null;
      if (!v) continue;
      let missing = `!\\s*${v}\\b|\\b${v}\\s*(?:===?|==)\\s*(?:null|undefined)\\b|\\b(?:\\w+\\.)?isNil\\s*\\(\\s*${v}\\s*\\)`;
      const present = `\\b${v}\\s*(?:!==?|!=)\\s*(?:null|undefined)\\b|\\b${v}\\s*\\)`;
      const eq = l.indexOf('=');
      for (let k = i; k < Math.min(code.length, i + 13); k++) {
        const from = k === i ? eq + 1 : 0;
        const t = code[k].slice(from);
        // v ?? fresh, v || fresh, v ??= fresh
        const fb = new RegExp(`\\b${v}\\s*(\\?\\?=?|\\|\\|)`).exec(t);
        if (fb && isNew(rhsOf(code, k, from + fb.index + fb[0].length))) { add(k); continue; }
        // v ? v : fresh, v === null ? fresh : v, !v ? fresh : v
        const tern = new RegExp(`(?:${missing}|\\b${v}\\b(?:\\s*(?:!==?|!=)\\s*(?:null|undefined))?)\\s*\\)?\\s*\\?(?![?.])`).exec(t);
        if (tern && isNew(rhsOf(code, k, from + tern.index + tern[0].length))) { add(k); continue; }
        if (k === i) continue;
        // const isNew = v == null; … if (isNew)
        const flag = new RegExp(`(?:const|let|var)\\s+(\\w+)\\s*=\\s*(?:${missing})\\s*;?\\s*$`).exec(code[k]);
        if (flag) { missing += `|\\b${flag[1]}\\b`; continue; }
        // if (!v) v = fresh / if (v === null) { v = fresh … } / if (!v) return fresh (a throw on the way does not clear it:
        // `if (!v) { if (strict) throw …; return fresh() }` still starts fresh when not strict)
        if (new RegExp(`\\bif\\s*\\(\\s*(?:${missing})`).test(code[k])) {
          if (madeInBranch(k)) continue;
          for (let j = k; j < Math.min(code.length, k + 3); j++) {
            const u = j === k ? code[j].slice(code[j].indexOf(')') + 1) : code[j];
            const as = new RegExp(`(?:\\b${v}\\s*=(?![=>])|\\breturn\\b)`).exec(u);
            if (as && !ASKS.test(code.slice(k, j + 1).join('\n')) && isNew(rhsOf(code, j, (j === k ? code[j].indexOf(')') + 1 : 0) + as.index + as[0].length))) { add(j); break; }
          }
        }
        // if (v !== null) return find(…); return find({ … initialPrivateState: fresh() }) — the code after the present
        // branch is the missing case. Skip the branch (its block or its one statement), then look at the next 12 lines
        // up to the end of the enclosing block (code after a plain throw there never runs; a throw under an if does not
        // end the missing case). A deployContract call (a new contract) is quiet.
        if (new RegExp(`\\bif\\s*\\(\\s*(?:${present})`).test(code[k])) {
          const end = branchEnd(code, k);
          let depth = 0;
          for (let j = end + 1; end >= 0 && j < Math.min(code.length, end + 13); j++) {
            const ip = /\binitialPrivateState\s*:/.exec(code[j]);
            if (ip && isNew(rhsOf(code, j, ip.index + ip[0].length).split(/,\s*\n|\n\s*\}/)[0])) {
              const opener = code.slice(end + 1, j + 1).join('\n');
              if (!/(?<![\w.])deployContract\s*\(/.test(opener)) { add(j); break; }
            }
            const as = new RegExp(`\\b${v}\\s*=(?![=>])`).exec(code[j]);
            if (as && isNew(rhsOf(code, j, as.index + as[0].length))) { add(j); break; }
            for (const ch of code[j]) depth += ch === '{' ? 1 : ch === '}' ? -1 : 0;
            if (depth < 0) break; // the enclosing function or block closed
          }
        }
      }
    }
    return out;
  },
};

// M5-2: a browser deploy with no close warning and no recovery path. Closing the page mid-deploy loses the new
// contract's signing key and initial private state (the official guide only says "keep the page open").
const deployNoGuard: Rule = {
  id: 'C-deploy-no-unload-guard', category: 'C', title: '배포 중 닫기 경고·복구 경로 없음',
  run(f, p) {
    if (p.hasUnloadWarning) return [];
    if (!isBrowserFile(f) && !p.browserRoots.has(packageRoot(f.rel))) return [];
    if (/\b(submitDeployTx|createUnprovenDeployTx)\b/.test(f.code.join('\n'))) return []; // split deploy: the app handles the steps itself
    const out: Finding[] = [];
    eachLine(f, /(^|[^\w.])deployContract\s*(<[^>]*>)?\s*\(/, (i) => {
      if (IMPORT_LINE.test(f.code[i]) || /\bfunction\s+deployContract\b/.test(f.code[i])) return;
      out.push(at(f, this, i, '브라우저에서 배포하는데 닫기 경고(beforeunload)도 복구 경로도 없어요. 배포가 끝나기 전에 탭을 닫으면 새 계약의 서명 키와 초기 비공개 상태를 잃어요. 배포 중 닫기를 경고하는지 확인하세요.'));
    });
    return out;
  },
};

// M5-3: calls bundled in a contract-scoped transaction. call-guard keeps one journal entry per (contract, state id)
// and does not cover this path, so a cut-off scope is not settled by reconcile().
const scopedCall: Rule = {
  id: 'C-scoped-call', category: 'C', title: 'scope로 묶은 호출(call-guard 미지원)',
  run(f) {
    const out: Finding[] = [];
    const re = /(?<!\w)with(Ledger[89])?ContractScopedTransaction\s*(<[^>]*>)?\s*(\(|\??\.\s*(bind|call|apply)\s*\()/;
    f.code.forEach((l, i) => {
      if (IMPORT_LINE.test(l) || !re.test(stripStrings(l))) return;
      out.push(at(f, this, i, 'scope로 묶은 호출이에요. call-guard는 이 경로를 지원하지 않아요(일지는 계약·상태 id마다 하나). 끊기면 scope 안의 어느 상태가 저장됐는지 따로 확인하세요.'));
    });
    return out;
  },
};

// M5-4: a hand-written in-memory provider where the official levelPrivateStateProvider (browser IndexedDB and Node,
// encrypted, with export/import) would do. (Was the second half of A-inmemory.)
const ownInMemory: Rule = {
  id: 'A-own-inmemory', category: 'A', title: '공식 Level 저장소 대신 직접 짠 인메모리 저장소',
  run(f) {
    if (!definesProvider(f) || /localStorage|indexedDB|IDB|level/i.test(f.code.join('\n'))) return [];
    const first = f.code.findIndex((l) => /new\s+Map\s*[<(]/.test(l));
    if (first < 0) return [];
    return [at(f, this, first, '직접 짠 저장소가 Map(메모리)에 상태를 둬요. 새로고침하면 사라져요. 공식 levelPrivateStateProvider(브라우저 IndexedDB·Node, 암호화·내보내기 있음) 또는 vault로 바꿀 수 있는지 확인하세요.')];
  },
};

export const RULES: Rule[] = [inMemory, ownInMemory, lsSecret, todoState, joinOverwrite, silentFresh, exportNotImpl, ownExport, noExport, noBackupPath, unjournaled, deployNoGuard, scopedCall, ownRetry, noTabLock, lsLocal, deadEnd, offChainIndex];

/** Project-wide facts; computed over every readable file before the rules run. */
export function gatherFacts(files: SourceFile[]): ProjectFacts {
  let hasTabLock = false, usesCallGuard = false, usesPrivateStateId = false, hasUnloadWarning = false, witnessReadsPrivateState = false, callsExport = false, appReadsPrivateState = false;
  // witnesses that take the private state, how many of the tuples they return start with that same state, and all tuples
  let takes = 0, keeps = 0, tuples = 0, mutates = false;
  const browserRoots = new Set<string>();
  const emptyStateMakers = new Set<string>();
  for (const f of files) {
    const t = f.code.join('\n');
    for (const m of t.matchAll(/(?:const|let|var)\s+(\w+)\s*(?::[^=]+)?=\s*(?:async\s*)?\(\s*\)\s*(?::\s*[\w<>.\[\]| ]+)?=>\s*\(\s*\{\s*\}\s*\)/g)) emptyStateMakers.add(m[1]);
    for (const m of t.matchAll(/function\s+(\w+)\s*\(\s*\)[^{]*\{\s*return\s*\{\s*\}\s*;?\s*\}/g)) emptyStateMakers.add(m[1]);
    if (/\bbeforeunload\b|\bonbeforeunload\b/.test(t)) hasUnloadWarning = true;
    if (/\bWitnessContext\b|\(\s*\{\s*privateState\b|\bprivateState\s*\.\s*\w+/.test(t)) witnessReadsPrivateState = true;
    if (!/\.d\.[cm]?ts$/.test(f.rel) && (/\bWitnessContext\b|\(\s*\{\s*privateState\b/.test(t))) {
      takes += [...t.matchAll(/\(\s*(?:\{[^{}]*\bprivateState\b[^{}]*\}|\w+\s*:\s*WitnessContext\b)/g)].length;
      keeps += [...t.matchAll(/(?:=>|\breturn)\s*\(?\s*\[\s*(?:\w+\s*\.\s*)?privateState\s*[,\]]/g)].length;
      tuples += [...t.matchAll(/(?:=>|\breturn)\s*\(?\s*\[/g)].length;
      if (/\bprivateState\s*(?:[?!]?\.\s*\w+|\[[^\]]*\])+\s*(?:=(?![=>])|\+=|-=|\+\+|--|\?\?=|\|\|=)|\bprivateState\s*=(?![=>])|\bprivateState\b[\w.?!\[\]]*\.\s*(?:set|push|pop|shift|unshift|splice|add|delete|clear|fill|sort|reverse)\s*\(|Object\.assign\(\s*(?:\w+\.)?privateState\b|\bdelete\s+(?:\w+\.)?privateState\b/.test(t)) mutates = true;
    }
    if (/\.(tsx|jsx)$/.test(f.rel)) browserRoots.add(packageRoot(f.rel));
    if (/\.\s*exportPrivateStates\s*\(/.test(t)) callsExport = true;
    if (/privateStateProvider[^;]{0,120}?\.\s*get\s*\(/.test(t)) appReadsPrivateState = true;
    if (/navigator\s*\.\s*locks\b|\bBroadcastChannel\b/.test(t)) hasTabLock = true;
    if (/from\s+['"]@proof-kit\/call-guard|from\s+['"][^'"]*call-guard[^'"]*['"]|\.reconcile\s*\(/.test(t)) usesCallGuard = true;
    if (/\bprivateStateId\b/.test(t)) usesPrivateStateId = true;
  }
  return { hasTabLock, usesCallGuard, usesPrivateStateId, hasUnloadWarning, witnessReadsPrivateState, privateStateRead: witnessReadsPrivateState || appReadsPrivateState,
    witnessesKeepState: takes > 0 && keeps >= takes && tuples === keeps && !mutates, callsExport, browserRoots, emptyStateMakers };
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
