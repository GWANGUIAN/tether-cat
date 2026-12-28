package com.tethercat.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/** 받은 결과 파일을 저장하거나 다른 앱으로 보냅니다. 저장 위치는 사용자가 고르므로 권한이 필요 없습니다. */
@CapacitorPlugin(name = "Files")
public class FilesPlugin extends Plugin {

    @PluginMethod
    public void write(PluginCall call) {
        try {
            boolean isStart = Boolean.TRUE.equals(call.getBoolean("start", false));
            if (isStart) clearFolder();
            try (FileOutputStream output = new FileOutputStream(findFile(call), !isStart)) {
                output.write(Base64.decode(call.getString("data", ""), Base64.DEFAULT));
            }
            call.resolve();
        } catch (IOException | IllegalArgumentException error) {
            call.reject("write failed");
        }
    }

    @PluginMethod
    public void save(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(call.getString("mime", "application/octet-stream"));
        intent.putExtra(Intent.EXTRA_TITLE, call.getString("name", "file"));
        startActivityForResult(call, intent, "onSaveLocationPicked");
    }

    @ActivityCallback
    private void onSaveLocationPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        Uri target = data == null ? null : data.getData();
        if (result.getResultCode() != Activity.RESULT_OK || target == null) {
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        // 고른 곳이 클라우드 드라이브면 오래 걸릴 수 있습니다.
        getBridge().execute(() -> {
            try (
                InputStream input = new FileInputStream(findFile(call));
                OutputStream output = getContext().getContentResolver().openOutputStream(target)
            ) {
                if (output == null) throw new IOException("no output");
                byte[] buffer = new byte[64 * 1024];
                for (int size = input.read(buffer); size != -1; size = input.read(buffer)) output.write(buffer, 0, size);
            } catch (IOException | SecurityException error) {
                call.reject("save failed");
                return;
            }
            call.resolve(new JSObject().put("saved", true));
        });
    }

    @PluginMethod
    public void share(PluginCall call) {
        try {
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", findFile(call));
            Intent intent = new Intent(Intent.ACTION_SEND);
            intent.setType(call.getString("mime", "application/octet-stream"));
            intent.putExtra(Intent.EXTRA_STREAM, uri);
            // 공유 창의 미리보기도 파일을 읽을 수 있어야 합니다.
            intent.setClipData(ClipData.newRawUri(null, uri));
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(Intent.createChooser(intent, null));
            call.resolve();
        } catch (IOException | IllegalArgumentException error) {
            call.reject("share failed");
        }
    }

    private File folder() {
        return new File(getContext().getCacheDir(), "shared");
    }

    /** 파일 이름에 경로가 섞여 있어도 임시 폴더를 벗어나지 않습니다. */
    private File findFile(PluginCall call) throws IOException {
        String name = new File(call.getString("name", "file")).getName();
        if (name.isEmpty() || name.equals(".") || name.equals("..")) name = "file";
        File folder = folder();
        if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException("no folder");
        return new File(folder, name);
    }

    /** 지난번에 내보낸 파일을 남겨 두지 않습니다. */
    private void clearFolder() throws IOException {
        File[] files = folder().listFiles();
        if (files == null) return;
        for (File file : files) if (!file.delete()) throw new IOException("delete failed");
    }
}
