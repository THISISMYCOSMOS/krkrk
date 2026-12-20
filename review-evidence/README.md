# call-guard 0.1.0 사용자 흐름 재검증

[PR 40](https://github.com/THISISMYCOSMOS/krnightforce/pull/40)과 [구현 d46fa4e](https://github.com/THISISMYCOSMOS/krnightforce/tree/d46fa4e38e21e1defd651af5831c7282ee8a3499/packages/call-guard)를 기준으로 했다. 구현 저장소 main은 15e6624다. 별도 임시 폴더에서 제품 소스를 그대로 두고 시험 장치만 변경했다. 아래 결과는 자동화한 사용자 동선이다. 사람 대상 사용성 조사, Lace 확장, Preview 공개망 재시험은 포함하지 않는다.

## 원본과 추가 시험

| 실행 | 직접 확인한 결과 | 증거 |
|---|---|---|
| npm test | 종료 0. ok 137줄과 ok: 2줄, 모델 3천 시나리오. 기존 보고서의 3만 회는 이번에 다시 돌리지 않았다 | [전체 출력](npm-test.log) |
| 기존 Chromium | 8/8. 같은 프로필의 계정 전환은 A 탭을 닫은 뒤 B가 복구하는 경우 | [출력](browser.log) · [7번 시험](https://github.com/THISISMYCOSMOS/krnightforce/blob/d46fa4e/packages/call-guard/test/browser/run.ts#L118-L140) |
| 같은 계정으로 재접속 | 제출 직후 닫기 → 미처리 1건 → 복구 0→1 → 재복구 변화 없음 → 다음 호출 1→2, 일지 비어 있음 | [소스](extra-source.log) · [꾸러미](extra-package.log) 첫 줄 |
| 계정 정보 없는 일지를 B에서 복구 | B의 0이 1로 변하고 일지가 사라졌다. 원래 저장소에서 다시 복구해도 0 | 두 로그 둘째 줄 |
| 제출 직후 같은 탭에서 A→B | A의 호출이 성공을 반환했지만 A=0, B=1, 일지는 비어 있었다 | 두 로그 셋째 줄 |
| 같은 패키지에서 저장소를 생성 시점 계정에 고정 | 같은 탭 전환 후 A=1, B=0, 일지 없음. 이전 버전 이관은 이 대조군에서 시험하지 않았다 | [대조 출력](control.log) · [변경점](bound.patch) |

추가 시험은 기존 페이지에 호출·복구 버튼을 붙여 Chromium으로 눌렀다. IndexedDB, Web Locks, 탭 닫기와 비공개 상태용 localStorage는 실제다. SDK와 인덱서는 모의 구현이며 1.5초 뒤 성공을 돌려준다. 숫자는 모의 상태 카운터다. 두 계정의 시작값이 같고 일지 이름과 비밀번호를 공유했다. 각 경로는 소스와 꾸러미에서 각 1회, 고정 대조는 1회다. 실패율을 추정하지 않는다.

### 관찰을 설명하는 코드

- [시험 페이지 12–16, 28–35행](https://github.com/THISISMYCOSMOS/krnightforce/blob/d46fa4e/packages/call-guard/test/browser/page.ts#L12-L35)에서 저장소는 매번 전역 acct를 읽는다. 계정을 전환해 guard를 새로 만들어도 이전 호출이 끝날 때 같은 저장소 객체가 B를 가리킨다. [guard 155행](https://github.com/THISISMYCOSMOS/krnightforce/blob/d46fa4e/packages/call-guard/src/guard.ts#L155)과 [204–227행](https://github.com/THISISMYCOSMOS/krnightforce/blob/d46fa4e/packages/call-guard/src/guard.ts#L204-L227)은 guard의 scope로 소유권을 비교하고 provider가 가리키는 곳에 쓴 뒤 같은 곳을 읽어 검증한다. A의 guard와 A의 일지는 일치하므로 이 검사만으로 저장소의 전환을 잡지 못한다. [README의 저장소 분리 전제](https://github.com/THISISMYCOSMOS/krnightforce/blob/d46fa4e/packages/call-guard/README.md#L147-L148)를 위반할 수 있는 통합 사례다. 안정적으로 고정된 provider 자체에서 발생했다는 증거는 없다.
- [decide 50행](https://github.com/THISISMYCOSMOS/krnightforce/blob/d46fa4e/packages/call-guard/src/core/decide.ts#L50)은 scope가 없는 기록을 다른 계정으로 분류하지 않는다. [guard 264–271행](https://github.com/THISISMYCOSMOS/krnightforce/blob/d46fa4e/packages/call-guard/src/guard.ts#L264-L271)은 신규 호출을 막지만 복구 시 소유권을 확립하지 않는다. [README 한계 14](https://github.com/THISISMYCOSMOS/krnightforce/blob/d46fa4e/packages/call-guard/README.md#L315)에 명시된 이관 전제다. 구버전 바이너리 대신 동일 형식의 scope 없는 기록을 생성했다.

## 재현 절차

Node 24.22.3, Chromium 156.0.8078.79, Playwright 1.66.1, esbuild 0.28.2, midnight-js-contracts와 testkit-js 6.0.0, ledger-v9 1.0.2를 사용했다. 실행한 tgz의 SHA256은 `b9cc2e233e515eea24436b8a64229469fed35efd358b93ab35513d4fedc11af6`이다. Playwright는 시험용 의존성으로 임시 복사본에 추가했다. 완전한 외부 앱 설치 시험과 달리 같은 임시 폴더의 node_modules에 꾸러미를 풀고 공개 진입점을 참조했다.

아래에서 E는 이 문서가 있는 폴더의 절대 경로다. 격리된 Linux 시험 환경, 루프백 수신, /usr/bin/chromium을 전제한다. 기존 시험처럼 Chromium을 --no-sandbox로 띄우므로 개인 프로필을 사용하지 않는다.

```bash
E=/workspace/krkrk/review-evidence
cd /workspace/krnightforce
git rev-parse HEAD  # d46fa4e38e21e1defd651af5831c7282ee8a3499
work=$(mktemp -d)
cp -R packages/call-guard/. "$work/"
cd "$work"
npm install --no-audit --no-fund playwright@1.66.1
npm test
cp "$E/pw.cjs" review-pw.cjs
export PLAYWRIGHT_PATH="$PWD/review-pw.cjs"
npm run test:browser
npm run build
npm pack --ignore-scripts
bash "$E/replay.sh"
```

[재실행 스크립트](replay.sh)는 [추가 시나리오](extra-browser.txt)를 기존 서버와 브라우저 함수 뒤에 붙인다. 소스·패키지 시험이 잘못 저장된 경우 종료 1, 대조군은 종료 0을 기대한다. 개별 출력도 함께 확인한다. 최초 실행은 각 명령을 따로 실행했고 스크립트는 같은 절차를 묶은 것이다.

### 로컬 개발망 한 표 시험

[기존 장치](https://github.com/THISISMYCOSMOS/krnightforce/tree/d46fa4e/packages/call-guard/test/browser-devnet)의 B 한 명만 실행했다. [바뀐 범위](vote.patch)는 다른 참가자와 대조군을 빼고 찬성 1, 반대 0을 요구한다. SDK와 계약, 노드, 인덱서, 증명 서버, 브라우저는 실제다. 지갑은 로컬 testkit 데몬이다. Playwright가 페이지 함수를 호출했다. 실제 서비스의 화면이나 사용자의 지갑 승인 절차는 측정하지 않았다.

```bash
# 위 임시 폴더에서 계속 진행한다. compactc 0.37.0을 PATH에 둔다.
mkdir -p test/voting
bash test/fetch-voting.sh
patch -o test/browser-devnet/review.ts test/browser-devnet/run.ts <"$E/vote.patch"
sed -i 's|../../src/browser.ts|@proof-kit/call-guard/browser|' test/browser-devnet/page.ts
docker compose -f test/devnet/devnet.yml up -d
# 인덱서 동기화와 증명 서버 기동 후
COMMIT_S=90 node test/browser-devnet/review.ts
docker compose -f test/devnet/devnet.yml down
```

- [fetch-voting.sh 5행](https://github.com/THISISMYCOSMOS/krnightforce/blob/d46fa4e/packages/call-guard/test/fetch-voting.sh#L5)에서 새 체크아웃은 `cd: test/voting: No such file or directory`로 중단됐다. 스크립트에서 cd 전에 폴더를 만들면 된다. 투표 원본은 [8e85260](https://github.com/Tosin-webdev/midnight-voting-DApp/blob/8e85260/contract/src/voting.compact#L121-L168)에 고정했다.
- 위는 일반 환경용 실행법이다. 이번 환경에선 Docker VFS 다층 이미지 압축 해제 중 용량 부족이 두 번 발생했다. node 2.1.101 linux/amd64의 파일을 crane export와 docker import로 한 계층에 합치고 원래 진입점·환경 변수를 적용했다. indexer-standalone 4.4.101, proof-server 9.0.2를 사용했다. 포트를 127.0.0.1에만 연결했고 devnet.override.yml에 시스템 CA와 임시 증명 캐시를 연결했다. 원본 이미지와 바이트 동일한 Docker 환경을 검증한 것은 아니다.

**[실행 결과](devnet.log) — 종료 0, 한 표의 세 가지 확인 모두 통과.** 제출 이벤트 직후 Chromium을 강제 종료했다. 같은 프로필 재시작 후 로컬 선택은 비었고, 새 제출은 busy였다. 블록 31을 확인해 찬성 선택을 복구했고 당시 일지는 비었다. 블록 42에서 공개가 성공하고 찬성 1, 반대 0이 됐다. 한 시나리오에서 세 조건을 확인했다. 개발망에서 두 번째 복구 호출이나 공개 후 일지 잔량까지 별도로 조회하지 않았다.
