package com.memocat.web;

/**
 * An error the API can answer, by its key: the words shown to the person live in
 * {@code i18n/errors.properties} under that key, never in the code. Each part of the app has its
 * own enum of codes (CommonError, ChatError, CallError…); the key is also sent to the app as
 * {@code code}, so it can react to an error without reading its words.
 */
public interface ErrorCode {

    /** « chat.message.notFound »: stable, the app may rely on it. */
    String key();
}
