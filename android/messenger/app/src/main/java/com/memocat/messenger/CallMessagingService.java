package com.memocat.messenger;

import androidx.annotation.NonNull;
import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

/**
 * Firebase's messages for this app (it replaces the push plugin's service, see the manifest):
 * an incoming call or its end is handled here, even with the app closed (CallNotifier rings); a
 * message sent as data (versions that show messages themselves, for WuOS's bands) is shown by
 * MessageNotifier when the app is not on screen; everything else goes on to the push plugin as before.
 */
public class CallMessagingService extends MessagingService {

    @Override
    public void onMessageReceived(@NonNull RemoteMessage message) {
        Map<String, String> data = message.getData();
        String type = data.get("type");
        if ("call".equals(type)) {
            CallNotifier.ring(this, data);
            return;
        }
        if ("call-stop".equals(type)) {
            Ringer.stop();
            CallNotifier.stop(this);
            return;
        }
        if ("entry".equals(type)) {
            EntryNotifier.alarm(this, data); // someone waits to come in: an alarm, over everything
            return;
        }
        if ("entry-stop".equals(type)) {
            EntryNotifier.stop(this, data.get("requestId"));
            return;
        }
        if ("message".equals(type) && !MainActivity.inFront()) {
            MessageNotifier.show(this, data); // on screen: the app hears it as before (below)
            return;
        }
        super.onMessageReceived(message);
    }
}
