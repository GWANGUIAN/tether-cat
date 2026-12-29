/** 화면의 문구입니다. 영어는 S19에서 같은 모양으로 더합니다. */
export const appName = /^ko\b/i.test(navigator.language) ? '테더캣' : 'TetherCat';

export const messages = {
  android: {
    download: '앱 다운로드',
    downloading: '받는 중',
    steps: '설치하는 방법',
    open: '받은 파일 열기',
    openHint: '화면 아래의 ‘열기’나 알림의 TetherCat.apk를 누르세요.',
    allow: '이 브라우저의 설치 허용하기',
    allowHint:
      '‘보안상의 이유로…’가 보이면 설정을 눌러 켜고 뒤로 돌아와 설치를 누르세요. 설치한 뒤에는 다시 꺼도 됩니다.',
    start: `${appName} 열고 QR 스캔하기`,
    startHint: 'PC 화면에서 ‘설치했어요’를 누르면 연결용 QR이 나옵니다.',
    needsQr: `PC의 ${appName} 앱에 있는 QR로 열어야 받을 수 있습니다.`,
    pcSteps: 'QR을 여는 방법',
    openPc: `PC에서 ${appName} 열기`,
    openPcHint: '왼쪽 메뉴의 ‘폰’에서 ‘폰 연결’을 누르세요.',
    scan: '폰의 기본 카메라로 QR 비추기',
    scanHint: 'QR은 10분 동안 한 번만 쓸 수 있습니다.',
    failures: {
      expired: '이미 썼거나 시간이 지난 QR입니다. PC에서 새로 만들어 주세요.',
      unavailable: '받을 수 있는 앱이 아직 없습니다. 잠시 뒤에 다시 해 주세요.',
      network: '앱을 받지 못했습니다. 인터넷을 확인하고 PC에서 QR을 새로 만들어 주세요.',
    },
  },
  desktop: {
    title: '폰으로 열어 주세요',
    description: `폰 카메라로 QR을 비추면 ${appName} 설치 화면이 열립니다.`,
    qr: '설치 화면을 여는 QR',
  },
  inApp: {
    title: 'Safari에서 열어 주세요',
    description: '지금 보는 화면에서는 앱을 설치할 수 없습니다.',
    openInBrowser: 'Safari로 열기',
    steps: '직접 여는 방법',
    more: '더 보기나 공유 버튼 누르기',
    moreHint: '화면의 위나 아래에 있습니다.',
    choose: '‘Safari로 열기’ 고르기',
  },
  openingApp: '설치 화면으로 이동하는 중',
};
