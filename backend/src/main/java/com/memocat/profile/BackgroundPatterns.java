package com.memocat.profile;

import java.util.Set;

/**
 * The faint patterns a background can have, the same in both apps (MemoCat's style for both,
 * MemoChat's own background); the tables check the same list (V66).
 */
public final class BackgroundPatterns {

    public static final Set<String> ALL = Set.of("paws", "hearts", "stars", "mix", "moons", "flowers", "clouds",
            "shells", "duckfeet", "henfeet", "feathers", "fishbones", "starfish", "leaves");

    private BackgroundPatterns() {
    }
}
