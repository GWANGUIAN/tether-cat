import type { PhoneRequest } from '@tethercat/protocol';
import type { z } from 'zod';
import { type Clock, systemClock } from '../clock.js';
import { LinkSecurityError } from '../security-error.js';
import { MessageClient, type MessageClientEvents, offlineError } from './message-client.js';
import type { PhoneLinkState } from './phone-link.js';

/** 같은 PC 안에서 메시지를 나르는 통로입니다. PC 앱은 IPC로 만듭니다. */
export interface LocalPort {
  send(bytes: Uint8Array): void;
  /** 돌려받은 함수로 그만 받습니다. */
  listen(receive: (bytes: Uint8Array) => void): () => void;
}

export interface LocalLinkOptions extends MessageClientEvents {
  port: LocalPort;
  onStateChange: (state: PhoneLinkState) => void;
  clock?: Clock;
}

/** 중계 서버를 거치지 않는 PC 화면 쪽의 연결입니다. 인터넷이 끊겨도 이어져 있습니다. */
export class LocalLink {
  readonly #options: LocalLinkOptions;
  readonly #messages: MessageClient;
  #stopListening: (() => void) | undefined;

  constructor(options: LocalLinkOptions) {
    this.#options = options;
    this.#messages = new MessageClient({
      ...options,
      clock: options.clock ?? systemClock,
      send: (bytes) => options.port.send(bytes),
      refusal: () => (this.#stopListening ? undefined : offlineError()),
      onBroken: () => this.#restart(),
    });
  }

  start(): void {
    if (this.#stopListening) return;
    this.#stopListening = this.#options.port.listen((bytes) => this.#receive(bytes));
    this.#messages.open();
    this.#options.onStateChange({ status: 'online' });
  }

  stop(): void {
    this.#stopListening?.();
    this.#stopListening = undefined;
    this.#messages.close();
    this.#messages.rejectAll(offlineError());
    this.#options.onStateChange({ status: 'stopped' });
  }

  request<T>(
    message: Exclude<PhoneRequest, { type: 'sync.start' | 'file.read' }>,
    resultSchema: z.ZodType<T>,
  ): Promise<T> {
    return this.#messages.request(message, resultSchema);
  }

  readBlobChunk(blobId: string, offset: number): ReturnType<MessageClient['readBlobChunk']> {
    return this.#messages.readBlobChunk(blobId, offset);
  }

  #receive(bytes: Uint8Array): void {
    try {
      this.#messages.receive(bytes);
    } catch (error) {
      if (!(error instanceof LinkSecurityError)) throw error;
      this.#options.log({ event: 'link.broken', reason: error.reason });
      this.#restart();
    }
  }

  /** 받은 자리부터 다시 동기화합니다. 계속 실패해도 화면이 멈추지 않게 잠시 쉽니다. */
  #restart(): void {
    this.#messages.close();
    this.#options.onStateChange({ status: 'connecting' });
    (this.#options.clock ?? systemClock).schedule(RESTART_MS, () => {
      if (!this.#stopListening) return;
      this.#messages.open();
      this.#options.onStateChange({ status: 'online' });
    });
  }
}

const RESTART_MS = 500;
