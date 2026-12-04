package com.memocat.messenger;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Log;
import java.util.HashMap;
import java.util.Map;

/**
 * An incoming call while the app is open: the phone's own ringtone and vibration, as for a real
 * call (silent mode: nothing; vibrate mode: vibration only; « Ne pas déranger » as Android
 * decides), until it is answered, declined or over. If the app leaves the screen while it rings,
 * the ringing goes on in the notification (see CallBridgePlugin.handleOnPause). The open app
 * used to play a soft tone of its own instead, which Android sometimes kept silent.
 */
final class Ringer {

    private static final String TAG = "MemoChatCall";
    /** As long as a call rings on the server (CallService.RING), and a little more. */
    private static final long AT_MOST_MS = 50_000;
    private static final long[] PATTERN = {0, 800, 600, 800, 600};

    private static Ringtone ringtone;
    private static Vibrator vibrator;
    private static String ringingFor;
    private static Map<String, String> call = new HashMap<>();
    private static final Handler handler = new Handler(Looper.getMainLooper());
    private static final Runnable timeout = () -> stop();

    private Ringer() {}

    /** Rings for this call (again for the same call: nothing changes). data: callId, caller, video, path. */
    static synchronized void start(Context context, Map<String, String> data) {
        String callId = data.get("callId");
        if (callId == null || callId.equals(ringingFor)) {
            return;
        }
        stop();
        ringingFor = callId;
        call = new HashMap<>(data);
        AudioManager audio = context.getSystemService(AudioManager.class);
        int mode = audio.getRingerMode();
        try {
            if (mode == AudioManager.RINGER_MODE_NORMAL) {
                Uri uri = RingtoneManager.getActualDefaultRingtoneUri(context, RingtoneManager.TYPE_RINGTONE);
                if (uri == null) uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
                ringtone = RingtoneManager.getRingtone(context.getApplicationContext(), uri);
                if (ringtone != null) {
                    ringtone.setAudioAttributes(new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build());
                    if (Build.VERSION.SDK_INT >= 28) ringtone.setLooping(true);
                    ringtone.play();
                }
            }
            if (mode != AudioManager.RINGER_MODE_SILENT) {
                vibrator = context.getSystemService(Vibrator.class);
                if (vibrator != null && vibrator.hasVibrator()) {
                    vibrator.vibrate(VibrationEffect.createWaveform(PATTERN, 0));
                }
            }
        } catch (RuntimeException e) {
            Log.w(TAG, "ringing failed: " + e);
        }
        handler.postDelayed(timeout, AT_MOST_MS);
    }

    /** No more ringing here. */
    static synchronized void stop() {
        handler.removeCallbacks(timeout);
        ringingFor = null;
        if (ringtone != null) {
            try {
                ringtone.stop();
            } catch (RuntimeException ignored) {
                // already stopped
            }
            ringtone = null;
        }
        if (vibrator != null) {
            vibrator.cancel();
            vibrator = null;
        }
    }

    /** The call it rings for, and what the notification needs to ring for it instead (null: not ringing). */
    static synchronized Map<String, String> ringing() {
        return ringingFor == null ? null : new HashMap<>(call);
    }
}
