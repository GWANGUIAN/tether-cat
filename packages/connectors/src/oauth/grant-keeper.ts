import { refreshAuthorization } from '@modelcontextprotocol/sdk/client/auth.js';
import {
  InvalidClientError,
  InvalidGrantError,
  UnauthorizedClientError,
} from '@modelcontextprotocol/sdk/server/auth/errors.js';
import type { SecretName, SecretStore } from '@tethercat/core';
import { tr } from '@tethercat/i18n';
import { AppErrorException, createAppError } from '@tethercat/protocol';
import { z } from 'zod';
import { type Grant, grantSchema, withTokens } from './grant.js';
import { createSecureFetch } from './secure-fetch.js';

/** 쓰는 도중에 만료되지 않게 조금 먼저 갱신합니다. */
const REFRESH_BEFORE_MS = 60_000;

export interface GrantKeeperOptions {
  secretName: SecretName;
  secrets: SecretStore;
  /** 토큰을 보내도 되는 곳입니다. */
  origins: readonly string[];
  /** 오류 안내에 쓸 연동의 이름입니다. */
  name: string;
  /** 갱신할 수 없어 다시 로그인해야 합니다. */
  onLoginRequired: () => void;
}

/** 연동 하나의 토큰을 보관하고 갱신합니다. 토큰은 이 클래스 밖으로 나가지 않습니다. */
export class GrantKeeper {
  readonly #options: GrantKeeperOptions;
  /** 갱신 토큰은 한 번만 쓸 수 있는 서버가 많아 동시에 갱신하지 않습니다. */
  #refreshing: Promise<Grant> | undefined;

  constructor(options: GrantKeeperOptions) {
    this.#options = options;
  }

  async save(grant: Grant): Promise<void> {
    await this.#options.secrets.set(this.#options.secretName, JSON.stringify(grant));
  }

  async load(): Promise<Grant | undefined> {
    const saved = await this.#options.secrets.get(this.#options.secretName);
    return saved === undefined ? undefined : grantSchema.parse(JSON.parse(saved));
  }

  async clear(): Promise<void> {
    await this.#options.secrets.delete(this.#options.secretName);
  }

  /** 서비스에 보내는 요청에만 토큰을 붙입니다. 거절되면 한 번 갱신해 다시 보냅니다. */
  readonly fetch = async (
    url: string | URL | Request,
    init: RequestInit = {},
  ): Promise<Response> => {
    const target = new URL(url instanceof Request ? url.url : url);
    if (!this.#options.origins.includes(target.origin)) throw new Error('unexpected origin');
    const grant = await this.#current();
    const response = await send(target, init, grant);
    if (response.status !== 401) return response;
    await response.body?.cancel();
    const retried = await send(target, init, await this.#refresh(grant));
    if (retried.status === 401) throw await this.#loginRequired();
    return retried;
  };

  async #current(): Promise<Grant> {
    const grant = await this.load();
    if (!grant) throw await this.#loginRequired();
    const isFresh = (grant.expiresAt ?? Infinity) - Date.now() > REFRESH_BEFORE_MS;
    return isFresh ? grant : this.#refresh(grant);
  }

  /** `used`로 실패한 뒤 다른 요청이 이미 갱신했으면 새 토큰을 그대로 씁니다. */
  #refresh(used: Grant): Promise<Grant> {
    this.#refreshing ??= this.#renew(used).finally(() => {
      this.#refreshing = undefined;
    });
    return this.#refreshing;
  }

  async #renew(used: Grant): Promise<Grant> {
    const grant = await this.load();
    if (!grant) throw await this.#loginRequired();
    if (grant.accessToken !== used.accessToken) return grant;
    const { refreshToken, issuer, metadata, client, resource } = grant;
    if (refreshToken === undefined) throw await this.#loginRequired();
    let tokens;
    try {
      tokens = await refreshAuthorization(issuer, {
        ...(metadata && { metadata }),
        clientInformation: client,
        refreshToken,
        ...(resource !== undefined && { resource }),
        fetchFn: withStandardErrors(createSecureFetch(new URL(this.#options.origins[0] ?? issuer))),
      });
    } catch (error) {
      if (
        error instanceof InvalidGrantError ||
        error instanceof InvalidClientError ||
        error instanceof UnauthorizedClientError
      ) {
        throw await this.#loginRequired();
      }
      // 잠시 연결되지 않은 것일 수 있어 토큰을 지우지 않습니다. 원문에는 비밀 값이 있을 수 있습니다.
      throw new AppErrorException(
        createAppError(
          'RUN_FAILED',
          tr(
            `${this.#options.name}에 연결하지 못했습니다.`,
            `Couldn’t connect to ${this.#options.name}.`,
          ),
        ),
      );
    }
    // 갱신하는 동안 해제했으면 되살리지 않습니다.
    if (!(await this.load())) throw await this.#loginRequired();
    const renewed = withTokens(grant, { refresh_token: refreshToken, ...tokens }, Date.now());
    await this.save(renewed);
    return renewed;
  }

  async #loginRequired(): Promise<AppErrorException> {
    await this.clear();
    this.#options.onLoginRequired();
    return new AppErrorException(
      createAppError(
        'CONNECTOR_AUTH_REQUIRED',
        tr(
          `${this.#options.name}의 로그인이 풀렸습니다. 연동에서 다시 연결해 주세요.`,
          `You’ve been signed out of ${this.#options.name}. Reconnect it in Connectors.`,
        ),
      ),
    );
  }
}

/** GitHub는 갱신을 거절할 때도 200으로 답하고 표준에 없는 이름을 씁니다. SDK가 알아보게 바꿉니다. */
const withStandardErrors =
  (fetchFn: ReturnType<typeof createSecureFetch>): typeof fetchFn =>
  async (url, init) => {
    const response = await fetchFn(url, init);
    if (!response.ok) return response;
    const body = await response.text();
    const refused = refusalSchema.safeParse(parseJson(body));
    if (!refused.success) return new Response(body, response);
    const error = refused.data.error === 'bad_refresh_token' ? 'invalid_grant' : refused.data.error;
    return Response.json({ error }, { status: 400 });
  };

const refusalSchema = z.object({ error: z.string() });

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    // 형식이 다른 답은 SDK가 오류로 처리합니다.
    return undefined;
  }
};

function send(url: URL, init: RequestInit, grant: Grant): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('authorization', `Bearer ${grant.accessToken}`);
  return fetch(url, { ...init, headers, redirect: 'error' });
}
