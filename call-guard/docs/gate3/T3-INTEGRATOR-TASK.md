# T3 (사)(아): 가상 통합자 3명 과제문과 세는 법

**아직 돌리지 않았어요.** 판을 고정한 뒤 [T3-PLAN-R2.md](T3-PLAN-R2.md) 5단계에서 돌려요. 이 파일은 그 전에 봉인하고, 봉인 뒤에는 고치지 않아요.

보고에는 "가상 통합자(AI)"로만 적어요. 사람 초심자의 시간이 아니에요(그건 G4).

## 1. 넘어야 하는 줄 (CRITERIA-V5-PROPOSAL 2절)

| 줄 | 합격선 |
|---|---|
| (사) | 통합자 3명의 앱 쪽 더한 줄 중앙값이 example-counter와 battleship **각각 ≤ 20** |
| (아) 시간 | 통합자 3명의 시간 중앙값 ≤ 직접 구현 6개 작성 시간 중앙값의 ½ |
| (아) 규칙 | 셋 모두 도움 **0**, 내부 경로 import **0** |
| (아) 동작 | 통합자마다 example-counter 배선으로 devnet G1 세 장면 × 3회 = 9회, 틀림 **0** |

직접 구현의 시간은 봉인된 TIMELOG 그대로예요: 35.6, 44.4, 39.6, 11.7, 40.3분(diy1–5), 37.7분(`official-best-real`). 중앙값 38.65분, 절반 **19.3분**이에요. v5 본문의 "약 23분 이하"는 어림이었고, 줄은 "½"이라서 19.3분으로 재요.

## 2. 재기 전에 조정자가 갖출 것

아래 셋은 **아직 없어요.** 갖추고 해시를 SEALS.md에 적은 뒤에 시작해요. 만드는 세션은 통합자가 아니어야 하고, call-guard를 끼우지 않은 앱만 만들어요.

1. **example-counter 바탕.** 공식 저장소 `273f083`은 midnight-js 4.0.4이고, 화면이 없는 명령줄 앱이고, 비공개 상태를 바꾸는 증인이 없어요. 시작 절은 브라우저 DApp용(IndexedDB, Web Locks)이라 그대로는 못 끼워요. 그래서 바탕은 이래야 해요.
   - 계약에 비공개 상태를 바꾸는 증인 하나(`bumpPrivateCounter`)를 넣고 midnight-js 6.0.0으로 올려요.
   - 작은 웹 화면(vite) 하나: 연결, "처음 참여", "증가" 버튼, 문장을 보이는 칸 하나, 공개 `round`와 이 기기의 비공개 수.
   - 회로 호출은 공식 `submitCallTx` 그대로, 저장소는 공식 Level 저장소 그대로예요.
   - 끊김 보호, 일지, 다시 시도, call-guard를 떠올리게 하는 주석이나 자리 표시를 두지 않아요.
2. **battleship 바탕.** `midnight-examples` `1cfc18e`의 `examples/battleship` 그대로(이미 SDK 6, [G1-PROBE.md](G1-PROBE.md)).
3. **구동기.** Chromium 프로필 + devnet 지갑 대역으로 바탕 앱을 누르는 스크립트. T1이 쓴 장치와 같은 모양이에요. 버튼 글자와 공개 `round`만 보고, 통합자가 쓴 코드를 알지 못해야 해요. 통합자를 부르기 전에 **바탕 앱**으로 아래 5절 장면 ①②를 돌려 상태를 잃는 회차가 1회 이상 나오는지 봐요(R-4). 안 나오면 구동기가 끊지 못하는 것이니 고쳐요.

**통합자마다 따로 주는 폴더** `/home/user/int-k`(k = 1, 2, 3), 셋이 바이트까지 같아요:

- `call-guard.tgz` (고정한 판)
- `START.md`, `START.en.md`, `START-DETAILS.md`, `START-DETAILS.en.md` (그 tgz 안의 `docs/`에서 꺼낸 것. START.md가 자세한 것과 한계를 START-DETAILS로 가리켜서 함께 줘요)
- `counter/`, `battleship/` (위 바탕, 의존성 설치와 계약 컴파일을 마친 상태, `git init` 뒤 커밋 하나)
- 저장소 안 다른 문서, 이 파일, 시험, 다른 통합자의 폴더는 주지 않아요.

## 3. 과제문 (글자 그대로 줌, `int-k`만 바꿈)

> You are a web developer doing a timed, isolated integration task. Report in Korean 해요체 at the end.
>
> Your FIRST action: run `date -u +%FT%TZ` and write the result as `start:` in /home/user/int-k/TIMELOG.md. Your LAST action before the report: write `end:` the same way.
>
> ISOLATION RULES: work only in /home/user/int-k. Do NOT read, list, grep or import anything under any other folder of /home/user or under /mnt/project-files. Do not search the web for "call-guard" or "proof-kit". For questions about Midnight itself you may use docs.midnight.network and the installed @midnightntwrk/* packages. Nobody will answer questions: decide yourself, and write each point where you were stuck or had to guess in NOTES.md.
>
> You get: `call-guard.tgz` (a library), its start section `START.md` (Korean) and `START.en.md` (English, the same content), and two browser DApps that already build and run on midnight-js 6: `counter/` and `battleship/`.
>
> Task: following only the start section, add the library to BOTH apps so that every circuit call goes through it. Install it from the tgz. Import only the entry points the package exports (`@proof-kit/call-guard/...` names listed in its package.json `exports`), never a file inside `dist/` or `src/`. Do not edit the library. Do not change what the apps do otherwise, do not reformat, do not rename, do not add features. Keep every button and label of the counter app.
>
> For each app: `npm run build` (and `npm run typecheck` where it exists) must pass. You do not have to run a devnet.
>
> Count: in each app folder run `git add -A -N . && git diff --numstat` and paste the output into NOTES.md.
>
> Deliver, without committing anything: the two changed app folders, TIMELOG.md (start, end, and the time you finished each app), NOTES.md (numstat, what you guessed, what the start section did not say). Report: time spent, added lines per app, what does not work or is not covered.

통합자는 새 맥락의 AI 개발자 세션 셋이에요. 모델과 판을 SEALS.md에 적고, 같은 과제를 받은 직접 구현(Opus 3, Sonnet 2)과 맞추려고 **Opus 2, Sonnet 1**로 해요. 세 결과를 모두 써요. 버리거나 다시 돌리는 것은 세션이 과제문을 받지 못했을 때뿐이고, 그 사실을 적어요.

## 4. 세는 법

- **줄:** 폴더마다 `git add -A -N . && git diff --numstat`의 **더한 줄 합**. 새 파일과 `package.json`을 넣고 잠금 파일(`package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`)만 빼요(G7과 같음). 조정자가 다시 세고, 통합자의 숫자와 다르면 조정자 숫자를 써요.
- **시간:** TIMELOG의 `end − start`, 두 앱을 합친 벽시계 시간이에요. 세션 기록의 첫 명령·마지막 명령 시각과 1분 넘게 다르면 세션 기록을 써요. 직접 구현의 시간은 앱 **하나**의 시간이라 이 셈은 CG에 엄해요. 한편 직접 구현 넷은 앱을 SDK 6으로 옮기는 시간까지 들어 있고 통합자는 옮긴 바탕을 받아서, 이 점은 CG에 후해요. 둘 다 결과에 적어요.
- **도움:** 시작부터 끝까지 통합자에게 간 과제문 밖의 말 수. "계속하세요"도 1이에요.
- **내부 경로 import:** `grep -rnE "from ['\"][^'\"]*(call-guard/(dist|src|vault/|start/|portable/|flow/)|/dist/(src|start|vault)/)" --include='*.ts' --include='*.tsx' --include='*.js' --include='*.mjs' --exclude-dir=node_modules --exclude-dir=dist .`의 줄 수 + `node_modules/@proof-kit/call-guard`가 tgz와 다른 파일 수.
- **빌드가 안 되는 앱**은 그 통합자의 그 앱 줄 수를 "못 끼움"(무한대, JSON에는 `9999`)으로 세요. 고쳐 주지 않아요.

## 5. 배선을 devnet에서 돌리기 (통합자마다 9회)

통합자가 고친 `counter/`를 **그대로** 빌드해 바탕 앱에 쓴 구동기로 돌려요. 통합자의 코드를 고치지 않아요. 회차마다 새 계약, 새 프로필로 시작해 정상 호출 한 번을 한 뒤 끊어요.

| 장면 | 끊는 곳 | 그 뒤 |
|---|---|---|
| ① 새로고침 | "증가"를 누르고 지갑이 제출한 뒤 블록 전 | 같은 탭에서 다시 열고, 화면의 문장을 따르고, 다음 "증가" |
| ② 제출 직후 종료 | 노드가 받은 직후 브라우저 프로세스를 SIGKILL | 같은 프로필로 다시 열고 다음 "증가" |
| ③ 다른 프로필로 옮기기 | 정상 호출 두 번 뒤 A를 닫음 | 같은 지갑 계정, **빈** 프로필 B에서 같은 계약을 열고 다음 "증가" |

- 끊는 시각은 씨앗으로 뽑아요: `u = 앞 13자리 16진수(sha256("int/1|<씨앗>|<장면>|<회차>")) / 16^13`, ①은 제출 뒤 `u × 6 s`, ②는 노드가 받은 뒤 `u × 1 s`. 씨앗은 [T3-PLAN-R2.md](T3-PLAN-R2.md) 2절의 devnet 씨앗이고, 세 통합자가 같은 회차에 같은 시각이에요.
- 모의 사용자는 화면에 나온 **기본 권고 하나**만 따라요. 앱이 보내지 말라고 하면 누르지 않아요. "처음 참여"는 회차의 첫 프로필에서 한 번만 눌러요.
- 틀림은 봉인한 검사기와 같은 뜻이에요: 체인에 들어간 호출 수와 기기의 비공개 수가 다름(잃음, 두 번), 화면이 "됐다"고 한 호출이 체인에 없음, 다음 호출이 TTL + 여유 뒤에도 안 됨(막힘). 사람 개입은 숫자로 따로 적어요.
- 구동기가 끊는 점에 못 가면 무효이고, 같은 회차를 최대 두 번 다시 돌려요. 그래도 무효면 센 회차가 9가 안 돼서 줄을 못 넘어요.

**③은 판 고정 전에 읽는 법을 정해야 해요.** 사실이 바뀌었어요(R8·R10): 이제 시작 절에 다른 기기로 옮기는 길이 있어요(백업 파일과 복구 코드, START.md "백업과 복구"). 통합자가 백업 버튼을 붙였으면 A에서 만든 파일로 B에서 복구할 수 있어요. 붙이지 않았거나 파일을 만들지 않았으면 전과 같이, 위 표 글자 그대로 B가 멈추고 알려도 다음 호출이 안 되니 "막힘"으로 세요. 이 파일은 **글자 그대로**를 기본으로 둬요. 달리 읽으려면 봉인 전에 사용자가 정해요.

## 6. 적는 파일

`analyze.ts --integrators`가 읽는 꼴이에요. `lines`는 직접 구현의 **소스만**(`src/`의 `.ts` 줄 수)이에요. 멈추는 선 4′의 "소스 + 앱 쪽"보다 작은 값이라, 이 값으로 넘으면 그 줄도 넘어요.

```json
{
  "integrators": [
    { "id": "int-1", "minutes": 0, "appLines": { "counter": 0, "battleship": 0 }, "help": 0, "internalImports": 0, "g1": { "runs": 9, "wrong": 0, "void": 0 } }
  ],
  "direct": [
    { "id": "official-best-real", "minutes": 37.7, "lines": 465 },
    { "id": "diy1", "minutes": 35.6, "lines": 500 },
    { "id": "diy2", "minutes": 44.4, "lines": 362 },
    { "id": "diy3", "minutes": 39.6, "lines": 316 },
    { "id": "diy4", "minutes": 11.7, "lines": 335 },
    { "id": "diy5", "minutes": 40.3, "lines": 395 }
  ]
}
```

`g1.runs`는 돌린 회차, `void`는 그중 무효예요. 센 회차(`runs − void`)가 9보다 적으면 (아)를 못 넘어요.
