import { tr } from '@tethercat/i18n';
import type { ConnectorSummary, ConnectorTestResult } from '@tethercat/protocol';
import { Button, ConnectorDetail, DialogContent } from '@tethercat/ui';
import { useEffect, useEffectEvent, useState } from 'react';
import type { AppState } from '../../../shared/app-state.js';
import { desktop, errorMessage, unwrap, useAction } from '../../lib/desktop.js';
import { ClientForm } from './client-form.js';
import { ConnectorCode } from './connector-code.js';
import { tileState, unverifiedNote } from './tile-state.js';

export interface ConnectorDialogProps {
  connector: ConnectorSummary;
  clients: AppState['connectors']['clients'];
  /** 직접 추가한 연동의 주소나 명령입니다. */
  customTarget: string | undefined;
  onClose: () => void;
}

function waitingText({ approval }: ConnectorSummary): string {
  if (!approval) return tr('연결을 준비하고 있어요.', 'Preparing the connection.');
  if (approval.signIn === 'code') {
    return tr(
      '브라우저가 열리면 아래 코드를 넣고 허용해 주세요. 내가 시작한 연결의 코드만 넣어야 해요.',
      'When the browser opens, enter the code below and allow access. Only enter codes from a connection you started.',
    );
  }
  if (approval.signIn === 'redirect')
    return tr('폰에서 로그인하고 있어요.', 'Signing in on your phone.');
  if (approval.account === undefined)
    return tr('브라우저가 열리면 로그인해 주세요.', 'Sign in when the browser opens.');
  return tr(
    `브라우저에 claude.ai가 열리면 맨 위에 있는 서비스의 연결을 누르고 승인해 주세요. 이 앱에서 쓰는 Claude 계정(${approval.account})으로 로그인해야 해요.`,
    `When claude.ai opens in your browser, click Connect on the service at the top and approve it. Sign in with the Claude account this app uses (${approval.account}).`,
  );
}

/** 연동 하나를 연결, 시험, 해제합니다. */
export function ConnectorDialog({
  connector,
  clients,
  customTarget,
  onClose,
}: ConnectorDialogProps) {
  const { id, name, description, account, problem, permissions = [], help = [] } = connector;
  const { methods = [], connecting = false, status, approval } = connector;
  const [result, setResult] = useState<ConnectorTestResult>();
  const [isRegistering, setIsRegistering] = useState(false);
  const connect = useAction(async (method?: string) => {
    setResult(undefined);
    await unwrap(desktop.connectConnector({ id, ...(method !== undefined && { method }) }));
  });
  const test = useAction(async () => {
    setResult(undefined);
    setResult(await unwrap(desktop.testConnector({ id })));
  });
  const reopen = useAction(async () => {
    await unwrap(desktop.reopenConnectorBrowser({ id }));
  });
  /** claude.ai에서 승인할 때만 계정이 있습니다. 직접 로그인은 끝나면 스스로 알려 줍니다. */
  const isClaude = approval?.account !== undefined;
  const check = useAction(async () => {
    setResult(undefined);
    try {
      await unwrap(desktop.checkConnector({ id }));
    } catch (error) {
      setResult({ ok: false, message: errorMessage(error) });
    }
  });
  const onReturn = useEffectEvent(() => check.run());
  useEffect(() => {
    if (!isClaude) return;
    // 브라우저에서 승인하고 돌아오면 기다리지 않고 확인합니다.
    window.addEventListener('focus', onReturn);
    return () => window.removeEventListener('focus', onReturn);
  }, [isClaude]);
  const disconnect = useAction(async () => {
    setResult(undefined);
    await unwrap(desktop.disconnectConnector({ id }));
  });
  const remove = useAction(async () => {
    await unwrap(desktop.removeConnector({ id }));
    onClose();
  });
  const client = clients.find(({ connectorIds }) => connectorIds.includes(id));
  const isConnected = status === 'connected';

  return (
    <DialogContent title={name} closeLabel={tr('닫기', 'Close')}>
      <ConnectorDetail
        id={id}
        {...tileState(connector)}
        note={connector.unverified ? unverifiedNote : undefined}
        description={description}
        account={account}
        problem={problem}
        result={result}
        waiting={connecting ? waitingText(connector) : undefined}
        sections={[
          ...permissions,
          { title: tr('연결 방법', 'How to connect'), items: help },
          {
            title: tr('연결할 곳', 'Connects to'),
            items: customTarget === undefined ? [] : [customTarget],
          },
        ]}
      >
        {connecting ? (
          <>
            {isClaude && (
              <Button loading={check.pending} onClick={() => check.run()}>
                {tr('다시 확인', 'Check again')}
              </Button>
            )}
            {approval?.signIn === 'code' && <ConnectorCode id={id} />}
            {approval && approval.signIn !== 'redirect' && (
              <Button variant="secondary" loading={reopen.pending} onClick={reopen.run}>
                {tr('브라우저 다시 열기', 'Open browser again')}
              </Button>
            )}
            <Button variant="ghost" loading={disconnect.pending} onClick={disconnect.run}>
              {tr('연결 취소', 'Cancel')}
            </Button>
          </>
        ) : isConnected ? (
          <>
            <Button variant="secondary" loading={test.pending} onClick={test.run}>
              {tr('연결 시험', 'Test connection')}
            </Button>
            <Button variant="ghost" loading={disconnect.pending} onClick={disconnect.run}>
              {tr('연결 해제', 'Disconnect')}
            </Button>
          </>
        ) : (
          methods.map((method, index) =>
            method.ready ? (
              <Button
                key={method.id}
                variant={index === 0 ? 'primary' : 'secondary'}
                loading={connect.pending}
                onClick={() => connect.run(method.id)}
              >
                {status === 'auth_required' && method.active
                  ? tr('다시 연결', 'Reconnect')
                  : methods.length === 1
                    ? tr('연결', 'Connect')
                    : method.name}
              </Button>
            ) : (
              <Button
                key={method.id}
                variant="secondary"
                aria-expanded={isRegistering}
                onClick={() => setIsRegistering(!isRegistering)}
              >
                {tr(`${method.name} (준비 필요)`, `${method.name} (setup needed)`)}
              </Button>
            ),
          )
        )}
        {client?.registered && !connecting && !isConnected && (
          <Button
            variant="ghost"
            aria-expanded={isRegistering}
            onClick={() => setIsRegistering(!isRegistering)}
          >
            {tr('등록한 값 바꾸기', 'Change registered values')}
          </Button>
        )}
        {customTarget !== undefined && (
          <Button variant="ghost" loading={remove.pending} onClick={remove.run}>
            {tr('목록에서 빼기', 'Remove from list')}
          </Button>
        )}
        {isRegistering && client && (
          <ClientForm client={client} onSaved={() => setIsRegistering(false)} />
        )}
      </ConnectorDetail>
    </DialogContent>
  );
}
