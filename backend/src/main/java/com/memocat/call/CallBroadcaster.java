package com.memocat.call;

import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * A call joins the open conversations once committed, like a message (/topic/messages), then
 * each change of state goes out like an edit (/topic/message-edited): the screens follow it.
 */
@Component
public class CallBroadcaster {

    static final String NEW_TOPIC = "/topic/messages";
    static final String CHANGED_TOPIC = "/topic/message-edited";

    private final SimpMessagingTemplate messaging;

    public CallBroadcaster(SimpMessagingTemplate messaging) {
        this.messaging = messaging;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onCall(CallChanged changed) {
        messaging.convertAndSend(changed.created() ? NEW_TOPIC : CHANGED_TOPIC, changed.message());
    }
}
