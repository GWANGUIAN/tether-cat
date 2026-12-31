import { tr } from '@tethercat/i18n';
import type { FileRef } from '@tethercat/protocol';
import { Banner, Button, Progress } from '@tethercat/ui';
import { errorMessage } from '../errors.js';
import { FilePreview } from './file-preview.js';
import { formatBytes } from './format-bytes.js';
import type { Download } from './use-download.js';

export interface FileContentProps {
  file: FileRef;
  /** `useDownload`로 받는 상태입니다. */
  download: Download;
  onCancel: () => void;
  onRestart: () => void;
}

/** 파일을 받는 동안에는 진행률을, 다 받으면 미리보기를 보여 줍니다. */
export function FileContent({ file, download, onCancel, onRestart }: FileContentProps) {
  return (
    <>
      {download.status === 'loading' && (
        <div className="flex flex-col gap-4 py-6">
          <Progress
            label={tr('파일 받는 중', 'Downloading the file')}
            value={(download.received / Math.max(1, file.size)) * 100}
          />
          <p className="text-center text-label text-text-muted tabular-nums">
            {formatBytes(download.received)} / {formatBytes(file.size)}
          </p>
          <Button variant="secondary" block onClick={onCancel}>
            {tr('받기 취소', 'Cancel download')}
          </Button>
        </div>
      )}
      {(download.status === 'failed' || download.status === 'cancelled') && (
        <Banner
          tone={download.status === 'failed' ? 'danger' : 'neutral'}
          title={
            download.status === 'failed'
              ? errorMessage(download.error)
              : tr('파일 받기를 취소했어요', 'Download canceled')
          }
          action={
            <Button size="sm" variant="secondary" onClick={onRestart}>
              {tr('다시 받기', 'Download again')}
            </Button>
          }
        />
      )}
      {download.status === 'ready' && <FilePreview file={file} data={download.data} />}
    </>
  );
}
