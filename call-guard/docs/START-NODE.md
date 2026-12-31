# Node 앱에서 시작하기: 서버, 스크립트, CI

> English: [START-NODE.en.md](START-NODE.en.md) · 브라우저 앱은 [START.md](START.md) · 결과의 칸과 모든 한계: [START-DETAILS.md](START-DETAILS.md)

브라우저의 시작 길과 같은 코드예요. 다른 것은 두 가지예요. 저장하는 곳이 브라우저 대신 **폴더 하나**이고, 코드를 적어 두는 "사람"이 **앱을 돌리는 운영자**예요.

## 코드

```ts
import { startCallGuardNode } from '@proof-kit/call-guard/start/node';
const cg = await startCallGuardNode({ providers, name: 'my-dapp', indexerUri: INDEXER_GRAPHQL_URL,
  dir: './data',                            // 열린 요청, 비공개 상태, 관리 키가 잠긴 채로 여기 있어요. 앱을 다시 배포해도 남는 디스크여야 해요
  password: process.env.STORE_PASSWORD!,    // dir을 잠그는 비밀번호. 16자 이상이고, 바꿀 수 없어요
  recoveryCode: process.env.RECOVERY_CODE,  // `npx call-guard code`로 한 번 만들어요. 백업은 이것으로 잠겨요
  backupDir: process.env.BACKUP_DIR,        // 다른 디스크나 공유 폴더. 아니면 backupStore(S3, 데이터베이스)
  onChange: (rs) => { for (const r of rs) if (r.advice.kind === 'show') log(r.advice.text); }, // "확인하고 있어요"라던 요청이 어떻게 됐는지. 하나에 한 번만 와요
}).catch((e) => { log(e.advice?.text ?? String(e)); throw e; }); // 시작 못 함. 예: 지갑이 잠김, 비밀번호가 다름
for (const r of cg.recovered) log(r.advice.text); // 지난번에 끊긴 요청마다 문장 하나
const spec = { contractAddress, privateStateId: 'voter', compiledContract };
let voting = process.argv.includes('--new') ? await cg.joinAsNew(spec, freshPrivateState()) : await cg.join(spec); // --new: 맨 처음 한 번만
if (!voting.ok) log(voting.advice.text);
while (!voting.ok && voting.advice.kind === 'auto') {    // 연결이 없어요: 돌아올 때까지 5초마다 다시 해요
  await new Promise((r) => setTimeout(r, 5_000)); voting = await cg.join(spec);
  if (!voting.ok && voting.advice.kind !== 'auto') log(voting.advice.text);
}
if (!voting.ok) { await cg.close(); throw new Error(voting.advice.code); }
const { contract } = voting;
async function vote(choice: number) {
  const r = await contract.callTx.vote(choice);            // submitCallTx 대신. 실패는 r.ok가 false인 결과로 와요
  log(r.ok ? '반영됐어요.' : r.advice.text);
  return r;                                                // 스스로 다시 부르는 코드는 아래 "다시 부르는 코드"를 따라요
}
```

네트워크에 연결할 수 없는 때 켜면 문장을 한 번 남기고 돌아올 때까지 기다려요. 끝없이 기다리면 안 되는 스크립트면 `while`에 횟수를 정하세요. `--new`로 켰는데 연결이 없으면 만든 것 없이 끝나니 다시 켜요.

`providers`(midnight-js providers 그대로), `INDEXER_GRAPHQL_URL`, `contractAddress`, `compiledContract`, `freshPrivateState()`(첫 비공개 데이터), `log`는 앱 것이에요. 문장은 이 컴퓨터의 언어가 한국어면 한국어, 아니면 영어예요. 서버는 영어인 때가 많으니, 정해 두려면 `lang: 'ko'`를 함께 주세요.

지갑 SDK가 이 프로그램 안에서 요금을 내면 `walletProvider`의 `balanceTx`를 `onlyBalances(…)`로 감싸세요(`@proof-kit/call-guard/start/node`에서 가져와요). "채우기만 하고 보내지 않아요"라는 뜻이에요. **맨 바깥을 감싸야 해요:** `providers.walletProvider`에 들어가는 그 `balanceTx`를 감싸세요. midnight-js의 `createLedger9WalletProvider` 같은 것에 넘기는 함수를 감싸면 표시가 없어져요. 표시가 없으면 콘솔이 `CALL_GUARD_MAY_SEND`로 말해요. 안 감싸면 요금을 채우는 도중에 죽은 요청을 "보냈을 수도 있음"으로 보고, 유효 시간 + 2분까지 다음 요청을 기다리게 해요. 요금을 내는 서버가 거래를 보내기까지 하면 감싸지 마세요(I460).

## 처음 한 번

1. `npx call-guard code`로 복구 코드를 만들어 비밀 저장소에 넣어요. **백업과 같은 곳에 두지 마세요.** 코드와 백업을 다 가진 사람은 모든 것을 읽을 수 있어요.
2. `STORE_PASSWORD`를 정해 비밀 저장소에 넣어요. 짧거나 단순하면 시작할 때 말해요.
3. `BACKUP_DIR`에 `dir`과 **다른 디스크**의 폴더를 줘요. 같은 폴더 안이면 시작하지 않아요. 같은 디스크로 보이면 시작할 때마다 경고해요(`CALL_GUARD_SAME_DISK`. 공유 폴더가 안 붙은 채로 켰을 때도 이것이 나와요).
4. 계약에 처음 참여할 때만 `--new`로 켜요. 상태가 이미 있으면 덮어쓰지 않고 그것으로 붙어요.

터미널에서 손으로 켜는 도구라면 `recoveryCode`를 빼도 돼요. 처음 켤 때 코드를 한 번 보여 주고, 적었는지 네 글자를 물은 뒤 화면에서 지워요. 물어볼 터미널이 없으면 그렇다고 말하고 시작하지 않아요.

## 지켜지는 것

- 프로세스가 죽으면, 다시 켤 때 체인을 보고 끊긴 요청을 저장하거나 버려요. 아직 알 수 없으면 기다리고, 드물게는 운영자가 정해야 해요.
- 결과를 못 들은 요청을 다시 부르면 한 번 멈추고 말해요(`already-done`).
- 백업이 `backupDir`에 있기 전에는 어떤 요청도 보내지 않아요(`backup: 'remind'`를 적은 앱만 빼고). 준비는 스스로 해요. 묻지 않아요. 폴더에는 `dir`마다 파일이 하나씩 생기고, 남의 파일은 읽기만 해요. 그래서 기계 여럿이 한 폴더를 쓰거나 동기화 프로그램이 폴더를 날라도 서로 덮어쓰지 않아요(I290). `dir`를 통째로 복사해 둘이 쓰면 예외예요: 처음에는 같은 파일에 써서 한쪽의 마지막 백업을 잃을 수 있어요([한계 32](LIMITS.md)). 안 쓰는 기계의 파일은 스스로 지우지 않아요.
- 배포(`cg.deploy`), 관리 키 바꾸기(`replaceAuthority`), 이체(`transfer`), 여러 단계(`steps`)가 브라우저와 같아요. 쓰는 법은 [START-DETAILS](START-DETAILS.md)에 있어요.

## 다시 부르는 코드

프로그램이 스스로 다시 부르는 것은 `r.sendAgain`이 참이고 **`r.advice.first`가 없을 때만**이에요. 부를 때마다 더 오래 쉬고, 몇 번 하고도 같으면 멈춰서 `r.advice.text`를 남겨요. `sendAgain`이 거짓이면 다시 부르지 않아요: 확인하는 중인 요청(`r.advice.kind`가 `auto`)은 `onChange`가 어떻게 됐는지 말해요. 무조건 다시 부르면 "이미 됐어요"를 들은 다음에 한 번 더 보내요.

`first`가 있으면 먼저 있어야 하는 일이 있어요. 그 전에는 몇 번을 다시 불러도 같은 답이에요.

| `r.advice.first` | 먼저 할 일 |
|---|---|
| `backup` | `cg.setUpBackup()`을 부르고, `ok`면 요청을 다시 불러요. 올려 둔 백업이 없어졌다는 답이면, 그동안 다른 컴퓨터에서 쓰지 않았는지 보고 한 번 더 불러요 |
| `takeOver` | 다른 컴퓨터가 이어 쓰고 있어요. 여기서 이어 갈 때만 `cg.takeOver()`를 불러요. 그 뒤로는 그쪽이 멈춰요. **시작 코드에 넣지 마세요**: 두 컴퓨터가 서로 빼앗아요 |
| `wallet` | 지갑을 열거나 연결하거나, 계정이나 네트워크를 맞추거나, 승인하거나, DUST나 토큰을 채워요 |
| `space` | `dir`이 있는 디스크를 비워요 |
| `person` | 사람이 문장을 읽고 정해요 |

**같은 순간에 온 일 여럿.** 비공개 상태 하나에서는 요청이 하나씩 나가요. 한 프로세스가 `callTx`, `batch`, `steps`를 한꺼번에 불러도 온 차례대로 줄을 서서 저마다 제 결과를 받아요. 맨 앞의 것이 2분을 넘기면 뒤의 것은 더 기다리지 않고 `previous-call-open`과 `sendAgain: true`로 끝나요. 다른 프로세스의 요청이 가는 중일 때도 그래요. 아무것도 안 보냈으니 위 규칙대로 다시 부르세요. `previous-call-open`인데 `sendAgain: false`면 **바로 그 요청**이 이미 가는 중이라는 뜻이에요: 먼저 부른 쪽이 결과를 받아요. 회로와 인자가 같은 `callTx` 둘은 같은 요청으로 봐요. 서로 다른 일이면 `steps`에 일의 번호를 주세요. 배포는 줄을 서지 않아요: `privateStateId`(없으면 `kind`)가 같은 배포 둘은 하나만 나가니 저마다 다른 이름을 주세요(I761).

문장의 "다시 눌러 주세요"는 요청을 다시 부르라는 말이고, "페이지를 새로 고쳐 주세요"는 앱을 다시 켜라는 말이에요.

### 같은 일이 다시 배달될 때

큐에서 일을 받는 서버라면 일의 번호로 `steps`를 쓰세요. 단계가 하나여도 돼요. 결과를 받은 뒤 "끝"이라고 적기 전에 프로세스가 죽으면 큐는 같은 일을 다시 줘요. 그때 `steps`는 보내지 않고 저장된 결과를 줘요. `callTxWith({ requestId: job.id })`는 이 경우에 한 번 더 보내요: `requestId`는 결과를 들을 때까지만 같은 요청이에요.

```ts
// recipe: job-again
async function pay(job: { id: string; choice: number }) { // 큐가 부르는 함수. 같은 job이 여러 번 올 수 있어요
  const r = await contract.steps(job.id, { pay: (c) => c.callTx.vote(job.choice) });
  if (r.ok) await jobDone(job.id, r.results[0].result);    // 앱의 데이터베이스에 "끝"이라고 적어요
  return r;                                                // ok가 아니면 위 규칙대로 다시 불러요
}
```

끝난 일의 이름은 지워지지 않으니 일마다 다른 번호를 쓰세요.

## 알아 둘 것

- **새 기계.** `dir`이 비어 있고 같은 `RECOVERY_CODE`와 `BACKUP_DIR`이면 읽을 수 있는 가장 새로운 백업에서 스스로 이어 가요. 옆에 못 읽는 백업 파일이 있으면 시작할 때마다 그 파일을 경고(`CALL_GUARD_BACKUP`)로 말하고, 첫 요청을 한 번 `backup-gap`으로 멈춰요. 그 파일이 더 새것일 수 있으니, 다른 기기에서도 썼다면 파일부터 살펴보고, 아니면 다시 부르세요. 그 뒤로는 묻지 않아요. 나중에 그 파일이 읽히고 더 새것이면 요청이 `changed-elsewhere`로 멈추고 `cg.takeOver()`가 가져와요. 읽을 수 있는 백업이 하나도 없으면 같은 경고 뒤에 `join`이 `state-missing`으로 끝나요. 그때는 `--new`로 켜기 전에 그 파일을 되살려 보세요(I760). 처음 켤 때 `BACKUP_DIR`이 비어 있었어도 괜찮아요. 데이터도 요청도 아직 없는 `dir`은 계속 새 기계라서, 켤 때마다 다시 보고 백업이 있으면 이어 가요(I860). 이미 쓰던 `dir`은 스스로 넘겨받지 않아요. 다른 기계가 이어 갔다면 요청이 `changed-elsewhere`로 멈추고, 여기서 하려면 `cg.takeOver()`를 불러요. `makeBackup()`으로 받은 파일을 `restoreBackup(파일, 코드)`로 넣었거나 다른 곳으로 떠난 기기의 백업에서 시작했으면 첫 요청이 한 번 `backup-gap`으로 멈춰요. 백업 뒤에 같은 요청을 한 적이 없는지 확인하고 다시 부르세요(I273). `BACKUP_DIR`을 복사해서 옮길 때는 묻지 않아요. 복사본은 원본과 글자까지 같아서 언제 복사했는지 알 수 없어요. 예전 기계를 멈춘 뒤에 복사하세요. 먼저 복사해 두었으면, 그 뒤에 한 요청을 새 기계가 몰라서 같은 요청이 두 번 들어갈 수 있어요.
- **프로세스 여럿.** 한 컴퓨터에서 같은 `dir`을 함께 써도 돼요(`worker_threads`도). 컴퓨터가 다르면 `dir`을 나누지 마세요. 지갑 계정 하나는 한 번에 한 기계에서만 써요.
- **이미 쓰던 Node 앱에 넣을 때.** 이 판은 예전 상태, 관리 키, 일지를 옮겨 오지 않아요. `dir`, 그 바로 아래, 프로그램을 켠 자리에 midnight-js의 `midnight-level-db`나 `oldStores`에 적은 폴더가 있고 거기 이 계약의 데이터가 있으면 `join()`과 `joinAsNew()`를 멈추고 폴더를 말해요. 다른 계약의 것이면 막지 않아요. 폴더는 임시 폴더에 복사해서 줄의 이름만 읽어요. 이 계약에 쓰거나 보낸 것이 없으니 앱은 예전 판으로 그대로 쓸 수 있어요. 그 데이터를 안 써도 되는 것이 분명할 때만 `startAsNewBeside`에 그 이름을 적으세요([자세히](START-DETAILS.md#이미-쓰던-앱에-넣을-때)).
- **걸리는 시간.** 요청마다 백업 하나를 쓰고 기다려요. 시험한 컴퓨터에서 가짜 지갑으로 요청 하나가 0.4~0.8초였어요(증명과 블록은 빼고, 다른 일이 없는 컴퓨터에서). 같은 `dir`에서 다른 프로세스가 함께 요청하면 하나에 2~3초였어요. 끝난 `steps`와 결제는 지워지지 않고 쌓여요: 바쁜 컴퓨터에서 2.7초이던 요청이, 끝난 일 300개가 있으면 5분 만에 처음 하는 요청은 11~12초, 그다음은 4초였고, 프로그램을 켜는 데 21초였어요. 고정 전에 만든 쪽이 잰 값이고, 이 숫자들의 로그는 남아 있지 않아요. 크기만 짐작하는 데 쓰세요.
- **끝나는 프로그램**은 마지막에 `await cg.close()`를 불러요. 적고 있던 백업을 마치고, 결과를 들었다고 적고 닫아요. 안 부르고 끝나도 다음 실행이 같은 요청에서 영영 막히지는 않아요(I722). 저절로 끝나거나 `process.exit(0)`으로 끝나면 결과를 들은 것으로 쳐요. 결과를 받자마자 오류로 끝나면(던진 오류, `process.exit(1)`) 그 결과를 썼는지 알 수 없어서, 다음 실행의 같은 요청이 한 번 `already-done`으로 멈추고 그다음 실행은 보내요. 강제로 죽으면(`SIGKILL`) 아무것도 적지 못하니 들은 것으로 치지 않아요.
- **`cg.recovered`의 같은 줄이 켤 때마다 다시 나올 수 있어요.** 아무도 결과를 못 들은 요청의 소식이에요. 같은 요청을 다시 부르거나(한 번 멈추고 말해요), 사람이 읽은 뒤 그 줄의 `acknowledge()`를 부르면 더 안 나와요. 로그에 적었다고 저절로 부르지는 마세요. 그러면 도중에 죽은 일을 다시 하는 프로그램이 같은 요청을 멈춤 없이 한 번 더 보내요.
- **백업할 곳이 안 닿으면** 시작할 때 경고(`CALL_GUARD_BACKUP`)를 내고, 첫 요청 때 다시 해 봐요. 그때도 안 되면 보내지 않고 `first` 없는 `backup-first`라고 하니, 조금 뒤에 다시 부르면 돼요. `backupDir`을 담는 폴더가 없을 때도 같아요: 시작은 하고, 그 폴더를 대신 만들지 않고, 백업을 기다리는 요청은 돌아올 때까지 안 보내요. 이 기기가 백업을 넣어 둔 `backupDir`이 없어졌거나 비었을 때도 같아요. 공유 폴더가 빠진 자리도 그렇게 보이기 때문에, 만들지도 쓰지도 않고 경고하고 기다려요. 백업이 돌아오면 이어 가요. 백업 자리를 정말 바꿨거나 비웠으면 **이름이 다른 폴더**를 `backupDir`로 주고 앱을 다시 켜세요. 그 폴더는 없으면 만들고, 새로 만들었다고 경고로 말해요.
- **비밀번호나 코드를 잃으면** 대신 열어 줄 수 있는 것이 없어요. 비밀번호를 잃으면 새 `dir`에서 코드로 되찾고, 코드를 잃으면 이 `dir`이 하나뿐인 사본이에요. `dir`을 바꾸기 어려우면 오류의 `e.setAside()`를 한 번 부르고 다시 켜세요. 같은 `dir` 안에 새 폴더로 시작하고, 예전 폴더는 그대로 둬요. 네트워크가 같은 이름으로 새로 만들어졌을 때도 같아요. 스스로는 하지 않아요.
- **`dir`의 파일이 깨지면** 같은 데이터가 두 곳(`level`, `copies`)에 있어서 성한 쪽에서 다시 채우고 계속해요. 깨진 폴더는 `….damaged-<시각>`으로 옆에 두고, 콘솔에 `CALL_GUARD_DAMAGED`로 말해요. 디스크를 살펴봐 주세요. 둘 다 못 읽을 때만 시작하지 않고, 오류에 `setAside()`가 있어요.
- **0.2.0보다 앞선 call-guard의 데이터가 있으면** 읽지 못해요. 시작하지 않고 그 폴더를 말해요. `dir`, 그 바로 아래 폴더, 프로그램을 켠 폴더에서 `<이름>-call-guard`를 찾아요. 다른 곳에 뒀다면 알 수 없어서 새로 시작해요.
- **문장에 "확인"이 나오면** 그 결과의 `acknowledge()`를 부르라는 뜻이에요.
- 잃어도 되는 데이터면 `backup: 'remind'`를 적어요. 그러면 백업 없이도 보내요.
- 시작 길의 조각만 따로 쓰려면 [REFERENCE의 `createCallGuard`](REFERENCE.md#node)를 봐요. 거기에는 배포, 키 바꾸기, 이체, 여러 단계, 백업 먼저가 없어요.
