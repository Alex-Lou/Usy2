package com.memocat.profile.dto;

/**
 * One person's way with the Cybwuji. {@code enabled}: offered in the reactions and the « + » (those
 * received always show). {@code row}: how their row under the emojis opens: last (as last time),
 * open (always), closed (never by itself). {@code colours}: theirs (their own) or theme (the
 * person's colours).
 */
public record CybwujiSettingsDto(boolean enabled, String row, String colours) {

    public static final CybwujiSettingsDto DEFAULTS = new CybwujiSettingsDto(true, "last", "theirs");
}
