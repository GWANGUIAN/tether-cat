import { tr } from '@tethercat/protocol';
import { Banner, Button } from '@tethercat/ui';
import type { AppState } from '../../../shared/app-state.js';
import { openSettings } from '../../lib/navigation.js';

/** 새 버전이 있을 때 첫 화면에서 알립니다. */
export function UpdateBanner({ update }: Pick<AppState, 'update'>) {
  if (update.status !== 'available' && update.status !== 'ready') return null;
  return (
    <Banner
      tone="primary"
      title={tr(`새 버전 ${update.version}이 있습니다`, `Version ${update.version} is available`)}
      action={
        <Button variant="secondary" size="sm" onClick={() => openSettings('settings')}>
          {tr('보기', 'View')}
        </Button>
      }
    />
  );
}
