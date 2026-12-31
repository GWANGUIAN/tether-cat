import { Button, Mascot, Sheet, SheetContent } from '@tethercat/ui';
import { useBack } from '../../lib/back-stack.js';
import { useNotifications } from './notifications-context.js';
import { t } from '../../messages/index.js';

/** 첫 일을 보낸 뒤에 알림이 왜 필요한지 설명하고 켤지 물어봅니다. */
export function NotificationAskSheet() {
  const [{ isAsking }, center] = useNotifications();
  const close = () => center.stopAsking();
  useBack(isAsking, close);
  return (
    <Sheet open={isAsking} onOpenChange={(open) => !open && close()}>
      <SheetContent
        title={t('notifications.turn-on-notifications-question')}
        closeLabel={t('notifications.close')}
        footer={
          <div className="flex flex-col gap-2">
            <Button block size="lg" onClick={() => void center.enable()}>
              {t('notifications.turn-on-notifications')}
            </Button>
            <Button block size="lg" variant="secondary" onClick={close}>
              {t('notifications.not-now')}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col items-center gap-4 text-center text-balance">
          <Mascot pose="hello" size={120} />
          <p className="text-label text-text-muted">{t('notifications.even-when-app-is-closed')}</p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
