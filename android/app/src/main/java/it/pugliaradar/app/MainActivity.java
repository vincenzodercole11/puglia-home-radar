package it.pugliaradar.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppUpdaterPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        handleShareIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleShareIntent(intent);
    }

    private void handleShareIntent(Intent intent) {
        if (intent == null) return;
        if (Intent.ACTION_SEND.equals(intent.getAction()) && "text/plain".equals(intent.getType())) {
            String sharedText = intent.getStringExtra(Intent.EXTRA_TEXT);
            String sharedSubject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
            if (sharedText != null && !sharedText.isEmpty() && getBridge() != null && getBridge().getWebView() != null) {
                final String encodedText = Uri.encode(sharedText);
                final String encodedTitle = Uri.encode(sharedSubject != null ? sharedSubject : "");
                intent.setAction(Intent.ACTION_MAIN);
                getBridge().getWebView().postDelayed(() -> {
                    String js = "window.location.href = '/?import_text=" + encodedText + "&import_title=" + encodedTitle + "';";
                    getBridge().getWebView().evaluateJavascript(js, null);
                }, 650);
            }
        }
    }
}
