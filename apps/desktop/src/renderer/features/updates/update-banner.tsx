import { Banner, Button } from '@tethercat/ui';
import type { AppState } from '../../../shared/app-state.js';
import { openSettings } from '../../lib/navigation.js';
import { t } from '../../../messages/index.js';

/** 새 버전이 있을 때 첫 화면에서 알립니다. */
export function UpdateBanner({ update }: Pick<AppState, 'update'>) {
  if (update.status !== 'available' && update.status !== 'ready') return null;
  return (
    <Banner
      tone="primary"
      title={t('updates.new-version', { version: update.version })}
      action={
        <Button variant="secondary" size="sm" onClick={() => openSettings('settings')}>
          {t('updates.view')}
        </Button>
      }
    />
  );
}
