package com.memocat.profile;

import com.memocat.domain.MessageBackground;
import com.memocat.domain.User;
import com.memocat.profile.dto.MessageBackgroundDto;
import com.memocat.repository.AssetRepository;
import com.memocat.repository.MessageBackgroundRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.CommonError;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ResourceNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Set;

/**
 * Each person's own MemoChat background (behind their conversation only, kept on the server so
 * every device agrees): a base, patterns over it or not. Only what the base needs is kept; a photo
 * must be a picture of ours.
 */
@Service
public class MessageBackgroundService {

    private static final Set<String> PATTERNS = BackgroundPatterns.ALL;

    private final MessageBackgroundRepository backgrounds;
    private final AssetRepository assets;
    private final UserRepository users;

    public MessageBackgroundService(MessageBackgroundRepository backgrounds, AssetRepository assets, UserRepository users) {
        this.backgrounds = backgrounds;
        this.assets = assets;
        this.users = users;
    }

    @Transactional(readOnly = true)
    public MessageBackgroundDto get(String username) {
        return backgrounds.findById(requireUser(username).getId())
                .map(MessageBackgroundService::toDto)
                .orElse(MessageBackgroundDto.NONE);
    }

    /**
     * Saves it: a base ({@code kind} photo, gradient or plain; null: MemoChat's own) and, over it
     * or not, {@code pattern}. Both null: back to MemoChat's own background, no patterns.
     */
    @Transactional
    public MessageBackgroundDto save(String username, MessageBackgroundDto request) {
        Long me = requireUser(username).getId();
        String kind = request == null ? null : request.kind();
        String pattern = request == null ? null : request.pattern();
        if (pattern != null && !PATTERNS.contains(pattern)) {
            throw new ContentValidationException(ProfileError.PATTERN_UNKNOWN);
        }
        if (kind == null && pattern == null) {
            backgrounds.deleteById(me);
            return MessageBackgroundDto.NONE;
        }
        MessageBackground mine = backgrounds.findById(me).orElseGet(() -> new MessageBackground(me));
        if (kind == null) {
            mine.set(null, null, null, null, null, null, null, pattern);
        } else {
            switch (kind) {
                case MessageBackground.PHOTO -> mine.set(MessageBackground.PHOTO, picture(request.assetId()), null, null, null, null, null, pattern);
                case MessageBackground.GRADIENT -> mine.set(MessageBackground.GRADIENT, null,
                        hue(request.hue1(), "hue1"), strength(request.sat1(), "sat1"),
                        hue(request.hue2(), "hue2"), strength(request.sat2(), "sat2"), lum(request.lum()), pattern);
                case MessageBackground.PLAIN -> mine.set(MessageBackground.PLAIN, null,
                        hue(request.hue1(), "hue1"), strength(request.sat1(), "sat1"), null, null, lum(request.lum()), pattern);
                default -> throw new ContentValidationException(ProfileError.BACKGROUND_KIND_UNKNOWN);
            }
        }
        return toDto(backgrounds.save(mine));
    }

    /** A picture stored with us (never another kind of file). */
    private Long picture(Long assetId) {
        if (assetId == null) {
            throw new ContentValidationException(ProfileError.PHOTO_REQUIRED);
        }
        var asset = assets.findById(assetId).orElseThrow(() -> new ResourceNotFoundException(ProfileError.PHOTO_NOT_FOUND));
        if (asset.getContentType() == null || !asset.getContentType().startsWith("image/")) {
            throw new ContentValidationException(ProfileError.BACKGROUND_NOT_A_PHOTO);
        }
        return assetId;
    }

    private static int hue(Integer value, String name) {
        return within(value, 0, 359, name);
    }

    private static int strength(Integer value, String name) {
        return within(value, 0, 100, name);
    }

    /** A colour's own clarity, if given (none: as MemoChat's clarity draws it). */
    private static Integer lum(Integer value) {
        return value == null ? null : within(value, 0, 100, "lum");
    }

    private static int within(Integer value, int min, int max, String name) {
        if (value == null || value < min || value > max) {
            throw new ContentValidationException(ProfileError.VALUE_RANGE, name, min, max);
        }
        return value;
    }

    /** Its photo deleted since (the column emptied): MemoChat's own base, its patterns kept. */
    private static MessageBackgroundDto toDto(MessageBackground b) {
        if (MessageBackground.PHOTO.equals(b.getKind()) && b.getAssetId() == null) {
            return b.getPattern() == null ? MessageBackgroundDto.NONE
                    : new MessageBackgroundDto(null, null, null, null, null, null, b.getPattern(), null);
        }
        return new MessageBackgroundDto(b.getKind(), b.getAssetId(), b.getHue1(), b.getSat1(), b.getHue2(), b.getSat2(),
                b.getPattern(), b.getLum());
    }

    private User requireUser(String username) {
        return users.findByUsername(username).orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
    }
}
