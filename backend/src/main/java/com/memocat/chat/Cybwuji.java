package com.memocat.chat;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * The Cybwuji: the app's own little neon characters, each with its gestures. A message may be
 * reacted with one of them, written as a short code: « ✦ », who, « . », the gesture
 * (« ✦miko.bisou »: at most 15 characters, the reaction column holds 16). Only the codes below
 * exist; the app draws them (frontend cybwuji/cast.ts keeps the same list).
 */
public final class Cybwuji {

    public static final String MARK = "✦";

    /** Who they are (code → name). */
    private static final Map<String, String> NAMES = Map.of(
            "miko", "Miko", "bulle", "Bulle", "mochi", "Mochi", "pip", "Pip", "luna", "Luna", "nuage", "Nuage");

    /** The gestures all of them make (code → words). */
    private static final Map<String, String> SHARED = Map.of(
            "coucou", "coucou", "bisou", "bisou", "rire", "rire", "surprise", "surprise", "dodo", "dodo", "danse", "danse",
            "triste", "triste");

    /** Each one's own gesture (who → [code, words]). */
    private static final Map<String, String[]> OWN = Map.of(
            "miko", new String[] {"chasse", "la queue"},
            "bulle", new String[] {"ecrit", "écrit"},
            "mochi", new String[] {"ecrase", "écrasé"},
            "pip", new String[] {"etoile", "étoile"},
            "luna", new String[] {"brille", "brille"},
            "nuage", new String[] {"pluie", "pluie"});

    /** Every code, with what it says (« Miko (bisou) »). */
    private static final Map<String, String> CODES = new LinkedHashMap<>();

    static {
        NAMES.forEach((who, name) -> {
            SHARED.forEach((gesture, words) -> CODES.put(MARK + who + "." + gesture, name + " (" + words + ")"));
            String[] own = OWN.get(who);
            CODES.put(MARK + who + "." + own[0], name + " (" + own[1] + ")");
        });
    }

    private Cybwuji() {
    }

    /** Whether it is one of them (« miko »…): a person's companion. */
    public static boolean isWho(String who) {
        return who != null && NAMES.containsKey(who);
    }

    /** Whether it is one of the Cybwuji's codes (never anything else that starts with ✦). */
    public static boolean isCode(String s) {
        return s != null && CODES.containsKey(s);
    }

    /** What a reaction says, in words: « Miko (bisou) » for a Cybwuji, the emoji itself otherwise. */
    public static String words(String reaction) {
        String said = reaction == null ? null : CODES.get(reaction);
        return said != null ? said : reaction;
    }

    /** How many codes there are (for the tests). */
    static int count() {
        return CODES.size();
    }
}
