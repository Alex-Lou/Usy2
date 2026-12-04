package com.memocat.messenger;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.Person;
import androidx.core.content.ContextCompat;
import java.util.Map;

/**
 * An incoming call, shown by the app itself (the server sends it as data, see PushNotifier):
 * it rings with the phone's ringtone until answered, declined or over, offers « Répondre » and
 * « Refuser », and fills the screen when the phone is locked. One call at a time.
 */
final class CallNotifier {

    /** Its own tag: « Appel manqué » (tag "call", shown by Android) is never removed with it. */
    static final String TAG = "call-ring";
    static final int ID = 1;
    static final String CHANNEL = "calls";
    /** As long as a call rings on the server (CallService.RING). */
    private static final long RINGS_FOR_MS = 45_000;

    private CallNotifier() {}

    static void ring(Context context, Map<String, String> data) {
        String callId = data.get("callId");
        String caller = data.get("caller");
        String path = data.get("path");
        boolean video = "true".equals(data.get("video"));
        if (callId == null || !callId.matches("\\d+") || caller == null || path == null || !path.startsWith("/messages?call=")) {
            return;
        }
        if (CallBridgePlugin.conversationOnScreen()) {
            Ringer.start(context, data); // the conversation is on screen: it rings there, with the phone's ringtone
            return;
        }
        if (Build.VERSION.SDK_INT >= 33
                && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            return;
        }
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        ensureChannel(context, manager);

        PendingIntent open = PendingIntent.getActivity(context, 1, MainActivity.openIntent(context, path),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        PendingIntent answer = PendingIntent.getActivity(context, 2, MainActivity.openIntent(context, path + "&answer=1"),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Intent declineIntent = new Intent(context, CallActionReceiver.class).setAction(CallActionReceiver.DECLINE).putExtra("callId", callId);
        PendingIntent decline = PendingIntent.getBroadcast(context, 3, declineIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_memochat)
                .setColor(ContextCompat.getColor(context, R.color.amber))
                .setContentTitle(caller)
                .setContentText(video ? "Appel vidéo entrant…" : "Appel vocal entrant…")
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setAutoCancel(false)
                .setTimeoutAfter(RINGS_FOR_MS)
                .setContentIntent(open)
                .setFullScreenIntent(open, true);

        boolean fullScreen = Build.VERSION.SDK_INT < 34 || manager.canUseFullScreenIntent();
        if (fullScreen) {
            // The call's own look (green « Répondre », red « Refuser »): needs the full screen.
            Person person = new Person.Builder().setName(caller).setImportant(true).build();
            builder.setStyle(NotificationCompat.CallStyle.forIncomingCall(person, decline, answer).setIsVideo(video));
        } else {
            builder.addAction(0, "Refuser", decline).addAction(0, "Répondre", answer);
        }
        Notification notification = builder.build();
        notification.flags |= Notification.FLAG_INSISTENT; // the ringtone goes on until it is answered, declined or over
        try {
            manager.notify(TAG, ID, notification);
        } catch (RuntimeException refused) {
            // An Android that refuses the call's look here: the same call with two plain buttons.
            Notification plain = new NotificationCompat.Builder(context, CHANNEL)
                    .setSmallIcon(R.drawable.ic_stat_memochat)
                    .setColor(ContextCompat.getColor(context, R.color.amber))
                    .setContentTitle(caller)
                    .setContentText(video ? "Appel vidéo entrant…" : "Appel vocal entrant…")
                    .setCategory(NotificationCompat.CATEGORY_CALL)
                    .setPriority(NotificationCompat.PRIORITY_MAX)
                    .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                    .setOngoing(true)
                    .setTimeoutAfter(RINGS_FOR_MS)
                    .setContentIntent(open)
                    .addAction(0, "Refuser", decline)
                    .addAction(0, "Répondre", answer)
                    .build();
            plain.flags |= Notification.FLAG_INSISTENT;
            manager.notify(TAG, ID, plain);
        }
    }

    /** The call no longer rings here (answered, declined, over, or shown by the open app). */
    static void stop(Context context) {
        context.getSystemService(NotificationManager.class).cancel(TAG, ID);
    }

    /** « Appels »: the phone's ringtone, as a call (the person can change it in Android's settings). */
    static void ensureChannel(Context context, NotificationManager manager) {
        if (manager.getNotificationChannel(CHANNEL) != null) {
            return;
        }
        NotificationChannel channel = new NotificationChannel(CHANNEL, "Appels", NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("Les appels entrants, avec la sonnerie du téléphone");
        AudioAttributes ringing = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
        Uri ringtone = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        channel.setSound(ringtone, ringing);
        channel.enableVibration(true);
        channel.setVibrationPattern(new long[] {0, 800, 600, 800, 600});
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        manager.createNotificationChannel(channel);
    }
}
