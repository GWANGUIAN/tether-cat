/** 안드로이드 앱이 로그인 결과를 받는 경로입니다. 매니페스트의 App Links와 같습니다. */
export const LOGIN_PAGE = 'connect.html';

/**
 * 배포하는 앱의 패키지와 서명입니다. 안드로이드가 이 파일을 보고 `/connect`를 앱으로 엽니다. APK에서 누구나
 * 볼 수 있는 값이며, 디버그 서명은 넣지 않습니다.
 */
export const assetLinks = JSON.stringify([
  {
    relation: ['delegate_permission/common.handle_all_urls'],
    target: {
      namespace: 'android_app',
      package_name: 'com.tethercat.app',
      sha256_cert_fingerprints: [
        '45:DE:E5:40:25:88:4D:2B:E1:E7:14:57:57:91:09:10:C6:7B:84:8F:73:E9:14:9B:1B:38:75:F1:C5:F8:14:0F',
      ],
    },
  },
]);

/**
 * 앱이 받지 못해 브라우저에 열린 화면입니다. 주소에 있는 코드를 읽거나 보내지 않도록 스크립트를 넣지
 * 않습니다. 코드만으로는 로그인할 수 없고, 확인 값은 PC에만 있습니다.
 */
export const loginPage = `<!doctype html>
<html lang="ko">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>테더캣</title>
<style>
body { margin: 0 auto; max-width: 26rem; padding: 4rem 1.5rem; font: 1rem/1.6 system-ui, sans-serif; word-break: keep-all; color-scheme: light dark }
h1 { font-size: 1.375rem }
</style>
<h1>연결을 마치지 못했어요</h1>
<p>테더캣 앱으로 돌아가지 못했어요. 이 화면에서는 아무것도 저장하거나 보내지 않아요.</p>
<p>이 창을 닫고, 앱의 연동 화면에서 “PC에서 연결”을 눌러 주세요.</p>
<hr>
<section lang="en">
<h1>Couldn’t finish connecting</h1>
<p>We couldn’t return to the TetherCat app. Nothing is saved or sent from this page.</p>
<p>Close this window, then tap “Connect on PC” on the Connectors screen in the app.</p>
</section>
</html>
`;
