package com.tethercat.app;

import android.Manifest;
import android.content.Intent;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;

/**
 * 폰의 음성 인식 앱으로 말을 글로 바꿉니다. 녹음한 소리는 이 앱에 저장하지 않습니다. `SpeechRecognizer`는
 * 화면 스레드에서만 쓸 수 있어 모든 상태를 그 스레드에서 바꿉니다.
 */
@CapacitorPlugin(
    name = "Speech",
    permissions = @Permission(alias = SpeechPlugin.MICROPHONE, strings = { Manifest.permission.RECORD_AUDIO })
)
public class SpeechPlugin extends Plugin {

    static final String MICROPHONE = "microphone";

    private SpeechRecognizer recognizer;
    /** 지금 듣고 있거나 권한을 묻고 있는 것입니다. 없으면 0입니다. */
    private int currentId = 0;

    @PluginMethod
    public void isAvailable(PluginCall call) {
        call.resolve(new JSObject().put("value", SpeechRecognizer.isRecognitionAvailable(getContext())));
    }

    @PluginMethod
    public void start(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            release();
            currentId = idOf(call);
            if (getPermissionState(MICROPHONE) == PermissionState.GRANTED) listen(call);
            else requestPermissionForAlias(MICROPHONE, call, "onPermissionAnswered");
        });
    }

    @PermissionCallback
    private void onPermissionAnswered(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (getPermissionState(MICROPHONE) == PermissionState.GRANTED) {
                listen(call);
                return;
            }
            call.resolve();
            end(idOf(call), "denied");
        });
    }

    /** 마지막으로 들은 말까지 글로 바꾼 뒤에 끝납니다. */
    @PluginMethod
    public void stop(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (idOf(call) == currentId && recognizer != null) recognizer.stopListening();
            call.resolve();
        });
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (idOf(call) == currentId) release();
            call.resolve();
        });
    }

    /** 앱을 내리면 더 듣지 않습니다. */
    @Override
    protected void handleOnPause() {
        if (recognizer != null) end(currentId, "done");
    }

    @Override
    protected void handleOnDestroy() {
        release();
    }

    private void listen(PluginCall call) {
        call.resolve();
        int id = idOf(call);
        // 권한을 묻는 동안 취소했습니다.
        if (id != currentId) return;
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, call.getString("language", "ko-KR"));
        intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        recognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
        recognizer.setRecognitionListener(new Listener(id));
        recognizer.startListening(intent);
    }

    private void end(int id, String reason) {
        if (id != currentId) return;
        release();
        notifyListeners("end", new JSObject().put("id", id).put("reason", reason));
    }

    private void release() {
        currentId = 0;
        if (recognizer == null) return;
        recognizer.destroy();
        recognizer = null;
    }

    private static int idOf(PluginCall call) {
        return call.getInt("id", 0);
    }

    private static String reasonOf(int error) {
        switch (error) {
            case SpeechRecognizer.ERROR_NO_MATCH:
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                return "no_speech";
            case SpeechRecognizer.ERROR_NETWORK:
            case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
                return "offline";
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                return "denied";
            default:
                return "failed";
        }
    }

    private class Listener implements RecognitionListener {

        private final int id;

        Listener(int id) {
            this.id = id;
        }

        @Override
        public void onPartialResults(Bundle results) {
            sendText(results);
        }

        @Override
        public void onResults(Bundle results) {
            sendText(results);
            end(id, "done");
        }

        @Override
        public void onError(int error) {
            end(id, reasonOf(error));
        }

        private void sendText(Bundle results) {
            ArrayList<String> texts = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            // 가장 그럴듯한 것이 맨 앞에 있습니다.
            if (id != currentId || texts == null || texts.isEmpty() || texts.get(0).isEmpty()) return;
            notifyListeners("text", new JSObject().put("id", id).put("text", texts.get(0)));
        }

        @Override
        public void onReadyForSpeech(Bundle params) {}

        @Override
        public void onBeginningOfSpeech() {}

        @Override
        public void onRmsChanged(float level) {}

        @Override
        public void onBufferReceived(byte[] buffer) {}

        @Override
        public void onEndOfSpeech() {}

        @Override
        public void onEvent(int eventType, Bundle params) {}
    }
}
