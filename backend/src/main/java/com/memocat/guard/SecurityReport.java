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

    /**
     * One alert told in full: {@code headline}, what happened in one line; {@code meaning}, what it means
     * in plain words; {@code todo}, what to do; {@code details}, the technical details. {@code urgent}:
     * someone waits to come in (sent at once, not gathered).
     */
    record Alert(String headline, String meaning, String todo, List<String> details, boolean urgent) {
    }

    static final String FOOTER = "Envoyé par ton serveur, sans intermédiaire. Le détail est dans la console de WuOS.";
    /** DB-IP's licence (CC BY 4.0) asks for it wherever its places are shown. */
    static final String PLACES = "Lieux : IP Geolocation by DB-IP (https://db-ip.com).";

    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("EEEE d MMMM", Locale.FRENCH);
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm", Locale.FRENCH);
    private static final DateTimeFormatter WHEN = DateTimeFormatter.ofPattern("d MMM HH:mm", Locale.FRENCH);
    private static final DateTimeFormatter FULL = DateTimeFormatter.ofPattern("EEEE d MMMM yyyy 'à' HH:mm:ss", Locale.FRENCH);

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

    /**
     * An alert mail: the alerts gathered since the last one, each told in full (what happened, what it
     * means, what to do, then the technical details). Someone waiting to come in: « 🔐 » in the subject.
     */
    static Mail alert(List<Alert> alerts, ZoneId zone, Instant now) {
        boolean urgent = alerts.stream().anyMatch(Alert::urgent);
        String subject = (urgent ? "🔐 MemoCat · " : "⚠️ MemoCat · ")
                + (alerts.size() > 1 ? "alerte (" + alerts.size() + ")" : urgent ? "entrée à décider" : "alerte")
                + " · " + TIME.format(now.atZone(zone));
        StringBuilder text = new StringBuilder("⚠️ Il vient de se passer\n");
        StringBuilder html = new StringBuilder("<div style=\"font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;"
                + "max-width:560px;margin:auto;color:#1b222a;line-height:1.45\">"
                + "<h2 style=\"margin:0 0 10px\">⚠️ Il vient de se passer</h2>");
        int n = 0;
        for (Alert a : alerts) {
            n++;
            text.append("\n").append(alerts.size() > 1 ? n + ". " : "").append(a.headline()).append("\n")
                    .append("   Ce que ça veut dire : ").append(a.meaning()).append("\n")
                    .append("   Que faire : ").append(a.todo()).append("\n")
                    .append("   Détails techniques :\n");
            a.details().forEach(d -> text.append("   - ").append(d).append("\n"));
            html.append("<div style=\"margin:0 0 14px;padding:12px 14px;border-radius:12px;border:1px solid #dde3ea;background:")
                    .append(a.urgent() ? "#fff6e5" : "#f7f9fb").append("\">")
                    .append("<p style=\"margin:0 0 6px;font-weight:700\">").append(esc(a.headline())).append("</p>")
                    .append("<p style=\"margin:0 0 4px\"><b>Ce que ça veut dire :</b> ").append(esc(a.meaning())).append("</p>")
                    .append("<p style=\"margin:0 0 8px\"><b>Que faire :</b> ").append(esc(a.todo())).append("</p>")
                    .append("<p style=\"margin:0 0 2px;font-size:12px;color:#5b6b7b\">Détails techniques</p>")
                    .append("<ul style=\"margin:0;padding-left:18px;font-size:12px;color:#5b6b7b\">");
            a.details().forEach(d -> html.append("<li>").append(esc(d)).append("</li>"));
            html.append("</ul></div>");
        }
        boolean placed = alerts.stream().anyMatch(a -> a.details().stream().anyMatch(d -> d.contains("📍")));
        String footer = "Le labyrinthe a déjà réagi. Le détail est dans la console de WuOS." + (placed ? " " + PLACES : "");
        text.append("\n").append(footer).append("\n");
        html.append("<p style=\"margin:18px 0 0;font-size:12px;color:#8a97a5\">").append(esc(footer)).append("</p></div>");
        return new Mail(subject, text.toString(), html.toString());
    }

    static String startLine(Instant at, ZoneId zone) {
        return TIME.format(at.atZone(zone)) + " · le serveur MemoCat a démarré (mise à jour ou redémarrage)";
    }

    static Alert startAlert(Instant at, ZoneId zone) {
        return new Alert(startLine(at, zone),
                "Le serveur de MemoCat vient de (re)démarrer : c'est le cas après chaque mise à jour, ou après une panne.",
                "Rien à faire si une mise à jour vient d'être déployée. Sinon, regarde l'état du serveur.",
                List.of("Quand : " + FULL.format(at.atZone(zone)) + " (" + zone.getId() + ")"), false);
    }

    /** This event told in full, or null when it needs no alert. */
    static Alert alertOf(EventDto e, ZoneId zone) {
        String line = alertLine(e, zone);
        if (line == null) {
            return null;
        }
        String who = who(e);
        String detail = e.detail() == null ? "" : e.detail();
        boolean refused = detail.startsWith("mot de passe refusé");
        String[] said = switch (e.kind()) {
            case "PASSWORD_CHANGED" -> new String[] {
                    "Le mot de passe du compte de " + who + " vient d'être changé. Si c'est l'un de vous, tout va bien.",
                    "Si ce n'est pas vous : quelqu'un connaît le mot de passe. Ouvrez Memo Dash, retirez les appareils inconnus, puis changez le mot de passe."};
            case "LOGOUT_ALL" -> new String[] {
                    who + " a déconnecté tous ses appareils d'un coup (le bouton de la zone rouge).",
                    "Si ce n'est pas vous, changez le mot de passe tout de suite."};
            case "LOCKED" -> new String[] {
                    "Trop de mauvais mots de passe ont été tapés pour le compte de " + who
                            + " : il est verrouillé un moment, même le bon mot de passe ne passe plus depuis un appareil inconnu.",
                    "Si c'est une erreur de frappe, réessayer depuis son propre téléphone suffit (pour Anya, tu recevras une demande pour la laisser entrer). Sinon, quelqu'un essaie de deviner le mot de passe : le verrou s'en charge."};
            case "IP_BANNED" -> new String[] {
                    "Une adresse internet a été bannie : un robot a ouvert un piège, utilisé un faux identifiant ou insisté. Toutes ses demandes s'enlisent maintenant.",
                    "Rien à faire. Si c'est l'adresse de l'un de vous (un téléphone, une box), levez le bannissement dans Memo Dash."};
            case "DEVICE_PENDING" -> new String[] {
                    "Quelqu'un a donné le bon mot de passe de " + who + " depuis un appareil inconnu. Il ne peut pas entrer sans ton accord.",
                    "Si c'est " + who + ", ouvre MemoChat ou Memo Dash et touche le nombre affiché sur son écran (10 minutes). Sinon, refuse : son mot de passe est connu, changez-le."};
            case "DEVICE_APPROVED" -> new String[] {
                    "Un appareil peut entrer sur le compte de " + who + " : il est désormais de confiance.",
                    "Si ce n'était pas voulu, retire-le dans Memo Dash (Appareils)."};
            case "DEVICE_REFUSED" -> new String[] {
                    "Une demande d'entrée sur le compte de " + who + " a été refusée.",
                    "Si quelqu'un d'autre connaissait le bon mot de passe, changez-le."};
            case "DEVICE_REMOVED" -> new String[] {
                    "Un appareil du compte de " + who + " a été retiré : il est déconnecté et devra être validé de nouveau.",
                    "Si ce n'est pas vous, changez le mot de passe."};
            case "HELP_ASKED" -> new String[] {
                    refused
                            ? who + " n'arrive pas à entrer : son mot de passe a été refusé plusieurs fois, depuis son propre téléphone."
                            : who + " essaie d'entrer avec le bon mot de passe, mais une protection l'a bloquée par erreur (" + reasonOf(detail) + ").",
                    "Ouvre MemoChat ou Memo Dash : « Laisser entrer » ou « Refuser ». La demande expire dans 10 minutes."};
            case "LOGIN_HELD" -> new String[] {
                    "Une connexion de " + who + " a été arrêtée à l'entrée, avant même le mot de passe (" + detail + ").",
                    "Si c'est bien " + who + " et que le mot de passe est bon, une demande d'entrée suit (pour Anya). Sinon, rien à faire : c'est un robot qui partage son adresse."};
            default -> new String[] {"Un événement de sécurité.", "Regarde la console de WuOS."};
        };
        boolean urgent = "HELP_ASKED".equals(e.kind()) || "DEVICE_PENDING".equals(e.kind());
        return new Alert(line, said[0], said[1], technical(e, zone), urgent);
    }

    /** « adresse bannie » from « adresse bannie · MemoChat · Android ». */
    private static String reasonOf(String detail) {
        int dot = detail.indexOf(" · ");
        return dot < 0 ? detail : detail.substring(0, dot);
    }

    /** The technical details of one event, for whoever wants them. */
    private static List<String> technical(EventDto e, ZoneId zone) {
        List<String> d = new ArrayList<>();
        d.add("Quand : " + FULL.format(e.at().atZone(zone)) + " (" + zone.getId() + ")");
        if (e.account() != null) {
            d.add("Compte : " + e.account() + (e.username() != null ? " (nom tapé « " + e.username() + " »)" : ""));
        } else if (e.username() != null) {
            d.add("Nom tapé : « " + e.username() + " » (aucun de nos comptes)");
        }
        if (e.ip() != null) {
            d.add("Adresse IP : " + e.ip() + (e.location() != null ? " · 📍 " + e.location() : "")
                    + (e.unusual() ? " · ⚠️ pays inhabituel" : ""));
        }
        if (e.device() != null) {
            d.add("Appareil : " + e.device());
        }
        if (e.userAgent() != null) {
            d.add("User-agent : " + (e.userAgent().length() <= 160 ? e.userAgent() : e.userAgent().substring(0, 160) + "…"));
        }
        if (e.detail() != null) {
            d.add("Détail : " + e.detail());
        }
        d.add("Événement n°" + e.id() + " · " + e.kind() + " · porte « " + e.door() + " » · " + e.severity());
        return d;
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
            case "HELP_ASKED" -> e.detail() != null && e.detail().startsWith("mot de passe refusé")
                    ? at + " · " + who(e) + " n'arrive pas à entrer (" + reasonOf(e.detail()) + ") : décide dans MemoChat"
                    : at + " · " + who(e) + " veut entrer, bloquée (" + reasonOf(String.valueOf(e.detail()))
                    + ") : décide dans MemoChat";
            case "LOGIN_HELD" -> e.account() == null ? null
                    : at + " · " + who(e) + " retenue à l'entrée (" + e.detail() + "), avant le mot de passe";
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
