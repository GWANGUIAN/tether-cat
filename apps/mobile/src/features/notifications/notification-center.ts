import { Observable, type SyncClient } from '@tethercat/client';
import type { NotificationSettings } from '@tethercat/protocol';
import type { NotificationPermission, PhoneNotifications } from '../../platform/index.js';
import {
  isReachable,
  type NotificationProblem,
  type NotifiedPc,
  PcRegistration,
} from './pc-registration.js';
import {
  adoptOldPreferences,
  clearPreferences,
  deletePc,
  type NotificationPreferences,
  readPc,
  readPcs,
  readPreferences,
  savePc,
  savePreferences,
} from './preferences.js';
import { SharedPushTarget } from './push-target.js';

export interface NotificationState {
  preferences: NotificationPreferences;
  /** 알림을 끈 방입니다. 방의 ID는 PC가 달라도 겹치지 않습니다. */
  mutedRoomIds: readonly string[];
  /** 아직 확인하지 않았으면 `undefined`입니다. */
  permission: NotificationPermission | undefined;
  /** 켜 두었지만 이 폰으로 알림이 올 수 없는 PC와 이유입니다. */
  problems: Readonly<Record<string, NotificationProblem>>;
  /** 첫 일을 보낸 뒤 알림을 받을지 물어보는 중입니다. */
  isAsking: boolean;
}

interface Entry {
  pc: NotifiedPc;
  registration: PcRegistration;
  stop: () => void;
}

/** 알림을 켜고 끈 상태를 폰에 저장하고, 연결한 모든 PC와 중계 서버에 알립니다. */
export class NotificationCenter {
  readonly state: Observable<NotificationState>;
  readonly #platform: PhoneNotifications;
  readonly #target: SharedPushTarget;
  readonly #pcs = new Map<string, Entry>();

  constructor(platform: PhoneNotifications) {
    this.#platform = platform;
    this.#target = new SharedPushTarget(platform);
    this.state = new Observable<NotificationState>({
      preferences: readPreferences(),
      mutedRoomIds: [],
      permission: undefined,
      problems: {},
      isAsking: false,
    });
    // 폰의 설정에서 권한을 바꾸고 돌아왔을 수 있습니다.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) void this.#refresh();
    });
  }

  /** 앱을 켰을 때 한 번 부릅니다. */
  start(pcs: readonly NotifiedPc[]): void {
    const [first] = pcs;
    if (first) adoptOldPreferences(first.id);
    const leftovers = Object.entries(readPcs()).filter(([id]) => !pcs.some((pc) => pc.id === id));
    for (const [id] of leftovers) deletePc(id);
    for (const pc of pcs) this.add(pc);
    // 연결을 지우는 중에 앱이 꺼졌습니다. 주소를 버려야 지운 PC의 알림이 오지 않습니다.
    if (leftovers.some(([, { wasRegistered }]) => wasRegistered)) void this.#renewTarget();
    void this.#refresh();
  }

  add(pc: NotifiedPc): void {
    const registration = new PcRegistration({
      pc,
      target: this.#target,
      settings: () => this.#settingsFor(pc.id),
      isTargetInUse: (exceptRelayUrl) =>
        [...this.#pcs.values()].some(
          ({ pc: other }) =>
            other.id !== pc.id &&
            other.relayUrl !== exceptRelayUrl &&
            readPc(other.id).wasRegistered,
        ),
      onProblem: (problem) => this.#setProblem(pc.id, problem),
    });
    let was = { synced: false, reachable: false };
    const onChange = () => {
      const now = { synced: pc.client.getState().synced, reachable: isReachable(pc.client) };
      const isNew = (now.synced && !was.synced) || (now.reachable && !was.reachable);
      was = now;
      this.#updateBadge();
      if (isNew) registration.apply();
    };
    const stop = pc.client.subscribe(onChange);
    this.#pcs.set(pc.id, { pc, registration, stop });
    this.#readMuted();
    onChange();
  }

  /**
   * 연결을 지운 PC의 알림이 더 오지 않게 합니다. PC가 먼저 해제했으면(`isRevoked`) 중계 서버가 이미
   * 지웠습니다.
   */
  async remove(pcId: string, { isRevoked = false } = {}): Promise<void> {
    const entry = this.#pcs.get(pcId);
    if (!entry) return;
    this.#pcs.delete(pcId);
    entry.stop();
    entry.registration.stop();
    this.#setProblem(pcId, undefined);
    this.#readMuted();
    this.#updateBadge();
    const mustWithdraw = !isRevoked && readPc(pcId).wasRegistered;
    if (mustWithdraw && !(await entry.registration.withdraw())) await this.#renewTarget();
    // 그사이 같은 PC와 다시 연결했으면 새 등록입니다.
    if (!this.#pcs.has(pcId)) deletePc(pcId);
  }

  /** 마지막 PC의 연결을 지웠습니다. */
  async reset(): Promise<void> {
    clearPreferences();
    this.#update({ preferences: readPreferences(), mutedRoomIds: [], isAsking: false });
    this.#platform.setBadge(0);
    this.#platform.clearDelivered();
    // 버리지 못해도 연결은 지워야 합니다. 폰이 끊기면 중계 서버도 푸시 주소를 지웁니다.
    await this.#target.releaseUnless(() => this.#pcs.size > 0).catch(() => {});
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
    this.#applyAll();
  }

  /** `client`는 그 방이 있는 PC의 것입니다. */
  setRoomMuted(client: SyncClient, roomId: string, isMuted: boolean): void {
    const entry = [...this.#pcs.values()].find(({ pc }) => pc.client === client);
    if (!entry) return;
    const pcId = entry.pc.id;
    const saved = readPc(pcId);
    const others = saved.mutedRoomIds.filter((id) => id !== roomId);
    savePc(pcId, { ...saved, mutedRoomIds: isMuted ? [...others, roomId] : others });
    this.#readMuted();
    entry.registration.apply();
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

  async #refresh(): Promise<void> {
    const permission = await this.#platform.getPermission();
    if (permission === this.state.get().permission) return;
    this.#update({ permission });
    this.#applyAll();
  }

  #applyAll(): void {
    for (const { registration } of this.#pcs.values()) registration.apply();
  }

  /** 지금 주소를 버리고, 남은 PC에는 새 주소를 등록합니다. */
  async #renewTarget(): Promise<void> {
    try {
      await this.#target.releaseUnless(() => false);
    } catch {
      // 인터넷이 끊겨 버리지 못했습니다. 지운 PC의 알림이 와도 누르면 열지 않습니다.
    }
    for (const { registration } of this.#pcs.values()) registration.renew();
  }

  #settingsFor(pcId: string): NotificationSettings | null | undefined {
    const { permission, preferences } = this.state.get();
    if (permission === undefined) return undefined;
    if (!preferences.isEnabled || permission !== 'granted') return null;
    return toSettings(preferences, readPc(pcId).mutedRoomIds);
  }

  /** 끊긴 PC는 마지막으로 받은 수로 셉니다. 한 대도 이어지지 않았으면 전에 표시한 수를 그대로 둡니다. */
  #updateBadge(): void {
    const states = [...this.#pcs.values()].map(({ pc }) => pc.client.getState());
    if (!states.some(({ synced }) => synced)) return;
    this.#platform.setBadge(
      states.reduce((sum, { snapshot }) => sum + (snapshot?.pendingRequests.length ?? 0), 0),
    );
  }

  #readMuted(): void {
    this.#update({
      mutedRoomIds: [...this.#pcs.keys()].flatMap((id) => readPc(id).mutedRoomIds),
    });
  }

  #setProblem(pcId: string, problem: NotificationProblem | undefined): void {
    const { [pcId]: previous, ...others } = this.state.get().problems;
    if (previous === problem) return;
    this.#update({ problems: { ...others, ...(problem && { [pcId]: problem }) } });
  }

  #update(changes: Partial<NotificationState>): void {
    this.state.set({ ...this.state.get(), ...changes });
  }
}

const toSettings = (
  { attention, done, failed, quietHours }: NotificationPreferences,
  mutedRoomIds: string[],
): NotificationSettings => ({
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
