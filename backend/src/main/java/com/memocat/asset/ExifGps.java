package com.memocat.asset;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

/**
 * Where a photo was taken stays with us: in a JPEG, the GPS fields of its EXIF are blanked (zeros)
 * and its XMP blocks (which may repeat them) dropped; everything else (the picture, its
 * orientation) is kept byte for byte. The phone usually re-encodes photos first, which drops all
 * this already; a small photo is sent as it is: this is for those. Anything not understood is left
 * as it came.
 */
final class ExifGps {

    private static final int GPS_IFD_TAG = 0x8825;

    private ExifGps() {
    }

    static byte[] scrub(byte[] jpeg) {
        if (jpeg == null || jpeg.length < 4 || (jpeg[0] & 0xFF) != 0xFF || (jpeg[1] & 0xFF) != 0xD8) {
            return jpeg;
        }
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream(jpeg.length);
            out.write(jpeg, 0, 2);
            int i = 2;
            while (i + 4 <= jpeg.length) {
                if ((jpeg[i] & 0xFF) != 0xFF) {
                    return jpeg;
                }
                int marker = jpeg[i + 1] & 0xFF;
                if (marker == 0xFF) { // fill byte
                    out.write(0xFF);
                    i++;
                    continue;
                }
                if (marker == 0xDA || marker == 0xD9) { // start of scan / end: the rest as it is
                    out.write(jpeg, i, jpeg.length - i);
                    return out.toByteArray();
                }
                if ((marker >= 0xD0 && marker <= 0xD7) || marker == 0x01) {
                    out.write(jpeg, i, 2);
                    i += 2;
                    continue;
                }
                int length = ((jpeg[i + 2] & 0xFF) << 8) | (jpeg[i + 3] & 0xFF);
                if (length < 2 || i + 2 + length > jpeg.length) {
                    return jpeg;
                }
                byte[] segment = Arrays.copyOfRange(jpeg, i, i + 2 + length);
                if (marker == 0xE1) {
                    if (startsWith(segment, 4, "http://ns.adobe.com/xap/1.0/")
                            || startsWith(segment, 4, "http://ns.adobe.com/xmp/extension/")) {
                        i += 2 + length; // XMP: dropped
                        continue;
                    }
                    if (startsWith(segment, 4, "Exif\0\0")) {
                        blankGps(segment, 10);
                    }
                }
                out.write(segment, 0, segment.length);
                i += 2 + length;
            }
            return jpeg;
        } catch (RuntimeException e) {
            return jpeg;
        }
    }

    /** In the TIFF block starting at {@code tiff}: the GPS IFD's values set to zero (tags kept). */
    static void blankGps(byte[] s, int tiff) {
        boolean little;
        if (s[tiff] == 'I' && s[tiff + 1] == 'I') {
            little = true;
        } else if (s[tiff] == 'M' && s[tiff + 1] == 'M') {
            little = false;
        } else {
            return;
        }
        long ifd0 = u32(s, tiff + 4, little);
        int entries = u16(s, tiff + (int) ifd0, little);
        for (int e = 0; e < entries; e++) {
            int entry = tiff + (int) ifd0 + 2 + e * 12;
            if (u16(s, entry, little) == GPS_IFD_TAG) {
                long gps = u32(s, entry + 8, little);
                int count = u16(s, tiff + (int) gps, little);
                for (int g = 0; g < count; g++) {
                    int field = tiff + (int) gps + 2 + g * 12;
                    int type = u16(s, field + 2, little);
                    long values = u32(s, field + 4, little);
                    long size = values * typeSize(type);
                    if (size > 4 && size < s.length) {
                        int at = tiff + (int) u32(s, field + 8, little);
                        if (at > 0 && at + size <= s.length) {
                            Arrays.fill(s, at, at + (int) size, (byte) 0);
                        }
                    }
                    Arrays.fill(s, field + 8, field + 12, (byte) 0);
                }
                return;
            }
        }
    }

    private static int typeSize(int type) {
        return switch (type) {
            case 3, 8 -> 2;
            case 4, 9, 11 -> 4;
            case 5, 10, 12 -> 8;
            default -> 1;
        };
    }

    private static int u16(byte[] s, int at, boolean little) {
        int a = s[at] & 0xFF;
        int b = s[at + 1] & 0xFF;
        return little ? a | (b << 8) : (a << 8) | b;
    }

    private static long u32(byte[] s, int at, boolean little) {
        long v = 0;
        for (int k = 0; k < 4; k++) {
            int b = s[at + (little ? 3 - k : k)] & 0xFF;
            v = (v << 8) | b;
        }
        return v;
    }

    private static boolean startsWith(byte[] s, int at, String ascii) {
        byte[] want = ascii.getBytes(StandardCharsets.ISO_8859_1);
        if (s.length < at + want.length) {
            return false;
        }
        for (int k = 0; k < want.length; k++) {
            if (s[at + k] != want[k]) {
                return false;
            }
        }
        return true;
    }
}
