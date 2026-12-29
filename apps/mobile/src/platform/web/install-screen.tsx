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

/** 홈 화면의 앱이 아닌 곳에서 열었을 때의 화면입니다. 여기서는 PC와 연결할 수 없습니다. */
export function InstallScreen({ device }: { device: Device }) {
  if (device.os === 'android') {
    return (
      <AppDownload appName={appName} iconUrl="/icon-512.png">
        <p className="text-label text-text-muted">
          안드로이드 앱은 PC의 {appName}에서 &lsquo;폰 연결&rsquo;을 누르고, 나온 QR을 폰의 기본
          카메라로 비추면 받을 수 있습니다.
        </p>
      </AppDownload>
    );
  }
  if (device.os === 'other') {
    return (
      <Guide
        title="아이폰에서 열어 주세요"
        description="이 주소는 아이폰과 아이패드에서 쓰는 앱입니다. 설치 방법은 tethercat.app에 있습니다."
      />
    );
  }
  if (device.isInAppBrowser) {
    return (
      <Guide
        title="Safari에서 열어 주세요"
        description="지금 보는 화면에서는 앱을 설치할 수 없습니다."
      >
        <InstallSteps
          label="Safari에서 여는 방법"
          steps={[
            {
              icon: <DotsThreeIcon weight="bold" />,
              title: '더 보기나 공유 버튼 누르기',
              description: '화면의 위나 아래에 있습니다.',
            },
            { icon: <CompassIcon />, title: '‘Safari로 열기’ 고르기' },
          ]}
        />
      </Guide>
    );
  }
  return (
    <Guide
      title={`${appName}을 홈 화면에 추가해 주세요`}
      description="추가한 뒤 홈 화면에서 열어야 PC와 연결하고 알림을 받을 수 있습니다."
    >
      <InstallSteps
        label="홈 화면에 추가하는 방법"
        steps={[
          {
            icon: <ExportIcon />,
            title: '공유 버튼 누르기',
            description: '보이지 않으면 ··· 버튼을 먼저 누르세요.',
          },
          {
            icon: <PlusSquareIcon />,
            title: '‘홈 화면에 추가’ 고르기',
            description: '보이지 않으면 목록을 위로 밀거나 ‘더 보기’를 누르세요.',
          },
          {
            icon: <AppWindowIcon />,
            title: `홈 화면에서 ${appName} 열기`,
            description: '‘웹 앱으로 열기’가 보이면 켠 채로 추가하세요.',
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
    </main>
  );
}
