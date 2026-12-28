/** 화면의 문구입니다. 영어는 S19에서 같은 모양으로 더합니다. */
export const appName = /^ko\b/i.test(navigator.language) ? '테더캣' : 'TetherCat';

export const messages = {
  downloadSoon: '앱 다운로드 준비 중',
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
