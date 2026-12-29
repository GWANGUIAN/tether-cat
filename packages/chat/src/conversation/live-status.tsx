import { MascotStatus } from '@tethercat/ui';
import { useEffect, useState } from 'react';

/** 이 시간 안에 반응이 있으면 따로 알리지 않습니다. */
export const LIVE_STATUS_AFTER_MS = 1000;

/** 반응이 늦을 때 고양이와 함께 지금 상태를 문장으로 보여 줍니다. */
export function LiveStatus({ text }: { text: string | undefined }) {
  const [isLate, setIsLate] = useState(false);
  const isWaiting = text !== undefined;
  useEffect(() => {
    if (!isWaiting) return undefined;
    const timer = setTimeout(() => setIsLate(true), LIVE_STATUS_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setIsLate(false);
    };
  }, [isWaiting]);
  return (
    // 화면 낭독기에는 완성된 답변만 알립니다.
    <div>
      {isLate && isWaiting && (
        <p className="motion-rise flex items-center gap-2.5 px-4 pt-4 compact:mx-auto compact:w-full compact:max-w-190 compact:px-5">
          <MascotStatus state="thinking" size={40} />
          <span className="text-label text-text-muted">{text}</span>
        </p>
      )}
    </div>
  );
}
