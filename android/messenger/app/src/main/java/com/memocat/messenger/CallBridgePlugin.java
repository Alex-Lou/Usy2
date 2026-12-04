package com.memocat.messenger;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Between the app's screens and its calls (frontend/src/features/calls/callBridge.ts):
 * <ul>
 * <li>an incoming call: the screens say whether the conversation is shown, ring here with the
 * phone's ringtone while it is (Ringer), and hand over to the notification if the app leaves
 * the screen while it rings (CallNotifier);</li>
 * <li>a call going on: its service (CallService: the call's bar, the microphone kept in the
 * background, earpiece or loudspeaker), « Raccrocher » from the bar told back to the screens
 * (event « hangUp »);</li>
 * <li>what « Refuser » and « Raccrocher » need to tell the server without the screens (its
 * address and this person's sign-in, kept in the app's private storage, as the screens keep it);</li>
 * <li>the phone's settings that make calls ring (notifications, full screen, battery, and the
 * brands that stop apps in the background), checked and opened from « Appels ».</li>
 * </ul>
 */
@CapacitorPlugin(name = "CallBridge")
public class CallBridgePlugin extends Plugin {

    private static final String STORE = "memochat-calls";
    private static volatile boolean conversationShown;
    private static volatile boolean resumed;
    private static volatile CallBridgePlugin instance;

    @Override
    public void load() {
        instance = this;
    }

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
        // Ringing here and the app leaves the screen: the notification rings instead.
        Map<String, String> ringing = Ringer.ringing();
        if (ringing != null) {
            Ringer.stop();
            CallNotifier.ring(getContext(), ringing);
        }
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

    /** An incoming call on the open app's screen: the phone's ringtone and vibration. */
    @PluginMethod
    public void ringHere(PluginCall call) {
        String callId = call.getString("callId");
        if (callId != null && callId.matches("\\d+") && resumed) {
            Map<String, String> data = new HashMap<>();
            data.put("callId", callId);
            data.put("caller", call.getString("caller", "MemoChat"));
            data.put("video", String.valueOf(Boolean.TRUE.equals(call.getBoolean("video", false))));
            data.put("path", "/messages?call=" + callId);
            CallNotifier.stop(getContext());
            Ringer.start(getContext(), data);
        }
        call.resolve();
    }

    @PluginMethod
    public void stopRingHere(PluginCall call) {
        Ringer.stop();
        call.resolve();
    }

    /** The call this phone is in, as it goes (outgoing, connecting, active, reconnecting): its service and bar. */
    @PluginMethod
    public void callState(PluginCall call) {
        String callId = call.getString("callId");
        String phase = call.getString("phase");
        if (callId == null || !callId.matches("\\d+") || phase == null) {
            call.reject("État d'appel invalide");
            return;
        }
        Ringer.stop();
        Long since = call.getData().has("since") ? call.getData().optLong("since") : null;
        CallService.update(getContext(), callId, call.getString("partner", ""), phase,
                Boolean.TRUE.equals(call.getBoolean("video", false)), since == null ? 0 : since);
        call.resolve();
    }

    /** No call any more: no ringing, no call bar, the sound back to normal, the app no longer over the lock screen. */
    @PluginMethod
    public void callOver(PluginCall call) {
        Ringer.stop();
        CallNotifier.stop(getContext());
        CallService.stop(getContext());
        if (getActivity() instanceof MainActivity) {
            MainActivity activity = (MainActivity) getActivity();
            activity.runOnUiThread(() -> activity.showOverLockScreen(false));
        }
        call.resolve();
    }

    /** « Haut-parleur »: @return whether it is on now. */
    @PluginMethod
    public void setSpeaker(PluginCall call) {
        CallService.setSpeaker(Boolean.TRUE.equals(call.getBoolean("on", false)));
        JSObject out = new JSObject();
        out.put("on", CallService.speakerOn());
        call.resolve(out);
    }

    /** What makes calls ring on this phone, and what is missing. */
    @PluginMethod
    public void callSetup(PluginCall call) {
        Context context = getContext();
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        CallNotifier.ensureChannel(context, manager);
        NotificationChannel channel = manager.getNotificationChannel(CallNotifier.CHANNEL);
        PowerManager power = context.getSystemService(PowerManager.class);
        JSObject out = new JSObject();
        out.put("notifications", NotificationManagerCompat.from(context).areNotificationsEnabled());
        out.put("callChannel", channel != null && channel.getImportance() >= NotificationManager.IMPORTANCE_HIGH && channel.getSound() != null);
        out.put("fullScreen", Build.VERSION.SDK_INT < 34 || manager.canUseFullScreenIntent());
        out.put("battery", power.isIgnoringBatteryOptimizations(context.getPackageName()));
        out.put("brand", brand());
        call.resolve(out);
    }

    /** Opens the phone's page for one of these settings (what: notifications, callChannel, fullScreen, battery, autostart). */
    @PluginMethod
    public void openCallSetting(PluginCall call) {
        String what = String.valueOf(call.getString("what"));
        Context context = getContext();
        String pkg = context.getPackageName();
        Intent appDetails = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + pkg));
        Intent[] tries;
        switch (what) {
            case "notifications":
                tries = new Intent[] {new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, pkg), appDetails};
                break;
            case "callChannel":
                tries = new Intent[] {new Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
                        .putExtra(Settings.EXTRA_APP_PACKAGE, pkg).putExtra(Settings.EXTRA_CHANNEL_ID, CallNotifier.CHANNEL), appDetails};
                break;
            case "fullScreen":
                tries = Build.VERSION.SDK_INT >= 34
                        ? new Intent[] {new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + pkg)), appDetails}
                        : new Intent[] {appDetails};
                break;
            case "battery":
                tries = new Intent[] {new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + pkg)),
                        new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS), appDetails};
                break;
            case "autostart":
                tries = autostart(appDetails);
                break;
            default:
                call.reject("Réglage inconnu");
                return;
        }
        for (Intent intent : tries) {
            try {
                getActivity().startActivity(intent);
                call.resolve();
                return;
            } catch (ActivityNotFoundException | SecurityException e) {
                // this phone has no such page: the next one
            }
        }
        call.reject("Page introuvable");
    }

    /** xiaomi, samsung, oppo (Oppo, Realme, OnePlus), or other. */
    static String brand() {
        String maker = Build.MANUFACTURER == null ? "" : Build.MANUFACTURER.toLowerCase(Locale.ROOT);
        if (maker.contains("xiaomi") || maker.contains("redmi") || maker.contains("poco")) return "xiaomi";
        if (maker.contains("samsung")) return "samsung";
        if (maker.contains("oppo") || maker.contains("realme") || maker.contains("oneplus")) return "oppo";
        return "other";
    }

    /** The brands' own « start in the background » pages (their names change between versions: several tries). */
    private static Intent[] autostart(Intent fallback) {
        String[][] pages;
        switch (brand()) {
            case "xiaomi":
                pages = new String[][] {
                    {"com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"},
                };
                break;
            case "oppo":
                pages = new String[][] {
                    {"com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity"},
                    {"com.coloros.safecenter", "com.coloros.safecenter.startupapp.StartupAppListActivity"},
                    {"com.oppo.safe", "com.oppo.safe.permission.startup.StartupAppListActivity"},
                    {"com.oneplus.security", "com.oneplus.security.chainlaunch.view.ChainLaunchAppListActivity"},
                };
                break;
            case "samsung":
                pages = new String[][] {
                    {"com.samsung.android.lool", "com.samsung.android.sm.battery.ui.BatteryActivity"},
                    {"com.samsung.android.sm", "com.samsung.android.sm.battery.ui.BatteryActivity"},
                };
                break;
            default:
                pages = new String[0][];
        }
        Intent[] tries = new Intent[pages.length + 1];
        for (int i = 0; i < pages.length; i++) {
            tries[i] = new Intent().setComponent(new ComponentName(pages[i][0], pages[i][1])).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        }
        tries[pages.length] = fallback;
        return tries;
    }

    /** « Raccrocher » in the call's bar: the screens hang up (they also tell the server). */
    static void hangUpFromBar(String callId) {
        CallBridgePlugin plugin = instance;
        if (plugin != null) {
            JSObject data = new JSObject();
            data.put("callId", callId);
            plugin.notifyListeners("hangUp", data, true);
        }
    }

    /** « Refuser » from the notification (off the main thread): tells the server. @return whether it heard */
    static boolean decline(Context context, String callId) {
        return post(context, "/api/calls/" + callId + "/decline");
    }

    /** The call ended without the screens (« Raccrocher » in the bar, the app swiped away), off the main thread. */
    static boolean endOnServer(Context context, String callId) {
        return post(context, "/api/calls/" + callId + "/end");
    }

    private static boolean post(Context context, String path) {
        SharedPreferences prefs = store(context);
        String api = prefs.getString("api", null);
        String token = prefs.getString("token", null);
        if (api == null || token == null) {
            return false;
        }
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(api + path).openConnection();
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
