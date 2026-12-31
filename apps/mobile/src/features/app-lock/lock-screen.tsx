import { tr } from '@tethercat/protocol';
import { AlertDialog, AlertDialogContent, AlertDialogTrigger, Button, Mascot } from '@tethercat/ui';
import { useEffect, useEffectEvent, useState } from 'react';
import { appName } from '../../lib/app-name.js';
import { useBack } from '../../lib/back-stack.js';
import { usePlatform } from '../../lib/platform-context.js';
import type { AppLock } from './app-lock.js';

export interface LockScreenProps {
  lock: AppLock;
  /** 폰의 잠금을 지워 확인할 방법이 없어도 앱을 다시 쓸 수 있어야 합니다. */
  onUnpair: () => void;
}

/** 본인을 확인하기 전의 화면입니다. 대화, 방 제목, 공유받은 글을 보여 주지 않습니다. */
export function LockScreen({ lock, onUnpair }: LockScreenProps) {
  const { canAskWithoutTap } = usePlatform().lock;
  const [isAsking, setIsAsking] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const [isUnpairing, setIsUnpairing] = useState(false);
  useBack(isUnpairing, () => setIsUnpairing(false));

  const unlock = async () => {
    setIsAsking(true);
    setHasFailed(false);
    const isOwner = await lock.unlock().catch(() => false);
    setIsAsking(false);
    setHasFailed(!isOwner);
  };

  const askAtOpen = useEffectEvent(() => {
    if (canAskWithoutTap && !document.hidden) void unlock();
  });
  useEffect(() => {
    // 화면을 두 번 붙이는 개발 모드에서도 창은 한 번만 띄웁니다.
    const timer = setTimeout(() => askAtOpen());
    return () => clearTimeout(timer);
  }, []);

  return (
    <main className="flex h-dvh flex-col items-center justify-center gap-6 bg-bg px-6 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-center">
      <Mascot pose="sleeping" size={140} />
      <div className="flex flex-col gap-1.5">
        <h1 className="text-title font-bold">{tr(`${appName} 잠김`, `${appName} is locked`)}</h1>
        <output className="text-label text-text-muted">
          {hasFailed
            ? tr('확인하지 못했습니다. 다시 해 주세요.', 'Couldn’t verify. Please try again.')
            : tr('본인인지 확인하면 이어서 볼 수 있습니다.', 'Verify it’s you to continue.')}
        </output>
      </div>
      <Button size="lg" loading={isAsking} onClick={() => void unlock()}>
        {tr('잠금 풀기', 'Unlock')}
      </Button>
      {hasFailed && (
        <AlertDialog open={isUnpairing} onOpenChange={setIsUnpairing}>
          <AlertDialogTrigger asChild>
            <Button variant="ghost">{tr('잠금을 풀 수 없나요?', 'Can’t unlock?')}</Button>
          </AlertDialogTrigger>
          <AlertDialogContent
            title={tr('연결을 지울까요?', 'Remove the connection?')}
            description={tr(
              '폰의 화면 잠금을 지웠다면 다시 설정하고 열어 주세요. 그래도 안 되면 연결을 지우고 PC의 QR로 다시 연결할 수 있습니다. 이 폰에 저장된 대화와 아직 보내지 못한 메시지는 지워지고, PC의 대화는 그대로 남습니다.',
              'If you removed your phone’s screen lock, set it up again and try once more. If that doesn’t work, you can remove the connection and connect again with the QR on your PC. Chats saved on this phone and unsent messages are deleted. Chats on your PC stay.',
            )}
            cancelLabel={tr('취소', 'Cancel')}
            actionLabel={tr('지우기', 'Remove')}
            tone="danger"
            onAction={onUnpair}
          />
        </AlertDialog>
      )}
    </main>
  );
}

/** 앱을 떠나 있는 동안 대화를 덮습니다. 돌아왔을 때 이전 화면이 스치지 않습니다. */
export function LockCover() {
  return (
    <div className="fixed inset-0 z-70 grid place-items-center bg-bg">
      <Mascot pose="sleeping" size={140} />
    </div>
  );
}
