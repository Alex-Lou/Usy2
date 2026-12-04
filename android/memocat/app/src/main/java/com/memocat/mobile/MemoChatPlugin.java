package com.memocat.mobile;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * MemoChat, our messaging app (android/messenger), from MemoCat's « Messages »
 * (frontend/src/features/messages/memoChatApp.ts): open() starts it as its icon does, nothing
 * passed to it. ok=false when it is not installed or turned off: MemoCat then shows its messages page.
 */
@CapacitorPlugin(name = "MemoChat")
public class MemoChatPlugin extends Plugin {

    private static final String MEMOCHAT = "com.memocat.messenger";

    @PluginMethod
    public void open(PluginCall call) {
        JSObject out = new JSObject();
        Intent launch = getContext().getPackageManager().getLaunchIntentForPackage(MEMOCHAT);
        if (launch == null) {
            out.put("ok", false);
            call.resolve(out);
            return;
        }
        try {
            getActivity().startActivity(launch);
            out.put("ok", true);
        } catch (ActivityNotFoundException | SecurityException e) {
            out.put("ok", false);
        }
        call.resolve(out);
    }
}
