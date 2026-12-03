package com.memocat.guard;

import com.memocat.auth.IpBans;
import com.memocat.auth.SecurityJournal;
import com.memocat.guard.ConsoleDtos.Live;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

import java.util.Map;

/**
 * The console, live: each line of the journal, each ban and each try stuck in the quicksand, to account n°1's own
 * queue (/user/queue/security), nobody else's.
 */
@Component
public class SecurityConsoleLive {

    static final String QUEUE = "/queue/security";

    private final SecurityConsoleService console;
    private final SimpMessagingTemplate messaging;

    public SecurityConsoleLive(SecurityConsoleService console, SimpMessagingTemplate messaging) {
        this.console = console;
        this.messaging = messaging;
    }

    @TransactionalEventListener(fallbackExecution = true)
    public void onRecorded(SecurityJournal.Recorded recorded) {
        send(new Live("event", console.toDto(recorded.event())));
    }

    @TransactionalEventListener(fallbackExecution = true)
    public void onBan(IpBans.Changed changed) {
        send(changed.banned()
                ? new Live("ban", console.toDto(changed.ban()))
                : new Live("unban", Map.of("ip", changed.ban().getIp())));
    }

    /** A banned address stuck in the quicksand again: the console shows it sinking. */
    @TransactionalEventListener(fallbackExecution = true)
    public void onStuck(IpBans.Stuck stuck) {
        send(new Live("stuck", Map.of("ip", stuck.ip(), "at", stuck.at().toString())));
    }

    private void send(Live live) {
        String guardian = console.guardian();
        if (guardian != null) {
            messaging.convertAndSendToUser(guardian, QUEUE, live);
        }
    }
}
