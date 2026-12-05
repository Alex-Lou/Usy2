package com.memocat.chat;

import com.memocat.chat.SandboxService.SandboxMessageDto;
import com.memocat.domain.Asset;
import com.memocat.domain.SandboxMessage;
import com.memocat.domain.User;
import com.memocat.repository.AssetRepository;
import com.memocat.repository.SandboxMessageRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ResourceNotFoundException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Pageable;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.stream.LongStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** ✎ The sandbox: the guardian's alone, apart from the conversation, emptied by « Vider ». */
@ExtendWith(MockitoExtension.class)
class SandboxServiceTest {

    @Mock private SandboxMessageRepository messages;
    @Mock private AssetRepository assets;
    @Mock private ChatMediaQueries media;
    @Mock private UserRepository users;
    private SandboxService sandbox;

    private final User lou = user(1, "lou"); // account n°1, the guardian
    private final User sam = user(2, "sam");
    private long nextId = 100;

    private static User user(long id, String username) {
        User u = new User(username, "hash", username);
        ReflectionTestUtils.setField(u, "id", id);
        return u;
    }

    private static Asset asset(long id, String type, User uploader) {
        Asset a = new Asset("k" + id, "a.gif", type, 10, uploader);
        ReflectionTestUtils.setField(a, "id", id);
        return a;
    }

    private SandboxMessage row(long id, Asset gif) {
        SandboxMessage m = new SandboxMessage(1L, false, "x", gif, Instant.now());
        ReflectionTestUtils.setField(m, "id", id);
        return m;
    }

    @BeforeEach
    void setUp() {
        sandbox = new SandboxService(messages, assets, media, new GuardianOnly(users));
        lenient().when(users.findFirstByOrderByIdAsc()).thenReturn(Optional.of(lou));
        lenient().when(messages.save(any())).thenAnswer(i -> {
            SandboxMessage m = i.getArgument(0);
            ReflectionTestUtils.setField(m, "id", nextId++);
            return m;
        });
    }

    @Test
    void forAnyoneElseItDoesNotExist() {
        assertThatThrownBy(() -> sandbox.list("sam")).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> sandbox.send("sam", "coucou", null, true)).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> sandbox.clear("sam")).isInstanceOf(ResourceNotFoundException.class);

        verify(messages, never()).save(any());
        verify(messages, never()).findByOwnerId(anyLong());
        verify(messages, never()).findByOwnerIdOrderByIdDesc(anyLong(), any());
    }

    @Test
    void aMessageStaysHisAndWithEchoComesBackAsReceived() {
        List<SandboxMessageDto> added = sandbox.send("lou", "Coucou (◕ᴗ◕)", null, true);

        assertThat(added).extracting(SandboxMessageDto::echo).containsExactly(false, true);
        assertThat(added).extracting(SandboxMessageDto::content).containsExactly("Coucou (◕ᴗ◕)", "Coucou (◕ᴗ◕)");
        ArgumentCaptor<SandboxMessage> saved = ArgumentCaptor.forClass(SandboxMessage.class);
        verify(messages, times(2)).save(saved.capture());
        assertThat(saved.getAllValues()).allMatch(m -> m.getOwnerId().equals(1L));
    }

    @Test
    void withoutEchoOnlyHisOwn() {
        assertThat(sandbox.send("lou", "seul", null, false)).hasSize(1);
        verify(messages, times(1)).save(any());
    }

    @Test
    void emptyOrTooLongIsRefused() {
        assertThatThrownBy(() -> sandbox.send("lou", "   ", null, true)).isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> sandbox.send("lou", null, null, true)).isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> sandbox.send("lou", "x".repeat(2001), null, false)).isInstanceOf(ContentValidationException.class);
        verify(messages, never()).save(any());
    }

    @Test
    void aGifMustBeAnImageHeUploadedHimself() {
        when(assets.findById(10L)).thenReturn(Optional.of(asset(10, "image/gif", lou)));
        when(assets.findById(11L)).thenReturn(Optional.of(asset(11, "image/gif", sam)));
        when(assets.findById(12L)).thenReturn(Optional.of(asset(12, "application/pdf", lou)));

        assertThat(sandbox.send("lou", "", 10L, false).get(0).attachment().id()).isEqualTo(10L);
        assertThatThrownBy(() -> sandbox.send("lou", "", 11L, false)).isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> sandbox.send("lou", "", 12L, false)).isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> sandbox.send("lou", "", 13L, false)).isInstanceOf(ContentValidationException.class);
        verify(messages, times(1)).save(any());
    }

    @Test
    void emptyingItTakesItsGifsTooUnlessUsedElsewhere() {
        Asset gone = asset(10, "image/gif", lou);
        Asset kept = asset(11, "image/gif", lou);
        List<SandboxMessage> all = List.of(row(1, gone), row(2, kept), row(3, null), row(4, gone));
        when(messages.findByOwnerId(1L)).thenReturn(all);
        when(media.usedAnywhere(10L)).thenReturn(false);
        when(media.usedAnywhere(11L)).thenReturn(true); // e.g. sent for real too

        sandbox.clear("lou");

        verify(messages).deleteAll(all);
        verify(assets).deleteById(10L);
        verify(assets, never()).deleteById(11L);
    }

    @Test
    void beyondTheNewestKeptTheOldestGo() {
        List<SandboxMessage> newest = new ArrayList<>(LongStream.range(0, SandboxService.KEEP)
                .mapToObj(i -> row(1000 - i, null)).toList()); // ids 1000 down to 701
        when(messages.findByOwnerIdOrderByIdDesc(eq(1L), any(Pageable.class))).thenReturn(newest);
        List<SandboxMessage> older = List.of(row(700, asset(10, "image/gif", lou)));
        when(messages.findByOwnerIdAndIdLessThan(1L, 701L)).thenReturn(older);

        sandbox.send("lou", "encore", null, false);

        verify(messages).deleteAll(older);
        verify(assets).deleteById(10L);
    }

    @Test
    void itListsOldestFirst() {
        when(messages.findByOwnerIdOrderByIdDesc(eq(1L), any(Pageable.class))).thenReturn(List.of(row(3, null), row(2, null), row(1, null)));

        assertThat(sandbox.list("lou")).extracting(SandboxMessageDto::id).containsExactly(1L, 2L, 3L);
    }
}
