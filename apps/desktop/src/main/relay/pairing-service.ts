import { type PairingAttempt, RelayRequestError } from '@tethercat/link';
import { tr } from '@tethercat/i18n';
import { AppErrorException, createAppError } from '@tethercat/protocol';
import type { AppState } from '../../shared/app-state.js';
import type { WriteLog } from '../diagnostic-log.js';
import type { RelayConnection } from './relay-connection.js';

export type PairingState = AppState['pairing'];

/** 화면에 보일 QR의 내용이나 코드입니다. 비밀 값이 있어 상태와 로그에 넣지 않습니다. */
export interface PairingOfferView {
  kind: 'qr' | 'code';
  value: string;
  expiresAt: number;
}

export interface PairingServiceOptions {
  /** 중계 서버에 접속돼 있을 때만 돌려줍니다. */
  connection: () => RelayConnection | undefined;
  log: WriteLog;
  onChange: () => void;
}

/** 다른 PC가 같은 코드를 쓰고 있을 때 새 코드로 다시 시도하는 횟수입니다. */
const MAX_CODE_ATTEMPTS = 3;

/** 폰 연결 화면의 진행 상태입니다. 암호 확인은 `link`가 합니다. */
export class PairingService {
  readonly #options: PairingServiceOptions;
  #state: PairingState = { status: 'idle' };
  #answer: ((matches: boolean) => void) | undefined;

  constructor(options: PairingServiceOptions) {
    this.#options = options;
  }

  get state(): PairingState {
    return this.#state;
  }

  /** 새 QR이나 코드를 만듭니다. 이전 것은 바로 쓸 수 없게 됩니다. */
  async start(kind: 'qr' | 'code'): Promise<PairingOfferView> {
    const connection = this.#options.connection();
    if (!connection) throw offline();
    this.#setState({ status: 'waiting' });
    for (let attempt = 1; ; attempt++) {
      const offer = createOffer(connection, kind);
      try {
        // 중계 서버가 새 폰을 받을 준비를 한 뒤에 화면에 보입니다.
        await connection.client.openPairing(kind === 'code' ? offer.value : undefined);
        return offer;
      } catch (error) {
        const code = error instanceof RelayRequestError ? error.code : undefined;
        if (code === 'CODE_UNAVAILABLE' && attempt < MAX_CODE_ATTEMPTS) continue;
        connection.link.pairing.cancel();
        this.#setState({ status: 'idle' });
        if (code === undefined) throw error;
        this.#options.log('pairing.unavailable', { code });
        throw offline();
      }
    }
  }

  /** 화면을 닫았습니다. */
  cancel(): void {
    const connection = this.#options.connection();
    connection?.link.pairing.cancel();
    if (connection) this.#closeWindow(connection);
    this.#settle(false);
    this.#setState({ status: 'idle' });
  }

  /** 두 화면의 숫자가 같은지 사용자가 답했습니다. `digits`는 답할 때 화면에 보이던 숫자입니다. */
  answer({ digits, matches }: { digits: string; matches: boolean }): void {
    if (this.#state.status === 'confirm' && this.#state.digits === digits) this.#settle(matches);
  }

  /** `link`가 숫자를 비교해 달라고 부릅니다. */
  readonly confirmDigits = (request: { phoneName: string; digits: string }): Promise<boolean> => {
    this.#settle(false);
    this.#setState({ status: 'confirm', ...request, answered: false });
    return new Promise((resolve) => {
      this.#answer = resolve;
    });
  };

  /** 폰 하나와의 연결 과정이 끝날 때마다 `link`가 부릅니다. */
  readonly finishAttempt = ({ phone, offer }: PairingAttempt): void => {
    this.#answer = undefined;
    if (phone) this.#end({ status: 'ended', result: 'paired', phoneName: phone.name });
    // 코드를 잘못 넣었을 뿐이면 같은 코드로 다시 할 수 있습니다.
    else if (offer === 'active') this.#setState({ status: 'waiting' });
    // 새 QR로 바꾸거나 화면을 닫으면서 끝난 이전 과정입니다.
    else if (offer !== 'cancelled') {
      this.#end({ status: 'ended', result: offer === 'used' ? 'failed' : offer });
    }
  };

  #settle(matches: boolean): void {
    this.#answer?.(matches);
    this.#answer = undefined;
    if (this.#state.status === 'confirm') this.#setState({ ...this.#state, answered: true });
  }

  #end(state: PairingState): void {
    const connection = this.#options.connection();
    if (connection) this.#closeWindow(connection);
    this.#setState(state);
  }

  #closeWindow({ client }: RelayConnection): void {
    // 닫지 못해도 유효 시간이 지나면 중계 서버가 스스로 닫습니다.
    client.closePairing().catch((error: unknown) => {
      this.#options.log('pairing.close_failed', {
        code: error instanceof RelayRequestError ? error.code : 'unknown',
      });
    });
  }

  #setState(state: PairingState): void {
    this.#state = state;
    this.#options.onChange();
  }
}

function createOffer({ url, link }: RelayConnection, kind: 'qr' | 'code'): PairingOfferView {
  if (kind === 'qr') {
    const { text, expiresAt } = link.pairing.createQr(url);
    return { kind, value: text, expiresAt };
  }
  const { code, expiresAt } = link.pairing.createCode();
  return { kind, value: code, expiresAt };
}

const offline = () =>
  new AppErrorException(
    createAppError(
      'PC_OFFLINE',
      tr(
        '중계 서버에 연결되지 않았습니다. 상태 화면에서 연결을 확인한 뒤 다시 해 주세요.',
        'Not connected to the relay server. Check the connection on the Status screen, then try again.',
      ),
    ),
  );
