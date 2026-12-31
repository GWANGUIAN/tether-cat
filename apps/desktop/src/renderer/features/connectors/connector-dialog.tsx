import type { ConnectorSummary, ConnectorTestResult } from '@tethercat/protocol';
import { Button, ConnectorDetail, DialogContent } from '@tethercat/ui';
import { useEffect, useEffectEvent, useState } from 'react';
import type { AppState } from '../../../shared/app-state.js';
import { desktop, errorMessage, unwrap, useAction } from '../../lib/desktop.js';
import { ClientForm } from './client-form.js';
import { ConnectorCode } from './connector-code.js';
import { tileState, unverifiedNote } from './tile-state.js';
import { t } from '../../../messages/index.js';

export interface ConnectorDialogProps {
  connector: ConnectorSummary;
  clients: AppState['connectors']['clients'];
  /** 직접 추가한 연동의 주소나 명령입니다. */
  customTarget: string | undefined;
  onClose: () => void;
}

function waitingText({ approval }: ConnectorSummary): string {
  if (!approval) return t('connectors.preparing-connection');
  if (approval.signIn === 'code') {
    return t('connectors.when-browser-opens-enter-code');
  }
  if (approval.signIn === 'redirect') return t('connectors.signing-in-on-your-phone');
  if (approval.account === undefined) return t('connectors.sign-in-when-browser-opens');
  return t('connectors.when-claude-ai-opens', { account: approval.account });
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
    <DialogContent title={name} closeLabel={t('connectors.close')}>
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
          { title: t('connectors.how-to-connect'), items: help },
          {
            title: t('connectors.connects-to'),
            items: customTarget === undefined ? [] : [customTarget],
          },
        ]}
      >
        {connecting ? (
          <>
            {isClaude && (
              <Button loading={check.pending} onClick={() => check.run()}>
                {t('connectors.check-again')}
              </Button>
            )}
            {approval?.signIn === 'code' && <ConnectorCode id={id} />}
            {approval && approval.signIn !== 'redirect' && (
              <Button variant="secondary" loading={reopen.pending} onClick={reopen.run}>
                {t('connectors.open-browser-again')}
              </Button>
            )}
            <Button variant="ghost" loading={disconnect.pending} onClick={disconnect.run}>
              {t('connectors.cancel')}
            </Button>
          </>
        ) : isConnected ? (
          <>
            <Button variant="secondary" loading={test.pending} onClick={test.run}>
              {t('connectors.test-connection')}
            </Button>
            <Button variant="ghost" loading={disconnect.pending} onClick={disconnect.run}>
              {t('connectors.disconnect')}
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
                  ? t('connectors.reconnect')
                  : methods.length === 1
                    ? t('connectors.connect')
                    : method.name}
              </Button>
            ) : (
              <Button
                key={method.id}
                variant="secondary"
                aria-expanded={isRegistering}
                onClick={() => setIsRegistering(!isRegistering)}
              >
                {t('connectors.name-setup-needed', { name: method.name })}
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
            {t('connectors.change-registered-values')}
          </Button>
        )}
        {customTarget !== undefined && (
          <Button variant="ghost" loading={remove.pending} onClick={remove.run}>
            {t('connectors.remove-from-list')}
          </Button>
        )}
        {isRegistering && client && (
          <ClientForm client={client} onSaved={() => setIsRegistering(false)} />
        )}
      </ConnectorDetail>
    </DialogContent>
  );
}
