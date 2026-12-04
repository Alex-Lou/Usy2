package com.memocat.guard;

import com.memocat.guard.ConsoleDtos.BanDto;
import com.memocat.guard.ConsoleDtos.EventDto;
import com.memocat.guard.ConsoleDtos.Gate;
import com.memocat.guard.ConsoleDtos.Overview;
import com.memocat.guard.ConsoleDtos.ReportSection;
import org.springframework.web.util.HtmlUtils;

import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * The words of the security mails: the daily report and the alerts, in plain text and HTML.
 * Everything a visitor chose (a name typed, a path, a user-agent) is escaped in the HTML and
 * never put in a subject. The report is also read in the console (24 h or 7 days), in the same words.
 */
final class SecurityReport {

    record Mail(String subject, String text, String html) {
    }

    /** Ways in over a period: went through, refused, blocked. */
    record Totals(long success, long refused, long blocked) {
    }

    /** A report, before it is a mail: {@code heading}, « vendredi 4 décembre » or « 7 derniers jours ». */
    record Report(String subject, String heading, String figures, List<ReportSection> sections, String footer) {
    }

    static final String FOOTER = "Envoyé par ton serveur, sans intermédiaire. Le détail est dans la console de WuOS.";
    /** DB-IP's licence (CC BY 4.0) asks for it wherever its places are shown. */
    static final String PLACES = "Lieux : IP Geolocation by DB-IP (https://db-ip.com).";

    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("EEEE d MMMM", Locale.FRENCH);
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm", Locale.FRENCH);
    private static final DateTimeFormatter WHEN = DateTimeFormatter.ofPattern("d MMM HH:mm", Locale.FRENCH);

    private SecurityReport() {
    }

    static String stateWord(String state) {
        return switch (state) {
            case "alert" -> "alerte";
            case "watch" -> "vigilance";
            default -> "calme";
        };
    }

    /** The report of the last 24 hours, as a mail: who came in, what was pushed back, the bans, the gates. */
    static Mail daily(Overview o, List<EventDto> day, List<BanDto> bans, ZoneId zone, Instant now) {
        Totals t = new Totals(o.last24h().success(), o.last24h().refused(), o.last24h().blocked());
        return mail(report("24h", o, t, day, bans, zone, now), o);
    }

    /** The report over {@code period} (« 24h » or « 7d »): who came in, what was pushed back, the bans, the gates. */
    static Report report(String period, Overview o, Totals t, List<EventDto> events, List<BanDto> bans, ZoneId zone,
                         Instant now) {
        boolean week = "7d".equals(period);
        DateTimeFormatter at = week ? WHEN : TIME;
        String heading = week ? "7 derniers jours" : DAY.format(now.atZone(zone));
        String subject = "🛡️ MemoCat · " + (week ? "rapport des " : "rapport du ") + heading + " : " + stateWord(o.state());

        List<EventDto> entered = new ArrayList<>();
        List<EventDto> changes = new ArrayList<>();
        Map<String, Repelled> repelled = new LinkedHashMap<>();
        for (EventDto e : events) {
            switch (e.kind()) {
                case "LOGIN_OK" -> entered.add(e);
                case "PASSWORD_CHANGED", "LOGOUT_ALL" -> changes.add(e);
                case "IP_BANNED" -> { }
                default -> {
                    if (!"success".equals(e.result())) {
                        repelled.computeIfAbsent(String.valueOf(e.ip()), ip -> new Repelled(ip, e.device())).add(e);
                    }
                }
            }
        }
        List<BanDto> inForce = bans.stream().filter(BanDto::active).toList();

        String figures = (week ? "7 j : " : "24 h : ") + t.success() + " entrée" + plural(t.success()) + " · "
                + t.refused() + " refusé" + plural(t.refused()) + " · "
                + t.blocked() + " bloqué" + plural(t.blocked()) + " · "
                + inForce.size() + " adresse" + plural(inForce.size()) + " bannie" + plural(inForce.size());

        List<ReportSection> sections = new ArrayList<>();
        sections.add(new ReportSection("🔑 Qui est entré", entered.isEmpty() ? List.of("Personne.")
                : entered.stream().map(e -> at.format(e.at().atZone(zone)) + " · " + who(e) + " · " + e.device()
                + " · " + e.ip() + place(e)).toList()));
        if (!changes.isEmpty()) {
            sections.add(new ReportSection("⚠️ Changements sur vos comptes", changes.stream().map(e -> at.format(e.at().atZone(zone))
                    + " · " + ("PASSWORD_CHANGED".equals(e.kind()) ? "mot de passe de " : "« tout déconnecter » par ")
                    + who(e) + " · " + e.device() + " · " + e.ip() + " : c'était vous ?").toList()));
        }
        sections.add(new ReportSection("🌀 Repoussé", repelled.isEmpty() ? List.of("Rien.")
                : repelled.values().stream().map(r -> r.line(zone, week)).toList()));
        sections.add(new ReportSection("🚫 Adresses bannies en ce moment", inForce.isEmpty() ? List.of("Aucune.")
                : inForce.stream().map(b -> b.ip() + " · " + b.reason() + " · jusqu'au " + WHEN.format(b.until().atZone(zone))
                + (b.attempts() > 0 ? " · " + b.attempts() + " essai" + plural(b.attempts()) + " refusé" + plural(b.attempts()) : "")
                + (b.strikes() > 1 ? " · récidive n°" + b.strikes() : "")).toList()));
        sections.add(new ReportSection("🧱 Les portes", o.gates().stream().map(SecurityReport::gate).toList()));

        boolean placed = events.stream().anyMatch(e -> e.location() != null);
        return new Report(subject, heading, figures, sections, placed ? FOOTER + " " + PLACES : FOOTER);
    }

    /** The report, as a mail (plain text and HTML). */
    static Mail mail(Report r, Overview o) {
        StringBuilder text = new StringBuilder();
        StringBuilder html = new StringBuilder();
        html.append("<div style=\"font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:560px;margin:auto;"
                + "color:#1b222a;line-height:1.45\">");
        html.append("<h2 style=\"margin:0 0 4px\">🛡️ MemoCat · ").append(esc(r.heading())).append("</h2>");
        html.append("<p style=\"margin:0 0 14px;padding:10px 12px;border-radius:10px;background:")
                .append(switch (o.state()) {
                    case "alert" -> "#fdecee";
                    case "watch" -> "#fff6e5";
                    default -> "#e9f9f1";
                })
                .append("\"><b>").append(esc(capitalized(stateWord(o.state())))).append("</b> · ").append(esc(o.summary())).append("</p>");
        text.append("MemoCat · ").append(r.heading()).append("\n").append(capitalized(stateWord(o.state()))).append(" · ")
                .append(o.summary()).append("\n\n");

        text.append(r.figures()).append("\n");
        html.append("<p style=\"margin:0 0 14px;color:#5b6b7b\">").append(esc(r.figures())).append("</p>");

        for (ReportSection section : r.sections()) {
            section(text, html, section.title(), section.lines());
        }

        text.append("\n").append(r.footer()).append("\n");
        html.append("<p style=\"margin:18px 0 0;font-size:12px;color:#8a97a5\">").append(esc(r.footer())).append("</p></div>");
        return new Mail(r.subject(), text.toString(), html.toString());
    }

    /** « · 📍 Paris, France », and « · ⚠️ pays inhabituel » when it is one: where one of us came in from. */
    private static String place(EventDto e) {
        return (e.location() == null ? "" : " · 📍 " + e.location()) + (e.unusual() ? " · ⚠️ pays inhabituel" : "");
    }

    /** An alert: the lines gathered since the last one (at most one mail every few minutes). */
    static Mail alert(List<String> lines, ZoneId zone, Instant now) {
        String subject = "⚠️ MemoCat · alerte" + (lines.size() > 1 ? " (" + lines.size() + ")" : "") + " · "
                + TIME.format(now.atZone(zone));
        StringBuilder text = new StringBuilder();
        StringBuilder html = new StringBuilder("<div style=\"font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;"
                + "max-width:560px;margin:auto;color:#1b222a;line-height:1.45\">");
        section(text, html, "⚠️ Il vient de se passer", lines);
        String footer = "Le labyrinthe a déjà réagi. Le détail est dans la console de WuOS.";
        text.append("\n").append(footer).append("\n");
        html.append("<p style=\"margin:18px 0 0;font-size:12px;color:#8a97a5\">").append(esc(footer)).append("</p></div>");
        return new Mail(subject, text.toString(), html.toString());
    }

    static String startLine(Instant at, ZoneId zone) {
        return TIME.format(at.atZone(zone)) + " · le serveur MemoCat a démarré (mise à jour ou redémarrage)";
    }

    /** One alert line, or null when this event needs none. */
    static String alertLine(EventDto e, ZoneId zone) {
        String at = TIME.format(e.at().atZone(zone));
        return switch (e.kind()) {
            case "PASSWORD_CHANGED" -> at + " · mot de passe de " + who(e) + " changé · " + e.device() + " · " + e.ip()
                    + " : c'était vous ?";
            case "LOGOUT_ALL" -> at + " · " + who(e) + " a déconnecté tous ses appareils · " + e.device() + " · " + e.ip()
                    + " : c'était vous ?";
            case "LOCKED" -> e.account() == null ? null
                    : at + " · compte de " + who(e) + " verrouillé : quelqu'un insiste (dernière adresse " + e.ip() + ")";
            case "IP_BANNED" -> at + " · adresse " + e.ip() + " bannie : " + e.detail();
            case "DEVICE_PENDING" -> at + " · un appareil inconnu a donné le bon mot de passe de " + who(e) + " · "
                    + e.detail() + " · " + e.ip() + " : validez-le ou refusez-le dans l'app";
            case "DEVICE_APPROVED" -> at + " · nouvel appareil de confiance pour " + who(e) + " · " + e.detail()
                    + " · " + e.ip();
            case "DEVICE_REFUSED" -> at + " · appareil refusé pour " + who(e) + " (" + e.detail() + ") · " + e.ip()
                    + " : son mot de passe est connu, changez-le";
            case "DEVICE_REMOVED" -> at + " · " + who(e) + " a retiré l'appareil « " + e.detail() + " » : c'était vous ?";
            default -> null;
        };
    }

    private static String gate(Gate g) {
        String mark = switch (g.status()) {
            case "warn" -> "🟠";
            case "off" -> "⚪";
            default -> "🟢";
        };
        return mark + " " + g.name() + " · " + g.figure();
    }

    private static String who(EventDto e) {
        return e.account() != null ? e.account() : e.username() != null ? "« " + e.username() + " »" : "?";
    }

    private static void section(StringBuilder text, StringBuilder html, String title, List<String> lines) {
        text.append("\n").append(title).append("\n");
        html.append("<h3 style=\"margin:16px 0 6px;font-size:15px\">").append(esc(title)).append("</h3><ul style=\"margin:0;padding-left:18px\">");
        for (String line : lines) {
            text.append("- ").append(line).append("\n");
            html.append("<li style=\"margin:2px 0\">").append(esc(line)).append("</li>");
        }
        html.append("</ul>");
    }

    private static String esc(String s) {
        return s == null ? "" : HtmlUtils.htmlEscape(s, "UTF-8");
    }

    private static String capitalized(String s) {
        return s.isEmpty() ? s : Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }

    private static String plural(long n) {
        return n > 1 ? "s" : "";
    }

    /** What one address tried in the day. */
    private static final class Repelled {
        final String ip;
        final String device;
        int tries;
        final Set<String> names = new LinkedHashSet<>();
        final Set<String> traps = new LinkedHashSet<>();
        Instant last;

        Repelled(String ip, String device) {
            this.ip = ip;
            this.device = device;
        }

        void add(EventDto e) {
            tries++;
            if (e.username() != null && names.size() < 5) {
                names.add(e.username());
            }
            if ("TRAP".equals(e.kind()) && e.detail() != null && traps.size() < 3) {
                traps.add(e.detail());
            }
            if (last == null || e.at().isAfter(last)) {
                last = e.at();
            }
        }

        String line(ZoneId zone, boolean week) {
            StringBuilder s = new StringBuilder(ip).append(" · ").append(tries).append(" essai").append(plural(tries))
                    .append(" · ").append(device);
            if (!names.isEmpty()) {
                s.append(" · noms : ").append(String.join(", ", names));
            }
            if (!traps.isEmpty()) {
                s.append(" · pièges : ").append(String.join(", ", traps));
            }
            return s.append(week ? " · dernier le " + WHEN.format(last.atZone(zone)) : " · dernier à " + TIME.format(last.atZone(zone)))
                    .toString();
        }
    }
}
