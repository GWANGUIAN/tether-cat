import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { RoomService } from '@tethercat/core';
import { isNewerVersion, type UpdateClient } from '@tethercat/link';
import { tr } from '@tethercat/i18n';
import { AppErrorException, createAppError } from '@tethercat/protocol';
import type { Release } from '@tethercat/protocol/relay';
import type { AppState } from '../../shared/app-state.js';
import type { Platform } from '../platform/index.js';
import type { DiagnosticLog } from '../diagnostic-log.js';
import type { DesktopShell } from '../shell/desktop-shell.js';
import { downloadFile, matchesFile } from './download-file.js';

/** 켜고 바로 확인하면 중계 서버에 연결하는 일과 겹칩니다. */
const FIRST_CHECK_MS = 60_000;
const CHECK_INTERVAL_MS = 6 * 60 * 60_000;

export interface UpdateServiceOptions {
  /** 이 컴퓨터에 맞는 설치 파일입니다. 없으면 확인하지 않습니다. */
  releaseFile: Platform['releaseFile'];
  /** 지금 설치된 버전 */
  version: string;
  /** 설치 파일을 받아 두는 폴더 */
  dir: string;
  /** 중계 서버에 등록하지 않았으면 `undefined`입니다. */
  client: () => Pick<UpdateClient, 'readRelease' | 'downloadRequest'> | undefined;
  rooms: Pick<RoomService, 'work'>;
  shell: Pick<DesktopShell, 'installUpdate'>;
  /** 되돌릴 수 있게 DB를 복사합니다. */
  backUp: () => void;
  log: Pick<DiagnosticLog, 'write' | 'writeError'>;
  onChange: () => void;
}

/**
 * 새 버전을 확인하고, 사용자가 누르면 받아서 설치 파일을 엽니다. 서명한 정보에 적힌 크기와 해시가 맞는 파일만
 * 실행합니다. 하던 작업이 있으면 설치하지 않습니다.
 */
export class UpdateService {
  readonly #options: UpdateServiceOptions;
  #state: AppState['update'];
  #release: Release | undefined;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #download: AbortController | undefined;

  constructor(options: UpdateServiceOptions) {
    this.#options = options;
    this.#state = { status: options.releaseFile ? 'idle' : 'unsupported' };
  }

  get state(): AppState['update'] {
    return this.#state;
  }

  start(): void {
    // 설치를 마쳤거나 받다가 끝난 파일입니다.
    rmSync(this.#options.dir, { recursive: true, force: true });
    if (this.#options.releaseFile) this.#schedule(FIRST_CHECK_MS);
  }

  stop(): void {
    clearTimeout(this.#timer);
    this.#download?.abort();
  }

  async check(): Promise<void> {
    if (['unsupported', 'checking', 'downloading', 'ready'].includes(this.#state.status)) return;
    const { client: findClient, version, log, releaseFile } = this.#options;
    this.#set({ status: 'checking' });
    try {
      const client = findClient();
      if (!client)
        throw failure(
          tr(
            '중계 서버에 등록하면 업데이트를 확인할 수 있습니다.',
            'Register with the relay server to check for updates.',
          ),
        );
      const release = await client.readRelease();
      log.write('update.checked', { version: release?.version });
      // 이 컴퓨터에 맞는 파일이 없는 버전은 알리지 않습니다.
      const isNewer =
        releaseFile !== undefined &&
        release?.files[releaseFile] !== undefined &&
        isNewerVersion(release.version, version);
      this.#release = isNewer ? release : undefined;
      this.#set(
        isNewer
          ? { status: 'available', version: release.version, notes: notesOf(release) }
          : { status: 'current' },
      );
    } catch (error) {
      this.#fail(error, tr('업데이트를 확인하지 못했습니다.', 'Couldn’t check for updates.'));
    }
  }

  async download(): Promise<void> {
    const release = this.#release;
    const client = this.#options.client();
    const { dir, log, releaseFile } = this.#options;
    const file = releaseFile && release?.files[releaseFile];
    if (!file || !client) return;
    if (['downloading', 'ready'].includes(this.#state.status)) return;
    const { version } = release;
    const download = new AbortController();
    this.#download = download;
    this.#set({ status: 'downloading', version, percent: 0 });
    try {
      mkdirSync(dir, { recursive: true });
      await downloadFile({
        request: client.downloadRequest(releaseFile, version),
        file,
        target: join(dir, file.name),
        signal: download.signal,
        onProgress: (percent) => this.#set({ status: 'downloading', version, percent }),
      });
      log.write('update.downloaded', { version });
      this.#set({ status: 'ready', version, notes: notesOf(release) });
    } catch (error) {
      this.#fail(
        error,
        tr(
          '새 버전을 받지 못했습니다. 인터넷 연결을 확인해 주세요.',
          'Couldn’t download the new version. Check your internet connection.',
        ),
      );
    }
  }

  /** 앱을 끝내고 설치 파일을 엽니다. */
  async install(): Promise<void> {
    const release = this.#release;
    const { dir, shell, backUp, log, releaseFile } = this.#options;
    const file = releaseFile && release?.files[releaseFile];
    if (!file || this.#state.status !== 'ready') return;
    this.#assertIdle();
    const installer = join(dir, file.name);
    // 받은 뒤에 다른 프로그램이 바꿨을 수 있어 실행하기 직전에 다시 확인합니다.
    if (!(await matchesFile(installer, file))) {
      const error = failure(
        tr(
          '받은 파일이 바뀌어 설치하지 않았습니다. 다시 받아 주세요.',
          'The downloaded file changed, so it wasn’t installed. Please download it again.',
        ),
      );
      this.#fail(error, error.appError.message);
      return;
    }
    // 확인하는 동안 폰에서 작업을 시작했을 수 있습니다.
    this.#assertIdle();
    backUp();
    log.write('update.installing', { version: release.version });
    shell.installUpdate(installer);
  }

  #assertIdle(): void {
    const { running, queued, paused } = this.#options.rooms.work();
    if (running + (paused ? 0 : queued) === 0) return;
    throw failure(
      tr('진행 중인 작업이 끝난 뒤에 설치해 주세요.', 'Install it after the running tasks finish.'),
    );
  }

  #schedule(delay: number): void {
    this.#timer = setTimeout(() => {
      void this.#checkQuietly().finally(() => this.#schedule(CHECK_INTERVAL_MS));
    }, delay);
    this.#timer.unref();
  }

  /** 저절로 확인하다 실패한 것은 알리지 않습니다. 다음에 다시 확인합니다. */
  async #checkQuietly(): Promise<void> {
    if (!this.#options.client()) return;
    const before = this.#state;
    await this.check();
    if (this.#state.status === 'failed') this.#set(before);
  }

  #fail(error: unknown, message: string): void {
    this.#options.log.writeError('update.failed', error);
    this.#set({
      status: 'failed',
      message: error instanceof AppErrorException ? error.appError.message : message,
    });
  }

  #set(state: AppState['update']): void {
    this.#state = state;
    this.#options.onChange();
  }
}

const failure = (message: string) =>
  new AppErrorException(createAppError('INVALID_INPUT', message));

const notesOf = ({ notes, notesEn }: Release): string => tr(notes, notesEn ?? notes);
