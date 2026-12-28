import type { AppError } from '@tethercat/protocol';
import type { Frame } from '@tethercat/protocol/relay';
import type { Clock } from '../clock.js';
import { type ConnectTransport, type Transport, TransportRejectedError } from '../transport.js';

const MIN_DELAY_MS = 500;
const MAX_DELAY_MS = 30_000;
/** 이만큼 유지된 연결이 끊기면 짧은 대기 시간부터 다시 시작합니다. */
const STABLE_MS = 30_000;

export interface ReconnectingTransportOptions {
  connect: ConnectTransport;
  clock: Clock;
  /** 0 이상 1 미만. 여러 기기가 동시에 다시 연결하지 않도록 대기 시간을 흩뜨립니다. */
  random: () => number;
  onOpen: () => void;
  onFrame: (frame: Frame) => void;
  /** 연결이 끊겨 잠시 뒤 다시 시도합니다. */
  onLost: () => void;
  /** 중계 서버가 거부해 더 시도하지 않습니다. */
  onRejected: (error: AppError) => void;
}

/** 끊기면 대기 시간을 늘려 가며 다시 연결합니다. */
export class ReconnectingTransport {
  readonly #options: ReconnectingTransportOptions;
  #transport: Transport | undefined;
  #cancelRetry: (() => void) | undefined;
  #failures = 0;
  #openedAt = 0;
  /** 늦게 끝난 이전 연결 시도의 결과를 무시하기 위한 번호입니다. */
  #attempt = 0;
  #running = false;

  constructor(options: ReconnectingTransportOptions) {
    this.#options = options;
  }

  start(): void {
    if (this.#running) return;
    this.#running = true;
    this.#failures = 0;
    this.#connect();
  }

  stop(): void {
    this.#running = false;
    this.#drop();
  }

  send(frame: Frame): void {
    this.#transport?.send(frame);
  }

  /** 지금 연결을 버리고 대기 시간을 거쳐 다시 연결합니다. */
  fail(): void {
    if (!this.#running) return;
    const { clock } = this.#options;
    if (this.#transport && clock.now() - this.#openedAt >= STABLE_MS) this.#failures = 0;
    this.#drop();
    this.#scheduleRetry();
    this.#options.onLost();
  }

  /** 네트워크가 바뀌거나 앱이 앞으로 왔을 때 기다리지 않고 바로 다시 연결합니다. */
  retryNow(): void {
    if (!this.#running) return;
    const wasOpen = this.#transport !== undefined;
    this.#drop();
    this.#failures = 0;
    if (wasOpen) this.#options.onLost();
    this.#connect();
  }

  #connect(): void {
    const attempt = ++this.#attempt;
    const isCurrent = () => this.#running && attempt === this.#attempt;
    const { connect, onOpen, onFrame } = this.#options;
    connect({
      onFrame: (frame) => {
        if (isCurrent()) onFrame(frame);
      },
      onClose: (error) => {
        if (isCurrent()) this.#handleFailure(error);
      },
    }).then(
      (transport) => {
        if (!isCurrent()) {
          transport.close();
          return;
        }
        this.#transport = transport;
        this.#openedAt = this.#options.clock.now();
        onOpen();
      },
      (error: unknown) => {
        if (isCurrent()) this.#handleFailure(error);
      },
    );
  }

  #handleFailure(error: unknown): void {
    if (error instanceof TransportRejectedError) {
      this.stop();
      this.#options.onRejected(error.appError);
    } else {
      this.fail();
    }
  }

  #scheduleRetry(): void {
    const limit = Math.min(MAX_DELAY_MS, MIN_DELAY_MS * 2 ** this.#failures++);
    const delay = limit * (0.5 + this.#options.random() / 2);
    this.#cancelRetry = this.#options.clock.schedule(delay, () => this.#connect());
  }

  #drop(): void {
    this.#attempt++;
    this.#cancelRetry?.();
    this.#cancelRetry = undefined;
    this.#transport?.close();
    this.#transport = undefined;
  }
}
