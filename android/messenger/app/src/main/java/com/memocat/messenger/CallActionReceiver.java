package com.memocat.messenger;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * « Refuser » on an incoming call: the ringing stops at once and the server is told, without
 * opening the app. If it cannot be told (offline), the call ends as missed when it stops ringing.
 */
public class CallActionReceiver extends BroadcastReceiver {

    static final String DECLINE = "com.memocat.messenger.DECLINE_CALL";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (!DECLINE.equals(intent.getAction())) {
            return;
        }
        CallNotifier.stop(context);
        String callId = intent.getStringExtra("callId");
        if (callId == null || !callId.matches("\\d+")) {
            return;
        }
        Context app = context.getApplicationContext();
        PendingResult pending = goAsync();
        new Thread(() -> {
            try {
                CallBridgePlugin.decline(app, callId);
            } finally {
                pending.finish();
            }
        }).start();
    }
}
