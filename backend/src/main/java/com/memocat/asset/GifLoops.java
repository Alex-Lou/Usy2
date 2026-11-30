package com.memocat.asset;

import java.nio.charset.StandardCharsets;

/**
 * A GIF that loops forever is tiring in a conversation: as served, it repeats a
 * few times then rests on its last frame. Its "loop" setting lives in an
 * application extension block (NETSCAPE2.0, or its twin ANIMEXTS1.0): 0 means
 * forever, n means n more times after the first. Only a copy is changed; the
 * stored file stays as it was sent.
 */
final class GifLoops {

    /** Repeats after the first play: 2, so it plays about three times. */
    static final int REPEATS = 2;

    private static final byte[] NETSCAPE = "NETSCAPE2.0".getBytes(StandardCharsets.US_ASCII);
    private static final byte[] ANIMEXTS = "ANIMEXTS1.0".getBytes(StandardCharsets.US_ASCII);

    private GifLoops() {
    }

    /** The same GIF, looping at most {@code repeats} more times (unchanged when it already stops sooner). */
    static byte[] limit(byte[] gif, int repeats) {
        int at = loopBlock(gif);
        if (at < 0) {
            return gif; // no loop block: it plays once already
        }
        int count = (gif[at] & 0xFF) | (gif[at + 1] & 0xFF) << 8;
        if (count != 0 && count <= repeats) {
            return gif;
        }
        byte[] copy = gif.clone();
        copy[at] = (byte) (repeats & 0xFF);
        copy[at + 1] = (byte) (repeats >> 8 & 0xFF);
        return copy;
    }

    /**
     * Where the 2-byte loop count sits: after 0x21 0xFF 0x0B, the 11-byte
     * application name, then a 3-byte sub-block starting with 0x01. -1 if none.
     */
    private static int loopBlock(byte[] gif) {
        if (gif.length < 6 || gif[0] != 'G' || gif[1] != 'I' || gif[2] != 'F') {
            return -1;
        }
        for (int i = 6; i + 18 < gif.length; i++) {
            if ((gif[i] & 0xFF) == 0x21 && (gif[i + 1] & 0xFF) == 0xFF && gif[i + 2] == 0x0B
                    && (matches(gif, i + 3, NETSCAPE) || matches(gif, i + 3, ANIMEXTS))
                    && gif[i + 14] == 0x03 && gif[i + 15] == 0x01) {
                return i + 16;
            }
        }
        return -1;
    }

    private static boolean matches(byte[] data, int offset, byte[] name) {
        for (int k = 0; k < name.length; k++) {
            if (data[offset + k] != name[k]) {
                return false;
            }
        }
        return true;
    }
}
