import type { NotificationSettings, PendingRequest, RoomEvent } from '@tethercat/protocol';
import type { Clock } from '../ports/clock.js';
import type { DeviceStore } from '../ports/store.js';
import { isQuiet } from './quiet-hours.js';

/** 한 폰에 알림을 보내고 다음 알림까지 두는 최소 간격입니다. */
export const NOTIFY_INTERVAL_MS = 15_000;
/** 앱이 갑자기 꺼져도 PC는 조금 늦게 압니다. 그 사이에 보내지 않은 알림을 이만큼 되돌아봅니다. */
export const UNSEEN_WINDOW_MS = 2 * 60_000;
/** 승인 요청이 만료되는 시간과 같습니다. 이보다 오래된 알림은 다시 보내지 않습니다. */
const MAX_AGE_MS = 10 * 60_000;

export type NotificationKind = 'attention' | 'done' | 'failed';

/** 중계 서버에 넘기는 전부입니다. 채팅, 방 제목, 파일 이름은 넣지 않습니다. */
export interface PhoneNotification {
  kind: NotificationKind;
  /** 요청의 `requestId`나 실행의 `runId`입니다. */
  ref: string;
  /** 답을 기다리는 요청의 수입니다. */
  badge: number;
}

/** `retry`면 잠시 뒤에 다시 보냅니다. 중계 서버와 연결이 끊긴 것처럼 PC 쪽의 문제일 때입니다. */
export type NotifyResult = 'sent' | 'unavailable' | 'retry';

export interface NotifierOptions {
  devices: Pick<DeviceStore, 'get' | 'list'>;
  clock: Clock;
  pendingRequests: () => readonly PendingRequest[];
  send: (deviceId: string, notification: PhoneNotification) => Promise<NotifyResult>;
  onError: (error: unknown) => void;
}

interface Item {
  kind: NotificationKind;
  ref: string;
  roomId: string;
  at: number;
}

interface PhoneState {
  /** 지금 화면에 보이는 방입니다. */
  viewing?: string;
  /** 그 방을 보고 있어서 보내지 않은 것입니다. */
  unseen: Item[];
  queue: Item[];
  lastSentAt: number;
  cancelTimer?: () => void;
}

/** 폰에 알릴 일을 고르고, 짧은 시간에 여러 번 울리지 않게 모아 보냅니다. */
export class Notifier {
  readonly #options: NotifierOptions;
  readonly #phones = new Map<string, PhoneState>();

  constructor(options: NotifierOptions) {
    this.#options = options;
  }

  /** 이벤트를 저장한 뒤 부릅니다. */
  onEvent(event: RoomEvent): void {
    const item = toItem(event);
    if (!item) return;
    for (const { id } of this.#options.devices.list()) {
      const settings = this.#settings(id);
      if (!settings?.[item.kind] || settings.mutedRoomIds.includes(item.roomId)) continue;
      const phone = this.#phone(id);
      if (phone.viewing === item.roomId) phone.unseen.push(item);
      else this.#enqueue(id, phone, [item]);
    }
  }

  /** 폰이 보고 있는 방을 알려 왔습니다. 방을 보고 있지 않거나 앱을 내렸으면 `undefined`입니다. */
  setView(deviceId: string, roomId: string | undefined): void {
    const phone = this.#phone(deviceId);
    // 정상으로 나갔으므로 그동안의 일은 본 것입니다.
    phone.unseen = [];
    if (roomId === undefined) delete phone.viewing;
    else {
      phone.viewing = roomId;
      phone.queue = phone.queue.filter((item) => item.roomId !== roomId);
    }
  }

  /** 알리지 않고 끊겼습니다. 마지막에 보낸 것은 보지 못했을 수 있어 알림으로 보냅니다. */
  leave(deviceId: string): void {
    const phone = this.#phones.get(deviceId);
    if (!phone) return;
    const since = this.#options.clock.now() - UNSEEN_WINDOW_MS;
    const unseen = phone.unseen.filter(({ at }) => at >= since);
    phone.unseen = [];
    delete phone.viewing;
    this.#enqueue(deviceId, phone, unseen);
  }

  stop(): void {
    for (const { cancelTimer } of this.#phones.values()) cancelTimer?.();
    this.#phones.clear();
  }

  #phone(deviceId: string): PhoneState {
    const phone = this.#phones.get(deviceId) ?? {
      unseen: [],
      queue: [],
      lastSentAt: Number.NEGATIVE_INFINITY,
    };
    this.#phones.set(deviceId, phone);
    return phone;
  }

  /** 해제했거나 알림을 켜지 않은 폰이면 `undefined`입니다. */
  #settings(deviceId: string): NotificationSettings | undefined {
    const device = this.#options.devices.get(deviceId);
    return device?.revokedAt === undefined ? device?.notifications : undefined;
  }

  #enqueue(deviceId: string, phone: PhoneState, items: readonly Item[]): void {
    if (items.length === 0) return;
    phone.queue.push(...items);
    if (phone.cancelTimer) return;
    const wait = Math.max(0, phone.lastSentAt + NOTIFY_INTERVAL_MS - this.#options.clock.now());
    phone.cancelTimer = this.#options.clock.schedule(wait, () => {
      delete phone.cancelTimer;
      this.#flush(deviceId, phone).catch(this.#options.onError);
    });
  }

  /** 모인 것을 종류마다 하나씩만 보냅니다. 여러 개면 가장 최근의 것으로 이동합니다. */
  async #flush(deviceId: string, phone: PhoneState): Promise<void> {
    const { clock, pendingRequests, send } = this.#options;
    const now = clock.now();
    const settings = this.#settings(deviceId);
    const pending = new Set(pendingRequests().map(({ requestId }) => requestId));
    const latest = new Map<NotificationKind, Item>();
    for (const item of phone.queue.splice(0)) {
      if (now - item.at > MAX_AGE_MS) continue;
      // PC에서 이미 답했거나 시간이 지난 요청입니다.
      if (item.kind === 'attention' && !pending.has(item.ref)) continue;
      latest.set(item.kind, item);
    }
    if (!settings || latest.size === 0 || isQuiet(settings.quietHours, now)) return;
    phone.lastSentAt = now;
    const results = await Promise.all(
      [...latest.values()].map(async (item) => ({
        item,
        result: await send(deviceId, { kind: item.kind, ref: item.ref, badge: pending.size }),
      })),
    );
    const failed = results.flatMap(({ item, result }) => (result === 'retry' ? [item] : []));
    // 기다리는 동안 `stop`을 불렀으면 다시 보내지 않습니다.
    if (this.#phones.get(deviceId) === phone) this.#enqueue(deviceId, phone, failed);
  }
}

/** 사용자가 직접 멈춘 작업은 알리지 않습니다. */
function toItem(event: RoomEvent): Item | undefined {
  const { roomId, ts: at } = event;
  if (
    event.type === 'approval.requested' ||
    event.type === 'question.requested' ||
    event.type === 'secret.requested'
  ) {
    return { kind: 'attention', ref: event.requestId, roomId, at };
  }
  if (event.type !== 'run.finished' || event.status === 'interrupted') return undefined;
  return { kind: event.status, ref: event.runId, roomId, at };
}
