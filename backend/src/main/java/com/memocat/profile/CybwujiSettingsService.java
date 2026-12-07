package com.memocat.profile;

import com.memocat.domain.CybwujiSettings;
import com.memocat.domain.User;
import com.memocat.profile.dto.CybwujiSettingsDto;
import com.memocat.repository.CybwujiSettingsRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.CommonError;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ResourceNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Set;

/**
 * Each person's way with the Cybwuji, kept on the server so every device agrees. The companion of the
 * screen: Pip alone, and for account n°1 alone (like the security console); the other account has
 * none, and none of n°1's ever visits it.
 */
@Service
public class CybwujiSettingsService {

    private static final Set<String> ROWS = Set.of("last", "open", "closed");
    private static final Set<String> COLOURS = Set.of("theirs", "theme");
    private static final Set<String> COMPANIONS = Set.of("none", "pip");

    private final CybwujiSettingsRepository settings;
    private final UserRepository users;

    public CybwujiSettingsService(CybwujiSettingsRepository settings, UserRepository users) {
        this.settings = settings;
        this.users = users;
    }

    @Transactional(readOnly = true)
    public CybwujiSettingsDto get(String username) {
        User me = requireUser(username);
        boolean allowed = isFirst(me);
        return settings.findById(me.getId())
                .map(s -> toDto(s, allowed))
                .orElse(new CybwujiSettingsDto(true, "last", "theirs", "none", allowed));
    }

    /**
     * The other one's companion, and nothing else of their settings ("none" when they have none):
     * so mine knows who may come to visit, even when we were never in the conversation together.
     */
    @Transactional(readOnly = true)
    public String partnerCompanion(String username) {
        Long me = requireUser(username).getId();
        return users.findAll().stream()
                .filter(u -> !u.getId().equals(me))
                .findFirst()
                .filter(this::isFirst)
                .flatMap(u -> settings.findById(u.getId()))
                .map(s -> companionOf(s, true))
                .orElse("none");
    }

    /** Saves them (each one checked; nothing else is kept). No companion said: the one chosen before stays (older apps). */
    @Transactional
    public CybwujiSettingsDto save(String username, CybwujiSettingsDto request) {
        User user = requireUser(username);
        Long me = user.getId();
        if (request == null || request.row() == null || !ROWS.contains(request.row())) {
            throw new ContentValidationException(ProfileError.CYBWUJI_ROW_UNKNOWN);
        }
        if (request.colours() == null || !COLOURS.contains(request.colours())) {
            throw new ContentValidationException(ProfileError.CYBWUJI_COLOURS_UNKNOWN);
        }
        if (request.companion() != null && !COMPANIONS.contains(request.companion())) {
            throw new ContentValidationException(ProfileError.CYBWUJI_COMPANION_UNKNOWN);
        }
        CybwujiSettings mine = settings.findById(me).orElseGet(() -> new CybwujiSettings(me));
        mine.set(request.enabled(), request.row(), request.colours());
        if (request.companion() != null) {
            mine.setCompanion(isFirst(user) ? request.companion() : "none");
        }
        boolean allowed = isFirst(user);
        return toDto(settings.save(mine), allowed);
    }

    private User requireUser(String username) {
        return users.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
    }

    /** Account n°1 (the first one made). */
    private boolean isFirst(User user) {
        return users.findFirstByOrderByIdAsc().map(f -> f.getId().equals(user.getId())).orElse(false);
    }

    /** Pip, or none: one chosen before (Miko, Luna…) is Pip now; nothing for an account not allowed one. */
    private static String companionOf(CybwujiSettings s, boolean allowed) {
        return allowed && !"none".equals(s.getCompanion()) ? "pip" : "none";
    }

    private static CybwujiSettingsDto toDto(CybwujiSettings s, boolean allowed) {
        return new CybwujiSettingsDto(s.isEnabled(), s.getRowMode(), s.getColours(), companionOf(s, allowed), allowed);
    }
}
