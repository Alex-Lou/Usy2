package com.memocat.mojilab;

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
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

/**
 * A new version of the app, installed from inside it (see frontend/src/lib/appUpdate.ts):
 * download() fetches the APK published on our server (apps.memocat.fr: its size and SHA-256 must
 * match, else nothing is kept) or on GitHub into the app's cache, in the background;
 * install() opens Android's installer on it, which asks the person (the first time, also to
 * let this app install apps). Android installs it only if it is signed like this one.
 * The same file is in android/messenger: keep both alike.
 */
@CapacitorPlugin(name = "ApkInstaller")
public class ApkInstallerPlugin extends Plugin {

    /** Only our own releases: on GitHub, or on our server (where the SHA-256 is always given). */
    private static final String RELEASES = "https://github.com/Alex-Lou/Usy2/releases/download/";
    private static final String OUR_SERVER = "https://apps.memocat.fr/";

    /**
     * Downloads APK number {version} from {url}, once (kept until installed); any other one is removed.
     * With {sha256} (and {size}), the file must match them, else it is dropped.
     */
    @PluginMethod
    public void download(PluginCall call) {
        String url = call.getString("url", "");
        Integer version = call.getInt("version");
        String sha256 = call.getString("sha256");
        // (getLong() ignores a number read as an Integer: any APK under 2 GB)
        Long size = call.getData().has("size") ? call.getData().optLong("size") : null;
        boolean ours = url.startsWith(OUR_SERVER);
        if (!(ours || url.startsWith(RELEASES)) || version == null) {
            call.reject("Not one of our releases");
            return;
        }
        if ((ours || sha256 != null) && (sha256 == null || !sha256.matches("[0-9a-f]{64}"))) {
            call.reject("No SHA-256 to check");
            return;
        }
        new Thread(() -> {
            File apk = apk(version);
            File part = new File(dir(), "update-" + version + ".part");
            try {
                removeAllBut(apk);
                if (!apk.exists()) {
                    fetch(url, part);
                    check(part, sha256, size);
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

    /** The file is the one announced: its size and SHA-256, when given. */
    private static void check(File file, String sha256, Long size) throws IOException {
        if (size != null && file.length() != size) throw new IOException("not the announced size");
        if (sha256 == null) return;
        MessageDigest digest;
        try {
            digest = MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException e) {
            throw new IOException("no SHA-256", e);
        }
        try (InputStream in = new java.io.FileInputStream(file)) {
            byte[] buffer = new byte[64 * 1024];
            for (int n; (n = in.read(buffer)) > 0; ) digest.update(buffer, 0, n);
        }
        StringBuilder hex = new StringBuilder();
        for (byte b : digest.digest()) hex.append(String.format("%02x", b));
        if (!hex.toString().equals(sha256)) throw new IOException("not the announced file");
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
