import { useEffect, useState } from 'react';
import { useChatActions } from '../chat-actions.js';
import { BytesImage } from '../files/bytes-image.js';
import { usePageVisible } from '../page-visible.js';
import { t } from '../messages/index.js';

/** 이 탭을 보고 있는 동안만 PC의 브라우저 화면을 받습니다. 보기만 하고 조작하지 않습니다. */
export function BrowserView({ isRunning, isOnline }: { isRunning: boolean; isOnline: boolean }) {
  const { client, roomId, texts } = useChatActions();
  const [frame, setFrame] = useState<Uint8Array<ArrayBuffer>>();
  const isVisible = usePageVisible();
  const isWatching = isRunning && isVisible;
  useEffect(() => {
    if (!isWatching) return undefined;
    return client.watchBrowser(roomId, (image) => setFrame(new Uint8Array(image)));
  }, [client, roomId, isWatching]);

  if (!isRunning) return <Notice>{t('runs.task-ended-so-screen')}</Notice>;
  if (!frame) {
    return <Notice>{isOnline ? t('runs.waiting-for-screen') : texts.watchLater}</Notice>;
  }
  return (
    <figure className="flex flex-col gap-2">
      <BytesImage
        data={frame}
        mime="image/jpeg"
        alt={t('runs.browser-screen-on-your-pc')}
        className="aspect-[1200/850] w-full rounded-md border border-line object-contain"
      />
      <figcaption className="text-caption text-text-muted">
        {isOnline ? t('runs.fields-such-as-passwords') : t('runs.connection-was-lost-showing-last')}
      </figcaption>
    </figure>
  );
}

const Notice = ({ children }: { children: string }) => (
  <p className="py-6 text-center text-label text-text-muted">{children}</p>
);
