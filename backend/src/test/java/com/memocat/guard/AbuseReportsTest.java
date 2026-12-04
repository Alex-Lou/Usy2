package com.memocat.guard;

import com.memocat.auth.IpBans;
import com.memocat.domain.IpBan;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;

class AbuseReportsTest {

    private final Instant now = Instant.parse("2026-12-04T10:00:00Z");

    private IpBan ban(String reason) {
        return new IpBan("198.51.100.7", now, now.plus(Duration.ofDays(7)), 1, reason);
    }

    @Test
    void onlyRobotsAreReported() {
        assertThat(AbuseReports.reportFor("piège /wp-login.php").categories()).isEqualTo("19,21");
        assertThat(AbuseReports.reportFor("faux identifiant (connexion)").categories()).isEqualTo("15,21");
        assertThat(AbuseReports.reportFor("compte-leurre « admin »").categories()).isEqualTo("18,21");
        assertThat(AbuseReports.reportFor("12 échecs en 1 h").categories()).isEqualTo("18,21");
        assertThat(AbuseReports.reportFor("appareil refusé")).as("may be one of us").isNull();
        assertThat(AbuseReports.reportFor("liste noire mondiale")).as("already known").isNull();
        assertThat(AbuseReports.reportFor(null)).isNull();
    }

    @Test
    void nothingOfOursLeavesTheServer() {
        String form = AbuseReports.form("198.51.100.7", AbuseReports.reportFor("compte-leurre « lou »"));
        assertThat(form).startsWith("categories=18%2C21&comment=").endsWith("&ip=198.51.100.7");
        assertThat(form).doesNotContain("lou").doesNotContain("memocat");
        assertThat(AbuseReports.form("198.51.100.7", AbuseReports.reportFor("piège /wp-admin/secret")))
                .doesNotContain("wp-admin");
    }

    @Test
    void onceADayAtMost() {
        IpBan ban = ban("piège /.env");
        assertThat(AbuseReports.recentlyReported(ban, now)).isFalse();
        ban.reported(now.minus(Duration.ofHours(3)));
        assertThat(AbuseReports.recentlyReported(ban, now)).isTrue();
        ban.reported(now.minus(Duration.ofHours(25)));
        assertThat(AbuseReports.recentlyReported(ban, now)).isFalse();
    }

    @Test
    void offWithoutAKeyNothingIsSent() {
        IpBans bans = mock(IpBans.class);
        AbuseReports off = new AbuseReports(bans, "", Clock.fixed(now, ZoneOffset.UTC));
        assertThat(off.enabled()).isFalse();
        off.onBan(new IpBans.Changed(ban("piège /.env"), true));
        verifyNoInteractions(bans);
        assertThat(new AbuseReports(bans, "not a key!", Clock.systemUTC()).enabled()).isFalse();
        assertThat(new AbuseReports(bans, "a".repeat(80), Clock.systemUTC()).enabled()).isTrue();
    }
}
