// call-guard/start: one default recommendation for every result a person may see. Pure: no I/O.
// Each result gets exactly one Advice: either 'auto' (an action the app may run without asking: look at the chain
// again, which the start path's watch already does) or 'show' (one plain sentence to show the person). sendAgain says
// whether starting the same request again is safe: true only when call-guard knows the bytes never reached the node
// (wasNotSent, I35) or the chain proved the call can no longer land (dropped).
// S8 (I35 S8, I47): a wallet refusal (WalletRefusedError: wasRefused, not wasNotSent) is not "nothing was sent": the wallet may have relayed the
// bytes. sendAgain is still true there, but only for this start path's own callTx: it is the same guard over the same
// journal, and that guard asks the chain about the refused entry before it sends anything new (if it landed, the new call
// is not sent: RefusedCallLandedError -> 'refused-landed'). The advice text says so; it never says "nothing changed".
import { CallNotStoredError, NotSentError, PendingCallError, RefusedCallLandedError, InvariantError, JournalValueError, JournalUnreadableError, CallCancelledError, ClockBehindError, TooLateError, wasNotSent, wasRefused, isSideKey, type CallStage, type SettleResult, type Outcome } from '../src/browser.ts';
import { wasTaken } from '../src/core/types.ts';
import { AccountChangedError, WalletSilentError } from './account.ts';
import { causesOf } from '../src/core/errors.ts';
import type { PrecheckStop } from './precheck.ts';
import { walletSaid } from './wallet.ts';
import { meansOf, nameOfError, type Why } from './sdk-errors.ts';

export type Lang = 'ko' | 'en';
export type AdviceCode =
  | 'saved' | 'not-sent' | 'did-not-land' | 'checking' | 'offline' | 'previous-call-open'
  | 'landed-but-changed' | 'partly-landed' | 'other-account' | 'other-network' | 'unreadable'
  // the contract's own rule (an assert of the circuit) stopped it before anything was sent: the same press again ends the same way
  | 'contract-refused'
  // another tab ran a request on this private state while this tab's press was turned away: that one is over
  | 'previous-done'
  | 'app-bug' | 'recipient-key-missing' | 'stopped' | 'unknown' | 'state-missing' | 'store-other-network' | 'join-failed'
  | 'wallet-refused' | 'node-refused' | 'refused-landed' | 'refused-gone' | 'double-landing'
  // I54: a request that has handed nothing over yet after a while (onChange, with cancel()), and what became of cancel()
  | 'not-sent-yet' | 'cancelled' | 'cancel-too-late'
  // ACCEPTANCE-RC3: what stopped startCallGuard(), join() or a call before anything was sent, each with its own recommendation
  | 'wallet-locked' | 'device-secret-changed' | 'storage-unavailable' | 'start-failed' | 'network-down'
  | 'state-mismatch' | 'changed-elsewhere' | 'app-config' | 'signing-keys-off' | 'wrong-contract'
  // I240, I241: the network, or the server that reads it, is another version than this app was made for
  | 'app-outdated'
  // I71: a request with once() that the ledger shows done, and this device has no record of having done it
  | 'done-elsewhere'
  // I60-I65: a contract deployment (deploy()) that landed: where, and that its key and first state are on this device
  | 'deployed'
  // I100-I103: the maintenance signing key of a contract, replaced (replaceAuthority())
  | 'authority-replaced' | 'authority-checking' | 'authority-refused' | 'authority-not-replaced' | 'authority-elsewhere' | 'authority-shared'
  // I187-I189: calls that belong together (contract.steps()), cut off when some of them were done
  | 'steps-left'
  // I51-I53: the backup of this device (onBackup), makeBackup() and restoreBackup()
  | 'backup-missing' | 'backup-stale' | 'backup-made' | 'backup-partial' | 'backup-failed'
  | 'restored' | 'backup-same' | 'backup-older' | 'backup-parted' | 'restore-unfinished'
  // I90-I93: the backup file that is kept up to date by itself (setUpBackup)
  | 'auto-backup-off' | 'auto-backup-paused' | 'auto-backup-lost' | 'auto-backup-unavailable'
  // I161-I166: the backup before the first request (setUpBackup, confirmCode, continueWithout, forgetBackup), and the store of the app
  | 'backup-first' | 'backup-gap' | 'backup-ready' | 'backup-code-wrong' | 'backup-code-unconfirmed' | 'backup-behind' | 'backup-without'
  | 'backup-store-unreachable' | 'backup-not-found' | 'backup-forgotten'
  // what a wallet or this browser is short of; the request was not sent
  | 'not-enough-funds' | 'storage-full'
  // I172: what the wallet's connector said
  | 'wallet-disconnected' | 'wallet-permission'
  | 'backup-unreadable' | 'backup-code-typo' | 'backup-code-other' | 'backup-other-account' | 'backup-other-network';

/** The one default recommendation. 'auto': run() may be called without asking (it only looks at the chain again). */
export type Advice =
  | { kind: 'auto'; code: AdviceCode; text: string; run: () => Promise<unknown>; first?: First }
  | { kind: 'show'; code: AdviceCode; text: string; first?: First };
/**
 * I297: what has to happen before the same request can go, where the sentence asks for something: 'backup' (setUpBackup()), 'takeOver' (takeOver(): another device goes on), 'wallet' (unlock it, connect
 * it, another account, approve, top up), 'space' (free some), 'person' (somebody decides). `sendAgain` says that the same request may be pressed again: a person does what the sentence says and
 * presses. A program that calls again by itself does so only where there is no `first`: with it the answer stays the same for ever, or it answers for the person.
 */
export type First = 'backup' | 'takeOver' | 'wallet' | 'space' | 'person';

const T: Record<AdviceCode, Record<Lang, string>> = {
  'saved': {
    ko: '앞서 한 요청이 체인에 반영됐고, 이 기기에 저장했어요.',
    en: 'A request made earlier reached the chain and is now saved on this device.',
  },
  'not-sent': {
    ko: '이 요청은 체인에 보내지 않았으니 다시 해도 괜찮아요.',
    en: 'This request was not sent to the chain, so it is fine to try again.',
  },
  'contract-refused': {
    ko: '계약의 규칙에 맞지 않아 이 요청은 보내지 않았어요. 이미 했거나 지금은 할 수 없는 일일 수 있고, 그대로 다시 눌러도 같아요. 이 앱을 다른 기기에서도 썼다면 이 기기의 데이터가 뒤처진 것이니, 그 기기의 최신 백업으로 복구해 주세요.',
    en: 'This request does not fit the rules of the contract, so it was not sent. It may already be done, or not be possible now, and pressing again ends the same way. If you also used this app on another device, the data here is behind: please restore the latest backup of that device.',
  },
  'previous-done': {
    ko: '다른 탭에서 하던 앞 요청이 끝났어요. 이 탭에서 누른 것은 보내지 않았으니, 그래도 필요하면 다시 눌러 주세요.',
    en: 'The earlier request in another tab is over. What you pressed in this tab was not sent; if you still need it, please press again.',
  },
  'did-not-land': {
    ko: '이 요청은 체인에 들어가지 않았으니 다시 해도 괜찮아요.',
    en: 'This request did not get onto the chain, so it is fine to try again.',
  },
  'checking': {
    ko: '요청이 체인에 들어갔는지 확인하고 있어요. 같은 요청을 다시 하지 말고 기다려 주세요. 화면을 닫아도 다음에 열 때 이어서 확인해요.',
    en: 'Checking whether the request got onto the chain. Please wait and do not send it again; if you close this page, the check goes on next time you open it.',
  },
  'offline': {
    ko: '지금은 체인에 연결할 수 없어 확인을 미뤘어요. 같은 요청을 다시 하지 말고, 연결이 돌아오면 저절로 이어서 확인해요.',
    en: 'The chain cannot be reached right now, so the check is on hold. Do not send the request again; it goes on by itself once the connection is back.',
  },
  'previous-call-open': {
    ko: '앞 요청을 아직 확인하고 있어서 이번 요청은 보내지 않았어요. 앞 요청이 끝난 뒤, 이번 것이 그것과 다른 요청이면 다시 해 주세요.',
    en: 'An earlier request is still being checked, so this one was not sent. Once the earlier one is done, please make this one again if it was a different request.',
  },
  'landed-but-changed': {
    ko: '요청은 체인에 반영됐지만 그사이 이 기기에 저장된 값이 다른 곳에서 바뀌어서, 아무것도 덮어쓰지 않고 그대로 두었어요. 이 기기의 데이터를 지우지 말고 앱 운영자에게 알려 주세요. 운영자가 없으면 "확인"을 눌러 이 기기의 데이터로 계속하세요. 이 요청의 데이터도 따로 남겨 둬요.',
    en: 'The request reached the chain, but the value saved on this device was changed elsewhere meanwhile, so nothing was overwritten. Please do not clear this device\'s data and tell the app\'s team. If there is no team, press "OK" to go on with the data of this device. What this request made is kept aside too.',
  },
  'partly-landed': {
    ko: '요청이 체인에 일부만 반영됐을 수 있어서, 이 기기의 데이터를 그대로 두었어요. 이 기기의 데이터를 지우지 말고 앱 운영자에게 알려 주세요. 운영자가 없으면 "확인"을 눌러 이 기기의 데이터로 계속하세요. 이 요청의 데이터도 따로 남겨 둬요.',
    en: 'Only part of the request may have reached the chain, so this device\'s data was left as it is. Please do not clear this device\'s data and tell the app\'s team. If there is no team, press "OK" to go on with the data of this device. What this request made is kept aside too.',
  },
  'other-account': {
    ko: '다른 계정으로 하던 요청이 남아 있어요. 그 계정으로 다시 연결하면 저절로 정리돼요.',
    en: 'A request made with another account is still open. It is finished by itself when you connect with that account again.',
  },
  'other-network': {
    ko: '지금과 다른 네트워크에서 하던 요청이 남아 있어서 그대로 두었어요. 앱 운영자에게 알려 주세요.',
    en: 'A request made on another network is still open, so it was left as it is. Please tell the app\'s team.',
  },
  'unreadable': {
    ko: '이 기기의 지난 요청 기록을 읽을 수 없어서 아무것도 지우지 않았어요. 이 기기의 데이터를 지우지 말고 앱 운영자에게 알려 주세요.',
    en: 'This device\'s record of an earlier request cannot be read, so nothing was removed. Please do not clear this device\'s data and tell the app\'s team.',
  },
  'steps-left': {
    ko: '{of}단계 가운데 {done}단계까지 됐어요. 같은 버튼을 다시 누르면 다음 단계부터 이어서 해요.',
    en: '{done} of {of} steps are done. Press the same button again to go on from the next one.',
  },
  'app-bug': {
    ko: '앱 오류로 이 요청을 보내지 않았어요. 앱 운영자에게 알려 주세요.',
    en: 'An app error stopped this request before it was sent. Please tell the app\'s team.',
  },
  'recipient-key-missing': {
    ko: '받는 사람에게 코인을 보내는 데 필요한 키가 없어서 이 요청을 보내지 않았어요. 받는 사람의 주소를 확인하고, 그래도 같으면 앱 운영자에게 알려 주세요.',
    en: 'A key needed to send the coin to the recipient is missing, so this request was not sent. Please check the recipient\'s address; if it says the same again, tell the app\'s team.',
  },
  'stopped': {
    ko: '예상 밖의 상태를 보고 멈췄어요. 기록은 지우지 않고 남겨 두었어요. 같은 요청을 다시 하지 말고 앱 운영자에게 알려 주세요.',
    en: 'Something unexpected was seen, so the request was stopped and its record kept. Please do not send it again and tell the app\'s team.',
  },
  'unknown': {
    ko: '요청을 보냈는지 알 수 없어요. 같은 요청을 다시 하지 말고 기다려 주세요. 확인되는 대로 저절로 정리돼요.',
    en: 'It is not known whether the request was sent. Please wait and do not send it again; it is sorted out by itself once the chain answers.',
  },
  'state-missing': {
    ko: '이 기기에는 지금 계정으로 저장한 이 계약의 비공개 데이터가 없어요. 전에 참여한 적이 있으면 백업(파일이나 복구 코드)으로 먼저 복구하고, 정말 처음일 때만 새로 참여해 주세요.',
    en: 'This device holds no private data for this contract under this account. If you have taken part before, restore your backup first, with the file or the recovery code; join as new only if this is really your first time.',
  },
  'store-other-network': {
    ko: '이 기기에 저장된 데이터는 다른 네트워크의 것이라 열지 않았고, 아무것도 지우지 않았어요. 지갑을 전에 쓰던 네트워크로 바꾼 뒤 이 페이지를 다시 열어 주세요.',
    en: 'The data saved on this device belongs to another network, so it was not opened and nothing was removed. Please switch your wallet back to the network you used before and open this page again.',
  },
  'wallet-refused': {
    ko: '지갑에서 보내기를 승인하지 않았어요. 이 기기에서 다시 누르면 앞 요청이 혹시 체인에 들어갔는지 먼저 확인하고, 들어갔으면 두 번 보내지 않아요.',
    en: 'The wallet did not approve sending this request. If you press again on this device, it first checks whether the earlier request got onto the chain after all, and does not send it twice if it did.',
  },
  'node-refused': {
    ko: '네트워크가 이 요청을 받지 않았어요. 그사이 다른 사람이 먼저 바꿨을 수 있으니, 지금 값을 확인하고 원하면 다시 해 주세요. 이 기기에서 다시 하면 앞 요청이 혹시 체인에 들어갔는지 먼저 확인하고(30초쯤, 체인을 읽는 서버가 늦으면 3분까지 걸릴 수 있어요), 들어갔으면 두 번 보내지 않아요.',
    en: 'The network did not accept this request. Somebody else may have changed something first, so please check what you see now and make it again if you still want to. On this device it first checks whether the earlier request got onto the chain after all (this can take about 30 seconds, or up to 3 minutes when the server that reads the chain is behind), and does not send it twice if it did.',
  },
  'refused-landed': {
    ko: '거절됐다던 요청이 결국 체인에 들어갔고, 이 기기에 저장했어요. 다시 보내지 않아도 돼요.',
    en: 'The request that was said to be refused got onto the chain after all and is now saved on this device. There is no need to send it again.',
  },
  'refused-gone': {
    ko: '거절된 앞 요청은 끝내 체인에 들어가지 않았어요. 그 뒤에 한 요청은 그대로예요.',
    en: 'The earlier request that was refused never got onto the chain. The request made after it is not affected.',
  },
  'double-landing': {
    ko: '이 요청은 체인에 들어갔어요. 비슷한 때에 누른 다른 요청도 들어갔을 수 있어서(지갑은 하나를 거절했다고 했어요), 이 기기의 값은 바꾸지 않았어요. 이 기기의 데이터를 지우지 말고 앱 운영자에게 알려 주세요. 운영자가 없으면 "확인"을 눌러 이 기기의 데이터로 계속하세요. 이 요청의 데이터도 따로 남겨 둬요.',
    en: 'This request got onto the chain. Another one pressed around the same time may have got there too (the wallet said it refused one of them), so this device\'s value was not changed. Please do not clear this device\'s data and tell the app\'s team. If there is no team, press "OK" to go on with the data of this device. What this request made is kept aside too.',
  },
  'done-elsewhere': {
    ko: '이 요청은 이미 끝나 있어서 이번 것은 반영되지 않았어요. 다른 기기에서 했다면 이 기기의 데이터가 예전 것일 수 있으니, 거기서 만든 백업으로 복구해 주세요.',
    en: 'This request is already done, so it was not done a second time. If you did it on another device, the data here may be behind: please restore a backup made there.',
  },
  'authority-replaced': {
    ko: '계약을 관리하는 키를 새 키로 바꿨고, 이 기기에 저장했어요. 그 전에 받아 둔 백업 파일에는 새 키가 없어요.',
    en: 'The key that manages the contract was replaced, and the new one is saved on this device. Backup files that were saved before do not hold it.',
  },
  'authority-checking': {
    ko: '계약을 관리하는 키가 바뀌었는지 확인하고 있어요. 새 키는 이 기기에 저장해 두었으니, 화면을 닫아도 다음에 열 때 이어서 확인해요.',
    en: 'Checking whether the key that manages the contract was replaced. The new key is kept on this device, so if you close this page, the check goes on next time you open it.',
  },
  'authority-refused': {
    ko: '계약을 관리하는 키는 아직 바뀌지 않았어요. 다시 해도 키가 두 번 바뀌지 않으니, 원하면 다시 해 주세요.',
    en: 'The key that manages the contract has not been replaced yet. Trying again cannot replace it twice, so please do if you still want to.',
  },
  'authority-not-replaced': {
    ko: '계약을 관리하는 키는 바뀌지 않았고, 예전 키를 그대로 쓸 수 있어요. 원하면 다시 해 주세요.',
    en: 'The key that manages the contract was not replaced, and the old one still works. Please try again if you still want to.',
  },
  'authority-elsewhere': {
    ko: '이 기기에는 지금 이 계약을 관리하는 키가 없어요. 다른 기기에서 키를 바꿨다면, 그 뒤에 거기서 만든 백업 파일로 복구해 주세요.',
    en: 'This device does not hold the key that manages this contract now. If it was replaced on another device, please restore a backup file made there afterwards.',
  },
  'authority-shared': {
    ko: '이 계약은 관리하는 키가 하나가 아니라서 여기서는 키를 바꿀 수 없어요. 아무것도 보내지 않았어요. 다시 누르지 말고 앱 운영자에게 알려 주세요.',
    en: 'This contract is not managed by exactly one key, so its key cannot be replaced here. Nothing was sent. Please do not press again and tell the app\'s team.',
  },
  'not-sent-yet': {
    ko: '요청을 준비하는 데 오래 걸리고 있어요. 아직 아무것도 보내지 않았으니 조금 더 기다려 주세요. 그만두면 이 요청은 보내지 않아요.',
    en: 'Preparing your request is taking a while. Nothing has been sent yet, so please wait a little longer. If you cancel, this request will not be sent.',
  },
  'cancelled': {
    ko: '요청을 그만뒀어요. 체인에 보내지 않았고, 나중에 지갑에서 승인해도 보내지 않아요. 아직 원하면 다시 해 주세요.',
    en: 'The request was cancelled. It was not sent, and it will not be, even if you approve it in your wallet later. If you still want it, please make it again.',
  },
  'cancel-too-late': {
    ko: '이미 지갑에 넘긴 뒤라 그만두지 못했어요. 체인에 들어갈 수 있으니 같은 요청을 다시 하지 말고 결과를 기다려 주세요.',
    en: 'It was too late to cancel: your wallet already has the request. It may get onto the chain, so please do not send it again and wait for the result.',
  },
  'join-failed': {
    ko: '계약에 연결하지 못했어요. 잃은 데이터는 없으니 잠시 뒤 다시 해 주세요.',
    en: 'Could not connect to the contract. No data was lost; please try again in a moment.',
  },
  'wallet-locked': {
    ko: '지갑이 잠겨 있거나 이 페이지에 연결되지 않아서 시작하지 못했어요. 지갑을 열고 이 페이지를 새로 고쳐 주세요.',
    en: 'The wallet is locked or not connected to this page, so nothing was started. Please unlock the wallet and reload this page.',
  },
  'device-secret-changed': {
    ko: '이 기기의 데이터를 여는 열쇠가 바뀌어서 저장된 데이터를 열 수 없어요. 아무것도 지우지 않았으니 이 기기의 데이터를 지우지 말고, 앱을 다시 열어 주세요. 그러면 어떻게 하면 되는지 알려 드려요.',
    en: 'The key that opens this device\'s data has changed, so the saved data cannot be opened. Nothing was removed; please do not clear this device\'s data, and open the app again: it tells you what to do.',
  },
  'storage-unavailable': {
    ko: '이 브라우저 창에는 데이터를 저장할 수 없어서 시작하지 않았어요. 시크릿 창이 아닌 보통 창에서 이 페이지를 다시 열어 주세요.',
    en: 'This browser window cannot save data, so nothing was started. Please open this page again in a normal window, not a private one.',
  },
  'start-failed': {
    ko: '이 페이지를 시작하지 못했어요. 잃은 데이터는 없으니 이 페이지를 새로 고쳐 주세요.',
    en: 'This page could not start. No data was lost; please reload this page.',
  },
  'network-down': {
    ko: '네트워크에 연결할 수 없어서 멈췄고, 아무것도 보내지 않았어요. 인터넷 연결을 확인하고 다시 해 주세요.',
    en: 'The network cannot be reached, so this was stopped and nothing was sent. Please check your internet connection and try again.',
  },
  'state-mismatch': {
    ko: '이 기기에 저장된 비공개 데이터가 체인에 있는 것과 맞지 않아서 쓰지 않았어요. 가장 최근의 백업 파일로 복구해 주세요.',
    en: 'The private data saved on this device does not match what is on the chain, so it was not used. Please restore your newest backup file.',
  },
  'changed-elsewhere': {
    ko: '이 기기의 데이터가 방금 다른 탭이나 창에서 바뀌어서 아무것도 덮어쓰지 않았어요. 이 페이지를 새로 고쳐 주세요.',
    en: 'This device\'s data was just changed in another tab or window, so nothing was overwritten. Please reload this page.',
  },
  'app-config': {
    ko: '앱 설정이 잘못되어 멈췄어요. 다시 해도 같으니 앱 운영자에게 알려 주세요.',
    en: 'A setting of this app is wrong, so this was stopped. Trying again will not help; please tell the app\'s team.',
  },
  'app-outdated': {
    ko: '이 앱이 지금 네트워크의 판과 맞지 않아서 멈췄어요. 보낸 것은 없어요. 이 페이지를 새로 고쳐 보고, 또 같으면 앱이 업데이트돼야 하니 앱 운영자에게 알려 주세요.',
    en: 'This app does not fit the version the network runs now, so this was stopped. Nothing was sent. Please reload this page; if it says the same, the app needs an update, so please tell the app\'s team.',
  },
  'signing-keys-off': {
    ko: '이 앱은 계약 관리용 서명 열쇠를 이 기기에 두지 않게 설정되어 있어서 멈췄어요. 다시 해도 같으니 앱 운영자에게 알려 주세요.',
    en: 'This app is set not to keep contract signing keys on this device, so this was stopped. Trying again will not help; please tell the app\'s team.',
  },
  'wrong-contract': {
    ko: '앱이 가리키는 계약이 이 네트워크에 없거나 이 앱과 맞지 않아요. 다시 해도 같으니, 앱 운영자에게 알려 주세요.',
    en: 'The contract this app points to is not on this network or does not fit this app. Trying again will not help; please tell the app\'s team.',
  },
  // {address}: the contract address, the only part of a deployment that a person needs to see (deploymentAdvice)
  'deployed': {
    ko: '앞서 누른 계약 배포가 끝났고, 계약을 쓰고 관리하는 데 필요한 것(서명 열쇠 등)을 이 기기에 저장했어요. 계약 주소: {address}',
    en: 'A contract deployment started earlier is done, and what you need to use and manage the contract (its signing key and so on) is saved on this device. Contract address: {address}',
  },
  // The words say "a file was made", never "you are backed up": only the person knows whether the file and the code are safe.
  'backup-missing': {
    ko: '이 지갑 계정으로 이 기기에 저장한 비공개 데이터는 아직 백업 파일이 없어요. 이 기기를 잃으면 되찾을 수 없으니 백업 파일을 만들어 주세요.',
    en: 'There is no backup file yet of the private data saved on this device for this wallet account. If you lose this device it cannot be brought back, so please make a backup file.',
  },
  'backup-stale': {
    ko: '마지막 백업 파일에는 지금 이 기기에 있는 이 지갑 계정의 비공개 데이터가 다 들어 있지 않아요. 백업 파일을 새로 만들어 주세요.',
    en: 'The last backup file does not hold all the private data this device has now for this wallet account. Please make a new backup file.',
  },
  'backup-made': {
    ko: '지금 연결한 지갑 계정의 백업 파일을 만들었어요. 파일을 저장하고, 복구 코드는 파일 이름과 함께 다른 곳에 적어 두세요. 되찾으려면 파일과 코드가 둘 다 있어야 해요.',
    en: 'A backup file for the wallet account connected now was made. Save the file, and write the recovery code down somewhere else together with the file\'s name; you need both the file and the code to get your data back.',
  },
  'backup-partial': {
    ko: '확인이 덜 끝난 요청이 있어서, 그 요청에 걸린 데이터는 이 백업 파일에 없어요. 파일을 저장해 두고, 확인이 끝나면(길어도 {min}분쯤, {at}까지) 백업 파일을 하나 더 만들어 주세요.',
    en: 'An earlier request is still being checked, so the data it belongs to is not in this backup file. Save the file, and make another one once the check is done (about {min} minutes at most, until {at}).',
  },
  'backup-failed': {
    ko: '백업 파일을 만들지 못했어요. 이 기기의 데이터는 잃지 않았으니 이 페이지를 새로 고치고 다시 해 주세요.',
    en: 'No backup file could be made. No data on this device was lost; please reload this page and try again.',
  },
  'auto-backup-off': {
    ko: '자동 백업을 껐어요. 폴더의 파일은 그대로 남아 있지만 더는 새로 저장하지 않으니, 필요할 때 백업 파일을 만들어 주세요.',
    en: 'Automatic backup is off. The file in the folder stays where it is but is no longer updated, so please make a backup file when you need one.',
  },
  'auto-backup-paused': {
    ko: '브라우저가 백업 폴더에 쓰는 것을 다시 허락해 달라고 해서 자동 백업이 멈춰 있어요. 백업 버튼을 누르고 허락해 주세요.',
    en: 'Automatic backup is paused, because the browser needs your permission to write to the backup folder again. Please press the backup button and allow it.',
  },
  'auto-backup-lost': {
    ko: '백업을 두던 폴더를 열 수 없거나 그 안에 백업이 없어서 자동 백업이 멈춰 있어요. 그 폴더가 다른 디스크에 있으면 붙어 있는지 봐 주세요. 그다음 백업 버튼을 누르고, 폴더를 고르라고 하면 백업을 둘 폴더를 골라 주세요.',
    en: 'Automatic backup is paused, because the folder of your backups cannot be opened, or your backup is not in it any more. If that folder is on another disk, check that the disk is connected. Then press the backup button, and choose a folder for your backups if you are asked for one.',
  },
  'auto-backup-unavailable': {
    ko: '이 브라우저에서는 자동 백업을 할 수 없어요. 데이터가 바뀌면 백업 버튼으로 파일을 만들어 주세요.',
    en: 'This browser cannot back up by itself. Please use the backup button to make a file when your data changes.',
  },
  'wallet-disconnected': {
    ko: '지갑 연결이 끊겨서 이 요청은 보내지 않았어요. 지갑을 다시 연결한 뒤 다시 눌러 주세요.',
    en: 'The connection to your wallet was lost, so this request was not sent. Please connect your wallet again, then press once more.',
  },
  'wallet-permission': {
    ko: '지갑이 이 사이트를 허용하지 않아요. 지갑 설정에서 이 사이트를 허용한 뒤 다시 눌러 주세요.',
    en: 'Your wallet does not allow this site. Please allow this site in your wallet\'s settings, then press again.',
  },
  'backup-first': {
    ko: '이 요청은 아직 보내지 않았어요. 이 기기를 잃어도 데이터를 되찾을 수 있게 백업부터 준비하고, 다시 눌러 주세요.',
    en: 'This request has not been sent yet. Please set up a backup first, so that you can get your data back if you lose this device, and then press again.',
  },
  'backup-ready': {
    ko: '백업을 준비했어요. 이제 저장된 데이터가 바뀔 때마다 저절로 백업해요.',
    en: 'The backup is ready. From now on it is written again by itself whenever your saved data changes.',
  },
  'backup-code-wrong': {
    ko: '복구 코드의 {nth} 묶음과 달라요. 적어 둔 것을 보고 다시 넣어 주세요.',
    en: 'That is not the {nth} group of the recovery code. Please look at what you wrote down and enter it again.',
  },
  'backup-code-unconfirmed': {
    ko: '복구 코드를 적어 뒀는지 아직 확인하지 않았어요. 코드가 없으면 백업을 열 수 없으니 백업 버튼을 눌러 확인해 주세요.',
    en: 'It has not been checked yet that you wrote the recovery code down. Without the code the backup cannot be opened, so please press the backup button and check it.',
  },
  'backup-behind': {
    ko: '마지막 변경이 아직 백업에 없어요. 저절로 다시 저장해 보고 있으니, 이 문장이 사라질 때까지 이 기기의 데이터를 지우지 마세요.',
    en: 'The last change is not in the backup yet. It is tried again by itself; please do not clear the data of this device until this sentence is gone.',
  },
  'backup-without': {
    ko: '백업 없이 쓰고 있어요. 이 기기를 잃으면 데이터를 되찾을 수 없으니, 할 수 있을 때 백업 버튼을 눌러 주세요.',
    en: 'You are going on without a backup. If you lose this device your data cannot be brought back, so please press the backup button when you can.',
  },
  'backup-store-unreachable': {
    ko: '저장소에 닿지 못해서 백업을 준비하지 못했어요. 다시 하거나 파일로 저장해 주세요.',
    en: 'The app\'s backup store could not be reached, so the backup is not ready. Please try again, or save a backup file instead.',
  },
  'backup-not-found': {
    ko: '이 코드로 올라온 백업이 없어요. 코드를 받은 앱과 네트워크가 맞는지 확인하고, 백업 파일이 있으면 그 파일로 복구해 주세요.',
    en: 'There is no backup under this code. Please check that this is the app and the network you got the code in; if you have a backup file, restore that file.',
  },
  'backup-forgotten': {
    ko: '올려 둔 백업을 저장소에서 지웠어요. 이 기기의 데이터는 그대로지만 백업이 없으니, 백업 버튼을 눌러 새로 준비해 주세요.',
    en: 'Your backup was deleted from the app\'s store. The data on this device is unchanged but has no backup now, so please press the backup button to set one up again.',
  },
  'not-enough-funds': {
    ko: '지갑에 수수료로 쓸 DUST나 보낼 토큰이 모자라서 이 요청은 보내지 않았어요. 지갑 잔액을 확인하고, 채워지면 다시 해 주세요.',
    en: 'Your wallet does not have enough DUST for the fee, or not enough of the token to send, so this request was not sent. Please check your balance and try again once there is enough.',
  },
  'storage-full': {
    ko: '이 기기에 저장할 공간이 모자라요. 이 사이트의 데이터는 지우지 말고, 다른 파일을 지워 공간을 비운 뒤 이 페이지를 새로 고쳐 주세요.',
    en: 'This device is out of space to save to. Please do not clear this site\'s data; free some space elsewhere and reload this page.',
  },
  'restored': {
    ko: '백업을 이 기기에 복구했어요. 이제부터 이 기기에서만 써 주세요. 예전 기기에서도 계속 쓰면 두 기기의 데이터가 갈라질 수 있어요.',
    en: 'The backup is restored on this device. From now on use this device only; if the old one is used too, the data of the two may go separate ways.',
  },
  'backup-same': {
    ko: '이 파일과 복구 코드는 서로 맞고, 파일에 든 것은 이 기기에 이미 다 있어요. 바꾼 것은 없으니 둘 다 잘 보관해 주세요.',
    en: 'This file and recovery code work together, and this device already holds everything in the file. Nothing was changed; please keep both safe.',
  },
  'backup-older': {
    ko: '이 기기의 데이터가 백업 파일보다 새것이라 아무것도 바꾸지 않았어요. 이 기기에서 그대로 쓰면 돼요.',
    en: 'This device\'s data is newer than the backup file, so nothing was changed. Just go on using this device.',
  },
  'backup-parted': {
    ko: '이 기기의 데이터와 백업의 데이터가 서로 다르게 이어져서 덮어쓰지 않았어요. 이 기기의 것으로 계속하려면 그대로 쓰면 돼요. 백업의 것으로 바꾸려면 복구를 한 번 더 눌러 주세요. 보통은 마지막에 쓴 쪽이 맞아요. 바꿔도 이 기기의 것은 따로 남겨 둬요.',
    en: 'The data on this device and the data in the backup went separate ways, so it was not overwritten. To go on with the data of this device, just use it. To go on with the backup instead, restore it once more. The one used last is usually the right one. What this device has is kept aside then.',
  },
  // I273: {when}: when the backup this device goes on from was made
  'backup-gap': {
    ko: '이 기기의 데이터는 {when}에 만든 백업에서 왔어요. 그 뒤에 한 요청은 이 기기가 몰라요. 같은 요청을 그때 이미 했다면 두 번 들어가니 아직 보내지 않았어요. 더 새 백업이 있으면 그것으로 먼저 복구해 주세요. 그 뒤로 한 적이 없으면 다시 눌러 주세요. 이 뒤로는 다시 묻지 않아요.',
    en: 'The data on this device comes from a backup made on {when}, and this device does not know of requests made after that. If you had already made this one then, it would go in twice, so it was not sent yet. If you have a newer backup, restore that first. If you have not made it since, press again. You will not be asked again after that.',
  },
  'restore-unfinished': {
    ko: '복구가 끝까지 되지 않았어요. 잃은 것은 없으니 같은 백업 파일로 한 번 더 복구해 주세요.',
    en: 'The restore did not finish. Nothing was lost; please restore the same backup file once more.',
  },
  'backup-unreadable': {
    ko: '이 파일은 백업 파일이 아니거나 손상됐어요. 이름이 .cgbackup으로 끝나는 백업 파일을 다시 골라 주세요.',
    en: 'This is not a backup file, or it is damaged. Please choose your backup file again; its name ends in .cgbackup.',
  },
  'backup-code-typo': {
    ko: '복구 코드가 잘못 입력됐어요. 적어 둔 28글자와 하나씩 맞춰 보고 다시 넣어 주세요.',
    en: 'The recovery code has a typing mistake. Please compare it with the 28 letters and digits you wrote down and enter it again.',
  },
  'backup-code-other': {
    ko: '복구 코드는 바르게 입력됐지만 이 파일이 열리지 않아요. 코드는 지갑 계정마다 다르니 이 파일을 만들 때 나온 코드인지 확인하고, 맞다면 파일이 손상된 것이니 다른 백업 파일을 써 주세요.',
    en: 'The recovery code is typed correctly but does not open this file. Each wallet account has its own code, so check that it is the one shown when this file was made; if it is, the file is damaged, so please use another backup file.',
  },
  'backup-other-account': {
    ko: '이 백업 파일은 다른 계정의 것이라 아무것도 바꾸지 않았어요. 지갑을 그 계정으로 바꾸고 이 페이지를 다시 열어 복구해 주세요. 지갑 없이 쓰는 앱이면 백업을 만든 기기의 계정 키를 먼저 이 앱에 넣어야 해요.',
    en: 'This backup file belongs to another account, so nothing was changed. Please switch the wallet to that account, open this page again and restore it there. In an app that works without a wallet, the account key of the device that made the backup has to be put into this app first.',
  },
  'backup-other-network': {
    ko: '이 백업 파일은 다른 네트워크의 것이라 아무것도 바꾸지 않았어요. 지갑을 그 네트워크로 바꾸고 이 페이지를 다시 열어 복구해 주세요.',
    en: 'This backup file is from another network, so nothing was changed. Please switch the wallet to that network, open this page again and restore it there.',
  },
};

/**
 * ACCEPTANCE-RC3-R2: a sentence of its own under an existing code (same kind, same sendAgain): 'checking' while the wallet has not answered at all
 * (I49); 'saved' for an earlier request that landed, told with the result of the one pressed after it, or in place of the
 * one that was held for it (I50); and 'wallet-refused' for a request the wallet refused after this page had already
 * answered (I47: pressing again hands over the same transaction, never a new one).
 */
export const SAY = {
  pressAgain: {
    ko: '브라우저가 폴더 고르는 창을 열지 않았어요. 같은 버튼을 한 번 더 눌러 주세요.',
    en: 'The browser did not open the window to choose a folder. Please press the same button once more.',
  },
  stillOn: {
    ko: '자동 백업을 끄지 못했어요. 이 페이지를 새로 고치고 다시 해 주세요.',
    en: 'Automatic backup could not be switched off. Please reload this page and try again.',
  },
  /** A request that could not be written down before it was handed over, for want of space. */
  fullNotSent: {
    ko: '이 기기에 저장할 공간이 모자라서 이 요청은 보내지 않았어요. 이 사이트의 데이터는 지우지 말고, 다른 파일을 지워 공간을 비운 뒤 다시 해 주세요.',
    en: 'This device is out of space, so this request was not sent. Please do not clear this site\'s data; free some space elsewhere and try again.',
  },
  walletSilent: {
    ko: '지갑이 아직 답하지 않아서, 요청이 들어갔는지 체인에서 직접 확인하고 있어요. 같은 요청을 다시 하지 말고, 지갑을 열어 잠겨 있거나 기다리는 창이 있는지 봐 주세요.',
    en: 'The wallet has not answered yet, so the chain itself is being checked for the request. Please do not send it again; open the wallet and see whether it is locked or waiting for you.',
  },
  /** 'not-sent-yet' while the wallet has the request and has not answered: it may be locked, or asking the person. */
  walletWaiting: {
    ko: '아직 아무것도 보내지 않았어요. 지갑을 열어 잠겨 있거나 확인을 기다리는 창이 있는지 봐 주세요. 그만두면 이 요청은 보내지 않아요.',
    en: 'Nothing has been sent yet. Please open your wallet and see whether it is locked or waiting for you. If you cancel, this request will not be sent.',
  },
  /** I171: 'not-sent-yet' while the wallet has a window of another request of this site open. */
  walletTurn: {
    ko: '지갑 창이 하나 열려 있어요. 그것을 끝내면 이어서 물어요. 그만두면 이 요청은 보내지 않아요.',
    en: 'Your wallet has a window open for another request. Once you finish that one, it asks you about this one. If you cancel, this request will not be sent.',
  },
  /** 'not-sent-yet' (I171, stage 'passed'): this request's window went to another one. Measured with Lace 2.5.3 it is never answered; another wallet may show both. */
  walletPassed: {
    ko: '지갑이 다른 요청의 창을 열었어요. 지갑에 이 요청이 보이지 않으면 그만두고 다시 눌러 주세요. 이 요청은 아직 보내지 않았어요.',
    en: 'Your wallet has opened a window for another request. If it no longer shows this one, cancel it and press again. This request has not been sent yet.',
  },
  /** 'not-sent' (I192): too little of the transaction's TTL was left. */
  tooLate: {
    ko: '준비하거나 지갑을 기다리는 동안 이 거래를 보낼 수 있는 시간이 지나서 보내지 않았어요. 다시 눌러 주세요.',
    en: 'Preparing this or waiting for the wallet took longer than the transaction is good for, so it was not sent. Please press again.',
  },
  /** I365: the TTL of a transaction is set by this device's clock. */
  clockBehind: {
    ko: '이 기기의 시계가 {behind}분쯤 늦어서, 지금 보내면 체인이 받지 않아요. 그래서 보내지 않았어요. 기기 설정에서 날짜와 시간을 자동으로 맞추고 다시 눌러 주세요.',
    en: 'The clock of this device is about {behind} minutes behind, and the chain would not take what is sent now, so nothing was sent. Set the date and time to automatic in the settings of the device, then press again.',
  },
  /** 'not-enough-funds' before the proof (I173): the wallet says 0 DUST. True both ways: it has none, or it does not know yet. */
  noDustNow: {
    ko: '지갑이 지금 수수료로 쓸 DUST가 0이라고 해서 이 요청은 보내지 않았어요. 지갑이 아직 동기화 중이면 끝난 뒤에, DUST가 없으면 지갑에서 NIGHT로 DUST를 만들기 시작하고 조금 쌓인 뒤에 다시 해 주세요.',
    en: 'Your wallet says it has 0 DUST for the fee right now, so this request was not sent. If the wallet is still syncing, wait until it is done; otherwise start generating DUST from your NIGHT in the wallet, and let some build up. Then try again.',
  },
  /** I172: 'wallet-refused' at balancing: nothing was handed over, so nothing can come of it. */
  notApproved: {
    ko: '지갑에서 승인하지 않아서 보내지 않았어요. 아직 원하면 다시 눌러 주세요.',
    en: 'It was not approved in your wallet, so it was not sent. If you still want it, please press again.',
  },
  /** I172: 'wallet-locked' for a request: at balancing (not sent), and when the wallet already had the transaction. */
  lockedNotSent: {
    ko: '지갑이 잠겨 있어서 이 요청은 보내지 않았어요. 지갑을 열고 다시 눌러 주세요.',
    en: 'Your wallet is locked, so this request was not sent. Please unlock it and press again.',
  },
  /** I460: 'not-enough-funds' from whoever was asked to pay and send in one step. */
  fundsRefused: {
    ko: '수수료로 쓸 DUST나 보낼 토큰이 모자라서 요청을 끝내지 못했어요. 채워지면 같은 것을 다시 눌러 주세요. 이미 체인에 들어갔으면 두 번 보내지 않아요.',
    en: 'There was not enough DUST for the fee, or not enough of the token to send, so the request was not finished. Once there is enough, press the same thing again. If it got onto the chain after all, it is not sent twice.',
  },
  lockedRefused: {
    ko: '지갑이 잠겨서 요청을 끝내지 못했어요. 지갑을 열고 같은 것을 다시 눌러 주세요. 이미 체인에 들어갔으면 두 번 보내지 않아요.',
    en: 'Your wallet was locked before the request was finished. Please unlock it and press the same thing again. If it got onto the chain after all, it is not sent twice.',
  },
  /** I252: the wallet was restarted and has forgotten the page (Lace: "No account is connected"), and it could not be connected again from here. */
  connectAgain: {
    ko: '지갑이 이 페이지와의 연결을 잊어서 이 요청은 보내지 않았어요. 이 페이지를 새로 고치고 지갑을 다시 연결한 뒤 눌러 주세요.',
    en: 'Your wallet has forgotten its connection to this page, so this request was not sent. Please reload this page, connect your wallet again and then press once more.',
  },
  /** The site was taken off the wallet's list (Lace has a button to take one off, and none to put it back: only connecting does). Also after the hand-over, so nothing here says "not sent". */
  siteRemoved: {
    ko: '지갑에 이 사이트와의 연결이 없어요. 이 페이지를 새로 고치고, 지갑이 물으면 이 사이트를 허용한 뒤 다시 눌러 주세요.',
    en: 'Your wallet has no connection to this site any more. Please reload this page, allow this site when your wallet asks, and then press again.',
  },
  /** I172: 'app-bug' when the wallet calls the finished transaction invalid: nobody may say "not sent" about it. */
  walletInvalid: {
    ko: '지갑이 이 요청을 처리할 수 없다고 답했어요. 체인에 들어갔는지 확인하고 있으니 다시 누르지 말고 앱 운영자에게 알려 주세요.',
    en: 'Your wallet says it cannot handle this request. Whether it got onto the chain is being checked, so please do not press again, and tell the app\'s team.',
  },
  /** I173: 'other-network' for a wallet that is on another network than the app. */
  /** I247: the wallet said so when it was asked for the transaction. */
  walletOtherNetwork: {
    ko: '지갑이 이 앱과 다른 네트워크에 있어서 이 요청은 보내지 않았어요. 지갑의 네트워크를 이 앱의 것으로 바꾼 뒤 다시 눌러 주세요.',
    en: 'Your wallet is on another network than this app, so this request was not sent. Please switch your wallet to the network of this app, then press again.',
  },
  walletSyncing: {
    ko: '지갑이 아직 네트워크와 다 맞춰지지 않아서 이 요청은 보내지 않았어요. 지갑을 열어 다 맞춰졌는지 보고 다시 눌러 주세요. 또 같으면 지갑을 껐다 켜 주세요.',
    en: 'Your wallet has not caught up with the network yet, so this request was not sent. Please open it, wait until it is synced, and press again. If it says the same, close and reopen the wallet.',
  },
  walletNetwork: {
    ko: '지갑이 이 앱과 다른 네트워크에 있어서 이 요청은 보내지 않았어요. 지갑의 네트워크를 {network}(으)로 바꾼 뒤 다시 눌러 주세요.',
    en: 'Your wallet is on another network than this app, so this request was not sent. Please switch your wallet to {network}, then press again.',
  },
  /** I199: 'other-account' for a press, and 'wallet-locked' for a wallet that does not say which account it has. {account}: how the shielded address of the account this page is for begins. */
  accountChanged: {
    ko: '지갑이 지금 이 페이지를 열 때와 다른 계정이라서 아무것도 보내지 않았어요. 이 페이지를 새로 고치고, 지갑에서 비공개 주소가 {account}…로 시작하는 계정을 골라 연결해 주세요. 지금 계정으로 하려면 새로 고친 뒤 지금 계정으로 연결해 주세요.',
    en: 'Your wallet is on another account now than when this page was opened, so nothing was sent. Please reload this page and connect the account whose shielded address begins with {account}… in your wallet. To go on with the present account instead, reload this page and connect that one.',
  },
  accountUnknown: {
    ko: '지갑이 지금 어느 계정인지 답하지 않아서 아무것도 보내지 않았어요. 지갑을 열어 확인하고 다시 눌러 주세요.',
    en: 'Your wallet did not say which account it is on now, so nothing was sent. Please open your wallet, check it and press again.',
  },
  /** 'network-down', by what could not be reached. */
  proverDown: {
    ko: '증명 서버에 연결할 수 없어서 이 요청은 보내지 않았어요. 증명 서버가 켜져 있는지 확인하고 다시 해 주세요.',
    en: 'The proof server cannot be reached, so this request was not sent. Please check that the proof server is running, then try again.',
  },
  indexerDown: {
    ko: '체인을 읽어 주는 서버(인덱서)에 연결할 수 없어서 이 요청은 보내지 않았어요. 인터넷 연결을 확인하고 다시 해 주세요.',
    en: 'The server that reads the chain (the indexer) cannot be reached, so this request was not sent. Please check your internet connection and try again.',
  },
  /** 'network-down' for the proof: the server is there and cannot do it now. */
  proverBusy: {
    ko: '증명 서버가 지금은 답을 주지 못해서 이 요청은 보내지 않았어요. 잠시 뒤 다시 해 주세요.',
    en: 'The proof server is there but cannot answer right now, so this request was not sent. Please try again in a moment.',
  },
  /** 'app-config' (I240): it answered, and does not take the request: another version of it, or of the app. */
  proverRefused: {
    ko: '증명 서버가 이 요청을 받아 주지 않아서 보내지 않았어요. 다시 해도 같으니 앱 운영자에게 알려 주세요.',
    en: 'The proof server does not accept this request, so it was not sent. Trying again will not help; please tell the app\'s team.',
  },
  /** 'not-sent' (I240), when nobody can tell why, or whether it passes. {name}: what the error is called. */
  notSentWhy: {
    ko: '이번에 누른 것은 체인에 보내지 않았어요. 한 번 더 해 보고, 또 같으면 앱 운영자에게 알려 주세요. (오류: {name})',
    en: 'This press sent nothing to the chain. Please try once more; if it says the same, tell the app\'s team. (error: {name})',
  },
  /** 'app-config' (I240): a file of the app (the proof keys, a part of the page) is not on its server any more. Mostly a page that was open while a new version was put up. */
  filesGone: {
    ko: '앱에 필요한 파일이 서버에 없어서 멈췄고, 아무것도 보내지 않았어요. 그사이 앱이 새 판으로 바뀌었을 수 있으니 이 페이지를 새로 고쳐 보고, 또 같으면 앱 운영자에게 알려 주세요.',
    en: 'A file this app needs is not on its server, so this was stopped and nothing was sent. The app may have been updated meanwhile: please reload this page, and if it says the same, tell the app\'s team.',
  },
  /** 'network-down': the same files, and no answer. */
  filesDown: {
    ko: '앱에 필요한 파일을 받지 못해서 멈췄고, 아무것도 보내지 않았어요. 인터넷 연결을 확인하고 다시 해 주세요.',
    en: 'A file this app needs could not be loaded, so this was stopped and nothing was sent. Please check your internet connection and try again.',
  },
  /** 'wrong-contract' (I240, I246): the contract is there and takes other proofs than the ones this page makes. */
  contractUpdated: {
    ko: '이 계약이 지금 받는 증명과 이 페이지가 만드는 증명이 달라서 멈췄어요. 앱이 새 판으로 바뀌었을 수 있으니 이 페이지를 새로 고쳐 주세요. 또 같으면 앱 운영자에게 알려 주세요.',
    en: 'The contract now takes other proofs than the ones this page makes, so this was stopped. The app may have been updated: please reload this page, and if it says the same, tell the app\'s team.',
  },
  /** 'unreadable' for the private data itself (I242): not the key, the data. */
  stateDamaged: {
    ko: '이 기기에 저장된 비공개 데이터가 손상돼서 읽을 수 없어요. 아무것도 지우지 않았으니 이 기기의 데이터를 지우지 말고, 백업이 있으면 그것으로 복구해 주세요. 없으면 앱 운영자에게 알려 주세요.',
    en: 'The private data saved on this device is damaged and cannot be read. Nothing was removed: please do not clear this device\'s data, and restore your backup if you have one. If you have none, tell the app\'s team.',
  },
  /** 'storage-unavailable' for a store that worked before. */
  storeFailed: {
    ko: '이 기기의 저장소가 답하지 않아서 멈췄고, 아무것도 보내지 않았어요. 이 사이트의 데이터는 지우지 말고, 이 페이지를 새로 고친 뒤 다시 해 주세요. 또 같으면 앱 운영자에게 알려 주세요.',
    en: 'The storage of this device did not work, so this was stopped and nothing was sent. Please do not clear this site\'s data; reload this page and try again. If it says the same, tell the app\'s team.',
  },
  /** 'app-config': a browser without what the SDK needs. */
  oldBrowser: {
    ko: '이 브라우저에는 이 앱에 필요한 기능이 없어서 멈췄어요. 브라우저를 업데이트하거나 다른 브라우저에서 이 페이지를 열어 주세요.',
    en: 'This browser lacks something this app needs, so this was stopped. Please update the browser, or open this page in another one.',
  },
  /** I630: 'network-down' for a join(): the app calls it again by itself. True whatever became of an earlier request. */
  joinWaits: {
    ko: '지금은 네트워크에 연결할 수 없어서 아직 시작하지 못했어요. 연결이 돌아오면 저절로 이어서 해요. 앞서 누른 요청이 있으면 다시 보내지 마세요.',
    en: 'The network cannot be reached right now, so this page has not connected yet. It goes on by itself once the connection is back. If you made a request before, do not send it again.',
  },
  /** I631: 'network-down' for what is no request (a start, joinAsNew(), a backup, a restore): an earlier request may be on its way, so nothing is said to be unsent. */
  downNow: {
    ko: '지금은 네트워크에 연결할 수 없어서 멈췄어요. 인터넷 연결을 확인하고 다시 해 주세요. 앞서 누른 요청이 있으면 그 요청은 다시 보내지 마세요.',
    en: 'The network cannot be reached right now, so this was stopped. Please check your internet connection and try again. If you made a request before, do not send that one again.',
  },
  /** 'network-down' for a wallet that is not through with the chain yet. */
  walletSyncs: {
    ko: '지갑이 아직 네트워크와 맞추는 중이라 멈췄고, 아무것도 보내지 않았어요. 지갑의 동기화가 끝나면 다시 해 주세요.',
    en: 'Your wallet is still catching up with the network, so this was stopped and nothing was sent. Please try again once the wallet is in sync.',
  },
  /** 'app-outdated' for a request that went before (I241): what became of it cannot be read now. */
  outdatedOpen: {
    ko: '앞서 보낸 요청이 어떻게 됐는지 이 앱이 읽지 못해요. 네트워크나 체인을 읽어 주는 서버가 새 판으로 바뀐 것 같아요. 기록은 그대로 두었으니 같은 요청을 다시 하거나 이 기기의 데이터를 지우지 마세요. 이 페이지를 새로 고쳐 보고, 또 같으면 앱 운영자에게 알려 주세요.',
    en: 'This app cannot read what became of a request that was sent. The network, or the server that reads the chain, seems to run a new version. The record is kept: please do not make the same request again and do not clear this device\'s data. Reload this page, and if it says the same, tell the app\'s team.',
  },
  /** 'not-sent-yet' after a cancel() that could not be decided (the journal did not answer): the request is as it was. */
  cancelAgain: {
    ko: '지금은 그만두지 못했어요. 요청은 아직 준비하고 있으니 다시 한번 그만두기를 눌러 주세요.',
    en: 'It could not be cancelled just now. The request is still being prepared, so please press cancel once more.',
  },
  earlierLanded: {
    ko: '앞서 보낸 요청도 체인에 들어가 이 기기에 저장했어요. 이번 요청과 따로 반영됐어요.',
    en: 'The request you sent before this one got onto the chain too and is saved on this device. It counts separately from this one.',
  },
  /** I640: the transaction of an earlier press of this very request, with what was put in then: another value of this press was not sent. (Whether it is another one for the person nobody here knows: a random number made anew by the app is one too.) */
  firstInput: {
    ko: '반영된 것은 앞서 누른 요청이고, 그때 넣은 값 그대로예요. 이번에 값을 바꿨다면 바꾼 값은 보내지 않았어요.',
    en: 'What got onto the chain is the request you pressed before, with the values it had then. If you changed a value this time, the changed one was not sent.',
  },
  /** I676: steps(): some were done at an earlier press and were not called again. */
  stepsBefore: {
    ko: '앞서 끝난 단계는 그때 넣은 값 그대로예요. 이번에 그 단계의 값을 바꿨다면 바꾼 값은 보내지 않았어요.',
    en: 'The steps that were done before have the values they had then. If you changed a value of those this time, the changed one was not sent.',
  },
  /** The same beside a result that is not ok: this one was not sent, or is not over (I328). */
  earlierSaved: {
    ko: '앞서 보낸 요청은 체인에 들어가 이 기기에 저장했어요.',
    en: 'The request you sent before got onto the chain and is saved on this device.',
  },
  /** I610: 'state-missing', from join(): it is here under another account of the wallet. Whose is not said. */
  underOther: {
    ko: '이 기기에 이 계약의 비공개 데이터가 있지만, 지금 연결한 계정이 아니라 다른 지갑 계정으로 저장한 것이에요. 전에 참여했다면 그때 쓴 지갑 계정으로 연결하고 이 페이지를 다시 열어 주세요. 다른 사람이 저장한 것이고 본인은 정말 처음일 때만 새로 참여해 주세요.',
    en: 'This device does hold private data for this contract, but it was saved under another wallet account than the one connected now. If you have taken part before, connect the wallet account you used then and open this page again. Join as new only if that data is somebody else\'s and this is really your first time.',
  },
  /** I356: 'state-missing', from join(): the app removed it here (cg.vault), and the value is still beside it. */
  removedHere: {
    ko: '이 앱이 이 기기에서 이 계약의 비공개 데이터를 지웠어요. 되돌리려면 "확인"을 누르고 다시 들어와 주세요. 백업으로 복구해도 돌아와요. 처음부터 새로 하려는 때만 새로 참여해 주세요.',
    en: 'This app removed the private data of this contract from this device. To bring it back, press "OK" and then come in again. Restoring your backup brings it back too. Join as new only if you want to begin from the start.',
  },
  /** I356: 'state-missing', from join(), and 'restored' or 'backup-same': it was removed before this backup was made. */
  removedThere: {
    ko: '이 계약의 비공개 데이터는 앱에서 지워져서 이 백업에는 없어요. 지우기 전에 만든 백업 파일이 있으면 그 파일로 복구해 주세요. 없으면 새로 참여해야 해요.',
    en: 'The private data of this contract was removed in the app, so this backup does not hold it. If you have a backup file from before that, restore that one. If not, you have to join as new.',
  },
  /** I551: 'state-missing', from join(), and what a restore says then: a request that landed left no private data. */
  requestEnded: {
    ko: '이 계약의 비공개 데이터는 전에 한 요청이 체인에 반영되면서 비워졌어요. 그래서 그 전에 만든 백업으로는 되돌리지 않아요. 이 계약에 다시 참여하려면 새로 참여해 주세요.',
    en: 'A request you made before got onto the chain and left no private data for this contract, so a backup from before that request does not bring the old data back. To take part in this contract again, join as new.',
  },
  /** I356: 'restored': nothing but what the app had removed, as it was here last. */
  broughtBack: {
    ko: '앱에서 지웠던 데이터를 이 기기에 마지막으로 있던 그대로 되돌렸어요.',
    en: 'The data that was removed in the app is back on this device, as it was here last.',
  },
  /** I352: 'previous-call-open' where the earlier one is this very request: nobody is told to press it again. */
  sameOpen: {
    ko: '방금 누른 것과 같은 요청이 이미 진행 중이라 이번에는 보내지 않았어요. 다시 누르지 말고 결과를 기다려 주세요.',
    en: 'This same request is already under way, so nothing was sent this time. Please do not press again and wait for its result.',
  },
  /** I352: 'saved': the same request, pressed in this tab too, went in from another one. */
  sameElsewhere: {
    ko: '다른 탭에서 보낸 같은 요청이 이미 반영됐어요. 이 탭에서 누른 것은 보내지 않았고, 다시 누르지 않아도 돼요. 한 번 더 하고 싶을 때만 다시 눌러 주세요.',
    en: 'The same request went in from another tab. What you pressed in this tab was not sent, and there is no need to press again; press only if you want it once more.',
  },
  earlierLandedHeld: {
    ko: '앞서 누른 요청이 이미 반영됐어요. 두 번 반영되지 않게 이번 것은 보내지 않았으니, 하나 더 하려면 다시 눌러 주세요.',
    en: 'The request you made before is already done. This one was not sent, so it is not done twice; press again only if you want one more.',
  },
  /** I260: it landed more than once (one of them carried here from another device); the others are told by the next presses. */
  earlierLandedMore: {
    ko: '앞서 누른 이 요청이 한 번이 아니라 여러 번 반영됐어요. 이번 것은 보내지 않았으니, 그래도 하나 더 하려면 다시 눌러 주세요.',
    en: 'This request of yours is done more than once already. This one was not sent; press again only if you still want one more.',
  },
  /** I144: the same circuit, but not known whether the same arguments (arguments that cannot be compared). */
  earlierLandedUnknown: {
    ko: '앞서 누른 비슷한 요청이 이미 반영됐어요. 방금 누른 것과 같은 요청인지 알 수 없어서 이번 것은 보내지 않았으니, 다른 요청이거나 하나 더 하려면 다시 눌러 주세요.',
    en: 'A similar request you made before is already done. It is not known whether it was this same one, so this one was not sent; press again if it is a different request or you want one more.',
  },
  /**
   * I396: the record of a request that did not go. What stops one between its journal entry and the wallet (its step or its backup could not be written down) leaves the
   * same record as a refusal of the wallet: only the press itself knows which it was.
   */
  refusedOrStopped: {
    ko: '지갑이 승인하지 않았거나 보내기 직전에 멈춰서, 이 요청은 보내지 않은 것으로 보여요. 이 기기에서 다시 누르면 앞 요청이 혹시 체인에 들어갔는지 먼저 확인하고, 들어갔으면 두 번 보내지 않아요.',
    en: 'The wallet did not approve this request, or it was stopped right before it went, so it does not seem to have been sent. If you press again on this device, it first checks whether the earlier request got onto the chain after all, and does not send it twice if it did.',
  },
  handOverRefused: {
    ko: '지갑이 잠겨 있거나 승인하지 않았거나 보내기 직전에 멈춰서, 앞서 누른 요청이 아직 체인에 들어가지 않았어요. 그 요청을 계속하려면 지갑을 열고 같은 것을 다시 눌러 주세요. 같은 거래를 이어서 보내니 두 번 반영되지 않아요.',
    en: 'The wallet is locked or did not approve, or it was stopped right before it went, so the request you made before is not on the chain yet. To go on with it, open your wallet and press the same thing again; the same transaction is sent on, so it is not done twice.',
  },
  /** I47 / I152: the press of a request whose own transaction was cut off: that transaction was sent again. */
  sentOn: {
    ko: '앞서 누른 같은 요청의 거래를 이어서 보내고 있어요. 체인에 들어갔는지 확인하는 중이니 다시 누르지 말고 기다려 주세요.',
    en: 'The transaction of this same request, made before, is being sent on. Checking whether it got onto the chain; please wait and do not press again.',
  },
  /** I152: a request that was under way on the device this backup was made on, not on the chain: this device has not sent it. */
  carriedUnsent: {
    ko: '백업 파일에 있던 보내던 요청이 아직 체인에 보이지 않아요. 계속하려면 같은 요청을 다시 눌러 주세요. 같은 거래를 이어서 보내니 두 번 반영되지 않아요.',
    en: 'A request that was under way in the backup file is not on the chain yet. To go on with it, press the same request again; the same transaction is sent on, so it is not done twice.',
  },
  /** I152: something else was pressed meanwhile. */
  carriedUnsentOther: {
    ko: '백업 파일에 있던 보내던 요청이 아직 끝나지 않아서 이번 요청은 보내지 않았어요. 그 요청을 다시 눌러 이어서 보내거나, 확인이 끝날 때까지 기다려 주세요(길어도 {min}분쯤, {at}까지).',
    en: 'A request that was under way in the backup file is not finished, so this one was not sent. Press that earlier request again to go on with it, or wait until it is settled (about {min} minutes at most, until {at}).',
  },
  /** I174: the same request, that the wallet had taken before it refused it; another one went past it since, so it cannot be sent on. */
  refusedMayLand: {
    ko: '앞서 누른 같은 요청은 한 번 나간 뒤에 거절돼서, 그 요청이 아직 체인에 들어갈 수 있어요. 두 번 반영되지 않게 이번 것은 보내지 않았으니, 확인이 끝나면(길어도 {min}분쯤, {at}까지) 다시 눌러 주세요.',
    en: 'This same request went out once before and was refused later, so it can still get onto the chain. This one was not sent, so it is not done twice; please press again once the check is done (about {min} minutes at most, until {at}).',
  },
  /** I542: the same request, that the wallet refused; this press would have sent the same transaction on, and that could not be done right now (a read or a write that failed, its coin is in use). */
  refusedNotOnNow: {
    ko: '앞서 거절된 이 요청을 이어서 보내려고 했는데 지금은 못 했어요. 이번에는 아무것도 보내지 않았어요. 잠시 뒤 다시 눌러 주세요. 계속 안 되면 확인이 끝난 뒤(길어도 {min}분쯤, {at}까지) 눌러 주세요. 그때는 새로 보내요.',
    en: 'This request was refused before, and it could not be sent on right now. Nothing was sent this time. Please press again in a moment. If that keeps failing, press once the check is done (about {min} minutes at most, until {at}); it is then made anew.',
  },
  /** The same, but not known whether it had the same arguments. */
  refusedMayLandUnknown: {
    ko: '앞서 누른 비슷한 요청은 한 번 나간 뒤에 거절돼서, 그 요청이 아직 체인에 들어갈 수 있어요. 방금 누른 것과 같은 요청인지 알 수 없어서 이번 것은 보내지 않았으니, 확인이 끝나면(길어도 {min}분쯤, {at}까지) 다시 눌러 주세요.',
    en: 'A similar request went out once before and was refused later, so it can still get onto the chain. It is not known whether it was this same one, so this one was not sent; please press again once the check is done (about {min} minutes at most, until {at}).',
  },
  /** `earlier`: the wallet had refused that one after this page answered (I47), and a different request was pressed: it was not sent on for it. */
  earlierGivenUp: {
    ko: '앞서 누른 요청은 거절돼서 더 보내지 않아요. 아직 원하면 그 요청을 다시 눌러 주세요.',
    en: 'The request you made before this one was refused, so it is not sent any more. If you still want it, please make that request again.',
  },
  /** A refused request moved aside for a later one, not on the chain (recover(), `recovered`; onChange leaves it out: nothing waits for it). */
  refusedAside: {
    ko: '거절된 앞 요청이 혹시 늦게 체인에 들어가는지 확인하고 있어요. 지금 할 일은 없고, 다른 요청은 그대로 해도 돼요.',
    en: 'An earlier request that was refused is being watched in case it still gets onto the chain. There is nothing to do now, and you can go on with other requests.',
  },
  /** 'refused-landed' on the press of a different request: that one was not sent (it was built on the state before the refused one landed). */
  refusedLandedOther: {
    ko: '거절됐다던 앞 요청이 결국 체인에 들어갔고, 이 기기에 저장했어요. 방금 누른 요청은 보내지 않았으니 다시 눌러 주세요.',
    en: 'An earlier request that was said to be refused got onto the chain after all and is now saved on this device. The request you just made was not sent, so please make it again.',
  },
  // deploy() (I60-I65). 'deployed' three times, 'checking', 'previous-call-open', 'did-not-land', 'wallet-refused', 'landed-but-changed'
  /** The press that is held, once: the one before it landed and nobody had been told. */
  deployHeld: {
    ko: '앞서 누른 배포가 이미 끝나 있었어요. 계약이 두 개 생기지 않게 이번 것은 보내지 않았으니, 하나 더 배포하려면 다시 눌러 주세요. 이미 배포된 계약 주소: {address}',
    en: 'The deployment you started before is already done. This one was not sent, so there are not two contracts; press again only if you want one more. Address of the contract that is there: {address}',
  },
  /** I640: the same, pressed again with other arguments. */
  deployHeldOther: {
    ko: '앞서 누른 배포가 이미 끝나 있었어요. 그 계약은 그때 넣은 값으로 만든 것이라, 이번에 바꾼 값이 있으면 들어 있지 않아요. 계약이 두 개 생기지 않게 이번 것은 보내지 않았으니, 하나 더 배포하려면 다시 눌러 주세요. 이미 배포된 계약 주소: {address}',
    en: 'The deployment you started before is already done. That contract was made with the values given then, so if you changed something this time, that is not in it. This one was not sent, so there are not two contracts; press again only if you want one more. Address of the contract that is there: {address}',
  },
  deployNotJoined: {
    ko: '계약은 배포됐고 필요한 것(서명 열쇠 등)도 이 기기에 저장했는데, 지금 계약에 연결하지 못했어요. 다시 배포하지 말고 이 페이지를 새로 고쳐 주세요. 계약 주소: {address}',
    en: 'The contract is deployed and what you need for it (its signing key and so on) is saved on this device, but this page could not connect to it just now. Please do not deploy again; reload this page. Contract address: {address}',
  },
  deployRefusedLanded: {
    ko: '거절됐다던 배포가 결국 체인에 들어갔고, 계약을 쓰고 관리하는 데 필요한 것(서명 열쇠 등)을 이 기기에 저장했어요. 계약 주소: {address}',
    en: 'The deployment that was said to be refused got onto the chain after all, and what you need to use and manage the contract (its signing key and so on) is saved on this device. Contract address: {address}',
  },
  deployChecking: {
    ko: '배포가 체인에 들어갔는지 확인하고 있어요. 다시 배포하지 말고 기다려 주세요. 화면을 닫아도 다음에 열 때 이어서 확인하고 계약 주소를 알려 드려요.',
    en: 'Checking whether the deployment got onto the chain. Please wait and do not deploy again; if you close this page, the check goes on next time you open it and you are told the contract address.',
  },
  /** I424: it was in the backup, and this device has not sent it. */
  deployCarried: {
    ko: '백업에 있던 배포가 나갔는지는 알 수 없고, 아직 체인에는 보이지 않아요. 계속하려면 이 기기에서 그때와 똑같은 내용으로 배포를 다시 눌러 주세요. 새로 만들지 않고 그 배포를 이어서 보내요.',
    en: 'It is not known whether the deployment in the backup went out, and it is not on the chain yet. To go on, press deploy again on this device with the same details as then; that same deployment is sent on, and no new one is made.',
  },
  deployHandOverRefused: {
    ko: '지갑이 잠겨 있거나 승인하지 않아서, 앞서 누른 배포가 아직 체인에 들어가지 않았어요. 계속하려면 지갑을 열고 그때와 똑같은 내용으로 배포를 다시 눌러 주세요. 새로 만들지 않고 그 배포를 이어서 보내요.',
    en: 'The wallet is locked or did not approve, so the deployment you started before is not on the chain yet. To go on, open your wallet and press deploy again with the same details as then; that same deployment is sent on, and no new one is made.',
  },
  /** I470: one of those two waits, and another deployment was pressed (or nobody can tell whether it is the same). */
  deployWaits: {
    ko: '앞서 시작한 배포가 아직 끝나지 않았고, 방금 누른 배포는 그것과 내용이 다르거나 같은지 알 수 없어서 보내지 않았어요. 앞의 배포를 이어 가려면 그때와 똑같은 내용으로 다시 눌러 주세요. 다른 내용으로 배포하려면 앞의 배포가 정해진 뒤에(길어도 {min}분쯤, {at}까지) 눌러 주세요.',
    en: 'The deployment you started before is not finished, and the one you pressed now is different from it, or it cannot be told whether it is the same, so this one was not sent. To go on with the earlier one, press deploy with the same details as then. To deploy with other details, press again once the earlier one is settled (about {min} minutes at most, until {at}).',
  },
  /** I550: 'not-sent': an earlier deployment that was refused, or waits, can still land, and it could not be told whether this is that one. */
  deployUnread: {
    ko: '앞서 시작한 배포와 같은 것인지 지금 확인하지 못했어요. 계약이 둘 생기지 않게 이번 것은 보내지 않았으니 잠시 뒤에 다시 눌러 주세요. 계속 이러면 앞의 배포가 정해진 뒤에(길어도 {min}분쯤, {at}까지) 눌러 주세요.',
    en: 'It could not be checked just now whether this is the same deployment as the one you started before. This one was not sent, so that there are not two contracts; please press again in a moment. If this goes on, press again once the earlier one is settled (about {min} minutes at most, until {at}).',
  },
  deployOpen: {
    ko: '앞서 누른 배포를 아직 확인하고 있어서 이번 것은 보내지 않았어요. 앞의 것이 끝나면 어떻게 됐는지 알려 드려요. 이번 것이 다른 배포였다면 그 뒤에 다시 눌러 주세요.',
    en: 'The deployment you started before is still being checked, so this one was not sent. You are told how the earlier one ended once it is done. If this one was a different deployment, press again after that.',
  },
  /** Another press of it is at work right now, here or in another tab: it may have sent nothing yet (I343). */
  deployRunning: {
    ko: '먼저 누른 배포가 이 페이지나 다른 탭에서 지금 진행되고 있어서 이번 것은 보내지 않았어요. 그쪽이 끝나기를 기다려 주세요. 이번 것이 다른 배포였다면 그 뒤에 다시 눌러 주세요. 같은 배포라면 그쪽에서 멈췄거나 그 탭을 닫았을 때만 다시 눌러 주세요.',
    en: 'A deployment you started earlier is running right now, in this page or in another tab, so this one was not sent. Please wait for it to end. If this one was a different deployment, press again after that. If it was the same one, press again only if you stopped it there or closed that tab.',
  },
  /** I554: its row in another tab, while nothing of it was handed over. */
  deployElsewhere: {
    ko: '배포 하나가 이 페이지나 다른 탭에서 진행되고 있고, 아직 보내지 않았어요. 그쪽에서 끝나기를 기다리거나 취소해 주세요. 그 탭을 닫으면 그 배포는 보내지 않아요.',
    en: 'A deployment is under way in this page or in another tab, and it has not been sent yet. Please wait for it to end there, or cancel it there. If you close that tab, it is not sent.',
  },
  /** I740: cut off before this device handed it over. The backup may hold it already, and another device may have sent it on from there: this device cannot know that. */
  neverSent: {
    ko: '이 기기에서는 이 요청을 보내지 않았어요. 다른 기기에서 이어서 한 것이 아니면 다시 해도 괜찮아요.',
    en: 'This device did not send this request. Unless you went on with it on another device, it is fine to try again.',
  },
  /** I740 */
  deployNeverSent: {
    ko: '이 기기에서는 배포를 보내지 않았고, 여기 남겨 둔 열쇠와 데이터도 지웠어요. 다른 기기에서 이어서 한 것이 아니면 다시 배포해도 괜찮아요.',
    en: 'This device did not send the deployment, and the key and data kept for it here are removed. Unless you went on with it on another device, it is fine to deploy again.',
  },
  deployGone: {
    ko: '배포가 체인에 들어가지 않았어요. 계약은 생기지 않았고 이 기기에 남겨 둔 열쇠와 데이터도 지웠으니, 다시 배포해도 괜찮아요.',
    en: 'The deployment did not get onto the chain. There is no contract, and the key and data kept for it on this device are removed, so it is fine to deploy again.',
  },
  deployNodeRefused: {
    ko: '네트워크가 배포를 받지 않았어요. 이 기기에서 다시 배포하면 앞의 것이 혹시 체인에 들어갔는지 먼저 확인하고(30초쯤, 체인을 읽는 서버가 늦으면 3분까지 걸릴 수 있어요), 들어갔으면 하나 더 배포하지 않아요.',
    en: 'The network did not accept the deployment. If you deploy again on this device, it first checks whether the earlier one got onto the chain after all (this can take about 30 seconds, or up to 3 minutes when the server that reads the chain is behind), and does not deploy a second one if it did.',
  },
  deployRefused: {
    ko: '지갑에서 배포를 승인하지 않았어요. 이 기기에서 다시 배포하면 앞의 것이 혹시 체인에 들어갔는지 먼저 확인하고(30초쯤, 체인을 읽는 서버가 늦으면 3분까지 걸릴 수 있어요), 들어갔으면 하나 더 배포하지 않아요.',
    en: 'The wallet did not approve the deployment. If you deploy again on this device, it first checks whether the earlier one got onto the chain after all (this can take about 30 seconds, or up to 3 minutes when the server that reads the chain is behind), and does not deploy a second one if it did.',
  },
  /** I396: the same of a deployment. */
  deployRefusedOrStopped: {
    ko: '지갑이 배포를 승인하지 않았거나 보내기 직전에 멈춰서, 배포는 보내지 않은 것으로 보여요. 이 기기에서 다시 배포하면 앞의 것이 혹시 체인에 들어갔는지 먼저 확인하고(30초쯤, 체인을 읽는 서버가 늦으면 3분까지 걸릴 수 있어요), 들어갔으면 하나 더 배포하지 않아요.',
    en: 'The wallet did not approve the deployment, or it was stopped right before it went, so it does not seem to have been sent. If you deploy again on this device, it first checks whether the earlier one got onto the chain after all (this can take about 30 seconds, or up to 3 minutes when the server that reads the chain is behind), and does not deploy a second one if it did.',
  },
  deployChanged: {
    ko: '계약은 배포됐지만 이 기기에 그 계약의 다른 열쇠나 데이터가 이미 있어서, 아무것도 덮어쓰지 않고 배포할 때의 것도 그대로 두었어요. 이 기기의 데이터를 지우지 말고 앱 운영자에게 알려 주세요. 운영자가 없으면 "확인"을 눌러 이 기기의 데이터로 계속하세요. 계약 주소: {address}',
    en: 'The contract is deployed, but this device already holds another key or other data for it, so nothing was overwritten and what the deployment was made with is kept too. Please do not clear this device\'s data and tell the app\'s team. If there is no team, press "OK" to go on with the data of this device. Contract address: {address}',
  },
  // makeBackup() and restoreBackup(): 'previous-call-open' three times, 'refused-landed', 'state-missing', 'backup-older', 'backup-partial', 'backup-failed', 'backup-other-network', 'restored'
  backupHeld: {
    ko: '앞 요청을 아직 확인하고 있어서 백업 파일을 만들지 않았어요. 확인이 끝나면(길어도 {min}분쯤, {at}까지) 다시 해 주세요.',
    en: 'An earlier request is still being checked, so no backup file was made. Please try again once the check is done (about {min} minutes at most, until {at}).',
  },
  /** The same, held by a request of this device or one it took over: when that is decided at the latest (I271). */
  /** I603: the request was handed to nobody: no time ends it. */
  backupHeldUnsent: {
    ko: '앞서 누른 요청이 이 페이지나 다른 탭에서 아직 진행되고 있고 아직 보내지 않아서, 백업 파일을 만들지 않았어요. 그쪽에서 끝나기를 기다리거나 취소한 뒤, 또는 그 탭을 닫은 뒤에 다시 해 주세요.',
    en: 'A request you made before is still under way in this page or in another tab and has not been sent yet, so no backup file was made. Please wait for it to end there, or cancel it there or close that tab, and then try again.',
  },
  partialUnsent: {
    ko: '앞서 누른 요청이 이 페이지나 다른 탭에서 아직 진행되고 있고 아직 보내지 않아서, 그 요청에 걸린 데이터는 이 백업 파일에 없어요. 파일을 저장해 두고, 그 요청이 끝나거나 취소되면 백업 파일을 하나 더 만들어 주세요.',
    en: 'A request you made before is still under way in this page or in another tab and has not been sent yet, so the data it belongs to is not in this backup file. Save the file, and make another one once that request has ended or was cancelled.',
  },
  restoreWaitsUnsent: {
    ko: '앞서 누른 요청이 이 페이지나 다른 탭에서 아직 진행되고 있고 아직 보내지 않아서, 다 복구하지 않았어요. 그쪽에서 끝나기를 기다리거나 취소한 뒤, 또는 그 탭을 닫은 뒤에 다시 눌러 주세요.',
    en: 'A request you made before is still under way in this page or in another tab and has not been sent yet, so the backup was not fully restored. Please wait for it to end there, or cancel it there or close that tab, and then press again.',
  },
  restoreWaits: {
    ko: '이 기기에서 아직 끝나지 않은 요청이 있어서 다 복구하지 않았어요. 길어도 {min}분쯤, {at}까지는 정해지니 그 뒤에 다시 눌러 주세요.',
    en: 'A request on this device is not finished yet, so the backup was not fully restored. It is decided in about {min} minutes at most (until {at}); please press again after that.',
  },
  /** I369: no time ends that one. */
  restoreAsks: {
    ko: '이 기기에 사람의 확인을 기다리는 요청이 있어서({when}에 누른 요청) 다 복구하지 않았어요. 그 요청의 안내를 읽고 "확인"을 누른 뒤에 다시 눌러 주세요.',
    en: 'A request on this device (made {when}) waits for your answer, so the backup was not fully restored. Read what is said of that request, press "OK" there, and then press here again.',
  },
  restoreHeld: {
    ko: '이 기기에서 아직 끝나지 않은 일(보낸 요청이나 다른 탭의 복구)이 있어서 다 복구하지 않았어요. 그 일이 끝나면 다시 복구해 주세요.',
    en: 'Something on this device is not finished yet (a request, or a restore in another tab), so the backup was not fully restored. Please restore it again once that is done.',
  },
  otherTabBackup: {
    ko: '그사이 이 앱의 다른 탭에서 백업 설정이 바뀌어서 여기서는 끝까지 하지 않았어요. 다른 탭에서 한 것이 맞으면 그대로 두고, 여기서 누른 것도 필요하면 한 번 더 눌러 주세요.',
    en: 'The backup was changed in another tab of this app meanwhile, so this was not finished here. If what you did in the other tab is what you want, leave it as it is; if you still need this too, please press again.',
  },
  refusedLandedFirst: {
    ko: '거절됐다던 앞 요청이 결국 체인에 들어가 이 기기에 저장돼 있어서 복구를 멈췄어요. 그래도 복구하려면 다시 해 주세요.',
    en: 'An earlier request that was said to be refused got onto the chain after all and is saved on this device, so the restore was stopped. Restore again if you still want to.',
  },
  nothingToBackUp: {
    ko: '여기에 지금 계정으로 보관된 비공개 데이터가 아직 없어서 백업 파일을 만들지 않았어요. 이 앱을 전부터 썼다면 앱에서 데이터를 먼저 열고 다시 눌러 주세요. 전에 만든 백업 파일이 있으면 그 파일로 복구해 주세요.',
    en: 'No private data is kept here under this account yet, so no backup file was made. If you used this app before, please open your data in it first and press again. If you have a backup file from before, please restore it.',
  },
  partialForGood: {
    ko: '이 기기의 데이터 일부는 백업 파일에 넣지 못했어요. 파일을 저장하고, 이 기기의 데이터를 지우지 말고 앱 운영자에게 알려 주세요.',
    en: 'Some of this device\'s data could not be put in this backup file. Save the file, do not clear this device\'s data, and tell the app\'s team.',
  },
  notForBackup: {
    ko: '이 기기의 데이터가 백업 파일에 넣을 수 없는 꼴이라 만들지 못했어요. 이 기기의 데이터를 지우지 말고 앱 운영자에게 알려 주세요.',
    en: 'This device\'s data is in a form that cannot be put in a backup file, so none was made. Please do not clear this device\'s data and tell the app\'s team.',
  },
  /** restoreBackup(), 'backup-older': the backup also carries a call that was open when it was made, and the chain has not said yet what becomes of it (I272). */
  olderCall: {
    ko: '백업에는 다른 기기가 보내던 요청이 들어 있고, 그 요청이 어떻게 됐는지 아직 정해지지 않았어요. 그래서 어느 쪽이 새것인지 알 수 없어 이 기기의 것을 바꾸지 않았어요. 길어도 {min}분쯤, {at}까지는 정해지니 그 뒤에 다시 눌러 주세요.',
    en: 'The backup holds a request another device was making, and it is not decided yet what became of it. So nobody can say which data is newer, and the one on this device was not replaced. It is decided in about {min} minutes at most (until {at}); please press again after that.',
  },
  /** The same two sentences as 'backup-parted' and 'backup-older' where another device goes on, so that this one is stopped: "just use it" is not true there (I271). */
  partedStopped: {
    ko: '이 기기의 데이터와 백업의 데이터가 서로 다르게 이어져서 아무것도 덮어쓰지 않았어요. 이 기기의 것으로 계속하려면 백업 버튼을, 백업의 것으로 바꾸려면 복구를 한 번 더 눌러 주세요. 보통은 마지막에 쓴 쪽이 맞아요. 고르지 않은 쪽의 데이터도 이 기기에 따로 남겨 둬요.',
    en: 'The data on this device and the data in the backup went separate ways, so nothing was overwritten. To go on with the data of this device, press the backup button; to go on with the backup instead, restore it once more. The one used last is usually the right one. What you do not choose is kept aside on this device too.',
  },
  olderStopped: {
    ko: '이 기기의 데이터가 백업 파일보다 새것이라 아무것도 바꾸지 않았어요. 다만 다른 기기가 이 데이터로 이어 쓰고 있어요. 이 기기에서 쓰려면 백업 버튼을 눌러 주세요.',
    en: 'This device\'s data is newer than the backup file, so nothing was changed. But another device goes on with this data. To use this device, press the backup button.',
  },
  /** 'backup-same' and 'backup-older' where no file was given: what was read lay in the store or in the folder of the backups. sameTaken: another device had written it, and this one goes on now. */
  sameTaken: {
    ko: '백업에 든 것이 이 기기에 모두 있고, 이제부터 이 기기에서 이어 써요. 예전 기기에서는 더 쓰지 마세요.',
    en: 'This device has everything that is in the backup and goes on with it. From now on use this device only.',
  },
  sameKept: {
    ko: '백업에 든 것이 이 기기에 이미 모두 있어요. 이 기기에서 그대로 쓰면 돼요.',
    en: 'This device already has everything that is in its backup. Just go on using this device.',
  },
  /** setUpBackup() with `ask`: the question, with a field for one line of text (I271). */
  whichSide: {
    ko: '이 기기의 데이터와 백업의 데이터가 서로 다르게 이어졌어요. 어느 쪽으로 계속할지 1이나 2를 적어 주세요. 1: 이 기기의 것. 2: 백업의 것(다른 기기에서 쓴 것). 보통은 마지막에 쓴 쪽이 맞아요. 고르지 않은 쪽의 데이터도 이 기기에 따로 남겨 둬요. 지금 정하지 않으려면 그냥 닫아 주세요.',
    en: 'The data on this device and the data in the backup went separate ways. Type 1 or 2 to say which one goes on. 1: the data of this device. 2: the data in the backup (from the other device). The one used last is usually the right one. What you do not choose is kept aside on this device too. To decide later, just close this.',
  },
  /** I274: startCallGuard() has waited for the indexer for two seconds (onChange); it goes on without it after ten. */
  startWaits: {
    ko: '네트워크의 답을 기다리고 있어요. 답이 없어도 10초쯤이면 앱이 열려요. 오래 걸리면 인터넷 연결을 확인해 주세요.',
    en: 'Waiting for the network to answer. The app opens in about 10 seconds even without an answer. If this keeps happening, please check your internet connection.',
  },
  keptHere: {
    ko: '이제 이 기기의 데이터로 계속해요. 백업에 있던 다른 기기의 데이터는 이 기기에 따로 남겨 뒀어요. 이제부터 이 기기에서만 써 주세요.',
    en: 'This device goes on with its own data now. The other device\'s data from the backup is kept aside on this device. From now on use this device only.',
  },
  /** restoreBackup(): it worked, and the contract this page could not join still has no state (another app's file, or another contract's). */
  restoredOther: {
    ko: '백업을 이 기기에 넣었지만, 이 앱이 지금 쓰는 계약의 데이터는 그 파일에 없어요. 이 앱에서 만든 다른 백업 파일이 있으면 그 파일로 복구해 주세요.',
    en: 'The backup is on this device now, but it holds nothing for the contract this app uses. If you have another backup file made in this app, please restore that one.',
  },
  // I56: requests without private state: nothing of them is kept on this device, so nothing is said to be saved there
  landedPlain: {
    ko: '앞서 한 요청이 체인에 반영됐어요. 다시 하지 않아도 돼요.',
    en: 'A request made earlier reached the chain. There is no need to make it again.',
  },
  refusedLandedPlain: {
    ko: '거절됐다던 요청이 결국 체인에 들어갔어요. 다시 보내지 않아도 돼요.',
    en: 'The request that was said to be refused got onto the chain after all. There is no need to send it again.',
  },
  /** 'double-landing' of an earlier request, told to the press of another one (I403). */
  twiceOther: {
    ko: '이번 요청은 보내지 않았어요. 앞서 누른 다른 요청이 체인에 들어갔고, 그 무렵 지갑이 거절했다던 요청도 들어갔을 수 있어서, 이 기기의 값은 바꾸지 않았어요. 이 기기의 데이터를 지우지 말고 앱 운영자에게 알려 주세요. 운영자가 없으면 "확인"을 눌러 이 기기의 데이터로 계속하세요. 그 요청의 데이터도 따로 남겨 둬요.',
    en: 'This request was not sent. Another request, pressed earlier, got onto the chain, and one that the wallet said it refused around then may have got there too, so this device\'s value was not changed. Please do not clear this device\'s data and tell the app\'s team. If there is no team, press "OK" to go on with the data of this device. What that request made is kept aside too.',
  },
  /** 'double-landing': the refused one landed after the person had pressed the same request again. */
  twicePlain: {
    ko: '거절됐다던 앞 요청도 체인에 들어가서, 같은 요청이 두 번 반영됐을 수 있어요. 한 번만 하려던 것이면 앱 운영자에게 알려 주세요.',
    en: 'The request that was said to be refused got onto the chain too, so the same request may have been done twice. If you wanted it only once, please tell the app\'s team.',
  },
  // StartError with setAside (I245): what is so, then NOTE.aside or NOTE.asideReset
  keyGone: {
    ko: '이 기기의 데이터를 여는 열쇠가 바뀌어서 저장된 데이터를 열 수 없어요. 아무것도 지우지 않았어요.',
    en: 'The key that opens this device\'s data has changed, so the saved data cannot be opened. Nothing was removed.',
  },
  recordGone: {
    ko: '이 기기에 저장된 기록이 깨져서 읽을 수 없어요. 아무것도 지우지 않았어요. 받아 둔 백업 파일이 오래됐으면 그 뒤의 변경은 돌아오지 않아요.',
    en: 'A record saved on this device is damaged and cannot be read. Nothing was removed. If the backup file you have is an old one, what changed after it does not come back.',
  },
  /** One entry of a journal: the rest can be read, so the person without a backup is told not to leave it. */
  entryGone: {
    ko: '이 기기에 적어 둔 지난 요청의 기록이 깨져서 읽을 수 없어요. 아무것도 지우지 않았어요. 백업이 있으면 이 앱의 다른 탭을 닫고 "확인"을 누른 다음 백업으로 복구해 주세요. 예전 데이터는 그대로 두고 새로 시작해요. 백업이 없으면 누르지 말고 앱 운영자에게 알려 주세요.',
    en: 'This device\'s record of an earlier request is damaged and cannot be read. Nothing was removed. If you have a backup, close the other tabs of this app, press "OK" and then restore the backup: the old data stays where it is and the app starts afresh. Without a backup do not press it, and tell the app\'s team.',
  },
  /** I331: a version before 0.2.0 left its data here. Nothing of it was opened. Then NOTE.asideOlder. */
  olderStore: {
    ko: '이 기기에는 이 앱의 예전 판이 저장한 데이터가 있는데, 지금 판은 그 데이터를 읽을 수 없어요. 보낸 것도 바꾸거나 지운 것도 없어요.',
    en: 'This device holds data that an older version of this app saved, and the version you have now cannot read it. Nothing was sent, changed or removed.',
  },
  /** I388: the app used midnight-js alone before (or the pieces of call-guard), and its data of this contract is here. */
  oldStore: {
    ko: '이 기기에는 이 앱의 예전 판이 이 계약에 쓰던 데이터가 있어요. 지금 판은 그 데이터를 옮겨 오지 못해서 계약에 연결하지 않았어요. 보낸 것도 바꾸거나 지운 것도 없고, 그 데이터는 예전 판에서 그대로 쓸 수 있어요. 이 기기의 데이터를 지우지 말고 앱 운영자에게 알려 주세요.',
    en: 'This device holds data that an older version of this app used with this contract. The version you have now cannot bring it over, so it did not connect to the contract. Nothing was sent, changed or removed, and that data still works in the older version. Please do not clear this device\'s data, and tell the app\'s team.',
  },
  /** I390: there is such a store, and it did not open, or its rows do not say whose they are. */
  oldStoreUnread: {
    ko: '이 기기에는 이 앱의 예전 판이나 같은 주소의 다른 앱이 쓰던 저장소가 있는데, 이 계약의 데이터가 거기 있는지 확인하지 못했어요. 그래서 계약에 연결하지 않았고, 보낸 것도 바꾸거나 지운 것도 없어요. 이 페이지를 새로 열어 보세요. 그래도 같으면 이 기기의 데이터를 지우지 말고 앱 운영자에게 알려 주세요.',
    en: 'This device has a store that an older version of this app, or another app at the same address, used, and it could not be checked whether data of this contract is in it. So this page did not connect to the contract, and nothing was sent, changed or removed. Please reload this page. If it says the same again, do not clear this device\'s data, and tell the app\'s team.',
  },
  networkReset: {
    ko: '앱이 연결된 네트워크가 새로 만들어졌거나 바뀌었어요. 이 기기의 데이터는 예전 네트워크의 것이라 새 네트워크에서 쓸 수 없고, 아무것도 지우지 않았어요.',
    en: 'The network this app is connected to was made anew or is another one. The data on this device belongs to the network before, so it cannot be used on the new one. Nothing was removed.',
  },
  asideBack: {
    ko: '이 기기에서 지금 쓰는 데이터는 다른 네트워크의 것이에요. 이 네트워크에서 쓰던 예전 데이터가 이 기기에 남아 있어요.',
    en: 'The data this device uses now belongs to another network. The data you had on this network is still on this device.',
  },
  /** The same network name and another chain, noticed by a page that is open: the start that follows has the way out. */
  networkMoved: {
    ko: '앱이 연결된 네트워크가 새로 만들어졌거나 바뀌었어요. 이 기기의 데이터는 예전 네트워크의 것이라 여기서 쓸 수 없어요. 보낸 것도 지운 것도 없어요. 앱을 다시 열면 어떻게 하면 되는지 알려 드려요.',
    en: 'The network this app is connected to was made anew or is another one. The data on this device belongs to the network before, so it cannot be used here. Nothing was sent and nothing was removed. Open the app again and it tells you what to do.',
  },
  /** 'undecidable' of an entry from before an upgrade of the network ('cross-era', I37): the chain does not say any more. */
  beforeUpgrade: {
    ko: '네트워크가 새 판으로 바뀌기 전에 보낸 요청이라, 체인에 들어갔는지 이제 확인할 수 없어요. 들어갔는지 화면에서 보고, "확인"을 누르면 이 기기의 데이터로 계속해요.',
    en: 'This request was sent before the network moved to a new version, and nobody can tell now whether it got onto the chain. Look at whether it was done, and press "OK" to go on with the data of this device.',
  },
  partlyPlain: {
    ko: '요청이 체인에 일부만 반영됐을 수 있어요. 같은 요청을 다시 하지 말고 앱 운영자에게 알려 주세요. 운영자가 없으면 무엇이 반영됐는지 화면에서 보고, "확인"을 눌러 계속하세요.',
    en: 'Only part of the request may have reached the chain. Please do not make it again and tell the app\'s team. If there is no team, look at what was done, and press "OK" to go on.',
  },
  /** 'done-elsewhere' of a request without private state: there is nothing to bring over. */
  donePlain: {
    ko: '이 요청은 이미 끝나 있어서 이번 것은 반영되지 않았어요. 다시 하지 않아도 돼요.',
    en: 'This request is already done, so it was not done a second time. There is no need to make it again.',
  },
  /** 'done-elsewhere' while this device could not find out whether it was its own request (I395). */
  doneSomewhere: {
    ko: '이 요청은 이미 끝나 있어서 이번 것은 반영되지 않았어요. 이 기기에서 한 것인지 다른 기기에서 한 것인지는 지금 확인하지 못했어요. 잠시 뒤 앱을 다시 열어 주세요. 이 기기에서 한 것이면 그때 결과를 저장하고 알려 드려요.',
    en: 'This request is already done, so it was not done a second time. Whether it was done on this device or on another one could not be checked now. Please open the app again in a moment: if it was this device, its result is saved and shown then.',
  },
  // transfer() (I183-I186): 'saved' twice, 'checking', 'previous-call-open', 'wallet-refused', 'node-refused', 'did-not-land', 'partly-landed', 'app-bug'
  payAlready: {
    ko: '이 결제는 이미 보냈어요. 두 번 나가지 않게 이번에는 보내지 않았으니, 더 하실 일은 없어요.',
    en: 'This payment has already been made. Nothing was sent this time, so it did not go out twice, and there is nothing more to do.',
  },
  payLanded: {
    ko: '앞서 한 결제가 체인에 들어갔어요. 다시 결제하지 않아도 돼요.',
    en: 'A payment made earlier got onto the chain. There is no need to pay again.',
  },
  /** I404, I791: made, and not "sent": the other device may have stopped before it went, and nobody here can know. */
  payElsewhere: {
    ko: '이 결제를 다른 기기에서도 만들었고, 그것이 아직 들어갈 수 있어요. 두 번 내지 않도록 이번에는 보내지 않았어요. 새로 결제하지 말고 {min}분쯤 뒤({at})에 같은 결제를 다시 눌러 주세요. 다른 기기의 것이 그때까지 들어가지 않았으면 여기서 보내요.',
    en: 'Another device made this payment too, and that one can still get onto the chain. So that you do not pay twice, nothing was sent now. Please do not make a new payment; press the same payment again in about {min} minutes (at {at}). If the one of the other device is not on the chain by then, it is sent from here.',
  },
  /** I746: the same, of a row: nobody pressed. */
  payElsewhereRow: {
    ko: '이 결제를 다른 기기에서도 만들었고, 그것이 체인에 들어갔거나 아직 들어갈 수 있어요. 새로 결제하지 말고, 잠시 뒤에 같은 결제를 다시 눌러 주세요. 두 번 나가지 않아요.',
    en: 'Another device made this payment too, and that one is on the chain or can still get there. Please do not make a new payment; press the same payment again in a while. It does not go out twice.',
  },
  /** I791: the same, where it is known until when. */
  payElsewhereRowAt: {
    ko: '이 결제를 다른 기기에서도 만들었고, 그것이 아직 체인에 들어갈 수 있어요. 새로 결제하지 말고, {min}분쯤 뒤({at})에 같은 결제를 다시 눌러 주세요. 두 번 나가지 않아요.',
    en: 'Another device made this payment too, and that one can still get onto the chain. Please do not make a new payment; press the same payment again in about {min} minutes (at {at}). It does not go out twice.',
  },
  payOpen: {
    ko: '이 결제를 지금 보내고 있어서 이번에 누른 것은 보내지 않았어요. 앞의 것이 끝날 때까지 기다려 주세요.',
    en: 'This payment is being made right now, so this press sent nothing. Please wait until the earlier one is done.',
  },
  paySendOn: {
    ko: '결제가 아직 체인에 보이지 않아요. 잠시 기다리거나 같은 결제를 다시 눌러 주세요. 같은 거래를 이어서 보내니 두 번 나가지 않아요.',
    en: 'The payment is not on the chain yet. Please wait a little or press the same payment again; the same transaction is sent on, so it does not go out twice.',
  },
  /** I663: it came with a backup, and this device has not handed it over: the other one may not have either. */
  payCarried: {
    ko: '백업에 있던 결제가 아직 체인에 보이지 않아요. 계속하려면 같은 결제를 다시 눌러 주세요. 같은 거래를 이어서 보내니 두 번 나가지 않아요.',
    en: 'A payment in the backup is not on the chain yet. To go on with it, press the same payment again; the same transaction is sent on, so it does not go out twice.',
  },
  payRefused: {
    ko: '지갑이 잠겨 있거나 보내기를 거절했거나 보내기 직전에 멈춰서, 결제가 아직 체인에 들어가지 않았어요. 계속하려면 지갑을 열고 같은 결제를 다시 눌러 주세요. 같은 거래를 이어서 보내니 두 번 나가지 않아요.',
    en: 'The wallet is locked or refused to send it, or it was stopped right before it went, so the payment is not on the chain yet. To go on, open your wallet and press the same payment again; the same transaction is sent on, so it does not go out twice.',
  },
  payNodeRefused: {
    ko: '네트워크가 결제를 받지 않았어요. 같은 결제를 다시 누르면 같은 거래를 한 번 더 보내고, 그래도 안 되면 {min}분쯤 뒤({at})에 새로 결제할 수 있어요.',
    en: 'The network did not accept the payment. Press the same payment again to send the same transaction once more; if that does not work either, you can make it anew in about {min} minutes (at {at}).',
  },
  /** I740: as neverSent. The press goes on with the same transaction. */
  payUnsent: {
    ko: '이 기기에서는 이 결제를 보내지 않았어요. 계속하려면 같은 결제를 다시 눌러 주세요. 같은 거래를 이어서 보내니, 다른 기기에서 이미 보냈어도 두 번 나가지 않아요.',
    en: 'This device did not send this payment. To go on with it, press the same payment again; the same transaction is sent on, so it does not go out twice, even if another device has sent it already.',
  },
  payGone: {
    ko: '결제가 이루어지지 않았어요. 받는 사람에게 나간 것이 없으니 다시 결제해도 괜찮아요.',
    en: 'The payment was not made. Nothing went to the recipient, so it is fine to pay again.',
  },
  payPart: {
    ko: '결제 가운데 일부만 체인에 들어갔을 수 있어요. 다시 결제하지 말고 앱 운영자에게 알려 주세요. 운영자가 없으면 지갑의 내역에서 무엇이 나갔는지 보고, "확인"을 누르세요. 이 결제는 다시 눌러도 또 보내지 않아요.',
    en: 'Only part of the payment may have reached the chain. Please do not pay again and tell the app\'s team. If there is no team, look in your wallet at what went out and press "OK". This payment is not sent again, whatever is pressed.',
  },
  payMismatch: {
    ko: '이 결제 번호로 받는 사람이나 금액이 다른 결제를 이미 한 적이 있어서 보내지 않았어요. 앱 운영자에게 알려 주세요.',
    en: 'This payment number was used before with another recipient or amount, so nothing was sent. Please tell the app\'s team.',
  },
  // contract.steps() (I187-I189): 'saved' when all of them were done with nobody looking, 'app-bug' for the same name with steps that do not begin with those that are done (I191)
  stepsDone: {
    ko: '{of}단계가 모두 끝났어요. 다시 하지 않아도 돼요.',
    en: 'All {of} steps are done. There is no need to do them again.',
  },
  /** I392: 'steps-left' from a press: another request like the next step (another button, other work) landed before and nobody had been told. */
  stepsOther: {
    ko: '다음 단계와 같아 보이는 요청이 앞서 이미 반영돼 있었어요. 그래서 그 단계는 보내지 않았고, 이 일은 {of}단계 가운데 {done}단계까지 됐어요. 그 단계를 한 번 더 해서 이어 가려면 다시 눌러 주세요.',
    en: 'An earlier request that looks the same as the next step was already done, so that step was not sent this time. {done} of {of} steps of this are done. To make that step once more and go on, press again.',
  },
  stepsChanged: {
    ko: '하던 일의 단계가 앱에서 바뀌어서 이어 하지 않았어요. 앱 운영자에게 알려 주세요.',
    en: 'The app changed the steps of this piece of work, so it did not go on. Please tell the app\'s team.',
  },
  /** 'authority-checking', at a press: another press of it is at work, here or in another tab, and may have sent nothing yet (I343). */
  authorityRunning: {
    ko: '먼저 누른 키 바꾸기가 이 페이지나 다른 탭에서 지금 진행되고 있어서 이번 것은 보내지 않았어요. 다시 누르지 말고 그쪽이 끝나기를 기다려 주세요. 그쪽에서 멈췄거나 그 탭을 닫았을 때만 다시 눌러 주세요.',
    en: 'A key replacement you started earlier is running right now, in this page or in another tab, so this one was not sent. Please do not press again and wait for it to end. Press again only if you stopped it there or closed that tab.',
  },
  /** 'authority-elsewhere': nothing of this contract was ever kept here, so it says nothing of another device yet (I347). */
  keyNotOpened: {
    ko: '이 기기에는 아직 이 계약의 데이터도, 계약을 관리하는 키도 없어요. 이 계약을 쓰던 기기에서 만든 백업 파일로 복구한 다음 다시 눌러 주세요. 지금은 아무것도 보내지 않았어요.',
    en: 'This device has neither data of this contract yet nor the key that manages it. Please restore a backup file made on the device you used this contract on, then press again. Nothing was sent.',
  },
  networkRestarted: {
    ko: '이 백업은 네트워크가 새로 시작되기 전의 것이라 지금 네트워크에서는 쓸 수 없고, 아무것도 바꾸지 않았어요. 버리지는 말고, 지금 네트워크에서는 처음부터 새로 시작해 주세요.',
    en: 'This backup is from before the network was started over, so it cannot be used on the network of now, and nothing was changed. Keep it, and start from the beginning on this network.',
  },
  // I161-I166. 'backup-first' five times
  confirmFirst: {
    ko: '이 요청은 아직 보내지 않았어요. 복구 코드를 적어 뒀는지 먼저 확인하고, 다시 눌러 주세요.',
    en: 'This request has not been sent yet. Please first check that you wrote the recovery code down, and then press again.',
  },
  fileFirst: {
    ko: '이 계약의 데이터가 아직 백업 파일에 없어서 보내지 않았어요. 백업 파일을 만들어 저장하고, 다시 눌러 주세요.',
    en: 'This request was not sent, because the data of this contract is in no backup file yet. Please make a backup file, save it, and then press again.',
  },
  /** I205: while the request waits. */
  fileNow: {
    ko: '이 요청이 담긴 백업 파일을 먼저 저장해 주세요. 백업 버튼을 눌러 저장하면 바로 보내고, 그 전에는 아무것도 보내지 않아요.',
    en: 'Please save the backup file that holds this request first. Press the backup button: it is sent as soon as you have the file, and nothing is sent before.',
  },
  fileNotSaved: {
    ko: '이 요청이 담긴 백업 파일을 저장하지 않아서 보내지 않았어요. 필요하면 다시 눌러 주세요.',
    en: 'This request was not sent, because the backup file that holds it was not saved. Press again if you still want it.',
  },
  /** 'backup-made' on a device whose person has the code already: setUpBackup() shows it again beside this. */
  madeAgain: {
    ko: '지금 연결한 지갑 계정의 백업 파일을 새로 만들었어요. 저장하고, 예전 파일 말고 이 파일을 두세요. 전에 적어 둔 복구 코드로 열려요.',
    en: 'A new backup file for the wallet account connected now was made. Save it, and keep it instead of the older one. It opens with the recovery code you wrote down before.',
  },
  /** 'backup-made': the file a request waited for. */
  fileGoes: {
    ko: '백업 파일을 저장했으니 이제 요청을 보내요. 예전 파일 말고 이 파일을 두세요.',
    en: 'Now that you have the backup file, the request is sent. Keep this file instead of the older one.',
  },
  notWritten: {
    ko: '백업을 먼저 저장하지 못해서 이 요청은 보내지 않았어요. 잠시 뒤에 다시 눌러 주세요.',
    en: 'This request was not sent, because the backup could not be saved first. Please press again in a little while.',
  },
  /** 'backup-store-unreachable' (I248): the backup screen asks, with a field for one line of text. */
  storeWays: {
    ko: '백업 저장소에 백업을 넣지 못했어요. 기다렸다가 다시 하려면 그냥 닫아 주세요. 지금 계속하려면 1이나 2를 적어 주세요. 1: 백업 파일로 저장해요. 2: 백업 없이 계속해요(이 기기를 잃으면 데이터를 되찾을 수 없어요).',
    en: 'The backup could not be put into the backup store. To wait and try again later, just close this. To go on now, type 1 or 2. 1: save a backup file. 2: go on without a backup (if you lose this device, your data cannot be brought back).',
  },
  /** I662: the store does not answer, and the backup of this device goes on elsewhere: it is ready there. */
  storeOutElse: {
    ko: '저장소에 닿지 못해서 백업하는 곳을 바꾸지 않았어요. 지금 백업은 전에 저장한 파일이나 고른 폴더에 그대로 있어요. 저장소에 다시 해 보거나 새 백업 파일을 저장하려면 백업 버튼을 다시 눌러 주세요.',
    en: 'The app\'s backup store could not be reached, so where the backup is kept has not changed. Your backup is still in the file you saved or the folder you chose before. To try the store again, or to save a new backup file, press the backup button again.',
  },
  storeWait: {
    ko: '백업 저장소에 백업을 넣지 못했어요. 기다렸다가 다시 하려면 그냥 닫아 주세요. 백업 없이 지금 계속하려면 2를 적어 주세요(이 기기를 잃으면 데이터를 되찾을 수 없어요).',
    en: 'The backup could not be put into the backup store. To wait and try again later, just close this. To go on now without a backup, type 2 (if you lose this device, your data cannot be brought back).',
  },
  /** I772: the store took the backup of what is here, and not one as long as a request needs (it holds the state twice more: before and after). */
  storeSmall: {
    ko: '앱의 저장소에 지금 데이터의 백업은 넣었어요. 하지만 요청을 보내려면 더 큰 백업을 넣어야 하는데, 저장소가 그만한 크기를 받지 않았어요. 이대로는 요청을 보낼 수 없으니 백업 파일로 저장해 주세요.',
    en: 'A backup of your data as it is now is in the app\'s store. But a request needs a larger backup, and the store did not take one of that size. No request can be sent like this, so please save a backup file instead.',
  },
  storeSmallWays: {
    ko: '요청을 보내려면 더 큰 백업을 넣어야 하는데, 앱의 저장소가 그만한 크기를 받지 않았어요. 지금 데이터의 백업은 넣었지만 이대로는 요청을 보낼 수 없어요. 1이나 2를 적어 주세요. 1: 백업 파일로 저장해요. 2: 백업 없이 계속해요(이 기기를 잃으면 데이터를 되찾을 수 없어요).',
    en: 'A request needs a larger backup, and the app\'s store did not take one of that size. A backup of your data as it is now is in there, but no request can be sent like this. Type 1 or 2. 1: save a backup file. 2: go on without a backup (if you lose this device, your data cannot be brought back).',
  },
  storeSmallWait: {
    ko: '요청을 보내려면 더 큰 백업을 넣어야 하는데, 앱의 저장소가 그만한 크기를 받지 않았어요. 지금 데이터의 백업은 넣었지만 이대로는 요청을 보낼 수 없어요. 백업 없이 계속하려면 2를 적어 주세요(이 기기를 잃으면 데이터를 되찾을 수 없어요).',
    en: 'A request needs a larger backup, and the app\'s store did not take one of that size. A backup of your data as it is now is in there, but no request can be sent like this. To go on without a backup, type 2 (if you lose this device, your data cannot be brought back).',
  },
  storeSmallElse: {
    ko: '요청을 보내려면 큰 백업을 넣어야 하는데, 앱의 저장소가 그만한 크기를 받지 않아서 백업하는 곳을 바꾸지 않았어요. 지금 백업은 전에 저장한 파일이나 고른 폴더에 그대로 있으니 그대로 쓰면 돼요.',
    en: 'A request needs a large backup, and the app\'s store did not take one of that size, so where the backup is kept has not changed. Your backup is still in the file you saved or the folder you chose before, and you can go on with that.',
  },
  folderSmall: {
    ko: '이 폴더에 지금 데이터의 백업은 넣었어요. 하지만 요청을 보내려면 더 큰 백업을 넣어야 하는데, 그만한 크기가 들어가지 않았어요. 같은 버튼을 한 번 더 누르고 백업을 둘 다른 폴더를 골라 주세요.',
    en: 'A backup of your data as it is now is in this folder. But a request needs a larger backup, and one of that size could not be saved there. Please press the same button once more and choose another folder for your backups.',
  },
  folderFirstAllow: {
    ko: '브라우저가 백업 폴더에 쓰는 것을 허락하지 않아서 보내지 않았어요. 백업 버튼을 누르고 허락해 주세요.',
    en: 'This request was not sent, because the browser does not allow writing to the backup folder. Please press the backup button and allow it.',
  },
  folderLost: {
    ko: '백업을 두던 폴더를 열 수 없거나 그 안에 백업이 없어서 이 요청은 보내지 않았어요. 그 폴더가 다른 디스크에 있으면 붙어 있는지 봐 주세요. 그다음 백업 버튼을 누르고, 폴더를 고르라고 하면 백업을 둘 폴더를 골라 주세요.',
    en: 'This request was not sent, because the folder of your backups cannot be opened, or your backup is not in it any more. If that folder is on another disk, check that the disk is connected. Then press the backup button, and choose a folder for your backups if you are asked for one.',
  },
  /** 'backup-failed' (I315): the folder took nothing, or cannot be read; the next press opens the window. */
  folderRefused: {
    ko: '이 폴더에 백업을 저장하지 못했어요. 저장된 데이터는 바뀌지 않았어요. 같은 버튼을 한 번 더 누르고 백업을 둘 다른 폴더를 골라 주세요.',
    en: 'The backup could not be saved in this folder. Your saved data did not change. Please press the same button once more and choose another folder for your backups.',
  },
  /** I773: saveFile of the app threw. */
  fileUnsaved: {
    ko: '백업 파일을 저장하지 못해서 아무것도 바꾸지 않았어요. 백업 버튼을 다시 누르고 파일을 저장해 주세요.',
    en: 'The backup file could not be saved, so nothing was changed. Please press the backup button again and save the file.',
  },
  noFolderChosen: {
    ko: '폴더를 고르지 않아서 아무것도 바꾸지 않았어요. 같은 버튼을 다시 누르고 백업을 둘 폴더를 골라 주세요.',
    en: 'No folder was chosen, so nothing was changed. Please press the same button again and choose the folder for your backups.',
  },
  notShared: {
    ko: '백업 파일을 어디에도 보내지 않아서 백업을 준비하지 못했어요. 백업 버튼을 다시 눌러 주세요.',
    en: 'The backup file was not sent anywhere, so the backup is not ready. Please press the backup button again.',
  },
  // 'backup-ready': what to do with the code
  writeDown: {
    ko: '백업 파일을 저장하고, 복구 코드는 파일과 다른 곳에 적어 두세요. 되찾으려면 파일과 코드가 둘 다 있어야 해요.',
    en: 'Save the backup file, and write the recovery code down somewhere else than the file. You need both to get your data back.',
  },
  writeDownNoFile: {
    ko: '복구 코드를 적어 두세요. 이 기기에 데이터가 생기면 백업 파일을 만들라고 알려 드려요.',
    en: 'Write the recovery code down. Once there is data on this device, you will be asked to make a backup file.',
  },
  writeDownWindow: {
    ko: '고른 폴더에 이 기기의 백업 파일을 두고 저절로 고쳐 써요. 다른 곳과 동기화되는 폴더면 이 기기를 잃어도 남아요. 복구 코드는 폴더와 다른 곳에 적어 두세요. 되찾으려면 그 폴더와 코드가 둘 다 있어야 해요.',
    en: 'This device keeps a backup file of its own in the folder you chose and updates it by itself. If the folder is synced elsewhere, it stays even if you lose this device. Write the recovery code down somewhere else than the folder; you need both to get your data back.',
  },
  writeDownStore: {
    ko: '잠근 백업을 앱의 저장소에 저절로 올려요. 복구 코드를 적어 두고, 다른 사이트에는 넣지 마세요. 이 코드만으로 데이터와 서명 열쇠를 다 쓸 수 있어요.',
    en: 'The sealed backup goes to the app\'s store by itself. Write the recovery code down, and never enter it on another site: this code alone is enough to use your data and your signing keys.',
  },
  /** The code once more, at a press of the backup button after it was confirmed. */
  codeShown: {
    ko: '이 계정의 복구 코드예요. 바뀌지 않았어요. 적어 둔 것과 같은지 보고, 잃어버렸으면 다시 적어 백업과 다른 곳에 두세요.',
    en: 'This is the recovery code of this account. It has not changed. Check that it is the one you wrote down; if you lost that, write it down again and keep it somewhere else than the backup.',
  },
  readyByHand: {
    ko: '확인했어요. 이제 요청을 보낼 수 있고, 데이터가 바뀌면 백업 파일을 새로 만들라고 알려 드려요.',
    en: 'That is right. You can send requests now, and you will be asked for a new backup file when your data changes.',
  },
  readyNoFile: {
    ko: '확인했어요. 이 기기에 데이터가 생기면 백업 파일을 만들라고 알려 드리니, 그때 바로 만들어 주세요.',
    en: 'That is right. Once there is data on this device you will be asked for a backup file; please make it right then.',
  },
  // 'backup-code-wrong', and the question before it (codeQuestion)
  codeQuestion: {
    ko: '적어 둔 복구 코드의 {nth} 묶음 네 글자를 넣어 주세요.',
    en: 'Please enter the four characters of the {nth} group of the recovery code you wrote down.',
  },
  labelTyped: {
    ko: '그건 파일 이름의 글자예요. 코드의 {nth} 묶음을 넣어 주세요.',
    en: 'Those are the characters in the file name. Please enter the {nth} group of the code.',
  },
  codeAgain: {
    ko: '세 번 모두 달라서 코드를 다시 보여 드려요. 보면서 그대로 적어 두세요.',
    en: 'It was different three times, so here is the code once more. Please write it down as it is shown.',
  },
  /** I208: 'storage-full' and 'storage-unavailable' in onBackup: stored, but not in the second place that a power cut leaves alone. */
  copyFull: {
    ko: '저장은 됐지만 이 기기의 저장 공간이 모자라요. 지금 전원이 갑자기 꺼지면 마지막 변경을 잃을 수 있어요. 이 사이트의 데이터는 지우지 말고, 다른 파일을 지워 공간을 비워 주세요.',
    en: 'It is saved, but this device is short of space: if the power goes now, the last change can be lost. Please do not clear this site\'s data; free some space elsewhere.',
  },
  copyFailed: {
    ko: '저장은 됐지만, 지금 전원이 갑자기 꺼지면 마지막 변경을 잃을 수 있어요. 하던 일을 마치고 이 페이지를 새로 고쳐 주세요.',
    en: 'It is saved, but if the power goes now, the last change can be lost. Please finish what you are doing and reload this page.',
  },
  /** 'changed-elsewhere': another device restored this account's backup and writes it now (I164). */
  otherDevice: {
    ko: '다른 기기에서 이어 쓰고 있어서 이 기기에서는 보내지 않아요. 이 기기에서 쓰려면 백업 버튼을 눌러 그 데이터를 가져오세요. 두 기기의 데이터가 서로 다르면 어느 쪽으로 계속할지 물어봐요.',
    en: 'Another device goes on with this data, so nothing is sent from this one. To use this device, press the backup button and bring that data here. If the data of the two differs, you are asked which one goes on.',
  },
  /** 'backup-first', 'backup-missing': nothing is in the store although this device had put its backup there. Another device can have gone on with it: nobody can say. */
  storeLost: {
    ko: '저장소에 이 기기의 백업이 없어서 이 기기에서는 보내지 않아요. 그동안 다른 기기에서 이어 썼다면 그 기기를 쓰고, 아니라면 백업 버튼을 눌러 다시 준비하세요.',
    en: 'There is no backup of this device in the app\'s store, so nothing is sent from this device. If you have gone on on another device meanwhile, use that one; if not, press the backup button to set it up again.',
  },
  /** The first press of a button that would let this device go on beside the other one (continueWithout(), another place for its backups). */
  apart: {
    ko: '다른 기기에서 이 데이터로 이어 쓰고 있어요. 두 기기에서 함께 쓰면 데이터가 서로 갈라져서 다시 합칠 수 없으니 한 기기만 쓰세요. 그래도 이 기기에서 쓰려면 같은 버튼을 한 번 더 눌러 주세요.',
    en: 'Another device goes on with this data. If you use both, their data grows apart and cannot be put together again, so please use only one. To use this device all the same, press the same button once more.',
  },
  otherLost: {
    ko: '다른 기기에서 이어 썼는데 그 기기의 백업이 백업을 두는 곳에 없어서 가져오지 못했어요. 그 기기에서 백업 파일을 만들어 여기서 복구해 주세요. 그 기기를 더 쓸 수 없으면, 백업 버튼을 한 번 더 눌러 이 기기의 예전 데이터로 이어 가세요.',
    en: 'Another device went on with this data, and its backup is not where the backups go, so it could not be brought here. Please make a backup file on that device and restore it here. If you cannot use that device any more, press the backup button once more to go on with the older data of this one.',
  },
  /** 'backup-older', from the store: the device that wrote it moved its backups to a file (or stopped them) and goes on. */
  leftBehind: {
    ko: '여기 있는 백업은 예전 것이에요. 그것을 만든 기기가 그 뒤로는 여기에 백업하지 않아요. 그 기기의 다른 백업 파일이 있으면 그 파일로 복구해 주세요. 없으면 같은 버튼을 한 번 더 눌러 예전 백업을 가져오세요.',
    en: 'The backup there is an old one: the device that made it does not back up there any more. If you have another backup file of that device, please restore that file. If not, press the same button once more to bring the old one here.',
  },
  /** 'backup-gap' (I293): a file of this account in the folder cannot be read, and only a person knows whether another device was used. */
  unreadBeside: {
    ko: '백업 폴더에 지금 읽을 수 없는 백업 파일이 있어서 멈췄고, 아무것도 보내지 않았어요. 폴더가 아직 동기화되는 중이거나, 이 앱의 새 판이 만든 파일일 수 있어요. 다른 기기의 더 새로운 백업일 수도 있으니, 다른 기기에서도 썼다면 동기화가 끝난 뒤에 이 페이지를 새로 고치고 다시 눌러 주세요. 아니라면 지금 다시 눌러 그 파일 없이 계속하세요.',
    en: 'There is a backup file in the backup folder that cannot be read now, so this was stopped and nothing was sent. The folder may still be syncing, or a newer version of this app made the file. It can be a newer backup of another device: if you used another device as well, wait until the folder is synced, reload this page and press again. If not, press again now to go on without that file.',
  },
  /** 'backup-unreadable' and 'backup-not-found', from the folder. */
  folderUnread: {
    ko: '이 폴더의 백업 파일을 읽을 수 없어서 아무것도 바꾸지 않았어요. 폴더가 다 동기화됐는지 확인한 뒤 다시 해 주세요. 다른 백업 파일이 있으면 그 파일로 복구해 주세요.',
    en: 'The backup file in this folder cannot be read, so nothing was changed. Please check that the folder is fully synced and try again. If you have another backup file, restore that one.',
  },
  notInFolder: {
    ko: '고른 폴더에 이 복구 코드의 백업이 없어요. 코드를 확인하고, 다시 눌러 백업이 든 폴더를 골라 주세요. 파일 이름의 네 글자가 같으면 같은 코드의 백업이에요.',
    en: 'There is no backup for this recovery code in the folder you chose. Please check the code, press again and choose the folder your backups are in. Files with the same four characters in their names belong to one code.',
  },
  /** forgetBackup() on a device that was taken over from. */
  notYours: {
    ko: '저장소의 백업은 이어 쓰고 있는 다른 기기의 것이라 지우지 않았어요. 그 기기에서 지워 주세요.',
    en: 'The backup in the app\'s store belongs to the other device that goes on with this data, so it was not deleted. Please delete it on that device.',
  },
  /** 'backup-store-unreachable' twice, 'backup-unreadable', 'backup-not-found', 'auto-backup-off' */
  restoreUnreachable: {
    ko: '저장소에 닿지 못해서 아무것도 바꾸지 않았어요. 인터넷 연결을 확인하고 다시 해 주세요.',
    en: 'The app\'s backup store could not be reached, so nothing was changed. Please check your connection and try again.',
  },
  notForgotten: {
    ko: '저장소에 닿지 못해서 올려 둔 백업을 지우지 못했어요. 잠시 뒤 다시 해 주세요.',
    en: 'The app\'s backup store could not be reached, so your backup there was not deleted. Please try again in a moment.',
  },
  // I234 (join({ version })): 'app-outdated' twice, 'previous-call-open', 'app-bug'
  pageOld: {
    ko: '이 페이지는 이 앱의 예전 판이에요. 이 기기의 데이터는 이미 새 판에 맞게 바뀌었어요. 그래서 보내지도 바꾸지도 않았어요. 이 페이지를 새로 고쳐 주세요.',
    en: 'This page is an older version of this app, and the data on this device already belongs to the newer one. So nothing was sent and nothing changed. Please reload this page.',
  },
  /** I359: 'backup-unreadable', of a file picked by hand: not that it is damaged. */
  fileUnread: {
    ko: '이 파일을 끝까지 읽지 못해서 아무것도 바꾸지 않았어요. 파일이 깨졌다는 뜻은 아니니 지우지 말고, 다시 골라 보세요. 파일이 아주 크면 메모리가 넉넉한 컴퓨터나 다른 브라우저에서 해 주세요.',
    en: 'This file could not be read to its end, so nothing was changed. That does not mean it is damaged, so please keep it and pick it once more. If it is very big, use a computer with more memory or another browser.',
  },
  /** I331. */
  olderFile: {
    ko: '이 백업은 이 앱의 예전 판에서 만든 것이라 지금 판은 읽을 수 없어요. 파일은 깨지지 않았고, 아무것도 바꾸지 않았어요. 지금 판에서 만든 백업이 있으면 그것으로 복구하고, 없으면 이 백업을 지우지 말고 앱 운영자에게 알려 주세요.',
    en: 'This backup was made by an older version of this app, and the version you have now cannot read it. It is not damaged, and nothing changed. If you have a backup made by this version, restore that one; if not, keep this one and tell the app\'s team.',
  },
  newerFile: {
    ko: '이 백업은 이 앱의 새 판에서 만들었어요. 이 페이지는 예전 판이라 열지 못했고, 아무것도 바꾸지 않았어요. 이 페이지를 새로 고친 뒤 같은 백업으로 다시 복구해 주세요.',
    en: 'This backup was made by a newer version of this app. This page is an older one and could not open it, and nothing changed. Please reload this page, then restore the same backup again.',
  },
  versionWaits: {
    ko: '앱이 새 판으로 바뀌었는데, 앞서 누른 요청을 아직 확인하고 있어요. 확인이 끝나면(길어도 {min}분쯤, {at}까지) 이 페이지를 새로 고쳐 주세요. 데이터는 그대로예요.',
    en: 'This app has a new version, but a request you made before is still being checked. Once that is done (about {min} minutes at most, until {at}), please reload this page. Your data is as it was.',
  },
  /** I554: nothing of that request was handed over yet: it stands at the proof server or at the wallet of a page that is open, so there is no time to promise. */
  versionHeld: {
    ko: '앱이 새 판으로 바뀌었는데, 앞서 누른 요청이 이 페이지나 다른 탭에서 아직 진행되고 있어요. 그 요청은 아직 보내지 않았어요. 그쪽에서 끝나기를 기다리거나 취소한 뒤, 또는 그 탭을 닫은 뒤에 이 페이지를 새로 고쳐 주세요. 데이터는 그대로예요.',
    en: 'This app has a new version, but a request you made before is still under way in this page or in another tab. That request has not been sent yet. Please wait for it to end there, or cancel it there or close that tab, and then reload this page. Your data is as it was.',
  },
  // ... and the request does not end by itself (I244): beside the same "OK" as its own row has. I865: after that "OK" nothing speaks of the request any more, so it is said here that it went in
  versionPerson: {
    ko: '앱이 새 판으로 바뀌었는데, 앞서 누른 요청 하나를 이 기기가 스스로 끝낼 수 없어서 아직 열지 못했어요. 그 요청은 이미 체인에 반영됐으니 다시 하지 마세요. "확인"을 누르면 이 기기의 데이터로 계속해요. 그다음 이 페이지를 새로 고쳐 주세요. 데이터는 그대로이고, 그 요청의 데이터도 따로 남겨 둬요.',
    en: 'This app has a new version, but it could not be opened yet: this device cannot finish a request you made before by itself. That request already got onto the chain, so please do not make it again. Press "OK" to go on with the data of this device, then reload this page. Your data is as it was, and what that request made is kept aside too.',
  },
  versionPersonPart: {
    ko: '앱이 새 판으로 바뀌었는데, 앞서 누른 요청 하나를 이 기기가 스스로 끝낼 수 없어서 아직 열지 못했어요. 그 요청은 체인에 반영됐거나 일부만 반영됐을 수 있으니, 다시 하기 전에 무엇이 됐는지 먼저 봐 주세요. "확인"을 누르면 이 기기의 데이터로 계속해요. 그다음 이 페이지를 새로 고쳐 주세요. 데이터는 그대로이고, 그 요청의 데이터도 따로 남겨 둬요.',
    en: 'This app has a new version, but it could not be opened yet: this device cannot finish a request you made before by itself. That request may have reached the chain, in whole or in part, so please look at what was done before you make it again. Press "OK" to go on with the data of this device, then reload this page. Your data is as it was, and what that request made is kept aside too.',
  },
  migrateFailed: {
    ko: '저장된 데이터를 앱의 새 판에 맞게 바꾸지 못했어요. 데이터는 그대로 있어요. 이 기기의 데이터를 지우지 말고 앱 운영자에게 알려 주세요.',
    en: 'The stored data could not be changed to fit the new version of this app. The data is as it was. Please do not clear this device\'s data, and tell the app\'s team.',
  },
  storeDamaged: {
    ko: '저장소에서 받은 백업이 손상됐거나 이 앱의 것이 아니라서 아무것도 바꾸지 않았어요. 백업 파일이 있으면 그 파일로 복구하고, 없으면 앱 운영자에게 알려 주세요.',
    en: 'The backup in the app\'s store is damaged or not one of this app, so nothing was changed. If you have a backup file, restore that one; if not, please tell the app\'s team.',
  },
  nothingStored: {
    ko: '올려 둔 백업이 없어서 지운 것도 없어요. 이 기기의 데이터는 그대로예요.',
    en: 'There was no backup in the app\'s store, so nothing was deleted. The data on this device is unchanged.',
  },
  storeOff: {
    ko: '자동 백업을 껐어요. 올려 둔 백업은 그대로 남아 있지만 더는 새로 저장하지 않으니, 다시 켜려면 백업 버튼을 눌러 주세요.',
    en: 'Automatic backup is off. The backup in the app\'s store stays but is no longer updated; press the backup button to switch it on again.',
  },
  /** 'app-config' of startCallGuard(): for the developer, on the day the option is missing. */
  backupNoScreen: {
    ko: "backup: 'first'에는 onBackupNeeded가 필요해요. 예전처럼 쓰려면 backup: 'remind'를 적으세요.",
    en: "backup: 'first' needs onBackupNeeded. To keep the old way, write backup: 'remind'.",
  },
} satisfies Record<string, Record<Lang, string>>;
/** What else is worth knowing about a backup or a restore that worked, added to its sentence (no second recommendation). */
export const NOTE = {
  /** I640: a press that sent nothing of its own, for a request pressed before with other input. */
  firstInput: {
    ko: '앞서 누른 요청은 그때 넣은 값 그대로예요. 이번에 값을 바꿨다면 바꾼 값은 보내지 않았어요.',
    en: 'The request you pressed before has the values you gave it then. If you changed a value this time, the changed one was not sent.',
  },
  /** I354: joinAsNew() that stored the first state and then failed. */
  newKept: {
    ko: '처음 쓰는 데이터는 이 기기에 저장했으니, 다음에는 그 데이터로 이어서 해요. 전에 참여한 적이 있으면 지금도 백업으로 복구할 수 있어요.',
    en: 'The data you begin with is saved on this device, and it goes on with that next time. If you have taken part before, you can still restore your backup.',
  },
  /** onBackup, a file made by hand that is behind (S3). */
  changedSince: {
    ko: '그 파일 뒤로 {n}번 바뀌었어요.',
    en: 'Changes since that file: {n}.',
  },
  /** onBackup, while nothing or not everything is in a file: the browser did not promise to keep this site's data. */
  mayBeCleared: {
    ko: '이 브라우저는 공간이 모자라거나 오래 안 쓰면 저장된 데이터를 스스로 지울 수 있어요.',
    en: 'This browser may clear the saved data by itself when space runs low or the site is not used for a while.',
  },
  /** restoreBackup(): the file was made without some values of its device (I144). */
  notAllThere: {
    ko: '이 파일을 만들 때 담지 못한 데이터가 있어요. 만든 기기가 아직 있으면 거기서 백업을 다시 만들어 주세요.',
    en: 'Some data could not be put into this file when it was made; if you still have the device that made it, make a new backup there.',
  },
  /** makeBackup(): a request that landed and nobody was told (I50, I35) is in the file: another device will not know to say so. */
  untold: {
    ko: '앞서 보낸 요청이 이미 반영됐고, 그 내용도 파일에 들어 있어요.',
    en: 'A request you made before has already gone through, and the file holds it.',
  },
  /** restoreBackup(): the same, on the device that now holds it: its call guard has never seen that request, so it would send it again. */
  untoldThere: {
    ko: '백업을 만들 때 이미 반영된 요청이 있었어요. 같은 요청을 다시 하면 한 번 더 들어가니, 지금 값을 먼저 확인해 주세요.',
    en: 'A request had already gone through when the backup was made. Making the same request again would do it once more, so please check what you have now first.',
  },
  /** restoreBackup(): a part of the file could not be brought in (the sentence before says which); the rest was. */
  restRestored: {
    ko: '백업 파일의 나머지 데이터 가운데 이 기기에 없던 것은 복구했어요.',
    en: 'Of the rest of the backup file, what this device did not have is restored.',
  },
  /** restoreBackup(): 'restored', from a backup that need not hold everything its device did (I273). {when}: when it was made. */
  madeAt: {
    ko: '이 데이터는 {when}에 만든 백업에서 온 것이라, 그 뒤에 한 요청은 들어 있지 않을 수 있어요.',
    en: 'This data comes from a backup made on {when}; requests made after that may be missing from it.',
  },
  /** restoreBackup(): a call that was open when the file was made is carried and not settled yet. */
  underWay: {
    ko: '보내던 요청이 있었고, 그 결과는 이 기기가 이어서 확인해요. 체인에 아직 없으면 어떻게 할지 알려 드려요.',
    en: 'A request was under way, and this device goes on checking it. If it is not on the chain yet, you will be told what to do.',
  },
  /** restoreBackup() on a device that made files with a code of its own: that code stays. */
  ownCode: {
    ko: '이 지갑 계정으로 이 기기가 만드는 백업 파일은 앞으로도 이 기기에서 전에 나온 복구 코드를 쓰고, 방금 넣은 코드는 방금 쓴 파일에 계속 필요해요.',
    en: 'Backup files made on this device for this wallet account keep using the recovery code this device showed before; the code you just entered is still needed for the file you just used.',
  },
  /** 'contract-refused', and the person had ended a request that landed (I244). */
  closedData: {
    ko: '이 기기에는 전에 "확인"으로 끝낸 요청의 데이터가 따로 남아 있어요. 그 데이터로 바꿔 다시 해 보려면 "확인"을 누르고 다시 눌러 주세요. 지금 데이터가 맞으면 "확인"을 누르지 마세요. 지금 데이터도 남겨 둬요.',
    en: 'This device still has the data of a request you ended with "OK" before. To try with that data instead, press "OK" and then make the request again. If the data you have now is right, do not press "OK". It is kept too.',
  },
  /** I245: what "OK" does beside keyGone, recordGone, networkReset and asideBack. */
  aside: {
    ko: '이 앱의 다른 탭을 닫고 "확인"을 누르면 예전 데이터는 그대로 두고 새로 시작해요. 그다음 백업으로 복구해 주세요.',
    en: 'Close the other tabs of this app and press "OK": the old data stays where it is, and the app starts afresh. Then please restore your backup.',
  },
  /** Beside recordGone: the private data itself may be whole, and a file kept by hand can be older than it. */
  asideOld: { ko: '받아 둔 백업 파일이 오래됐으면 그 뒤의 변경은 돌아오지 않아요.', en: 'If the backup file you kept is an old one, changes made after it do not come back.' },
  asideReset: {
    ko: '이 앱의 다른 탭을 닫고 "확인"을 누르면 예전 데이터는 그대로 두고 새로 시작해요. 네트워크가 바뀐다는 말을 못 들었으면 누르지 말고 나중에 다시 열어 보세요.',
    en: 'Close the other tabs of this app and press "OK": the old data stays where it is, and the app starts afresh. If you were not told of a new network, do not press it and open this page again later.',
  },
  /** Beside olderStore (I331). */
  asideOlder: {
    ko: '그 데이터가 필요하면 누르지 말고 앱 운영자에게 알려 주세요. 없어도 되면 이 앱의 다른 탭을 닫고 "확인"을 누르세요. 예전 데이터는 그대로 두고 새로 시작해요.',
    en: 'If you need that data, do not press anything and tell the app\'s team. If you can do without it, close the other tabs of this app and press "OK": the old data stays where it is, and the app starts afresh.',
  },
  asideBack: {
    ko: '이 앱의 다른 탭을 닫고 "확인"을 누르면 그 데이터로 돌아가요. 지우는 것은 없어요.',
    en: 'Close the other tabs of this app and press "OK" to go back to it. Nothing is removed.',
  },
  /** Stores the app put together itself: nothing here could begin beside them. */
  asideTeam: { ko: '이 기기의 데이터를 지우지 말고 앱 운영자에게 알려 주세요.', en: 'Please do not clear this device\'s data, and tell the app\'s team.' },
  /** I248: after 'notWritten': a place that stays away must not hold a person for ever. */
  otherWay: { ko: '계속 이러면 백업 버튼을 눌러 다른 방법을 골라 주세요.', en: 'If this goes on, press the backup button and choose another way.' },
  /** I367: it did not go from here, but its envelope may be in the backup, and another device that was opened from it sends that same request on. */
  mayBeSent: {
    ko: '다만 백업에는 이 요청이 담겼을 수 있어요. 그사이 백업을 다른 기기에서 열었다면, 거기서 됐는지 먼저 봐 주세요.',
    en: 'The backup may hold this request all the same: if you opened the backup on another device meanwhile, look there first whether it was done.',
  },
  /** A6: the very first 'backup-first' of a device that holds nothing of a backup: someone with data on another device brings it, and makes no second beginning. */
  usedElsewhere: {
    ko: '다른 기기에서 이 앱을 썼다면 새로 만들지 말고, 그 기기의 복구 코드로 먼저 복구해 주세요.',
    en: 'If you used this app on another device, do not start over here: first restore with that device\'s recovery code.',
  },
  /** After "please try again" where nobody can tell why it failed (I240): who to turn to, and the name of the error. */
  tellIfAgain: {
    ko: '또 같으면 앱 운영자에게 알려 주세요. (오류: {name})',
    en: 'If it says the same, please tell the app\'s team. (error: {name})',
  },
  /** restoreBackup(): the device has another signing key for the contract, which was not replaced. */
  /** I384: two devices that did not know of one another (a folder that a sync program carries, a file by hand) each made a request, and the data after it is the same. */
  sideBySide: {
    ko: '이 기기와 다른 기기가 서로 모르는 채 따로 이어 갔는데 데이터는 같아요. 두 기기에서 같은 요청을 했다면 두 번 들어간 것이니 확인해 주세요.',
    en: 'This device and the other one went on side by side, unknown to one another, and came to the same data. If you made the same request on both, it went through twice, so please check what you have now.',
  },
  otherKey: {
    ko: '계약 관리용 서명 열쇠는 이 기기에 다른 것이 있어서 바꾸지 않았으니 백업 파일을 버리지 마세요.',
    en: 'A contract signing key was left as it is because this device has another one, so do not throw the backup file away.',
  },
} satisfies Record<string, Record<Lang, string>>;

// ACCEPTANCE-RC3 (F9 and the missing advice): what an error says about itself, by the class name (its own or a cause's), so that any copy of the vault
// counts. These are this package's and the browser's; the ones of the Midnight packages are in start/sdk-errors.ts (I240). Never by its message, except
// what has no name of its own: a failed connection in a browser (TypeError 'Failed to fetch' / 'Load failed'), a part of the page that is gone, the
// ledger's own words for bytes of another version.
const BY_NAME: Record<string, AdviceCode> = {
  VaultNetworkError: 'store-other-network',
  VaultStateMissingError: 'state-missing',
  VaultStateMismatchError: 'state-mismatch', VaultRaceError: 'changed-elsewhere', VaultOfflineError: 'network-down',
  VaultConfigError: 'app-config', PrivateStateIdMissingError: 'app-config', VaultSigningKeysOffError: 'signing-keys-off', VaultSecretError: 'storage-unavailable',
  ExportOfflineError: 'network-down', ImportOfflineError: 'network-down',
  NoAnswerError: 'network-down', TimeoutError: 'network-down',
  TurnCancelledError: 'cancelled', // I171: a key change that was cancelled while it waited for the wallet
  OnceConfigError: 'app-bug', StepElsewhereError: 'app-bug', PatchStateError: 'app-bug', BatchError: 'app-bug', VaultUnreadOverwriteError: 'app-bug', JournalValueError: 'app-config',
  QuotaExceededError: 'storage-full', SecurityError: 'storage-unavailable', UnknownError: 'storage-unavailable',
};
/** They only say that a read or a write failed: a cause that says why wins (I240). */
const WEAK = new Set(['VaultOfflineError', 'ExportOfflineError', 'ImportOfflineError', 'PrivateStateStorageError']);
// (Proof Server request failed: the words midnight-js 6 has for it; the ledger's wasm passes them on as text, without the fetch error behind them)
const NO_CONNECTION = /proof server request failed|fetch failed|failed to fetch|load failed|networkerror|network request failed|socket hang up|ECONNREFUSED|ECONNRESET|ENOTFOUND|ETIMEDOUT|EAI_AGAIN/i;
/** A part of the page that its server does not have any more (Chrome, Firefox, Safari, webpack): before the words above, which one of them holds too. */
const PAGE_GONE = /dynamically imported module|importing a module script failed|loading (css )?chunk\b.*\bfailed/i;
/** The ledger's words for bytes of another version. */
const OTHER_BYTES = /\bexpected header tag\b|\bunsupported (ledger|transaction|protocol) version\b/i;
/** I240: what is known of an error, from the outside in. 'again': it passes by itself. undefined: nobody can tell. */
/** A VaultNetworkError with one name on both sides: no wallet can be switched back to a network that was made anew (I245). NetworkChangedError (I330): seen while the request was made. */
const sameName = (e: any): boolean => typeof e.storedNetwork?.networkId === 'string' && e.storedNetwork.networkId === e.currentNetwork?.networkId;
export function whyOf(err: unknown): Why | 'again' | undefined {
  let weak: Why | undefined; if (causesOf(err).some((x: any) => x?.silent === true)) return { code: 'storage-unavailable', say: 'storeFailed' }; // I432: a database that did not answer, whatever wraps it: not a window that keeps nothing
  for (const x of causesOf(err) as ({ name?: unknown; message?: unknown; code?: unknown; type?: unknown } | null | undefined)[]) { // (I251)
    if (!x || typeof x !== 'object') continue;
    const words = typeof x.message === 'string' ? x.message : '';
    if ((x.name === 'VaultNetworkError' && sameName(x)) || x.name === 'NetworkChangedError') return { code: 'store-other-network', say: 'networkMoved' };
    if (x.name === 'VaultOlderError') return { code: 'unreadable', say: 'olderStore' }; // I331
    if (x.name === 'VaultOutdatedError') return { code: 'app-outdated', say: 'pageOld' }; // I234: not the network is newer, but what wrote this store
    if (typeof x.name === 'string' && Object.hasOwn(BY_NAME, x.name)) { const code = BY_NAME[x.name]; if (!WEAK.has(x.name)) return { code }; weak ??= { code }; continue; }
    if (/\bfailed assert\b/i.test(words)) return { code: 'contract-refused' }; // compact-runtime's words for an assert of the circuit; before the words below, which the contract's own text may hold
    const sdk = meansOf(x); // (by code, class name, tag, or the name inside the ledger's words)
    if (sdk === 'again') return 'again';
    if (sdk !== undefined && sdk !== 'unsure' && sdk !== 'after') { const why: Why = typeof sdk === 'string' ? { code: sdk } : { code: sdk[0], say: sdk[1] }; if (!WEAK.has(String(x.name))) return why; weak ??= why; continue; }
    if (x.type === 'DAppConnectorAPIError' && x.code === 'Disconnected') return { code: 'wallet-locked' };
    if ([x.name, (x as any)._tag, x.code].some((n) => typeof n === 'string' && /\bInsufficientFunds(Error)?$/.test(n)) || /\binsufficient (funds|dust|balance)\b/i.test(words)) return { code: 'not-enough-funds' }; // the wallet SDK's tag, a connector's words
    if (x.name === 'ChunkLoadError' || PAGE_GONE.test(words)) return { code: 'app-config', say: 'filesGone' };
    if (OTHER_BYTES.test(words)) return { code: 'app-outdated' };
    if (NO_CONNECTION.test(words)) return weak ?? { code: 'network-down' };
  }
  return weak;
}
/** The code for an error's own kind, or undefined when neither it nor its causes say. */
export function codeOfCause(err: unknown): AdviceCode | undefined { const why = whyOf(err); return why === 'again' ? undefined : why?.code; }
/** Texts that speak of "this request": not for a join, a start or a backup that failed. */
const PRESS_ONLY = new Set<keyof typeof SAY>(['indexerDown', 'proverRefused', 'proverBusy']);
const named = (text: string, e: unknown): string => { const n = nameOfError(e); return n === undefined ? text.replace(/ ?\([^()]*\{name\}\)/, '') : text.replaceAll('{name}', n); };
/** I630: the chain, or a server of the app, cannot be reached: it passes by itself. Not a wallet that is still catching up. */
const reached = (why: Why | 'again' | undefined): boolean => typeof why === 'object' && why.code === 'network-down' && why.say !== 'walletSyncs';
/** I675: a server that answers "not you" does not come back by itself. Once may be a passing trouble: the third join in a row says so. */
export const turnedAway = (err: unknown): boolean => causesOf(err).some((x: any) => { const n = x?.status ?? x?.statusCode; return n === 401 || n === 403; });
/** I630: join() that could not reach the network: nothing for a person to do, the app calls join() again. */
export const adviceForJoin = (err: unknown, c: AdviceContext): Advice => (reached(whyOf(err)) ? saying(auto('network-down', c), 'joinWaits', c) : adviceForFailure(err, 'join-failed', c.lang));
/** What failed and is no request (start, join, a backup): its own recommendation, or `otherwise` with who to turn to if it happens again. */
export function adviceForFailure(err: unknown, otherwise: AdviceCode, lang: Lang): Advice {
  const why = whyOf(err); if (why === undefined || why === 'again') return { kind: 'show', code: otherwise, text: why === 'again' || !['join-failed', 'start-failed', 'backup-failed', 'restore-unfinished'].includes(otherwise) ? textOf(otherwise, lang) : `${textOf(otherwise, lang)} ${named(NOTE.tellIfAgain[lang], err)}` };
  if (reached(why)) return { kind: 'show', code: 'network-down', text: SAY.downNow[lang] };
  const code = why.code === 'app-bug' ? 'app-config' : why.code; return { kind: 'show', code, text: why.say && !PRESS_ONLY.has(why.say) ? SAY[why.say][lang] : textOf(code, lang) };
}
/** A settle that threw (SettleResult.fault): waiting for the chain will not end these; the others stay 'offline'. */
const STAYS = new Set<AdviceCode>(['store-other-network', 'device-secret-changed', 'state-missing', 'state-mismatch', 'app-config', 'signing-keys-off', 'storage-full', 'app-outdated', 'unreadable']);

export const textOf = (code: AdviceCode, lang: Lang) => T[code][lang];
export const ADVICE_CODES = Object.keys(T) as AdviceCode[];

/** minutes: how long an open call can last at most (its TTL and the margin after it); the {min} of a text where no open request says it itself (I462). Default 12 (600 s + 120 s). */
export interface AdviceContext { lang: Lang; scope: string; recover: () => Promise<unknown>; minutes?: number; /** ./node: the sentences about the backup that name a button, for who has none (by their key in SAY, or the code). */ program?: Program }
/** passes: here it is seen to by itself, so nothing has to come first. */
export type Program = Partial<Record<string, Record<Lang, string> & { passes?: true }>>;
/** I297, by the code; and by the sentence where it is not the code's own (undefined: it passes by itself, or by the next call). */
const FIRST: Partial<Record<AdviceCode, First>> = {
  'backup-first': 'backup', 'backup-gap': 'person', cancelled: 'person', 'authority-refused': 'person', 'storage-full': 'space',
  'wallet-refused': 'wallet', 'wallet-locked': 'wallet', 'wallet-disconnected': 'wallet', 'wallet-permission': 'wallet', 'not-enough-funds': 'wallet',
};
const FIRST_OF: Partial<Record<keyof typeof SAY, First | undefined>> = {
  notWritten: undefined, otherDevice: 'takeOver', apart: 'takeOver', otherLost: 'takeOver', accountChanged: 'wallet', walletOtherNetwork: 'wallet', walletNetwork: 'wallet',
};
const firstOf = (code: AdviceCode, what?: keyof typeof SAY): { first?: First } => { const first = what !== undefined && Object.hasOwn(FIRST_OF, what) ? FIRST_OF[what] : FIRST[code]; return first === undefined ? {} : { first }; };
const show = (code: AdviceCode, c: AdviceContext): Advice => ({ kind: 'show', code, text: textOf(code, c.lang), ...firstOf(code) });
const auto = (code: AdviceCode, c: AdviceContext): Advice => ({ kind: 'auto', code, text: textOf(code, c.lang), run: c.recover });
/** The same advice with a sentence of its own (SAY). */
const saying = ({ first: _, ...a }: Advice, what: keyof typeof SAY, c: AdviceContext): Advice => ({ ...a, text: SAY[what][c.lang], ...firstOf(a.code, what) }) as Advice;
/** I54: a request that has handed nothing over yet (GuardEvent 'stalled'): what to do while it waits for that stage. */
export const adviceForStall = (stage: CallStage, c: AdviceContext, failed = false): Advice => {
  const a = show('not-sent-yet', c);
  return failed ? saying(a, 'cancelAgain', c) : stage === 'turn' ? saying(a, 'walletTurn', c) : stage === 'passed' ? saying(a, 'walletPassed', c) : stage === 'wallet' ? saying(a, 'walletWaiting', c) : a;
};
/** {min} and {at}: how long at most, and until when by this device's clock (an app may give its transactions an hour, and nobody counts 62 minutes). */
export const inMinutes = (text: string, minutes: number, now = new Date()): string => { const d = new Date(now.getTime() + minutes * 60_000); return text.replaceAll('{min}', String(minutes)).replaceAll('{at}', `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`); };
/** Until when an open request can still land (I174), in minutes, by the chain's clock (I303); undefined: its entry does not say, or the chain was not heard. */
export const minutesOf = (s: Pick<SettleResult, 'settlesAfter' | 'chainTime'>): number | undefined => { const left = Date.parse(s.settlesAfter ?? '') - Date.parse(s.chainTime ?? ''); return Number.isFinite(left) ? Math.max(1, Math.ceil(left / 60_000)) : undefined; };
/** A result of makeBackup(), restoreBackup() or onBackup: the code's sentence, or one of its own, then any notes. */
export const backupAdvice = (code: AdviceCode, c: AdviceContext, what?: keyof typeof SAY, notes: (keyof typeof NOTE)[] = [], num: { n?: number; nth?: number; when?: string; min?: number } = {}): Advice => {
  const own = code === 'previous-call-open' ? auto(code, c) : show(code, c), p = c.program?.[what ?? code], { first, ...a } = what ? saying(own, what, c) : own;
  return { ...a, ...(first && !p?.passes ? { first } : {}), text: inMinutes([p?.[c.lang] ?? a.text, ...notes.map((n) => (c.program?.[n] ?? NOTE[n])[c.lang])].join(' '), num.min ?? c.minutes ?? 12).replaceAll('{nth}', NTH[c.lang][(num.nth ?? 1) - 1]).replaceAll('{n}', String(num.n ?? 0)).replaceAll('{when}', num.when === undefined ? '' : `${dayAndTime(new Date(num.when), c.lang)}${/:\d\dZ$/.test(num.when) ? OR_LATER[c.lang] : ''}`) };
};
/** I720: a backup of which only the chain says when: a block is never younger than what was made after it. A time of the chain has no fraction of a second (start/backup.ts madeAt). */
const OR_LATER: Record<Lang, string> = { ko: '이나 그 뒤', en: ' or later' };
/** For a person who has to remember what they did when: the day always, and the year where it is another one. */
const dayAndTime = (d: Date, lang: Lang, now = new Date()): string => {
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, year = d.getFullYear() === now.getFullYear() ? '' : lang === 'ko' ? `${d.getFullYear()}년 ` : ` ${d.getFullYear()}`;
  return lang === 'ko' ? `${year}${d.getMonth() + 1}월 ${d.getDate()}일 ${time}` : `${d.toLocaleString('en', { month: 'short' })} ${d.getDate()}${year}, ${time}`;
};
const NTH: Record<Lang, string[]> = { ko: ['첫째', '둘째', '셋째', '넷째', '다섯째', '여섯째'], en: ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'] };
/** I161: a request stopped for the backup: nothing of it was sent. needs: the person has something to do first (the app's backup screen); else pressing again is enough. */
export class BackupFirstError extends NotSentError {
  readonly advice: Advice; readonly needs: boolean;
  constructor(advice: Advice, needs: boolean, cause?: unknown) { super(`call-guard/start: ${advice.code}: stopped for the backup; not sent${cause ? ` (${String((cause as Error).message ?? cause)})` : ''}`, cause === undefined ? undefined : { cause }); this.name = 'BackupFirstError'; this.advice = advice; this.needs = needs; }
}
/**
 * `earlier` on a call's result: an earlier request this press found open and settled. Landed: it counts beside this one, where this one is done as well (ok).
 * givenUp (I47): the wallet had refused it, and this different request went past it: pressing it again asks the chain about it first (S8).
 */
export const adviceForEarlier = (r: { advice: Advice; sendAgain: boolean }, c: AdviceContext, givenUp = false, ok = true, /** I640 */ first = false) => (
  r.advice.code === 'saved' || (first && r.advice.code === 'refused-landed') ? { ...r, advice: saying(r.advice, first ? 'firstInput' : ok ? 'earlierLanded' : 'earlierSaved', c) }
  : givenUp ? { ...r, advice: saying(show('wallet-refused', c), 'earlierGivenUp', c), sendAgain: true }
  : r);

/**
 * What else a settle result says (S8): its reason, whether its entry is a wallet-refused one (entry.refused), and whether
 * it was moved aside (a later call stepped past it: key <slot>.r.<id>, entry.slot).
 */
/** plain (I56): a call without private state; passed: a later press of the same request went past it. */
export interface OutcomeDetail { reason?: string; refused?: boolean; aside?: boolean; fault?: string; plain?: boolean; passed?: boolean; /** I110: the node refused it, not the wallet. */ node?: boolean }
/** SettleResult.fault as an error again: "Name", or "Name(reason)" for one whose reason decides (I242). */
const faultError = (fault: string) => { const m = /^([^()]+)(?:\(([^()]*)\))?$/.exec(fault); return { name: m?.[1] ?? fault, ...(m?.[2] ? { reason: m[2] } : {}) }; };
/** The detail of a SettleResult (reconcile() row, PendingCallError.settled). */
export const detailOf = (r: Pick<SettleResult, 'key' | 'reason' | 'fault'> & { entry?: { refused?: unknown; refusedBy?: unknown; resent?: unknown; slot?: unknown; privateStateId?: unknown; passedBy?: unknown } }): OutcomeDetail => ({
  ...(r.reason !== undefined ? { reason: r.reason } : {}),
  ...(r.fault !== undefined ? { fault: r.fault } : {}),
  ...(r.entry?.refused ? { refused: true } : {}),
  ...(r.entry?.refusedBy === 'node' && !r.entry.resent ? { node: true } : {}), // (I405: not of a copy)
  ...(r.entry?.privateStateId === '' ? { plain: true } : {}),
  ...(r.entry?.passedBy ? { passed: true } : {}),
  ...(isSideKey(r.key) || (typeof r.entry?.slot === 'string' && r.entry.slot !== '') ? { aside: true } : {}),
});

/** One advice per settle outcome (reconcile() result, CallNotStoredError, PendingCallError.settled). */
export function adviceForOutcome(outcome: Outcome, entryScope: string | undefined, c: AdviceContext, d: OutcomeDetail = {}): { advice: Advice; sendAgain: boolean } {
  // S8 (I35 8): the refused call and a later one may both have landed: a person decides, nothing was written
  if (d.reason === 'double-landing') return { advice: show('double-landing', c), sendAgain: false };
  if (d.refused) {
    // the call the wallet said it refused landed after all: saved, the action is done (not "try again")
    if (outcome === 'stored' && d.plain) return { advice: d.passed ? saying(show('double-landing', c), 'twicePlain', c) : saying(show('refused-landed', c), 'refusedLandedPlain', c), sendAgain: false };
    if (outcome === 'stored') return { advice: show('refused-landed', c), sendAgain: false };
    // moved aside and gone: the later call stands; sending "the same request" again would be a second one
    if (outcome === 'dropped' && d.aside) return { advice: show('refused-gone', c), sendAgain: false };
    // still in its slot, not on the chain yet: the next call is not blocked; this guard's callTx checks it first
    if (outcome === 'pending' && d.reason === 'refused-until-ttl' && !d.aside) return { advice: d.node ? show('node-refused', c) : saying(show('wallet-refused', c), 'refusedOrStopped', c), sendAgain: true };
    if (outcome === 'pending' && d.aside) return { advice: saying(auto('checking', c), 'refusedAside', c), sendAgain: false };
  }
  // I110: the node refused it: pressing it again makes a new transaction, after the chain was asked about this one
  if (outcome === 'pending' && d.reason === 'node-refused') return { advice: show('node-refused', c), sendAgain: true };
  // I47: the wallet (locked, or the person said no) refused the last hand-over: pressing that same request again sends the same transaction
  if (outcome === 'pending' && d.reason === 'hand-over-refused') return { advice: saying(show('wallet-refused', c), 'handOverRefused', c), sendAgain: true };
  // I152: it came with a backup and this device has not sent it: pressing that same request sends the same transaction
  if (outcome === 'pending' && d.reason === 'carried-unsent') return { advice: saying(show('checking', c), 'carriedUnsent', c), sendAgain: true };
  // a broken invariant stopped it (I23): the watch will not get past it; the entry is kept
  if (d.reason === 'invariant') return { advice: show('stopped', c), sendAgain: false };
  // ACCEPTANCE-RC3 #9: not the chain but the store (or the app) stopped it: "it goes on by itself" would be untrue
  const fault = outcome === 'offline' && d.fault !== undefined ? whyOf(faultError(d.fault)) : undefined;
  if (fault !== undefined && fault !== 'again' && STAYS.has(fault.code)) return { advice: fault.code === 'app-outdated' ? saying(show(fault.code, c), 'outdatedOpen', c) : fault.say ? saying(show(fault.code, c), fault.say, c) : show(fault.code, c), sendAgain: false };
  switch (outcome) {
    case 'stored': return { advice: d.plain ? saying(show('saved', c), 'landedPlain', c) : show('saved', c), sendAgain: false };
    case 'dropped': return { advice: d.reason === 'never-sent' ? saying(show('did-not-land', c), 'neverSent', c) : show('did-not-land', c), sendAgain: true };
    // I49: the wallet was handed the request and has not answered (it may never): the chain is asked instead
    case 'pending': if (d.reason === 'no-wallet-answer') return { advice: saying(auto('checking', c), 'walletSilent', c), sendAgain: false };
    case 'busy': return { advice: auto('checking', c), sendAgain: false };
    // I327: something here threw, or nobody had come to it yet: "the chain cannot be reached" would be untrue, and the check goes on all the same
    case 'offline': return { advice: auto(d.reason !== 'not-looked-at' && (d.fault === undefined || (fault !== 'again' && fault?.code === 'network-down')) ? 'offline' : 'checking', c), sendAgain: false };
    case 'conflict': return { advice: show('landed-but-changed', c), sendAgain: false };
    case 'undecidable': return d.reason === 'cross-era' ? { advice: saying(show('partly-landed', c), 'beforeUpgrade', c), sendAgain: false } : { advice: d.plain ? saying(show('partly-landed', c), 'partlyPlain', c) : show('partly-landed', c), sendAgain: false };
    case 'foreign': return { advice: show(entryScope !== undefined && entryScope !== c.scope ? 'other-account' : 'other-network', c), sendAgain: false };
    case 'unreadable': return { advice: show('unreadable', c), sendAgain: false };
    default: return { advice: auto('unknown', c), sendAgain: false };
  }
}

/** 'refused': the wallet refused (S8: it may still land; sending again here checks first). 'already-done': an earlier request (refused, or not to be sent again) landed; this one was not sent. */
export type CallStatus = 'not-sent' | 'refused' | 'already-done' | 'waiting' | 'did-not-land' | 'needs-person' | 'stopped' | 'unknown';
export const statusOf = (code: AdviceCode): CallStatus =>
  code === 'wallet-refused' || code === 'node-refused' || code === 'authority-refused' ? 'refused'
  : code === 'refused-landed' || code === 'deployed' || code === 'authority-replaced' || code === 'done-elsewhere' ? 'already-done'
  : code === 'not-sent' || code === 'contract-refused' || code === 'previous-done' || code === 'cancelled' || code === 'app-bug' || code === 'recipient-key-missing' ? 'not-sent'
    : code === 'checking' || code === 'authority-checking' || code === 'offline' || code === 'previous-call-open' ? 'waiting'
      : code === 'did-not-land' || code === 'authority-not-replaced' ? 'did-not-land'
        : code === 'stopped' ? 'stopped'
          : code === 'unknown' ? 'unknown'
            : 'needs-person';

/** That a step goes could not be written down (I361): it was stopped between its journal entry and the wallet, so the guard keeps it like one that the wallet refused, but the wallet never saw it. */
export class NotNotedError extends NotSentError { constructor(cause: unknown) { super('call-guard/start: steps(): that this step goes could not be written down; not sent', { cause }); this.name = 'NotNotedError'; } }
/** I285: connected again at the hand-over, and the wallet is on another account now, or did not say which. The chain is asked before the next one like after any refusal. */
export const whose = (e: unknown, c: AdviceContext): { status: CallStatus; advice: Advice; sendAgain: boolean } | undefined => {
  const x = causesOf(e).find((y) => y instanceof AccountChangedError || y instanceof WalletSilentError || y instanceof NotNotedError); return x === undefined ? undefined : { ...adviceForError(x, c), status: 'refused' };
};

/**
 * I172: the wallet's own answer, by the step it came from. At balancing nothing was handed over: every answer is "not sent" for sure, also
 * a refusal, and the next press goes at once. submitting: the wallet had the finished transaction, so nothing here says "not sent"; what this
 * leaves out (Disconnected, InternalError: it may have gone) is a request like any other whose wallet does not answer: the chain is asked.
 * undefined: the answer says nothing of its own.
 */
export function adviceForWallet(e: unknown, c: AdviceContext, submitting = false): { status: CallStatus; advice: Advice; sendAgain: boolean } | undefined {
  const a = (status: CallStatus, code: AdviceCode, sendAgain: boolean, what?: keyof typeof SAY) => ({ status, advice: what ? saying(show(code, c), what, c) : show(code, c), sendAgain });
  const said = walletSaid(e), other = submitting ? whose(e, c) : undefined; if (other) return other;
  if (submitting) return said === 'locked' ? a('refused', 'wallet-locked', true, 'lockedRefused') : said === 'not-allowed' ? a('refused', 'wallet-permission', false) : said === 'removed' ? a('refused', 'wallet-permission', false, 'siteRemoved') : said === 'no-funds' || (said === undefined && (whyOf(e) as Why | undefined)?.code === 'not-enough-funds') ? a('refused', 'not-enough-funds', true, 'fundsRefused') : undefined;
  switch (said) {
    case 'no': return a('not-sent', 'wallet-refused', true, 'notApproved');
    case 'locked': return a('not-sent', 'wallet-locked', true, 'lockedNotSent');
    case 'not-allowed': return a('not-sent', 'wallet-permission', false);
    case 'removed': return a('not-sent', 'wallet-permission', false, 'siteRemoved');
    case 'lost': return a('not-sent', 'wallet-disconnected', true, 'connectAgain');
    case 'disconnected': return a('not-sent', 'wallet-disconnected', true);
    case 'invalid': return a('not-sent', 'app-bug', false);
    case 'no-funds': return a('not-sent', 'not-enough-funds', true);
    case 'syncing': return a('not-sent', 'not-sent', true, 'walletSyncing');
    case 'network': return a('not-sent', 'other-network', true, 'walletOtherNetwork');
    default: return undefined;
  }
}
/** What stopped a request before anything of it was made (start/precheck.ts, I173): pressing again is always fine. */
export function adviceForPrecheck(stop: PrecheckStop, c: AdviceContext, network: string): { status: CallStatus; advice: Advice; sendAgain: boolean } {
  const a = (code: AdviceCode, what?: keyof typeof SAY) => ({ status: 'not-sent' as const, advice: what ? saying(show(code, c), what, c) : show(code, c), sendAgain: true });
  if (stop === 'disconnected') return a('wallet-disconnected');
  if (stop === 'locked') return a('wallet-locked', 'lockedNotSent');
  if (stop === 'lost') return a('wallet-disconnected', 'connectAgain');
  if (stop === 'removed') return a('wallet-permission', 'siteRemoved');
  if (stop === 'no-dust') return a('not-enough-funds', 'noDustNow');
  if (stop === 'indexer') return a('network-down', 'indexerDown');
  const x = a('other-network', 'walletNetwork'); return { ...x, advice: { ...x.advice, text: x.advice.text.replaceAll('{network}', network) } };
}
/** The proof could not be asked for (midnight-js names the provider it was). */
const atProver = (e: unknown): boolean => { const x = (causesOf(e) as ({ name?: unknown; method?: unknown } | null | undefined)[]).find((y) => y?.name === 'ProviderFailedError'); return x?.method === 'proveTx'; };

/** I640: `a` with what else is to be said. */
export const noting = (a: Advice, what: keyof typeof NOTE, c: AdviceContext): Advice => ({ ...a, text: `${a.text} ${NOTE[what][c.lang]}` });
/** One advice for anything callTx threw. I640: and that what this press put in was not sent, where the request it found was made with other input. */
export function adviceForError(e: unknown, c: AdviceContext): { status: CallStatus; advice: Advice; sendAgain: boolean } {
  const r = adviceOfError(e, c), x = e as { settled?: SettleResult; firstInput?: true } | null | undefined;
  return x?.settled?.firstInput || x?.firstInput ? { ...r, advice: noting(r.advice, 'firstInput', c) } : r;
}
/** Order matters: the most specific class first. */
function adviceOfError(e: unknown, c: AdviceContext): { status: CallStatus; advice: Advice; sendAgain: boolean } {
  const pick = (r: { advice: Advice; sendAgain: boolean }) => ({ status: statusOf(r.advice.code), ...r });
  if (e instanceof BackupFirstError) return { status: 'not-sent', advice: e.advice, sendAgain: e.advice.code !== 'app-config' && e.advice.code !== 'backup-gap' }; // I161, I209; I273: an app that presses again by itself would answer for the person
  if (e instanceof AccountChangedError) { const a = saying(show('other-account', c), 'accountChanged', c); return { status: 'not-sent', advice: { ...a, text: a.text.replaceAll('{account}', e.needed) }, sendAgain: true }; } // I199
  if (e instanceof WalletSilentError) return { status: 'not-sent', advice: saying(show('wallet-locked', c), 'accountUnknown', c), sendAgain: true };
  if (e instanceof InvariantError) return pick({ advice: show('stopped', c), sendAgain: false });
  // I172: the wallet called the finished transaction invalid: a mistake of the app, but the chain has the last word on whether it went
  if (e instanceof CallNotStoredError && e.outcome === 'pending' && e.reason === 'not-on-chain' && walletSaid(e) === 'invalid') return { status: 'waiting', advice: saying(auto('app-bug', c), 'walletInvalid', c), sendAgain: false };
  { const own = e instanceof CallNotStoredError && e.reason === 'hand-over-refused' ? whose(e, c) : undefined; if (own) return own; } // (stopped by this page, not by the wallet, and the refusal could not be journaled)
  if (e instanceof CallNotStoredError) return pick(adviceForOutcome(e.outcome, e.entry?.scope, c, { ...(e.reason !== undefined ? { reason: e.reason } : {}), ...(e.fault !== undefined ? { fault: e.fault } : {}), ...(e.entry?.refused ? { refused: true } : {}), ...(e.entry?.privateStateId === '' ? { plain: true } : {}) }));
  // I403, I875: of whichever error says it (a refused one that landed while this press was at work, too): an earlier other request went in, not this one
  if (e instanceof PendingCallError && e.settled?.reason === 'double-landing') return pick({ advice: e.settled.sameRequest === false ? saying(show('double-landing', c), 'twiceOther', c) : show('double-landing', c), sendAgain: false });
  // S8: an earlier call the wallet said it refused landed after all; this call was not sent (not done twice)
  if (e instanceof RefusedCallLandedError) {
    const s = e.settled;
    // pressed for something clearly else: that was not done, and it is safe to press again (the refused one is told, here)
    if (s?.outcome === 'stored' && s.sameRequest === false) return { status: 'not-sent', advice: saying(show('refused-landed', c), 'refusedLandedOther', c), sendAgain: true };
    if (!s) return pick({ advice: show('refused-landed', c), sendAgain: false });
    if (s.outcome === 'stored') return { ...pick({ ...adviceForOutcome('stored', s.entry?.scope, c, { ...detailOf(s), refused: true }), sendAgain: false }), status: 'already-done' };
    return pick({ ...adviceForOutcome(s.outcome, s.entry?.scope, c, detailOf(s)), sendAgain: false });
  }
  if (e instanceof PendingCallError) {
    const s: SettleResult | undefined = e.settled;
    // I50: the same request landed before and nobody was told: held, once
    if (s?.outcome === 'stored' && (s.journal !== 'kept' || s.reason === 'landed-untold') && s.sameRequest !== false) return { status: 'already-done', advice: saying(show('saved', c), s.more ? 'earlierLandedMore' : s.sameRequest === true ? 'earlierLandedHeld' : 'earlierLandedUnknown', c), sendAgain: false };
    // I47: only the press of that very request sends it on; one that cannot be compared waits like any other
    if (s?.outcome === 'pending' && s.reason === 'hand-over-refused' && s.sameRequest === true) return pick(adviceForOutcome(s.outcome, s.entry?.scope, c, detailOf(s)));
    // I47 / I152: this very press sent its own earlier transaction on, or found it sent on: not "this one was not sent"
    if (s?.outcome === 'pending' && s.reason === 'resent' && s.sameRequest === true) return pick({ advice: saying(auto('checking', c), 'sentOn', c), sendAgain: false });
    if (s?.outcome === 'pending' && s.reason === 'carried-unsent' && s.sameRequest !== true) { const a = saying(show('previous-call-open', c), 'carriedUnsentOther', c); return pick({ advice: { ...a, text: inMinutes(a.text, minutesOf(s) ?? c.minutes ?? 12) }, sendAgain: false }); } // I152
    if (s?.outcome === 'pending' && s.reason === 'refused-until-ttl' && s.sameRequest !== false) { // I174: until when it can still land
      const now = !!s.sameRequest && !!s.entry && !wasTaken(s.entry); // I542: refused at every hand-over, and only not to be sent on at this moment (heldRefused() of the guard)
      const a = saying(show('previous-call-open', c), now ? 'refusedNotOnNow' : s.sameRequest ? 'refusedMayLand' : 'refusedMayLandUnknown', c);
      return pick({ advice: { ...a, text: inMinutes(a.text, minutesOf(s) ?? c.minutes ?? 12) }, sendAgain: now });
    }
    // the earlier call settled into something a person must see: that call's advice; else wait for it
    if (s && s.outcome !== 'stored' && s.outcome !== 'dropped' && s.outcome !== 'pending' && s.outcome !== 'busy') {
      const r = adviceForOutcome(s.outcome, s.entry?.scope, c, detailOf(s));
      if (r.advice.kind === 'show') return pick({ ...r, sendAgain: false });
    }
    if (e.sameRequest || (s?.sameRequest && (s.outcome === 'pending' || s.outcome === 'busy'))) return pick({ advice: saying(auto('previous-call-open', c), 'sameOpen', c), sendAgain: false }); // I352
    return pick({ advice: auto('previous-call-open', c), sendAgain: false });
  }
  if (e instanceof CallCancelledError) return pick({ advice: show('cancelled', c), sendAgain: true }); // I54: the person stopped it
  if (e instanceof ClockBehindError) { const a = saying(show('not-sent', c), 'clockBehind', c); return pick({ advice: { ...a, text: a.text.replaceAll('{behind}', String(Math.round(e.behindMs / 60_000))) }, sendAgain: true }); } // I365
  if (e instanceof TooLateError) return pick({ advice: saying(show('not-sent', c), 'tooLate', c), sendAgain: true });
  if (e instanceof JournalValueError) return pick({ advice: show('app-bug', c), sendAgain: false });
  if (e instanceof JournalUnreadableError) return pick({ advice: show('unreadable', c), sendAgain: false });
  // S8 (ACCEPTANCE-RC3 #3): the wallet had the bytes and said it refused: not "nothing changed"; the entry is kept and checked
  if (wasRefused(e)) return adviceForWallet(e, c, true) ?? pick({ advice: show('wallet-refused', c), sendAgain: true });
  if (wasNotSent(e)) {
    const old = adviceForVersion(e, c); if (old) return { status: 'not-sent', advice: old, sendAgain: false };
    const said = adviceForWallet(e, c); if (said) return said;
    // nothing was sent; why decides what to do: try again, or first something else (ACCEPTANCE-RC3: one recommendation each)
    const known = whyOf(e);
    if (known === 'again') return pick({ advice: show('not-sent', c), sendAgain: true });
    if (known === undefined) return pick({ advice: { ...show('not-sent', c), text: named(SAY.notSentWhy[c.lang], e) }, sendAgain: true }); // I240: once more is safe; whether it helps nobody can say
    const { code: why, say = why === 'storage-full' ? 'fullNotSent' : why === 'network-down' && atProver(e) ? 'proverDown' : undefined } = known;
    return { status: 'not-sent', advice: say ? saying(show(why, c), say, c) : show(why, c), sendAgain: why === 'not-enough-funds' || why === 'storage-full' || why === 'network-down' || why === 'wallet-locked' || why === 'changed-elsewhere' || why === 'cancelled' };
  }
  return pick({ advice: auto('unknown', c), sendAgain: false });
}

/**
 * Which request a sentence is about: when it was pressed, by this device's clock, in the page's own time zone. For the rows a page gets
 * about earlier requests (`recovered`, onChange): two of them read the same otherwise. Not for one that waits (kind 'auto').
 */
export function aboutWhen(a: Advice, createdAt: string | undefined, lang: Lang, now = new Date()): Advice {
  const d = new Date(createdAt ?? NaN); if (a.kind !== 'show' || Number.isNaN(d.getTime())) return a;
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`; // to the second: two requests of one minute are two
  const day = d.toDateString() === now.toDateString() ? '' : lang === 'ko' ? `${d.getMonth() + 1}월 ${d.getDate()}일 ` : `${d.toLocaleString('en', { month: 'short' })} ${d.getDate()}, `;
  return { ...a, text: `${a.text} ${lang === 'ko' ? `(${day}${time}에 누른 요청)` : `(the request of ${day}${time})`}` };
}

/** I234: what join({ version }) or a press ended with because of the version of the app; undefined: it was not that. */
export function adviceForVersion(error: unknown, c: AdviceContext): Advice | undefined {
  for (let x = error as { name?: unknown; cause?: unknown } | null | undefined, i = 0; x && typeof x === 'object' && i < 5; x = x.cause as typeof x, i++) {
    if (x.name === 'VaultOutdatedError') return saying(show('app-outdated', c), 'pageOld', c);
    if (x.name === 'MigrateError') return saying(show('app-bug', c), 'migrateFailed', c);
  }
  return undefined;
}
/** I234: a request that was made from the old state can still land. */
export const versionHeld = (c: AdviceContext): Advice => saying(show('previous-call-open', c), 'versionHeld', c);
export const versionWaits = (c: AdviceContext, minutes = c.minutes ?? 12): Advice => { const a = saying(show('previous-call-open', c), 'versionWaits', c); return { ...a, text: inMinutes(a.text, minutes) }; };


/** I356: nothing is stored for it because it was removed. here: and it can be put back. */
/** I610 */
export const underOtherAdvice = (c: AdviceContext): Advice => saying(show('state-missing', c), 'underOther', c);
export const removedAdvice = (c: AdviceContext, here: boolean, ended = false): Advice => saying(show('state-missing', c), ended ? 'requestEnded' : here ? 'removedHere' : 'removedThere', c);
/** I354: joinAsNew() that did not get through, with the first state stored by now. */
export const newStored = (a: Advice, c: AdviceContext): Advice => ({ ...a, text: `${a.text} ${NOTE.newKept[c.lang]}` });
/** I352: the request of another tab is over; same: it was this very one and went in (undefined: nobody can say whether it was). */
export const otherTabDone = (c: AdviceContext, landed: boolean, same?: boolean): Advice => (landed ? saying(show('saved', c), same ? 'sameElsewhere' : 'earlierLandedUnknown', c) : show('previous-done', c));

/** I71: the ledger has this request, and this device has no record of having done it (start/once.ts). plain: without private state. */
export const doneElsewhere = (c: AdviceContext, plain: boolean, unsure = false): Advice => unsure && !plain ? saying(show('done-elsewhere', c), 'doneSomewhere', c) : plain ? saying(show('done-elsewhere', c), 'donePlain', c) : show('done-elsewhere', c);

/** I395: it says that it may have been this device. */
export const maybeHere = (a: Advice): boolean => a.text === SAY.doneSomewhere.ko || a.text === SAY.doneSomewhere.en;

/** A sentence about the maintenance signing key of a contract (start/authority.ts). Its own check is not one a button waits for: always 'show'. */
export const authorityAdvice = (code: AdviceCode, c: AdviceContext): Advice => show(code, c);

/** What is known of one deployment: its settle result, and whether a later deploy() already went past it (a refused one). */
export interface DeploymentFacts extends OutcomeDetail { outcome: Outcome; scope?: string; address: string; passed?: boolean; /** I554: the press that makes it is at work, and nothing of it was handed over. */ unsent?: boolean }
/** A sentence about a deployment, with its address where it names one. */
export const deploymentWaits = (c: AdviceContext, minutes?: number): Advice => { const a = saying(show('previous-call-open', c), 'deployWaits', c); return { ...a, text: inMinutes(a.text, minutes ?? c.minutes ?? 12) }; };
export const deploymentUnread = (c: AdviceContext, minutes?: number): Advice => { const a = saying(show('not-sent', c), 'deployUnread', c); return { ...a, text: inMinutes(a.text, minutes ?? c.minutes ?? 12) }; };
export const deploymentAdvice = (code: AdviceCode, c: AdviceContext, address = '', what?: keyof typeof SAY): Advice => {
  const a = code === 'checking' || code === 'previous-call-open' ? auto(code, c) : show(code, c);
  return { ...a, text: (what ? SAY[what][c.lang] : a.text).replaceAll('{address}', address) };
};
/** adviceForOutcome for a deployment (reconcile() row, or what deploy() itself ended with): the same outcomes, in words about a contract. */
export function adviceForDeployment(d: DeploymentFacts, c: AdviceContext): { advice: Advice; sendAgain: boolean } {
  const say = (code: AdviceCode, what: keyof typeof SAY | undefined, sendAgain = false) => ({ advice: deploymentAdvice(code, c, d.address, what), sendAgain });
  if (d.outcome === 'stored') return say('deployed', d.refused || d.reason === 'refused-landed' ? 'deployRefusedLanded' : undefined);
  if (d.outcome === 'dropped') return d.passed ? { advice: show('refused-gone', c), sendAgain: false } : say('did-not-land', d.reason === 'never-sent' ? 'deployNeverSent' : 'deployGone', true);
  if (d.outcome === 'conflict') return say('landed-but-changed', 'deployChanged');
  if (d.outcome === 'pending' || d.outcome === 'busy') {
    if (d.unsent) return say('checking', 'deployElsewhere');
    if (d.passed) return say('checking', 'refusedAside');
    if (d.node || d.reason === 'node-refused') return say('node-refused', 'deployNodeRefused', true);
    if (d.refused) return say('wallet-refused', d.reason === undefined ? 'deployRefused' : 'deployRefusedOrStopped', true); // (not 'hand-over-refused': it was taken before, and can land)
    // I424: its bytes wait for a press, and the same deployment goes on with it
    if (d.reason === 'carried-unsent') return { advice: saying(show('checking', c), 'deployCarried', c), sendAgain: true };
    if (d.reason === 'hand-over-refused') return { advice: saying(show('wallet-refused', c), 'deployHandOverRefused', c), sendAgain: true };
    return say('checking', d.reason === 'no-wallet-answer' ? 'walletSilent' : 'deployChecking');
  }
  return adviceForOutcome(d.outcome, d.scope, c, { ...(d.reason !== undefined ? { reason: d.reason } : {}), ...(d.fault !== undefined ? { fault: d.fault } : {}) });
}
/** adviceForError for what a deployment threw. */
export function adviceForDeployError(e: unknown, c: AdviceContext, address: string): { status: CallStatus; advice: Advice; sendAgain: boolean } {
  const pick = (r: { advice: Advice; sendAgain: boolean }) => ({ status: statusOf(r.advice.code), ...r });
  if (e instanceof CallNotStoredError) return pick(adviceForDeployment({ outcome: e.outcome, address, ...(e.entry?.scope !== undefined ? { scope: e.entry.scope } : {}), ...(e.reason !== undefined ? { reason: e.reason } : {}), ...(e.fault !== undefined ? { fault: e.fault } : {}) }, c));
  if (e instanceof PendingCallError) return pick({ advice: deploymentAdvice('previous-call-open', c, address, 'deployOpen'), sendAgain: false });
  if (wasRefused(e)) return adviceForWallet(e, c, true) ?? pick(adviceForDeployment({ outcome: 'pending', address, refused: true }, c));
  return adviceForError(e, c);
}

/** contract.steps() (I187-I189): how far they are, or why they are not gone on with. */
export const stepsAdvice = (c: AdviceContext, what: 'left' | 'other' | 'done' | 'changed', done = 0, of = 0): Advice => {
  const a = what === 'left' ? show('steps-left', c) : what === 'other' ? saying(show('steps-left', c), 'stepsOther', c) : what === 'done' ? saying(show('saved', c), 'stepsDone', c) : saying(show('app-bug', c), 'stepsChanged', c);
  return { ...a, text: a.text.replaceAll('{done}', String(done)).replaceAll('{of}', String(of)) };
};

/** What is known of one payment: its settle result. minutes: until its transaction can never land any more. */
export interface PaymentFacts extends OutcomeDetail { outcome: Outcome; scope?: string; minutes?: number; /** I663: it came with a backup, and this device gave the wallet nothing of it. */ carried?: boolean; /** I740: it was made here, and this device gave the wallet nothing of it. */ unsent?: boolean }
export const paymentAdvice = (code: AdviceCode, c: AdviceContext, what: keyof typeof SAY, minutes?: number): Advice => {
  const a = code === 'previous-call-open' ? auto(code, c) : show(code, c);
  return { ...a, text: inMinutes(SAY[what][c.lang], minutes ?? 60) };
};
/**
 * adviceForOutcome for a payment. sendAgain is true while it is open too: the press sends the same transaction on (I184), and nobody else
 * does (I185), so "wait" alone could wait for ever.
 */
export function adviceForPayment(d: PaymentFacts, c: AdviceContext): { advice: Advice; sendAgain: boolean } {
  const say = (code: AdviceCode, what: keyof typeof SAY, sendAgain = false) => ({ advice: paymentAdvice(code, c, what, d.minutes), sendAgain });
  if (d.reason !== 'invariant') switch (d.outcome) {
    case 'stored': return say('saved', 'payLanded');
    case 'dropped': return say('did-not-land', 'payGone', true);
    case 'pending': return d.unsent ? say('not-sent', 'payUnsent', true) : d.node || d.reason === 'node-refused' ? say('node-refused', 'payNodeRefused', true) : d.refused ? say('wallet-refused', 'payRefused', true) : say('checking', d.carried ? 'payCarried' : 'paySendOn', true);
    case 'conflict': case 'undecidable': return say('partly-landed', 'payPart');
  }
  return adviceForOutcome(d.outcome, d.scope, c, { ...(d.reason !== undefined ? { reason: d.reason } : {}), ...(d.fault !== undefined ? { fault: d.fault } : {}) });
}
/** adviceForError for what a payment threw. */
export function adviceForPaymentError(e: unknown, c: AdviceContext): { status: CallStatus; advice: Advice; sendAgain: boolean } {
  const pick = (r: { advice: Advice; sendAgain: boolean }) => ({ status: statusOf(r.advice.code), ...r });
  const name = (x: any): unknown => (x?.name === 'NotSentError' && x.cause ? name(x.cause) : x?.name);
  if (name(e) === 'PaymentMismatchError') return pick({ advice: paymentAdvice('app-bug', c, 'payMismatch'), sendAgain: false });
  if (e instanceof CallNotStoredError) return pick(adviceForPayment({ outcome: e.outcome, minutes: minutesOf(e), ...(e.entry?.scope !== undefined ? { scope: e.entry.scope } : {}), ...(e.reason !== undefined ? { reason: e.reason } : {}), ...(e.fault !== undefined ? { fault: e.fault } : {}), ...(e.entry?.refused ? { refused: true } : {}) }, c));
  if (e instanceof PendingCallError) return pick({ advice: paymentAdvice('previous-call-open', c, 'payOpen'), sendAgain: false });
  if (wasRefused(e)) return whose(e, c) ?? pick(adviceForPayment({ outcome: 'pending', refused: true }, c));
  return adviceForError(e, c);
}
