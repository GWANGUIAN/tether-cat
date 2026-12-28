import type { Frame } from '@tethercat/protocol/relay';
import type { z } from 'zod';
import type { Clock } from '../clock.js';
import { decodeMessage, encodeMessage } from '../message-codec.js';
import { SecureChannel, type SecureChannelOptions } from '../secure-channel.js';
import { LinkSecurityError } from '../security-error.js';

/** 상대가 제때 답하지 않았거나 연결이 끊긴 경우입니다. */
export class PairingInterruptedError extends Error {
  override readonly name = 'PairingInterruptedError';
}

/** 연결 과정의 메시지를 순서대로 주고받습니다. 과정을 위에서 아래로 읽히는 코드로 쓰게 합니다. */
export class PairingExchange {
  readonly channel: SecureChannel;
  readonly #clock: Clock;
  readonly #inbox: Uint8Array[] = [];
  #failure: Error | undefined;
  #wake: (() => void) | undefined;

  constructor(options: SecureChannelOptions, clock: Clock) {
    this.channel = new SecureChannel(options);
    this.#clock = clock;
  }

  /** 받은 봉투를 넣습니다. 믿을 수 없는 봉투가 오면 이 과정 전체가 실패합니다. */
  deliver(frame: Frame): void {
    if (this.#failure) return;
    try {
      const input = this.channel.receive(frame);
      if (input.kind === 'handshake') this.#inbox.push(input.payload);
      if (input.kind === 'message') this.#inbox.push(input.bytes);
    } catch (error) {
      this.#failure =
        error instanceof LinkSecurityError ? error : new LinkSecurityError('malformed');
    }
    this.#wake?.();
  }

  abort(): void {
    this.#failure ??= new PairingInterruptedError();
    this.#wake?.();
  }

  sendHandshake(message?: object): void {
    this.channel.sendHandshake(message ? encodeMessage(message) : new Uint8Array());
  }

  send(message: { type: string; [key: string]: unknown }): void {
    this.channel.sendMessage(encodeMessage(message));
  }

  async receive<T>(schema: z.ZodType<T>, timeoutMs: number): Promise<T> {
    const parsed = schema.safeParse(decodeMessage(await this.receiveBytes(timeoutMs)));
    if (!parsed.success) throw new LinkSecurityError('malformed');
    return parsed.data;
  }

  async receiveBytes(timeoutMs: number): Promise<Uint8Array> {
    let timedOut = false;
    const cancelTimer = this.#clock.schedule(timeoutMs, () => {
      timedOut = true;
      this.#wake?.();
    });
    try {
      for (;;) {
        // 실패하기 전에 도착한 메시지가 있어도, 변조된 연결의 내용은 쓰지 않습니다.
        if (this.#failure) throw this.#failure;
        const bytes = this.#inbox.shift();
        if (bytes) return bytes;
        if (timedOut) throw new PairingInterruptedError();
        await new Promise<void>((resolve) => {
          this.#wake = resolve;
        });
      }
    } finally {
      cancelTimer();
      this.#wake = undefined;
    }
  }

  /** 핸드셰이크 해시입니다. 확인 숫자를 만들 때 씁니다. */
  get handshakeHash(): Uint8Array {
    return this.#established().handshakeHash;
  }

  get remotePublicKey(): Uint8Array {
    return this.#established().remotePublicKey;
  }

  #established() {
    const { established } = this.channel;
    if (!established) throw new Error('핸드셰이크가 끝나지 않았습니다.');
    return established;
  }
}
