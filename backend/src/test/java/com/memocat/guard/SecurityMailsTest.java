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
import static org.assertj.core.api.Assertions.assertThatThrownBy;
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
                account, ip, "LOCKED".equals(kind) ? "Chrome sur Android" : "Robot (curl)", "ua", null, false, detail);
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

    private static EventDto placed(String kind, String username, String account, String ip, String location,
                                   boolean unusual, Instant at) {
        return new EventDto(2, at, kind, "info", "success", "password", username, account, ip, "MemoChat · Android",
                "ua", location, unusual, null);
    }

    @Test
    void whereWeCameInFromWithDbIpsCredit() {
        SecurityReport.Mail mail = SecurityReport.daily(overview("calm", "Rien à signaler en 24 h"), List.of(
                placed("LOGIN_OK", "lou", "Ilya", "81.2.69.160", "Paris, France", false, now.minusSeconds(7200)),
                placed("LOGIN_OK", "lou", "Ilya", "89.160.20.112", "Berlin, Allemagne", true, now.minusSeconds(3600))),
                List.of(), CANARY, now);
        assertThat(mail.text())
                .contains("06:00 · Ilya · MemoChat · Android · 81.2.69.160 · 📍 Paris, France\n")
                .contains("07:00 · Ilya · MemoChat · Android · 89.160.20.112 · 📍 Berlin, Allemagne · ⚠️ pays inhabituel")
                .contains(SecurityReport.PLACES);
        assertThat(SecurityReport.daily(overview("calm", "Rien à signaler en 24 h"), List.of(), List.of(), CANARY, now).text())
                .as("no place shown, no credit").doesNotContain("DB-IP");
    }

    @Test
    void theReportOfTheWeekToRead() {
        SecurityConsoleService console = mock(SecurityConsoleService.class);
        Instant weekAgo = now.minus(Duration.ofDays(7));
        when(console.overview()).thenReturn(overview("watch", "3 essais repoussés en 24 h · 1 adresse bannie"));
        when(console.totals(weekAgo)).thenReturn(new SecurityReport.Totals(9, 40, 12));
        when(console.since(weekAgo)).thenReturn(List.of(
                placed("LOGIN_OK", "sam", "Anya", "81.2.69.160", "Paris, France", false, now.minus(Duration.ofDays(3))),
                event("UNKNOWN_USER", "refused", "admin", null, "198.51.100.66", null, now.minus(Duration.ofDays(2)))));
        when(console.bans()).thenReturn(List.of());
        SecurityAlerts alerts = new SecurityAlerts(mock(SecurityMail.class), console, CANARY, Clock.fixed(now, ZoneOffset.UTC));

        ConsoleDtos.ReportDto week = alerts.read("7d");

        assertThat(week.period()).isEqualTo("7d");
        assertThat(week.since()).isEqualTo(weekAgo);
        assertThat(week.title()).isEqualTo("🛡️ MemoCat · rapport des 7 derniers jours : vigilance");
        assertThat(week.state()).isEqualTo("watch");
        assertThat(week.figures()).isEqualTo("7 j : 9 entrées · 40 refusés · 12 bloqués · 0 adresse bannie");
        assertThat(week.counts()).containsExactly(new ConsoleDtos.Count("Réussies", 9, "ok"),
                new ConsoleDtos.Count("Refusées", 40, "refused"), new ConsoleDtos.Count("Bloquées", 12, "blocked"));
        assertThat(week.sections()).extracting(ConsoleDtos.ReportSection::title)
                .containsExactly("🔑 Qui est entré", "🌀 Repoussé", "🚫 Adresses bannies en ce moment", "🧱 Les portes");
        assertThat(week.sections().get(0).lines()).containsExactly("1 déc. 08:00 · Anya · MemoChat · Android · 81.2.69.160 · 📍 Paris, France");
        assertThat(week.sections().get(1).lines()).containsExactly(
                "198.51.100.66 · 1 essai · Robot (curl) · noms : admin · dernier le 2 déc. 08:00");
        assertThat(week.footer()).endsWith(SecurityReport.PLACES);
    }

    @Test
    void theReportOfTheDayToReadByDefault() {
        SecurityConsoleService console = mock(SecurityConsoleService.class);
        when(console.overview()).thenReturn(overview("calm", "Rien à signaler en 24 h"));
        when(console.totals(any())).thenReturn(new SecurityReport.Totals(1, 0, 0));
        SecurityAlerts alerts = new SecurityAlerts(mock(SecurityMail.class), console, CANARY, Clock.fixed(now, ZoneOffset.UTC));

        ConsoleDtos.ReportDto day = alerts.read(null);

        assertThat(day.period()).isEqualTo("24h");
        assertThat(day.since()).isEqualTo(now.minus(Duration.ofDays(1)));
        assertThat(day.title()).isEqualTo("🛡️ MemoCat · rapport du vendredi 4 décembre : calme");
        assertThat(day.figures()).startsWith("24 h : 1 entrée · 0 refusé");
        assertThatThrownBy(() -> alerts.read("1y")).isInstanceOf(com.memocat.web.ContentValidationException.class);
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
    void eachAlertIsToldInFullPlainWordsThenTechnicalDetails() {
        EventDto help = new EventDto(41, now, "HELP_ASKED", "warning", "blocked", "device", "sam", "Anya", "81.40.3.9",
                "MemoChat · Android", "Mozilla/5.0 <b>x</b>", "Séville, Espagne", false, "adresse bannie · MemoChat · Android");

        SecurityReport.Alert a = SecurityReport.alertOf(help, CANARY);

        assertThat(a.urgent()).as("someone waits to come in").isTrue();
        assertThat(a.headline()).isEqualTo("08:00 · Anya veut entrer, bloquée (adresse bannie) : décide dans MemoChat");
        assertThat(a.meaning()).contains("le bon mot de passe").contains("adresse bannie");
        assertThat(a.todo()).contains("Laisser entrer").contains("10 minutes");
        assertThat(a.details()).contains("Quand : vendredi 4 décembre 2026 à 08:00:00 (Atlantic/Canary)",
                "Compte : Anya (nom tapé « sam »)", "Adresse IP : 81.40.3.9 · 📍 Séville, Espagne",
                "Appareil : MemoChat · Android", "Événement n°41 · HELP_ASKED · porte « device » · warning");

        SecurityReport.Mail mail = SecurityReport.alert(List.of(a), CANARY, now);
        assertThat(mail.subject()).isEqualTo("🔐 MemoCat · entrée à décider · 08:00");
        assertThat(mail.text()).contains("Ce que ça veut dire : ").contains("Que faire : ").contains("Détails techniques :")
                .contains(SecurityReport.PLACES);
        assertThat(mail.html()).contains("Mozilla/5.0 &lt;b&gt;x&lt;/b&gt;").doesNotContain("<b>x</b>");

        assertThat(SecurityReport.alertOf(event("UNKNOWN_USER", "refused", "admin", null, "1.1.1.1", null, now), CANARY))
                .as("a robot's try: no alert").isNull();
        EventDto refused = new EventDto(42, now, "HELP_ASKED", "warning", "blocked", "device", "sam", "Anya", "81.40.3.9",
                "MemoChat · Android", "ua", null, false, "mot de passe refusé 2 fois · MemoChat · Android");
        assertThat(SecurityReport.alertOf(refused, CANARY).headline())
                .isEqualTo("08:00 · Anya n'arrive pas à entrer (mot de passe refusé 2 fois) : décide dans MemoChat");
    }

    @Test
    void someoneWaitingToComeInIsMailedAtOnceNotGathered() {
        SecurityMail mail = mock(SecurityMail.class);
        when(mail.enabled()).thenReturn(true);
        SecurityConsoleService console = mock(SecurityConsoleService.class);
        when(console.toDto(any(LoginEvent.class))).thenAnswer(i -> {
            LoginEvent e = i.getArgument(0);
            return new EventDto(1, e.getAt(), e.getKind().name(), "warning", "blocked", "device", "sam", "Anya",
                    e.getIp(), "MemoChat · Android", "ua", null, false, e.getDetail());
        });
        SecurityAlerts alerts = new SecurityAlerts(mail, console, CANARY, Clock.fixed(now, ZoneOffset.UTC));
        alerts.onRecorded(new SecurityJournal.Recorded(new LoginEvent(now, Kind.IP_BANNED, null, null, "198.51.100.1", "curl", "piège /.env")));
        alerts.flush();
        verify(mail, times(1)).send(anyString(), anyString(), anyString());

        alerts.onRecorded(new SecurityJournal.Recorded(new LoginEvent(now, Kind.HELP_ASKED, "sam", 2L, "81.40.3.9", "ua",
                "adresse bannie · MemoChat · Android")));
        alerts.flush(); // the same minute: no gap waited for

        verify(mail, times(2)).send(anyString(), anyString(), anyString());
        verify(mail).send(org.mockito.ArgumentMatchers.startsWith("🔐 MemoCat"), anyString(), anyString());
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
