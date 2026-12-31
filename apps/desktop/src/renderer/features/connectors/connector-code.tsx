import { LoginCode, useToast } from '@tethercat/ui';
import { useEffect, useState } from 'react';
import { desktop, unwrap } from '../../lib/desktop.js';
import { t } from '../../../messages/index.js';

/** 서비스에 넣을 코드입니다. 앱의 상태에는 없으므로 보일 때 따로 읽습니다. */
export function ConnectorCode({ id }: { id: string }) {
  const toast = useToast();
  const [code, setCode] = useState<string>();
  useEffect(() => {
    let isStale = false;
    unwrap(desktop.readConnectorCode({ id })).then(
      (result) => !isStale && setCode(result.code),
      // 그사이 로그인이 끝났습니다. 상태가 바뀌면 이 화면도 사라집니다.
      () => {},
    );
    return () => {
      isStale = true;
    };
  }, [id]);
  if (code === undefined) return null;
  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      toast({ title: t('connectors.couldnt-copy'), tone: 'danger' });
      return false;
    }
  };
  return (
    <LoginCode
      label={t('connectors.sign-in-code')}
      code={code}
      copy={{
        getLabel: (target) => t('connectors.copy-target', { target }),
        copiedLabel: t('connectors.copied'),
        onCopy: copyText,
      }}
    />
  );
}
