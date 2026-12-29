import type { ClaudeConnector } from '@tethercat/core';
import { LoginError } from './oauth/callback-server.js';

/** 확인할 때마다 Claude 실행 파일이 켜지므로 간격을 둡니다. */
const INTERVAL_MS = 15_000;
const TIMEOUT_MS = 10 * 60_000;

export interface WatchConnectorOptions {
  /** PC의 Claude 계정에서 지금 연결된 커넥터를 찾습니다. */
  find: () => Promise<ClaudeConnector | undefined>;
  signal: AbortSignal;
  onError: (error: unknown) => void;
  intervalMs?: number;
  timeoutMs?: number;
}

export interface ConnectorWatch {
  /** 승인이 끝나면 커넥터를, 시간이 지나거나 취소하면 `LoginError`를 던집니다. */
  found: Promise<ClaudeConnector>;
  /** 다음 차례를 기다리지 않고 확인합니다. 연결됐으면 `true`입니다. */
  check: () => Promise<boolean>;
  stop: () => void;
}

/** 브라우저에서 승인할 때까지 기다립니다. claude.ai는 승인이 끝난 것을 앱에 알려 주지 않습니다. */
export function watchConnector({
  find,
  signal,
  onError,
  intervalMs = INTERVAL_MS,
  timeoutMs = TIMEOUT_MS,
}: WatchConnectorOptions): ConnectorWatch {
  const { promise: found, resolve, reject } = Promise.withResolvers<ClaudeConnector>();
  let running: Promise<boolean> | undefined;
  const run = () =>
    (running ??= find()
      .then((connector) => {
        if (connector) resolve(connector);
        return connector !== undefined;
      })
      .finally(() => {
        running = undefined;
      }));

  const interval = setInterval(() => void run().catch(onError), intervalMs);
  const timeout = setTimeout(() => reject(new LoginError('timeout')), timeoutMs);
  const cancel = () => reject(new LoginError('cancelled'));
  signal.addEventListener('abort', cancel, { once: true });
  if (signal.aborted) cancel();
  const stop = () => {
    clearInterval(interval);
    clearTimeout(timeout);
    signal.removeEventListener('abort', cancel);
  };
  found.then(stop, stop);

  return {
    found,
    stop,
    check: async () => {
      // 하던 확인은 승인하기 전에 시작했을 수 있어, 찾지 못했으면 한 번 더 확인합니다.
      if (running && (await running)) return true;
      return run();
    },
  };
}
