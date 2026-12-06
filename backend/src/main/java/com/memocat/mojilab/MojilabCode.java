package com.memocat.mojilab;

import java.util.regex.Pattern;

/**
 * (⚗) A Mojilab sticker in a message or a reaction: « ⚗ » and its number in base 36 (« ⚗k3f »), at most
 * 11 characters: it fits a reaction's 16. Like the Cybwuji codes (chat/Cybwuji), the phone draws it.
 */
public final class MojilabCode {

    public static final String MARK = "⚗";
    private static final Pattern CODE = Pattern.compile("^⚗[0-9a-z]{1,10}$");

    private MojilabCode() {
    }

    public static boolean isCode(String s) {
        return s != null && CODE.matcher(s).matches();
    }

    public static String of(long id) {
        return MARK + Long.toString(id, 36);
    }

    /** Its number, or -1 when it is not one of ours. */
    public static long idOf(String code) {
        if (!isCode(code)) {
            return -1;
        }
        try {
            return Long.parseLong(code.substring(MARK.length()), 36);
        } catch (NumberFormatException e) {
            return -1;
        }
    }
}
