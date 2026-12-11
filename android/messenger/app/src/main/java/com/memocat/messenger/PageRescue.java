package com.memocat.messenger;

import android.app.Activity;
import android.os.SystemClock;
import android.util.Log;
import android.view.ViewGroup;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import com.getcapacitor.WebViewListener;

/**
 * When the page dies (Android took its memory back, or it crashed), the screen starts again in the
 * app instead of Android closing the whole app, Capacitor's default (the abrupt restarts). The dead
 * web view is taken out and destroyed, as Android asks: Capacitor builds a new one with the screen.
 * Gone again within {@link #AGAIN_WITHIN_MS}: left to Android, as before (never a restart loop).
 */
final class PageRescue extends WebViewListener {

    private static final String TAG = "PageRescue";
    private static final long AGAIN_WITHIN_MS = 60_000;
    private static long lastGoneAt; // (kept across the screen started again: same process)

    private final Activity activity;

    PageRescue(Activity activity) {
        this.activity = activity;
    }

    @Override
    public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
        long now = SystemClock.elapsedRealtime();
        boolean again = lastGoneAt != 0 && now - lastGoneAt < AGAIN_WITHIN_MS;
        lastGoneAt = now;
        if (again || activity.isFinishing()) {
            Log.w(TAG, "page gone again (crash: " + detail.didCrash() + "): left to Android");
            return false;
        }
        Log.w(TAG, "page gone (crash: " + detail.didCrash() + "): screen started again");
        ViewGroup parent = (ViewGroup) view.getParent();
        if (parent != null) parent.removeView(view);
        view.destroy();
        activity.recreate();
        return true;
    }
}
