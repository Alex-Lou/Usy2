package com.memocat.auth;

import com.memocat.domain.IpBan;
import com.memocat.domain.LoginEvent.Kind;
import com.memocat.repository.IpBanRepository;
import com.memocat.repository.LoginEventRepository;
import com.memocat.repository.OurAddressRepository;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Our addresses (a VPN's exit): one of our connected devices seen there, never banned there. */
class IpBansOursTest {

    private Instant now = Instant.parse("2026-12-07T16:00:00Z");
    private final Clock clock = new Clock() {
        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    };
    private final IpBanRepository repository = mock(IpBanRepository.class);
    private final LoginEventRepository events = mock(LoginEventRepository.class);
    private final OurAddressRepository ours = mock(OurAddressRepository.class);
    private final IpBans bans = new IpBans(repository, events, ours, mock(SecurityJournal.class),
            mock(ApplicationEventPublisher.class), clock);
    private final ClientInfo vpn = new ClientInfo("198.51.100.20", "zgrab/0.x");

    @Test
    void ourDeviceSeenThereWritesItDownOnceAnHour() {
        bans.seenOurs("198.51.100.20");
        now = now.plus(Duration.ofMinutes(30));
        bans.seenOurs("198.51.100.20");
        verify(ours, times(1)).seen(eq("198.51.100.20"), any());

        now = now.plus(Duration.ofMinutes(31));
        bans.seenOurs("198.51.100.20");
        verify(ours, times(2)).seen(eq("198.51.100.20"), any());
    }

    @Test
    void aPrivateAddressIsNeverWrittenDown() {
        bans.seenOurs("10.0.0.4");
        bans.seenOurs("127.0.0.1");
        verify(ours, never()).seen(anyString(), any());
    }

    @Test
    void ourDeviceSeenThereLiftsItsBan() {
        IpBan ban = new IpBan("198.51.100.20", now.minus(Duration.ofHours(1)), now.plus(Duration.ofDays(1)), 1,
                "liste noire mondiale");
        when(repository.findAll()).thenReturn(java.util.List.of(ban));
        when(repository.findById("198.51.100.20")).thenReturn(Optional.of(ban));
        assertThat(bans.isBanned("198.51.100.20")).isTrue();

        bans.seenOurs("198.51.100.20");

        assertThat(bans.isBanned("198.51.100.20")).isFalse();
        assertThat(ban.getUntil()).isEqualTo(now);
    }

    @Test
    void anAddressOfOursIsNeverBanned() {
        when(ours.existsByIpAndLastSeenAfter("198.51.100.20", now.minus(IpBans.OURS))).thenReturn(true);

        assertThat(bans.ban(vpn, "liste noire mondiale", Duration.ofDays(1), 1)).isNull();
        verify(repository, never()).save(any());
    }

    @Test
    void anAddressNoLongerOursIsBannedAgain() {
        when(ours.existsByIpAndLastSeenAfter(anyString(), any())).thenReturn(false);
        when(events.existsByIpAndKindAndAtAfter(anyString(), eq(Kind.LOGIN_OK), any())).thenReturn(false);
        when(repository.findById("198.51.100.20")).thenReturn(Optional.empty());

        assertThat(bans.ban(vpn, "liste noire mondiale", Duration.ofDays(1), 1)).isNotNull();
    }
}
