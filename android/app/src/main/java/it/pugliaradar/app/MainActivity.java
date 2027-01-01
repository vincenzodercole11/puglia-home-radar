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
        handleIncomingIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIncomingIntent(intent);
    }

    private void handleIncomingIntent(Intent intent) {
        if (intent == null) return;
        handleAuthDeepLink(intent);
        handleShareIntent(intent);
    }

    private void handleAuthDeepLink(Intent intent) {
        if (!Intent.ACTION_VIEW.equals(intent.getAction())) return;
        Uri data = intent.getData();
        if (data != null && "pugliaradar".equals(data.getScheme()) && "auth".equals(data.getHost())) {
            final String query = data.getEncodedQuery() != null ? "?" + data.getEncodedQuery() : "";
            final String frag = data.getEncodedFragment() != null ? "#" + data.getEncodedFragment() : "";
            final String payload = (query + frag).replace("\\", "\\\\").replace("'", "\\'");
            intent.setAction(Intent.ACTION_MAIN);
            if (getBridge() != null && getBridge().getWebView() != null) {
                getBridge().getWebView().postDelayed(() -> {
                    String js = "window.dispatchEvent(new CustomEvent('phr-native-oauth', { detail: '" + payload + "' }));";
                    getBridge().getWebView().evaluateJavascript(js, null);
                }, 450);
            }
        }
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
