import { tr } from '@tethercat/protocol';
import { useEffect, useState } from 'react';
import { useChatActions } from '../chat-actions.js';
import { BytesImage } from '../files/bytes-image.js';
import { usePageVisible } from '../page-visible.js';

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

  if (!isRunning)
    return (
      <Notice>
        {tr('작업이 끝나 화면을 닫았어요.', 'The task ended, so the screen was closed.')}
      </Notice>
    );
  if (!frame) {
    return (
      <Notice>
        {isOnline ? tr('화면을 기다리는 중이에요.', 'Waiting for the screen.') : texts.watchLater}
      </Notice>
    );
  }
  return (
    <figure className="flex flex-col gap-2">
      <BytesImage
        data={frame}
        mime="image/jpeg"
        alt={tr('PC의 브라우저 화면', 'Browser screen on your PC')}
        className="aspect-[1200/850] w-full rounded-md border border-line object-contain"
      />
      <figcaption className="text-caption text-text-muted">
        {isOnline
          ? tr(
              '비밀번호 같은 칸은 가리고 보여 줘요. 화면은 저장하지 않아요.',
              'Fields such as passwords are hidden. The screen isn’t saved.',
            )
          : tr(
              '연결이 끊겨 마지막 화면을 보여 주고 있어요.',
              'The connection was lost. Showing the last screen.',
            )}
      </figcaption>
    </figure>
  );
}

const Notice = ({ children }: { children: string }) => (
  <p className="py-6 text-center text-label text-text-muted">{children}</p>
);
