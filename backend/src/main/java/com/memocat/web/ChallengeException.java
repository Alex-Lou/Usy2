package com.memocat.web;

/**
 * Too many tries from a device the account does not trust: answered like {@link TooSoonException}
 * (429, same message), plus {@code "challenge": "questions"}, on which the app shows the trap's
 * questions (see auth/AuthService). A trusted device never gets this.
 */
public class ChallengeException extends RuntimeException {

    public ChallengeException(String message) {
        super(message);
    }
}
