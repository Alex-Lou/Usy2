package com.memocat.messenger;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;

/**
 * WuOS's « shown » for one band (docs/bandes-wuos.md): the ack PendingIntent MemoChat gave it,
 * sent back. Not exported: only that PendingIntent (MemoChat's own) reaches it.
 */
public class BandAckReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        Uri data = intent.getData();
        if (Bands.ACK.equals(intent.getAction()) && data != null) {
            Bands.acked(data.getLastPathSegment());
        }
    }
}
