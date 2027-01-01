// call-guard/start/node: startCallGuard() for a Node app (a server, a worker, a script, CI). The same start path as in the browser, not
// a second one (INVARIANTS I222-I225): what a tab finds in the browser is made of files under one folder, for every process and worker
// thread that shares it. What differs is who "the person" is. In a browser somebody reads a code, writes it down and gives a part of it
// back. Here that is the operator, once: at a terminal, or as a secret the app is started with (recoveryCode). The rule stays the same:
// no request on private state leaves before a backup of it is somewhere else and somebody has the code.
//   <dir>/<name>-call-guard@<network>/journal, deploys, payments   the open requests   level    the official private state store
//                                    /copies   the second place of every value         locks    see filelocks.ts
//   <dir>/<name>-call-guard@<network>-aside.json   only after setAside() (aside.ts): which of these folders counts now (<name>-call-guard@<network>@1, ...)
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs';
import { cpus, totalmem } from 'node:os';
import path from 'node:path';
import { FileJournalStore, makeDir, syncDir } from '../src/journal/file.ts';
import { linkNew } from '../src/lock/lockfile.ts';
import { thisOwner } from '../src/lock/owner.ts';
import { causesOf } from '../src/core/errors.ts';
import { BUSY, type Liveness } from '../src/core/types.ts';
import { passwordOk } from '../portable/index.ts';
import { passwordForm } from '../src/core/password.ts';
import type { LockManagerLike, Vault } from '../vault/index.ts';
import { ownScreen } from './backup.ts';
import { startCallGuard, StartError, type Advice, type AdviceCode, type BackupNeed, type BackupScreen, type BackupStore, type Lang, type StartEnvironment, type StartOptions, type StartSession } from './index.ts';
import { textOf } from './advice.ts';
import { baseOf, leave } from './aside.ts';
import { drawCode, readCode } from './code.ts';
import { freshSalt, hasCopies, levelLock, oldRows, putBeside, small, readLevel } from './damage.ts';
import { fileLocks } from './filelocks.ts';
import { asideFile, fileCopies, backupsIn, folderStore, wroteIn, holdsData, levelIn, notNow, toldAtEnd, WrongPasswordError } from './files.ts';
import { oldNames, olderFolders, ownNames, rowsSay, type OldAt, type OldFound } from './older.ts';
import { PROGRAM, WITH_CODE } from './program.ts';
import { quietly } from './soon.ts';
import { terminalScreen } from './terminal.ts';

export * from './index.ts';
export { folderStore, terminalScreen, drawCode as newRecoveryCode };
/** The pieces, for who puts a vault together by hand (vault/README.md): the locks of several processes, the second place of every value, a Level folder that several processes use in turn. */
export { fileLocks, fileCopies, levelIn as fileLevel };

type Given = string | (() => string | Promise<string>);
export interface NodeStartOptions extends StartOptions {
  /** Where everything of this app is kept on this machine. A folder of its own on a disk that stays (not a container's own layer), shared by the processes of one app. */
  dir: string;
  /** What everything in `dir` is locked with: 16 characters or more, from a secret of the machine. Never changes for the same folder. The same letters typed in another Unicode form are the same password. */
  password: Given;
  /** Where the backups go: a folder on another disk, a mounted share. Or give backupStore. Only this folder itself is made, never the one it is in: while that is not there, the start warns (CALL_GUARD_BACKUP) and requests that need a backup wait (I556). */
  backupDir?: string;
  /**
   * The recovery code from a secret, for a program that has nobody to show one to. Make it once with `npx call-guard code` and keep it where the
   * backups are not. A new machine that is given the same code and the same backups goes on from the newest one by itself, before its first
   * request; a machine that was in use before never takes over from another one by itself (takeOver()).
   */
  recoveryCode?: Given;
  /** Where a code is shown once and asked back when there is no recoveryCode. Default: the terminal, when there is one. false: nowhere. */
  screen?: BackupScreen | false;
}
/** For tests and tools: StartEnvironment, and a look at the pieces before they are used. */
export type NodeEnvironment = StartEnvironment & { /** I431: how long a process waits for another one that prepares the backup of the folder (30 s). */ prepareMs?: number; wrap?: (made: StartEnvironment) => StartEnvironment };

const SAYS = {
  noPlace: {
    ko: "보내기 전에 백업을 둘 곳이 필요해요. backupDir에 다른 디스크의 폴더를 주거나 backupStore를 주세요. 잃어도 되는 데이터면 backup: 'remind'를 적으세요.",
    en: "Requests wait for a backup, and there is no place for one. Give backupDir (a folder on another disk) or backupStore. For data you can lose write backup: 'remind'.",
  },
  noCode: {
    ko: '복구 코드를 보여 줄 화면이 없어요. `npx call-guard code`로 코드를 한 번 만들어 비밀 저장소에 넣고 recoveryCode로 주세요. 터미널에서 한 번 켜서 적어 두어도 돼요.',
    en: 'There is no screen to show the recovery code on. Make one with `npx call-guard code`, keep it with your secrets and give it as recoveryCode. Or start the app once at a terminal and write the code down there.',
  },
  notACode: {
    ko: 'recoveryCode가 복구 코드가 아니에요. `npx call-guard code`가 준 것을 그대로 넣어 주세요.',
    en: 'recoveryCode is not a recovery code. Give exactly what `npx call-guard code` printed.',
  },
  noLinks: {
    ko: 'dir이 있는 디스크에는 요청을 안전하게 적어 둘 수 없어요(하드 링크가 안 되는 디스크예요. FAT, exFAT, 일부 공유 폴더가 그래요). 보낸 것은 없어요. dir을 이 컴퓨터의 보통 디스크로 바꿔 주세요.',
    en: 'The disk that dir is on cannot keep requests safely: it makes no hard links (FAT, exFAT and some shares do not). Nothing was sent. Give a dir on an ordinary disk of this machine.',
  },
  cannotWrite: {
    ko: 'dir에 쓸 수 없어요. 폴더의 주인과 권한, 디스크가 읽기 전용인지 봐 주세요. 보낸 것은 없어요.',
    en: 'dir cannot be written to. Check who owns the folder, its permissions, and whether the disk is read-only. Nothing was sent.',
  },
  placeAway: {
    ko: 'backupDir을 지금 쓸 수 없어요. 폴더를 새로 만들지 않았어요. 디스크나 공유 폴더가 붙어 있는지 봐 주세요. 백업을 기다리는 요청은 그 폴더를 쓸 수 있을 때까지 보내지 않아요.',
    en: 'backupDir cannot be used now, and no folder was made for it. Is the disk or the share it is on mounted? Requests that wait for a backup are not sent until it can be used.',
  },
  /** I584. */
  placeEmpty: {
    ko: 'backupDir에 이 기기가 넣어 둔 백업이 없어요. 폴더가 없거나 비어 있어요. 디스크나 공유 폴더가 안 붙어 있으면 이렇게 보여요. 그래서 아무것도 만들거나 쓰지 않았고, 백업을 기다리는 요청은 보내지 않아요. 디스크나 공유 폴더를 다시 붙이면 이어 가요. 백업 자리를 정말 바꿨거나 비웠으면, 이름이 다른 폴더를 backupDir로 주고 앱을 다시 켜세요.',
    en: 'The backup that this device put into backupDir is not there: the folder is missing or empty. That is how it looks when the disk or the share is not mounted. So nothing was made or written there, and requests that wait for a backup are not sent. Mount the disk or the share again and the app goes on. If the place for backups really was changed or emptied, give a folder with another name as backupDir and start the app again.',
  },
  placeMade: {
    ko: 'backupDir이 없어서 새로 만들었어요. 전에 쓰던 폴더라면 디스크나 공유 폴더가 붙어 있는지 봐 주세요.',
    en: 'backupDir was not there, so it was made now. If it was in use before, is the disk or the share it is on mounted?',
  },
  /** I760. */
  unread: {
    ko: 'backupDir에 지금 읽을 수 없는 백업 파일이 있어요. 폴더가 아직 동기화되는 중이거나, 파일이 깨졌거나, 이 앱의 새 판이 만든 파일일 수 있어요. 이 기기는 읽을 수 있는 가장 새 백업에서 이어 가요. 읽을 수 있는 백업이 없으면 가져온 데이터도 없어요. 그 파일이 더 새것일 수 있으니, 다른 기기에서도 썼다면 요청을 보내기 전에, 그리고 --new로 새로 참여하기 전에 그 파일부터 살펴봐 주세요. 첫 요청은 이 일로 한 번 멈추고(backup-gap), 다시 부르면 그 파일 없이 나가요:',
    en: 'There is a backup file in backupDir that cannot be read now. The folder may still be syncing, the file may be damaged, or a newer version of this app made it. This device goes on from the newest backup that can be read; if there is none, no data was brought here. That file can be a newer one: if another device was used, look at it before you send requests, and before you join as new (--new). The first request stops once for this (backup-gap); made again, it goes without that file:',
  },
  /** I760. */
  left: {
    ko: '이 기기는 예전 백업에서 이어 가요. 그 백업을 만든 기기가 그 뒤로는 여기에 백업하지 않아요. 그 기기의 다른 백업 파일이 있으면 요청을 보내기 전에 cg.restoreBackup()으로 복구하세요. 첫 요청은 이 일로 한 번 멈춰요(backup-gap).',
    en: 'This device goes on from an old backup: the device that made it does not back up here any more. If you have another backup file of that device, restore it with cg.restoreBackup() before you send requests. The first request stops once for this (backup-gap).',
  },
  sameDisk: {
    ko: 'backupDir이 dir과 같은 디스크에 있어요. 디스크가 고장 나면 둘 다 잃어요. 다른 디스크나 공유 폴더인지, 붙어 있는지 봐 주세요.',
    en: 'backupDir is on the same disk as dir: if that disk breaks, both are gone. Is it meant to be another disk or a share, and is that mounted?',
  },
  /** I431. */
  preparing: {
    ko: '이 폴더를 함께 쓰는 다른 프로세스가 백업을 준비하고 있어요. 그쪽 터미널이 복구 코드를 묻고 있으면 거기서 답해 주세요. 그동안 이 프로세스의 요청은 보내지 않아요.',
    en: 'Another process that shares this folder is setting up the backup. If its terminal asks for the recovery code, answer there. Until then this process sends no requests.',
  },
  otherCode: {
    ko: '이 폴더의 백업은 다른 복구 코드로 잠겨 있어요. 처음에 쓰던 코드를 recoveryCode로 주세요. 코드는 바꿀 수 없어요.',
    en: 'The backups of this folder are locked with another recovery code. Give the one it was started with as recoveryCode. A code cannot be changed.',
  },
  otherPassword: {
    ko: '이 폴더는 다른 비밀번호로 잠겨 있어요. 처음에 쓰던 비밀번호를 주세요. 지운 것은 없어요.',
    en: 'This folder is locked with another password. Give the one it was started with. Nothing was removed.',
  },
  /** I305. */
  damaged: {
    ko: 'dir에 저장된 것이 깨져서 읽을 수 없어요. 지운 것은 없어요.',
    en: 'What is stored in dir is damaged and cannot be read. Nothing was removed.',
  },
  whichFolder: {
    ko: 'dir의 -aside.json 파일을 읽을 수 없어요. 어느 폴더를 쓰는지 적은 파일이에요. 백업해 둔 것이 있으면 되돌려 놓고, 처음 폴더로 이어 가도 되면 지우고 다시 켜세요.',
    en: 'The -aside.json file in dir cannot be read. It says which folder there counts. Put it back if you have a copy of it, or remove it to go on with the first folder, and start again.',
  },
  mended: {
    ko: 'dir의 파일이 깨져 있어서, 같은 데이터가 있는 다른 쪽에서 다시 채웠어요. 디스크를 살펴봐 주세요. 깨진 폴더는 그대로 옮겨 두었어요:',
    en: 'A file in dir was damaged, and what it held was filled again from the other place that has the same data. Look at the disk. The damaged folder was kept as it is:',
  },
  entry: {
    ko: '적어 둔 지난 요청의 기록이 깨져서 읽을 수 없어요. 그 요청이 됐는지 알 수 없어서 새 요청을 보내지 않아요. 지운 것은 없어요. 백업이 있으면 이 결과의 acknowledge()를 한 번 부르고 앱을 다시 켜세요. 이 폴더는 그대로 두고, 같은 recoveryCode의 백업에서 이어 가요. 백업이 없으면 부르지 마세요.',
    en: 'The record of an earlier request is damaged and cannot be read. Nobody can tell what became of it, so no new request is sent. Nothing was removed. If there is a backup, call acknowledge() of this result once and start the app again: this folder stays as it is, and with the same recoveryCode the app goes on from the backup. Without a backup do not call it.',
  },
  notStarted: {
    ko: '시작하지 못했어요. 저장된 데이터는 바뀌지 않았어요. 다시 켜 보고, 또 같으면 이 오류의 cause를 봐 주세요.',
    en: 'This program could not start. What it has stored did not change. Start it again; if it says the same, look at the cause of this error.',
  },
  noStorage: {
    ko: 'dir이 있는 디스크에서 읽거나 쓸 수 없어서 멈췄어요. 보낸 것은 없어요. 디스크와 폴더의 권한을 보고, dir은 지우지 말고 다시 켜세요. 까닭은 이 오류의 cause에 있어요.',
    en: 'The disk that dir is on could not be read or written, so this was stopped and nothing was sent. Check the disk and the permissions of the folder, do not remove dir, and start again. The cause of this error says why.',
  },
  lostPassword: { ko: '잃어버렸으면 되찾을 수 없어요.', en: 'If it is lost, nobody can bring it back.' },
  /** I245, instead of the button "OK": after the sentence that says what is so. */
  aside: {
    ko: '새로 시작하려면 이 오류의 setAside()를 한 번 부르고 앱을 다시 켜세요(또는 dir을 새 폴더로 바꾸세요). 이 폴더는 그대로 두고, 같은 recoveryCode의 백업이 있으면 거기서 이어 가요.',
    en: 'To start afresh call setAside() of this error once and start the app again (or give a new folder as dir). This folder stays as it is, and with the same recoveryCode the app goes on from the backup if there is one.',
  },
  asideReset: {
    ko: '먼저 indexerUri가 맞는지 봐 주세요. 네트워크가 정말 새로 만들어졌으면 이 오류의 setAside()를 한 번 부르고 앱을 다시 켜세요(또는 dir을 새 폴더로 바꾸세요). 이 폴더는 그대로 두고 새로 시작해요.',
    en: 'First check indexerUri. If the network really was made anew, call setAside() of this error once and start the app again (or give a new folder as dir). This folder stays as it is, and the app starts afresh.',
  },
  /** I388: with the folder. */
  oldStore: {
    ko: '이 앱이 call-guard 없이 이 계약에 쓰던 데이터가 있는데, 이 판은 그 데이터를 옮겨 오지 못해서 계약에 연결하지 않았어요. 보낸 것도 바꾸거나 지운 것도 없고, 앱의 예전 판은 그 데이터를 그대로 쓸 수 있어요. 그 데이터를 안 써도 되는 것이 분명할 때만 startAsNewBeside에 그 이름을 적고 다시 켜세요. 그러면 그 폴더는 그대로 두고, 이 계약에는 처음부터 참여하게 돼요:',
    en: 'There is data here that this app used with this contract without call-guard, and this version cannot bring it over, so it did not connect to the contract. Nothing was sent, changed or removed, and the older version of the app can still use that data. Only when it is certain that the data may stay unused, give its name in startAsNewBeside and start again: the folder stays as it is, and the contract is joined from nothing:',
  },
  /** I390: with the folder. */
  oldStoreUnread: {
    ko: '이 앱(또는 다른 앱)이 call-guard 없이 쓰던 저장소가 있는데, 이 계약의 데이터가 거기 있는지 확인하지 못해서 계약에 연결하지 않았어요. 보낸 것도 바꾸거나 지운 것도 없어요. 그 저장소가 이 앱의 것이 아니거나 그 데이터를 안 써도 되는 것이 분명할 때만 startAsNewBeside에 그 이름을 적고 다시 켜세요. 그 폴더는 그대로 둬요:',
    en: 'There is a store here that this app (or another one) used without call-guard, and it could not be checked whether data of this contract is in it, so it did not connect to the contract. Nothing was sent, changed or removed. Only when it is certain that the store is not this app\'s, or that its data may stay unused, give its name in startAsNewBeside and start again. The folder stays as it is:',
  },
  /** I331: with the folder it was found in, and how to go on. */
  older: {
    ko: '이 앱의 예전 판(0.2.0보다 앞선 call-guard)이 저장한 데이터가 있는데, 이 판은 그 데이터를 읽을 수 없어요. 보낸 것도 바꾸거나 지운 것도 없어요. 그 데이터의 일은 예전 판으로 끝내세요. 새로 시작해도 되면 이 오류의 setAside()를 한 번 부르고 앱을 다시 켜세요. 그 폴더는 그대로 둬요:',
    en: 'There is data here that an older version of this app saved (call-guard before 0.2.0), and this version cannot read it. Nothing was sent, changed or removed. Finish what is in it with the older version. If the app can start afresh, call setAside() of this error once and start it again. The folder stays as it is:',
  },
  asideBack: {
    ko: '그 데이터로 돌아가려면 이 오류의 setAside()를 한 번 부르고 앱을 다시 켜세요. 지우는 것은 없어요.',
    en: 'To go back to it call setAside() of this error once and start the app again. Nothing is removed.',
  },
  weakPassword: {
    ko: '비밀번호가 약해요. 16자 이상으로, 대문자·소문자·숫자·기호 가운데 셋 이상을 섞고, 같은 글자나 이어지는 글자를 넷 이상 잇지 마세요.',
    en: 'The password is too weak: 16 characters or more, three of upper case, lower case, digits and signs, and no four equal or consecutive ones in a row.',
  },
} satisfies Record<string, Record<Lang, string>>;

/** One lock per private state, held by whoever is at work on it (as lock/weblocks.ts): who gets it knows that nobody else is. */
const livenessOf = (locks: LockManagerLike): Liveness => ({
  me: thisOwner, alive: () => false,
  withLock: (key, fn) => locks.request(`call-guard:${key}`, { ifAvailable: true }, (lock): any => (lock ? fn() : BUSY)),
});
const inside = (a: string, b: string) => { const r = path.relative(b, a); return r === '' || (!r.startsWith('..') && !path.isAbsolute(r)); };
const valueOf = async (g: Given | undefined): Promise<string | undefined> => (typeof g === 'function' ? g() : g);

/**
 * startCallGuard() in Node: `const cg = await startCallGuardNode({ providers, name, indexerUri, dir, password, backupDir, recoveryCode })`. The
 * session is the same one. A program that ends by itself calls `await cg.close()` at its end.
 */
export async function startCallGuardNode(opts: NodeStartOptions, env: NodeEnvironment = {}): Promise<StartSession> {
  if (!opts || typeof opts !== 'object') throw new Error('call-guard/start/node: startCallGuardNode({ providers, name, indexerUri, dir, password })');
  { const app = opts; opts = { ...app, onBackupNeeded: quietly(app.onBackupNeeded, app) } as typeof opts; } // I346
  // I335: whatever step of the start it was, a disk that did not answer is said as that, and nothing about what is on it
  try { return await started(opts, env); } catch (e) {
    if (e instanceof StartError || (e as Error | null)?.message?.startsWith('call-guard/start/node:') || !causesOf(e).some((x) => ofDisk(x))) throw e; const lang = langOf(opts);
    throw new StartError({ kind: 'show', code: 'storage-unavailable', text: SAYS.noStorage[lang] }, e);
  }
}
const langOf = (opts: NodeStartOptions): Lang => opts.lang ?? (String((globalThis as any).navigator?.language ?? 'en').toLowerCase().startsWith('ko') ? 'ko' : 'en');
/** An error of the file system, or of LevelDB. */
const ofDisk = (x: unknown): boolean => { const { syscall, code } = x as { syscall?: unknown; code?: unknown }; return (typeof syscall === 'string' && !['connect', 'getaddrinfo'].includes(syscall)) || code === 'LEVEL_IO_ERROR'; };
/** These say that dir is not one to write in. Any other error (EIO, EMFILE, ENOSPC …) says only that it did not work now. */
/** What waiting does not mend (I556). */
const NEVER_A_FOLDER = new Set(['ENOTDIR', 'ENAMETOOLONG', 'EINVAL', 'ELOOP']);
/** I584. */
class PlaceEmpty extends Error { constructor(at: string) { super(`call-guard/start/node: the backup that was put into ${at} is not there: the folder is missing or empty, as where a disk or a share is not mounted`); this.name = 'PlaceEmpty'; } }
const NOT_OURS = new Set(['EACCES', 'EPERM', 'EROFS', 'ENOTDIR', 'ENOENT', 'EEXIST', 'ENAMETOOLONG']);
/** I902: the id the system gave this machine; without one (macOS, Windows, a bare container) the kind of its processor and its memory. Not its name: a container has another one each time. */
const nodeMachine = (): string => {
  for (const f of ['/etc/machine-id', '/var/lib/dbus/machine-id']) try { const id = readFileSync(f, 'utf8').trim(); if (id) return `id ${id}`; } catch { /* none */ }
  return `${process.platform} ${process.arch} ${cpus()[0]?.model ?? ''} ${cpus().length} ${totalmem()}`;
};
async function started(opts: NodeStartOptions, env: NodeEnvironment): Promise<StartSession> {
  const { dir, password: given, backupDir, recoveryCode, screen: asked, ...rest } = opts, { wrap, prepareMs = 30_000, ...own } = env;
  if (typeof dir !== 'string' || !dir) throw new Error('call-guard/start/node: dir (the folder everything is kept in) is required');
  if (typeof opts.name !== 'string' || !/^[A-Za-z0-9._-]{1,64}$/.test(opts.name)) throw new Error('call-guard/start: name must be 1-64 letters, digits, ".", "_" or "-"');
  const networkId = opts.providers?.config?.networkId; if (typeof networkId !== 'string' || !networkId) throw new Error('call-guard/start: providers.config.networkId is required (midnight-js MidnightConfig)');
  if (backupDir !== undefined && (typeof backupDir !== 'string' || !backupDir)) throw new Error('call-guard/start/node: backupDir must be a folder');
  if (backupDir !== undefined && opts.backupStore) throw new Error('call-guard/start/node: give backupDir or backupStore, not both');
  const lang = langOf(opts);
  const no = (what: keyof typeof SAYS, why: string, code: AdviceCode = 'app-config', cause?: unknown) => new StartError({ kind: 'show', code, text: SAYS[what][lang] }, new Error(why, { cause }));
  const unusable = (at: string, e: any) => (NOT_OURS.has(e?.code) ? no('cannotWrite', `${at}: ${e.message}`, 'app-config', e) : no('noStorage', `${at}: ${e?.message}`, 'storage-unavailable', e));
  const typed = await valueOf(given);
  if (typeof typed !== 'string' || !typed) throw new Error('call-guard/start/node: password is required (from a secret of this machine)');
  const password = passwordForm(typed); if (!(await passwordOk(password))) throw no('weakPassword', 'the password is refused by the policy of the official private state store');
  const first = opts.backup !== 'remind', wanted = await valueOf(recoveryCode), code = wanted === undefined || wanted === '' ? undefined : await readCode(wanted);
  if (code === null) throw no('notACode', 'recoveryCode cannot be read');
  if (first && !backupDir && !opts.backupStore && typeof opts.onBackupNeeded !== 'function') throw no('noPlace', 'neither backupDir nor backupStore');

  const aside = own.aside ?? asideFile(path.join(path.resolve(dir), `${baseOf(opts.name, networkId)}-aside.json`), SAYS), was = await aside.get().catch((e) => { throw e?.syscall ? unusable(dir, e) : no('whichFolder', e.message, 'unreadable', e); });
  const root = path.join(path.resolve(dir), baseOf(opts.name, networkId, was?.now)), at = (x: string) => path.join(root, x), probe = at(`.probe-${globalThis.crypto.randomUUID()}`);
  const before = oldNames(opts), cwd = process.cwd(), top = path.resolve(dir), places = () => [top, ...(() => { try { return readdirSync(top, { withFileTypes: true }).filter((x) => x.isDirectory()).map((x) => path.join(top, x.name)); } catch (e) { if (notNow(e)) throw e; return []; } })(), cwd];
  /** I388: the folders of the app before this version: what they hold of this contract. I702: thrown when one of them cannot be read just now and none that can be has anything: whether there is data is not known, and nobody has to decide that yet. */
  const older = async (of: OldAt): Promise<OldFound> => {
    const found: OldFound = { here: [], unsure: [] }, dirs = { here: [] as string[], unsure: [] as string[] }; let no: unknown;
    const now = async <T>(or: T, look: () => T | Promise<T>): Promise<T> => { try { return await look(); } catch (e) { if (!notNow(e)) throw e; no ??= e; return or; } }, all = await now([cwd], places);
    for (const n of before) { const says: string[] = []; for (const f of new Set(path.isAbsolute(n) ? [n] : all.map((p) => path.join(p, n)))) await now(undefined, async () => { if (holdsData(f)) { const s = rowsSay(await oldRows(f), of); says.push(s); if (s !== 'none') dirs[s].push(f); } }); if (says.includes('here')) found.here.push(n); else if (says.includes('unsure')) found.unsure.push(n); }
    // a folder of any other name right in these places counts only where a row of it names this contract (a big one is not a store of private states)
    const known = new Set([...before, ...(opts.startAsNewBeside ?? [])]), own_ = ownNames(opts.name, networkId), names = (p: string) => { try { return readdirSync(p, { withFileTypes: true }).filter((x) => x.isDirectory() && !known.has(x.name) && !known.has(path.join(p, x.name)) && !own_(x.name)).map((x) => path.join(p, x.name)); } catch (e) { if (notNow(e)) throw e; return []; } };
    // (where the program was started a folder that nobody named can be anything, a share that is long gone too: one that cannot be read stops nothing)
    const away_ = (p: string) => p === cwd && p !== top; for (const p of all) for (const f of await (away_(p) ? Promise.resolve().then(() => names(p)).catch(() => []) : now([], () => names(p)))) if (!found.here.includes(f)) { const has = async () => small(f) && rowsSay(await oldRows(f), of) === 'here'; if (await (away_(p) ? has().catch(() => false) : now(false, has))) { found.here.push(f); dirs.here.push(f); } }
    if (no && !found.here.length) throw new Error('call-guard/start/node: a folder in which this app may have kept data without call-guard cannot be read just now, so the contract was not joined; try again', { cause: no });
    const which = found.here.length ? 'here' : 'unsure'; return found[which].length ? { ...found, text: `${SAYS[which === 'here' ? 'oldStore' : 'oldStoreUnread'][lang]} ${dirs[which].join(', ')}` } : found;
  };
  if (!existsSync(root) && !existsSync(path.join(path.resolve(dir), baseOf(opts.name, networkId)))) { // I331
    const old = was ? undefined : olderFolders(opts.name, places(), path.join).find((x) => { try { return !!statSync(path.join(x, 'CURRENT')); } catch (e) { if (notNow(e)) throw e; /* I702: not read is not "none there" */ return false; } });
    if (old) throw new StartError({ kind: 'show', code: 'unreadable', text: `${SAYS.older[lang]} ${old}` }, new Error(`a version before 0.2.0 has left its store in ${old}`), () => { mkdirSync(top, { recursive: true, mode: 0o700 }); return leave(aside, null).go(); }); // (dir may not be there yet)
  }
  let used = existsSync(root), vault!: Vault;
  try { makeDir(root, 0o700); linkNew(probe, '', false); rmSync(probe, { force: true }); } // every entry and lock is made with link()
  catch (e: any) { throw e?.syscall === 'link' && e.code !== 'EIO' ? no('noLinks', `${root}: ${e.message}`, 'app-config', e) : unusable(root, e); }
  let store: BackupStore | undefined = opts.backupStore, look = async () => {};
  if (backupDir !== undefined) {
    const b = path.resolve(backupDir), data = path.resolve(dir), within = (real: string) => { if (inside(real, realpathSync(data)) || inside(real, data)) throw new Error('call-guard/start/node: backupDir is inside dir: whatever takes one takes the other'); };
    const warn = (what: 'sameDisk' | 'placeAway' | 'placeEmpty' | 'placeMade', more = '') => process.emitWarning(`call-guard: ${SAYS[what][lang]} (${b}${more})`, { code: what === 'sameDisk' ? 'CALL_GUARD_SAME_DISK' : 'CALL_GUARD_BACKUP' });
    const wrote = wroteIn(at('backup-places')); let seen = false, away = false;
    /**
     * I584: whether this device has put a backup in here that is not there now. A dir of a version before that says only that there was one, not where (Kept.there): it is taken for this folder, and noted so that another
     * name is another place from then on. undefined: not known before the store is open.
     */
    const lost = async (): Promise<boolean | undefined> => {
      const is = wrote.into(b); if (is !== 'never' || !used) return is === 'here'; if (!vault) return undefined;
      const k = await kept(); if (k?.there !== true) return false; wrote.add(b, ''); return true;
    };
    /**
     * I556: only the last folder of the path is ever made, so nothing is written under a share whose own folder is not there. One made later than at the first start is said: it may be the empty place of a share.
     * I584: asked before each use: a folder that has lost what this device put there is not made and not written into; it is away until it has a backup in it.
     */
    const ready = async () => {
      const has = backupsIn(b); let fresh = false;
      if (has !== 'some') {
        const gone = await lost(); if (gone === undefined) return;
        if (gone) { if (!away) warn('placeEmpty'); away = true; throw new PlaceEmpty(b); }
      }
      away = false; if (seen && has !== 'none') return;
      if (has === 'none') try { mkdirSync(b, { mode: 0o700 }); fresh = true; try { syncDir(path.dirname(b)); } catch { /* I782: as makeDir() */ } } catch (e: any) { if (e?.code !== 'EEXIST') throw e; }
      const real = realpathSync(b), { dev } = statSync(b); within(real); if (seen) return; seen = true;
      if (fresh && used) warn('placeMade');
      // (also when a share is not mounted: its empty mount point is a folder of the disk under it)
      if (dev === statSync(data).dev) warn('sameDisk');
    };
    within(b); // (by its name alone, also where it is not there)
    await (look = async () => {
      if (!seen && !away) try { await ready(); } catch (e: any) {
        if (e instanceof PlaceEmpty) return; // (it has said so)
        if (!e?.syscall || NEVER_A_FOLDER.has(e.code)) throw e?.syscall ? new Error(`call-guard/start/node: backupDir ${b} cannot be a folder`, { cause: e }) : e;
        used = away = true; warn('placeAway', `: ${e.message}`); // nothing goes before it is there: every use of it asks again
      }
    })();
    store = folderStore(b, ready, wrote);
  }
  const locks = own.locks ?? fileLocks(at('locks')); let copies = fileCopies(at('copies'), password);
  // I305: which of the two places of every value can be read. One process of the folder at a time
  const away = (why: StartError, ...more: string[]) => new StartError({ ...why.advice, text: [why.advice.text, ...more, SAYS.aside[lang]].join(' ') }, why.cause, leave(aside, was).go);
  const mended = (dir: string) => process.emitWarning(`call-guard: ${SAYS.mended[lang]} ${putBeside(dir)}`, { code: 'CALL_GUARD_DAMAGED' });
  const folder = path.join(at('level'), baseOf(opts.name, networkId)); // (what startCallGuard() calls its store here: the set is in root)
  await locks.request(levelLock(folder), { mode: 'exclusive' }, async () => {
    const e: any = await copies.ready().then(() => undefined, (x) => x), level = own.levelFactory ? { opens: async () => false } as Awaited<ReturnType<typeof readLevel>> : await readLevel(folder, e !== undefined);
    if (e !== undefined) {
      if (e.syscall) throw no('noStorage', `${at('copies')}: ${e.message}`, 'storage-unavailable', e);
      if (!level.broken && await level.opens(password)) { mended(at('copies')); copies = fileCopies(at('copies'), password); await copies.ready(); }
      else if (e instanceof WrongPasswordError) throw away(no('otherPassword', 'the password does not open this folder', 'device-secret-changed', e), SAYS.lostPassword[lang]);
      else throw away(no('damaged', 'neither of the two places can be read', 'unreadable', e));
    }
    if (level.broken) { if (!hasCopies(at('copies'))) throw away(no('damaged', 'the store is broken and has no second copies', 'unreadable', level.broken)); mended(folder); }
    for (const x of ['journal', 'deploys', 'payments']) freshSalt(at(x)); // (in here: one that waited must not take away the salt the one before it has just drawn)
  });
  const journal = (x: string) => new FileJournalStore(at(x), password, { lock: (key, fn) => locks.request(`journal:${x}:${key}`, {}, fn) }); // I282: one lock counts, the system's
  const atEnd = toldAtEnd(at('told')), ended = atEnd.before(); // I722
  const made: StartEnvironment = {
    ...(ended.length ? { toldBefore: ended } : {}), owes: atEnd.owes,
    journal: journal('journal'), deployJournal: journal('deploys'), transferJournal: journal('payments'),
    older, copies, locks, liveness: livenessOf(locks), levelFactory: (db) => levelIn(path.join(at('level'), db), locks), password: () => password, aside, program: code && store ? WITH_CODE : PROGRAM, ...(code ? { code } : {}), ...own,
  };
  made.machine ??= nodeMachine;
  made.anew ??= async () => { if (performance.now() - looked > 1_000 && await isNew()) await prepare().catch(() => null); }; // I860 (not right after the start or the last look: a slow place would be waited for twice)
  const pieces = wrap ? wrap(made) : made;

  let cg!: StartSession, go = () => {}, silent = false, /** I860: when the place was last looked at for a new machine. */ looked = Infinity, odd = async (): Promise<readonly string[]> => [];
  /** What start/backup.ts keeps (Kept): only read here (but for I860). */
  type Notes = { code?: string; restoring?: { code: string }; place?: string; there?: unknown; confirmed?: unknown; other?: string; without?: string; sent?: readonly string[]; holds?: unknown; past?: unknown };
  const kept = () => vault.record<Notes>('backup');
  const isReady = (k: Awaited<ReturnType<typeof kept>>) => !!k?.without || (!!k?.code && !!k.place && k.confirmed === true);
  const terminal = asked === undefined && process.stdin.isTTY && process.stdout.isTTY ? terminalScreen({ lang }) : undefined, screen = asked || terminal;
  const byItself = !!store && (!!code || !!(screen?.showCode && screen.ask));
  let running: Promise<Advice | null> | undefined;
  /**
   * Somebody else goes on with this account, and this machine was in use: only takeOver() goes on here. One that never got as far as its first request (`confirmed`) is a new
   * machine that was cut off while it took over the backup: it finishes that.
   */
  const passedOn = (k: Awaited<ReturnType<typeof kept>>) => !!k?.other && k.confirmed === true;
  /**
   * I860: the backup is set up with the code of the secret, and this machine has had nothing since: no data or signing key (a removed or damaged one counts), no request, no backup put there or taken from there. Then it is a new machine
   * still, whatever its first start found: the place can have been the empty one of a share that was not mounted. What cannot be read is no "nothing".
   */
  const unused = (k: Notes | null) => !!code && !!store && isReady(k) && !k!.without && !k!.restoring && !k!.there && !k!.holds && !k!.past && !k!.sent?.length;
  const isNew = async (): Promise<boolean> => {
    try {
      if (!unused(await kept()) || (await vault.held()).length) return false; const { entries, unreadable } = await vault.list(); if (entries.length || unreadable.length) return false;
      return (await Promise.all([pieces.journal, pieces.deployJournal, pieces.transferJournal].map((j) => j?.list()))).every((l) => !l || !(l.entries.length + l.unreadable.length));
    } catch { return false; }
  };
  /** I431: the one before may stand at a terminal for as long as its person likes: whoever waits says so after prepareMs, and asks again at its next request. */
  const alone = async (fn: () => Promise<Advice | null>): Promise<Advice | null> => {
    for (const end = performance.now() + prepareMs; ;) {
      let had = false; const r = await (pieces.locks ?? locks).request('call-guard-node:prepare', { ifAvailable: true }, async (lock) => { had = !!lock; return lock ? fn() : null; }); if (had) return r;
      if (performance.now() > end) return { kind: 'show', code: 'backup-first', text: SAYS.preparing[lang] } as Advice; await new Promise((r) => setTimeout(r, 100));
    }
  };
  /** Does what the button of a backup screen does, with the code of the secret or at the terminal; one process of the folder at a time, and whoever waited finds it done. null: a request can go. */
  const prepare = (): Promise<Advice | null> => (running ??= alone(async () => {
    // I860: as before its first start: so whatever is in the way now, or cuts this off, is what it is for a machine that starts for the first time
    if (await isNew()) await vault.record<Notes>('backup', (c) => { if (!unused(c)) return undefined; const { confirmed: _, place: __, ...rest } = c!; return rest; });
    const k = await kept(); if (isReady(k) && !k?.other) return null;
    if (passedOn(k)) return { kind: 'show', code: 'changed-elsewhere', text: '' } as Advice;
    const r = await cg.setUpBackup({ itself: () => process.emitWarning(`call-guard: ${SAYS.left[lang]}`, { code: 'CALL_GUARD_BACKUP' }) } as object); return r.ok && r.confirmed ? null : r.advice;
  }).finally(() => { running = undefined; looked = performance.now(); }));
  const needed = (need: BackupNeed) => { if (!byItself) return opts.onBackupNeeded?.(need); void prepare().then((why) => { if (why) opts.onBackupNeeded?.(why.text ? { advice: why } : need); }, () => opts.onBackupNeeded?.(need)); };

  /** The words for a page fit no program. */
  const here = (e: unknown): unknown => { const what = e instanceof StartError && !e.setAside ? ({ 'start-failed': 'notStarted', 'storage-unavailable': 'noStorage' } as const)[e.advice.code as 'start-failed'] : undefined; return what ? new StartError({ ...(e as StartError).advice, text: SAYS[what][lang] }, (e as StartError).cause) : e; };
  cg = await startCallGuard({ ...rest, lang, ...(store ? { backupStore: store } : {}), ...(first ? { onBackupNeeded: needed } : {}) }, { ...pieces, handed: (then, quiet, files) => { go = then; silent = quiet; odd = files; }, store: (v) => { vault = v; return pieces.store?.(v) ?? v; } }).catch((e) => { throw here(e); });
  if (byItself) { // what setUpBackup() is here, for prepare() and for who calls it because a sentence says so: the place of the start, and the code of the secret confirms itself
    const setUp = cg.setUpBackup;
    cg.setUpBackup = async (o) => {
      const r = await setUp({ with: 'store', ...(code ? {} : ownScreen(screen as BackupScreen)), ...(o && ownScreen(o)) }); if (!r.ok || r.confirmed || !code) return r;
      const c = await cg.confirmCode(code); return c.ok ? { ...r, confirmed: true, advice: c.advice } : { ok: false, advice: c.advice };
    };
  }
  try {
    await look(); // (I584: what the first look could not tell before the store was open)
    const k = await kept(), has = k?.code ?? k?.restoring?.code;
    if (code && has && has !== code) throw no('otherCode', 'recoveryCode is not the code of this folder', 'backup-code-wrong');
    if ((!isReady(k) && !passedOn(k)) || await isNew()) {
      if (byItself) { const why = silent ? { text: textOf('network-down', lang) } /* I301: it would only wait once more */ : await prepare(); if (why) process.emitWarning(`call-guard: ${why.text}`, { code: 'CALL_GUARD_BACKUP' }); } // (a store that is not there now: tried again at the first request)
      else if (first && typeof opts.onBackupNeeded !== 'function') throw no('noCode', 'no recoveryCode, no terminal and no onBackupNeeded');
    }
    if (!silent) { const x = await odd(); if (x.length) process.emitWarning(`call-guard: ${SAYS.unread[lang]} ${x.map((n) => path.join(path.resolve(backupDir ?? ''), n)).join(', ')}`, { code: 'CALL_GUARD_BACKUP' }); } // I760: at each start, until a request was stopped for it
  } catch (e) { cg.stop(); throw e; }
  looked = performance.now();
  if (ended.length) void Promise.all([pieces.journal!, pieces.deployJournal!].map((j) => j.list())).then((l) => { if (!l.some((x) => x.unreadable.length)) atEnd.clear(new Set(l.flatMap((x) => x.entries.map((e) => e.id)))); }).catch(() => {}); // (else the next start does it)
  setTimeout(go, 0); return cg;
}
