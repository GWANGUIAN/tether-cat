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
        title="알림을 켤까요?"
        closeLabel="닫기"
        footer={
          <div className="flex flex-col gap-2">
            <Button block size="lg" onClick={() => void center.enable()}>
              알림 켜기
            </Button>
            <Button block size="lg" variant="secondary" onClick={close}>
              나중에
            </Button>
          </div>
        }
      >
        <div className="flex flex-col items-center gap-4 text-center text-balance">
          <Mascot pose="hello" size={120} />
          <p className="text-label text-text-muted">
            앱을 닫아도 PC가 확인을 기다리거나 작업을 끝내면 알려 드려요. 알림에는 대화 내용이나
            파일 이름이 나오지 않아요.
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
