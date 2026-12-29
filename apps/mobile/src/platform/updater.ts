export interface UpdateDownload {
  /** `POST`로 `body`를 보내 받습니다. */
  url: string;
  body: string;
  /** 서명으로 확인한 크기와 해시입니다. 다르면 지우고 실패합니다. */
  size: number;
  sha256: string;
}

/** 앱의 새 버전을 받아 설치합니다. 화면을 인터넷에서 받아 스스로 바뀌는 아이폰 웹 앱에는 없습니다. */
export interface Updater {
  /** 지금 설치된 버전입니다. */
  version(): Promise<string>;
  download(download: UpdateDownload, onProgress: (percent: number) => void): Promise<void>;
  /**
   * 받은 앱의 설치 화면을 엽니다. 이 앱이 설치할 수 있게 허용하지 않았으면 허용하는 화면을 열고
   * `needs-permission`을 돌려줍니다.
   */
  install(): Promise<'opened' | 'needs-permission'>;
}
