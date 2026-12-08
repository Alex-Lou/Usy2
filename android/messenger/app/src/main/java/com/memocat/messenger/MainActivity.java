package com.memocat.messenger;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /** The app on screen (a message then goes to it, not to a notification; no call band in WuOS). */
    private static volatile boolean inFront;

    static boolean inFront() {
        return inFront;
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Before super: the bridge is built there.
        registerPlugin(ApkInstallerPlugin.class);
        registerPlugin(CallBridgePlugin.class);
        registerPlugin(ShareInboxPlugin.class);
        registerPlugin(FileSaverPlugin.class);
        registerPlugin(WuosPlugin.class);
        registerPlugin(BandsPlugin.class);
        super.onCreate(savedInstanceState);
        if (savedInstanceState == null) handle(getIntent()); // (not again when Android only rebuilds the screen)
    }

    @Override
    public void onResume() {
        super.onResume();
        inFront = true;
        CallService.hideBand(); // the call is on screen here: no band in WuOS over it
    }

    @Override
    public void onPause() {
        inFront = false;
        CallService.showBand(); // a call going on, the app left: its band in WuOS
        super.onPause();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handle(intent);
    }

    /**
     * A page of the app to open, from a notification or a shortcut: memochat://open?path=/messages…
     * (the screens read it, see frontend/src/lib/native.ts).
     */
    static Intent openIntent(Context context, String path) {
        Uri uri = new Uri.Builder().scheme("memochat").authority("open").appendQueryParameter("path", path).build();
        return new Intent(Intent.ACTION_VIEW, uri, context, MainActivity.class);
    }

    /** A share (to the input box), or a call opened from its notification (over the lock screen). */
    private void handle(Intent intent) {
        if (intent == null) return;
        ShareInboxPlugin.receive(this, intent);
        Uri data = intent.getData();
        String path = data != null && "memochat".equals(data.getScheme()) ? data.getQueryParameter("path") : null;
        if (path != null && path.startsWith("/messages?call=")) {
            showOverLockScreen(true); // until the call is over (CallBridge.callOver)
            if (path.contains("answer=1")) CallNotifier.stop(this);
        }
    }

    /** The app over the lock screen (and the screen on): only during a call. */
    void showOverLockScreen(boolean on) {
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(on);
            setTurnScreenOn(on);
        } else {
            int flags = WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON;
            if (on) getWindow().addFlags(flags);
            else getWindow().clearFlags(flags);
        }
    }
}
