package com.memocat.asset;

import org.junit.jupiter.api.Test;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import static org.assertj.core.api.Assertions.assertThat;

/** What a photo or a document must not carry: where it was taken, macros, hidden programs, code. */
class ContentThreatsTest {

    /** A real little JPEG with an EXIF block (orientation + GPS) and an XMP block put in after its start. */
    private static byte[] photoWithGps() throws Exception {
        BufferedImage img = new BufferedImage(8, 8, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream plain = new ByteArrayOutputStream();
        ImageIO.write(img, "jpg", plain);
        byte[] jpeg = plain.toByteArray();

        // TIFF, little-endian: IFD0 with Orientation (=6) and the GPS IFD pointer; the GPS IFD with
        // GPSLatitudeRef "N" (inline) and GPSLatitude (3 rationals, at an offset).
        ByteArrayOutputStream tiff = new ByteArrayOutputStream();
        int[] t = {
            'I', 'I', 42, 0, 8, 0, 0, 0,             // header, IFD0 at 8
            2, 0,                                     // IFD0: 2 entries
            0x12, 0x01, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0, // 0x0112 Orientation, SHORT, 1, = 6
            0x25, 0x88, 4, 0, 1, 0, 0, 0, 38, 0, 0, 0, // 0x8825 GPS IFD, LONG, 1, at 38
            0, 0, 0, 0,                               // no next IFD
            2, 0,                                     // GPS IFD (at 38): 2 entries
            1, 0, 2, 0, 2, 0, 0, 0, 'N', 0, 0, 0,     // GPSLatitudeRef, ASCII, 2, "N"
            2, 0, 5, 0, 3, 0, 0, 0, 68, 0, 0, 0,      // GPSLatitude, RATIONAL, 3, at 68
            0, 0, 0, 0,
            28, 0, 0, 0, 1, 0, 0, 0, 9, 0, 0, 0, 1, 0, 0, 0, 42, 0, 0, 0, 1, 0, 0, 0 // 28° 9' 42" (Canaries)
        };
        for (int b : t) {
            tiff.write(b);
        }
        byte[] exif = concat("Exif\0\0".getBytes(StandardCharsets.ISO_8859_1), tiff.toByteArray());
        byte[] xmp = ("http://ns.adobe.com/xap/1.0/\0<x:xmpmeta><exif:GPSLatitude>28,9.7N</exif:GPSLatitude></x:xmpmeta>")
                .getBytes(StandardCharsets.ISO_8859_1);
        return concat(new byte[] {jpeg[0], jpeg[1]}, segment(0xE1, exif), segment(0xE1, xmp),
                java.util.Arrays.copyOfRange(jpeg, 2, jpeg.length));
    }

    private static byte[] segment(int marker, byte[] body) {
        int length = body.length + 2;
        return concat(new byte[] {(byte) 0xFF, (byte) marker, (byte) (length >> 8), (byte) length}, body);
    }

    private static byte[] concat(byte[]... parts) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        for (byte[] p : parts) {
            out.write(p, 0, p.length);
        }
        return out.toByteArray();
    }

    @Test
    void aPhotoKeepsItsPictureAndOrientationLosesWhereItWasTaken() throws Exception {
        byte[] before = photoWithGps();
        assertThat(DocumentThreats.indexOf(before, new byte[] {28, 0, 0, 0, 1, 0, 0, 0, 9})).isPositive();

        byte[] after = ExifGps.scrub(before);

        assertThat(DocumentThreats.indexOf(after, new byte[] {28, 0, 0, 0, 1, 0, 0, 0, 9})).as("latitude gone").isNegative();
        assertThat(new String(after, StandardCharsets.ISO_8859_1)).doesNotContain("GPSLatitude").doesNotContain("xmpmeta");
        assertThat(DocumentThreats.indexOf(after, new byte[] {0x12, 0x01, 3, 0, 1, 0, 0, 0, 6})).as("orientation kept").isPositive();
        assertThat(ImageIO.read(new ByteArrayInputStream(after)).getWidth()).as("still a picture").isEqualTo(8);
        assertThat(after.length).isEqualTo(before.length - 4 - "http://ns.adobe.com/xap/1.0/\0<x:xmpmeta><exif:GPSLatitude>28,9.7N</exif:GPSLatitude></x:xmpmeta>".length());
    }

    @Test
    void anythingElseLeftAsItCame() {
        byte[] png = {(byte) 0x89, 'P', 'N', 'G', 13, 10, 26, 10};
        assertThat(ExifGps.scrub(png)).isSameAs(png);
        byte[] broken = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE1, 0x7F, 0x7F};
        assertThat(ExifGps.scrub(broken)).isSameAs(broken);
        assertThat(ExifGps.scrub(null)).isNull();
    }

    private static byte[] zip(String... names) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipOutputStream z = new ZipOutputStream(out)) {
            for (String name : names) {
                z.putNextEntry(new ZipEntry(name));
                z.write("x".getBytes(StandardCharsets.UTF_8));
                z.closeEntry();
            }
        }
        return out.toByteArray();
    }

    @Test
    void officeMacrosAndHiddenProgramsAreRefused() throws Exception {
        assertThat(DocumentThreats.find("ZIP", zip("[Content_Types].xml", "word/document.xml", "word/media/image1.png"))).isNull();
        assertThat(DocumentThreats.find("ZIP", zip("[Content_Types].xml", "word/vbaProject.bin"))).isEqualTo(DocumentThreats.MACROS);
        assertThat(DocumentThreats.find("ZIP", zip("mimetype", "Basic/Standard/Module1.xml"))).isEqualTo(DocumentThreats.MACROS);
        assertThat(DocumentThreats.find("ZIP", zip("word/embeddings/oleObject1.bin"))).isEqualTo(DocumentThreats.MACROS);
        assertThat(DocumentThreats.find("ZIP", zip("word/document.xml", "word/media/invoice.exe"))).isEqualTo(DocumentThreats.MACROS);
        assertThat(DocumentThreats.find("ZIP", zip("ppt/slides/slide1.xml", "ppt/activeX/activeX1.xml"))).isEqualTo(DocumentThreats.MACROS);

        byte[] oldWordWithMacros = concat(new byte[] {(byte) 0xD0, (byte) 0xCF, 0x11, (byte) 0xE0}, new byte[100],
                "_VBA_PROJECT".getBytes(StandardCharsets.UTF_16LE), new byte[20]);
        assertThat(DocumentThreats.find("OLE", oldWordWithMacros)).isEqualTo(DocumentThreats.MACROS);
        assertThat(DocumentThreats.find("OLE", concat(new byte[] {(byte) 0xD0, (byte) 0xCF, 0x11, (byte) 0xE0}, new byte[300]))).isNull();
    }

    @Test
    void aPdfThatRunsCodeOrHidesFilesIsRefused() {
        String plain = "%PDF-1.7\n1 0 obj << /Type /Catalog /Pages 2 0 R /OpenAction 3 0 R >> endobj\n";
        assertThat(DocumentThreats.find("PDF", plain.getBytes(StandardCharsets.ISO_8859_1))).isNull();
        for (String active : new String[] {"<< /S /JavaScript /JS (app.alert(1)) >>", "<< /JS 5 0 R >>",
                "<< /S /Launch /F (cmd.exe) >>", "<< /EmbeddedFiles 9 0 R >>", "<< /Type /RichMedia >>"}) {
            assertThat(DocumentThreats.find("PDF", (plain + active).getBytes(StandardCharsets.ISO_8859_1))).as(active)
                    .isEqualTo(DocumentThreats.PDF_CODE);
        }
        assertThat(DocumentThreats.find("PDF", (plain + "<< /JSFoo 1 >>").getBytes(StandardCharsets.ISO_8859_1)))
                .as("a longer name is not it").isNull();
        assertThat(DocumentThreats.find("TEXT", "hello".getBytes(StandardCharsets.UTF_8))).isNull();
    }
}
