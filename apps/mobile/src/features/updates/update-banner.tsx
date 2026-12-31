import { tr } from '@tethercat/protocol';
import { Banner, Button } from '@tethercat/ui';
import { useState } from 'react';
import type { PhoneUpdate } from './phone-update.js';
import { useUpdate, useUpdateState } from './update-context.js';

/** 새 버전이 있을 때 채팅 목록 위에서 알립니다. 닫으면 앱을 다시 켤 때까지 보이지 않습니다. */
export function UpdateBanner({ onOpen }: { onOpen: () => void }) {
  const update = useUpdate();
  return update && <AvailableBanner update={update} onOpen={onOpen} />;
}

function AvailableBanner({ update, onOpen }: { update: PhoneUpdate; onOpen: () => void }) {
  const state = useUpdateState(update);
  const [isDismissed, setIsDismissed] = useState(false);
  if (state.status !== 'available' || isDismissed) return null;
  return (
    <Banner
      tone="primary"
      className="mb-4"
      title={tr(`새 버전 ${state.version}이 있어요`, `Version ${state.version} is available`)}
      action={
        <Button variant="secondary" size="sm" onClick={onOpen}>
          {tr('보기', 'View')}
        </Button>
      }
      dismiss={{ label: tr('안내 닫기', 'Close notice'), onDismiss: () => setIsDismissed(true) }}
    />
  );
}
