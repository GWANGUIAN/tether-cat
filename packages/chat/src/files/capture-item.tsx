import type { TimelineItem } from '@tethercat/protocol';
import { Button } from '@tethercat/ui';
import { useChatActions } from '../chat-actions.js';
import { errorMessage } from '../errors.js';
import { BytesImage } from './bytes-image.js';
import { useDownload } from './use-download.js';
import { t } from '../messages/index.js';

/** 작업 중에 찍은 화면입니다. 누르면 크게 보고 저장할 수 있습니다. */
export function CaptureItem({ item }: { item: Extract<TimelineItem, { kind: 'image' }> }) {
  const { client, openFile } = useChatActions();
  const { download, restart } = useDownload(client, item);
  return (
    <figure className="flex flex-col gap-1.5">
      {/* 받는 동안에도 자리를 지켜 대화가 밀리지 않습니다. PC 창의 비율입니다. */}
      <div className="grid aspect-[1200/850] w-full place-items-center overflow-hidden rounded-md border border-line bg-surface">
        {download.status === 'ready' ? (
          <button
            type="button"
            className="pressable focus-ring size-full"
            onClick={() =>
              openFile({
                blobId: item.blobId,
                name: t('files.screenshot-jpg'),
                mime: 'image/jpeg',
                size: download.data.length,
              })
            }
          >
            <BytesImage
              data={download.data}
              mime="image/jpeg"
              alt={item.alt}
              className="size-full object-contain"
            />
          </button>
        ) : download.status === 'failed' ? (
          <div className="flex flex-col items-center gap-2 px-4 text-center text-label text-text-muted">
            {errorMessage(download.error)}
            <Button size="sm" variant="secondary" onClick={restart}>
              {t('files.download-again')}
            </Button>
          </div>
        ) : (
          <span className="text-label text-text-muted">{t('files.loading-screenshot')}</span>
        )}
      </div>
      <figcaption className="text-caption text-text-muted">{item.alt}</figcaption>
    </figure>
  );
}
