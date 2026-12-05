package com.memocat.couple;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;
import com.memocat.couple.dto.CoupleStyleDto;
import com.memocat.couple.dto.NousThemeDto;
import com.memocat.domain.Asset;
import com.memocat.domain.CoupleSettings;
import com.memocat.domain.User;
import com.memocat.profile.StyleValidator;
import com.memocat.profile.dto.PartStyleDto;
import com.memocat.repository.AssetRepository;
import com.memocat.repository.CoupleSettingsRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.CommonError;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ResourceNotFoundException;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;
import java.util.Set;

/**
 * The look of "Notre profil", editable by both. Its parts follow the same
 * closed rules as a profile's (hex colours, allowlisted choices), so nothing
 * can inject CSS; a background photo must be an image sent in the app.
 */
@Service
public class NousThemeService {

    static final Set<String> PARTS = Set.of("page", "cards");
    private static final NousThemeDto EMPTY = new NousThemeDto(null, null);

    private final CoupleSettingsRepository settings;
    private final AssetRepository assets;
    private final UserRepository users;
    private final ObjectMapper objectMapper;
    private final ApplicationEventPublisher events;

    public NousThemeService(CoupleSettingsRepository settings, AssetRepository assets, UserRepository users,
                            ObjectMapper objectMapper, ApplicationEventPublisher events) {
        this.settings = settings;
        this.assets = assets;
        this.users = users;
        this.objectMapper = objectMapper;
        this.events = events;
    }

    @Transactional(readOnly = true)
    public NousThemeDto get() {
        return settings.findById(CoupleSettings.SINGLETON_ID).map(this::read).orElse(EMPTY);
    }

    @Transactional
    public NousThemeDto save(String username, NousThemeDto request) {
        User me = users.findByUsername(username).orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
        Map<String, PartStyleDto> parts = request == null ? null : request.parts();
        if (parts != null) {
            for (Map.Entry<String, PartStyleDto> entry : parts.entrySet()) {
                if (!PARTS.contains(entry.getKey())) {
                    throw new ContentValidationException(CoupleError.PART_UNKNOWN, entry.getKey());
                }
                StyleValidator.validate(entry.getValue(), "page".equals(entry.getKey()));
            }
            PartStyleDto page = parts.get("page");
            if (page != null && page.photoAssetId() != null) {
                Asset asset = assets.findById(page.photoAssetId()).orElse(null);
                if (asset == null || asset.getContentType() == null || !asset.getContentType().startsWith("image/")) {
                    throw new ContentValidationException(CoupleError.BACKGROUND_PHOTO_NOT_UPLOADED);
                }
            }
        }
        // Its look (the tools of Style de MemoCat): kept checked; its photo, an image sent in the app.
        CoupleStyleDto look = StyleCheck.checked(request == null ? null : request.style());
        if (look != null && StyleCheck.PHOTO.equals(look.kind())) {
            Asset asset = assets.findById(look.assetId()).orElse(null);
            if (asset == null || asset.getContentType() == null || !asset.getContentType().startsWith("image/")) {
                throw new ContentValidationException(CoupleError.BACKGROUND_PHOTO_NOT_UPLOADED);
            }
        }
        if (StyleCheck.isEmpty(look)) {
            look = null;
        }
        CoupleSettings s = settings.findForUpdate(CoupleSettings.SINGLETON_ID)
                .orElseGet(() -> settings.saveAndFlush(CoupleSettings.create()));
        boolean noParts = parts == null || parts.isEmpty();
        NousThemeDto clean = noParts && look == null ? EMPTY : new NousThemeDto(noParts ? null : parts, look);
        s.setNousThemeJson(clean == EMPTY ? null : write(clean));
        events.publishEvent(CoupleActivity.of(CoupleActivity.APPEARANCE, me, null, null));
        return clean;
    }

    private NousThemeDto read(CoupleSettings s) {
        if (s.getNousThemeJson() == null) {
            return EMPTY;
        }
        try {
            return objectMapper.readValue(s.getNousThemeJson(), NousThemeDto.class);
        } catch (JacksonException e) {
            throw new IllegalStateException("Failed to read the Nous theme", e);
        }
    }

    private String write(NousThemeDto theme) {
        try {
            return objectMapper.writeValueAsString(theme);
        } catch (JacksonException e) {
            throw new IllegalStateException("Failed to serialize the Nous theme", e);
        }
    }
}
