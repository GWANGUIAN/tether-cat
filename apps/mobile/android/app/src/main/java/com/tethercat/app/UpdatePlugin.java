package com.tethercat.app;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Arrays;
import java.util.HashSet;

/**
 * 앱의 새 버전을 받아 설치 화면을 엽니다. 크기와 해시, 앱 이름, 서명한 키, 버전이 모두 맞는 파일만 남깁니다.
 * 설치할지는 안드로이드가 사용자에게 다시 묻습니다.
 */
@CapacitorPlugin(name = "Update")
public class UpdatePlugin extends Plugin {

    private static final int TIMEOUT_MS = 30_000;

    @Override
    public void load() {
        // 이미 설치했거나 받다가 만 파일입니다.
        clear();
    }

    @PluginMethod
    public void download(PluginCall call) {
        String url = call.getString("url", "");
        byte[] body = call.getString("body", "").getBytes(StandardCharsets.UTF_8);
        String sha256 = call.getString("sha256", "");
        long size = call.getData().optLong("size", 0);
        // 큰 파일이라 오래 걸립니다.
        getBridge().execute(() -> {
            try {
                clear();
                File file = file();
                File folder = file.getParentFile();
                if (folder == null || (!folder.isDirectory() && !folder.mkdirs())) throw new IOException("no folder");
                if (!receive(url, body, size, file).equals(sha256)) throw new IOException("wrong file");
                if (!isNewerVersionOfThisApp(file)) throw new IOException("wrong app");
            } catch (IOException | NoSuchAlgorithmException | PackageManager.NameNotFoundException | RuntimeException error) {
                clear();
                call.reject("download failed");
                return;
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void install(PluginCall call) {
        File file = file();
        if (!file.isFile()) {
            call.reject("no file");
            return;
        }
        if (!getContext().getPackageManager().canRequestPackageInstalls()) {
            Uri app = Uri.fromParts("package", getContext().getPackageName(), null);
            getActivity().startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, app));
            call.resolve(new JSObject().put("opened", false));
            return;
        }
        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(uri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        getActivity().startActivity(intent);
        call.resolve(new JSObject().put("opened", true));
    }

    /** 받은 파일의 SHA-256입니다. 알려 준 크기보다 크거나 작으면 실패합니다. */
    private String receive(String url, byte[] body, long size, File target) throws IOException, NoSuchAlgorithmException {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        try {
            connection.setConnectTimeout(TIMEOUT_MS);
            connection.setReadTimeout(TIMEOUT_MS);
            // 다른 곳으로 보내지지 않게 합니다.
            connection.setInstanceFollowRedirects(false);
            connection.setRequestMethod("POST");
            connection.setRequestProperty("Content-Type", "application/json");
            connection.setDoOutput(true);
            connection.setFixedLengthStreamingMode(body.length);
            try (OutputStream output = connection.getOutputStream()) {
                output.write(body);
            }
            if (connection.getResponseCode() != HttpURLConnection.HTTP_OK) throw new IOException("rejected");
            try (InputStream input = connection.getInputStream(); OutputStream output = new FileOutputStream(target)) {
                byte[] buffer = new byte[64 * 1024];
                long received = 0;
                int shown = 0;
                for (int count = input.read(buffer); count != -1; count = input.read(buffer)) {
                    received += count;
                    if (received > size) throw new IOException("too large");
                    digest.update(buffer, 0, count);
                    output.write(buffer, 0, count);
                    int percent = (int) ((received * 100) / size);
                    if (percent > shown) {
                        shown = percent;
                        notifyListeners("progress", new JSObject().put("percent", percent));
                    }
                }
                if (received != size) throw new IOException("too small");
            }
        } finally {
            connection.disconnect();
        }
        StringBuilder hex = new StringBuilder();
        for (byte value : digest.digest()) hex.append(String.format("%02x", value));
        return hex.toString();
    }

    /** 이름과 서명한 키가 이 앱과 같고 버전이 더 높은지입니다. 같은 키인지는 설치할 때 안드로이드도 확인합니다. */
    private boolean isNewerVersionOfThisApp(File file) throws PackageManager.NameNotFoundException {
        PackageManager manager = getContext().getPackageManager();
        int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
            ? PackageManager.GET_SIGNING_CERTIFICATES
            : PackageManager.GET_SIGNATURES;
        PackageInfo update = manager.getPackageArchiveInfo(file.getPath(), flags);
        PackageInfo current = manager.getPackageInfo(getContext().getPackageName(), flags);
        if (update == null || !current.packageName.equals(update.packageName)) return false;
        if (PackageInfoCompat.getLongVersionCode(update) <= PackageInfoCompat.getLongVersionCode(current)) return false;
        Signature[] expected = signersOf(current);
        Signature[] actual = signersOf(update);
        if (expected == null || actual == null || expected.length == 0) return false;
        return new HashSet<>(Arrays.asList(expected)).equals(new HashSet<>(Arrays.asList(actual)));
    }

    @SuppressWarnings("deprecation")
    private static Signature[] signersOf(PackageInfo info) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return info.signatures;
        return info.signingInfo == null ? null : info.signingInfo.getApkContentsSigners();
    }

    private void clear() {
        file().delete();
    }

    private File file() {
        return new File(new File(getContext().getCacheDir(), "updates"), "update.apk");
    }
}
