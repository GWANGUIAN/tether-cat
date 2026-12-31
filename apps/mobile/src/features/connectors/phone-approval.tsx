import { errorMessage } from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import { tr } from '@tethercat/i18n';
import { AppErrorException, type ConnectorLink } from '@tethercat/protocol';
import { Banner, Button, LoginCode } from '@tethercat/ui';
import { useEffect, useState } from 'react';
import { usePlatform } from '../../lib/platform-context.js';
import { useConnection } from '../connection/index.js';
import { usePhoneLogins } from './phone-logins-context.js';

export interface PhoneApprovalProps {
  client: SyncClient;
  connectorId: string;
  /** 서비스에 직접 로그인하는 방법입니다. 없으면 claude.ai에서 승인합니다. */
  signIn: string | undefined;
  /** PC의 브라우저에서 이어서 합니다. */
  onUsePc: () => void;
}

interface Problem {
  title: string;
  /** 승인을 마치지 않았거나 다른 계정에 연결했습니다. */
  isMissing: boolean;
}

const toProblem = (error: unknown): Problem => ({
  title: errorMessage(error),
  isMissing:
    error instanceof AppErrorException && error.appError.code === 'CONNECTOR_NOT_FOUND_IN_ACCOUNT',
});

/**
 * 폰의 브라우저에서 승인하고 돌아오면 바로 확인합니다. 주소를 먼저 받아 두고 누를 때 엽니다. 받은 뒤에 열면
 * iOS가 새 창을 막습니다. 직접 로그인은 끝나면 PC가 스스로 알게 되므로 확인하지 않습니다.
 */
export function PhoneApproval({ client, connectorId, signIn, onUsePc }: PhoneApprovalProps) {
  const platform = usePlatform();
  const logins = usePhoneLogins();
  const isClaude = signIn === undefined;
  const isOnline = useConnection(client).status === 'online';
  const [isLoading, setIsLoading] = useState(true);
  const [link, setLink] = useState<ConnectorLink>();
  const [problem, setProblem] = useState<Problem>();
  const [isOpened, setIsOpened] = useState(false);
  const [isChecking, setIsChecking] = useState(false);

  useEffect(() => {
    if (!isLoading || !isOnline) return undefined;
    let isStale = false;
    client
      .readConnectorLink(connectorId)
      .then(
        (received) => !isStale && setLink(received),
        (error: unknown) => !isStale && setProblem(toProblem(error)),
      )
      .finally(() => !isStale && setIsLoading(false));
    return () => {
      isStale = true;
    };
  }, [client, connectorId, isLoading, isOnline]);

  const check = () => {
    setProblem(undefined);
    setIsChecking(true);
  };
  useEffect(() => {
    if (!isOpened || !isClaude) return undefined;
    const update = () => {
      if (document.hidden) return;
      setProblem(undefined);
      setIsChecking(true);
    };
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, [isOpened, isClaude]);
  useEffect(() => {
    // 브라우저를 보는 동안 PC와 끊겼으면 다시 이어진 뒤에 확인합니다.
    if (!isChecking || !isOnline) return undefined;
    let isStale = false;
    client
      .checkConnector(connectorId)
      .catch((error: unknown) => !isStale && setProblem(toProblem(error)))
      .finally(() => !isStale && setIsChecking(false));
    return () => {
      isStale = true;
    };
  }, [client, connectorId, isChecking, isOnline]);

  return (
    <>
      {problem && (
        <Banner tone="accent" role="alert" title={problem.title}>
          {problem.isMissing &&
            tr(
              '다른 계정에 연결했다면, 그 계정에 남은 연결은 claude.ai에서 지워 주세요.',
              'If you connected a different account, remove the connection left on that account at claude.ai.',
            )}
        </Banner>
      )}
      {link?.code !== undefined && (
        <LoginCode
          label={tr('로그인 코드', 'Sign-in code')}
          code={link.code}
          copy={{
            getLabel: (target) => tr(`${target} 복사`, `Copy ${target}`),
            copiedLabel: tr('복사했어요', 'Copied'),
            onCopy: platform.copyText,
          }}
        />
      )}
      {isOpened && isClaude && (
        <Button block loading={isChecking} onClick={check}>
          {tr('다시 확인', 'Check again')}
        </Button>
      )}
      {link === undefined && problem ? (
        <Button
          block
          onClick={() => {
            setProblem(undefined);
            setIsLoading(true);
          }}
        >
          {tr('다시 준비하기', 'Start over')}
        </Button>
      ) : (
        <Button
          block
          variant={isOpened && isClaude ? 'secondary' : 'primary'}
          loading={link === undefined}
          onClick={() => {
            if (link === undefined) return;
            setIsOpened(true);
            if (link.state === undefined) platform.openLink(link.url);
            else logins.open(client, connectorId, link.url, link.state);
          }}
        >
          {isOpened
            ? tr('승인 화면 다시 열기', 'Open approval page again')
            : tr('승인 화면 열기', 'Open approval page')}
        </Button>
      )}
      <Button block variant="ghost" onClick={onUsePc}>
        {tr('PC에서 연결', 'Connect on PC')}
      </Button>
    </>
  );
}
