package com.memocat.profile;

import com.memocat.domain.Asset;
import com.memocat.domain.MessageBackground;
import com.memocat.domain.User;
import com.memocat.profile.dto.MessageBackgroundDto;
import com.memocat.repository.AssetRepository;
import com.memocat.repository.MessageBackgroundRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ResourceNotFoundException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MessageBackgroundServiceTest {

    @Mock private MessageBackgroundRepository repository;
    @Mock private AssetRepository assets;
    @Mock private UserRepository users;

    @InjectMocks
    private MessageBackgroundService service;

    /** The table, in memory. */
    private final Map<Long, MessageBackground> rows = new HashMap<>();
    private User lou;

    @BeforeEach
    void setUp() {
        lou = new User("lou", "hash", "Lou");
        ReflectionTestUtils.setField(lou, "id", 1L);
        when(users.findByUsername("lou")).thenReturn(Optional.of(lou));
        lenient().when(repository.findById(anyLong())).thenAnswer(i -> Optional.ofNullable(rows.get(i.<Long>getArgument(0))));
        lenient().when(repository.save(any())).thenAnswer(i -> {
            MessageBackground b = i.getArgument(0);
            rows.put(b.getUserId(), b);
            return b;
        });
        lenient().doAnswer(i -> rows.remove(i.<Long>getArgument(0))).when(repository).deleteById(anyLong());
    }

    private void stored(long id, String contentType) {
        lenient().when(assets.findById(id)).thenReturn(Optional.of(new Asset("k" + id, "f", contentType, 10, lou)));
    }

    @Test
    void memoChatsOwnUntilChosen() {
        assertThat(service.get("lou")).isEqualTo(MessageBackgroundDto.NONE);
    }

    @Test
    void eachBaseKeepsOnlyWhatItNeedsWithItsPatterns() {
        stored(7L, "image/jpeg");
        assertThat(service.save("lou", new MessageBackgroundDto("photo", 7L, 1, 2, 3, 4, "paws", null)))
                .isEqualTo(new MessageBackgroundDto("photo", 7L, null, null, null, null, "paws", null));
        assertThat(service.save("lou", new MessageBackgroundDto("gradient", 7L, 268, 90, 188, 100, "hearts", null)))
                .isEqualTo(new MessageBackgroundDto("gradient", null, 268, 90, 188, 100, "hearts", null));
        assertThat(service.save("lou", new MessageBackgroundDto("plain", null, 338, 80, 1, 1, null, null)))
                .isEqualTo(new MessageBackgroundDto("plain", null, 338, 80, null, null, null, null));
        assertThat(service.get("lou")).isEqualTo(new MessageBackgroundDto("plain", null, 338, 80, null, null, null, null));
        assertThat(rows).hasSize(1);
    }

    @Test
    void aGradientOrAPlainColourKeepsItsOwnClarityAPhotoNone() {
        stored(7L, "image/jpeg");
        assertThat(service.save("lou", new MessageBackgroundDto("gradient", null, 268, 90, 188, 100, null, 22)).lum()).isEqualTo(22);
        assertThat(service.get("lou").lum()).isEqualTo(22);
        assertThat(service.save("lou", new MessageBackgroundDto("plain", null, 338, 80, null, null, null, 100)).lum()).isEqualTo(100);
        assertThat(service.save("lou", new MessageBackgroundDto("plain", null, 338, 80, null, null, null, null)).lum()).isNull();
        assertThat(service.save("lou", new MessageBackgroundDto("photo", 7L, null, null, null, null, null, 40)).lum()).isNull();
        assertThat(service.save("lou", new MessageBackgroundDto(null, null, null, null, null, null, "paws", 40)).lum()).isNull();
    }

    @Test
    void theSamePatternsAsMemoCat() {
        for (String pattern : new String[] {"moons", "flowers", "clouds", "shells", "duckfeet", "henfeet", "feathers", "fishbones", "starfish", "leaves"}) {
            assertThat(service.save("lou", new MessageBackgroundDto(null, null, null, null, null, null, pattern, null)).pattern()).isEqualTo(pattern);
        }
    }

    @Test
    void patternsAloneOverMemoChatsOwn() {
        assertThat(service.save("lou", new MessageBackgroundDto(null, 7L, 1, 1, 1, 1, "mix", null)))
                .isEqualTo(new MessageBackgroundDto(null, null, null, null, null, null, "mix", null));
        assertThat(service.get("lou")).isEqualTo(new MessageBackgroundDto(null, null, null, null, null, null, "mix", null));
    }

    @Test
    void neitherBaseNorPatternsPutsMemoChatsOwnBack() {
        service.save("lou", new MessageBackgroundDto("plain", null, 338, 80, null, null, "stars", null));
        assertThat(service.save("lou", MessageBackgroundDto.NONE)).isEqualTo(MessageBackgroundDto.NONE);
        assertThat(service.save("lou", null)).isEqualTo(MessageBackgroundDto.NONE);
        assertThat(rows).isEmpty();
    }

    @Test
    void aPhotoDeletedSinceIsMemoChatsOwnAgainItsPatternsKept() {
        stored(7L, "image/jpeg");
        service.save("lou", new MessageBackgroundDto("photo", 7L, null, null, null, null, null, null));
        ReflectionTestUtils.setField(rows.get(1L), "assetId", null); // what « on delete set null » does
        assertThat(service.get("lou")).isEqualTo(MessageBackgroundDto.NONE);

        service.save("lou", new MessageBackgroundDto("photo", 7L, null, null, null, null, "paws", null));
        ReflectionTestUtils.setField(rows.get(1L), "assetId", null);
        assertThat(service.get("lou")).isEqualTo(new MessageBackgroundDto(null, null, null, null, null, null, "paws", null));
    }

    @Test
    void wrongOnesAreRefusedAndNothingChanges() {
        stored(8L, "application/pdf");
        MessageBackgroundDto mine = new MessageBackgroundDto("plain", null, 338, 80, null, null, null, null);
        service.save("lou", mine);
        for (MessageBackgroundDto wrong : new MessageBackgroundDto[] {
                new MessageBackgroundDto("video", null, null, null, null, null, null, null),
                new MessageBackgroundDto("photo", null, null, null, null, null, null, null),
                new MessageBackgroundDto("photo", 8L, null, null, null, null, null, null), // not a picture
                new MessageBackgroundDto("gradient", null, 268, 90, 360, 100, null, null),
                new MessageBackgroundDto("gradient", null, 268, 90, 188, null, null, null),
                new MessageBackgroundDto("plain", null, 338, 101, null, null, null, null),
                new MessageBackgroundDto("pattern", null, null, null, null, null, "paws", null), // patterns are not a base
                new MessageBackgroundDto(null, null, null, null, null, null, "dots", null),
                new MessageBackgroundDto("plain", null, 338, 80, null, null, "dots", null),
                new MessageBackgroundDto("gradient", null, 268, 90, 188, 100, null, 101),
                new MessageBackgroundDto("plain", null, 338, 80, null, null, null, -1),
        }) {
            assertThatThrownBy(() -> service.save("lou", wrong)).isInstanceOf(ContentValidationException.class);
        }
        lenient().when(assets.findById(99L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.save("lou", new MessageBackgroundDto("photo", 99L, null, null, null, null, null, null)))
                .isInstanceOf(ResourceNotFoundException.class);
        assertThat(service.get("lou")).isEqualTo(mine);
    }
}
