package com.memocat.messenger;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * WuOS, our launcher (contract v1: docs/famille.md in the WuOS repository), from the screens
 * (frontend/src/lib/wuos.ts): update() asks WuOS to update this app (ok=false when WuOS is not
 * there; the app then updates itself as before). MemoCat and MemoChat keep their own look: they
 * do not read WuOS's theme. The same file is in android/messenger: keep both alike.
 */
@CapacitorPlugin(name = "Wuos")
public class WuosPlugin extends Plugin {

    @PluginMethod
    public void update(PluginCall call) {
        JSObject out = new JSObject();
        try {
            getActivity().startActivity(new Intent("app.wuos.action.UPDATE_APP")
                    .setPackage("app.wuos")
                    .putExtra("package", getContext().getPackageName()));
            out.put("ok", true);
        } catch (ActivityNotFoundException | SecurityException e) {
            out.put("ok", false);
        }
        call.resolve(out);
    }
}
