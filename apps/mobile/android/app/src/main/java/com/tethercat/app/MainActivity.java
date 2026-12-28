package com.tethercat.app;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {

    private boolean isPageReady = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // 화면이 준비되기 전의 빈 WebView 대신 시작 화면을 계속 보여 줍니다.
        SplashScreen.installSplashScreen(this).setKeepOnScreenCondition(() -> !isPageReady);
        bridgeBuilder.addWebViewListener(
            new WebViewListener() {
                @Override
                public void onPageLoaded(WebView webView) {
                    isPageReady = true;
                }

                @Override
                public void onReceivedError(WebView webView) {
                    isPageReady = true;
                }
            }
        );
        super.onCreate(savedInstanceState);
        // WebView를 쓸 수 없으면 Capacitor의 안내 화면이 보여야 합니다.
        if (getBridge() == null) isPageReady = true;
        EdgeToEdge.enable(this);
    }
}
