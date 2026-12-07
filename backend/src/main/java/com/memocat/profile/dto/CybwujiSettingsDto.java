package com.memocat.profile.dto;

/**
 * One person's way with the Cybwuji. {@code enabled}: offered in the reactions and the « + » (those
 * received always show). {@code row}: how their row under the emojis opens: last (as last time),
 * open (always), closed (never by itself). {@code colours}: theirs (their own) or theme (the
 * person's colours). {@code companion}: the one that lives in their conversation, or "none" (null
 * on a save: the one chosen before stays, for older apps). {@code companionAllowed}: whether this
 * account may have one at all (account n°1 alone; read only, ignored on a save).
 */
public record CybwujiSettingsDto(boolean enabled, String row, String colours, String companion, boolean companionAllowed) {

    public static final CybwujiSettingsDto DEFAULTS = new CybwujiSettingsDto(true, "last", "theirs", "none", false);

    public CybwujiSettingsDto(boolean enabled, String row, String colours, String companion) {
        this(enabled, row, colours, companion, false);
    }

    /** As before the companion (older apps, tests). */
    public CybwujiSettingsDto(boolean enabled, String row, String colours) {
        this(enabled, row, colours, null);
    }
}
