package com.memocat.chat;

import com.memocat.chat.dto.MediaItemDto;
import com.memocat.couple.CoupleClock;
import com.memocat.domain.Asset;
import com.memocat.domain.Message;
import com.memocat.domain.User;
import com.memocat.repository.AssetRepository;
import com.memocat.repository.MessageExtraAttachmentRepository;
import com.memocat.repository.MessageRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ForbiddenException;
import com.memocat.web.ResourceNotFoundException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.LongStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ChatMediaServiceTest {

    @Mock private ChatMediaQueries queries;
    @Mock private UserRepository userRepository;
    @Mock private MessageRepository messageRepository;
    @Mock private AssetRepository assetRepository;
    @Mock private MessageExtraAttachmentRepository extraRepository;
    @Mock private MessageService messageService;

    private ChatMediaService media;
    private User lou;
    private User anya;

    @BeforeEach
    void setUp() {
        media = new ChatMediaService(queries, userRepository, messageRepository, assetRepository, extraRepository,
                messageService, new CoupleClock("Europe/Paris"));
        lou = user(1, "lou");
        anya = user(2, "anya");
    }

    @Test
    void deletingMyPhotoRemovesItFromTheMessageAndErasesIt() {
        Asset photo = asset(10, "image/jpeg", lou);
        Message message = message(100, lou, photo);
        givenMe(lou);
        when(queries.holdings(List.of(10L))).thenReturn(List.of(new ChatMediaQueries.Holding(10, 100, 1, "image/jpeg")));
        when(messageRepository.findById(100L)).thenReturn(Optional.of(message));
        when(assetRepository.findById(10L)).thenReturn(Optional.of(photo));
        when(queries.usedAnywhere(10)).thenReturn(false);

        media.delete("lou", List.of(10L));

        assertThat(message.getAttachment()).isNull();
        assertThat(message.getRemovedMedia()).isEqualTo("photo");
        verify(assetRepository).deleteById(10L);
        verify(extraRepository, never()).deleteByMessageIdAndAssetId(any(), any());
        verify(messageService).view(100L); // shown again live on both screens
    }

    @Test
    void anExtraFileIsUnlinkedAndTheFirstOneStays() {
        Asset first = asset(10, "image/jpeg", lou);
        Asset video = asset(11, "video/mp4", lou);
        Message message = message(100, lou, first);
        givenMe(lou);
        when(queries.holdings(List.of(11L))).thenReturn(List.of(new ChatMediaQueries.Holding(11, 100, 1, "video/mp4")));
        when(messageRepository.findById(100L)).thenReturn(Optional.of(message));
        when(assetRepository.findById(11L)).thenReturn(Optional.of(video));
        when(queries.usedAnywhere(11)).thenReturn(false);

        media.delete("lou", List.of(11L));

        verify(extraRepository).deleteByMessageIdAndAssetId(100L, 11L);
        assertThat(message.getAttachment()).isSameAs(first);
        assertThat(message.getRemovedMedia()).isEqualTo("video");
    }

    @Test
    void aFileUsedElsewhereLeavesTheMessageButIsKept() {
        Asset photo = asset(10, "image/png", lou);
        Message message = message(100, lou, photo);
        givenMe(lou);
        when(queries.holdings(List.of(10L))).thenReturn(List.of(new ChatMediaQueries.Holding(10, 100, 1, "image/png")));
        when(messageRepository.findById(100L)).thenReturn(Optional.of(message));
        when(assetRepository.findById(10L)).thenReturn(Optional.of(photo));
        when(queries.usedAnywhere(10)).thenReturn(true); // e.g. also a post's photo

        media.delete("lou", List.of(10L));

        assertThat(message.getAttachment()).isNull();
        verify(assetRepository, never()).deleteById(anyLong());
    }

    @Test
    void onlyOnesOwnFilesCanBeDeletedAllOrNothing() {
        givenMe(lou);
        when(queries.holdings(List.of(10L, 20L))).thenReturn(List.of(
                new ChatMediaQueries.Holding(10, 100, 1, "image/jpeg"),
                new ChatMediaQueries.Holding(20, 200, 2, "image/jpeg"))); // Anya's

        assertThatThrownBy(() -> media.delete("lou", List.of(10L, 20L))).isInstanceOf(ForbiddenException.class);
        verify(messageRepository, never()).findById(any());
        verify(assetRepository, never()).deleteById(anyLong());
    }

    @Test
    void aFileOutsideTheConversationIsRefused() {
        givenMe(lou);
        when(queries.holdings(List.of(10L))).thenReturn(List.of()); // e.g. a post's photo

        assertThatThrownBy(() -> media.delete("lou", List.of(10L))).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> media.checkDownload(List.of(10L))).isInstanceOf(ResourceNotFoundException.class);
        verify(assetRepository, never()).deleteById(anyLong());
    }

    @Test
    void aSelectionHasOneTo200Files() {
        List<Long> tooMany = LongStream.rangeClosed(1, ChatMediaService.MAX_SELECTION + 1).boxed().toList();

        assertThatThrownBy(() -> media.checkDownload(tooMany)).isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> media.checkDownload(List.of())).isInstanceOf(ContentValidationException.class);
    }

    @Test
    void aPageSaysWhetherMoreFollow() {
        givenMe(lou);
        MediaItemDto item = new MediaItemDto(1L, 1L, "image/jpeg", "a.jpg", 10, null, null, Instant.now(), true);
        when(queries.page(eq(ChatMediaQueries.Kind.VISUAL), anyBoolean(), anyInt(), anyInt(), eq(1L)))
                .thenReturn(List.of(item, item, item));

        assertThat(media.page("lou", "visual", "recent", 0, 2).hasMore()).isTrue();
        assertThat(media.page("lou", "visual", "recent", 0, 2).items()).hasSize(2);
        assertThat(media.page("lou", "visual", "recent", 0, 3).hasMore()).isFalse();
    }

    @Test
    void zipEntriesAreNamedAfterWhenTheyWereSentAndNeverClash() {
        assertThat(media.zipName(Instant.parse("2026-05-14T16:32:05Z"), "photo.jpg"))
                .isEqualTo("2026-05-14_183205_photo.jpg"); // Paris time
        assertThat(media.zipName(Instant.parse("2026-05-14T16:32:05Z"), "../../x\\y.jpg"))
                .startsWith("2026-05-14_183205_").doesNotContain("/").doesNotContain("\\"); // stays at the ZIP's root
        Set<String> taken = new HashSet<>();
        assertThat(ChatMediaService.unique(taken, "a.jpg")).isEqualTo("a.jpg");
        assertThat(ChatMediaService.unique(taken, "a.jpg")).isEqualTo("a (2).jpg");
        assertThat(ChatMediaService.unique(taken, "a.jpg")).isEqualTo("a (3).jpg");
    }

    @Test
    void theMarkSaysWhatWasRemoved() {
        assertThat(ChatMediaService.mark("image/webp")).isEqualTo("photo");
        assertThat(ChatMediaService.mark("video/mp4")).isEqualTo("video");
        assertThat(ChatMediaService.mark("audio/webm")).isEqualTo("audio");
        assertThat(ChatMediaService.mark("application/pdf")).isEqualTo("file");
    }

    private void givenMe(User me) {
        when(userRepository.findByUsername(me.getUsername())).thenReturn(Optional.of(me));
    }

    private static User user(long id, String username) {
        User u = new User(username, "h", username);
        ReflectionTestUtils.setField(u, "id", id);
        return u;
    }

    private static Asset asset(long id, String contentType, User uploader) {
        Asset a = new Asset("k" + id, "f" + id, contentType, 1000, uploader);
        ReflectionTestUtils.setField(a, "id", id);
        return a;
    }

    private static Message message(long id, User sender, Asset attachment) {
        Message m = new Message(sender, "", attachment);
        ReflectionTestUtils.setField(m, "id", id);
        return m;
    }
}
