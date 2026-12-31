import { errorMessage } from '@tethercat/chat';
import { Observable, type RelayFeatures } from '@tethercat/client';
import { isNewerVersion } from '@tethercat/link';
import { tr } from '@tethercat/protocol';
import type { Release } from '@tethercat/protocol/relay';
import type { Updater } from '../../platform/index.js';

const CHECK_INTERVAL_MS = 6 * 60 * 60_000;

export type UpdateState =
  | { status: 'idle' | 'checking' | 'current' }
  | { status: 'available'; version: string; notes: string }
  | { status: 'downloading'; version: string; percent: number }
  /** 받아서 확인까지 마쳤습니다. `isBlocked`면 설치를 허용해야 합니다. */
  | { status: 'ready'; version: string; isBlocked: boolean }
  | { status: 'failed'; message: string };

/** 새 버전을 확인하고, 사용자가 누르면 받아 설치 화면을 엽니다. PC와 연결되지 않아도 됩니다. */
export class PhoneUpdate {
  readonly state = new Observable<UpdateState>({ status: 'idle' });
  readonly installedVersion = new Observable<string | undefined>(undefined);
  readonly #updater: Updater;
  readonly #link: () => RelayFeatures['updates'] | undefined;
  #release: Release | undefined;
  /** 새 버전을 알려 준 중계 서버입니다. 다른 서버에는 그 파일이 없을 수 있어 여기서 받습니다. */
  #source: RelayFeatures['updates'] | undefined;
  #checkedAt = 0;

  constructor(updater: Updater, link: () => RelayFeatures['updates'] | undefined) {
    this.#updater = updater;
    this.#link = link;
  }

  /** 앱을 켜거나 다시 열 때 부릅니다. 확인한 지 얼마 안 됐으면 넘어가고, 실패해도 알리지 않습니다. */
  async checkQuietly(): Promise<void> {
    if (Date.now() - this.#checkedAt < CHECK_INTERVAL_MS) return;
    const before = this.state.get();
    await this.check();
    if (this.state.get().status === 'failed') this.state.set(before);
  }

  async check(): Promise<void> {
    if (['checking', 'downloading', 'ready'].includes(this.state.get().status)) return;
    this.state.set({ status: 'checking' });
    try {
      const version = await this.#updater.version();
      const source = this.#link();
      this.installedVersion.set(version);
      const release = await source?.readRelease();
      this.#checkedAt = Date.now();
      this.#source = source;
      this.#release = release && isNewerVersion(release.version, version) ? release : undefined;
      this.state.set(
        this.#release
          ? {
              status: 'available',
              version: this.#release.version,
              notes: tr(this.#release.notes, this.#release.notesEn ?? this.#release.notes),
            }
          : { status: 'current' },
      );
    } catch (error) {
      this.state.set({ status: 'failed', message: errorMessage(error) });
    }
  }

  async download(): Promise<void> {
    const release = this.#release;
    const link = this.#source;
    if (!release || !link || this.state.get().status !== 'available') return;
    const { version, files } = release;
    this.state.set({ status: 'downloading', version, percent: 0 });
    try {
      const { size, sha256 } = files.android;
      await this.#updater.download(
        { ...link.downloadRequest('android', version), size, sha256 },
        (percent) => this.state.set({ status: 'downloading', version, percent }),
      );
    } catch {
      this.state.set({
        status: 'failed',
        message: tr(
          '새 버전을 받지 못했거나 배포한 파일과 달라 지웠습니다. 다시 해 주세요.',
          'Couldn’t download the new version, or it didn’t match the release and was deleted. Please try again.',
        ),
      });
      return;
    }
    this.state.set({ status: 'ready', version, isBlocked: false });
    await this.install();
  }

  async install(): Promise<void> {
    const state = this.state.get();
    if (state.status !== 'ready') return;
    try {
      const result = await this.#updater.install();
      this.state.set({ ...state, isBlocked: result === 'needs-permission' });
    } catch {
      // 저장 공간이 부족하면 안드로이드가 임시 파일을 지웁니다.
      this.state.set({
        status: 'failed',
        message: tr(
          '설치 화면을 열지 못했습니다. 다시 받아 주세요.',
          'Couldn’t open the installer. Please download it again.',
        ),
      });
    }
  }
}
