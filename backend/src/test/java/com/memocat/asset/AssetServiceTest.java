package com.memocat.asset;

import com.memocat.domain.Asset;
import com.memocat.domain.AssetContent;
import com.memocat.domain.User;
import com.memocat.repository.AssetContentRepository;
import com.memocat.repository.AssetRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.ContentValidationException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AssetServiceTest {

    @Mock private AssetRepository assets;
    @Mock private AssetContentRepository contents;
    @Mock private UserRepository users;
    @Mock private AssetBytes bytes;

    private AssetService service;
    private final User lou = new User("lou", "h", "Lou");

    @BeforeEach
    void setUp() {
        service = new AssetService(assets, contents, users, new ImageUploadValidator(), new DocumentUploadValidator(),
                new AudioUploadValidator(), new VideoUploadValidator(), bytes, 1);
        lenient().when(users.findByUsername("lou")).thenReturn(Optional.of(lou));
    }

    private static MockMultipartFile pdf(String name, int size) {
        byte[] b = new byte[size];
        System.arraycopy("%PDF-".getBytes(), 0, b, 0, 5);
        return new MockMultipartFile("file", name, "application/octet-stream", b);
    }

    @Test
    void documentIsStoredWithOurContentTypeAndACleanName() {
        when(assets.totalSizeBytes()).thenReturn(0L);
        when(assets.save(any(Asset.class))).thenAnswer(inv -> inv.getArgument(0));

        var dto = service.uploadDocument("lou", pdf("..\\\\dossier/Billets\u0007 avion.pdf", 100));

        assertThat(dto.contentType()).isEqualTo("application/pdf");
        assertThat(dto.originalFilename()).isEqualTo("Billets avion.pdf");
        verify(contents).save(any(AssetContent.class));
    }

    @Test
    void voiceMessageGetsANeutralNameAndOurContentType() {
        when(assets.totalSizeBytes()).thenReturn(0L);
        when(assets.save(any(Asset.class))).thenAnswer(inv -> inv.getArgument(0));
        byte[] webm = {0x1A, 0x45, (byte) 0xDF, (byte) 0xA3, 0};

        var dto = service.uploadAudio("lou", new MockMultipartFile("file", "<img src=x>.html", "text/html", webm));

        assertThat(dto.contentType()).isEqualTo("audio/webm");
        assertThat(dto.originalFilename()).isEqualTo("vocal.webm");
        verify(contents).save(any(AssetContent.class));
    }

    @Test
    void uploadsStopWhenTheQuotaWouldBeExceeded() {
        when(assets.totalSizeBytes()).thenReturn(1024L * 1024 - 50); // quota = 1 MB

        assertThatThrownBy(() -> service.uploadDocument("lou", pdf("a.pdf", 100)))
                .isInstanceOf(ContentValidationException.class)
                .hasMessage(AssetError.STORAGE_FULL.key());
        verify(assets, never()).save(any());
    }

    @Test
    void anImageRemembersItsSize() throws Exception {
        when(assets.totalSizeBytes()).thenReturn(0L);
        when(assets.save(any(Asset.class))).thenAnswer(inv -> inv.getArgument(0));
        var out = new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(new java.awt.image.BufferedImage(30, 20, java.awt.image.BufferedImage.TYPE_INT_RGB), "png", out);

        var dto = service.upload("lou", new MockMultipartFile("file", "a.png", "image/png", out.toByteArray()), null);

        assertThat(dto.width()).isEqualTo(30);
        assertThat(dto.height()).isEqualTo(20);
    }

    @Test
    void anOldImageGetsItsSizeFilledIn() throws Exception {
        Asset old = new Asset("k.png", "a.png", "image/png", 10, lou);
        var out = new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(new java.awt.image.BufferedImage(8, 12, java.awt.image.BufferedImage.TYPE_INT_RGB), "png", out);
        when(assets.findById(5L)).thenReturn(Optional.of(old));
        when(contents.findById(5L)).thenReturn(Optional.of(new AssetContent(5L, out.toByteArray())));

        service.fillDimensions(5L);

        assertThat(old.getWidth()).isEqualTo(8);
        assertThat(old.getHeight()).isEqualTo(12);
    }

    @Test
    void usageReportsUsedAndQuota() {
        when(assets.totalSizeBytes()).thenReturn(1234L);
        var usage = service.usage();
        assertThat(usage.usedBytes()).isEqualTo(1234L);
        assertThat(usage.quotaBytes()).isEqualTo(1024L * 1024);
    }

    @Test
    void longNamesAreShortenedButKeepTheirExtension() {
        String name = AssetService.safeName("x".repeat(300) + ".docx", "fallback");
        assertThat(name).hasSize(120).endsWith(".docx");
        assertThat(AssetService.safeName("/", "fallback")).isEqualTo("fallback");
    }

    @Test
    void photoEffectsComeFromAClosedList() {
        assertThat(PhotoEffects.validate(null)).isNull();
        assertThat(PhotoEffects.validate("hearts")).isEqualTo("hearts");
        assertThatThrownBy(() -> PhotoEffects.validate("<script>")).isInstanceOf(ContentValidationException.class);
        assertThat(PhotoEffects.validate("fireworks")).isEqualTo("fireworks");
        for (String ok : new String[] {"fall:🌸", "rise:🍕", "fall:❤️", "rise:👍🏽", "fall:👩‍❤️‍👨"}) {
            assertThat(PhotoEffects.validate(ok)).as(ok).isEqualTo(ok);
        }
        for (String bad : new String[] {"fall:", "fall:abc", "fall:🌸x", "sideways:🌸", "fall:<b>", "rise: 🌸",
                "fall:1", "fall:é", "fall:🌸🌸🌸🌸🌸🌸🌸🌸🌸", "fall:🌸;", "hearts:🌸"}) {
            assertThatThrownBy(() -> PhotoEffects.validate(bad)).as(bad).isInstanceOf(ContentValidationException.class);
        }
        assertThatThrownBy(() -> service.upload("lou", new MockMultipartFile("file", "a.png", "image/png",
                new byte[]{(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A}), "explode"))
                .isInstanceOf(ContentValidationException.class);
    }

    @Test
    void aThumbnailNeverHoldsADatabaseConnectionWhileItIsMade() throws NoSuchMethodException {
        java.lang.reflect.Method thumbnail = AssetService.class.getMethod("thumbnail", Long.class);
        org.assertj.core.api.Assertions.assertThat(
                thumbnail.isAnnotationPresent(org.springframework.transaction.annotation.Transactional.class)).isFalse();
    }

    private static byte[] jpeg(int w, int h) throws java.io.IOException {
        java.awt.image.BufferedImage img = new java.awt.image.BufferedImage(w, h, java.awt.image.BufferedImage.TYPE_INT_RGB);
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(img, "jpg", out);
        return out.toByteArray();
    }

    @Test
    void aThumbnailIsMadeOnceThenKept() throws Exception {
        Asset photo = new Asset("k.jpg", "p.jpg", "image/jpeg", 10, lou);
        when(assets.findById(7L)).thenReturn(Optional.of(photo));
        when(assets.existsById(7L)).thenReturn(true);
        when(contents.findById(7L)).thenReturn(Optional.of(new com.memocat.domain.AssetContent(7L, jpeg(1200, 900))));

        AssetService.ServedFile first = service.thumbnail(7L);
        AssetService.ServedFile again = service.thumbnail(7L);

        org.assertj.core.api.Assertions.assertThat(again).isSameAs(first);
        verify(contents, org.mockito.Mockito.times(1)).findById(7L);
    }

    @Test
    void aKeptThumbnailOfAPhotoGoneSinceIsNotServed() throws Exception {
        Asset photo = new Asset("k.jpg", "p.jpg", "image/jpeg", 10, lou);
        when(assets.findById(8L)).thenReturn(Optional.of(photo));
        when(contents.findById(8L)).thenReturn(Optional.of(new com.memocat.domain.AssetContent(8L, jpeg(1200, 900))));
        service.thumbnail(8L);
        when(assets.existsById(8L)).thenReturn(false);

        org.assertj.core.api.Assertions.assertThatThrownBy(() -> service.thumbnail(8L))
                .isInstanceOf(com.memocat.web.ResourceNotFoundException.class);
    }

    private static MockMultipartFile mp4(int size) {
        byte[] b = new byte[size];
        System.arraycopy(new byte[] {0, 0, 0, 0x18, 'f', 't', 'y', 'p', 'i', 's', 'o', 'm'}, 0, b, 0, 12);
        return new MockMultipartFile("file", "plage.mp4", "video/mp4", b);
    }

    @Test
    void aVideoGoesToTheDatabaseAsAStreamNeverWholeInMemory() throws Exception {
        when(assets.totalSizeBytes()).thenReturn(0L);
        when(assets.saveAndFlush(any(Asset.class))).thenAnswer(inv -> {
            Asset a = inv.getArgument(0);
            org.springframework.test.util.ReflectionTestUtils.setField(a, "id", 42L);
            return a;
        });

        var dto = service.uploadVideo("lou", mp4(1000));

        assertThat(dto.contentType()).isEqualTo("video/mp4");
        verify(bytes).insert(org.mockito.ArgumentMatchers.eq(42L), any(java.io.InputStream.class),
                org.mockito.ArgumentMatchers.eq(1000L));
        verify(contents, never()).save(any(AssetContent.class));
    }

    @Test
    void aVideoOverTheQuotaIsRefusedBeforeAnythingIsStored() {
        when(assets.totalSizeBytes()).thenReturn(1024L * 1024 - 10);

        assertThatThrownBy(() -> service.uploadVideo("lou", mp4(1000))).isInstanceOf(ContentValidationException.class);
        verify(assets, never()).saveAndFlush(any(Asset.class));
        verify(bytes, never()).insert(org.mockito.ArgumentMatchers.anyLong(), any(), org.mockito.ArgumentMatchers.anyLong());
    }

    @Test
    void aVideoIsServedAPieceAtATimeAnImageWhole() throws Exception {
        when(assets.findById(9L)).thenReturn(Optional.of(new Asset("k.mp4", "plage.mp4", "video/mp4", 5, lou)));
        when(bytes.length(9L)).thenReturn(Optional.of(5L));
        when(bytes.resource(9L, 5L)).thenReturn(new org.springframework.core.io.ByteArrayResource(new byte[5]));

        AssetService.ServedFile video = service.serve(9L);

        assertThat(video.body().contentLength()).isEqualTo(5L);
        verify(contents, never()).findById(9L);

        when(assets.findById(10L)).thenReturn(Optional.of(new Asset("k.jpg", "p.jpg", "image/jpeg", 3, lou)));
        when(contents.findById(10L)).thenReturn(Optional.of(new AssetContent(10L, new byte[] {1, 2, 3})));

        assertThat(service.serve(10L).body().getContentAsByteArray()).containsExactly(1, 2, 3);
        verify(bytes, never()).length(10L);
    }
}
