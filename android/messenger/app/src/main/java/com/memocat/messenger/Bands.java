package com.memocat.messenger;

import android.app.KeyguardManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;

/**
 * WuOS's bands (docs/bandes-wuos.md, contract v1): MemoChat tells WuOS, our launcher, about a call
 * or a message, and WuOS shows it in its own band (its paws, its colours) instead of Android's.
 * WuOS answers « shown » (ack) within {@link #ACK_MS}; without it, MemoChat shows Android's own as
 * before: nothing is ever missed. Only to the real WuOS (its signing certificate), never while the
 * screen is locked (a launcher cannot draw there), never to an older WuOS (no receiver for it).
 * The ack is also how WuOS knows the band comes from MemoChat (the PendingIntent's creator).
 */
final class Bands {

    static final String ACTION = "app.wuos.action.BAND";
    static final String ACK = "com.memocat.messenger.BAND_ACK";
    static final long ACK_MS = 1500;
    private static final int VERSION = 1;

    private static final Map<String, Runnable> waiting = new ConcurrentHashMap<>();
    private static final AtomicLong next = new AtomicLong();
    private static final Handler main = new Handler(Looper.getMainLooper());

    private Bands() {}

    /** WuOS can show a band now (the real one, a version that has bands, the screen unlocked). */
    static boolean available(Context context) {
        KeyguardManager keyguard = context.getSystemService(KeyguardManager.class);
        return (keyguard == null || !keyguard.isKeyguardLocked()) && listening(context);
    }

    /** The real WuOS is there with a receiver for bands. */
    private static boolean listening(Context context) {
        PackageManager pm = context.getPackageManager();
        return signedByWuos(pm) && !pm.queryBroadcastReceivers(new Intent(ACTION).setPackage(WuosPlugin.WUOS), 0).isEmpty();
    }

    /** A band (§2): what it is, which one (a new one with the same id replaces it), who, the line. */
    static Intent band(String kind, String id, String title, String text) {
        return new Intent(ACTION)
                .putExtra("version", VERSION)
                .putExtra("kind", kind)
                .putExtra("id", id)
                .putExtra("app", "memochat")
                .putExtra("at", System.currentTimeMillis())
                .putExtra("title", title)
                .putExtra("text", text);
    }

    /**
     * Shows it in WuOS, then runs {@code shown} or, without WuOS's answer within ACK_MS,
     * {@code notShown} (either may be null). Off the main thread it waits right here: the caller
     * (Firebase's) may end the process once it returns. On the main thread, never blocked: later.
     */
    static void show(Context context, Intent band, Runnable shown, Runnable notShown) {
        boolean onMain = Looper.myLooper() == Looper.getMainLooper();
        if (!onMain) {
            CountDownLatch answered = new CountDownLatch(1);
            String nonce = send(context, band, answered::countDown);
            boolean ok = false;
            if (nonce != null) {
                try {
                    ok = answered.await(ACK_MS, TimeUnit.MILLISECONDS);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
                waiting.remove(nonce);
            }
            run(ok ? shown : notShown);
            return;
        }
        AtomicBoolean done = new AtomicBoolean();
        String nonce = send(context, band, () -> {
            if (done.compareAndSet(false, true)) main.post(() -> run(shown));
        });
        if (nonce == null) {
            run(notShown);
            return;
        }
        main.postDelayed(() -> {
            waiting.remove(nonce);
            if (done.compareAndSet(false, true)) run(notShown);
        }, ACK_MS);
    }

    /** Takes a band away (answered, over, read); also while locked, so none is left behind. */
    static void dismiss(Context context, String id) {
        if (id == null || !listening(context)) return;
        Intent band = new Intent(ACTION)
                .putExtra("version", VERSION)
                .putExtra("kind", "dismiss")
                .putExtra("id", id)
                .putExtra("app", "memochat")
                .putExtra("at", System.currentTimeMillis());
        try {
            context.sendBroadcast(band.setPackage(WuosPlugin.WUOS).addFlags(Intent.FLAG_RECEIVER_FOREGROUND));
        } catch (RuntimeException ignored) {
            // WuOS gone meanwhile: nothing to take away
        }
    }

    /** WuOS said this band is on screen (BandAckReceiver). */
    static void acked(String nonce) {
        Runnable answered = nonce == null ? null : waiting.remove(nonce);
        if (answered != null) answered.run();
    }

    /** @return the band's nonce, null when it could not be sent */
    private static String send(Context context, Intent band, Runnable answered) {
        String nonce = next.incrementAndGet() + "-" + System.nanoTime();
        Intent ack = new Intent(context, BandAckReceiver.class)
                .setAction(ACK)
                .setData(Uri.parse("memochat-band://ack/" + nonce)); // one PendingIntent per band
        PendingIntent ackIntent = PendingIntent.getBroadcast(context, 0, ack, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_ONE_SHOT);
        waiting.put(nonce, answered);
        try {
            context.sendBroadcast(band.setPackage(WuosPlugin.WUOS).addFlags(Intent.FLAG_RECEIVER_FOREGROUND).putExtra("ack", ackIntent));
            return nonce;
        } catch (RuntimeException e) {
            waiting.remove(nonce);
            return null;
        }
    }

    private static void run(Runnable action) {
        if (action != null) action.run();
    }

    /** app.wuos is signed with WuOS's own key (WuosPlugin.WUOS_CERT), as for its vault. */
    private static boolean signedByWuos(PackageManager pm) {
        byte[] cert = hex(WuosPlugin.WUOS_CERT);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                return pm.hasSigningCertificate(WuosPlugin.WUOS, cert, PackageManager.CERT_INPUT_SHA256);
            }
            @SuppressWarnings("deprecation")
            PackageInfo info = pm.getPackageInfo(WuosPlugin.WUOS, PackageManager.GET_SIGNATURES);
            @SuppressWarnings("deprecation")
            Signature[] signatures = info.signatures;
            if (signatures == null || signatures.length == 0) return false;
            MessageDigest sha256 = MessageDigest.getInstance("SHA-256");
            for (Signature signature : signatures) {
                if (!MessageDigest.isEqual(cert, sha256.digest(signature.toByteArray()))) return false;
            }
            return true;
        } catch (PackageManager.NameNotFoundException | NoSuchAlgorithmException e) {
            return false;
        }
    }

    private static byte[] hex(String s) {
        byte[] out = new byte[s.length() / 2];
        for (int i = 0; i < out.length; i++) {
            out[i] = (byte) Integer.parseInt(s.substring(2 * i, 2 * i + 2), 16);
        }
        return out;
    }
}
