import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.tethercat.app',
  appName: 'TetherCat',
  webDir: 'dist',
  // 요청 내용이 logcat에 남지 않게 디버그 빌드에서만 기록합니다.
  loggingBehavior: 'debug',
  zoomEnabled: false,
  android: {
    allowMixedContent: false,
    // 디자인 시스템이 쓰는 CSS가 모두 들어 있는 버전입니다(ADR 0003).
    // WebView 디버깅은 따로 켜지 않으면 디버그 빌드에서만 켜집니다.
    minWebViewVersion: 140,
  },
  plugins: {
    // 앱을 보고 있어도 알림을 띄웁니다. 보고 있는 방의 알림은 PC가 보내지 않습니다.
    PushNotifications: { presentationOptions: ['alert', 'sound'] },
    // 화면을 상태 표시줄 아래까지 그리고, 여백은 CSS의 env(safe-area-inset-*)로 둡니다.
    SystemBars: { insetsHandling: 'native', initialViewportFitValueHint: 'cover' },
  },
};

export default config;
