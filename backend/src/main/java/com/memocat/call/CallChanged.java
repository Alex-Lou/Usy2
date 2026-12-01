package com.memocat.call;

import com.memocat.chat.dto.MessageDto;

/** A call message to show again on both screens: {@code created}, new in the conversation. */
public record CallChanged(MessageDto message, boolean created) {
}
