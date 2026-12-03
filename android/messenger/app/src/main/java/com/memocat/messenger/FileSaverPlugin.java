package com.memocat.messenger;

import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * A file received in the conversation, kept on the phone and opened in the person's own apps
 * (see frontend/src/features/chat/FileSheet.tsx):
 * - save() downloads it from its single-use link into Téléchargements/MemoChat (MediaStore:
 *   no permission needed, the browser is not involved);
 * - targets() says whether Kit-nNote and Fold-Up, if installed, can take it (asked to Android,
 *   so a button only shows when the app really handles it);
 * - open() hands it to one of them, or to Android's « Ouvrir avec ».
 * Android 10+ only (MediaStore.Downloads); older phones keep the browser download.
 */
@CapacitorPlugin(name = "FileSaver")
public class FileSaverPlugin extends Plugin {

    static final String KIT_N_NOTE = "app.kitnnote.notes";
    static final String FOLD_UP = "app.foldup";
    /** Agreed with Fold-Up: opens its folder on that file (path in the extra). */
    static final String FOLD_UP_SHOW = "app.foldup.action.SHOW_FILE";
    static final String FOLD_UP_PATH = "app.foldup.extra.PATH";

    private static final String FOLDER = Environment.DIRECTORY_DOWNLOADS + "/MemoChat";
    /** Only the server's single-use links for one file. */
    private static final String[] LINKS = {"/api/messages/media/file", "/api/assets/download"};

    /** Downloads {url} (one of our single-use links) as {name} into Téléchargements/MemoChat. */
    @PluginMethod
    public void save(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            call.unavailable("Android 10 or later");
            return;
        }
        String url = call.getString("url", "");
        String name = safeName(call.getString("name", ""));
        String fallbackType = call.getString("type", "application/octet-stream");
        if (!isOurLink(url)) {
            call.reject("Not one of our links");
            return;
        }
        new Thread(() -> {
            ContentResolver resolver = getContext().getContentResolver();
            HttpURLConnection connection = null;
            Uri item = null;
            try {
                connection = (HttpURLConnection) new URL(url).openConnection();
                connection.setInstanceFollowRedirects(false); // our server, nowhere else
                connection.setConnectTimeout(15_000);
                connection.setReadTimeout(30_000);
                int status = connection.getResponseCode();
                if (status != HttpURLConnection.HTTP_OK) throw new IOException("HTTP " + status);
                String type = mime(connection.getContentType(), fallbackType);

                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, name);
                values.put(MediaStore.Downloads.MIME_TYPE, type);
                values.put(MediaStore.Downloads.RELATIVE_PATH, FOLDER);
                values.put(MediaStore.Downloads.IS_PENDING, 1); // hidden from other apps until complete
                item = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (item == null) throw new IOException("cannot create the file");
                try (InputStream in = connection.getInputStream(); OutputStream out = resolver.openOutputStream(item)) {
                    if (out == null) throw new IOException("cannot write the file");
                    byte[] buffer = new byte[64 * 1024];
                    for (int n; (n = in.read(buffer)) > 0; ) out.write(buffer, 0, n);
                }
                ContentValues done = new ContentValues();
                done.put(MediaStore.Downloads.IS_PENDING, 0);
                resolver.update(item, done, null, null);

                String saved = displayName(resolver, item, name); // « nom (1).txt » when the name was taken
                JSObject result = new JSObject();
                result.put("uri", item.toString());
                result.put("name", saved);
                result.put("type", type);
                result.put("path", folder().getAbsolutePath() + "/" + saved);
                call.resolve(result);
            } catch (Exception e) {
                if (item != null) resolver.delete(item, null, null); // nothing half-written stays
                call.reject("Download failed: " + e.getMessage());
            } finally {
                if (connection != null) connection.disconnect();
            }
        }).start();
    }

    /** Which of Kit-nNote and Fold-Up can take a file of this type (false when not installed). */
    @PluginMethod
    public void targets(PluginCall call) {
        String type = call.getString("type", "");
        Intent view = new Intent(Intent.ACTION_VIEW)
            .setDataAndType(Uri.parse("content://" + MediaStore.AUTHORITY + "/external/downloads/0"), type)
            .setPackage(KIT_N_NOTE);
        Intent show = new Intent(FOLD_UP_SHOW).setPackage(FOLD_UP);
        JSObject result = new JSObject();
        result.put("kitnnote", !type.isEmpty() && canOpen(view));
        result.put("foldup", canOpen(show));
        call.resolve(result);
    }

    /** Opens a saved file: {target} kitnnote, foldup, or other (Android's « Ouvrir avec »). */
    @PluginMethod
    public void open(PluginCall call) {
        Uri uri = Uri.parse(call.getString("uri", ""));
        String type = call.getString("type", "*/*");
        String path = call.getString("path", "");
        if (!"content".equals(uri.getScheme()) || !MediaStore.AUTHORITY.equals(uri.getAuthority())) {
            call.reject("Not a saved file");
            return;
        }
        if (!exists(uri)) {
            call.reject("The file is gone", "GONE");
            return;
        }
        Intent intent;
        switch (call.getString("target", "other")) {
            case "kitnnote":
                intent = view(uri, type).setPackage(KIT_N_NOTE);
                break;
            case "foldup":
                if (!path.startsWith(folder().getAbsolutePath() + "/")) {
                    call.reject("Not a saved file");
                    return;
                }
                intent = new Intent(FOLD_UP_SHOW).setPackage(FOLD_UP).putExtra(FOLD_UP_PATH, path);
                break;
            default:
                intent = Intent.createChooser(view(uri, type), "Ouvrir avec"); // carries the read grant
        }
        try {
            getActivity().startActivity(intent);
            call.resolve();
        } catch (ActivityNotFoundException e) {
            call.reject("No app to open it", "NO_APP");
        }
    }

    /** To read it, for the app that gets it (and only that one). */
    private static Intent view(Uri uri, String type) {
        Intent intent = new Intent(Intent.ACTION_VIEW)
            .setDataAndType(uri, type)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        intent.setClipData(ClipData.newRawUri("", uri));
        return intent;
    }

    @SuppressWarnings("deprecation") // the plain form still answers on every version
    private boolean canOpen(Intent intent) {
        return !getContext().getPackageManager().queryIntentActivities(intent, PackageManager.MATCH_DEFAULT_ONLY).isEmpty();
    }

    private boolean exists(Uri uri) {
        try (Cursor c = getContext().getContentResolver().query(uri, new String[] {MediaStore.MediaColumns._ID}, null, null, null)) {
            return c != null && c.moveToFirst();
        } catch (Exception e) {
            return false;
        }
    }

    @SuppressWarnings("deprecation") // only to name the place for Fold-Up, never to write there
    private static File folder() {
        return new File(Environment.getExternalStorageDirectory(), FOLDER);
    }

    private static String displayName(ContentResolver resolver, Uri item, String fallback) {
        try (Cursor c = resolver.query(item, new String[] {MediaStore.MediaColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst() && !c.isNull(0)) return c.getString(0);
        }
        return fallback;
    }

    static boolean isOurLink(String url) {
        Uri uri = Uri.parse(url);
        if (!"https".equals(uri.getScheme()) || uri.getQueryParameter("token") == null) return false;
        for (String path : LINKS) {
            if (path.equals(uri.getPath())) return true;
        }
        return false;
    }

    /** The server's type without its parameters (« text/plain; charset=… »), else the one given. */
    static String mime(String header, String fallback) {
        String type = header == null ? "" : header.split(";", 2)[0].trim().toLowerCase();
        return type.matches("[a-z0-9.+-]+/[a-z0-9.+-]+") ? type : fallback;
    }

    /** A name, never a path: no folders, no hidden file, nothing invisible, not too long. */
    static String safeName(String name) {
        String cleaned = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").replaceAll("^[.\\s]+", "").trim();
        if (cleaned.length() > 120) cleaned = cleaned.substring(cleaned.length() - 120);
        return cleaned.isEmpty() ? "fichier" : cleaned;
    }
}
