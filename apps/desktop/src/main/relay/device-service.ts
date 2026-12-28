import type { Device, DeviceStore } from '@tethercat/core';
import { type PairedPhone, RelayRequestError } from '@tethercat/link';
import type { AppState } from '../../shared/app-state.js';
import type { WriteLog } from '../diagnostic-log.js';
import type { RelayConnection } from './relay-connection.js';

export interface DeviceServiceOptions {
  devices: DeviceStore;
  /** 중계 서버에 접속돼 있을 때만 돌려줍니다. */
  connection: () => RelayConnection | undefined;
  log: WriteLog;
  onChange: () => void;
}

/** 연결한 폰의 목록과 해제입니다. */
export class DeviceService {
  readonly #options: DeviceServiceOptions;
  readonly #online = new Set<string>();

  constructor(options: DeviceServiceOptions) {
    this.#options = options;
  }

  list(): AppState['devices'] {
    return this.#active().map(({ id, name, pairedAt, lastSeenAt }) => ({
      id,
      name,
      pairedAt,
      lastSeenAt: lastSeenAt ?? null,
      online: this.#online.has(id),
    }));
  }

  /** 접속을 허용할 폰입니다. 해제한 폰은 돌려주지 않습니다. */
  find(id: string): PairedPhone | undefined {
    const device = this.#options.devices.get(id);
    return device && device.revokedAt === undefined ? { ...device, deviceId: id } : undefined;
  }

  add({ deviceId, name, linkPublicKey, signingPublicKey }: PairedPhone): void {
    this.#options.devices.save({
      id: deviceId,
      name,
      linkPublicKey,
      signingPublicKey,
      pairedAt: Date.now(),
    });
    this.#options.onChange();
  }

  setOnline(id: string, online: boolean): void {
    const { devices, log, onChange } = this.#options;
    log('phone.presence', { deviceId: id, online });
    if (online) this.#online.add(id);
    else this.#online.delete(id);
    const device = devices.get(id);
    if (device) devices.save({ ...device, lastSeenAt: Date.now() });
    onChange();
  }

  /**
   * 폰을 해제합니다. 이 PC에서는 바로 막고, 중계 서버에도 지우게 합니다. 중계 서버에 닿지 않으면
   * 다시 접속했을 때 `finishRevoking`으로 마저 지웁니다.
   */
  async revoke(id: string): Promise<void> {
    const { devices, connection, log, onChange } = this.#options;
    const device = devices.get(id);
    if (!device) return;
    devices.save({ ...device, revokedAt: Date.now() });
    log('phone.revoked', { deviceId: id });
    connection()?.link.disconnectPhone(id);
    onChange();
    await this.finishRevoking();
  }

  async finishRevoking(): Promise<void> {
    const { devices, connection, log } = this.#options;
    for (const { id, revokedAt } of devices.list()) {
      const client = connection()?.client;
      if (revokedAt === undefined || !client) continue;
      try {
        await client.revokeDevice(id);
        devices.delete(id);
      } catch (error) {
        log('phone.revoke_pending', {
          deviceId: id,
          code: error instanceof RelayRequestError ? error.code : 'unknown',
        });
      }
    }
  }

  /** PC의 기기 키나 중계 서버가 바뀌어 이전에 연결한 폰은 더 접속할 수 없습니다. */
  forgetAll(): void {
    const { devices, onChange } = this.#options;
    for (const { id } of devices.list()) devices.delete(id);
    this.#online.clear();
    onChange();
  }

  #active(): Device[] {
    return this.#options.devices.list().filter(({ revokedAt }) => revokedAt === undefined);
  }
}
