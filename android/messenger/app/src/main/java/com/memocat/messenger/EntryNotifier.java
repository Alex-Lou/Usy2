package com.memocat.messenger;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import java.util.Map;

/**
 * Someone waits to come in (the server sends it as data, see PushNotifier.onEntryAsked): an alarm,
 * over everything, until the guardian decides or the request runs out. It rings with the alarm sound
 * (through silent mode, and Do Not Disturb when alarms are allowed), lights up and fills the screen,
 * and keeps ringing until touched. Touching it opens the app on the request, once the phone is
 * unlocked: a locked phone never lets anyone in by itself. Stopped as soon as the request is decided
 * anywhere (« entry-stop »).
 */
final class EntryNotifier {

    static final String TAG = "entry";
    static final String CHANNEL = "entry-alarm";
    /** As long as a request waits on the server (auth/Devices.WAIT). */
    private static final long LONGEST_MS = 10 * 60_000;

    private EntryNotifier() {}

    static void alarm(Context context, Map<String, String> data) {
        String id = data.get("requestId");
        String title = data.get("title");
        String body = data.get("body");
        if (id == null || !id.matches("\\d{1,18}") || title == null || title.isEmpty()) {
            return;
        }
        long left = LONGEST_MS;
        try {
            left = Math.min(LONGEST_MS, Long.parseLong(data.get("until")) - System.currentTimeMillis());
        } catch (RuntimeException ignored) {
            // no end given: as long as a request can wait
        }
        if (left <= 0) {
            return;
        }
        if (Build.VERSION.SDK_INT >= 33
                && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            return;
        }
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        ensureChannel(manager);

        PendingIntent open = PendingIntent.getActivity(context, 20, MainActivity.openIntent(context, "/"),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String text = body == null || body.isEmpty() ? "Touche pour décider" : body;
        Notification notification = new NotificationCompat.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_memochat)
                .setColor(ContextCompat.getColor(context, R.color.amber))
                .setContentTitle("🔐 " + title)
                .setContentText(text)
                .setStyle(new NotificationCompat.BigTextStyle()
                        .bigText(text + "\nTouche pour laisser entrer ou refuser."))
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setAutoCancel(true)
                .setTimeoutAfter(left)
                .setContentIntent(open)
                .setFullScreenIntent(open, true)
                .addAction(0, "Décider", open)
                .build();
        notification.flags |= Notification.FLAG_INSISTENT; // rings on until touched, decided or run out
        manager.notify(TAG, idOf(id), notification);
    }

    /** Decided (here or elsewhere): its alarm stops. */
    static void stop(Context context, String id) {
        if (id == null || !id.matches("\\d{1,18}")) {
            return;
        }
        context.getSystemService(NotificationManager.class).cancel(TAG, idOf(id));
    }

    private static int idOf(String id) {
        return (int) (Long.parseLong(id) % Integer.MAX_VALUE);
    }

    /**
     * « Entrées (alarme) »: the alarm's sound and its stream (not muted by silent mode), a long
     * vibration, shown on the lock screen, and through Do Not Disturb if Android lets it.
     */
    static void ensureChannel(NotificationManager manager) {
        if (manager.getNotificationChannel(CHANNEL) != null) {
            return;
        }
        NotificationChannel channel = new NotificationChannel(CHANNEL, "Entrées (alarme)", NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("Quelqu'un attend ton accord pour entrer : sonne comme un réveil, même en silencieux");
        AudioAttributes alarm = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
        Uri sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        if (sound == null) {
            sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        }
        channel.setSound(sound, alarm);
        channel.enableVibration(true);
        channel.setVibrationPattern(new long[] {0, 1000, 500, 1000, 500, 1000});
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        channel.setBypassDnd(true);
        manager.createNotificationChannel(channel);
    }
}
