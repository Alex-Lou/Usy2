package com.memocat.messenger;

import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONException;

/**
 * WuOS's bands, from the screens (frontend nativePush.ts): its presence tells the server this
 * version shows messages itself (nativeMessages), and dismiss() takes away the bands of the
 * notifications the app clears (a conversation read). See docs/bandes-wuos.md.
 */
@CapacitorPlugin(name = "Bands")
public class BandsPlugin extends Plugin {

    @PluginMethod
    public void dismiss(PluginCall call) {
        JSArray ids = call.getArray("ids");
        if (ids != null) {
            try {
                for (Object id : ids.toList()) {
                    if (id instanceof String) Bands.dismiss(getContext(), (String) id);
                }
            } catch (JSONException ignored) {
                // a malformed list: nothing taken away
            }
        }
        call.resolve();
    }
}
