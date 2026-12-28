import { DownloadSimpleIcon, ShareNetworkIcon } from '@phosphor-icons/react';
import type { FileRef } from '@tethercat/protocol';
import { Banner, Button, Progress, Sheet, SheetContent, useToast } from '@tethercat/ui';
import { useState } from 'react';
import { useBack } from '../../../lib/back-stack.js';
import { errorMessage } from '../../../lib/errors.js';
import { usePlatform } from '../../../lib/platform-context.js';
import { useChatActions } from '../chat-actions.js';
import { FilePreview } from './file-preview.js';
import { formatBytes } from './format-bytes.js';
import { useDownload } from './use-download.js';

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
      closeLabel="닫기"
      {...(download.status === 'ready' && {
        footer: <FileButtons file={file} data={download.data} />,
      })}
    >
      {download.status === 'loading' && (
        <div className="flex flex-col gap-4 py-6">
          <Progress
            label="파일 받는 중"
            value={(download.received / Math.max(1, file.size)) * 100}
          />
          <p className="text-center text-label text-text-muted tabular-nums">
            {formatBytes(download.received)} / {formatBytes(file.size)}
          </p>
          <Button variant="secondary" block onClick={cancel}>
            받기 취소
          </Button>
        </div>
      )}
      {(download.status === 'failed' || download.status === 'cancelled') && (
        <Banner
          tone={download.status === 'failed' ? 'danger' : 'neutral'}
          title={
            download.status === 'failed' ? errorMessage(download.error) : '파일 받기를 취소했어요'
          }
          action={
            <Button size="sm" variant="secondary" onClick={restart}>
              다시 받기
            </Button>
          }
        />
      )}
      {download.status === 'ready' && <FilePreview file={file} data={download.data} />}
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
      else if (await platform.saveFile?.({ name, mime, data })) toast({ title: '저장했습니다' });
    } catch {
      const title = action === 'save' ? '저장하지 못했습니다.' : '공유하지 못했습니다.';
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
        저장하거나 공유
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
        공유
      </Button>
      <Button
        icon={<DownloadSimpleIcon weight="bold" />}
        disabled={busy !== undefined}
        loading={busy === 'save'}
        onClick={() => void run('save')}
      >
        저장
      </Button>
    </div>
  );
}
