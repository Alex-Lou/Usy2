package com.memocat.kaomoji;

import com.memocat.domain.KaomojiOurs;
import com.memocat.domain.User;
import com.memocat.repository.KaomojiOursRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.ConflictException;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ForbiddenException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** (◕ᴗ◕) « ★ Les nôtres »: shared by both, kept once, each removes their own. */
@ExtendWith(MockitoExtension.class)
class KaomojiServiceTest {

    @Mock private KaomojiOursRepository ours;
    @Mock private UserRepository users;

    private final User lou = user(1, "lou", "Ilya");
    private final User sam = user(2, "sam", "Anya");
    private KaomojiService service;

    private static User user(long id, String username, String name) {
        User u = new User(username, "hash", name);
        ReflectionTestUtils.setField(u, "id", id);
        return u;
    }

    @BeforeEach
    void setUp() {
        service = new KaomojiService(ours, users, Clock.fixed(Instant.parse("2026-12-05T21:00:00Z"), ZoneOffset.UTC));
        lenient().when(users.findByUsername("lou")).thenReturn(Optional.of(lou));
        lenient().when(users.findByUsername("sam")).thenReturn(Optional.of(sam));
        lenient().when(ours.save(any())).thenAnswer(i -> i.getArgument(0));
    }

    @Test
    void oneMadeByAnyaIsSeenByIlyaToo() {
        KaomojiOurs hers = new KaomojiOurs("(=^･ω･^=)ノ♡", 285, "beat", null, false, sam, Instant.parse("2026-12-04T20:00:00Z"));
        when(ours.findAllByOrderByCreatedAtDescIdDesc()).thenReturn(List.of(hers));

        assertThat(service.list("lou")).singleElement().satisfies(k -> {
            assertThat(k.kaomoji()).isEqualTo("(=^･ω･^=)ノ♡");
            assertThat(k.by()).isEqualTo("Anya");
            assertThat(k.mine()).isFalse();
            assertThat(k.hue()).isEqualTo(285);
            assertThat(k.life()).isEqualTo("beat");
        });
    }

    @Test
    void keptTrimmedWithItsColourAndLife() {
        var k = service.add("lou", "  ʕ｡ᵔᴥᵔ｡ʔ♡ ", 330, "beat");

        assertThat(k.kaomoji()).isEqualTo("ʕ｡ᵔᴥᵔ｡ʔ♡");
        assertThat(k.mine()).isTrue();
        assertThat(k.by()).isEqualTo("Ilya");
    }

    @Test
    void theWorkshopV2KeepsItsWayOfLivingItsWayOutAndTheRainbow() {
        var k = service.add("lou", "ʕ•ᴥ•ʔっ♡", 330, "kiss", "kiss", true);

        assertThat(k.life()).isEqualTo("kiss");
        assertThat(k.exit()).isEqualTo("kiss");
        assertThat(k.rainbow()).isTrue();
        var plain = service.add("lou", "(◕‿◕)", 155, "");
        assertThat(plain.exit()).isNull();
        assertThat(plain.rainbow()).isFalse();
        assertThat(service.add("lou", "(•‿•)", 10, "auto", "none", false).exit()).isEqualTo("none");
    }

    @Test
    void refusedWhenEmptyTooLongOnTwoLinesOrOddlyDressed() {
        assertThatThrownBy(() -> service.add("lou", "  ", 10, "")).isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> service.add("lou", "(◕‿◕)".repeat(10), 10, "")).isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> service.add("lou", "(◕‿◕)\n(◕‿◕)", 10, "")).isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> service.add("lou", "(◕‿◕)", 360, "")).isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> service.add("lou", "(◕‿◕)", null, "")).isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> service.add("lou", "(◕‿◕)", 10, "explose")).isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> service.add("lou", "(◕‿◕)", 10, "dance", "explosion", false)).isInstanceOf(ContentValidationException.class);
        verify(ours, never()).save(any());
    }

    @Test
    void keptOnceAndNotBeyondTheMax() {
        when(ours.existsByKaomoji("(◕‿◕)")).thenReturn(true);
        assertThatThrownBy(() -> service.add("sam", "(◕‿◕)", 10, "")).isInstanceOf(ConflictException.class);

        when(ours.count()).thenReturn((long) KaomojiService.MAX);
        assertThatThrownBy(() -> service.add("sam", "(◠‿◠)", 10, "")).isInstanceOf(ConflictException.class);
        verify(ours, never()).save(any());
    }

    @Test
    void eachRemovesTheirOwnOnly() {
        KaomojiOurs his = new KaomojiOurs("ฅ(＾◕ᴥ◕＾)ฅ✧", 165, "bounce", null, false, lou, Instant.now());
        when(ours.findById(7L)).thenReturn(Optional.of(his));

        assertThatThrownBy(() -> service.remove("sam", 7L)).isInstanceOf(ForbiddenException.class);
        verify(ours, never()).delete(any());

        service.remove("lou", 7L);
        verify(ours).delete(his);
    }
}
