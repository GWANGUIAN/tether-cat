import { type Ephemeral, PROTOCOL_VERSION, type Snapshot } from '@tethercat/protocol';
import { type Clock, systemClock } from '../clock.js';
import type { LinkLog } from '../log.js';
import { LinkSecurityError } from '../security-error.js';
import { ClientSession } from './client-session.js';
import type { PcLinkHandler } from './pc-link-handler.js';
import { RequestExecutor } from './request-executor.js';
import type { RequestLedger } from './request-ledger.js';

export interface LocalEndpointOptions {
  /** 요청 기록과 보고 있는 방을 폰과 구별하는 이름입니다. */
  deviceId: string;
  handler: PcLinkHandler;
  ledger: RequestLedger;
  /** 화면이 없으면 버려도 됩니다. 화면은 뜰 때 처음부터 동기화합니다. */
  send: (bytes: Uint8Array) => void;
  log: LinkLog;
  clock?: Clock;
}

/** 같은 PC의 화면 하나를 받습니다. 폰과 같은 규칙으로 동기화하고 요청을 실행합니다. */
export class LocalEndpoint {
  readonly #options: LocalEndpointOptions;
  readonly #executor: RequestExecutor;
  #session: ClientSession;
  #closed = false;

  constructor(options: LocalEndpointOptions) {
    this.#options = options;
    this.#executor = new RequestExecutor(options.ledger, options.log);
    this.#session = this.#createSession();
  }

  /** 화면이 보낸 메시지입니다. 내용은 스키마로 확인하고, 형식이 깨졌으면 버립니다. */
  receive(bytes: Uint8Array): void {
    if (this.#closed) return;
    try {
      this.#session.handleMessage(bytes);
    } catch (error) {
      if (!(error instanceof LinkSecurityError)) throw error;
      this.#options.log({ event: 'request.malformed', deviceId: this.#options.deviceId });
    }
  }

  /** 화면을 새로 고쳤거나 닫았습니다. 이전 화면에 보내던 것을 멈춥니다. */
  reset(): void {
    this.#session.close();
    this.#session = this.#createSession();
  }

  /** 앱을 끝냅니다. 이 뒤에 온 메시지는 버립니다. */
  close(): void {
    this.#closed = true;
    this.#session.close();
  }

  notifyEvents(roomId: string): void {
    this.#session.notify(roomId);
  }

  sendEphemeral(item: Ephemeral): void {
    this.#session.addEphemeral(item);
  }

  sendSnapshot(snapshot: Snapshot): void {
    this.#session.sendSnapshot(snapshot);
  }

  #createSession(): ClientSession {
    const { deviceId, handler, send, log, clock = systemClock } = this.#options;
    return new ClientSession({
      deviceId,
      version: PROTOCOL_VERSION,
      handler,
      send,
      log,
      clock,
      executor: this.#executor,
    });
  }
}
