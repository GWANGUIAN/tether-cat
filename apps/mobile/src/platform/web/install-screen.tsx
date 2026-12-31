import {
  AppWindowIcon,
  CompassIcon,
  DotsThreeIcon,
  ExportIcon,
  PlusSquareIcon,
} from '@phosphor-icons/react';
import { tr } from '@tethercat/protocol';
import { AppDownload, type Device, InstallSteps, Mascot } from '@tethercat/ui';
import type { ReactNode } from 'react';
import { appName } from '../../lib/app-name.js';
import { LanguageToggle } from '../../lib/language-toggle.js';

/** 홈 화면의 앱이 아닌 곳에서 열었을 때의 화면입니다. 여기서는 PC와 연결할 수 없습니다. */
export function InstallScreen({ device }: { device: Device }) {
  if (device.os === 'android') {
    return (
      <AppDownload appName={appName} iconUrl="/icon-512.png">
        <p className="text-label text-text-muted">
          {tr(
            `안드로이드 앱은 PC의 ${appName}에서 ‘폰 연결’을 누르고, 나온 QR을 폰의 기본 카메라로 비추면 받을 수 있습니다.`,
            `To get the Android app, choose ‘Connect phone’ in ${appName} on your PC, then scan the QR with your phone’s camera.`,
          )}
        </p>
      </AppDownload>
    );
  }
  if (device.os === 'other') {
    return (
      <Guide
        title={tr('아이폰에서 열어 주세요', 'Open this on your iPhone')}
        description={tr(
          '이 주소는 아이폰과 아이패드에서 쓰는 앱입니다. 설치 방법은 tethercat.app에 있습니다.',
          'This address is for the iPhone and iPad app. See tethercat.app for how to install it.',
        )}
      />
    );
  }
  if (device.isInAppBrowser) {
    return (
      <Guide
        title={tr('Safari에서 열어 주세요', 'Open this in Safari')}
        description={tr(
          '지금 보는 화면에서는 앱을 설치할 수 없습니다.',
          'The app can’t be installed from this screen.',
        )}
      >
        <InstallSteps
          label={tr('Safari에서 여는 방법', 'How to open in Safari')}
          steps={[
            {
              icon: <DotsThreeIcon weight="bold" />,
              title: tr('더 보기나 공유 버튼 누르기', 'Tap More or Share'),
              description: tr(
                '화면의 위나 아래에 있습니다.',
                'It’s at the top or bottom of the screen.',
              ),
            },
            {
              icon: <CompassIcon />,
              title: tr('‘Safari로 열기’ 고르기', 'Choose ‘Open in Safari’'),
            },
          ]}
        />
      </Guide>
    );
  }
  return (
    <Guide
      title={tr(`${appName}을 홈 화면에 추가해 주세요`, `Add ${appName} to your Home Screen`)}
      description={tr(
        '추가한 뒤 홈 화면에서 열어야 PC와 연결하고 알림을 받을 수 있습니다.',
        'Open it from your Home Screen to connect to your PC and get notifications.',
      )}
    >
      <InstallSteps
        label={tr('홈 화면에 추가하는 방법', 'How to add it to your Home Screen')}
        steps={[
          {
            icon: <ExportIcon />,
            title: tr('공유 버튼 누르기', 'Tap Share'),
            description: tr(
              '보이지 않으면 ··· 버튼을 먼저 누르세요.',
              'If you don’t see it, tap the ··· button first.',
            ),
          },
          {
            icon: <PlusSquareIcon />,
            title: tr('‘홈 화면에 추가’ 고르기', 'Choose ‘Add to Home Screen’'),
            description: tr(
              '보이지 않으면 목록을 위로 밀거나 ‘더 보기’를 누르세요.',
              'If you don’t see it, swipe the list up or tap ‘More’.',
            ),
          },
          {
            icon: <AppWindowIcon />,
            title: tr(`홈 화면에서 ${appName} 열기`, `Open ${appName} from your Home Screen`),
            description: tr(
              '‘웹 앱으로 열기’가 보이면 켠 채로 추가하세요.',
              'If you see ‘Open as Web App’, leave it on when adding.',
            ),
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
