package com.memocat.asset;

import org.junit.jupiter.api.Test;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;

import static org.assertj.core.api.Assertions.assertThat;

class ThumbnailsTest {

    @Test
    void aBigPhotoBecomesASmallJpeg() throws IOException {
        byte[] big = image(2400, 1200, "png");

        byte[] small = Thumbnails.of(big);

        assertThat(small).isNotNull();
        assertThat(small[0] & 0xFF).isEqualTo(0xFF); // JPEG
        assertThat(small[1] & 0xFF).isEqualTo(0xD8);
        BufferedImage read = ImageIO.read(new ByteArrayInputStream(small));
        assertThat(read.getHeight()).isEqualTo(Thumbnails.SIDE); // the shorter side
        assertThat(read.getWidth()).isEqualTo(2 * Thumbnails.SIDE);
        assertThat(small.length).isLessThan(big.length);
    }

    @Test
    void aSmallPhotoKeepsItsSize() throws IOException {
        BufferedImage read = ImageIO.read(new ByteArrayInputStream(Thumbnails.of(image(120, 80, "jpeg"))));

        assertThat(read.getWidth()).isEqualTo(120);
        assertThat(read.getHeight()).isEqualTo(80);
    }

    @Test
    void anUnreadableFileGivesNoThumbnail() {
        assertThat(Thumbnails.of(new byte[] {'R', 'I', 'F', 'F', 0, 0, 0, 0, 'W', 'E', 'B', 'P'})).isNull();
        assertThat(Thumbnails.of(new byte[0])).isNull();
    }

    private static byte[] image(int width, int height, String format) throws IOException {
        BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        image.setRGB(0, 0, 0xFF0000);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(image, format, out);
        return out.toByteArray();
    }
}
