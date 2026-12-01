package com.memocat.call;

/** Nobody picked up (or the caller gave up): the ringing notification becomes « Appel manqué ». */
public record CallMissed(Long callerId, String callerName, Long callId, boolean video) {
}
