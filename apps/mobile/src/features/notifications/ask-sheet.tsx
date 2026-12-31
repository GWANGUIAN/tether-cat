import { tr } from '@tethercat/protocol';
import { Button, Mascot, Sheet, SheetContent } from '@tethercat/ui';
import { useBack } from '../../lib/back-stack.js';
import { useNotifications } from './notifications-context.js';

/** 첫 일을 보낸 뒤에 알림이 왜 필요한지 설명하고 켤지 물어봅니다. */
export function NotificationAskSheet() {
  const [{ isAsking }, center] = useNotifications();
  const close = () => center.stopAsking();
  useBack(isAsking, close);
  return (
    <Sheet open={isAsking} onOpenChange={(open) => !open && close()}>
      <SheetContent
        title={tr('알림을 켤까요?', 'Turn on notifications?')}
        closeLabel={tr('닫기', 'Close')}
        footer={
          <div className="flex flex-col gap-2">
            <Button block size="lg" onClick={() => void center.enable()}>
              {tr('알림 켜기', 'Turn on notifications')}
            </Button>
            <Button block size="lg" variant="secondary" onClick={close}>
              {tr('나중에', 'Not now')}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col items-center gap-4 text-center text-balance">
          <Mascot pose="hello" size={120} />
          <p className="text-label text-text-muted">
            {tr(
              '앱을 닫아도 PC가 확인을 기다리거나 작업을 끝내면 알려 드려요. 알림에는 대화 내용이나 파일 이름이 나오지 않아요.',
              'Even when the app is closed, you’ll know when your PC needs your approval or finishes a task. Notifications don’t show chat content or file names.',
            )}
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
