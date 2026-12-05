package com.memocat.profile;

import com.memocat.domain.MessageColors;
import com.memocat.domain.User;
import com.memocat.profile.dto.MessageColorsDto;
import com.memocat.repository.MessageColorsRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.CommonError;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ResourceNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Each person's own MemoChat colours (their screens only, kept on the server so every device
 * agrees): numbers in fixed ranges, turned into colours by the app (tokens.css).
 */
@Service
public class MessageColorsService {

    private final MessageColorsRepository colors;
    private final UserRepository users;

    public MessageColorsService(MessageColorsRepository colors, UserRepository users) {
        this.colors = colors;
        this.users = users;
    }

    @Transactional(readOnly = true)
    public MessageColorsDto get(String username) {
        return colors.findById(requireUser(username).getId()).map(MessageColorsService::toDto).orElse(MessageColorsDto.EMERALD);
    }

    /** Saves them; {@code colors} null: back to the emerald (in MemoChat's own dark). */
    @Transactional
    public MessageColorsDto save(String username, MessageColorsDto request) {
        Long me = requireUser(username).getId();
        if (request == null || request.colors() == null) {
            colors.deleteById(me);
            return MessageColorsDto.EMERALD;
        }
        MessageColors mine = colors.findById(me).orElseGet(() -> new MessageColors(me));
        mine.set(within(request.colors(), 1, 3, "colors"),
                within(request.stoneHue(), 0, 359, "stoneHue"), within(request.stoneSat(), 0, 100, "stoneSat"),
                within(request.glassHue(), 0, 359, "glassHue"), within(request.glassSat(), 0, 100, "glassSat"),
                within(request.glowHue(), 0, 359, "glowHue"), within(request.glowSat(), 0, 100, "glowSat"),
                request.lum() == null ? null : within(request.lum(), 0, 100, "lum"));
        return toDto(colors.save(mine));
    }

    private static int within(Integer value, int min, int max, String name) {
        if (value == null || value < min || value > max) {
            throw new ContentValidationException(ProfileError.VALUE_RANGE, name, min, max);
        }
        return value;
    }

    private static MessageColorsDto toDto(MessageColors c) {
        return new MessageColorsDto(c.getColors(), c.getStoneHue(), c.getStoneSat(), c.getGlassHue(), c.getGlassSat(),
                c.getGlowHue(), c.getGlowSat(), c.getLum());
    }

    private User requireUser(String username) {
        return users.findByUsername(username).orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
    }
}
