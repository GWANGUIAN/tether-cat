import type { SyncClient } from '@tethercat/client';
import type { ConnectorSummary, ConnectorTestResult } from '@tethercat/protocol';
import { Button, ConnectorDetail, Sheet, SheetContent, useToast } from '@tethercat/ui';
import { useState } from 'react';
import { useBack } from '../../lib/back-stack.js';
import { errorMessage } from '../../lib/errors.js';
import { tileState, unverifiedNote } from './tile-state.js';

export interface ConnectorSheetProps {
  client: SyncClient;
  /** 있으면 열립니다. */
  connector: ConnectorSummary | undefined;
  onClose: () => void;
}

/** 연동 하나를 연결, 시험, 해제합니다. 로그인은 PC의 브라우저에서 합니다. */
export function ConnectorSheet({ client, connector, onClose }: ConnectorSheetProps) {
  useBack(connector !== undefined, onClose);
  return (
    <Sheet open={connector !== undefined} onOpenChange={(open) => !open && onClose()}>
      {connector && (
        <SheetContent title={connector.name} closeLabel="닫기">
          <Detail key={connector.id} client={client} connector={connector} />
        </SheetContent>
      )}
    </Sheet>
  );
}

function Detail({ client, connector }: { client: SyncClient; connector: ConnectorSummary }) {
  const { id, description, account, problem, status, connecting = false } = connector;
  const { permissions = [], methods = [], help = [] } = connector;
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
  const ready = methods.filter((method) => method.ready);

  return (
    <ConnectorDetail
      {...tileState(connector)}
      note={connector.unverified ? unverifiedNote : undefined}
      description={description}
      account={account}
      problem={problem}
      result={result}
      waiting={connecting ? '연결하고 있어요. PC에 브라우저가 열리면 로그인해 주세요.' : undefined}
      sections={[...permissions, { title: '연결 방법', items: help }]}
    >
      {connecting ? (
        <Button block variant="secondary" loading={pending === 'disconnect'} onClick={disconnect}>
          연결 취소
        </Button>
      ) : status === 'connected' ? (
        <>
          <Button
            block
            variant="secondary"
            loading={pending === 'test'}
            onClick={() => void run('test', () => client.testConnector(id))}
          >
            연결 시험
          </Button>
          <Button block variant="ghost" loading={pending === 'disconnect'} onClick={disconnect}>
            연결 해제
          </Button>
        </>
      ) : (
        ready.map((method, index) => (
          <Button
            key={method.id}
            block
            variant={index === 0 ? 'primary' : 'secondary'}
            loading={pending === method.id}
            onClick={() => void run(method.id, () => client.connectConnector(id, method.id))}
          >
            {status === 'auth_required' && method.active
              ? '다시 연결'
              : ready.length === 1
                ? '연결'
                : method.name}
          </Button>
        ))
      )}
    </ConnectorDetail>
  );
}
