package com.memocat.chat;

import com.memocat.asset.AssetService;
import com.memocat.web.ResourceNotFoundException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** One file of the conversation, opened in the Android apps through a single-use link. */
@ExtendWith(MockitoExtension.class)
class ChatMediaControllerTest {

    @Mock
    private ChatMediaService media;
    @Mock
    private SimpMessagingTemplate messaging;
    @Mock
    private AssetService assets;

    private final MediaDownloadTokens tokens = new MediaDownloadTokens();
    private ChatMediaController controller;

    @BeforeEach
    void setUp() {
        controller = new ChatMediaController(media, tokens, messaging, assets);
    }

    private String tokenOf(ChatMediaController.DownloadLink link) {
        assertThat(link.url()).startsWith("/api/messages/media/file?token=");
        return link.url().substring(link.url().indexOf('=') + 1);
    }

    @Test
    void theLinkDownloadsTheFileOnceSandboxed() {
        when(media.checkDownload(List.of(7L))).thenReturn(List.of(7L));
        when(assets.serve(7L)).thenReturn(new AssetService.ServedFile(
                "Coucou é".getBytes(StandardCharsets.UTF_8), "text/plain", "liste de courses.txt"));
        String token = tokenOf(controller.fileLink(7L));

        MockHttpServletResponse raw = new MockHttpServletResponse();
        ResponseEntity<byte[]> response = controller.file(token, raw);

        assertThat(response.getBody()).isEqualTo("Coucou é".getBytes(StandardCharsets.UTF_8));
        assertThat(response.getHeaders().getContentType()).hasToString("text/plain");
        assertThat(response.getHeaders().getFirst(HttpHeaders.CONTENT_DISPOSITION))
                .startsWith("attachment;").contains("filename*=UTF-8''liste%20de%20courses.txt");
        assertThat(response.getHeaders().getCacheControl()).isEqualTo("no-store");
        assertThat(raw.getHeader("Content-Security-Policy")).isEqualTo("sandbox");

        assertThatThrownBy(() -> controller.file(token, new MockHttpServletResponse())) // used up
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(e -> assertThat(((ResponseStatusException) e).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND));
    }

    @Test
    void noLinkForAFileOutsideTheConversation() {
        when(media.checkDownload(List.of(9L))).thenThrow(new ResourceNotFoundException("Fichier introuvable dans la conversation"));

        assertThatThrownBy(() -> controller.fileLink(9L)).isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void aZipTokenOrAnUnknownOneServesNothing() {
        String zipToken = tokens.issue(List.of(1L, 2L));

        assertThatThrownBy(() -> controller.file(zipToken, new MockHttpServletResponse())).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> controller.file("nope", new MockHttpServletResponse())).isInstanceOf(ResponseStatusException.class);
        verify(assets, never()).serve(anyLong());
    }
}
