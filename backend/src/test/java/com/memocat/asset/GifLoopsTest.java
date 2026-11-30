package com.memocat.asset;

import org.junit.jupiter.api.Test;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;

class GifLoopsTest {

    /** A tiny GIF header, its loop block (NETSCAPE2.0, count {@code loops}) and the end. */
    private static byte[] gif(String app, int loops) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        out.writeBytes("GIF89a".getBytes(StandardCharsets.US_ASCII));
        out.writeBytes(new byte[] {1, 0, 1, 0, 0, 0, 0}); // logical screen, no colour table
        out.writeBytes(new byte[] {0x21, (byte) 0xFF, 0x0B});
        out.writeBytes(app.getBytes(StandardCharsets.US_ASCII));
        out.writeBytes(new byte[] {0x03, 0x01, (byte) (loops & 0xFF), (byte) (loops >> 8), 0x00});
        out.write(0x3B);
        return out.toByteArray();
    }

    private static int loops(byte[] gif) {
        int at = 6 + 7 + 3 + 11 + 2;
        return (gif[at] & 0xFF) | (gif[at + 1] & 0xFF) << 8;
    }

    @Test
    void aForeverGifRepeatsOnlyTwice() {
        byte[] forever = gif("NETSCAPE2.0", 0);
        byte[] served = GifLoops.limit(forever, 2);
        assertThat(loops(served)).isEqualTo(2);
        assertThat(loops(forever)).isZero(); // the stored file is untouched
    }

    @Test
    void theOtherNameAndLongLoopsAreCappedToo() {
        assertThat(loops(GifLoops.limit(gif("ANIMEXTS1.0", 0), 2))).isEqualTo(2);
        assertThat(loops(GifLoops.limit(gif("NETSCAPE2.0", 1000), 2))).isEqualTo(2);
    }

    @Test
    void shortLoopsAndOtherFilesStayAsTheyAre() {
        byte[] once = gif("NETSCAPE2.0", 1);
        assertThat(GifLoops.limit(once, 2)).isSameAs(once);
        byte[] noBlock = "GIF89a\u0001\u0000\u0001\u0000\u0000\u0000\u0000;".getBytes(StandardCharsets.ISO_8859_1);
        assertThat(GifLoops.limit(noBlock, 2)).isSameAs(noBlock);
        byte[] png = {(byte) 0x89, 'P', 'N', 'G'};
        assertThat(GifLoops.limit(png, 2)).isSameAs(png);
    }
}
