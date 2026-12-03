package com.memocat.messenger;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Between the app's screens and its incoming calls (frontend/src/features/calls/callBridge.ts):
 * the screens say whether the conversation is shown (it then rings there, not in a notification),
 * stop the ringing once the call is on screen, and hand over what « Refuser » needs to tell the
 * server without opening the app (its address and this person's sign-in, kept in the app's
 * private storage, as the screens keep it).
 */
@CapacitorPlugin(name = "CallBridge")
public class CallBridgePlugin extends Plugin {

    private static final String STORE = "memochat-calls";
    private static volatile boolean conversationShown;
    private static volatile boolean resumed;

    /** The conversation is on screen right now (the app in front, MessagesApp shown). */
    static boolean conversationOnScreen() {
        return conversationShown && resumed;
    }

    @Override
    protected void handleOnResume() {
        resumed = true;
    }

    @Override
    protected void handleOnPause() {
        resumed = false;
    }

    /** At sign-in and each start: the server's address (https only) and the sign-in. */
    @PluginMethod
    public void setSession(PluginCall call) {
        String api = call.getString("api");
        String token = call.getString("token");
        if (api == null || !api.startsWith("https://") || token == null || token.isEmpty()) {
            call.reject("Session invalide");
            return;
        }
        store(getContext()).edit().putString("api", api).putString("token", token).apply();
        call.resolve();
    }

    /** At sign-out: nothing kept. */
    @PluginMethod
    public void clearSession(PluginCall call) {
        store(getContext()).edit().clear().apply();
        call.resolve();
    }

    @PluginMethod
    public void setConversationShown(PluginCall call) {
        conversationShown = Boolean.TRUE.equals(call.getBoolean("shown", false));
        call.resolve();
    }

    /** The open app shows the call (it rings there): the notification goes. */
    @PluginMethod
    public void stopRinging(PluginCall call) {
        CallNotifier.stop(getContext());
        call.resolve();
    }

    /** No call any more: no ringing, and the app no longer shows over the lock screen. */
    @PluginMethod
    public void callOver(PluginCall call) {
        CallNotifier.stop(getContext());
        if (getActivity() instanceof MainActivity) {
            MainActivity activity = (MainActivity) getActivity();
            activity.runOnUiThread(() -> activity.showOverLockScreen(false));
        }
        call.resolve();
    }

    /** « Refuser » from the notification (off the main thread): tells the server. @return whether it heard */
    static boolean decline(Context context, String callId) {
        SharedPreferences prefs = store(context);
        String api = prefs.getString("api", null);
        String token = prefs.getString("token", null);
        if (api == null || token == null) {
            return false;
        }
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(api + "/api/calls/" + callId + "/decline").openConnection();
            connection.setRequestMethod("POST");
            connection.setConnectTimeout(10_000);
            connection.setReadTimeout(10_000);
            connection.setRequestProperty("Authorization", "Bearer " + token);
            connection.setDoOutput(true);
            connection.setFixedLengthStreamingMode(0);
            connection.getOutputStream().close();
            int status = connection.getResponseCode();
            return status >= 200 && status < 300;
        } catch (IOException e) {
            return false;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static SharedPreferences store(Context context) {
        return context.getSharedPreferences(STORE, Context.MODE_PRIVATE);
    }
}
