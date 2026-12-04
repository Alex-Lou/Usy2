package com.memocat.messenger;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * « Refuser » on an incoming call, « Raccrocher » in the call's bar: the ringing (or the call's
 * bar) stops at once and the server is told, without opening the app; the open app hangs up too.
 * If the server cannot be told (offline), a call that rang ends as missed when it stops ringing,
 * a call that went on ends when neither phone says it is still there.
 */
public class CallActionReceiver extends BroadcastReceiver {

    static final String DECLINE = "com.memocat.messenger.DECLINE_CALL";
    static final String HANG_UP = "com.memocat.messenger.HANG_UP_CALL";

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        boolean decline = DECLINE.equals(action);
        if (!decline && !HANG_UP.equals(action)) {
            return;
        }
        String callId = intent.getStringExtra("callId");
        if (decline) {
            Ringer.stop();
            CallNotifier.stop(context);
        } else {
            CallService.stop(context);
        }
        if (callId == null || !callId.matches("\\d+")) {
            return;
        }
        if (!decline) {
            CallBridgePlugin.hangUpFromBar(callId);
        }
        Context app = context.getApplicationContext();
        PendingResult pending = goAsync();
        new Thread(() -> {
            try {
                if (decline) {
                    CallBridgePlugin.decline(app, callId);
                } else {
                    CallBridgePlugin.endOnServer(app, callId);
                }
            } finally {
                pending.finish();
            }
        }).start();
    }
}
