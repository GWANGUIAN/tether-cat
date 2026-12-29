package com.tethercat.app;

import android.content.Intent;
import android.os.Bundle;
import android.webkit.WebView;
import android.webkit.WebView.VisualStateCallback;
import androidx.activity.EdgeToEdge;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.splashscreen.SplashScreenViewProvider;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {

    private static final int CHECK_INTERVAL_MS = 16;
    /** 약 5초입니다. 화면 코드가 멈춰도 시작 화면에 갇히지 않습니다. */
    private static final int MAX_CHECKS = 300;

    private boolean isPageReady = false;
    private SplashScreenViewProvider splash;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // 화면이 준비되기 전의 빈 WebView를 시작 화면으로 덮어 둡니다. `setKeepOnScreenCondition`은
        // WebView가 그리는 것까지 막아, 걷은 뒤에 빈 화면이 보입니다.
        SplashScreen.installSplashScreen(this).setOnExitAnimationListener((view) -> {
            splash = view;
            removeSplashWhenReady();
        });
        bridgeBuilder.addWebViewListener(
            new WebViewListener() {
                @Override
                public void onPageLoaded(WebView webView) {
                    waitForContent(webView, MAX_CHECKS);
                }

                @Override
                public void onReceivedError(WebView webView) {
                    // 아이콘처럼 화면과 상관없는 파일 하나가 없어도 옵니다.
                    waitForContent(webView, MAX_CHECKS);
                }
            }
        );
        // 시스템이 정리한 앱을 되살리면 이미 처리한 공유나 알림이 다시 옵니다. 새로 누른 것은 `onNewIntent`로 따로 옵니다.
        if (savedInstanceState != null) setIntent(new Intent(this, MainActivity.class).setAction(Intent.ACTION_MAIN));
        registerPlugin(FilesPlugin.class);
        registerPlugin(SharedContentPlugin.class);
        registerPlugin(SpeechPlugin.class);
        registerPlugin(SystemPlugin.class);
        registerPlugin(UpdatePlugin.class);
        super.onCreate(savedInstanceState);
        // WebView를 쓸 수 없으면 Capacitor의 안내 화면이 보여야 합니다.
        if (getBridge() == null) showPage();
        EdgeToEdge.enable(this);
    }

    /** 페이지를 읽은 뒤에도 저장된 방 목록을 그릴 때까지는 비어 있으므로, 그린 다음에 시작 화면을 걷습니다. */
    private void waitForContent(WebView webView, int checksLeft) {
        webView.evaluateJavascript("document.querySelector('#root')?.childElementCount > 0", (hasContent) -> {
            if (!"true".equals(hasContent) && checksLeft > 0) {
                webView.postDelayed(() -> waitForContent(webView, checksLeft - 1), CHECK_INTERVAL_MS);
                return;
            }
            webView.postVisualStateCallback(
                0,
                new VisualStateCallback() {
                    @Override
                    public void onComplete(long requestId) {
                        // 다음 프레임에 그려지므로 그 뒤에 걷습니다.
                        webView.postOnAnimation(() -> webView.postOnAnimation(() -> showPage()));
                    }
                }
            );
        });
    }

    private void showPage() {
        isPageReady = true;
        removeSplashWhenReady();
    }

    private void removeSplashWhenReady() {
        if (!isPageReady || splash == null) return;
        splash.remove();
        splash = null;
    }
}
