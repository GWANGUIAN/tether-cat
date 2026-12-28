import { Observable } from '@tethercat/client';
import type { DeviceLock } from '../../platform/index.js';

const LOCK_KEY = 'app-lock';
const RECENTS_KEY = 'hide-recents';
/** 다른 앱을 잠깐 보고 오는 동안에는 다시 묻지 않습니다. */
const GRACE_MS = 30_000;

export interface AppLockState {
  isEnabled: boolean;
  /** 본인을 확인할 때까지 대화를 그리지 않습니다. */
  isLocked: boolean;
  /** 화면을 떠나 있어 덮어 두었습니다. 바로 돌아오면 그대로 이어집니다. */
  isCovered: boolean;
  /** 최근 앱 화면에서 내용을 가립니다. */
  hidesRecents: boolean;
}

/** 앱을 켜거나 다시 열 때 본인인지 확인합니다. 켜고 끈 상태만 저장합니다. */
export class AppLock {
  readonly state: Observable<AppLockState>;
  readonly #device: DeviceLock;
  readonly #now: () => number;
  #hiddenAt: number | undefined;
  /** 확인 창이 떠 있는 동안에는 화면이 가려져도 떠난 것이 아닙니다. */
  #isAsking = false;

  constructor(device: DeviceLock, now = () => Date.now()) {
    const isEnabled = localStorage.getItem(LOCK_KEY) === 'on';
    const hidesRecents = localStorage.getItem(RECENTS_KEY) === 'on';
    this.#device = device;
    this.#now = now;
    this.state = new Observable({
      isEnabled,
      isLocked: isEnabled,
      isCovered: false,
      hidesRecents,
    });
    if (hidesRecents) device.setRecentsHidden?.(true);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.#leave();
      else this.#return();
    });
  }

  /** 본인을 확인하면 잠금을 풉니다. */
  async unlock(): Promise<boolean> {
    const isOwner = await this.#ask(() => this.#device.verify());
    if (isOwner) this.#update({ isLocked: false, isCovered: false });
    return isOwner;
  }

  /** 민감한 값을 보이기 전에 다시 확인합니다. 앱 잠금을 쓰지 않으면 묻지 않습니다. 버튼을 누른 직후에 부릅니다. */
  async confirm(): Promise<boolean> {
    return !this.state.get().isEnabled || (await this.#ask(() => this.#device.verify()));
  }

  /** 켤 때도 끌 때도 본인을 확인합니다. */
  async setEnabled(isEnabled: boolean): Promise<boolean> {
    const isOwner = await this.#ask(() =>
      isEnabled ? this.#device.prepare() : this.#device.verify(),
    );
    if (!isOwner) return false;
    if (isEnabled) {
      localStorage.setItem(LOCK_KEY, 'on');
      this.#update({ isEnabled });
    } else this.reset();
    return true;
  }

  setHidesRecents(hidesRecents: boolean): void {
    if (hidesRecents) localStorage.setItem(RECENTS_KEY, 'on');
    else localStorage.removeItem(RECENTS_KEY);
    this.#device.setRecentsHidden?.(hidesRecents);
    this.#update({ hidesRecents });
  }

  /** 연결을 지워 지킬 대화가 없습니다. */
  reset(): void {
    localStorage.removeItem(LOCK_KEY);
    this.#device.reset();
    this.#update({ isEnabled: false, isLocked: false, isCovered: false });
  }

  #leave(): void {
    if (this.#isAsking || !this.state.get().isEnabled) return;
    this.#hiddenAt = this.#now();
    this.#update({ isCovered: true });
  }

  #return(): void {
    if (this.#hiddenAt === undefined) return;
    const elapsed = this.#now() - this.#hiddenAt;
    this.#hiddenAt = undefined;
    // 그사이 시계를 뒤로 돌렸으면 얼마나 지났는지 알 수 없습니다.
    const isLong = elapsed < 0 || elapsed > GRACE_MS;
    this.#update({ isCovered: false, ...(isLong && { isLocked: true }) });
  }

  async #ask(open: () => Promise<boolean>): Promise<boolean> {
    if (this.#isAsking) return false;
    this.#isAsking = true;
    try {
      return await open();
    } finally {
      this.#isAsking = false;
    }
  }

  #update(changes: Partial<AppLockState>): void {
    this.state.set({ ...this.state.get(), ...changes });
  }
}
