import {
  AppWindowIcon,
  CompassIcon,
  DotsThreeIcon,
  ExportIcon,
  PlusSquareIcon,
} from '@phosphor-icons/react';
import { AppDownload, type Device, InstallSteps, Mascot } from '@tethercat/ui';
import type { ReactNode } from 'react';
import { appName } from '../../lib/app-name.js';
import { LanguageToggle } from '../../lib/language-toggle.js';
import { t } from '../../messages/index.js';

/** 홈 화면의 앱이 아닌 곳에서 열었을 때의 화면입니다. 여기서는 PC와 연결할 수 없습니다. */
export function InstallScreen({ device }: { device: Device }) {
  if (device.os === 'android') {
    return (
      <AppDownload appName={appName} iconUrl="/icon-512.png">
        <p className="text-label text-text-muted">
          {t('platform.to-get-android-app-choose', { appName })}
        </p>
      </AppDownload>
    );
  }
  if (device.os === 'other') {
    return <Guide title={t('platform.open')} description={t('platform.this-address')} />;
  }
  if (device.isInAppBrowser) {
    return (
      <Guide
        title={t('platform.open-this-in-safari')}
        description={t('platform.app-cant-be-installed')}
      >
        <InstallSteps
          label={t('platform.how-to-open-in-safari')}
          steps={[
            {
              icon: <DotsThreeIcon weight="bold" />,
              title: t('platform.tap-more-or-share'),
              description: t('platform.its-at-top-or-bottom'),
            },
            {
              icon: <CompassIcon />,
              title: t('platform.choose-open-in-safari'),
            },
          ]}
        />
      </Guide>
    );
  }
  return (
    <Guide
      title={t('platform.add-app-name', { appName })}
      description={t('platform.open-it-from-your-home')}
    >
      <InstallSteps
        label={t('platform.how-to-add')}
        steps={[
          {
            icon: <ExportIcon />,
            title: t('platform.tap-share'),
            description: t('platform.if-you-dont-see'),
          },
          {
            icon: <PlusSquareIcon />,
            title: t('platform.choose-add-to-home-screen'),
            description: t('platform.if-you-dont-see-it-swipe'),
          },
          {
            icon: <AppWindowIcon />,
            title: t('platform.open-app-name', { appName }),
            description: t('platform.if-you-see-open'),
          },
        ]}
      />
    </Guide>
  );
}

function Guide({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 px-6 pt-[max(24px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))]">
      <header className="flex flex-col items-center gap-2 text-center text-balance">
        <Mascot pose="hello" size={132} />
        <h1 className="text-title font-bold">{title}</h1>
        <p className="text-label text-text-muted">{description}</p>
      </header>
      {children}
      <LanguageToggle />
    </main>
  );
}
