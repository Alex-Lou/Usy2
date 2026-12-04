package com.memocat.dictee;

import java.io.IOException;

/** Who turns a sound into text (WhisperClient: the dictee service of this server). */
interface Transcriber {

    /** Whether one is set up (MEMOCAT_DICTEE_URL); off: the dictation answers « occupé ». */
    boolean enabled();

    /**
     * The sound's text, or the status the service refused it with (413 too long, 415 unreadable).
     * Throws when the service cannot be reached.
     */
    Transcribed transcribe(byte[] sound, String contentType, String langue) throws IOException, InterruptedException;

    record Transcribed(int status, String texte) {
    }
}
