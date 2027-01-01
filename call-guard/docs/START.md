# call-guard 시작하기: 기본 길

> English: [START.en.md](START.en.md) · 자세한 것과 모든 한계: [START-DETAILS.md](START-DETAILS.md)

공식 안내대로 만든 Midnight 브라우저 DApp에 붙여요. 시작하는 함수는 하나이고, 아래 표의 화면 부품은 앱이 만들어요(서버, 스크립트, CI는 [START-NODE.md](START-NODE.md)).

- **아직 안 맞는 앱 1:** 비공개 데이터를 여는 암호 화면이 있는 앱([무엇이 달라지는지](START-DETAILS.md#암호-화면이-있던-앱)).
- **아직 안 맞는 앱 2:** midnight-js 저장소에 비공개 데이터가 있는 사용자가 이미 있는 앱. 그 데이터를 옮겨 오지 못해요([자세히, `localStorage`의 비밀도](START-DETAILS.md#이미-쓰던-앱에-넣을-때)).

붙이면 이렇게 돼요.

- 요청 도중에 탭이 닫히거나 죽어도, 다시 열면 체인을 보고 비공개 데이터를 저장해요.
- 결과를 못 들은 요청을 같은 기기에서 그대로 또 누르면 한 번 멈추고 말해요. 프로세스를 죽인 시험과 로컬 devnet 시험에서는 모르고 두 번 보낸 일이 없었어요. 두 번 갈 수 있는 경우는 [한계 24, 30, 37](LIMITS.md)이에요.
- 비공개 데이터가 없는 기기에서 조용히 새로 시작하지 않아요.
- 첫 요청을 보내기 전에 **백업부터** 준비하게 해요. 기기를 잃어도 마지막 백업까지는 다른 기기에서 같은 계정으로 되찾아요. 되찾기는 가짜 체인과, 실제 Lace 지갑을 붙인 로컬 devnet에서(5번 모두 되찾음) 봤어요([시험](START-DETAILS.md#시험)). 지갑 없이 쓰는 앱은 계정 키를 [따로 지켜야 해요](START-DETAILS.md#앱이-만드는-비밀을-잃지-않기).
- **데이터는 지갑 계정의 것이 돼요.** 같은 기기라도 다른 지갑 계정으로는 열거나 복구하지 못하고, 그 계정을 영영 잃으면 되찾지 못해요. 사람을 지갑이 아니라 앱의 비밀로 알아보는 앱이면 붙이기 전에 [계정 키를 정하세요](START-DETAILS.md#앱이-만드는-비밀을-잃지-않기)(`wallet-only-pays`).

노리는 것은 직접 짜지 않고도 잘 짠 직접 구현과 **같은 만큼** 지키는 것이에요. "더 잘"이 아니고, "같은 만큼"도 아직 보이지 못했어요. 0.2.0도 이 시험의 한 줄을 못 넘어서 **불합격 그대로**예요([결과](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/T3-RESULT-0.2.0.md)). 못 넘은 것은 기기에만 있던 상태를 백업 없이 새 기기에서 찾는 경우이고, 고칠 수 없어요. 실제 앱 네 개에 0.2.0을 끼우고 로컬 체인에서 일부러 끊은 240회 중 **1회**가 틀렸어요(두 번 들어감). 같은 앱을 그대로 쓴 60회에서는 35회였어요([결과](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/E1-RESULT.md)). 나머지 근거는 [우리 시험](START-DETAILS.md#시험)이에요.

## 코드 (30줄)

```ts
import { startCallGuard } from '@proof-kit/call-guard/start';
let joined = false, sending = false, checking = false, said = 0; const button = () => { sendButton.disabled = !joined || sending || checking; }; // 보내는 동안, 확인 중일 때, 못 붙었을 때만 꺼요
const say = (text: string, ok?: () => unknown, done = false) => { said++; show(text, ok, done); }; // show는 앱의 것. 몇 번째 문장인지 세요
const cg = await startCallGuard({ providers, wallet, name: 'my-dapp', indexerUri: INDEXER_GRAPHQL_URL, onBackup: (a) => backupNotice(a?.text),
  onBackupNeeded: (need) => say(need.advice.text, onBackupButton), // 백업이 없으면 첫 요청을 보내지 않아요. 문장 옆 버튼이 백업을 준비해요
  onChange: async (rs) => { for (const r of rs) if (r.advice.kind === 'show') say(r.advice.text, r.acknowledge); // 기다리라던 요청의 결과는 하나에 한 번만 와요. "아직 안 보냈어요"(cancel이 있는 줄)는 결과가 아니라서 끝날 때까지 매번 와요
    cancelButton.onclick = rs.find((r) => r.cancel)?.cancel ?? null; cancelButton.hidden = !cancelButton.onclick; // 아직 안 보낸 요청이 오래 걸릴 때만 보여요
    checking = rs.some((r) => r.advice.kind === 'auto'); if (rs.some((r) => r.advice.kind === 'show')) await refresh().catch(() => {}); button(); } }) // 소식이 있으면 화면이 보는 체인을 다시 읽은 뒤에, 확인 중인 것이 없으면 버튼이 돌아와요
  .catch((e) => { say(e.advice?.text ?? String(e), e.setAside); throw e; }); // 시작 못 함. 예: 지갑이 잠김
for (const r of cg.recovered) say(r.advice.text, r.acknowledge); checking = cg.recovered.some((r) => r.advice.kind === 'auto'); // 지난번에 끊긴 요청마다 문장 하나. 확인 중인 것이 있으면 버튼은 onChange가 켤 때까지 꺼 둬요. 둘째 값이 있는 문장은 "확인"을 누를 때까지 남기고, 새 문장은 그 아래에
const spec = { contractAddress, privateStateId: 'voter', compiledContract }; if (cg.recovered.length) await refresh().catch(() => {}); // 여기서도 먼저 다시 읽어요
let voting = await cg.join(spec); if (!voting.ok) say(voting.advice.text, voting.acknowledge); void attached(voting); // 저장된 비공개 데이터로 붙음. 없으면 "… 백업(파일이나 복구 코드)으로 먼저 복구하고 …"
async function attached(j: typeof voting, n = said) {
  voting = j; joined = j.ok; button(); if (j.ok || j.advice.kind !== 'auto') return; // 연결이 없어서 못 붙었을 때만('auto') 5초마다 다시 해요
  await new Promise((r) => setTimeout(r, 5_000)); const next = await cg.join(spec); if (voting !== j) return; // 그사이 복구나 "처음 참여"가 끝났으면 그것이 맞아요
  if (next.ok && n === said) say('연결됐어요.'); else if (!next.ok && next.advice.kind !== 'auto') say(next.advice.text, next.acknowledge); // 그사이 다른 문장이 나왔으면 그 문장을 지우지 않아요
  void attached(next, n); }
async function vote(choice: number) {
  if (!voting.ok) return; sending = true; button(); say('보내는 중이에요. 지갑 창이 뜨면 승인해 주세요.');
  const r = await voting.contract.callTx.vote(choice);      // submitCallTx 대신. 실패는 r.ok가 false인 결과로 와요
  sending = false; checking = !r.ok && r.advice.kind === 'auto'; button(); // 다른 것을 눌러도 될 때는 켜져 있어요
  if (!r.ok) return say(r.advice.text, r.acknowledge);     // 결과마다 문장 하나
  say(r.earlier ? `반영됐어요. ${r.earlier.advice.text}` : '반영됐어요.', undefined, true); // earlier: 앞서 누른 요청은 어떻게 됐는지
  return r.result; }                                        // 체인에 들어갔고 저장까지 끝남
async function onBackupButton() { const b = await cg.setUpBackup({ showCode, ask, saveFile }); say(b.advice.text); } // 백업할 곳을 정하고, 코드를 보여 주고, 적었는지 물어요
async function onRestoreButton(file: File | null, code: string) { // null: 앱의 저장소에서. 저장소가 없으면 백업을 둔 폴더에서(Chrome·Edge)
  const b = await cg.restoreBackup(file, code); say(b.advice.text);
  const j = await cg.join(spec); if (b.ok && !j.ok) say(j.advice.text, j.acknowledge); void attached(j, b.ok ? said : -1); }
async function onNewParticipantButton() { const j = await cg.joinAsNew(spec, freshPrivateState()); // 사람이 "처음 참여"를 눌렀을 때만
  say(j.ok ? '참여했어요.' : j.advice.text); if (j.ok || j.advice.kind === 'auto') void attached(j); }
```

**앱에 이미 있는 것:** `providers`(midnight-js providers 그대로. **`balanceTx`를 직접 짰고 요금만 내고 보내지 않으면 `onlyBalances(…)`로 감싸세요**(`@proof-kit/call-guard/start`에서 가져와요. `providers.walletProvider`에 들어가는 맨 바깥 `balanceTx`를 감싸요). 안 감싸면 거기서 끊긴 요청을 12분쯤 확인해요. 아래 `wallet`에 `balanceUnsealedTransaction`이 있으면 필요 없어요. **`config.ttlSeconds`는 600을 권해요:** 어떻게 됐는지 모르는 요청이 다음 요청을 막는 시간이 이 값에 2분을 더한 만큼이에요. 600이면 약 12분, 3600이면 약 1시간이에요. 앱의 값은 그대로 두고, 없으면 600이에요), `wallet`(지갑의 `connect()`가 준 것. 요청마다 지금 계정과 상태를 물어요), `INDEXER_GRAPHQL_URL`(`indexerPublicDataProvider`에 주는 http 주소), `contractAddress`, `compiledContract`, `freshPrivateState()`(첫 비공개 데이터), `refresh()`(화면에 보이는 것을 체인에서 다시 읽는 앱의 함수. 연결이 없어도 끝나야 해요), `sendButton`(보내기 버튼), `cancelButton`(그만두기 버튼. `hidden`으로 숨겨 두면 필요할 때만 보여요).

**`startCallGuard`는 지갑이 연결된 뒤에, 한 페이지에서 한 번 불러요.** 버튼을 눌러 지갑을 연결하는 앱, React(StrictMode), 계정 바꾸기, 요청마다 수수료를 내는 쪽이 다른 앱: [이미 있는 화면에 붙일 때](START-DETAILS.md#이미-있는-화면에-붙일-때). 보내기 버튼이 세션까지 시작하는 앱은 `cg.recovered`에 소식이 있으면 보여 주고 그 누름을 거기서 끝내요.

**화면에 둘 것:**

| 이름 | 무엇 |
|---|---|
| `show(문장)` | 사람에게 보일 문장 하나. 새 문장이 앞 문장을 대신해요. 같이 온 줄은 모두 남겨요 |
| `show(문장, 확인)` | 끊긴 요청이 들어갔거나 안 들어갔다는 소식이에요. 문장 옆에 "확인" 버튼을 두고, 누르면 문장을 지우고 그것을 불러요. 새 문장은 그 아래에 보여요. **지우는 때는 둘뿐이에요:** 확인을 눌렀을 때, 또는 새 요청이 성공했을 때(`show(문장, undefined, true)`). 확인 없이 지운 소식은 아직 볼 것이면 다음에 열 때 다시 와요 |
| `show(문장, undefined, true)` | 새 요청이 성공했어요. 남아 있던 소식의 줄을 지우고 이 문장을 보여요 |
| `backupNotice(문장)` | 백업 버튼 옆 문장. `undefined`가 오면 지워요 |
| `showCode(코드, 문장)` | 문장과 복구 코드를 보이고, 사람이 "적었어요"를 누르면 **코드를 가린 뒤에** 끝나요. 코드는 **화면에만** 보이고, 로그나 서버로 보내지 마세요. 준비가 끝난 뒤에 백업 버튼을 또 누르면 코드를 다시 보여 주려고 한 번 불러요(그때는 묻지 않아요) |
| `ask(물음)` | 물음 하나와 글자 칸. 친 글자를 돌려주고, 닫으면 `null`이에요 |
| 복구 칸 | 파일 고르기(`<input type="file">`)와 코드 넣기(`<input autocomplete="off">`: 없으면 브라우저가 친 코드를 디스크에 남겨요). `join`이 안 됐을 때도 보여야 해요. 앱에 저장소가 있으면 파일은 안 골라도 돼요 |
| `saveFile(파일)` | 내려받기 |
| "백업 없이 계속" 버튼 | 아무 데도 저장할 수 없는 사람만 누르게 `cg.continueWithout()`을 부르고, 돌려준 `text`를 꼭 보여요([백업](#백업)) |

`showCode`, `ask`, `saveFile`은 아래 그대로 써도 돼요. `codeBox`는 `<div hidden><p></p><b></b> <button>적었어요</button></div>`예요.

```ts
const showCode = (code: string, text: string) => new Promise<void>((done) => {
  const [say, box, wrote] = ['p', 'b', 'button'].map((x) => codeBox.querySelector<HTMLElement>(x)!);
  say.textContent = text; box.textContent = code; codeBox.hidden = false;
  wrote.onclick = () => { box.textContent = ''; codeBox.hidden = true; done(); };
});
const ask = async (question: string) => prompt(question);
function saveFile(file: File) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}
```

## 결과 읽기

- `ok: true`면 끝이에요. `ok: false`면 `advice`가 꼭 하나 있어요. `advice.text`를 그대로 보이면 돼요. 고를 것은 없어요.
- `sendAgain`이 참일 때만 같은 요청을 다시 보내도 돼요. 다시 누르는 것은 사람이에요. 스스로 다시 보내는 코드가 앱에 이미 있으면 `sendAgain`이 참이고 **`advice.first`가 없을 때만** 다시 부르게 하세요([규칙](START-NODE.md#다시-부르는-코드)).
- **끊긴 요청의 소식에는 누른 시각이 붙어요.** 예: "… (15:12:07에 누른 요청)". 여러 개면 오래된 것부터 오고 새것이 마지막이에요.
- **회로가 막은 요청은 다시 보내지 말라고 해요**(`contract-refused`). 계약의 `assert`에 걸린 것이라 그대로 다시 눌러도 같아요. 버튼은 켜 두니 다른 것을 고를 수 있어요.
- **"확인하고 있어요"로 끝난 요청의 결과는 `onChange`로 와요.** 들어갔는지, 못 들어갔는지, 지갑이 뒤늦게 거절했는지 한 번 말하고, 확인 중인 것이 없으면 버튼을 다시 켜요. 보통은 새로 고칠 필요가 없어요. **예외가 하나 있어요(이 판의 결함):** 한 탭이 보내는 동안 다른 탭에서 복구를 누르면, 누른 탭의 보내기 버튼이 꺼진 채로 남을 수 있어요. 그 탭을 새로 고치면 돌아와요([한계 39](LIMITS.md)). **끊긴 요청이 들어간 것으로 밝혀지면(`cg.recovered`, `onChange`, 누름의 `already-done`) 화면이 읽어 둔 체인은 옛것이에요:** 버튼을 켜기 전에 다시 읽고(`refresh()`), 앱이 따로 간직하는 사본의 이름을 옛 화면에서 센 자리(다음 번호, 목록의 몇 번째)로 짓지 마세요. 앞의 사본을 덮어써요.
- **증명이나 지갑이 1분 넘게 답하지 않으면** `onChange`가 "아직 아무것도 보내지 않았어요"라고 말하고 `cancelButton`이 보여요. 누르면 그 요청은 나중에 답이 와도 보내지 않아요(대역 증명 서버와 지갑으로 시험했고, 실제 Lace로는 아직이에요). 바로 다시 눌러도 돼요. 요금을 내는 서버가 보내기까지 하는 앱은 서버에 맡긴 뒤로는 그만둘 수 없어요. 저절로 끊지는 않아요: 증명은 몇 분 걸릴 수 있어요.
- **끊긴 요청의 결과값도 남아 있어요.** 회로가 돌려준 값이 필요하면 `cg.recovered`·`onChange`의 줄이나 `earlier`에서 `result`를 읽어요([자세히](START-DETAILS.md#회로가-돌려준-값)). 거래 id는 성공이면 `r.result.txId`, 늦게 끝난 요청이면 그 줄의 `txId`예요. 성공한 뒤에 앱이 할 일이 있으면 둘 다에서 하세요([방법](START-DETAILS.md#요청이-끝난-뒤에-앱이-할-일)).
- **`earlier`는 앞서 누른 요청의 소식이에요.** 예: 지갑이 뒤늦게 거절한 요청을 두고 다른 것을 누르면, 거절된 요청은 **보내지 않고** 이번 것만 보내며 그렇게 말해요. 거절된 요청은 같은 것을 다시 눌러야만 이어서 보내요.
- `advice.code`로 갈라 앱의 말로 바꿔도 돼요([코드 목록](START-DETAILS.md#advicecode)).
- **앱에 이런 것이 있으면:** 누를 때마다 새로 만드는 인자나 witness로 들어가는 값(`requestId`), 요청 전에 비공개 상태에 넣을 값, 보낸 글의 제 사본(`patchState`. `localStorage`에 둔 것은 브라우저가 죽으면 사라질 수 있어요), 종류가 다른 계약 둘(`providers`), 상태 모양이 바뀐 새 판(`version`, `migrate`). [한 줄씩 넣는 법](START-DETAILS.md#앱이-더-말해-줄-수-있는-것)
- **같은 요청인지는 회로와 인자로만 봐요. witness가 주는 값은 비교하지 않아요.** 그 값만 바꿔 누르면 앞의 값이 말없이 나갈 수 있어요. 그런 값은 `requestId`에도 넣으세요([무엇을 넣나](START-DETAILS.md#요청의-이름-requestid)).

## 백업

**첫 요청은 백업이 준비된 뒤에만 나가요.** 비공개 데이터가 없는 계약도 같아요. 준비가 안 됐으면 보내지 않고 `onBackupNeeded`를 불러요. 보통 누름의 결과(`backup-first`) 바로 뒤에 와요. 결과의 문장 말고 이 문장과 버튼을 남기세요. **결과를 받으면 다른 것을 `await`하기 전에 바로 `show`하세요.** 먼저 기다리면 순서가 바뀌어서, 늦게 나온 결과의 문장이 이 문장과 버튼을 지워요. 꼭 기다려야 하면 결과를 보인 뒤에 `r.setUp?.()`을 부르세요. 놓쳤으면 결과의 `r.setUp()`이 한 번 더 불러요. 파일을 손으로 받는 브라우저에서는 배포·결제·단계·키 교체가 보내기 직전에 파일을 기다려요. 그때는 `need.cancel`이 있어요. 같은 백업 버튼으로 파일을 받으면 나가고, "보내지 않기" 버튼에서 `need.cancel()`을 부르면 보내지 않고 끝나요. 사람이 할 일은 한 번이에요: 버튼을 누르고, 복구 코드를 적고, 그중 네 글자를 넣어요. 저장소나 고른 폴더면 그 뒤로 요청을 지갑에 넘기기 전에 백업에 먼저 담아요(예외는 아래 한계 1). 손으로 받는 파일이면 보통 호출은 그렇지 않아요(아래 표). 지갑에서 보내기(`cg.transfer`)와 이어지는 단계(`steps`)는 어디서나 담긴 뒤에 나가요. 이미 보낸 요청을 확인하고 이어 가는 일은 막지 않아요.

| 앱과 브라우저 | 백업이 가는 곳 | 되찾을 때 필요한 것 |
|---|---|---|
| 앱이 `backupStore`를 줘요 | 앱의 저장소. 저절로 올라가요 ([붙이기, 서버 예시 53줄](BACKUP-STORE.md)) | 코드 |
| 저장소가 없고 Chrome·Edge | 사람이 한 번 고른 폴더. 기기마다 제 파일 하나를 저절로 다시 써요 | 그 폴더(또는 그 안의 파일)와 코드 |
| 저장소가 없고 나머지 브라우저 | 휴대폰은 공유 창(휴대폰에서는 돌려 본 적이 없어요. 우리가 본 지갑은 Lace뿐이고 Lace의 휴대폰 앱은 Midnight을 지원하지 않는다고 해요. 휴대폰용 다른 지갑은 call-guard와 써 보지 않았어요), 아니면 내려받기. 배포·결제·단계·키 교체는 그것을 담은 파일을 받아야 나가요. 보통 호출은 첫 호출도 누르기 전에 받은 파일만 있으면 나가요. 그 뒤에 몇 번 바뀌었는지는 `backupNotice`가 말해요 | 파일과 코드 |

- **손으로 받는 파일이면, 호출한 뒤에 새 파일을 받기 전에 기기를 잃으면 그 호출이 바꾼 비공개 데이터를 잃어요.** 새 기기는 누르기 전의 데이터로 돌아가요. 계약이 그 데이터를 맞춰 보면 다음 요청을 받지 않을 수 있어요. 새 기기는 그 호출을 보냈다는 것도 몰라요: 첫 누름에서 한 번 멈춰 그렇게 말하고(`backup-gap`), 다시 누르면 보내요. 호출마다 파일을 기다리게 하려면 `strict: true`를 적으세요.
- **백업에 들어가는 것:** 지금 계정의 비공개 데이터, 계약 관리용 서명 키, 아직 끝나지 않은 요청. 복구한 기기가 체인에 물어 그 요청을 이어서 끝내요. 이 기기의 것이 더 새것이면 덮어쓰지 않아요. 브라우저 프로필을 통째로 복사해 두 곳에서 쓰면 어느 쪽이 새것인지 틀릴 수 있어요. **들어가지 않는 것:** 이미 들어간 요청의 결과를 아무도 못 들었다는 표시는 백업에 없어요. 복구한 기기에서 그 요청을 또 누르면 멈추지 않고 한 번 더 가요([자세히](START-DETAILS.md#지키지-않는-것) 10). **앱이 `cg.vault`로 직접 저장한 비밀은 저절로 바로 들어가지 않아요**(이 판의 결함). 저장한 뒤 `await cg.recover()`를 부르세요([한계 38](LIMITS.md)).
- **저장소를 쓰면 이 코드 하나가 전부예요.** 코드를 다른 사이트에 넣지 말라고 알려 주세요. 이 코드만으로 데이터와 서명 키를 다 쓸 수 있어요. 파일로 할 때는 파일과 코드를 서로 다른 곳에 두게 하세요.
- **저장소를 돌리는 쪽은 내용을 못 읽지만, 언제 어느 인터넷 주소에서 썼는지는 봐요.** 체인에 올라간 거래와 시각을 맞춰 볼 수 있어요. 비공개가 가장 중요한 앱이면 저장소를 주지 말고 파일을 쓰게 하세요. 저장소는 내용에는 믿음이 필요 없고, 새것인지에는 믿음이 필요해요.
- **네 글자를 묻는 것은 적어 뒀을 가능성을 높일 뿐이에요.** 증명은 아니에요. 계정마다 한 번만 묻고, 복구해서 들어온 기기에는 묻지 않아요.
- **백업과 코드는 지갑 계정마다 따로예요.** 한 기기의 한 계정에서는 늘 같은 코드가 나오고, 새 기기는 복구에 쓴 코드를 이어 써요. 복구하지 않고 따로 준비한 기기에는 다른 코드가 나와요. 이름의 네 글자가 같은 파일은 같은 코드로 열려요(`my-dapp-7QK2-…`).
- **저장소가 멈췄을 때:** 요청을 보내지 않고, 보내지 않을 것이 분명하면 지갑 창도 열지 않아요. 답이 없으면 10초까지 기다려요. 오래 멈춰 있으면 백업 버튼이 `ask`로 한 번 물어요: 파일로 저장할지, 백업 없이 계속할지. 저장소가 멈춰도 요청이 나가야 하는 앱만 `strict: false`를 적으세요. 그러면 길어도 4초 기다렸다 보내고 결과에 `backup: 'behind'`를 실어요(첫 요청, 배포, 결제, 단계, 서명 키 바꾸기는 그래도 기다려요).
- 아무 데도 저장할 수 없는 사람에게는 `cg.continueWithout()`을 부르는 버튼을 하나 주세요. 그 뒤로는 백업 없이 나가고, 알림이 계속 말해요. 다른 기기가 이 데이터로 이어 쓰고 있으면 첫 누름은 그 뜻만 말하고(`changed-elsewhere`), 한 번 더 눌러야 이어 써요. 그러니 돌려준 문장을 꼭 보여 주세요.
- 백업할 곳을 앱이 정하려면 `cg.setUpBackup({ with: 'file', showCode, ask, saveFile })`처럼 적어요: `'store'`(앱의 저장소), `'window'`(폴더), `'share'`(공유 창), `'file'`(내려받기). 안 적으면 그 브라우저에서 되는 것 중 위의 표 순서로 골라요.
- 예전처럼 알리기만 하려면 `backup: 'remind'`를 적어요. 그때는 `makeBackup()`과 `setUpBackup({ with: 'window' })`을 버튼에 두면 돼요([자세히](START-DETAILS.md#자동-백업)).

## 계약을 배포하는 앱이라면

사용자가 새 계약을 만드는 앱(방 만들기, 모금함 열기 등)만 읽으면 돼요. `deployContract` 대신 `cg.deploy`를 써요. 일반 SDK로는 배포 도중에 탭이 닫히면 계약은 올라갔는데 **계약 관리용 서명 키, 첫 비공개 데이터, 주소**가 이 기기에 남지 않아요.

```ts
const keepDeployed = (rs: typeof cg.recovered) => { for (const r of rs) if (r.deployment?.onChain) keepAddress(r.deployment.contractAddress); };
keepDeployed(cg.recovered);                                // 지난번에 끊긴 배포. 위 코드의 onChange에서도 keepDeployed(rs)를 불러요: 나중에 끝난 것도 와요
async function onCreateButton() {
  const d = await cg.deploy({ compiledContract, privateStateId: 'owner', initialPrivateState, args: [] }); // 던지지 않아요
  if (d.contractAddress) keepAddress(d.contractAddress);    // 앞서 누른 배포가 이미 끝나 있었을 때도 그 주소가 와요
  if (!d.ok) return show(d.advice.text, d.acknowledge);
  room = d.contract;                                        // join()이 주는 것과 같아요: room.callTx.…
}
```

- 주소, 서명 키, 첫 비공개 데이터를 **보내기 전에** 이 기기에 암호화해 적어요. 도중에 끊겨도 다시 열면 "배포됐어요(주소)"와 "배포되지 않았어요" 중 하나로 끝나요. 배포됐으면 바로 쓸 수 있고, 안 됐으면 남겨 둔 키도 지워요.
- 결과를 못 들은 채 또 누르면 모르고 계약을 두 개 만들지 않아요. 확인하는 동안은 보내지 않고, 이미 배포됐으면 한 번 멈춰 그 주소를 알려요.
- **`join`이 `advice.kind: 'auto'`로 끝나면 사람이 할 일은 없어요.** 둘 중 하나예요: 지금 네트워크에 연결할 수 없거나, 이 기기가 배포한 그 계약의 배포를 아직 확인하고 있어요. 보내기 버튼은 꺼 두고, 위 코드의 `attached`처럼 몇 초마다 `join`을 다시 불러요. 문장은 저절로 이어서 한다고 말하니 **다시 부르는 것은 앱이 꼭 해야 해요.** 참여한 뒤에 `onChange`가 따로 오지 않으니 다른 데서는 알 수 없어요. 버튼을 누를 때 참여하는 앱도 같아요: `auto`인 동안 `join`을 계속 부르고, `ok`가 될 때까지 보내지 마세요. `joinAsNew`는 새 데이터를 만드는 일이에요: 연결이 없어서 못 했으면 `show`로 끝나고, 사람이 다시 눌러요. `auto`로 끝났을 때(이 기기의 배포를 확인하는 중)만 위 코드처럼 `join`으로 이어서 해요.
- 배포도 백업이 준비된 뒤에 나가고, 주소와 서명 키가 백업에 먼저 담겨요. 사람이 파일을 받는 길에서는 보내기 직전에 그 계약의 주소, 서명 키, 첫 비공개 데이터가 든 파일을 받아야 나가요. 그 파일과 코드가 있으면 바로 뒤에 기기를 잃어도 다른 기기가 이어 써요. **배포 뒤의 호출이 바꾼 것은 새 파일을 받아야 담겨요.**
- **계약 종류마다 `privateStateId`를 다르게** 주세요. 같으면 다른 종류의 앞 배포 때문에 멈추고 그 계약의 주소가 와요. 비공개 데이터가 없는 계약이면 `privateStateId`와 `initialPrivateState`를 빼고 `kind: 'token'`처럼 종류 이름을 줘요. `keepAddress`(주소를 저장하고 다른 사람에게 알리는 일)는 앱 몫이에요. [자세히](START-DETAILS.md#계약-배포).

## 꼭 알아 둘 한계

1. **마지막 백업 뒤에 바뀐 것은 기기를 잃으면 되찾지 못해요.** 저장소나 저절로 쓰는 폴더면 보낸 요청까지 들어 있어요(저장소가 멈춰서 `behind`로 보낸 것과 "백업 없이 계속"을 고른 동안의 것은 빼고). 사람이 받은 파일이면 그 뒤에 한 것이 없어요. 복구한 기기는 받은 백업이 가장 새것인지 늘 알지는 못해요.
2. **한 번에 한 기기에서만 써야 해요.** 같은 백업을 두 기기에 복구해 둘 다 쓰면 데이터가 갈라지고, 다시 합치지 못해요. 앱에 저장소가 있거나 두 기기가 같은 백업 폴더를 고르면 마지막에 복구한 기기만 보내요. 폴더를 동기화 프로그램이 나르면, 다른 기기의 파일이 도착한 뒤부터 알아채요. 옛 기기는 한 번 알면 그 뒤로 저장소에 닿지 못해도 보내지 않고, 알기 전에 저장소에 닿지 못했으면 모르고 보낼 수 있어요.
3. **이 기기를 쓸 수 있는 사람과 이 사이트의 코드는 데이터와 복구 코드를 읽을 수 있어요.** 브라우저 데이터를 지우면 백업 말고는 남지 않아요. **앱에 비공개 데이터를 여는 암호 화면이 있었다면, 이 길에는 암호를 받는 자리가 없어서 없애면 그만큼 약해져요.** 없애기 전에 [무엇이 달라지는지](START-DETAILS.md#암호-화면이-있던-앱)를 보세요.
4. **다른 기기에서 보낸 요청은 몰라요.** 두 번 하면 안 되는 일은 계약이 막아야 해요. 회로에 `once()` 한 줄을 넣으면, 그 사람의 비밀이 있는 기기 어디에서 눌러도 한 번만 들어가요. 로컬 devnet에서 만든 쪽이 시험용 지갑 하나로 돌려 봤어요([방법](START-DETAILS.md#once-어느-기기에서든-한-번)).
5. `joinAsNew()`는 사람이 "처음 참여"를 눌렀을 때만 불러요. 전에 참여한 사람이 잘못 눌렀으면 **아무 요청도 보내기 전에** 백업 파일로 복구하세요. 그러면 파일의 데이터로 돌아와요. 요청을 하나라도 보낸 뒤에는 예전 것과 갈라져요. 둘을 합치지는 못하고, 복구를 한 번 더 눌러야 백업의 데이터로 바뀌어요.
6. `cg.deploy`를 거치지 않은 배포(`deployContract`)의 끊김은 지키지 않아요. **앱이 전에 쓰던 저장소의 데이터는 이 판이 옮겨 오지 않아요.** 이 계약에 쓰던 데이터가 있는 기기에서는 참여를 멈추고 그렇게 말해요. 저장소 이름을 앱이 정했으면 `oldStores`에 적으세요. 안 적으면 못 알아볼 때가 있어요([이미 쓰던 앱에 넣을 때](START-DETAILS.md#이미-쓰던-앱에-넣을-때)).

나머지 한계, 정해 둔 값, 시험 결과는 [자세한 문서](START-DETAILS.md)에 있어요.
