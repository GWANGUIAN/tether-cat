import { decodeFrame, encodeFrame, type Frame } from '@tethercat/protocol/relay';
import type { Clock } from '../clock.js';
import type { ConnectTransport, TransportHandlers } from '../transport.js';

/** 봉투마다 일어날 수 있는 고장의 확률(0~1)과 지연입니다. */
export interface Faults {
  drop?: number;
  duplicate?: number;
  /** 다음 봉투보다 늦게 도착할 확률 */
  reorder?: number;
  tamper?: number;
  /** 봉투마다 지연을 `[최소, 최대]` 사이에서 고릅니다. 순서는 유지합니다. */
  latencyMs?: readonly [number, number];
}

interface Connection {
  handlers: TransportHandlers;
  open: boolean;
  /** 순서를 지키기 위해 마지막 봉투가 도착할 시각을 기억합니다. */
  lastArrival: number;
}

export interface MemoryRelayOptions {
  clock: Clock;
  random: () => number;
  faults?: Faults;
}

/** 메모리로 만든 중계 서버입니다. 끊김, 지연, 유실, 중복, 순서 변경, 변조를 재현합니다. */
export class MemoryRelay {
  faults: Faults;
  /** 봉투를 바꾸거나(배열로 여러 개도 가능) 빈 배열로 없앱니다. 고장보다 먼저 적용합니다. */
  intercept: (frame: Frame) => Frame[] = (frame) => [frame];
  /** 중계 서버를 지나간 모든 봉투입니다. */
  readonly frames: Frame[] = [];
  readonly #clock: Clock;
  readonly #random: () => number;
  readonly #connections = new Map<string, Connection>();
  readonly #unreachable = new Set<string>();

  constructor(options: MemoryRelayOptions) {
    this.#clock = options.clock;
    this.#random = options.random;
    this.faults = options.faults ?? {};
  }

  /** 기기 하나가 쓸 연결 함수를 만듭니다. */
  connector(deviceId: string): ConnectTransport {
    return async (handlers) => {
      if (this.#unreachable.has(deviceId)) throw new Error('network unreachable');
      this.disconnect(deviceId);
      const connection: Connection = { handlers, open: true, lastArrival: 0 };
      this.#connections.set(deviceId, connection);
      return {
        send: (frame) => {
          if (connection.open) this.#accept(frame);
        },
        close: () => {
          connection.open = false;
        },
      };
    };
  }

  isConnected(deviceId: string): boolean {
    return this.#connections.get(deviceId)?.open ?? false;
  }

  /** 기기의 연결을 끊습니다. 가던 봉투는 사라집니다. */
  disconnect(deviceId: string, error?: Error): void {
    const connection = this.#connections.get(deviceId);
    if (!connection?.open) return;
    connection.open = false;
    connection.handlers.onClose(error);
  }

  /** 끊는 데 그치지 않고 다시 연결할 수도 없게 합니다. */
  setReachable(deviceId: string, reachable: boolean): void {
    if (reachable) {
      this.#unreachable.delete(deviceId);
    } else {
      this.#unreachable.add(deviceId);
      this.disconnect(deviceId);
    }
  }

  /** 봉투를 직접 넣습니다. 녹음한 봉투를 다시 보내는 공격을 시험할 때 씁니다. */
  inject(frame: Frame): void {
    this.#deliver(frame, 0);
  }

  #accept(frame: Frame): void {
    this.frames.push(frame);
    for (const passed of this.intercept(frame)) {
      const { drop = 0, duplicate = 0, reorder = 0, tamper = 0 } = this.faults;
      if (this.#random() < drop) continue;
      const changed = this.#random() < tamper ? this.#tamper(passed) : passed;
      const extraDelay = this.#random() < reorder ? 50 : 0;
      this.#deliver(changed, extraDelay);
      if (this.#random() < duplicate) this.#deliver(changed, 0);
    }
  }

  #deliver(frame: Frame, extraDelay: number): void {
    const connection = this.#connections.get(frame.to);
    if (!connection?.open) return;
    // 실제 전송처럼 바이너리로 바꿨다가 읽습니다.
    const bytes = encodeFrame(frame);
    const [min, max] = this.faults.latencyMs ?? [1, 1];
    const now = this.#clock.now();
    const arrival = Math.max(connection.lastArrival, now + min + this.#random() * (max - min));
    // 늦어진 봉투는 도착 시각을 기록하지 않아 다음 봉투가 앞지를 수 있습니다.
    if (extraDelay === 0) connection.lastArrival = arrival;
    this.#clock.schedule(arrival + extraDelay - now, () => {
      const received = decodeFrame(bytes);
      if (connection.open && received) connection.handlers.onFrame(received);
    });
  }

  #tamper(frame: Frame): Frame {
    if (frame.ct.length === 0) return frame;
    const at = Math.floor(this.#random() * frame.ct.length);
    return { ...frame, ct: frame.ct.with(at, (frame.ct[at] ?? 0) ^ 0x10) };
  }
}
