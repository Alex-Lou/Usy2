package com.memocat.chat;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * The Cybwuji: the app's own little neon characters, each with its gestures. A message may be
 * reacted with one of them, written as a short code: « ✦ », who, « . », the gesture
 * (« ✦miko.bisou »: at most 15 characters, the reaction column holds 16). Only the codes below
 * exist; the app draws them (frontend cybwuji/codes.ts keeps the same list).
 */
public final class Cybwuji {

    public static final String MARK = "✦";

    /** Who they are (code → name). */
    private static final Map<String, String> NAMES = Map.of(
            "miko", "Miko", "bulle", "Bulle", "mochi", "Mochi", "pip", "Pip", "luna", "Luna", "nuage", "Nuage");

    /** The gestures all of them make (code → words). */
    private static final Map<String, String> SHARED = Map.of(
            "coucou", "coucou", "bisou", "bisou", "rire", "rire", "surprise", "surprise", "dodo", "dodo", "danse", "danse");

    /** Each one's own gestures (who → [code, words]…); Bulle's « coucou » is also everyone's. */
    private static final Map<String, String[][]> OWN = Map.of(
            "miko", new String[][] {{"chasse", "la queue"}, {"griffe", "griffe"}, {"ronronne", "ronronne"}},
            "bulle", new String[][] {{"ecrit", "écrit"}, {"crie", "crie"}},
            "mochi", new String[][] {{"ecrase", "écrasé"}, {"miam", "miam"}, {"calin", "câlin"}},
            "pip", new String[][] {{"etoile", "étoile"}, {"voeu", "vœu"}, {"artifice", "feu d'artifice"}},
            "luna", new String[][] {{"brille", "brille"}, {"phases", "phases"}, {"nuit", "nuit étoilée"}},
            "nuage", new String[][] {{"pluie", "pluie"}, {"soleil", "soleil"}, {"neige", "neige"}, {"orage", "orage"}});

    /** Every code, with what it says (« Miko (bisou) »). */
    private static final Map<String, String> CODES = new LinkedHashMap<>();

    static {
        NAMES.forEach((who, name) -> {
            SHARED.forEach((gesture, words) -> CODES.put(MARK + who + "." + gesture, name + " (" + words + ")"));
            for (String[] own : OWN.get(who)) {
                CODES.put(MARK + who + "." + own[0], name + " (" + own[1] + ")");
            }
        });
    }

    private Cybwuji() {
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
