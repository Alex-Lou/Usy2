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
    }
}
