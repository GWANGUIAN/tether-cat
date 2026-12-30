import type { SyncClient } from '@tethercat/client';
import type { NotificationSettings } from '@tethercat/protocol';
import { readPc, savePc } from './preferences.js';
import type { SharedPushTarget } from './push-target.js';

/** 켜 두었지만 그 PC의 알림이 이 폰으로 올 수 없는 이유입니다. `conflict`는 다른 PC의 중계 서버와 함께 쓸 수 없는 경우입니다. */
export type NotificationProblem = 'relay' | 'failed' | 'conflict';

export interface NotifiedPc {
  id: string;
  relayUrl: string;
  client: SyncClient;
}

export interface PcRegistrationOptions {
  pc: NotifiedPc;
  target: SharedPushTarget;
  /** 지금 PC에 알릴 설정입니다. 알림을 받지 않으면 `null`이고, 아직 모르면 `undefined`입니다. */
  settings: () => NotificationSettings | null | undefined;
  /** 다른 PC가 푸시 주소를 쓰고 있습니다. `relayUrl`을 주면 그 중계 서버가 아닌 곳의 PC만 봅니다. */
  isTargetInUse: (exceptRelayUrl?: string) => boolean;
  onProblem: (problem: NotificationProblem | undefined) => void;
}

/** 연결을 지우는 동안 중계 서버의 답을 기다리는 시간입니다. */
const UNREGISTER_TIMEOUT_MS = 3000;

/** PC 하나에 알림 설정을 전하고, 그 PC의 중계 서버에 푸시 주소를 등록합니다. */
export class PcRegistration {
  readonly #options: PcRegistrationOptions;
  /** PC에 마지막으로 전한 설정입니다. 앱을 켠 뒤 처음 이어지면 한 번은 전합니다. */
  #sentSettings: string | undefined;
  #isRegistered = false;
  /** 푸시 주소를 새로 받을 때마다 늘어납니다. 그 전에 시작한 등록은 끝나도 믿지 않습니다. */
  #generation = 0;
  #isRunning = false;
  #isStale = false;
  #isStopped = false;

  constructor(options: PcRegistrationOptions) {
    this.#options = options;
  }

  /** 바뀐 것을 차례대로 전합니다. 전하는 동안 또 바뀌면 끝난 뒤 한 번 더 전합니다. */
  apply(): void {
    this.#isStale = true;
    if (!this.#isRunning) void this.#applyAll();
  }

  /** 푸시 주소가 바뀌어 다시 등록해야 합니다. */
  renew(): void {
    this.#generation++;
    this.#isRegistered = false;
    this.apply();
  }

  /** 더 전하지 않습니다. */
  stop(): void {
    this.#isStopped = true;
  }

  /** 멈춘 뒤에 등록한 푸시 주소를 지웁니다. 지우지 못했으면 `false`입니다. */
  async withdraw(): Promise<boolean> {
    if (!isReachable(this.#options.pc.client)) return false;
    try {
      await Promise.race([
        this.#options.pc.client.setPushTarget(undefined),
        new Promise((_, reject) => {
          setTimeout(() => reject(new Error('unregister timeout')), UNREGISTER_TIMEOUT_MS);
        }),
      ]);
      return true;
    } catch {
      return false;
    }
  }

  async #applyAll(): Promise<void> {
    const { client } = this.#options.pc;
    this.#isRunning = true;
    while (this.#isStale && !this.#isStopped && isReachable(client)) {
      this.#isStale = false;
      try {
        await this.#applyOnce();
      } catch {
        // 연결이 끊긴 것이면 다시 이어졌을 때 새로 시도합니다.
        if (isReachable(client)) this.#options.onProblem('failed');
      }
    }
    this.#isRunning = false;
  }

  async #applyOnce(): Promise<void> {
    const settings = this.#options.settings();
    if (settings === undefined) return;
    if (settings === null) {
      await this.#send(undefined);
      await this.#unregister();
    } else {
      const problem = await this.#register();
      if (problem) {
        this.#options.onProblem(problem);
        return;
      }
      await this.#send(settings);
    }
    this.#options.onProblem(undefined);
  }

  async #register(): Promise<NotificationProblem | undefined> {
    if (this.#isRegistered) return undefined;
    const { pc, target, isTargetInUse } = this.#options;
    const generation = this.#generation;
    const address = await target.take(
      await pc.client.readPushSupport(),
      () => isTargetInUse(pc.relayUrl),
      () => {
        if (!this.#isStopped) savePc(pc.id, { ...readPc(pc.id), wasRegistered: true });
      },
    );
    if (address === undefined) return 'relay';
    if (address === 'conflict') return 'conflict';
    // 기다리는 동안 연결을 지웠으면 등록하지 않습니다.
    if (this.#isStopped) return undefined;
    await pc.client.setPushTarget(address);
    this.#isRegistered = generation === this.#generation;
    return undefined;
  }

  /** 등록한 적이 없으면 푸시를 모르는 중계 서버일 수도 있어 아무것도 보내지 않습니다. */
  async #unregister(): Promise<void> {
    const { pc, target, isTargetInUse } = this.#options;
    if (!readPc(pc.id).wasRegistered) return;
    this.#isRegistered = false;
    await pc.client.setPushTarget(undefined);
    savePc(pc.id, { ...readPc(pc.id), wasRegistered: false });
    await target.releaseUnless(isTargetInUse);
  }

  /** PC가 꺼져 있으면 다시 이어졌을 때 전합니다. */
  async #send(settings: NotificationSettings | undefined): Promise<void> {
    const text = JSON.stringify(settings ?? null);
    const { client } = this.#options.pc;
    if (text === this.#sentSettings || !client.getState().synced) return;
    await client.setNotificationSettings(settings);
    this.#sentSettings = text;
  }
}

/** PC가 꺼져 있어도 중계 서버에 닿으면 푸시 주소를 등록하고 지울 수 있습니다. */
export function isReachable(client: SyncClient): boolean {
  const { synced, pcOnline } = client.getState();
  return synced || pcOnline !== undefined;
}
