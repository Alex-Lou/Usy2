package com.memocat.chat;

import com.memocat.web.ContentValidationException;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 💭 The answers offered on a « je pense à toi » cloud (the same keys and words as the phone's,
 * frontend features/messages/thoughtReplies.ts), or « own »: a few words of one's own. Words that
 * answer « … pense à toi », said the same whoever says them (no he / she).
 */
public final class ThoughtReplies {

    public static final String ME_TOO = "metoo";
    public static final String OWN = "own";
    /** In signs, as shown. */
    public static final int OWN_MAX = 40;

    public static final Map<String, String> WORDS = new LinkedHashMap<>();
    static {
        WORDS.put(ME_TOO, "Moi aussi, je pense à toi");
        WORDS.put("glad", "Ça me fait plaisir que tu penses à moi");
        WORDS.put("timing", "Tu tombes bien, je pensais justement à toi");
        WORDS.put("smile", "Ça me donne le sourire");
        WORDS.put("miss", "Toi aussi, tu me manques");
        WORDS.put("soon", "J'ai hâte de te retrouver");
        WORDS.put("call", "Tu m'appelles quand tu peux ?");
    }

    /** An answer as kept: its key, and its words when they are one's own. */
    public record Reply(String key, String text) {
        /** What it says (to the other one's notification). */
        public String words() {
            return OWN.equals(key) ? text : WORDS.get(key);
        }
    }

    private ThoughtReplies() {
    }

    /** Checked: a known key, or « own » with 1 to {@link #OWN_MAX} signs on one line. */
    public static Reply check(String key, String text) {
        if (key == null || !(WORDS.containsKey(key) || OWN.equals(key))) {
            throw new ContentValidationException(ChatError.THOUGHT_REPLY_INVALID);
        }
        if (!OWN.equals(key)) {
            return new Reply(key, null);
        }
        String t = text == null ? "" : text.strip();
        if (t.isEmpty() || t.codePointCount(0, t.length()) > OWN_MAX || t.chars().anyMatch(c -> Character.isISOControl(c))) {
            throw new ContentValidationException(ChatError.THOUGHT_REPLY_INVALID);
        }
        return new Reply(key, t);
    }
}
