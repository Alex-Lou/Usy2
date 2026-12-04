package com.memocat.messenger;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.ProviderInfo;
import android.content.pm.Signature;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

/**
 * WuOS, our launcher (contract v1: docs/famille.md in the WuOS repository), from the screens
 * (frontend/src/lib/wuos.ts): update() asks WuOS to update this app (ok=false when WuOS is not
 * there; the app then updates itself as before). credentials() and remember() use WuOS's vault
 * (§3): the account's name and password, kept on this phone when « Retenir mon mot de passe
 * MemoCat » is on in WuOS. Only with the real WuOS (its signing certificate, and the vault being
 * its own): anything else, or no WuOS, gets nothing and is told nothing. MemoCat and MemoChat keep
 * their own look: they do not read WuOS's theme. The same file is in android/messenger: keep both alike.
 */
@CapacitorPlugin(name = "Wuos")
public class WuosPlugin extends Plugin {

    static final String WUOS = "app.wuos";
    /** SHA-256 of WuOS's release signing certificate (the same key for every build). */
    static final String WUOS_CERT = "4b3ac6fb13322683b6b4228ac660555b3a49856f0ff7a8919325e0798ccca20f";
    static final String VAULT_AUTHORITY = "app.wuos.vault";
    static final Uri VAULT = Uri.parse("content://" + VAULT_AUTHORITY + "/memocat");

    @PluginMethod
    public void update(PluginCall call) {
        JSObject out = new JSObject();
        try {
            getActivity().startActivity(new Intent("app.wuos.action.UPDATE_APP")
                    .setPackage(WUOS)
                    .putExtra("package", getContext().getPackageName()));
            out.put("ok", true);
        } catch (ActivityNotFoundException | SecurityException e) {
            out.put("ok", false);
        }
        call.resolve(out);
    }

    /** The name and password WuOS keeps for MemoCat; an empty answer when there are none. */
    @PluginMethod
    public void credentials(PluginCall call) {
        JSObject out = new JSObject();
        if (vaultIsWuos()) {
            try (Cursor row = getContext().getContentResolver().query(VAULT, null, null, null, null)) {
                if (row != null && row.moveToFirst()) {
                    int version = row.getInt(row.getColumnIndexOrThrow("version"));
                    String username = row.getString(row.getColumnIndexOrThrow("username"));
                    String password = row.getString(row.getColumnIndexOrThrow("password"));
                    if (version == 1 && username != null && !username.isEmpty() && password != null && !password.isEmpty()) {
                        out.put("username", username);
                        out.put("password", password);
                    }
                }
            } catch (RuntimeException e) {
                // refused, locked phone, or an older WuOS: no vault
            }
        }
        call.resolve(out);
    }

    /** Gives WuOS the name and password the server just accepted (ok=false: not kept). */
    @PluginMethod
    public void remember(PluginCall call) {
        JSObject out = new JSObject();
        String username = call.getString("username");
        String password = call.getString("password");
        boolean ok = false;
        if (username != null && !username.isEmpty() && password != null && !password.isEmpty() && vaultIsWuos()) {
            Bundle extras = new Bundle();
            extras.putString("username", username);
            extras.putString("password", password);
            try {
                Bundle answer = getContext().getContentResolver().call(VAULT, "save", null, extras);
                ok = answer != null && answer.getBoolean("ok", false);
            } catch (RuntimeException e) {
                // refused, or an older WuOS
            }
        }
        out.put("ok", ok);
        call.resolve(out);
    }

    /** The vault answers only if it belongs to app.wuos, signed with WuOS's own key. */
    private boolean vaultIsWuos() {
        PackageManager pm = getContext().getPackageManager();
        ProviderInfo provider = pm.resolveContentProvider(VAULT_AUTHORITY, 0);
        if (provider == null || !WUOS.equals(provider.packageName)) {
            return false;
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                return pm.hasSigningCertificate(WUOS, hex(WUOS_CERT), PackageManager.CERT_INPUT_SHA256);
            }
            @SuppressWarnings("deprecation")
            PackageInfo info = pm.getPackageInfo(WUOS, PackageManager.GET_SIGNATURES);
            @SuppressWarnings("deprecation")
            Signature[] signatures = info.signatures;
            if (signatures == null || signatures.length == 0) {
                return false;
            }
            MessageDigest sha256 = MessageDigest.getInstance("SHA-256");
            for (Signature signature : signatures) {
                if (!MessageDigest.isEqual(hex(WUOS_CERT), sha256.digest(signature.toByteArray()))) {
                    return false;
                }
            }
            return true;
        } catch (PackageManager.NameNotFoundException | NoSuchAlgorithmException e) {
            return false;
        }
    }

    private static byte[] hex(String s) {
        byte[] out = new byte[s.length() / 2];
        for (int i = 0; i < out.length; i++) {
            out[i] = (byte) Integer.parseInt(s.substring(2 * i, 2 * i + 2), 16);
        }
        return out;
    }
}
