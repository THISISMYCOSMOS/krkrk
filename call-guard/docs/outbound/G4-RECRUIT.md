# G4 사람 개발자 모집 초안

> **DRAFT · 초안이에요. 보내지 않았어요. 보내는 사람은 사용자예요.**
> 보낼 곳, 보낼 날, 사례 여부, 꾸러미를 건넬 방법, 연락 받을 곳은 사용자가 정해요. `[대괄호]` 칸은 사용자가 채워요.
> 이 파일에는 사용자 개인 정보를 넣지 않았어요. 보내기 전에도 넣지 않는 쪽을 권해요(연락 받을 곳만 채움).

작성: CRIT3 갈래(Opus), 2026-12-21. 근거: [COMPLETION-CRITERIA-V2.md](../COMPLETION-CRITERIA-V2.md) 5절 G4(옛 S1), MASTER-PLAN 규칙 8(밖으로 나가는 일은 초안까지), MASTER-PLAN G4a·G4b. 연말이라 모집이 어려울 수 있어서 초안을 먼저 만들었어요(3판 3절 G4).

## 0. 보내기 전 확인 (사용자)

- [ ] 보낼 곳: [사용자가 정함]
- [ ] 꾸러미 건네는 법: tgz 파일을 직접 건넴. npm 공개는 따로 승인이 필요해요(규칙 8, `npm-publish-checklist.md`).
- [ ] 사례: [있음/없음, 사용자가 정함]
- [ ] 진행 기한: [사용자가 정함. 임시 마감 1/3 전에 결과가 와야 해요]
- [ ] 지정 앱: G1 탐침(`docs/gate3/G1-PROBE.md`)이 끝나면 G1에서 고른 앱 중 하나를 커밋까지 고정해서 적어요. 자기 앱을 쓰는 사람에게는 필요 없어요.
- [ ] 꾸러미 tgz sha256: [판 고정 뒤 적음]
- [ ] 연락 받을 곳: [사용자가 정함]
- [ ] 2명을 모아요. 사용자 본인과 이 프로젝트를 만든 사람·세션은 셀 수 없어요.

## 1. 모집 글 (한국어)

```text
[제목] Midnight 개발자 두 분께 60분 통합 시험을 부탁드려요

안녕하세요. midnight-js 6.0.x용 작은 라이브러리 call-guard를 시험하고 있어요.
호출을 제출한 직후 탭이 닫히거나 프로세스가 죽어도, 다시 열었을 때 비공개 상태를
잃지 않게 해 주는 도구예요(midnight-js 이슈 #807의 상황).

부탁드리는 일
- README만 보고 call-guard를 앱 하나에 끼워 주세요. 자기 앱도 좋고, 저희가 정한 앱도 있어요.
- 호출 하나를 제출한 직후 탭이나 프로세스를 강제로 닫고, 다시 열어서 그 호출이
  저장됐는지(stored) 확인하면 끝이에요.
- 로컬 devnet과 시험 지갑만 써요. 진짜 자산은 쓰지 않아요.
- 걸리는 시간은 60분을 잡아 주세요.
- 진행표에 시작·끝 시각, 막힌 곳, 질문 수를 적어 주세요.

기록하는 것과 하지 않는 것
- 진행표와 막힌 곳 목록은 "개발자 1·2"로만 표시해서 공개 저장소에 남겨요.
- 이름, 연락처, 소속, 자기 앱의 코드는 남기지 않아요. 바꾼 줄 수만 여쭤요.
- 언제든 그만두셔도 돼요.

사례: [사용자가 정함]
기한: [사용자가 정함]
연락: [사용자가 정함]
```

## 2. Recruitment message (English)

```text
[Subject] Two Midnight developers wanted for a 60-minute integration test

Hi. We are testing call-guard, a small library for midnight-js 6.0.x.
It keeps a DApp's private state when the tab closes or the process dies right after
a call is submitted (the situation in midnight-js issue #807).

What we ask
- Add call-guard to one app using only the README. Your own app is fine, or we can give you one.
- Submit one call, force-close the tab or kill the process right after it is submitted,
  reopen, and check that the call comes back as stored. That is the end.
- Local devnet and a test wallet only. No real funds.
- Please set aside 60 minutes.
- Fill in a short progress sheet: start and end time, where you got stuck, how many questions you asked.

What we record and what we do not
- The progress sheet and the list of blockers are kept in a public repository,
  labelled only "developer 1" and "developer 2".
- We do not keep your name, contact details, employer, or your app's code.
  We only ask for the number of changed lines.
- You can stop at any time.

Thank-you: [set by the sender]
Deadline: [set by the sender]
Contact: [set by the sender]
```

## 3. 과제 묶음 개요 (참가자가 받는 것)

### 3.1 받는 것

| 것 | 내용 |
|---|---|
| README | 꾸러미 안의 `README.md`·`README.en.md` 그대로. 다른 문서는 주지 않아요 |
| 꾸러미 | call-guard tgz 하나(sha256을 과제 안내에 적음) |
| 과제 안내 | 3.2의 한 장(한국어·영어) |
| 진행표 | 3.3의 표(한국어·영어) |
| 지정 앱(고른 사람만) | 앱 저장소 주소와 고정 커밋, 그 앱 README의 실행법 |

### 3.2 과제 안내

**한국어**

```text
목표: 앱에서 비공개 상태를 바꾸는 호출 하나를 call-guard로 감싸고,
제출 직후 종료한 뒤 다시 열었을 때 그 호출이 stored로 나오게 해요.

1. 첫 설치 명령을 칠 때 시계를 시작해요(진행표의 시작 시각).
2. README대로 꾸러미를 설치하고 호출을 감싸요. 시작할 때 복구(README의 시작 절)도 넣어요.
3. 로컬 devnet에서 호출을 한 번 정상으로 해 봐요.
4. 같은 호출을 다시 제출하고, 지갑 승인 직후 1–2초 안에 탭을 닫아요(Node면 kill -9).
5. 앱을 다시 열어요.
6. 그 호출이 stored로 나오면(복구 결과나 사건 로그) 시계를 멈춰요(끝 시각).

규칙
- README만 봐요. 질문은 해도 되고, 질문 수를 세요.
- 답은 README의 어느 절을 보라는 것만 드려요. README 밖의 설명이 필요하면 그 질문을
  막힌 곳으로 적어 주세요. 그 기록은 그대로 남기되, 그 회차는 통과로 세지 않아요.
- 60분이 지나도 계속하셔도 돼요. 통과는 60분 안의 기록으로만 봐요.
- 로컬 devnet과 시험 지갑만 써요. Preview·진짜 자산은 쓰지 않아요.
```

**English**

```text
Goal: wrap one call that changes private state with call-guard, so that after you kill
the app right after submitting, the call comes back as stored when you reopen it.

1. Start the clock when you type the first install command (start time on the sheet).
2. Install the package and wrap the call as the README says. Add the startup recovery
   step from the README too.
3. Make the call once on local devnet, normally.
4. Submit the same call again, and close the tab within 1-2 seconds after approving
   in the wallet (kill -9 for Node).
5. Reopen the app.
6. When the call shows up as stored (recovery result or event log), stop the clock (end time).

Rules
- Use only the README. You may ask questions; we count them.
- Our answers only point to a README section. If you need anything beyond the README,
  write that question down as a blocker. We keep the record, but that run does not count as a pass.
- You may go past 60 minutes. Only what happened within 60 minutes counts as a pass.
- Local devnet and a test wallet only. No Preview, no real funds.
```

### 3.3 진행표 / Progress sheet

| 칸 / Field | 적는 것 / What to write |
|---|---|
| 참가자 / Participant | 개발자 1 또는 2 / developer 1 or 2 (이름 없음 / no name) |
| 앱 / App | 자기 앱(이름 생략 가능) 또는 지정 앱 커밋 / own app (name optional) or the given app's commit |
| 시작 시각 / Start | 첫 설치 명령 / first install command |
| 끝 시각 / End | `stored`를 본 시각 / when you saw `stored` |
| 막힌 곳 / Blockers | 시각, 무엇, 어떻게 풀었나(README 절 / 질문 / 못 풂) / time, what, how solved (README section / question / not solved) |
| 질문 수 / Questions | 숫자 / number |
| README 밖 도움 / Help beyond README | 있음·없음 / yes·no |
| 바꾼 줄 / Changed lines | 파일별 `git diff --numstat`(코드는 안 보내도 됨) / per-file numstat (no code needed) |
| 결과 / Result | 다시 연 뒤 나온 결과 낱말 한 줄 / the outcome word after reopening, one line |

### 3.4 통과와 남기는 것

- **통과:** 2명 중 **1명 이상**이 **60분 안에** 제출 직후 종료하고 다시 열어 `stored`를 봐요. README 밖 도움을 받은 회차는 통과로 세지 않아요(COMPLETION-CRITERIA-V2 5절 G4).
- **커밋하는 것:** 두 사람의 진행표("개발자 1·2"), 두 사람 모두의 막힌 곳 목록. 위치는 `test/logs/gate3/<tgz sha256 앞 12자>/G4/`예요.
- **남기지 않는 것:** 이름, 연락처, 소속, 자기 앱 코드.
- **주장:** 통과해도 "사람 개발자 n명이 README만으로 끼움"까지만 써요.
- **모집하지 못하면:** G4 미통과로 적고, 덱과 README에 "사람 통합 시험 없음"을 한 줄 넣어요.
- 막힌 곳 목록은 README를 고칠 근거로 써요. 다만 판을 고정한 뒤 README를 고치면 그 뒤의 참가자는 새 판으로 세요(R-1).
