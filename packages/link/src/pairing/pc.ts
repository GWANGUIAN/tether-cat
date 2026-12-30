import { isCompatibleVersion, PROTOCOL_VERSION } from '@tethercat/protocol';
import type { Frame } from '@tethercat/protocol/relay';
import { bytesToHex, randomBytes } from '../bytes.js';
import type { Clock } from '../clock.js';
import {
  commitToNonce,
  CONFIRMATION_NONCE_BYTES,
  confirmationDigits,
} from '../crypto/confirmation-digits.js';
import type { DeviceIdentity, PairedPhone } from '../identity.js';
import type { LinkLog } from '../log.js';
import { createResetFrame, isResetFrame, readPurpose } from '../secure-channel.js';
import { LinkSecurityError } from '../security-error.js';
import { PairingExchange } from './exchange.js';
import {
  nonceMessageSchema,
  type PairingRejection,
  phoneDecisionSchema,
  phoneHelloSchema,
} from './messages.js';
import { encodePairingQr, type OfferStatus, PairingOffer } from './offer.js';

const STEP_TIMEOUT_MS = 10_000;
const DECISION_TIMEOUT_MS = 2 * 60_000;
/** 끝나지 않는 연결을 많이 열어 메모리를 쓰게 하는 것을 막습니다. */
const MAX_PENDING = 4;

export interface PcPairingOptions {
  identity: DeviceIdentity;
  /** 폰에 알려 줄 지금 이름입니다. 없으면 키를 만들 때의 이름을 씁니다. */
  pcName?: () => string;
  clock: Clock;
  log: LinkLog;
  send: (frame: Frame) => void;
  /** 확인 숫자를 PC 화면에 보여 주고, 사용자가 폰의 숫자와 같다고 하면 `true`를 돌려줍니다. */
  confirmDigits: (request: { phoneName: string; digits: string }) => Promise<boolean>;
  /** 저장이 끝난 뒤에 폰에 완료를 알립니다. */
  register: (phone: PairedPhone) => Promise<void>;
  /** 폰 하나와의 연결 과정이 끝날 때마다 부릅니다. `offer`가 `active`면 같은 제안을 더 쓸 수 있습니다. */
  onAttempt?: (attempt: PairingAttempt) => void;
}

export interface PairingAttempt {
  /** 연결했으면 폰의 정보이고, 실패했으면 `undefined`입니다. */
  phone: PairedPhone | undefined;
  /** 이 시도가 끝난 뒤 제안의 상태입니다. */
  offer: OfferStatus;
}

/** PC 쪽의 연결 과정입니다. 제안은 한 번에 하나이며 새로 만들면 이전 것은 취소됩니다. */
export class PcPairing {
  readonly #options: PcPairingOptions;
  readonly #exchanges = new Map<string, PairingExchange>();
  #offer: PairingOffer | undefined;

  constructor(options: PcPairingOptions) {
    this.#options = options;
  }

  createQr(relayUrl: string): { text: string; expiresAt: number } {
    const { identity } = this.#options;
    const offer = this.#replaceOffer('qr');
    const text = encodePairingQr({
      relayUrl,
      pcDeviceId: identity.deviceId,
      pcPublicKey: identity.linkKeys.publicKey,
      secret: offer.secret,
    });
    return { text, expiresAt: offer.expiresAt };
  }

  createCode(): { code: string; expiresAt: number } {
    const { code, expiresAt } = this.#replaceOffer('code');
    return { code, expiresAt };
  }

  cancel(): void {
    this.#offer?.cancel();
    this.abortAll();
  }

  /** 중계 서버 연결이 끊기면 진행 중인 과정을 끝냅니다. 제안은 유효 시간까지 남습니다. */
  abortAll(): void {
    for (const exchange of this.#exchanges.values()) exchange.abort();
  }

  /** 연결 과정의 봉투면 처리하고 `true`를 돌려줍니다. */
  handleFrame(frame: Frame): boolean {
    const existing = this.#exchanges.get(frame.sid);
    if (existing) {
      if (existing.channel.remoteId === frame.from) existing.deliver(frame);
      return true;
    }
    if (frame.n !== 0 || isResetFrame(frame)) return false;
    const purpose = readPurpose(frame);
    if (purpose !== 'qr' && purpose !== 'code') return false;
    const offer = this.#offer;
    if (!offer || offer.kind !== purpose || this.#exchanges.size >= MAX_PENDING) {
      this.#options.log({ event: 'pairing.ignored', deviceId: frame.from });
      return true;
    }
    void this.#run(offer, frame);
    return true;
  }

  async #run(offer: PairingOffer, first: Frame): Promise<void> {
    const { identity, clock, log, send } = this.#options;
    const exchange = new PairingExchange(
      {
        purpose: offer.kind,
        role: 'responder',
        localId: identity.deviceId,
        remoteId: first.from,
        sid: first.sid,
        staticKeys: identity.linkKeys,
        ...(offer.kind === 'qr' && { psk: offer.secret }),
        send,
      },
      clock,
    );
    this.#exchanges.set(first.sid, exchange);
    exchange.deliver(first);
    let paired: PairedPhone | undefined;
    try {
      const phone = await this.#authenticate(offer, exchange);
      await this.#options.register(phone);
      exchange.send({ type: 'paired' });
      paired = phone;
      log({ event: 'pairing.completed', deviceId: phone.deviceId });
    } catch (error) {
      if (error instanceof RejectedError) {
        exchange.send({ type: 'rejected', reason: error.reason });
      } else {
        send(createResetFrame(first));
      }
      log({ event: 'pairing.failed', deviceId: first.from, reason: failureReason(error) });
    } finally {
      this.#exchanges.delete(first.sid);
    }
    this.#options.onAttempt?.({ phone: paired, offer: offer.status });
  }

  async #authenticate(offer: PairingOffer, exchange: PairingExchange): Promise<PairedPhone> {
    const hello = await this.#handshake(offer, exchange);
    if (!isCompatibleVersion(hello.protocolVersion, PROTOCOL_VERSION)) {
      throw new RejectedError('version_mismatch');
    }
    if (
      offer.kind === 'code' &&
      offer.status === 'active' &&
      !offer.matchesCode(hello.code ?? '')
    ) {
      offer.recordFailure();
      throw new RejectedError('wrong_code');
    }
    if (!offer.consume()) {
      throw new RejectedError(offer.status === 'used' ? 'used' : 'expired');
    }
    if (offer.kind === 'code') await this.#confirm(exchange, hello.name);
    return {
      deviceId: hello.deviceId,
      name: hello.name,
      linkPublicKey: exchange.remotePublicKey,
      signingPublicKey: hello.signingPublicKey,
    };
  }

  async #handshake(offer: PairingOffer, exchange: PairingExchange) {
    try {
      await exchange.receiveBytes(STEP_TIMEOUT_MS);
      exchange.sendHandshake({
        protocolVersion: PROTOCOL_VERSION,
        name: this.#options.pcName?.() ?? this.#options.identity.name,
      });
      const hello = await exchange.receive(phoneHelloSchema, STEP_TIMEOUT_MS);
      if (hello.deviceId !== exchange.channel.remoteId) throw new LinkSecurityError('malformed');
      return hello;
    } catch (error) {
      // 비밀 값이 틀리면 여기서 복호화에 실패합니다.
      if (error instanceof LinkSecurityError) offer.recordFailure();
      throw error;
    }
  }

  /** ADR 0004의 확인 숫자 순서입니다. PC와 폰 양쪽에서 사용자가 같다고 해야 통과합니다. */
  async #confirm(exchange: PairingExchange, phoneName: string): Promise<void> {
    const { handshakeHash } = exchange;
    const pcNonce = randomBytes(CONFIRMATION_NONCE_BYTES);
    exchange.send({
      type: 'confirm.commit',
      commitment: bytesToHex(commitToNonce(handshakeHash, pcNonce)),
    });
    const { nonce: phoneNonce } = await exchange.receive(nonceMessageSchema, STEP_TIMEOUT_MS);
    exchange.send({ type: 'confirm.reveal', nonce: bytesToHex(pcNonce) });

    const digits = confirmationDigits(handshakeHash, phoneNonce, pcNonce);
    // 한쪽이 거절하면 다른 쪽의 답을 기다리지 않고 바로 끝냅니다.
    await Promise.all([
      this.#options.confirmDigits({ phoneName, digits }).then(requireMatch),
      exchange
        .receive(phoneDecisionSchema, DECISION_TIMEOUT_MS)
        .then(({ matches }) => requireMatch(matches)),
    ]);
  }

  #replaceOffer(kind: 'qr' | 'code'): PairingOffer {
    this.cancel();
    this.#offer = new PairingOffer(kind, this.#options.clock);
    return this.#offer;
  }
}

class RejectedError extends Error {
  constructor(readonly reason: PairingRejection) {
    super(reason);
  }
}

function requireMatch(matches: boolean): void {
  if (!matches) throw new RejectedError('declined');
}

function failureReason(error: unknown): string {
  if (error instanceof RejectedError || error instanceof LinkSecurityError) return error.reason;
  return error instanceof Error ? error.name : 'unknown';
}
