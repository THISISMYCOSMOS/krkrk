// The sentences about the backup for ./node: a program has no backup button, so they name the function that does what the button does. By the key of the browser's sentence (SAY, NOTE in advice.ts) or
// its code. The table is whole for what can be said there: test/first.unit.ts.
import type { Lang, Program } from './advice.ts';

export const PROGRAM: Program = {
  'backup-first': {
    ko: '이 요청은 아직 보내지 않았어요. 백업이 준비되지 않았어요. cg.setUpBackup()을 부르고, 준비됐다고 하면 요청을 다시 부르세요.',
    en: 'This request has not been sent yet, because the backup is not ready. Call cg.setUpBackup(), and make the request again once that says it is ready.',
  },
  confirmFirst: {
    ko: '이 요청은 아직 보내지 않았어요. 복구 코드가 확인되지 않았어요. cg.setUpBackup()을 부르고, 확인됐다고 하면 요청을 다시 부르세요.',
    en: 'This request has not been sent yet, because the recovery code is not confirmed. Call cg.setUpBackup(), and make the request again once that says it is.',
  },
  storeLost: {
    ko: '저장소에 이 컴퓨터의 백업이 없어서 여기서는 보내지 않아요. 그동안 다른 컴퓨터에서 이어 썼다면 그쪽을 쓰세요. 아니라면 cg.setUpBackup()을 불러 다시 올리세요. 같은 말을 한 번 더 하면 한 번 더 부르세요.',
    en: 'There is no backup of this machine in the store, so nothing is sent from here. If another machine has gone on meanwhile, use that one. If not, call cg.setUpBackup() to put it there again; if that answers with this same sentence, call it once more.',
  },
  storeOutElse: {
    ko: '저장소에 닿지 못해서 백업하는 곳을 바꾸지 않았어요. 지금 백업은 전에 저장한 파일이나 정해 둔 폴더에 그대로 있어요. 저장소에 다시 해 보거나 새 백업 파일을 저장하려면 cg.setUpBackup()을 다시 부르세요.',
    en: 'The backup store could not be reached, so where the backup is kept has not changed. Your backup is still in the file you saved or the folder you set before. To try the store again, or to save a new backup file, call cg.setUpBackup() again.',
  },
  storeSmall: {
    ko: '저장소에 지금 데이터의 백업은 넣었어요. 하지만 요청을 보내려면 더 큰 백업을 넣어야 하는데, 저장소가 그만한 크기를 받지 않았어요. 저장소의 크기 한도를 늘리거나, backupDir로 폴더를 주고 다시 켜세요. 백업 없이 보내려면 cg.continueWithout()을 부르세요.',
    en: 'A backup of the data as it is now is in the store. But a request needs a larger backup, and the store did not take one of that size. Raise the size limit of the store, or start again with a folder as backupDir. To send without a backup, call cg.continueWithout().',
  },
  folderSmall: {
    ko: '폴더에 지금 데이터의 백업은 넣었어요. 하지만 요청을 보내려면 더 큰 백업을 넣어야 하는데, 그만한 크기가 들어가지 않았어요. backupDir의 디스크에 자리를 만들고 요청을 다시 부르세요. 백업 없이 보내려면 cg.continueWithout()을 부르세요.',
    en: 'A backup of the data as it is now is in the folder. But a request needs a larger backup, and one of that size could not be saved there. Make room on the disk of backupDir and make the request again. To send without a backup, call cg.continueWithout().',
  },
  otherDevice: {
    ko: '다른 컴퓨터에서 이어 쓰고 있어서 여기서는 보내지 않아요. 여기서 이어 쓰려면 cg.takeOver()를 한 번 부르세요. 그 뒤로는 다른 쪽이 멈춰요.',
    en: 'Another machine goes on with this data, so nothing is sent from here. To go on here, call cg.takeOver() once. From then on the other one stops.',
  },
  apart: {
    ko: '다른 컴퓨터에서 이 데이터로 이어 쓰고 있어요. 두 곳에서 함께 쓰면 데이터가 서로 갈라져서 다시 합칠 수 없으니 한 곳에서만 쓰세요. 그래도 여기서 쓰려면 cg.takeOver()를 부르세요.',
    en: 'Another machine goes on with this data. If you use both, their data grows apart and cannot be put together again, so please use only one. To use this one all the same, call cg.takeOver().',
  },
  otherLost: {
    ko: '다른 컴퓨터에서 이어 썼는데 그쪽 백업이 백업을 두는 곳에 없어서 가져오지 못했어요. 그 컴퓨터에서 cg.makeBackup()으로 파일을 만들어 여기서 cg.restoreBackup()으로 복구하세요. 그 컴퓨터를 더 쓸 수 없으면 cg.setUpBackup()을 불러 여기의 예전 데이터로 이어 가세요.',
    en: 'Another machine went on with this data, and its backup is not where the backups go, so it could not be brought here. Make a file with cg.makeBackup() there and restore it here with cg.restoreBackup(). If that machine cannot be used any more, call cg.setUpBackup() to go on with the older data of this one.',
  },
  leftBehind: {
    ko: '여기 있는 백업은 예전 것이에요. 그것을 만든 컴퓨터가 그 뒤로는 여기에 백업하지 않아요. 그 컴퓨터의 다른 백업 파일이 있으면 cg.restoreBackup()으로 그 파일을 복구하세요. 없으면 cg.takeOver()를 불러 예전 백업을 가져오세요.',
    en: 'The backup there is an old one: the machine that made it does not back up there any more. If you have another backup file of that machine, restore it with cg.restoreBackup(). If not, call cg.takeOver() to bring the old one here.',
  },
  partedStopped: {
    ko: '여기 데이터와 백업의 데이터가 서로 다르게 이어져서 아무것도 덮어쓰지 않았어요. 여기 것으로 계속하려면 cg.setUpBackup()을, 백업의 것으로 바꾸려면 복구를 한 번 더 부르세요. 보통은 마지막에 쓴 쪽이 맞아요. 고르지 않은 쪽의 데이터도 여기에 따로 남겨 둬요.',
    en: 'The data here and the data in the backup went separate ways, so nothing was overwritten. To go on with the data that is here, call cg.setUpBackup(); to go on with the backup instead, restore it once more. The one used last is usually the right one. What you do not choose is kept aside here too.',
  },
  olderStopped: {
    ko: '여기 데이터가 백업 파일보다 새것이라 아무것도 바꾸지 않았어요. 다만 다른 컴퓨터가 이 데이터로 이어 쓰고 있어요. 여기서 쓰려면 cg.takeOver()를 부르세요.',
    en: 'The data here is newer than the backup file, so nothing was changed. But another machine goes on with this data. To go on here, call cg.takeOver().',
  },
  fileFirst: {
    ko: '이 계약의 데이터가 아직 백업 파일에 없어서 보내지 않았어요. cg.makeBackup()이 준 파일을 다른 곳에 저장하고 요청을 다시 부르세요.',
    en: 'This request was not sent, because the data of this contract is in no backup file yet. Save the file of cg.makeBackup() somewhere else, and make the request again.',
  },
  fileUnsaved: {
    ko: '백업 파일을 저장하지 못해서 아무것도 바꾸지 않았어요. cg.setUpBackup()을 다시 불러 파일을 저장하세요.',
    en: 'The backup file could not be saved, so nothing was changed. Call cg.setUpBackup() again and save the file.',
  },
  fileNow: {
    ko: '이 요청이 담긴 백업 파일을 먼저 저장해야 해요. cg.setUpBackup()이 준 파일을 저장하세요. 그 파일을 받으면 요청이 바로 가고, 그 전에는 아무것도 보내지 않아요.',
    en: 'The backup file that holds this request has to be saved first. Save the file that cg.setUpBackup() gives: the request goes as soon as you have it, and nothing is sent before.',
  },
  unreadBeside: {
    ko: '백업 폴더에 지금 읽을 수 없는 백업 파일이 있어서 아무것도 보내거나 바꾸지 않았어요. 폴더가 아직 동기화되는 중이거나, 이 앱의 새 판이 만든 파일일 수 있어요. 다른 컴퓨터의 더 새로운 백업일 수도 있으니, 다른 컴퓨터에서도 썼다면 동기화가 끝난 뒤에 앱을 다시 켜세요. 아니라면 요청을 다시 불러 그 파일 없이 계속하세요.',
    en: 'There is a backup file in the backup folder that cannot be read now, so nothing was sent or changed. The folder may still be syncing, or a newer version of this app made the file. It can be a newer backup of another machine: if you used another one as well, wait until the folder is synced and start the app again. If not, make the request again to go on without that file.',
  },
  storeOff: {
    ko: '자동 백업을 껐어요. 올려 둔 백업은 그대로 남아 있지만 더는 새로 저장하지 않아요. 다시 켜려면 cg.setUpBackup()을 부르세요.',
    en: 'Automatic backup is off. The backup that is there stays but is no longer updated; call cg.setUpBackup() to switch it on again.',
  },
  'auto-backup-unavailable': {
    ko: '여기에는 폴더를 고르는 창이 없어요. 시작할 때 backupDir이나 backupStore를 주세요.',
    en: 'There is no window to choose a folder with here. Give backupDir or backupStore at the start.',
  },
  'backup-code-unconfirmed': {
    ko: '복구 코드를 적어 뒀는지 아직 확인하지 않았어요. 코드가 없으면 백업을 열 수 없으니 cg.setUpBackup()을 불러 확인하세요.',
    en: 'It has not been checked yet that somebody has the recovery code. Without the code the backup cannot be opened, so call cg.setUpBackup() and check it.',
  },
  'backup-without': {
    ko: '백업 없이 쓰고 있어요. 이 컴퓨터를 잃으면 데이터를 되찾을 수 없으니, 할 수 있을 때 cg.setUpBackup()을 부르세요.',
    en: 'You are going on without a backup. If this machine is lost its data cannot be brought back, so call cg.setUpBackup() when you can.',
  },
  'backup-forgotten': {
    ko: '올려 둔 백업을 저장소에서 지웠어요. 여기 데이터는 그대로지만 백업이 없으니 cg.setUpBackup()을 불러 새로 준비하세요.',
    en: 'Your backup was deleted from the store. The data here is unchanged but has no backup now, so call cg.setUpBackup() to set one up again.',
  },
  otherWay: {
    ko: '계속 이러면 백업을 두는 곳(backupDir이나 backupStore)이 붙어 있고 자리가 남았는지 봐 주세요. 백업 없이 보내려면 cg.continueWithout()을 부르세요.',
    en: 'If this goes on, check that the place of the backups (backupDir or backupStore) is there and has room. To send without a backup, call cg.continueWithout().',
  },
};

/** With recoveryCode nobody is asked for anything: each request that finds the backup not ready gets it ready (node.ts), so it is called again like one that could not be written now. */
const NOT_YET: Record<Lang, string> & { passes: true } = {
  ko: '백업이 아직 준비되지 않아서 이 요청은 보내지 않았어요. 지금 저절로 준비하고 있으니 잠시 뒤에 다시 부르세요. 계속 이러면 cg.setUpBackup()을 불러 보세요. 무엇이 막는지 말해 줘요.',
  en: 'This request was not sent, because the backup is not ready yet. It is being got ready by itself now, so make the request again in a little while. If this goes on, call cg.setUpBackup(): it says what is in the way.',
  passes: true,
};
export const WITH_CODE: Program = { ...PROGRAM, 'backup-first': NOT_YET, confirmFirst: NOT_YET };
