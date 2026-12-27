package com.memocat.mobile;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ApkInstallerPlugin.class); // before super: the bridge is built there
        registerPlugin(WuosPlugin.class);
        registerPlugin(MemoChatPlugin.class);
        super.onCreate(savedInstanceState);
        bridge.addWebViewListener(new PageRescue(this)); // the page dead: the screen again, not the app closed
    }

    /**
     * Android short of memory (or the app out of sight): the page empties its caches at once
     * (frontend/src/lib/memory.ts listens to this event).
     */
    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level >= TRIM_MEMORY_RUNNING_LOW && bridge != null) bridge.triggerWindowJSEvent("usytrimmemory");
    }
}
