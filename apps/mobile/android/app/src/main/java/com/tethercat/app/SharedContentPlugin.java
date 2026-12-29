package com.tethercat.app;

import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import androidx.core.content.IntentCompat;
import com.getcapacitor.JSArray;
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
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * 다른 앱에서 공유한 글, 사진, 파일을 화면에 넘깁니다. 화면이 준비되지 않았으면 그때까지 보관합니다. 파일을
 * 읽을 권한은 금방 사라지므로 임시 폴더에 복사하고, 화면이 다 읽으면 지웁니다.
 */
@CapacitorPlugin(name = "SharedContent")
public class SharedContentPlugin extends Plugin {

    /** 한 메시지에 붙일 수 있는 수입니다(`MAX_ATTACHMENTS`). */
    private static final int MAX_FILES = 10;
    /** 큰 사진은 화면이 줄이므로 보낼 수 있는 크기(20MB)보다 넉넉하게 받습니다. */
    private static final long MAX_BYTES = 64L * 1024 * 1024;

    @Override
    public void load() {
        // 앱이 꺼져 화면이 읽지 못한 파일입니다.
        deleteFolder(root());
        handle(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        handle(intent);
    }

    /** 화면이 파일을 다 읽었습니다. */
    @PluginMethod
    public void release(PluginCall call) {
        try {
            deleteFolder(new File(root(), UUID.fromString(call.getString("id", "")).toString()));
        } catch (IllegalArgumentException error) {
            call.reject("invalid id");
            return;
        }
        call.resolve();
    }

    private void handle(Intent intent) {
        if (intent == null) return;
        boolean isMultiple = Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction());
        if (!isMultiple && !Intent.ACTION_SEND.equals(intent.getAction())) return;
        // 최근 앱에서 다시 열면 이전에 공유한 것이 또 옵니다.
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        // 화면이 다시 만들어질 때 한 번 더 넘기지 않습니다.
        intent.setAction(Intent.ACTION_MAIN);
        String subject = read(intent, Intent.EXTRA_SUBJECT);
        String text = read(intent, Intent.EXTRA_TEXT);
        // 브라우저는 페이지의 제목을 따로 보냅니다.
        String joined = (subject.isEmpty() || text.contains(subject) ? text : subject + "\n" + text).trim();
        List<Uri> uris = findFiles(intent, isMultiple);
        if (uris.isEmpty()) {
            if (!joined.isEmpty()) send(joined, UUID.randomUUID(), new JSArray(), 0);
            return;
        }
        // 클라우드에 있는 파일이면 오래 걸릴 수 있습니다.
        getBridge().execute(() -> copy(joined, uris, intent.getType()));
    }

    private void copy(String text, List<Uri> uris, String sharedType) {
        UUID id = UUID.randomUUID();
        File folder = new File(root(), id.toString());
        JSArray files = new JSArray();
        int failed = 0;
        for (Uri uri : uris) {
            // 이름은 다른 앱이 정한 것이라 경로로 쓰지 않습니다.
            File target = new File(folder, String.valueOf(files.length()));
            try {
                if (files.length() == MAX_FILES) throw new IOException("too many");
                if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException("no folder");
                copyFile(uri, target);
                files.put(new JSObject().put("path", target.getPath()).put("name", nameOf(uri)).put("mime", typeOf(uri, sharedType)));
            } catch (IOException | RuntimeException error) {
                // 다른 앱이 준 주소라 어떤 오류든 날 수 있습니다. 그 파일만 뺍니다.
                target.delete();
                failed++;
            }
        }
        send(text, id, files, failed);
    }

    private void copyFile(Uri uri, File target) throws IOException {
        try (InputStream input = resolver().openInputStream(uri); OutputStream output = new FileOutputStream(target)) {
            if (input == null) throw new IOException("no input");
            byte[] buffer = new byte[64 * 1024];
            long total = 0;
            for (int size = input.read(buffer); size != -1; size = input.read(buffer)) {
                total += size;
                if (total > MAX_BYTES) throw new IOException("too large");
                output.write(buffer, 0, size);
            }
        }
    }

    private void send(String text, UUID id, JSArray files, int failed) {
        JSObject shared = new JSObject().put("id", id.toString()).put("text", text).put("files", files).put("failed", failed);
        notifyListeners("shared", shared, true);
    }

    /** 이 앱의 파일을 가리키는 주소는 받지 않습니다. 다른 앱이 볼 수 없는 파일을 대신 읽어 주게 됩니다. */
    private List<Uri> findFiles(Intent intent, boolean isMultiple) {
        List<Uri> uris = new ArrayList<>();
        try {
            if (isMultiple) {
                List<Uri> all = IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri.class);
                if (all != null) uris.addAll(all);
            } else {
                Uri uri = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri.class);
                if (uri != null) uris.add(uri);
            }
        } catch (RuntimeException error) {
            return new ArrayList<>();
        }
        uris.removeIf((uri) -> uri == null || !ContentResolver.SCHEME_CONTENT.equals(uri.getScheme()) || isOwn(uri));
        return uris;
    }

    private boolean isOwn(Uri uri) {
        String authority = uri.getAuthority();
        // 사용자 번호가 앞에 붙기도 합니다. 예: 0@com.tethercat.app.fileprovider
        return authority == null || authority.substring(authority.lastIndexOf('@') + 1).startsWith(getContext().getPackageName());
    }

    private String nameOf(Uri uri) {
        try (Cursor cursor = resolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            String name = cursor != null && cursor.moveToFirst() ? cursor.getString(0) : null;
            return name == null ? "" : name;
        }
    }

    private String typeOf(Uri uri, String sharedType) {
        String type = resolver().getType(uri);
        if (type != null) return type;
        // 여러 종류를 함께 보내면 `image/*`처럼 옵니다.
        return sharedType == null || sharedType.contains("*") ? "" : sharedType;
    }

    private ContentResolver resolver() {
        return getContext().getContentResolver();
    }

    private File root() {
        return new File(getContext().getCacheDir(), "received");
    }

    private static void deleteFolder(File folder) {
        File[] files = folder.listFiles();
        if (files != null) for (File file : files) deleteFolder(file);
        folder.delete();
    }

    private static String read(Intent intent, String name) {
        CharSequence value = intent.getCharSequenceExtra(name);
        return value == null ? "" : value.toString();
    }
}
