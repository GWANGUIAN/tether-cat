import { Observable, type SyncClient } from '@tethercat/client';
import type { NotificationSettings } from '@tethercat/protocol';
import type { NotificationPermission, PhoneNotifications } from '../../platform/index.js';
import { type NotificationPreferences, readPreferences, savePreferences } from './preferences.js';

export interface NotificationState {
  preferences: NotificationPreferences;
  /** 아직 확인하지 않았으면 `undefined`입니다. */
  permission: NotificationPermission | undefined;
  /** 켜 두었지만 이 폰으로 알림이 올 수 없는 이유입니다. */
  problem: 'relay' | 'failed' | undefined;
  /** 첫 일을 보낸 뒤 알림을 받을지 물어보는 중입니다. */
  isAsking: boolean;
}

/** 알림을 켜고 끈 상태를 폰에 저장하고, PC와 중계 서버에 알립니다. */
export class NotificationCenter {
  readonly state = new Observable<NotificationState>({
    preferences: readPreferences(),
    permission: undefined,
    problem: undefined,
    isAsking: false,
  });
  readonly #client: SyncClient;
  readonly #platform: PhoneNotifications;
  /** PC에 마지막으로 전한 설정입니다. 앱을 켠 뒤 처음 이어지면 한 번은 전합니다. */
  #sentSettings: string | undefined;
  #isRegistered = false;
  #isRunning = false;
  #isStale = false;

  constructor(client: SyncClient, platform: PhoneNotifications) {
    this.#client = client;
    this.#platform = platform;
  }

  /** 돌려받은 함수로 멈춥니다. */
  start(): () => void {
    let wasSynced = false;
    const onChange = () => {
      const { synced, snapshot } = this.#client.getState();
      if (synced) this.#platform.setBadge(snapshot?.pendingRequests.length ?? 0);
      if (synced && !wasSynced) this.#apply();
      wasSynced = synced;
    };
    const unsubscribe = this.#client.subscribe(onChange);
    // 폰의 설정에서 권한을 바꾸고 돌아왔을 수 있습니다.
    const onVisible = () => {
      if (!document.hidden) void this.#refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    void this.#refresh().then(onChange);
    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }

  async #refresh(): Promise<void> {
    const permission = await this.#platform.getPermission();
    if (permission === this.state.get().permission) return;
    this.#update({ permission });
    this.#apply();
  }

  /** 버튼을 누른 직후에 불러야 합니다. 허용하지 않았으면 켜지 않습니다. */
  async enable(): Promise<void> {
    this.stopAsking();
    const permission = await this.#platform.requestPermission();
    this.#update({ permission });
    if (permission === 'granted') this.change({ isEnabled: true });
  }

  change(changes: Partial<NotificationPreferences>): void {
    const preferences = { ...this.state.get().preferences, ...changes };
    savePreferences(preferences);
    this.#update({ preferences });
    this.#apply();
  }

  setRoomMuted(roomId: string, isMuted: boolean): void {
    const others = this.state.get().preferences.mutedRoomIds.filter((id) => id !== roomId);
    this.change({ mutedRoomIds: isMuted ? [...others, roomId] : others });
  }

  /** 첫 일을 보낸 뒤 한 번만 물어봅니다. 그 뒤에는 설정에서 켭니다. */
  askOnce(): void {
    const { permission, preferences } = this.state.get();
    const canAsk = permission === 'prompt' || permission === 'granted';
    if (!canAsk || preferences.isEnabled || preferences.wasAsked) return;
    this.change({ wasAsked: true });
    this.#update({ isAsking: true });
  }

  stopAsking(): void {
    this.#update({ isAsking: false });
  }

  /** 바뀐 것을 차례대로 전합니다. 전하는 동안 또 바뀌면 끝난 뒤 한 번 더 전합니다. */
  #apply(): void {
    this.#isStale = true;
    if (!this.#isRunning) void this.#applyAll();
  }

  async #applyAll(): Promise<void> {
    this.#isRunning = true;
    while (this.#isStale && this.#client.getState().synced) {
      this.#isStale = false;
      try {
        await this.#applyOnce();
      } catch {
        // 연결이 끊긴 것이면 다시 이어졌을 때 새로 시도합니다.
        if (this.#client.getState().synced) this.#update({ problem: 'failed' });
      }
    }
    this.#isRunning = false;
  }

  async #applyOnce(): Promise<void> {
    const { permission, preferences } = this.state.get();
    if (permission === undefined) return;
    if (!preferences.isEnabled || permission !== 'granted') {
      await this.#send(undefined);
      await this.#unregister();
      this.#update({ problem: undefined });
      return;
    }
    if (!this.#isRegistered) {
      const target = await this.#platform.getTarget(await this.#client.readPushSupport());
      if (!target) {
        this.#update({ problem: 'relay' });
        return;
      }
      savePreferences({ ...this.state.get().preferences, wasRegistered: true });
      this.#update({ preferences: readPreferences() });
      await this.#client.setPushTarget(target);
      this.#isRegistered = true;
    }
    await this.#send(toSettings(preferences));
    this.#update({ problem: undefined });
  }

  /** 등록한 적이 없으면 푸시를 모르는 중계 서버일 수도 있어 아무것도 보내지 않습니다. */
  async #unregister(): Promise<void> {
    if (!this.state.get().preferences.wasRegistered) return;
    this.#isRegistered = false;
    await this.#client.setPushTarget(undefined);
    await this.#platform.clearTarget();
    const preferences = { ...this.state.get().preferences, wasRegistered: false };
    savePreferences(preferences);
    this.#update({ preferences });
  }

  async #send(settings: NotificationSettings | undefined): Promise<void> {
    const text = JSON.stringify(settings ?? null);
    if (text === this.#sentSettings) return;
    await this.#client.setNotificationSettings(settings);
    this.#sentSettings = text;
  }

  #update(changes: Partial<NotificationState>): void {
    this.state.set({ ...this.state.get(), ...changes });
  }
}

const toSettings = ({
  attention,
  done,
  failed,
  quietHours,
  mutedRoomIds,
}: NotificationPreferences): NotificationSettings => ({
  attention,
  done,
  failed,
  ...(quietHours.isEnabled && {
    quietHours: {
      start: quietHours.start,
      end: quietHours.end,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    },
  }),
  mutedRoomIds,
});
