export interface Device {
  os: 'android' | 'ios' | 'other';
  /** 카카오톡처럼 앱 안에서 열린 브라우저입니다. 앱을 설치하거나 홈 화면에 추가할 수 없습니다. */
  isInAppBrowser: boolean;
}

const IN_APP = /KAKAOTALK|NAVER\(|Instagram|FBAN|FBAV|Line\/|DaumApps|Twitter|Slack|; wv\)/i;

/** 어떤 설치 안내를 보여 줄지 고를 때만 씁니다. 보안 판단에 쓰지 않습니다. */
export function detectDevice({
  userAgent,
  maxTouchPoints,
}: Pick<Navigator, 'userAgent' | 'maxTouchPoints'>): Device {
  const isInAppBrowser = IN_APP.test(userAgent);
  if (/Android/i.test(userAgent)) return { os: 'android', isInAppBrowser };
  // 아이패드의 Safari는 자신을 Mac이라고 알립니다. Mac에는 터치 화면이 없습니다.
  const isIos =
    /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  return { os: isIos ? 'ios' : 'other', isInAppBrowser };
}
