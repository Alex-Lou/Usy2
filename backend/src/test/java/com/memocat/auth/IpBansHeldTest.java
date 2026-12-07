package com.memocat.auth;

import com.memocat.domain.LoginEvent.Kind;
import com.memocat.repository.IpBanRepository;
import com.memocat.repository.LoginEventRepository;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** A login held at the door before its password: written down when it was one of ours. */
class IpBansHeldTest {

    private final Instant now = Instant.parse("2026-12-04T16:00:00Z");
    private final LoginEventRepository events = mock(LoginEventRepository.class);
    private final SecurityJournal journal = mock(SecurityJournal.class);
    private final IpBans bans = new IpBans(mock(IpBanRepository.class), events, mock(com.memocat.repository.OurAddressRepository.class), journal,
            mock(ApplicationEventPublisher.class), Clock.fixed(now, ZoneOffset.UTC));
    private final ClientInfo client = new ClientInfo("31.221.245.41", "MemoCat/32 (Android)");

    @Test
    void oneOfOursHeldIsWrittenDownWithWhy() {
        when(events.existsByUsernameKeyAndKind("anya", Kind.LOGIN_OK)).thenReturn(true);

        bans.held(client, " Anya ", "adresse bannie");

        verify(journal).record(now, Kind.LOGIN_HELD, "anya", null, client, "adresse bannie");
    }

    @Test
    void aNameThatNeverCameInIsOnlyCounted() {
        bans.held(client, "admin", "adresse bannie");
        bans.held(client, "", "adresse bannie");

        verify(journal, never()).record(any(), any(), anyString(), any(), any(), anyString());
        verify(events, never()).existsByUsernameKeyAndKind(eq(""), any());
    }
}
