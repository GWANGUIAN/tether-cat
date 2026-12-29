import { useEffect, useState } from 'react';
import { useChatActions } from '../chat-actions.js';
import { BytesImage } from '../files/bytes-image.js';

/** 이 탭을 보고 있는 동안만 PC의 브라우저 화면을 받습니다. 보기만 하고 조작하지 않습니다. */
export function BrowserView({ isRunning, isOnline }: { isRunning: boolean; isOnline: boolean }) {
  const { client, roomId } = useChatActions();
  const [frame, setFrame] = useState<Uint8Array<ArrayBuffer>>();
  const isVisible = useIsAppVisible();
  const isWatching = isRunning && isVisible;
  useEffect(() => {
    if (!isWatching) return undefined;
    return client.watchBrowser(roomId, (image) => setFrame(new Uint8Array(image)));
  }, [client, roomId, isWatching]);

  if (!isRunning) return <Notice>작업이 끝나 화면을 닫았어요.</Notice>;
  if (!frame) {
    return <Notice>{isOnline ? '화면을 기다리는 중이에요.' : 'PC와 연결되면 보여 드려요.'}</Notice>;
  }
  return (
    <figure className="flex flex-col gap-2">
      <BytesImage
        data={frame}
        mime="image/jpeg"
        alt="PC의 브라우저 화면"
        className="aspect-[1200/850] w-full rounded-md border border-line object-contain"
      />
      <figcaption className="text-caption text-text-muted">
        {isOnline
          ? '비밀번호 같은 칸은 가리고 보여 줘요. 화면은 저장하지 않아요.'
          : '연결이 끊겨 마지막 화면을 보여 주고 있어요.'}
      </figcaption>
    </figure>
  );
}

const Notice = ({ children }: { children: string }) => (
  <p className="py-6 text-center text-label text-text-muted">{children}</p>
);

/** 다른 앱으로 넘어가 있는 동안에는 받지 않습니다. */
function useIsAppVisible(): boolean {
  const [isVisible, setIsVisible] = useState(() => !document.hidden);
  useEffect(() => {
    const update = () => setIsVisible(!document.hidden);
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return isVisible;
}
