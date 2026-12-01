package com.memocat.call;

/** A call started: the other one's phone rings (see PushNotifier). */
public record CallRinging(Long callerId, String callerName, Long callId, boolean video) {
}
