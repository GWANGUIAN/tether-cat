import {
  AppErrorException,
  createAppError,
  isCompatibleVersion,
  PROTOCOL_VERSION,
} from '@tethercat/protocol';
import { z } from 'zod';
import { bytesToHex, createId, randomBytes } from '../bytes.js';
import { type Clock, systemClock } from '../clock.js';
import {
  CONFIRMATION_NONCE_BYTES,
  confirmationDigits,
  matchesCommitment,
} from '../crypto/confirmation-digits.js';
import type { DeviceIdentity, PairedPc } from '../identity.js';
import type { SecureChannelOptions } from '../secure-channel.js';
import { LinkSecurityError } from '../security-error.js';
import { type ConnectTransport, type Transport, TransportRejectedError } from '../transport.js';
import { PairingExchange } from './exchange.js';
import {
  commitMessageSchema,
  pairedMessageSchema,
  type PairingRejection,
  pcHelloSchema,
  rejectedSchema,
  revealMessageSchema,
} from './messages.js';
import type { PairingQr } from './offer.js';
import { t } from '../messages/index.js';

const STEP_TIMEOUT_MS = 10_000;
const DECISION_TIMEOUT_MS = 2 * 60_000;

interface PhonePairingOptions {
  identity: DeviceIdentity;
  connect: ConnectTransport;
  clock?: Clock;
}

export interface QrPairingOptions extends PhonePairingOptions {
  qr: PairingQr;
}

export interface CodePairingOptions extends PhonePairingOptions {
  /** 중계 서버에서 코드로 찾은 PC */
  pcDeviceId: string;
  code: string;
  /**
   * 확인 숫자를 폰 화면에 보여 주고, 사용자가 PC의 숫자와 같다고 하면 `true`를 돌려줍니다.
   * 이 확인이 없으면 중간자가 자신을 PC로 등록할 수 있습니다.
   */
  confirmDigits: (request: { pcName: string; digits: string }) => Promise<boolean>;
}

/** QR로 PC와 연결합니다. 실패하면 `AppErrorException`을 던집니다. */
export function pairWithQr({ qr, ...options }: QrPairingOptions): Promise<PairedPc> {
  return pair(
    options,
    qr.pcDeviceId,
    { purpose: 'qr', remotePublicKey: qr.pcPublicKey, psk: qr.secret },
    async (exchange) => {
      const { name } = await handshake(exchange, options.identity);
      await receiveUnlessRejected(exchange, pairedMessageSchema, STEP_TIMEOUT_MS);
      return name;
    },
  );
}

/** 8자리 코드로 PC와 연결합니다. 실패하면 `AppErrorException`을 던집니다. */
export function pairWithCode(options: CodePairingOptions): Promise<PairedPc> {
  return pair(options, options.pcDeviceId, { purpose: 'code' }, async (exchange) => {
    const { name } = await handshake(exchange, options.identity, options.code);
    const { commitment } = await receiveUnlessRejected(
      exchange,
      commitMessageSchema,
      STEP_TIMEOUT_MS,
    );
    const phoneNonce = randomBytes(CONFIRMATION_NONCE_BYTES);
    exchange.send({ type: 'confirm.nonce', nonce: bytesToHex(phoneNonce) });
    const { nonce } = await receiveUnlessRejected(exchange, revealMessageSchema, STEP_TIMEOUT_MS);
    if (!matchesCommitment(commitment, exchange.handshakeHash, nonce)) {
      throw new LinkSecurityError('authentication_failed');
    }

    const digits = confirmationDigits(exchange.handshakeHash, phoneNonce, nonce);
    const matches = await options.confirmDigits({ pcName: name, digits });
    exchange.send({ type: 'confirm.decision', matches });
    if (!matches) throw pairingError('declined');
    await receiveUnlessRejected(exchange, pairedMessageSchema, DECISION_TIMEOUT_MS);
    return name;
  });
}

async function handshake(exchange: PairingExchange, identity: DeviceIdentity, code?: string) {
  exchange.sendHandshake();
  const hello = await exchange.receive(pcHelloSchema, STEP_TIMEOUT_MS);
  exchange.sendHandshake({
    protocolVersion: PROTOCOL_VERSION,
    deviceId: identity.deviceId,
    name: identity.name,
    signingPublicKey: bytesToHex(identity.signingKeys.publicKey),
    ...(code !== undefined && { code }),
  });
  if (!isCompatibleVersion(hello.protocolVersion, PROTOCOL_VERSION)) {
    throw pairingError('version_mismatch');
  }
  return hello;
}

async function pair(
  { identity, connect, clock = systemClock }: PhonePairingOptions,
  pcDeviceId: string,
  security: Pick<SecureChannelOptions, 'purpose' | 'remotePublicKey' | 'psk'>,
  run: (exchange: PairingExchange) => Promise<string>,
): Promise<PairedPc> {
  let transport: Transport | undefined;
  const exchange = new PairingExchange(
    {
      ...security,
      role: 'initiator',
      localId: identity.deviceId,
      remoteId: pcDeviceId,
      sid: createId(),
      staticKeys: identity.linkKeys,
      send: (frame) => transport?.send(frame),
    },
    clock,
  );
  try {
    transport = await connect({
      onFrame: (frame) => {
        if (frame.sid === exchange.channel.sid && frame.from === pcDeviceId) {
          exchange.deliver(frame);
        }
      },
      onClose: () => exchange.abort(),
    });
    const name = await run(exchange);
    return { deviceId: pcDeviceId, name, linkPublicKey: exchange.remotePublicKey };
  } catch (error) {
    throw toAppError(error);
  } finally {
    transport?.close();
  }
}

async function receiveUnlessRejected<T>(
  exchange: PairingExchange,
  schema: z.ZodType<T>,
  timeoutMs: number,
): Promise<T> {
  const message = await exchange.receive(z.unknown(), timeoutMs);
  const rejected = rejectedSchema.safeParse(message);
  if (rejected.success) throw pairingError(rejected.data.reason);
  const parsed = schema.safeParse(message);
  if (!parsed.success) throw new LinkSecurityError('malformed');
  return parsed.data;
}

function pairingError(reason: PairingRejection): AppErrorException {
  switch (reason) {
    case 'expired':
      return failure('REQUEST_EXPIRED', t('pairing.this-has-expired-create-new'));
    case 'used':
      return failure('REQUEST_EXPIRED', t('pairing.this-was-already-used-create'));
    case 'wrong_code':
      return failure('PAIRING_FAILED', t('pairing.code-doesnt-match-check-code'));
    case 'declined':
      return failure('PAIRING_FAILED', t('pairing.numbers-didnt-match-so-phone'));
    case 'version_mismatch':
      return failure('VERSION_MISMATCH', t('pairing.apps-on-your-pc'));
  }
}

function failure(...args: Parameters<typeof createAppError>): AppErrorException {
  return new AppErrorException(createAppError(...args));
}

function toAppError(cause: unknown): AppErrorException {
  if (cause instanceof AppErrorException) return cause;
  // 연결 창이 닫힌 뒤입니다. 해제된 기기라는 원래 문구는 처음 연결하는 사람에게 맞지 않습니다.
  if (cause instanceof TransportRejectedError) return pairingError('expired');
  if (cause instanceof LinkSecurityError) {
    return failure('PAIRING_FAILED', t('pairing.couldnt-verify-your-pc-securely'));
  }
  return failure('PC_OFFLINE', t('pairing.your-pc-isnt-responding-check'));
}
