import { errorMessage } from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import { AppErrorException, type ConnectorLink } from '@tethercat/protocol';
import { Banner, Button, LoginCode } from '@tethercat/ui';
import { useEffect, useState } from 'react';
import { usePlatform } from '../../lib/platform-context.js';
import { useConnection } from '../connection/index.js';
import { usePhoneLogins } from './phone-logins-context.js';
import { t } from '../../messages/index.js';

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
          {problem.isMissing && t('connectors.if-you-connected-different-account')}
        </Banner>
      )}
      {link?.code !== undefined && (
        <LoginCode
          label={t('connectors.sign-in-code')}
          code={link.code}
          copy={{
            getLabel: (target) => t('connectors.copy-target', { target }),
            copiedLabel: t('connectors.copied'),
            onCopy: platform.copyText,
          }}
        />
      )}
      {isOpened && isClaude && (
        <Button block loading={isChecking} onClick={check}>
          {t('connectors.check-again')}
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
          {t('connectors.start-over')}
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
          {isOpened ? t('connectors.open-approval-page-again') : t('connectors.open-approval-page')}
        </Button>
      )}
      <Button block variant="ghost" onClick={onUsePc}>
        {t('connectors.connect-on-pc')}
      </Button>
    </>
  );
}
