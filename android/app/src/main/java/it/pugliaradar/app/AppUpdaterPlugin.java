package it.pugliaradar.app;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {

    private File pendingInstallApk = null;

    @PluginMethod
    public void getAppInfo(PluginCall call) {
        try {
            Context ctx = getContext();
            PackageManager pm = ctx.getPackageManager();
            PackageInfo pInfo = pm.getPackageInfo(ctx.getPackageName(), 0);
            long vCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? pInfo.getLongVersionCode()
                : pInfo.versionCode;
            boolean canInstall = Build.VERSION.SDK_INT < Build.VERSION_CODES.O || pm.canRequestPackageInstalls();

            JSObject ret = new JSObject();
            ret.put("versionName", pInfo.versionName != null ? pInfo.versionName : "1.0.0");
            ret.put("versionCode", vCode);
            ret.put("packageName", ctx.getPackageName());
            ret.put("canInstallPackages", canInstall);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to read package info: " + e.getMessage());
        }
    }

    @PluginMethod
    public void openUrl(PluginCall call) {
        String urlStr = call.getString("url");
        if (urlStr == null || urlStr.isEmpty()) {
            call.reject("Missing url");
            return;
        }
        try {
            Intent openIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(urlStr));
            openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(openIntent);
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to open url: " + e.getMessage());
        }
    }

    @PluginMethod
    public void openInstallPermissionSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + getContext().getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
        }
        JSObject ret = new JSObject();
        ret.put("opened", true);
        call.resolve(ret);
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        // If user just enabled "Allow from this source" in Android Settings and came back, auto-launch the pending APK!
        if (pendingInstallApk != null && pendingInstallApk.exists()) {
            boolean canInstall = Build.VERSION.SDK_INT < Build.VERSION_CODES.O
                || getContext().getPackageManager().canRequestPackageInstalls();
            if (canInstall) {
                File apk = pendingInstallApk;
                pendingInstallApk = null;
                launchApkInstaller(apk);
            }
        }
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        final String urlStr = call.getString("url");
        if (urlStr == null || urlStr.isEmpty()) {
            call.reject("Missing APK download url");
            return;
        }

        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                File updateDir = new File(getContext().getCacheDir(), "updates");
                if (!updateDir.exists()) {
                    updateDir.mkdirs();
                }
                File outFile = new File(updateDir, "puglia-radar-update.apk");
                if (outFile.exists()) {
                    outFile.delete();
                }

                String currentUrl = urlStr;
                for (int hop = 0; hop < 6; hop++) {
                    URL url = new URL(currentUrl);
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(30000);
                    conn.setRequestProperty("User-Agent", "PugliaRadarAutoUpdater/1.0");
                    conn.connect();

                    int code = conn.getResponseCode();
                    if (code == HttpURLConnection.HTTP_MOVED_PERM
                        || code == HttpURLConnection.HTTP_MOVED_TEMP
                        || code == HttpURLConnection.HTTP_SEE_OTHER
                        || code == 307
                        || code == 308) {
                        String loc = conn.getHeaderField("Location");
                        conn.disconnect();
                        currentUrl = new URL(url, loc).toString();
                        continue;
                    }
                    if (code != HttpURLConnection.HTTP_OK) {
                        throw new Exception("HTTP " + code + " scaricando APK");
                    }
                    break;
                }

                int totalBytes = conn.getContentLength();
                try (InputStream in = conn.getInputStream();
                     FileOutputStream out = new FileOutputStream(outFile)) {
                    byte[] buf = new byte[16384];
                    int read;
                    long downloaded = 0;
                    int lastReportedPct = -1;

                    while ((read = in.read(buf)) != -1) {
                        out.write(buf, 0, read);
                        downloaded += read;
                        if (totalBytes > 0) {
                            int pct = (int) ((downloaded * 100L) / totalBytes);
                            if (pct >= lastReportedPct + 3 || pct == 100) {
                                lastReportedPct = pct;
                                JSObject prog = new JSObject();
                                prog.put("percent", pct);
                                prog.put("downloadedBytes", downloaded);
                                prog.put("totalBytes", totalBytes);
                                notifyListeners("downloadProgress", prog);
                            }
                        }
                    }
                    out.flush();
                }

                if (outFile.length() < 500000) {
                    throw new Exception("File APK scaricato incompleto (" + outFile.length() + " bytes)");
                }

                Context ctx = getContext();
                boolean canInstall = Build.VERSION.SDK_INT < Build.VERSION_CODES.O
                    || ctx.getPackageManager().canRequestPackageInstalls();

                if (!canInstall && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    pendingInstallApk = outFile;
                    Intent permIntent = new Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + ctx.getPackageName())
                    );
                    permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    ctx.startActivity(permIntent);

                    JSObject res = new JSObject();
                    res.put("status", "permission_requested");
                    call.resolve(res);
                    return;
                }

                launchApkInstaller(outFile);
                JSObject res = new JSObject();
                res.put("status", "installer_launched");
                call.resolve(res);
            } catch (Exception e) {
                call.reject("Errore auto-update APK: " + e.getMessage());
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        }).start();
    }

    private void launchApkInstaller(File apkFile) {
        Context ctx = getContext();
        Uri apkUri = FileProvider.getUriForFile(
            ctx,
            ctx.getPackageName() + ".fileprovider",
            apkFile
        );
        Intent installIntent = new Intent(Intent.ACTION_VIEW);
        installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
        installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        ctx.startActivity(installIntent);
    }
}
