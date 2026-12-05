package com.memocat.couple;

import com.memocat.couple.dto.CoupleStyleDto;
import com.memocat.domain.Asset;
import com.memocat.domain.CoupleSettings;
import com.memocat.domain.CoupleStyle;
import com.memocat.domain.User;
import com.memocat.repository.AssetRepository;
import com.memocat.repository.CoupleSettingsRepository;
import com.memocat.repository.CoupleStyleRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ResourceNotFoundException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyShort;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class CoupleStyleServiceTest {

    @Mock private CoupleStyleRepository styles;
    @Mock private CoupleSettingsRepository settings;
    @Mock private AssetRepository assets;
    @Mock private UserRepository users;
    @Mock private ApplicationEventPublisher events;

    @InjectMocks
    private CoupleStyleService service;

    /** The one row, in memory. */
    private CoupleStyle row;
    private User lou;

    @BeforeEach
    void setUp() {
        lou = new User("lou", "hash", "Lou");
        ReflectionTestUtils.setField(lou, "id", 1L);
        lenient().when(users.findByUsername("lou")).thenReturn(Optional.of(lou));
        lenient().when(styles.findById(anyShort())).thenAnswer(i -> Optional.ofNullable(row));
        lenient().when(styles.save(any())).thenAnswer(i -> row = i.getArgument(0));
        lenient().when(settings.findById(anyShort())).thenReturn(Optional.empty());
    }

    private void old(String accent, String background, Long photo) {
        CoupleSettings s = CoupleSettings.create();
        s.setAppearance(null, null, accent, background, photo, null, null);
        lenient().when(settings.findById(anyShort())).thenReturn(Optional.of(s)); // not read once a style is saved
    }

    private void stored(long id, String contentType) {
        lenient().when(assets.findById(id)).thenReturn(Optional.of(new Asset("k" + id, "f", contentType, 10, lou)));
    }

    private static CoupleStyleDto style(Integer colors, String kind, Long assetId, Integer hue1, Integer sat1, Integer hue2, Integer sat2, String pattern) {
        return new CoupleStyleDto(colors, colors == null ? null : 318, colors == null ? null : 100, colors == null ? null : 250,
                colors == null ? null : 100, colors == null ? null : 196, colors == null ? null : 100,
                kind, assetId, hue1, sat1, hue2, sat2, pattern, null);
    }

    @Test
    void memoCatsOwnUntilChosen() {
        assertThat(service.get()).isEqualTo(CoupleStyleDto.NONE);
    }

    @Test
    void theOldAccentAndBackgroundAreOfferedUntilTheFirstSave() {
        old("#ff3d9a", "ocean", null);
        CoupleStyleDto offered = service.get();
        assertThat(offered.colors()).isEqualTo(1);
        assertThat(offered.accentHue()).isEqualTo(331);
        assertThat(offered.accentSat()).isEqualTo(100);
        assertThat(offered.kind()).isEqualTo("gradient");
        assertThat(offered.hue1()).isEqualTo(238);
        assertThat(offered.hue2()).isEqualTo(191);
        assertThat(offered.pattern()).isNull();
    }

    @Test
    void theOldPhotoToo() {
        old(null, "photo", 9L);
        CoupleStyleDto offered = service.get();
        assertThat(offered.colors()).isNull();
        assertThat(offered).isEqualTo(new CoupleStyleDto(null, null, null, null, null, null, null, "photo", 9L, null, null, null, null, null, null));
    }

    @Test
    void savedWithOnlyWhatItsBaseNeeds() {
        stored(7L, "image/jpeg");
        assertThat(service.save("lou", style(3, "gradient", 7L, 268, 90, 188, 100, "moons")))
                .isEqualTo(style(3, "gradient", null, 268, 90, 188, 100, "moons"));
        assertThat(service.save("lou", style(2, "plain", null, 338, 80, 1, 1, null)))
                .isEqualTo(style(2, "plain", null, 338, 80, null, null, null));
        assertThat(service.save("lou", style(null, "photo", 7L, 1, 2, 3, 4, "clouds")))
                .isEqualTo(style(null, "photo", 7L, null, null, null, null, "clouds"));
        assertThat(service.save("lou", style(1, null, null, null, null, null, null, "flowers")))
                .isEqualTo(style(1, null, null, null, null, null, null, "flowers"));
        assertThat(service.get()).isEqualTo(style(1, null, null, null, null, null, null, "flowers"));
        verify(events, org.mockito.Mockito.times(4)).publishEvent(any(CoupleActivity.class));
    }

    @Test
    void backToMemoCatsOwnStaysSoEvenWithAnOldAccent() {
        old("#ff3d9a", "ocean", null);
        assertThat(service.save("lou", CoupleStyleDto.NONE)).isEqualTo(CoupleStyleDto.NONE);
        assertThat(service.get()).isEqualTo(CoupleStyleDto.NONE);
        assertThat(service.save("lou", null)).isEqualTo(CoupleStyleDto.NONE);
    }

    @Test
    void aPhotoDeletedSinceLeavesNoBaseItsPatternsKept() {
        stored(7L, "image/jpeg");
        service.save("lou", style(null, "photo", 7L, null, null, null, null, "paws"));
        ReflectionTestUtils.setField(row, "bgAssetId", null); // what « on delete set null » does
        assertThat(service.get()).isEqualTo(style(null, null, null, null, null, null, null, "paws"));
    }

    @Test
    void wrongOnesAreRefusedAndNothingIsSaved() {
        stored(8L, "application/pdf");
        for (CoupleStyleDto wrong : new CoupleStyleDto[] {
                style(4, null, null, null, null, null, null, null),
                new CoupleStyleDto(1, 360, 100, 1, 1, 1, 1, null, null, null, null, null, null, null, null),
                new CoupleStyleDto(2, 10, 100, 1, null, 1, 1, null, null, null, null, null, null, null, null),
                style(null, "pattern", null, null, null, null, null, "paws"),
                style(null, null, null, null, null, null, null, "dots"),
                style(null, "photo", null, null, null, null, null, null),
                style(null, "photo", 8L, null, null, null, null, null), // not a picture
                style(null, "gradient", null, 268, 90, 188, null, null),
                style(null, "plain", null, 338, 101, null, null, null),
                new CoupleStyleDto(null, null, null, null, null, null, null, null, null, null, null, null, null, null, "velvet"),
        }) {
            assertThatThrownBy(() -> service.save("lou", wrong)).isInstanceOf(ContentValidationException.class);
        }
        lenient().when(assets.findById(99L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.save("lou", style(null, "photo", 99L, null, null, null, null, null)))
                .isInstanceOf(ResourceNotFoundException.class);
        verify(styles, never()).save(any());
        verify(events, never()).publishEvent(any());
        assertThat(row).isNull();
    }

    @Test
    void theNewPatternsAndAMaterial() {
        CoupleStyleDto cosy = new CoupleStyleDto(null, null, null, null, null, null, null,
                null, null, null, null, null, null, "duckfeet", "cushion");
        assertThat(service.save("lou", cosy)).isEqualTo(cosy);
        for (String pattern : new String[] {"shells", "henfeet", "feathers", "fishbones", "starfish", "leaves"}) {
            for (String material : new String[] {"pebble", "sewn", null}) {
                CoupleStyleDto s = new CoupleStyleDto(null, null, null, null, null, null, null,
                        null, null, null, null, null, null, pattern, material);
                assertThat(service.save("lou", s)).isEqualTo(s);
            }
        }
        assertThat(service.get().material()).isNull();
    }

    @Test
    void itsColoursALittleDarkerOrLighter() {
        CoupleStyleDto lighter = new CoupleStyleDto(2, 335, 100, 330, 100, 335, 100,
                null, null, null, null, null, null, "hearts", null, 72);
        assertThat(service.save("lou", lighter)).isEqualTo(lighter);
        assertThat(service.get().lum()).isEqualTo(72);
        // Without colours (MemoCat's own), no lightness kept
        CoupleStyleDto own = new CoupleStyleDto(null, null, null, null, null, null, null,
                null, null, null, null, null, null, null, null, 30);
        assertThat(service.save("lou", own).lum()).isNull();
        assertThatThrownBy(() -> service.save("lou", new CoupleStyleDto(2, 335, 100, 330, 100, 335, 100,
                null, null, null, null, null, null, null, null, 101))).isInstanceOf(ContentValidationException.class);
    }

    @Test
    void hueAndSaturationOfAColour() {
        assertThat(CoupleStyleService.hueSat("#ff0000")).containsExactly(0, 100);
        assertThat(CoupleStyleService.hueSat("#14b8a6")).containsExactly(173, 80);
        assertThat(CoupleStyleService.hueSat("#808080")).containsExactly(0, 0);
    }
}
