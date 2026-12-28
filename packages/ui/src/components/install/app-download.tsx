import { AndroidLogoIcon } from '@phosphor-icons/react';
import { Button } from '../button.js';

export interface AppDownloadProps {
  appName: string;
  /** 앱 아이콘의 주소입니다. 쓰지 않는 앱에 그림이 딸려 가지 않도록 앱이 넘깁니다. */
  iconUrl: string;
  label: string;
  /** 아직 내려받을 수 없으면 생략합니다. 버튼을 누를 수 없게 됩니다. */
  onDownload?: () => void;
}

/** 안드로이드 폰의 앱 다운로드 화면입니다. 아이콘과 버튼만 보여 줍니다. */
export function AppDownload({ appName, iconUrl, label, onDownload }: AppDownloadProps) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-10 px-6 py-10 text-center">
      <div className="flex flex-col items-center gap-5">
        <img
          src={iconUrl}
          width={128}
          height={128}
          alt=""
          draggable={false}
          className="squircle size-32 rounded-sheet shadow-float select-none"
        />
        <h1 className="text-display font-bold">{appName}</h1>
      </div>
      <Button
        size="lg"
        block
        icon={<AndroidLogoIcon weight="fill" />}
        disabled={!onDownload}
        onClick={onDownload}
      >
        {label}
      </Button>
    </main>
  );
}
