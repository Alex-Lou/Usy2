package com.memocat.asset;

import com.memocat.web.ContentValidationException;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class VideoUploadValidatorTest {

    private final VideoUploadValidator validator = new VideoUploadValidator();

    private static MockMultipartFile file(String clientType, byte[] bytes) {
        return new MockMultipartFile("file", "clip", clientType, bytes);
    }

    private static byte[] ftyp(String brand) {
        byte[] b = {0, 0, 0, 0x20, 'f', 't', 'y', 'p', 0, 0, 0, 0, 0};
        for (int i = 0; i < 4; i++) {
            b[8 + i] = (byte) brand.charAt(i);
        }
        return b;
    }

    @Test
    void phoneVideosAreRecognisedByTheirContent() {
        assertThat(validator.validate(file("text/plain", ftyp("isom"))).contentType()).isEqualTo("video/mp4");
        assertThat(validator.validate(file("", ftyp("mp42"))).extension()).isEqualTo("mp4");
        assertThat(validator.validate(file("", ftyp("qt  "))).contentType()).isEqualTo("video/quicktime"); // iPhone
        assertThat(validator.validate(file("", ftyp("3gp4"))).contentType()).isEqualTo("video/3gpp");
        assertThat(validator.validate(file("", new byte[] {0x1A, 0x45, (byte) 0xDF, (byte) 0xA3, 1})).contentType())
                .isEqualTo("video/webm");
    }

    @Test
    void otherFilesAudioAndTooHeavyVideosAreRefused() {
        assertThatThrownBy(() -> validator.validate(file("video/mp4", "%PDF-1.7".getBytes())))
                .isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> validator.validate(file("video/mp4", ftyp("M4A "))))
                .isInstanceOf(ContentValidationException.class)
                .hasMessage(AssetError.VIDEO_IS_AUDIO.key());
        byte[] big = new byte[(int) VideoUploadValidator.MAX_SIZE_BYTES + 1];
        System.arraycopy(ftyp("isom"), 0, big, 0, 12);
        assertThatThrownBy(() -> validator.validate(file("video/mp4", big)))
                .isInstanceOf(ContentValidationException.class)
                .hasMessage(AssetError.VIDEO_TOO_LARGE.key());
    }
}
