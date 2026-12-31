import type { FileRef } from '@tethercat/protocol';
import { Banner, Button, Progress } from '@tethercat/ui';
import { errorMessage } from '../errors.js';
import { FilePreview } from './file-preview.js';
import { formatBytes } from './format-bytes.js';
import type { Download } from './use-download.js';
import { t } from '../messages/index.js';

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
            label={t('files.downloading-file')}
            value={(download.received / Math.max(1, file.size)) * 100}
          />
          <p className="text-center text-label text-text-muted tabular-nums">
            {formatBytes(download.received)} / {formatBytes(file.size)}
          </p>
          <Button variant="secondary" block onClick={onCancel}>
            {t('files.cancel-download')}
          </Button>
        </div>
      )}
      {(download.status === 'failed' || download.status === 'cancelled') && (
        <Banner
          tone={download.status === 'failed' ? 'danger' : 'neutral'}
          title={
            download.status === 'failed'
              ? errorMessage(download.error)
              : t('files.download-canceled')
          }
          action={
            <Button size="sm" variant="secondary" onClick={onRestart}>
              {t('files.download-again')}
            </Button>
          }
        />
      )}
      {download.status === 'ready' && <FilePreview file={file} data={download.data} />}
    </>
  );
}
