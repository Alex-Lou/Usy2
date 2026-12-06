package com.memocat.messenger;

import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.util.Log;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.app.Person;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;
import java.util.List;

/**
 * A call going on (or ringing on the other side), as WhatsApp does it: Android is told a call is
 * on, so it keeps the microphone (and camera) working and the app awake when another app is on
 * screen; the call's bar sits in the notifications (with the green chip in the status bar), with
 * « Raccrocher », and a tap brings the call back. The sound goes to the earpiece for a voice call
 * (the screen turns off against the ear), to the loudspeaker for a video call, and to a headset
 * when there is one; « Haut-parleur » switches. Started and updated by the screens (CallBridge),
 * stopped when the call is over (or the app is swiped away: the call ends with it).
 */
public class CallService extends Service {

    private static final String TAG = "MemoChatCall";
    static final String CHANNEL = "call-ongoing";
    static final int ID = 2;

    static final String EXTRA_CALL_ID = "callId";
    static final String EXTRA_PARTNER = "partner";
    static final String EXTRA_PHASE = "phase";
    static final String EXTRA_VIDEO = "video";
    static final String EXTRA_SINCE = "since";

    /** The call this service holds (null: none), for the speaker switch and the notification's hang-up. */
    private static volatile String callId;
    private static volatile boolean speaker;
    private static volatile CallService running;

    private PowerManager.WakeLock cpu;
    private PowerManager.WakeLock proximity;
    private WifiManager.WifiLock wifi;
    private final android.os.Handler main = new android.os.Handler(android.os.Looper.getMainLooper());
    private boolean video;
    private volatile boolean foreground;
    private boolean audioSet;
    private int previousMode = AudioManager.MODE_NORMAL;
    /** The call as shown now, for its band in WuOS (docs/bandes-wuos.md), and that band once shown. */
    private String partner;
    private String phase;
    private long since;
    private String band;

    /**
     * Starts or updates the call's service. phase: outgoing | connecting | active | reconnecting.
     * Started once (from the app in front, as Android requires for the microphone); then only
     * its bar and sound change, even with the app in the background.
     */
    static void update(Context context, String id, String partner, String phase, boolean video, long since) {
        CallService service = running;
        if (service != null && service.foreground) {
            service.main.post(() -> service.apply(id, partner, phase, video, since));
            return;
        }
        Intent intent = new Intent(context, CallService.class)
                .putExtra(EXTRA_CALL_ID, id)
                .putExtra(EXTRA_PARTNER, partner)
                .putExtra(EXTRA_PHASE, phase)
                .putExtra(EXTRA_VIDEO, video)
                .putExtra(EXTRA_SINCE, since);
        try {
            ContextCompat.startForegroundService(context, intent);
        } catch (RuntimeException e) {
            Log.w(TAG, "call service not started: " + e);
        }
    }

    /** The call is over: no more bar, the sound back to normal. */
    static void stop(Context context) {
        callId = null;
        running = null; // a next call starts a new one
        context.stopService(new Intent(context, CallService.class));
    }

    static String currentCall() {
        return callId;
    }

    static boolean speakerOn() {
        return speaker;
    }

    /** The app left the screen during a call: its band in WuOS (if WuOS shows bands). */
    static void showBand() {
        CallService service = running;
        if (service != null) service.main.post(service::band);
    }

    /** The app back on screen: the call is there, no band over it. */
    static void hideBand() {
        CallService service = running;
        if (service != null) service.main.post(service::unband);
    }

    /** « Haut-parleur »: on (loudspeaker) or off (earpiece, or the headset when there is one). */
    static void setSpeaker(boolean on) {
        speaker = on;
        CallService service = running;
        if (service != null) {
            service.route();
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        running = this;
        if (intent == null || intent.getStringExtra(EXTRA_CALL_ID) == null) {
            stopSelf(); // restarted by Android without a call: nothing to hold
            return START_NOT_STICKY;
        }
        String id = intent.getStringExtra(EXTRA_CALL_ID);
        String phase = String.valueOf(intent.getStringExtra(EXTRA_PHASE));
        boolean isVideo = intent.getBooleanExtra(EXTRA_VIDEO, false);
        Notification notification = notification(this, id, intent.getStringExtra(EXTRA_PARTNER), phase, isVideo,
                intent.getLongExtra(EXTRA_SINCE, 0));
        if (foreground) {
            apply(id, intent.getStringExtra(EXTRA_PARTNER), phase, isVideo, intent.getLongExtra(EXTRA_SINCE, 0));
            return START_NOT_STICKY;
        }
        video = isVideo;
        if (!goForeground(notification)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        foreground = true;
        apply(id, intent.getStringExtra(EXTRA_PARTNER), phase, isVideo, intent.getLongExtra(EXTRA_SINCE, 0));
        return START_NOT_STICKY;
    }

    /** The call as it goes now: its bar, awake, and its sound once connecting. */
    private void apply(String id, String partner, String phase, boolean isVideo, long since) {
        if (!id.equals(callId)) {
            speaker = isVideo; // a new call: a video call on the loudspeaker, a voice call at the ear
        }
        callId = id;
        video = isVideo;
        this.partner = partner;
        this.phase = phase;
        this.since = since;
        getSystemService(NotificationManager.class).notify(ID, notification(this, id, partner, phase, isVideo, since));
        band(); // its band follows (only while the app is not on screen)
        holdAwake();
        if ("connecting".equals(phase) || "active".equals(phase) || "reconnecting".equals(phase)) {
            startAudio();
        }
    }

    /** With the microphone (and camera) kept for the call; if Android refuses some, with what it allows. */
    private boolean goForeground(Notification notification) {
        int call = Build.VERSION.SDK_INT >= 30 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_PHONE_CALL : 0;
        int microphone = Build.VERSION.SDK_INT >= 30 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE : 0;
        int camera = Build.VERSION.SDK_INT >= 30 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA : 0;
        int[] tries = video
                ? new int[] {call | microphone | camera, call | microphone, microphone, call}
                : new int[] {call | microphone, microphone, call};
        for (int types : tries) {
            try {
                ServiceCompat.startForeground(this, ID, notification, types);
                return true;
            } catch (RuntimeException e) {
                Log.w(TAG, "foreground refused for types " + types + ": " + e);
            }
        }
        return false;
    }

    /** The call's band in WuOS: who, how it goes, the chrono, « Raccrocher ». Not over the app itself. */
    private void band() {
        String id = callId;
        if (id == null || MainActivity.inFront() || !Bands.available(this)) return;
        band = "call:" + id;
        Intent shown = Bands.band("call-ongoing", band, nameOf(partner), textOf(phase, video))
                .putExtra("video", video)
                .putExtra("since", "active".equals(phase) ? since : 0L)
                .putExtra("open", openCall(this))
                .putExtra("hangUp", hangUp(this, id));
        Bands.show(this, shown, null, null); // Android's own stays in the shade anyway
    }

    private void unband() {
        String shown = band;
        band = null;
        Bands.dismiss(this, shown);
    }

    private static String nameOf(String partner) {
        return partner == null || partner.isEmpty() ? "MemoChat" : partner;
    }

    private static String textOf(String phase, boolean video) {
        return "outgoing".equals(phase) ? "Appel…"
                : "connecting".equals(phase) ? "Connexion…"
                : "reconnecting".equals(phase) ? "Reconnexion…"
                : video ? "Appel vidéo en cours" : "Appel vocal en cours";
    }

    private static PendingIntent openCall(Context context) {
        return PendingIntent.getActivity(context, 4, MainActivity.openIntent(context, "/messages"),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent hangUp(Context context, String id) {
        Intent hangUpIntent = new Intent(context, CallActionReceiver.class)
                .setAction(CallActionReceiver.HANG_UP)
                .putExtra("callId", id);
        return PendingIntent.getBroadcast(context, 5, hangUpIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static Notification notification(Context context, String id, String partner, String phase, boolean video, long since) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        ensureChannel(manager);
        String name = nameOf(partner);
        PendingIntent open = openCall(context);
        PendingIntent hangUp = hangUp(context, id);
        String text = textOf(phase, video);
        Person person = new Person.Builder().setName(name).setImportant(true).build();
        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_memochat)
                .setColor(ContextCompat.getColor(context, R.color.amber))
                .setContentTitle(name)
                .setContentText(text)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setSilent(true)
                .setOnlyAlertOnce(true)
                .setContentIntent(open)
                .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
                .setStyle(NotificationCompat.CallStyle.forOngoingCall(person, hangUp).setIsVideo(video));
        if ("active".equals(phase) && since > 0) {
            builder.setWhen(since).setUsesChronometer(true).setShowWhen(true);
        }
        return builder.build();
    }

    private static void ensureChannel(NotificationManager manager) {
        if (manager.getNotificationChannel(CHANNEL) != null) {
            return;
        }
        NotificationChannel channel = new NotificationChannel(CHANNEL, "Appel en cours", NotificationManager.IMPORTANCE_DEFAULT);
        channel.setDescription("La barre de l'appel en cours, avec « Raccrocher »");
        channel.setSound(null, null);
        channel.enableVibration(false);
        channel.setShowBadge(false);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        manager.createNotificationChannel(channel);
    }

    /** The processor and the Wi-Fi stay awake for the call (the screen may go off). */
    @SuppressLint("WakelockTimeout")
    private void holdAwake() {
        if (cpu == null) {
            PowerManager power = getSystemService(PowerManager.class);
            cpu = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "memochat:call");
            cpu.setReferenceCounted(false);
            cpu.acquire(4 * 60 * 60 * 1000L); // at most 4 h, in case the end is never heard
        }
        if (wifi == null) {
            WifiManager manager = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (manager != null) {
                int mode = Build.VERSION.SDK_INT >= 29 ? WifiManager.WIFI_MODE_FULL_LOW_LATENCY : WifiManager.WIFI_MODE_FULL_HIGH_PERF;
                wifi = manager.createWifiLock(mode, "memochat:call");
                wifi.setReferenceCounted(false);
                wifi.acquire();
            }
        }
    }

    /** The phone in call mode, once: the voice goes where it should. */
    private void startAudio() {
        if (audioSet) {
            route();
            return;
        }
        AudioManager audio = getSystemService(AudioManager.class);
        previousMode = audio.getMode();
        audio.setMode(AudioManager.MODE_IN_COMMUNICATION);
        audioSet = true;
        route();
    }

    /**
     * Where the voice goes: a headset (wired or Bluetooth) when there is one, else the
     * loudspeaker or the earpiece (« Haut-parleur »). At the ear, the screen goes off when the
     * phone is against it.
     */
    void route() {
        if (!audioSet) {
            return;
        }
        AudioManager audio = getSystemService(AudioManager.class);
        boolean atEar = false;
        try {
            if (Build.VERSION.SDK_INT >= 31) {
                List<AudioDeviceInfo> devices = audio.getAvailableCommunicationDevices();
                AudioDeviceInfo chosen = null;
                if (!speaker) {
                    chosen = first(devices, AudioDeviceInfo.TYPE_BLUETOOTH_SCO, AudioDeviceInfo.TYPE_BLE_HEADSET,
                            AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_WIRED_HEADPHONES, AudioDeviceInfo.TYPE_USB_HEADSET);
                }
                if (chosen == null) {
                    chosen = first(devices, speaker ? AudioDeviceInfo.TYPE_BUILTIN_SPEAKER : AudioDeviceInfo.TYPE_BUILTIN_EARPIECE);
                }
                if (chosen != null) {
                    audio.setCommunicationDevice(chosen);
                    atEar = chosen.getType() == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE;
                }
            } else {
                boolean headset = headsetOn(audio);
                setSpeakerphone(audio, speaker);
                atEar = !speaker && !headset;
            }
        } catch (RuntimeException e) {
            Log.w(TAG, "audio route not set: " + e);
        }
        holdProximity(atEar && !video);
    }

    @SuppressWarnings("deprecation")
    private static void setSpeakerphone(AudioManager audio, boolean on) {
        audio.setSpeakerphoneOn(on);
    }

    @SuppressWarnings("deprecation")
    private static boolean headsetOn(AudioManager audio) {
        return audio.isWiredHeadsetOn() || audio.isBluetoothScoOn();
    }

    private static AudioDeviceInfo first(List<AudioDeviceInfo> devices, int... types) {
        for (int type : types) {
            for (AudioDeviceInfo device : devices) {
                if (device.getType() == type) {
                    return device;
                }
            }
        }
        return null;
    }

    @SuppressLint("WakelockTimeout")
    private void holdProximity(boolean on) {
        PowerManager power = getSystemService(PowerManager.class);
        if (on && proximity == null && power.isWakeLockLevelSupported(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK)) {
            proximity = power.newWakeLock(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK, "memochat:ear");
            proximity.setReferenceCounted(false);
            proximity.acquire(4 * 60 * 60 * 1000L);
        } else if (!on && proximity != null) {
            proximity.release(PowerManager.RELEASE_FLAG_WAIT_FOR_NO_PROXIMITY);
            proximity = null;
        }
    }

    /** The app swiped away from the recent apps: its screens (and the call in them) are gone, so is the call. */
    @Override
    public void onTaskRemoved(Intent rootIntent) {
        String id = callId;
        if (id != null) {
            Context app = getApplicationContext();
            new Thread(() -> CallBridgePlugin.endOnServer(app, id)).start();
        }
        stopSelf();
    }

    @Override
    public void onDestroy() {
        unband(); // the call is over: its band too
        running = null;
        callId = null;
        if (audioSet) {
            AudioManager audio = getSystemService(AudioManager.class);
            try {
                if (Build.VERSION.SDK_INT >= 31) {
                    audio.clearCommunicationDevice();
                } else {
                    setSpeakerphone(audio, false);
                }
                audio.setMode(previousMode == AudioManager.MODE_IN_COMMUNICATION ? AudioManager.MODE_NORMAL : previousMode);
            } catch (RuntimeException e) {
                Log.w(TAG, "audio not restored: " + e);
            }
        }
        holdProximity(false);
        if (cpu != null && cpu.isHeld()) cpu.release();
        if (wifi != null && wifi.isHeld()) wifi.release();
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
