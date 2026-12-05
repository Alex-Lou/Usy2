package com.memocat.messenger;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import java.util.Map;

/**
 * A message notification MemoChat shows itself (the server sends it as data to the versions that
 * say so, see PushNotifier there): in WuOS's band when WuOS shows it (docs/bandes-wuos.md), then
 * only its sound and its place in the shade on Android's side; otherwise as Android showed it
 * before (« Messages et activité »). Same tag as before: a newer one replaces it, the app clears it
 * once read.
 */
final class MessageNotifier {

    /** The channel the app creates (nativePush.ts), where the server's notifications landed. */
    static final String CHANNEL = "memochat";
    /** While WuOS shows the band: the sound, no pop-up. */
    static final String CHANNEL_WUOS = "memochat-wuos";
    private static final int ID = 0; // with the tag, as Android's own were

    private MessageNotifier() {}

    static void show(Context context, Map<String, String> data) {
        if (Build.VERSION.SDK_INT >= 33
                && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            return; // notifications refused: nothing, as before
        }
        String title = nonEmpty(data.get("title"), "MemoChat");
        String body = nonEmpty(data.get("body"), "");
        String url = data.get("url");
        String path = url != null && url.startsWith("/") && !url.startsWith("//") ? url : "/messages";
        String tag = nonEmpty(data.get("tag"), "memochat");
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        ensureChannels(manager);
        PendingIntent open = PendingIntent.getActivity(context, tag.hashCode(), MainActivity.openIntent(context, path),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Runnable inWuos = () -> manager.notify(tag, ID, notification(context, CHANNEL_WUOS, title, body, open, false));
        Runnable asBefore = () -> manager.notify(tag, ID, notification(context, CHANNEL, title, body, open, true));
        if (Bands.available(context)) {
            Intent band = Bands.band("message", tag, title, body).putExtra("open", open);
            Bands.show(context, band, inWuos, asBefore);
        } else {
            asBefore.run();
        }
    }

    private static Notification notification(Context context, String channel, String title, String body, PendingIntent open, boolean popUp) {
        return new NotificationCompat.Builder(context, channel)
                .setSmallIcon(R.drawable.ic_stat_memochat)
                .setColor(ContextCompat.getColor(context, R.color.amber))
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setPriority(popUp ? NotificationCompat.PRIORITY_HIGH : NotificationCompat.PRIORITY_DEFAULT)
                .setAutoCancel(true)
                .setContentIntent(open)
                .build();
    }

    /** « Messages et activité » (as the app makes it) and « Messages (avec WuOS) ». */
    private static void ensureChannels(NotificationManager manager) {
        if (manager.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, "Messages et activité", NotificationManager.IMPORTANCE_HIGH);
            channel.enableVibration(true);
            manager.createNotificationChannel(channel);
        }
        if (manager.getNotificationChannel(CHANNEL_WUOS) == null) {
            NotificationChannel channel = new NotificationChannel(CHANNEL_WUOS, "Messages (avec WuOS)", NotificationManager.IMPORTANCE_DEFAULT);
            channel.setDescription("Quand WuOS montre les messages dans ses bandes : le son, sans bandeau d'Android");
            channel.enableVibration(true);
            manager.createNotificationChannel(channel);
        }
    }

    private static String nonEmpty(String value, String otherwise) {
        return value == null || value.isEmpty() ? otherwise : value;
    }
}
