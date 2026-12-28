import { CompassIcon, DotsThreeIcon } from '@phosphor-icons/react';
import { AppDownload, Button, type Device, InstallSteps, Mascot, Spinner } from '@tethercat/ui';
import iconUrl from '@tethercat/ui/assets/web/icon-512.png';
import type { ReactNode } from 'react';
import { appName, messages } from './messages.js';
import { QrCode } from './qr-code.js';

/** 접속한 기기에 맞는 설치 안내입니다. */
export function InstallPage({ device }: { device: Device }) {
  // APK 내려받기는 S18에서 연결합니다.
  if (device.os === 'android') {
    return <AppDownload appName={appName} iconUrl={iconUrl} label={messages.downloadSoon} />;
  }
  if (device.os === 'other') {
    const { title, description, qr } = messages.desktop;
    return (
      <Page title={title} description={description}>
        <QrCode value={window.location.origin} label={qr} />
      </Page>
    );
  }
  if (!device.isInAppBrowser) {
    return (
      <main className="grid min-h-dvh place-items-center">
        <Spinner size="lg" label={messages.openingApp} />
      </main>
    );
  }
  const { title, description, openInBrowser, steps, more, moreHint, choose } = messages.inApp;
  return (
    <Page title={title} description={description}>
      {/KAKAOTALK/i.test(navigator.userAgent) && (
        <Button size="lg" block icon={<CompassIcon />} onClick={openFromKakaoTalk}>
          {openInBrowser}
        </Button>
      )}
      <InstallSteps
        label={steps}
        steps={[
          { icon: <DotsThreeIcon weight="bold" />, title: more, description: moreHint },
          { icon: <CompassIcon />, title: choose },
        ]}
      />
    </Page>
  );
}

/** 카카오톡이 정한 주소로, 기본 브라우저에서 이 화면을 다시 엽니다. */
function openFromKakaoTalk(): void {
  const url = encodeURIComponent(window.location.origin);
  window.location.href = `kakaotalk://web/openExternal?url=${url}`;
}

function Page({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 px-6 py-10">
      <header className="flex flex-col items-center gap-2 text-center text-balance">
        <Mascot pose="hello" size={132} />
        <h1 className="text-title font-bold">{title}</h1>
        <p className="text-label text-text-muted">{description}</p>
      </header>
      {children}
    </main>
  );
}
