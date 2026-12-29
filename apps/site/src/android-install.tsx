import {
  AndroidLogoIcon,
  AppWindowIcon,
  DesktopIcon,
  DownloadSimpleIcon,
  QrCodeIcon,
  ShieldCheckIcon,
} from '@phosphor-icons/react';
import { AppDownload, Banner, Button, InstallSteps, Progress } from '@tethercat/ui';
import iconUrl from '@tethercat/ui/assets/web/icon-512.png';
import { useState } from 'react';
import { downloadApp, type DownloadFailure } from './download-app.js';
import { appName, messages } from './messages.js';

type State =
  | { status: 'ready' | 'done' }
  | { status: 'downloading'; percent: number }
  | { status: 'failed'; reason: DownloadFailure };

const text = messages.android;

/** PC 앱의 QR로 열었을 때만 앱을 받을 수 있습니다. `token`은 QR에 든 일회용 값입니다. */
export function AndroidInstall({ token }: { token: string }) {
  const [state, setState] = useState<State>({ status: 'ready' });
  const download = async () => {
    setState({ status: 'downloading', percent: 0 });
    const failure = await downloadApp(token, (percent) =>
      setState({ status: 'downloading', percent }),
    );
    setState(failure === undefined ? { status: 'done' } : { status: 'failed', reason: failure });
  };
  return (
    <AppDownload appName={appName} iconUrl={iconUrl}>
      {token === '' ? <OpenOnPc /> : <Content state={state} onDownload={() => void download()} />}
    </AppDownload>
  );
}

function Content({ state, onDownload }: { state: State; onDownload: () => void }) {
  switch (state.status) {
    case 'ready':
      return (
        <Button size="lg" block icon={<AndroidLogoIcon weight="fill" />} onClick={onDownload}>
          {text.download}
        </Button>
      );
    case 'downloading':
      return (
        <div className="flex w-full flex-col gap-3">
          <Progress label={text.downloading} value={state.percent} />
          <p className="text-label text-text-muted tabular-nums">
            {text.downloading} · {state.percent}%
          </p>
        </div>
      );
    case 'done':
      return (
        <InstallSteps
          label={text.steps}
          steps={[
            { icon: <DownloadSimpleIcon />, title: text.open, description: text.openHint },
            { icon: <ShieldCheckIcon />, title: text.allow, description: text.allowHint },
            { icon: <AppWindowIcon />, title: text.start, description: text.startHint },
          ]}
        />
      );
    case 'failed':
      return (
        <div className="flex w-full flex-col gap-6 text-left">
          <Banner role="alert" tone="danger" title={text.failures[state.reason]} />
          <OpenOnPc />
        </div>
      );
  }
}

/** 이 주소만으로는 앱을 받을 수 없습니다. */
function OpenOnPc() {
  return (
    <div className="flex w-full flex-col gap-4">
      <p className="text-label text-text-muted">{text.needsQr}</p>
      <InstallSteps
        label={text.pcSteps}
        steps={[
          { icon: <DesktopIcon />, title: text.openPc, description: text.openPcHint },
          { icon: <QrCodeIcon />, title: text.scan, description: text.scanHint },
        ]}
      />
    </div>
  );
}
