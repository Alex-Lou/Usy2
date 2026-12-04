package com.memocat.guard;

import com.memocat.auth.SecurityJournal;
import com.memocat.domain.LoginEvent;
import com.memocat.domain.LoginEvent.Kind;
import com.memocat.guard.ConsoleDtos.BanDto;
import com.memocat.guard.ConsoleDtos.EventDto;
import com.memocat.guard.ConsoleDtos.Gate;
import com.memocat.guard.ConsoleDtos.Last24h;
import com.memocat.guard.ConsoleDtos.Now;
import com.memocat.guard.ConsoleDtos.Overview;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** The security mails: their words, how alerts are gathered, where they go. */
class SecurityMailsTest {

    private static final ZoneId CANARY = ZoneId.of("Atlantic/Canary");
    private final Instant now = Instant.parse("2026-12-04T08:00:00Z");

    private static EventDto event(String kind, String result, String username, String account, String ip, String detail,
                                  Instant at) {
        return new EventDto(1, at, kind, "LOGIN_OK".equals(kind) ? "info" : "warning", result, "password", username,
                account, ip, "LOCKED".equals(kind) ? "Chrome sur Android" : "Robot (curl)", "ua", detail);
    }

    private Overview overview(String state, String summary) {
        return new Overview(state, summary, now, new Last24h(2, 3, 1), 4, new Now(1, 0, null, null),
                List.of(new Gate("tunnel", "Tunnel chiffré", "…", "on", "actif"),
                        new Gate("device", "Appareils de confiance", "…", "off", "bientôt")));
    }

    @Test
    void theMorningReport() {
        List<EventDto> day = List.of(
                event("LOGIN_OK", "success", "lou", "Ilya", "203.0.113.10", null, now.minusSeconds(3600)),
                event("UNKNOWN_USER", "refused", "admin", null, "198.51.100.66", null, now.minusSeconds(600)),
                event("UNKNOWN_USER", "refused", "<script>alert(1)</script>", null, "198.51.100.66", null, now.minusSeconds(500)),
                event("TRAP", "blocked", null, null, "198.51.100.66", "/wp-login.php", now.minusSeconds(400)),
                event("IP_BANNED", "blocked", null, null, "198.51.100.66", "piège /wp-login.php", now.minusSeconds(400)));
        List<BanDto> bans = List.of(new BanDto("198.51.100.66", now.minusSeconds(400), now.plus(Duration.ofDays(7)),
                "piège /wp-login.php", 1, 4, 1, true, null), new BanDto("192.0.2.1", now.minusSeconds(9_000_000),
                now.minusSeconds(8_000_000), "10 échecs en 1 h", 10, 0, 1, false, null));

        SecurityReport.Mail mail = SecurityReport.daily(overview("watch", "3 essais repoussés en 24 h · 1 adresse bannie"),
                day, bans, CANARY, now);

        assertThat(mail.subject()).isEqualTo("🛡️ MemoCat · rapport du vendredi 4 décembre : vigilance");
        assertThat(mail.text())
                .contains("Vigilance · 3 essais repoussés en 24 h · 1 adresse bannie")
                .contains("07:00 · Ilya · Robot (curl) · 203.0.113.10")
                .contains("198.51.100.66 · 3 essais · Robot (curl) · noms : admin, <script>alert(1)</script> · pièges : /wp-login.php")
                .contains("198.51.100.66 · piège /wp-login.php · jusqu'au 11 déc. 08:00 · 4 essais refusés")
                .contains("🟢 Tunnel chiffré · actif")
                .contains("⚪ Appareils de confiance · bientôt")
                .doesNotContain("192.0.2.1");
        assertThat(mail.html())
                .contains("&lt;script&gt;alert(1)&lt;/script&gt;")
                .doesNotContain("<script>");
    }

    @Test
    void aQuietDay() {
        SecurityReport.Mail mail = SecurityReport.daily(overview("calm", "Rien à signaler en 24 h"), List.of(), List.of(),
                CANARY, now);
        assertThat(mail.subject()).endsWith(": calme");
        assertThat(mail.text()).contains("Personne.").contains("Rien.").contains("Aucune.");
    }

    @Test
    void whatCallsForAnAlert() {
        assertThat(SecurityReport.alertLine(event("PASSWORD_CHANGED", "success", "sam", "Anya", "203.0.113.20", null, now), CANARY))
                .isEqualTo("08:00 · mot de passe de Anya changé · Robot (curl) · 203.0.113.20 : c'était vous ?");
        assertThat(SecurityReport.alertLine(event("LOCKED", "blocked", "sam", "Anya", "198.51.100.7", null, now), CANARY))
                .isEqualTo("08:00 · compte de Anya verrouillé : quelqu'un insiste (dernière adresse 198.51.100.7)");
        assertThat(SecurityReport.alertLine(event("LOCKED", "blocked", "admin", null, "198.51.100.7", null, now), CANARY))
                .as("a robot's guess").isNull();
        assertThat(SecurityReport.alertLine(event("IP_BANNED", "blocked", null, null, "198.51.100.66", "piège /.env", now), CANARY))
                .isEqualTo("08:00 · adresse 198.51.100.66 bannie : piège /.env");
        assertThat(SecurityReport.alertLine(event("LOGIN_FAILED", "refused", "sam", "Anya", "198.51.100.7", null, now), CANARY))
                .isNull();
        assertThat(SecurityReport.alertLine(event("LOGIN_OK", "success", "sam", "Anya", "198.51.100.7", null, now), CANARY))
                .isNull();
    }

    @Test
    void alertsAreGatheredOneMailEveryTenMinutesAtMost() {
        Instant[] clock = {now};
        SecurityMail mail = mock(SecurityMail.class);
        when(mail.enabled()).thenReturn(true);
        SecurityConsoleService console = mock(SecurityConsoleService.class);
        when(console.toDto(any(LoginEvent.class))).thenAnswer(i -> {
            LoginEvent e = i.getArgument(0);
            return event(e.getKind().name(), "blocked", null, null, e.getIp(), e.getDetail(), e.getAt());
        });
        SecurityAlerts alerts = new SecurityAlerts(mail, console, CANARY, new Clock() {
            @Override
            public ZoneOffset getZone() {
                return ZoneOffset.UTC;
            }

            @Override
            public Clock withZone(ZoneId zone) {
                return this;
            }

            @Override
            public Instant instant() {
                return clock[0];
            }
        });
        java.util.function.Consumer<String> ban = ip -> alerts.onRecorded(new SecurityJournal.Recorded(
                new LoginEvent(clock[0], Kind.IP_BANNED, null, null, ip, "curl", "piège /.env")));

        ban.accept("198.51.100.1");
        ban.accept("198.51.100.2");
        alerts.onRecorded(new SecurityJournal.Recorded(new LoginEvent(clock[0], Kind.UNKNOWN_USER, "x", null, "1.1.1.1", "curl")));
        assertThat(alerts.pending()).hasSize(2);
        alerts.flush();
        verify(mail, times(1)).send(org.mockito.ArgumentMatchers.startsWith("⚠️ MemoCat · alerte (2)"), anyString(), anyString());

        clock[0] = clock[0].plus(Duration.ofMinutes(3));
        ban.accept("198.51.100.3");
        alerts.flush();
        verify(mail, times(1)).send(anyString(), anyString(), anyString());
        clock[0] = clock[0].plus(Duration.ofMinutes(7));
        alerts.flush();
        verify(mail, times(2)).send(anyString(), anyString(), anyString());
        assertThat(alerts.pending()).isEmpty();
    }

    @Test
    void noAddressNoMail() {
        SecurityMail off = new SecurityMail("", "memocat.fr", "", 25);
        assertThat(off.enabled()).isFalse();
        assertThat(off.send("s", "t", "h")).isFalse();
        assertThat(new SecurityMail("me@example.org", "", "", 25).enabled()).isFalse();
        assertThat(new SecurityMail("me@example.org", "memocat.fr", "", 25).enabled()).isTrue();

        SecurityMail mail = mock(SecurityMail.class);
        when(mail.enabled()).thenReturn(false);
        SecurityAlerts alerts = new SecurityAlerts(mail, mock(SecurityConsoleService.class), CANARY, Clock.fixed(now, ZoneOffset.UTC));
        alerts.onStart();
        alerts.flush();
        assertThat(alerts.sendReport()).isFalse();
        verify(mail, never()).send(anyString(), anyString(), anyString());
    }

    @Test
    void theRecipientsOwnMailServer() {
        assertThat(MxLookup.pick(List.of("20 mailsec.protonmail.ch.", "10 mail.protonmail.ch."))).isEqualTo("mail.protonmail.ch");
        assertThat(MxLookup.pick(List.of("5 mx.example.org"))).isEqualTo("mx.example.org");
        assertThat(MxLookup.pick(List.of("nonsense", ""))).isNull();
        assertThat(MxLookup.pick(List.of())).isNull();
    }
}
