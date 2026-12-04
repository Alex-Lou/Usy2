package com.memocat.guard;

import com.memocat.auth.IpBans;
import com.memocat.domain.IpBan;
import com.memocat.repository.IpBanRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class FirewallExportTest {

    private final Instant now = Instant.parse("2026-12-04T10:00:00Z");
    private final IpBanRepository bans = mock(IpBanRepository.class);

    private IpBan ban(String ip, String reason, Duration left) {
        return new IpBan(ip, now.minusSeconds(60), now.plus(left), 1, reason);
    }

    @Test
    void onlySureRobotsAndNeverMoreThanThirtyDays() {
        List<IpBan> inForce = List.of(
                ban("198.51.100.1", "piège /.env", Duration.ofDays(7)),
                ban("198.51.100.2", "faux identifiant (connexion)", Duration.ofDays(365)),
                ban("198.51.100.3", "compte-leurre « admin »", Duration.ofDays(7)),
                ban("2001:db8::4", "liste noire mondiale", Duration.ofDays(7)),
                ban("198.51.100.5", "10 échecs en 1 h", Duration.ofDays(7)),
                ban("198.51.100.6", "appareil refusé", Duration.ofDays(7)),
                ban("198.51.100.7", "piège /admin", Duration.ofSeconds(-1)));

        String lines = FirewallExport.lines(inForce, now);

        long week = now.plus(Duration.ofDays(7)).getEpochSecond();
        assertThat(lines.lines()).containsExactly(
                "198.51.100.1 " + week,
                "198.51.100.2 " + now.plus(Duration.ofDays(30)).getEpochSecond(),
                "198.51.100.3 " + week,
                "2001:db8::4 " + week);
    }

    @Test
    void writtenWhenSomethingChangedAndEveryHour(@TempDir Path dir) throws Exception {
        Path file = dir.resolve("bans.txt");
        Instant[] clock = {now};
        FirewallExport export = new FirewallExport(bans, file.toString(), new Clock() {
            @Override
            public ZoneOffset getZone() {
                return ZoneOffset.UTC;
            }

            @Override
            public Clock withZone(java.time.ZoneId zone) {
                return this;
            }

            @Override
            public Instant instant() {
                return clock[0];
            }
        });
        when(bans.findAllByUntilAfter(any())).thenReturn(List.of(ban("198.51.100.1", "piège /.env", Duration.ofDays(7))));

        export.flush();
        assertThat(Files.readString(file)).startsWith("198.51.100.1 ");
        clock[0] = now.plusSeconds(60);
        export.flush();
        verify(bans, times(1)).findAllByUntilAfter(any());

        export.onBan(new IpBans.Changed(ban("198.51.100.1", "piège /.env", Duration.ofDays(7)), false));
        export.flush();
        verify(bans, times(2)).findAllByUntilAfter(any());

        clock[0] = now.plus(Duration.ofMinutes(62));
        export.flush();
        verify(bans, times(3)).findAllByUntilAfter(any());
        assertThat(dir.resolve("bans.txt.tmp")).doesNotExist();
    }

    @Test
    void offWithoutAFileAndAFailureIsOnlyLogged(@TempDir Path dir) {
        new FirewallExport(bans, "", Clock.fixed(now, ZoneOffset.UTC)).flush();
        verify(bans, never()).findAllByUntilAfter(any());

        when(bans.findAllByUntilAfter(any())).thenReturn(List.of());
        new FirewallExport(bans, dir.resolve("missing/dir/bans.txt").toString(), Clock.fixed(now, ZoneOffset.UTC)).flush();
    }
}
