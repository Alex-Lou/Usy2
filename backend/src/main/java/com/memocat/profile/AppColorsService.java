package com.memocat.profile;

import com.memocat.domain.AppColors;
import com.memocat.domain.User;
import com.memocat.profile.dto.AppColorsDto;
import com.memocat.repository.AppColorsRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.CommonError;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ResourceNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Each person's own MemoCat colours (their screens only, kept on the server so every device
 * agrees): numbers in fixed ranges, turned into colours by the app (tokens.css). The same shape
 * as MemoChat's (MessageColorsService), kept apart: each app's colours change on their own.
 */
@Service
public class AppColorsService {

    private final AppColorsRepository colors;
    private final UserRepository users;

    public AppColorsService(AppColorsRepository colors, UserRepository users) {
        this.colors = colors;
        this.users = users;
    }

    @Transactional(readOnly = true)
    public AppColorsDto get(String username) {
        return colors.findById(requireUser(username).getId()).map(AppColorsService::toDto).orElse(AppColorsDto.APP);
    }

    /** Saves them; {@code colors} null: back to the app's own look. */
    @Transactional
    public AppColorsDto save(String username, AppColorsDto request) {
        Long me = requireUser(username).getId();
        if (request == null || request.colors() == null) {
            colors.deleteById(me);
            return AppColorsDto.APP;
        }
        AppColors mine = colors.findById(me).orElseGet(() -> new AppColors(me));
        mine.set(within(request.colors(), 1, 3, "colors"),
                within(request.accentHue(), 0, 359, "accentHue"), within(request.accentSat(), 0, 100, "accentSat"),
                within(request.tintHue(), 0, 359, "tintHue"), within(request.tintSat(), 0, 100, "tintSat"),
                within(request.glintHue(), 0, 359, "glintHue"), within(request.glintSat(), 0, 100, "glintSat"),
                request.lum() == null ? null : within(request.lum(), 0, 100, "lum"));
        return toDto(colors.save(mine));
    }

    private static int within(Integer value, int min, int max, String name) {
        if (value == null || value < min || value > max) {
            throw new ContentValidationException(ProfileError.VALUE_RANGE, name, min, max);
        }
        return value;
    }

    private static AppColorsDto toDto(AppColors c) {
        return new AppColorsDto(c.getColors(), c.getAccentHue(), c.getAccentSat(), c.getTintHue(), c.getTintSat(),
                c.getGlintHue(), c.getGlintSat(), c.getLum());
    }

    private User requireUser(String username) {
        return users.findByUsername(username).orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
    }
}
