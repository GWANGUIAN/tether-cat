package com.tethercat.app;

import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;

/** 다른 앱에서 공유한 글과 링크를 화면에 넘깁니다. 화면이 준비되지 않았으면 그때까지 보관합니다. */
@CapacitorPlugin(name = "SharedText")
public class SharedTextPlugin extends Plugin {

    @Override
    public void load() {
        handle(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        handle(intent);
    }

    private void handle(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return;
        // 최근 앱에서 다시 열면 이전에 공유한 글이 또 옵니다.
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        // 화면이 다시 만들어질 때 한 번 더 넘기지 않습니다.
        intent.setAction(Intent.ACTION_MAIN);
        String subject = read(intent, Intent.EXTRA_SUBJECT);
        String text = read(intent, Intent.EXTRA_TEXT);
        // 브라우저는 페이지의 제목을 따로 보냅니다.
        String joined = subject.isEmpty() || text.contains(subject) ? text : subject + "\n" + text;
        if (joined.isBlank()) return;
        notifyListeners("shared", new JSObject().put("text", joined.trim()), true);
    }

    private static String read(Intent intent, String name) {
        CharSequence value = intent.getCharSequenceExtra(name);
        return value == null ? "" : value.toString();
    }
}
