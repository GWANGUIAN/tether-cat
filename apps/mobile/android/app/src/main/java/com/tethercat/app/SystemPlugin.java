package com.tethercat.app;

import android.app.LocaleManager;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.LocaleList;
import android.provider.Settings;
import android.view.WindowManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Capacitor의 플러그인에 없는 폰의 설정입니다. */
@CapacitorPlugin(name = "System")
public class SystemPlugin extends Plugin {

    /** 최근 앱 화면에서 내용을 가립니다. 앱을 켤 때마다 다시 불러야 합니다. */
    @PluginMethod
    public void setRecentsHidden(PluginCall call) {
        boolean hidden = Boolean.TRUE.equals(call.getBoolean("hidden", false));
        getActivity().runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                getActivity().setRecentsScreenshotEnabled(!hidden);
            } else if (hidden) {
                // 이 버전에서는 최근 앱만 따로 가릴 수 없어 화면 캡처도 함께 막힙니다.
                getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
            } else {
                getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
            }
            call.resolve();
        });
    }

    /**
     * 푸시 알림처럼 안드로이드가 고르는 문구를 앱의 언어로 맞춥니다. 안드로이드 12까지는 앱의 언어를 따로 정할 수 없어
     * 폰의 언어를 따릅니다.
     */
    @PluginMethod
    public void setLanguage(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            LocaleManager manager = getContext().getSystemService(LocaleManager.class);
            LocaleList wanted = LocaleList.forLanguageTags(call.getString("language", ""));
            if (!wanted.equals(manager.getApplicationLocales())) manager.setApplicationLocales(wanted);
        }
        call.resolve();
    }

    /** 웹 주소를 Chrome으로 엽니다. Chrome이 없거나 꺼져 있으면 실패합니다. */
    @PluginMethod
    public void openInChrome(PluginCall call) {
        Uri url = Uri.parse(call.getString("url", ""));
        if (!"https".equals(url.getScheme())) {
            call.reject("https 주소만 엽니다.");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE).setPackage("com.android.chrome");
        try {
            getActivity().startActivity(intent);
            call.resolve();
        } catch (ActivityNotFoundException error) {
            call.reject("Chrome이 없습니다.");
        }
    }

    /** 이 앱의 알림 설정 화면을 엽니다. */
    @PluginMethod
    public void openNotificationSettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
        intent.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
        getActivity().startActivity(intent);
        call.resolve();
    }
}
