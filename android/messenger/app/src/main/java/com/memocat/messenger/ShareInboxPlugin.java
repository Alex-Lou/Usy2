package com.memocat.messenger;

import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.util.Base64;
import androidx.core.app.Person;
import androidx.core.content.IntentCompat;
import androidx.core.content.pm.ShortcutInfoCompat;
import androidx.core.content.pm.ShortcutManagerCompat;
import androidx.core.graphics.drawable.IconCompat;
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
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CompletableFuture;

/**
 * Android's « Partager » to MemoChat (frontend/src/features/messages/shareInbox.ts): what another
 * app shares (photos, videos, documents, a link or a text) is copied into the app's cache, then
 * the screens put it in the conversation's input box, nothing sent. Also the other person in the
 * share sheet's row of contacts (a sharing shortcut, see res/xml/shortcuts.xml).
 */
@CapacitorPlugin(name = "ShareInbox")
public class ShareInboxPlugin extends Plugin {

    /** As much as an attachment may weigh (the server's limit). */
    private static final long MAX_BYTES = 100L * 1024 * 1024;
    private static final int MAX_FILES = 10;
    static final String SHARE_CATEGORY = "com.memocat.messenger.category.SHARE_TARGET";

    private static volatile CompletableFuture<JSObject> pending;
    private static volatile ShareInboxPlugin instance;

    @Override
    public void load() {
        instance = this;
    }

    /** A share reached the app (MainActivity): copied off the main thread, then the screens are told. */
    static void receive(Context context, Intent intent) {
        String action = intent.getAction();
        if (!Intent.ACTION_SEND.equals(action) && !Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            return;
        }
        List<Uri> uris = new ArrayList<>();
        if (Intent.ACTION_SEND.equals(action)) {
            Uri one = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri.class);
            if (one != null) uris.add(one);
        } else {
            ArrayList<Uri> several = IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri.class);
            if (several != null) uris.addAll(several);
        }
        CharSequence text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        String subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        Context app = context.getApplicationContext();
        pending = CompletableFuture.supplyAsync(() -> copy(app, uris, text == null ? null : text.toString(), subject));
        ShareInboxPlugin plugin = instance;
        if (plugin != null) plugin.notifyListeners("shared", new JSObject(), true);
    }

    /** What was shared last, once: {text, files: [{path, name, type}], tooBig: [names]} ({} if nothing). */
    @PluginMethod
    public void take(PluginCall call) {
        CompletableFuture<JSObject> share = pending;
        pending = null;
        if (share == null) {
            call.resolve(new JSObject());
            return;
        }
        share.whenComplete((result, error) -> call.resolve(result == null ? new JSObject() : result));
    }

    /** The other person, first in the share sheet's contacts: sharing to them opens the conversation. */
    @PluginMethod
    public void setPartner(PluginCall call) {
        String name = call.getString("name");
        if (name == null || name.trim().isEmpty()) {
            call.reject("Nom manquant");
            return;
        }
        IconCompat icon = IconCompat.createWithResource(getContext(), R.mipmap.ic_launcher);
        String photo = call.getString("icon"); // a small PNG, Base64 (their profile photo), optional
        if (photo != null) {
            try {
                byte[] bytes = Base64.decode(photo, Base64.DEFAULT);
                Bitmap bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
                if (bitmap != null) icon = IconCompat.createWithBitmap(bitmap);
            } catch (IllegalArgumentException ignored) {
                // not an image: the app's icon
            }
        }
        ShortcutInfoCompat shortcut = new ShortcutInfoCompat.Builder(getContext(), "partner")
                .setShortLabel(name)
                .setLongLabel(name)
                .setIcon(icon)
                .setIntent(MainActivity.openIntent(getContext(), "/messages"))
                .setLongLived(true)
                .setCategories(Collections.singleton(SHARE_CATEGORY))
                .setPerson(new Person.Builder().setName(name).setKey("partner").build())
                .build();
        ShortcutManagerCompat.pushDynamicShortcut(getContext(), shortcut);
        call.resolve();
    }

    private static JSObject copy(Context context, List<Uri> uris, String text, String subject) {
        JSObject result = new JSObject();
        StringBuilder words = new StringBuilder();
        if (subject != null && !subject.isEmpty() && (text == null || !text.contains(subject))) words.append(subject).append('\n');
        if (text != null) words.append(text);
        result.put("text", words.toString().trim());
        JSArray files = new JSArray();
        JSArray tooBig = new JSArray();
        File dir = new File(context.getCacheDir(), "shared");
        File[] old = dir.listFiles();
        if (old != null) for (File f : old) f.delete(); // the previous share's
        dir.mkdirs();
        ContentResolver resolver = context.getContentResolver();
        int n = 0;
        for (Uri uri : uris) {
            if (n >= MAX_FILES) break;
            // Only what another app hands over: never a file of this app's own (its sign-in…).
            if (!"content".equals(uri.getScheme()) || (context.getPackageName() + ".fileprovider").equals(uri.getAuthority())) continue;
            String name = "fichier";
            long size = -1;
            try (Cursor cursor = resolver.query(uri, new String[] {OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE}, null, null, null)) {
                if (cursor != null && cursor.moveToFirst()) {
                    if (!cursor.isNull(0)) name = cursor.getString(0);
                    if (!cursor.isNull(1)) size = cursor.getLong(1);
                }
            } catch (RuntimeException ignored) {
                // no name or size given: copied as it comes
            }
            if (size > MAX_BYTES) {
                tooBig.put(name);
                continue;
            }
            File out = new File(dir, (n++) + "-" + name.replaceAll("[^A-Za-z0-9._-]", "_"));
            long copied = 0;
            try (InputStream in = resolver.openInputStream(uri); OutputStream to = new FileOutputStream(out)) {
                if (in == null) continue;
                byte[] buffer = new byte[64 * 1024];
                for (int r; (r = in.read(buffer)) > 0; ) {
                    copied += r;
                    if (copied > MAX_BYTES) break;
                    to.write(buffer, 0, r);
                }
            } catch (IOException | SecurityException e) {
                out.delete();
                continue;
            }
            if (copied > MAX_BYTES) {
                out.delete();
                tooBig.put(name);
                continue;
            }
            String type = resolver.getType(uri);
            JSObject file = new JSObject();
            file.put("path", out.getAbsolutePath());
            file.put("name", name);
            file.put("type", type == null ? "application/octet-stream" : type);
            files.put(file);
        }
        result.put("files", files);
        result.put("tooBig", tooBig);
        return result;
    }
}
