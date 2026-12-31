import { errorMessage } from '@tethercat/chat';
import { Observable, type SyncClient } from '@tethercat/client';
import { tr } from '@tethercat/i18n';
import type { ConnectorLoginAnswer } from '@tethercat/protocol';
import type { Platform } from '../../platform/index.js';

/** PC가 로그인을 기다리는 시간과 같습니다. */
const TIMEOUT_MS = 5 * 60_000;

interface PendingLogin {
  /** 로그인을 시작한 PC입니다. 그사이 다른 PC를 골라도 결과는 이 PC로만 갑니다. */
  client: SyncClient;
  connectorId: string;
  state: string;
  expiresAt: number;
}

/**
 * 폰의 브라우저에서 직접 로그인하고 앱으로 돌아온 답을 PC에 넘깁니다. 이 앱이 시작한 로그인의 답만 한 번
 * 받습니다. 그래야 다른 사람이 만든 승인 링크의 결과가 이 PC에 들어오지 않습니다. 코드는 저장하지 않습니다.
 */
export class PhoneLogins {
  /** 끝내지 못한 이유입니다. 한 번 알리고 지웁니다. */
  readonly problem = new Observable<string | undefined>(undefined);
  /** 돌아온 답을 받을 수 있는 앱입니다. 아이폰 웹 앱은 받지 못합니다. */
  readonly isSupported: boolean;
  readonly #login: Platform['login'];
  #pending: PendingLogin | undefined;

  constructor(platform: Pick<Platform, 'login'>) {
    this.#login = platform.login;
    this.isSupported = platform.login !== undefined;
    platform.login?.onReturn((answer) => void this.#receive(answer));
  }

  /** 승인 화면을 열고 답을 기다립니다. */
  open(client: SyncClient, connectorId: string, url: string, state: string): void {
    this.#pending = { client, connectorId, state, expiresAt: Date.now() + TIMEOUT_MS };
    this.#login?.open(url);
  }

  async #receive(answer: ConnectorLoginAnswer): Promise<void> {
    const pending = this.#pending;
    if (!pending) {
      // 브라우저를 보는 동안 폰이 앱을 정리하면 시작한 로그인을 알 수 없습니다.
      this.problem.set(
        tr(
          '이 앱에서 시작한 로그인이 아니에요. 연동에서 연결을 다시 눌러 주세요.',
          'This sign-in wasn’t started in this app. Tap Connect again in Connectors.',
        ),
      );
      return;
    }
    // 시작하지 않은 답은 쓰지 않고, 진짜 답을 계속 기다립니다.
    if (answer.state !== pending.state) return;
    this.#pending = undefined;
    try {
      await whenSynced(pending.client, pending.expiresAt - Date.now());
      await pending.client.finishConnectorLogin(pending.connectorId, answer);
    } catch (error) {
      this.problem.set(errorMessage(error));
    }
  }
}

/** 브라우저를 보는 동안 끊긴 연결이 다시 이어지기를 기다립니다. 늦으면 그대로 보내 이유를 알립니다. */
function whenSynced(client: SyncClient, timeoutMs: number): Promise<void> {
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      stop();
      resolve();
    };
    const timer = setTimeout(finish, Math.max(0, timeoutMs));
    const stop = client.subscribe(() => {
      if (client.getState().synced) finish();
    });
    if (client.getState().synced) finish();
  });
}
