package com.memocat.asset;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageReadParam;
import javax.imageio.ImageReader;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.ImageOutputStream;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Iterator;
import java.util.concurrent.Semaphore;

/**
 * Small JPEG copies of the photos, for the media gallery's grid: the photo is decoded
 * at a reduced resolution (subsampling, so a big photo never fills the memory), and at
 * most two at a time. Returns null when it cannot make one (a WebP, an unreadable or a
 * turned photo): the original is served instead.
 */
public final class Thumbnails {

    /** The shorter side of a thumbnail: a third of a phone screen, sharp on a dense one. */
    static final int SIDE = 360;
    private static final Semaphore AT_ONCE = new Semaphore(2);

    private Thumbnails() {
    }

    public static byte[] of(byte[] image) {
        AT_ONCE.acquireUninterruptibly();
        try {
            return make(image);
        } catch (IOException | RuntimeException e) {
            return null;
        } finally {
            AT_ONCE.release();
        }
    }

    private static byte[] make(byte[] image) throws IOException {
        try (ImageInputStream in = ImageIO.createImageInputStream(new ByteArrayInputStream(image))) {
            Iterator<ImageReader> readers = in == null ? null : ImageIO.getImageReaders(in);
            if (readers == null || !readers.hasNext()) {
                return null; // e.g. WebP: no reader here
            }
            ImageReader reader = readers.next();
            try {
                reader.setInput(in, true, true);
                int width = reader.getWidth(0);
                int height = reader.getHeight(0);
                if (turned(image, width, height)) {
                    return null; // its EXIF turns it: the browser does it right with the original
                }
                int step = Math.max(1, Math.min(width, height) / SIDE);
                ImageReadParam param = reader.getDefaultReadParam();
                param.setSourceSubsampling(step, step, 0, 0);
                return jpeg(scaled(reader.read(0, param)));
            } finally {
                reader.dispose();
            }
        }
    }

    /** The displayed size (EXIF orientation applied) is the stored one the other way round. */
    private static boolean turned(byte[] image, int width, int height) {
        ImageDimensions shown = ImageDimensions.read(image);
        return shown != null && width != height && shown.width() == height && shown.height() == width;
    }

    /** Down to {@link #SIDE} on its shorter side, on white (a transparent PNG stays readable). */
    private static BufferedImage scaled(BufferedImage source) {
        double ratio = Math.min(1.0, (double) SIDE / Math.min(source.getWidth(), source.getHeight()));
        int width = Math.max(1, (int) Math.round(source.getWidth() * ratio));
        int height = Math.max(1, (int) Math.round(source.getHeight() * ratio));
        BufferedImage out = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = out.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            g.setColor(Color.WHITE);
            g.fillRect(0, 0, width, height);
            g.drawImage(source, 0, 0, width, height, null);
        } finally {
            g.dispose();
        }
        return out;
    }

    private static byte[] jpeg(BufferedImage image) throws IOException {
        ImageWriter writer = ImageIO.getImageWritersByFormatName("jpeg").next();
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (ImageOutputStream out = ImageIO.createImageOutputStream(bytes)) {
            writer.setOutput(out);
            ImageWriteParam param = writer.getDefaultWriteParam();
            param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
            param.setCompressionQuality(0.8f);
            writer.write(null, new IIOImage(image, null, null), param);
        } finally {
            writer.dispose();
        }
        return bytes.toByteArray();
    }
}
