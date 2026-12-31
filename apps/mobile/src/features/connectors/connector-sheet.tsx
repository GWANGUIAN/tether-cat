import { errorMessage } from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import { tr } from '@tethercat/i18n';
import type { ApprovalDevice, ConnectorSummary, ConnectorTestResult } from '@tethercat/protocol';
import { Button, ConnectorDetail, Sheet, SheetContent, useToast } from '@tethercat/ui';
import { useState } from 'react';
import { useBack } from '../../lib/back-stack.js';
import { connectChoices, waitingText } from './connect-choices.js';
import { PhoneApproval } from './phone-approval.js';
import { usePhoneLogins } from './phone-logins-context.js';
import { tileState, unverifiedNote } from './tile-state.js';

export interface ConnectorSheetProps {
  client: SyncClient;
  /** 있으면 열립니다. */
  connector: ConnectorSummary | undefined;
  onClose: () => void;
}

/** 연동 하나를 연결, 시험, 해제합니다. claude.ai의 승인은 폰에서도 할 수 있습니다. */
export function ConnectorSheet({ client, connector, onClose }: ConnectorSheetProps) {
  useBack(connector !== undefined, onClose);
  return (
    <Sheet open={connector !== undefined} onOpenChange={(open) => !open && onClose()}>
      {connector && (
        <SheetContent title={connector.name} closeLabel={tr('닫기', 'Close')}>
          <Detail key={connector.id} client={client} connector={connector} />
        </SheetContent>
      )}
    </Sheet>
  );
}

function Detail({ client, connector }: { client: SyncClient; connector: ConnectorSummary }) {
  const { id, description, account, problem, status, approval, connecting = false } = connector;
  const { permissions = [], help = [], methods = [] } = connector;
  const { isSupported } = usePhoneLogins();
  const toast = useToast();
  const [result, setResult] = useState<ConnectorTestResult>();
  const [pending, setPending] = useState<string>();
  const run = async (name: string, action: () => Promise<ConnectorTestResult | void>) => {
    if (pending !== undefined) return;
    setPending(name);
    setResult(undefined);
    try {
      const outcome = await action();
      if (outcome) setResult(outcome);
    } catch (error) {
      toast({ title: errorMessage(error), tone: 'danger' });
    } finally {
      setPending(undefined);
    }
  };
  const disconnect = () => void run('disconnect', () => client.disconnectConnector(id));
  const connect = (method: string, openOn: ApprovalDevice) =>
    void run(`${method} ${openOn}`, () => client.connectConnector(id, method, openOn));

  const { signIn } = approval ?? {};
  /** 폰에서 하던 방식 그대로 PC에서 이어 합니다. */
  const approving = signIn
    ? methods.find(({ phoneSignIn }) => phoneSignIn === signIn)?.id
    : 'claude-ai';

  return (
    <ConnectorDetail
      id={id}
      {...tileState(connector)}
      note={connector.unverified ? unverifiedNote : undefined}
      description={description}
      account={account}
      problem={problem}
      result={result}
      waiting={connecting ? waitingText(connector) : undefined}
      sections={[...permissions, { title: tr('연결 방법', 'How to connect'), items: help }]}
    >
      {connecting ? (
        <>
          {approval?.openOn === 'phone' && (
            <PhoneApproval
              client={client}
              connectorId={id}
              signIn={signIn}
              onUsePc={() => approving !== undefined && connect(approving, 'pc')}
            />
          )}
          <Button block variant="secondary" loading={pending === 'disconnect'} onClick={disconnect}>
            {tr('연결 취소', 'Cancel')}
          </Button>
        </>
      ) : status === 'connected' ? (
        <>
          <Button
            block
            variant="secondary"
            loading={pending === 'test'}
            onClick={() => void run('test', () => client.testConnector(id))}
          >
            {tr('연결 시험', 'Test connection')}
          </Button>
          <Button block variant="ghost" loading={pending === 'disconnect'} onClick={disconnect}>
            {tr('연결 해제', 'Disconnect')}
          </Button>
        </>
      ) : (
        connectChoices(connector, isSupported).map(({ method, openOn, label }, index) => (
          <Button
            key={`${method} ${openOn}`}
            block
            variant={index === 0 ? 'primary' : 'secondary'}
            loading={pending === `${method} ${openOn}`}
            onClick={() => connect(method, openOn)}
          >
            {label}
          </Button>
        ))
      )}
    </ConnectorDetail>
  );
}
