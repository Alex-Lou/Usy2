package com.memocat.messenger;

import android.content.Intent;
import android.net.Uri;
import androidx.core.content.FileProvider;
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

/**
 * A new version of the app, installed from inside it (see frontend/src/lib/appUpdate.ts):
 * download() fetches the APK published on GitHub into the app's cache, in the background;
 * install() opens Android's installer on it, which asks the person (the first time, also to
 * let this app install apps). Android installs it only if it is signed like this one.
 * The same file is in android/memocat: keep both alike.
 */
@CapacitorPlugin(name = "ApkInstaller")
public class ApkInstallerPlugin extends Plugin {

    /** Only our own releases. */
    private static final String RELEASES = "https://github.com/Alex-Lou/Usy2/releases/download/";

    /** Downloads APK number {version} from {url}, once (kept until installed); any other one is removed. */
    @PluginMethod
    public void download(PluginCall call) {
        String url = call.getString("url", "");
        Integer version = call.getInt("version");
        if (!url.startsWith(RELEASES) || version == null) {
            call.reject("Not one of our releases");
            return;
        }
        new Thread(() -> {
            File apk = apk(version);
            File part = new File(dir(), "update-" + version + ".part");
            try {
                removeAllBut(apk);
                if (!apk.exists()) {
                    fetch(url, part);
                    if (!part.renameTo(apk)) throw new IOException("cannot keep the file");
                }
                call.resolve();
            } catch (Exception e) {
                part.delete();
                call.reject("Download failed: " + e.getMessage());
            }
        }).start();
    }

    /** Opens Android's installer on APK number {version}, downloaded before. */
    @PluginMethod
    public void install(PluginCall call) {
        Integer version = call.getInt("version");
        File apk = version == null ? null : apk(version);
        if (apk == null || !apk.exists()) {
            call.reject("Nothing downloaded");
            return;
        }
        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", apk);
        Intent intent = new Intent(Intent.ACTION_VIEW)
            .setDataAndType(uri, "application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }

    /** The app is up to date: what was downloaded goes. */
    @PluginMethod
    public void clear(PluginCall call) {
        removeAllBut(null);
        call.resolve();
    }

    private File dir() {
        return new File(getContext().getCacheDir(), "apk");
    }

    private File apk(int version) {
        return new File(dir(), "update-" + version + ".apk");
    }

    private void removeAllBut(File keep) {
        File[] files = dir().listFiles();
        if (files == null) return;
        for (File file : files) {
            if (!file.equals(keep)) file.delete();
        }
    }

    private static void fetch(String url, File to) throws IOException {
        File parent = to.getParentFile();
        if (parent != null) parent.mkdirs();
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection(); // follows GitHub's redirect
        connection.setConnectTimeout(15_000);
        connection.setReadTimeout(30_000);
        try {
            int status = connection.getResponseCode();
            if (status != HttpURLConnection.HTTP_OK) throw new IOException("HTTP " + status);
            try (InputStream in = connection.getInputStream(); OutputStream out = new FileOutputStream(to)) {
                byte[] buffer = new byte[64 * 1024];
                for (int n; (n = in.read(buffer)) > 0; ) out.write(buffer, 0, n);
            }
        } finally {
            connection.disconnect();
        }
    }
}
