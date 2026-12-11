package com.memocat.asset;

import com.memocat.chat.MediaDownloadTokens;
import com.memocat.web.CommonError;
import com.memocat.web.ResourceNotFoundException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockHttpServletResponse;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** « Enregistrer » a photo in the Android apps, through a single-use link. */
@ExtendWith(MockitoExtension.class)
class AssetControllerTest {

    @Mock
    private AssetService assets;

    private final MediaDownloadTokens tokens = new MediaDownloadTokens();
    private AssetController controller;

    @BeforeEach
    void setUp() {
        controller = new AssetController(assets, tokens);
    }

    @Test
    void theLinkDownloadsThePhotoOnceSandboxed() throws Exception {
        byte[] jpeg = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF};
        when(assets.serve(5L)).thenReturn(new AssetService.ServedFile(jpeg, "image/jpeg", "plage.jpg"));
        String url = controller.downloadLink(5L).url();
        assertThat(url).startsWith("/api/assets/download?token=");
        String token = url.substring(url.indexOf('=') + 1);

        MockHttpServletResponse raw = new MockHttpServletResponse();
        controller.download(token, raw);

        assertThat(raw.getContentAsByteArray()).isEqualTo(jpeg);
        assertThat(raw.getContentType()).startsWith("image/jpeg");
        assertThat(raw.getHeader(HttpHeaders.CONTENT_DISPOSITION))
                .startsWith("attachment;").contains("plage.jpg");
        assertThat(raw.getHeader(HttpHeaders.CACHE_CONTROL)).isEqualTo("no-store");
        assertThat(raw.getContentLengthLong()).isEqualTo(jpeg.length);
        // one whole download: no pieces asked again with a link already used up
        assertThat(raw.getHeader("Accept-Ranges")).isNull();
        assertThat(raw.getHeader("Content-Security-Policy")).isEqualTo("sandbox");

        assertThatThrownBy(() -> controller.download(token, new MockHttpServletResponse())) // used up
                .isInstanceOfSatisfying(ResourceNotFoundException.class, e -> {
                    assertThat(e.status()).isEqualTo(HttpStatus.NOT_FOUND);
                    assertThat(e.code()).isEqualTo(CommonError.LINK_EXPIRED);
                });
    }

    @Test
    void noLinkForAMissingFile() {
        doThrow(new ResourceNotFoundException(AssetError.NOT_FOUND)).when(assets).checkExists(9L);

        assertThatThrownBy(() -> controller.downloadLink(9L)).isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void aZipTokenOrAnUnknownOneServesNothing() {
        String zipToken = tokens.issue(List.of(1L, 2L));

        assertThatThrownBy(() -> controller.download(zipToken, new MockHttpServletResponse())).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> controller.download("nope", new MockHttpServletResponse())).isInstanceOf(ResourceNotFoundException.class);
        verify(assets, never()).serve(anyLong());
    }
}
