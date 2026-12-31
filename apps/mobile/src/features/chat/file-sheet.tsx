import { DownloadSimpleIcon, ShareNetworkIcon } from '@phosphor-icons/react';
import { FileContent, formatBytes, useChatActions, useDownload } from '@tethercat/chat';
import { tr } from '@tethercat/i18n';
import type { FileRef } from '@tethercat/protocol';
import { Button, Sheet, SheetContent, useToast } from '@tethercat/ui';
import { useState } from 'react';
import { useBack } from '../../lib/back-stack.js';
import { usePlatform } from '../../lib/platform-context.js';

/** 결과 파일을 받아 미리 보고, 폰에 저장하거나 다른 앱으로 보냅니다. */
export function FileSheet({ file, onClose }: { file: FileRef | undefined; onClose: () => void }) {
  useBack(file !== undefined, onClose);
  return (
    <Sheet open={file !== undefined} onOpenChange={(open) => !open && onClose()}>
      {file && <OpenedFile file={file} />}
    </Sheet>
  );
}

function OpenedFile({ file }: { file: FileRef }) {
  const { client } = useChatActions();
  const { download, restart, cancel } = useDownload(client, file);
  return (
    <SheetContent
      title={<span className="wrap-anywhere">{file.name}</span>}
      description={formatBytes(file.size)}
      closeLabel={tr('닫기', 'Close')}
      {...(download.status === 'ready' && {
        footer: <FileButtons file={file} data={download.data} />,
      })}
    >
      <FileContent file={file} download={download} onCancel={cancel} onRestart={restart} />
    </SheetContent>
  );
}

function FileButtons({ file, data }: { file: FileRef; data: Uint8Array<ArrayBuffer> }) {
  const platform = usePlatform();
  const toast = useToast();
  const [busy, setBusy] = useState<'save' | 'share'>();
  const run = async (action: 'save' | 'share') => {
    setBusy(action);
    try {
      const { name, mime } = file;
      if (action === 'share') await platform.shareFile({ name, mime, data });
      else if (await platform.saveFile?.({ name, mime, data }))
        toast({ title: tr('저장했습니다', 'Saved') });
    } catch {
      const title =
        action === 'save'
          ? tr('저장하지 못했습니다.', 'Couldn’t save.')
          : tr('공유하지 못했습니다.', 'Couldn’t share.');
      toast({ title, tone: 'danger' });
    }
    setBusy(undefined);
  };
  if (!platform.saveFile) {
    return (
      <Button
        block
        icon={<ShareNetworkIcon weight="bold" />}
        loading={busy === 'share'}
        onClick={() => void run('share')}
      >
        {tr('저장하거나 공유', 'Save or share')}
      </Button>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-2">
      <Button
        variant="secondary"
        icon={<ShareNetworkIcon weight="bold" />}
        disabled={busy !== undefined}
        loading={busy === 'share'}
        onClick={() => void run('share')}
      >
        {tr('공유', 'Share')}
      </Button>
      <Button
        icon={<DownloadSimpleIcon weight="bold" />}
        disabled={busy !== undefined}
        loading={busy === 'save'}
        onClick={() => void run('save')}
      >
        {tr('저장', 'Save')}
      </Button>
    </div>
  );
}
