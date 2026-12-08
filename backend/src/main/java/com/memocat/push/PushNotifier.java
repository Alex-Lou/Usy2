package com.memocat.push;

import tools.jackson.core.JacksonException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import tools.jackson.databind.ObjectMapper;
import com.memocat.call.CallChanged;
import com.memocat.call.CallMissed;
import com.memocat.call.CallRinging;
import com.memocat.chat.ChatMessageSent;
import com.memocat.chat.Cybwuji;
import com.memocat.mojilab.MojilabCode;
import com.memocat.chat.ChatQuietService;
import com.memocat.chat.ChatReceipts;
import com.memocat.chat.ThoughtAnswered;
import com.memocat.couple.CoupleActivity;
import com.memocat.couple.EventAdded;
import com.memocat.couple.EventReminder;
import com.memocat.chat.dto.MessageDto;
import com.memocat.domain.AppDevice;
import com.memocat.domain.Message;
import com.memocat.domain.PushSubscription;
import com.memocat.domain.User;
import com.memocat.feed.FeedActivity;
import com.memocat.feed.ReactionAdded;
import com.memocat.notification.NotificationService;
import com.memocat.push.dto.PushPayload;
import com.memocat.repository.AppDeviceRepository;
import com.memocat.repository.PushSubscriptionRepository;
import com.memocat.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.function.BiConsumer;

/**
 * Turns the other person's activity into notifications, once the change is
 * committed, off the request thread: an entry in their bell (NotificationService,
 * the same on all their devices) and a push on their devices, skipped while
 * they are looking at the app. With something to show (the message, the
 * comment…), the push has the sentence as its title and the excerpt as its body.
 * Everything the other one does is sent "high": a phone asleep (Android Doze)
 * shows it at once instead of when it next wakes; only the date reminder of
 * the evening before can wait.
 */
@Component
public class PushNotifier {

    /** A call's notifications: one at a time (ringing, then missed, replace each other). */
    static final String CALL_TAG = "call";
    /**
     * How long an incoming call may wait to reach a MemoChat that shows it itself (as long as it
     * rings, see CallService): later, it would ring for a call already over.
     */
    static final Duration CALL_TTL = Duration.ofSeconds(45);
    /** A message sent to MemoChat as data (WuOS's bands) waits as long as a notification would: a day. */
    static final Duration MESSAGE_TTL = Duration.ofDays(1);

    private static final Logger log = LoggerFactory.getLogger(PushNotifier.class);

    static final String TITLE = "MemoCat";
    /** Adding several items in a row notifies once, not once per item. */
    static final Duration LIST_QUIET = Duration.ofMinutes(10);
    /** "sam. 12 oct." */
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("EEE d MMM", Locale.FRENCH);

    private final PushSubscriptionRepository subscriptions;
    private final AppDeviceRepository appDevices;
    private final UserRepository users;
    private final PresenceRegistry presence;
    private final WebPushSender sender;
    private final FcmSender fcm;
    private final Previews previews;
    private final NotificationService notifications;
    private final ChatReceipts receipts;
    /** 🔕 The guardian's sourdine: the conversation notifies him nowhere (calls still ring). */
    private final ChatQuietService quiet;
    private final ObjectMapper json;
    private final Clock clock;
    private final Map<Long, Instant> lastListPush = new ConcurrentHashMap<>();
    /** Runs a check a little later (a scheduler in the app, at once in tests). */
    private final BiConsumer<Duration, Runnable> later;

    /**
     * Someone "looking at the app" gets no push for a message, but Android can
     * freeze a page in the background before it says so: still unread after
     * this long, the push goes anyway.
     */
    static final Duration UNSEEN_AFTER = Duration.ofSeconds(15);
    private static final ScheduledExecutorService LATER = Executors.newSingleThreadScheduledExecutor(r -> {
        Thread t = new Thread(r, "push-later");
        t.setDaemon(true);
        return t;
    });

    @Autowired
    public PushNotifier(PushSubscriptionRepository subscriptions, AppDeviceRepository appDevices, UserRepository users,
                        PresenceRegistry presence, WebPushSender sender, FcmSender fcm, Previews previews,
                        NotificationService notifications, ChatReceipts receipts, ChatQuietService quiet,
                        ObjectMapper json) {
        this(subscriptions, appDevices, users, presence, sender, fcm, previews, notifications, receipts, quiet, json,
                Clock.systemUTC());
    }

    PushNotifier(PushSubscriptionRepository subscriptions, AppDeviceRepository appDevices, UserRepository users,
                 PresenceRegistry presence, WebPushSender sender, FcmSender fcm, Previews previews,
                 NotificationService notifications, ChatReceipts receipts, ChatQuietService quiet, ObjectMapper json,
                 Clock clock) {
        this(subscriptions, appDevices, users, presence, sender, fcm, previews, notifications, receipts, quiet, json, clock,
                (delay, task) -> LATER.schedule(task, delay.toMillis(), TimeUnit.MILLISECONDS));
    }

    PushNotifier(PushSubscriptionRepository subscriptions, AppDeviceRepository appDevices, UserRepository users,
                 PresenceRegistry presence, WebPushSender sender, FcmSender fcm, Previews previews,
                 NotificationService notifications, ChatReceipts receipts, ChatQuietService quiet, ObjectMapper json,
                 Clock clock, BiConsumer<Duration, Runnable> later) {
        this.subscriptions = subscriptions;
        this.appDevices = appDevices;
        this.users = users;
        this.presence = presence;
        this.sender = sender;
        this.fcm = fcm;
        this.previews = previews;
        this.notifications = notifications;
        this.receipts = receipts;
        this.quiet = quiet;
        this.json = json;
        this.clock = clock;
        this.later = later;
    }

    @Async(PushConfig.EXECUTOR)
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onFeedActivity(FeedActivity a) {
        String excerpt = null;
        boolean read = false; // read once, only if someone gets notified
        for (User recipient : othersThan(a.actorId())) {
            boolean theirPost = recipient.getId().equals(a.postAuthorId());
            boolean tagged = a.mentionedIds() != null && a.mentionedIds().contains(recipient.getId());
            boolean answered = recipient.getId().equals(a.replyToId());
            String body = switch (a.kind()) {
                case FeedActivity.POST -> a.actorName() + (tagged ? " t'a identifié·e dans un post 🏷️" : " a publié un nouveau post ✨");
                case FeedActivity.COMMENT -> a.actorName() + (answered ? " a répondu à ton commentaire 💬"
                        : tagged ? " t'a identifié·e dans un commentaire 🏷️"
                        : theirPost ? " a commenté ton post 💬" : " a commenté un post 💬");
                case FeedActivity.REACTION -> theirPost ? a.actorName() + " a réagi " + a.emoji() + " à ton post" : null;
                default -> null;
            };
            if (body != null) {
                boolean comment = FeedActivity.COMMENT.equals(a.kind());
                if (!read) {
                    excerpt = comment ? previews.comment(a.commentId()) : previews.post(a.postId());
                    read = true;
                }
                // Opens that very post (with its comments, on that very comment, for a comment).
                String url = "/posts/" + a.postId() + (comment
                        ? "?comments=1" + (a.commentId() == null ? "" : "&comment=" + a.commentId()) : "");
                // A new comment or reaction must not replace an unread one about the same post.
                String tag = comment ? "comment-" + a.commentId()
                        : FeedActivity.REACTION.equals(a.kind()) ? "post-" + a.postId() + "-reactions" : "post-" + a.postId();
                notify(recipient, alert(body, excerpt, url, tag), true);
            }
        }
    }

    /** 🗑️ A message deleted by its sender: the other one's notification of it goes, wherever it shows. */
    @Async(PushConfig.EXECUTOR)
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onMessageDeleted(com.memocat.chat.MessageService.MessageDeleted event) {
        for (User recipient : othersThan(event.senderId())) {
            notifications.withdrawMessage(recipient, event.messageId(), event.unread());
        }
    }

    /** 🕊️ She said « Oui, d'accord » to « Calmer le jeu »: he hears it (the conversation is open again). */
    @Async(PushConfig.EXECUTOR)
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onCalmAccepted(com.memocat.chat.CalmService.CalmAccepted event) {
        users.findById(event.guardianId()).ifPresent(g -> notify(g,
                alert("💚 " + event.name() + " veut bien parler calmement", "/messages", "calm").inChat(), true));
    }

    /**
     * 🕊️ Anya calmed things down: Ilya hears it, besides his screen (asked for: even under the sourdine,
     * like her calls). Not the other way round: she sees his on her screen only.
     */
    @Async(PushConfig.EXECUTOR)
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onCalmStarted(com.memocat.chat.CalmService.CalmStarted event) {
        String text = event.ask() ? "🕊️ " + event.name() + " voudrait parler calmement" : "🕊️ " + event.name() + " a besoin d'un moment de calme";
        users.findById(event.guardianId()).ifPresent(g -> notify(g, alert(text, "/messages", "calm").inChat(), true));
    }

    /** An answer on my « je pense à toi »: I hear it (what was answered), and the link opens that cloud. */
    @Async(PushConfig.EXECUTOR)
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onThoughtAnswered(ThoughtAnswered event) {
        String text = event.words() == null ? event.answererName() + " pense à toi aussi 💞" : "💭 " + event.answererName() + " : " + event.words();
        Alert alert = alert(text, "/messages?m=" + event.messageId(), "thinking").inBoth();
        for (User recipient : othersThan(event.answererId())) {
            if (!hushed(recipient, "thinking")) {
                notify(recipient, alert, true);
            }
        }
    }

    /**
     * A call rings: the other phone too, even with the app open (another page may be on screen).
     * A MemoChat that shows calls itself gets it as data (it rings, with « Répondre » / « Refuser »),
     * the others a plain notification.
     */
    @Async(PushConfig.EXECUTOR)
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onCallRinging(CallRinging event) {
        String text = (event.video() ? "🎥 " : "📞 ") + event.callerName() + " t'appelle" + (event.video() ? " (vidéo)" : "");
        String path = ringingUrl(event.callId());
        Alert alert = alert(text, path, CALL_TAG).inChat().withAppData(Map.of("type", "call", "callId", String.valueOf(event.callId()),
                "caller", event.callerName(), "video", String.valueOf(event.video()), "path", path));
        for (User recipient : othersThan(event.callerId())) {
            send(recipient, alert, true);
        }
    }

    /** Nobody picked up: « Appel manqué » takes the ringing notification's place (same tag). */
    @Async(PushConfig.EXECUTOR)
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onCallMissed(CallMissed event) {
        Alert alert = alert("Appel " + (event.video() ? "vidéo " : "") + "manqué de " + event.callerName(),
                "/messages?m=" + event.callId(), CALL_TAG).inChat();
        for (User recipient : othersThan(event.callerId())) {
            send(recipient, alert, false);
        }
    }

    /** The page a ringing call opens, which also names its « … t'appelle » in the bell. */
    static String ringingUrl(Long callId) {
        return "/messages?call=" + callId;
    }

    /**
     * The call stopped ringing (picked up, declined, given up, missed): the phones ringing for it
     * by themselves stop at once (a missed call then gets its own notification, see onCallMissed),
     * and its « … t'appelle » leaves the bell on every device, with its banners when picked up or declined.
     */
    @Async(PushConfig.EXECUTOR)
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onCallChanged(CallChanged changed) {
        MessageDto call = changed.message();
        if (changed.created() || Message.RINGING.equals(call.callState()) || call.sender() == null) {
            return;
        }
        boolean pickedUpOrDeclined = Message.ONGOING.equals(call.callState()) || Message.DECLINED.equals(call.callState());
        Map<String, String> stop = Map.of("type", "call-stop", "callId", String.valueOf(call.id()));
        for (User recipient : othersThan(call.sender().id())) {
            notifications.withdraw(recipient, CALL_TAG, ringingUrl(call.id()), pickedUpOrDeclined);
            for (AppDevice app : appsOf(recipient)) {
                if (app.hasNativeCalls() && fcm.sendData(app.getFcmToken(), stop, CALL_TTL) == WebPushSender.Outcome.GONE) {
                    appDevices.delete(app);
                }
            }
        }
    }

    @Async(PushConfig.EXECUTOR)
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onChatMessage(ChatMessageSent event) {
        // Like any messaging app: who, then what they wrote.
        String excerpt = previews.message(event.messageId());
        Alert payload = new Alert(event.senderName() + " t'a envoyé un message 💬", excerpt,
                excerpt == null ? "/chat" : "/chat?m=" + event.messageId(), "chat", event.senderName() + " 💬", Side.CHAT, null);
        for (User recipient : othersThan(event.senderId())) {
            if (hushed(recipient, "chat")) {
                // Nothing reaches him, yet ✓✓ shows as always: a phone of his would have had it.
                if (event.messageId() != null && (presence.isConnected(recipient.getUsername()) || hasDevices(recipient))) {
                    receipts.delivered(recipient.getId(), event.messageId());
                }
                continue;
            }
            boolean looking = presence.isLookingAtApp(recipient.getUsername());
            boolean pushed = notify(recipient, payload, true);
            // ✓✓: it reached their app (connected) or their phone (push accepted).
            if (event.messageId() != null && (pushed || presence.isConnected(recipient.getUsername()))) {
                receipts.delivered(recipient.getId(), event.messageId());
            }
            if (looking && event.messageId() != null) {
                // Maybe not really looking (a page frozen in the background): unread a bit later, it rings.
                later.accept(UNSEEN_AFTER, () -> {
                    if (!receipts.isUnread(event.messageId())) {
                        return;
                    }
                    log.info("push tag=chat to={} still unread after {}s: sending anyway", recipient.getUsername(), UNSEEN_AFTER.toSeconds());
                    if (push(recipient, payload, true)) {
                        receipts.delivered(recipient.getId(), event.messageId());
                    }
                });
            }
        }
    }

    /** Only the owner of the message or comment hears about it; the link opens that very one. */
    @Async(PushConfig.EXECUTOR)
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onReactionAdded(ReactionAdded r) {
        boolean message = ReactionAdded.MESSAGE.equals(r.target());
        // A Cybwuji says who and what (« avec Miko (bisou) »); an emoji, itself.
        String how = Cybwuji.isCode(r.emoji()) ? "avec " + Cybwuji.words(r.emoji()) : MojilabCode.isCode(r.emoji()) ? "avec un sticker" : r.emoji();
        String body = r.actorName() + " a réagi " + how + (message ? " à ton message" : " à ton commentaire");
        String url = message ? "/chat?m=" + r.refId() : "/posts/" + r.postId() + "?comments=1&comment=" + r.refId();
        String excerpt = message ? previews.message(r.refId()) : previews.comment(r.refId());
        Alert alert = alert(body, excerpt, url, r.target() + "-reaction-" + r.refId());
        Alert payload = message ? alert.inChat() : alert;
        for (User recipient : othersThan(r.actorId())) {
            if (recipient.getId().equals(r.ownerId()) && !(message && hushed(recipient, payload.tag()))) {
                notify(recipient, payload, true);
            }
        }
    }

    @Async(PushConfig.EXECUTOR)
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onCoupleActivity(CoupleActivity a) {
        if (CoupleActivity.LIST.equals(a.kind())) {
            if (firstInAWhile(a.refId())) {
                for (User recipient : othersThan(a.actorId())) {
                    // Opens that list in the "Nous" space.
                    notify(recipient, alert(a.actorName() + " a mis à jour la liste « " + a.detail() + " »",
                            "/profile/nous?list=" + a.refId(), "list-" + a.refId()), true);
                }
            }
            return;
        }
        Alert payload = switch (a.kind()) {
            // The "Nous" space shows both moods and the notes; "je pense à toi" opens the chat, to answer.
            case CoupleActivity.MOOD -> alert(a.actorName() + " a changé d'humeur : " + a.detail(),
                    previews.moodLabel(a.actorId()), "/profile/nous", "mood");
            case CoupleActivity.NOTE -> alert(a.actorName() + " t'a laissé un mot 💌", previews.note(a.refId()), "/profile/nous", "note");
            case CoupleActivity.THINKING -> alert(a.actorName() + " pense à toi 💭",
                    a.refId() == null ? "/messages" : "/messages?m=" + a.refId(), "thinking").inBoth();
            case CoupleActivity.CROSSWORD -> alert(a.actorName() + " t'attend sur une grille de mots fléchés ✏️",
                    "Grille " + a.detail() + ", à remplir à deux", "/jeux/mots-fleches?partie=" + a.refId(), "crossword-" + a.refId());
            case CoupleActivity.CROSSWORD_DONE -> alert(a.actorName() + " a posé la dernière lettre : grille terminée 🎉",
                    "/jeux/mots-fleches?partie=" + a.refId(), "crossword-" + a.refId());
            case CoupleActivity.PETIT_BAC -> alert(a.actorName() + " te lance un Petit Bac 🎲", a.detail(),
                    "/jeux/petit-bac?partie=" + a.refId(), "petitbac-" + a.refId());
            case CoupleActivity.PETIT_BAC_REVIEW -> alert(a.actorName() + " a rendu sa feuille ✓ À toi de valider ses réponses",
                    a.detail(), "/jeux/petit-bac?partie=" + a.refId(), "petitbac-" + a.refId());
            case CoupleActivity.PETIT_BAC_DONE -> alert(a.actorName() + " a validé : les points de la manche sont tombés 🏁",
                    a.detail(), "/jeux/petit-bac?partie=" + a.refId(), "petitbac-" + a.refId());
            case CoupleActivity.HIDDEN_FOUND -> alert(a.actorName() + " a trouvé ton mot caché 🐾", a.detail(), "hidden-" + a.refId());
            // The photo stays secret until the other one posts theirs: only the theme is told.
            case CoupleActivity.CHALLENGE_POSTED -> alert(a.actorName() + " a relevé le défi photo 📸 À toi !",
                    "« " + a.detail() + " »", "/defi", "challenge");
            case CoupleActivity.CHALLENGE_BOTH -> alert(a.actorName() + " a posté sa photo du défi 📸 Découvrez-les !",
                    "« " + a.detail() + " »", "/defi", "challenge");
            case CoupleActivity.QUIZ_CHALLENGE -> alert(a.actorName() + " te lance un défi quiz 🎯 " + a.detail(),
                    "/jeux/quiz", "quiz-" + a.refId());
            case CoupleActivity.QUIZ_DONE -> alert(a.actorName() + " a relevé ton défi quiz 🏁 Qui a gagné ?",
                    "/jeux/quiz?duel=" + a.refId(), "quiz-" + a.refId());
            case CoupleActivity.NOUS_GUESS -> alert(a.actorName() + " a deviné une de tes réponses 💞",
                    "/jeux/nous?v=results&side=them", "nous-" + a.refId());
            case CoupleActivity.NOUS_RESET_ASK -> alert(a.actorName() + " propose de repartir de zéro dans 💞 Nous deux"
                    + (a.detail() == null ? "" : " (" + a.detail() + ")") + " : d'accord ?", "/jeux/nous", "nous-reset");
            case CoupleActivity.NOUS_RESET -> "accepted".equals(a.detail())
                    ? alert(a.actorName() + " a dit oui : on repart de zéro dans 💞 Nous deux ✨", "/jeux/nous", "nous-reset")
                    : "refused".equals(a.detail())
                    ? alert(a.actorName() + " préfère garder nos réponses de 💞 Nous deux", "/jeux/nous", "nous-reset")
                    : null;
            default -> null; // sync-only changes
        };
        if (payload == null) {
            return;
        }
        boolean conversation = CoupleActivity.THINKING.equals(a.kind());
        for (User recipient : othersThan(a.actorId())) {
            if (!(conversation && hushed(recipient, payload.tag()))) {
                notify(recipient, payload, true);
            }
        }
    }

    /** The longest an entry alarm may ring: as long as its request waits (auth/Devices.WAIT). */
    static final Duration ENTRY_TTL = Duration.ofMinutes(10);

    /**
     * Someone waits to come in (auth/Devices): the guardian's MemoChat rings like an alarm, over
     * everything, until he decides or the request runs out (see EntryNotifier in the app). An older
     * MemoChat ignores it (the notice already went, see onLiveNotice).
     */
    @Async(PushConfig.EXECUTOR)
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onEntryAsked(com.memocat.auth.Devices.EntryAsked e) {
        Duration left = Duration.between(java.time.Instant.now(), e.expiresAt());
        if (left.isNegative() || left.isZero()) {
            return;
        }
        Map<String, String> data = Map.of("type", "entry", "requestId", String.valueOf(e.requestId()),
                "title", e.title(), "body", e.body(), "path", "/",
                "until", String.valueOf(e.expiresAt().toEpochMilli()));
        toGuardianApps(e.guardianId(), data, left.compareTo(ENTRY_TTL) > 0 ? ENTRY_TTL : left);
    }

    /** The request was decided: its alarm stops wherever it rings. */
    @Async(PushConfig.EXECUTOR)
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onEntryClosed(com.memocat.auth.Devices.EntryClosed e) {
        toGuardianApps(e.guardianId(), Map.of("type", "entry-stop", "requestId", String.valueOf(e.requestId())), ENTRY_TTL);
    }

    private void toGuardianApps(long guardianId, Map<String, String> data, Duration ttl) {
        users.findById(guardianId).ifPresent(guardian -> {
            for (AppDevice app : appsOf(guardian)) {
                if (app.hasNativeCalls() && fcm.sendData(app.getFcmToken(), data, ttl) == WebPushSender.Outcome.GONE) {
                    appDevices.delete(app);
                }
            }
        });
    }

    /** ⚡ A live game waits for someone (invitation, pause, nudge): pushed even if urgent enough to wake. */
    @Async(PushConfig.EXECUTOR)
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onLiveNotice(com.memocat.live.LiveEvents.Notice n) {
        users.findById(n.recipientId()).ifPresent(u -> notify(u, alert(n.body(), n.url(), n.tag()), true));
    }

    /** A shared date is tomorrow: both people hear about it, even with the app open. */
    @Async(PushConfig.EXECUTOR)
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onEventReminder(EventReminder r) {
        String body = "Demain : " + (r.emoji() == null ? "" : r.emoji() + " ") + r.title()
                + (r.time() == null ? "" : " à " + String.format("%02dh%02d", r.time().getHour(), r.time().getMinute()));
        Alert payload = alert(body, "/dates?event=" + r.eventId(), "event-" + r.eventId());
        for (User recipient : users.findAll()) {
            send(recipient, payload, false);
        }
    }

    /** A new date on the shared calendar: the other person hears what and when. */
    @Async(PushConfig.EXECUTOR)
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onEventAdded(EventAdded e) {
        String when = e.day().format(DAY) + (e.time() == null ? ""
                : " à " + String.format("%02dh%02d", e.time().getHour(), e.time().getMinute()));
        String what = (e.emoji() == null ? "" : e.emoji() + " ") + e.title() + " · " + when;
        Alert payload = alert(e.actorName() + " a ajouté une date 📅", what,
                "/dates?event=" + e.eventId(), "event-" + e.eventId());
        for (User recipient : othersThan(e.actorId())) {
            notify(recipient, payload, true);
        }
    }

    /**
     * Which side a notification belongs to: the conversation (messages, their reactions, calls)
     * rings in MemoChat, everything else (posts, comments, dates, games…) in MemoCat, and
     * « je pense à toi » in both.
     */
    enum Side { CHAT, MEMOCAT, BOTH }

    /**
     * What to tell: the sentence, an optional excerpt, the page it opens, and a
     * tag (same tag: replaces the previous one, on the phone and in the bell).
     * {@code pushTitle}: another title over the excerpt on the phone (the chat: just the name).
     * {@code appData}: what a MemoChat showing calls itself gets instead (an incoming call).
     */
    private record Alert(String text, String excerpt, String url, String tag, String pushTitle, Side side,
                         Map<String, String> appData) {

        Alert inChat() {
            return new Alert(text, excerpt, url, tag, pushTitle, Side.CHAT, appData);
        }

        Alert inBoth() {
            return new Alert(text, excerpt, url, tag, pushTitle, Side.BOTH, appData);
        }

        Alert withAppData(Map<String, String> data) {
            return new Alert(text, excerpt, url, tag, pushTitle, side, data);
        }

        /** The sentence alone, or as the title over the excerpt when there is one. */
        PushPayload push() {
            return excerpt == null
                    ? new PushPayload(TITLE, text, url, tag)
                    : new PushPayload(pushTitle != null ? pushTitle : text, excerpt, url, tag);
        }
    }

    private static Alert alert(String text, String url, String tag) {
        return new Alert(text, null, url, tag, null, Side.MEMOCAT, null);
    }

    private static Alert alert(String text, String excerpt, String url, String tag) {
        return new Alert(text, excerpt, url, tag, null, Side.MEMOCAT, null);
    }

    private boolean firstInAWhile(Long listId) {
        Instant now = clock.instant();
        Instant previous = lastListPush.put(listId, now);
        return previous == null || !now.isBefore(previous.plus(LIST_QUIET));
    }

    /** 🔕 His sourdine is on: this piece of the conversation notifies him nowhere (said in the log). */
    private boolean hushed(User recipient, String tag) {
        if (!quiet.isMuted(recipient.getId())) {
            return false;
        }
        log.info("push tag={} to={} skipped: sourdine", tag, recipient.getUsername());
        return true;
    }

    /** Somewhere a notification could have reached: a browser or an app of theirs. */
    private boolean hasDevices(User recipient) {
        return !subscriptions.findByUserIdOrderByCreatedAtAsc(recipient.getId()).isEmpty() || !appsOf(recipient).isEmpty();
    }

    private Iterable<User> othersThan(Long actorId) {
        return users.findAll().stream().filter(u -> !u.getId().equals(actorId)).toList();
    }

    /**
     * Into the bell (every device), and a push unless they are looking at the app right now.
     * @return true when a device's push service accepted it
     */
    private boolean notify(User recipient, Alert alert, boolean urgent) {
        record(recipient, alert);
        if (presence.isLookingAtApp(recipient.getUsername())) {
            log.info("push tag={} to={} skipped: looking at the app", alert.tag(), recipient.getUsername());
            return false;
        }
        return push(recipient, alert, urgent);
    }

    /** Into the bell, and a push even with the app open. */
    private void send(User recipient, Alert alert, boolean urgent) {
        record(recipient, alert);
        push(recipient, alert, urgent);
    }

    private void record(User recipient, Alert alert) {
        notifications.publish(recipient.getUsername(), notifications.record(recipient.getId(), alert.text(), alert.excerpt(), alert.url(), alert.tag()));
    }

    /**
     * To one place only (see places), or one per side for « both », never the same place twice:
     * the recipient's devices there, through Firebase (apps) or Web Push (the site, its installed
     * version); the ones gone for good (uninstalled, unsubscribed) are dropped, and when all of a
     * place's are gone, the next place gets it.
     * @return true when at least one device's push service accepted it.
     */
    private boolean push(User recipient, Alert alert, boolean urgent) {
        PushPayload payload = alert.push();
        byte[] bytes;
        try {
            bytes = json.writeValueAsBytes(payload);
        } catch (JacksonException e) {
            throw new IllegalStateException("Cannot serialize push payload", e);
        }
        List<PushSubscription> browsers = subscriptions.findByUserIdOrderByCreatedAtAsc(recipient.getId());
        List<AppDevice> apps = appsOf(recipient);
        int[] tally = new int[3]; // delivered, gone, failed
        List<String> where = new ArrayList<>();
        for (Side side : alert.side() == Side.BOTH ? List.of(Side.CHAT, Side.MEMOCAT) : List.of(alert.side())) {
            for (Place place : places(side, browsers, apps)) {
                if (where.contains(place.name())) {
                    break; // it rang there already, for the other side
                }
                where.add(place.name());
                int[] here = new int[3];
                for (PushSubscription device : place.browsers()) {
                    count(here, sender.send(device, bytes, urgent), () -> subscriptions.delete(device));
                }
                for (AppDevice app : place.apps()) {
                    WebPushSender.Outcome outcome = alert.appData() != null && app.hasNativeCalls()
                            ? fcm.sendData(app.getFcmToken(), alert.appData(), CALL_TTL)
                            : showsMessages(app)
                            ? fcm.sendData(app.getFcmToken(), messageData(payload), MESSAGE_TTL, urgent)
                            : fcm.send(app.getFcmToken(), payload, urgent);
                    count(here, outcome, () -> appDevices.delete(app));
                }
                for (int i = 0; i < 3; i++) {
                    tally[i] += here[i];
                }
                if (here[0] > 0 || here[2] > 0) {
                    break; // reached (or perhaps, after a failure): never a second place for this side
                }
            }
        }
        // One line per decision: when a phone stays silent, the log says where it went.
        log.info("push tag={} to={} where={} delivered={} gone={} failed={}", alert.tag(), recipient.getUsername(),
                where, tally[0], tally[1], tally[2]);
        return tally[0] > 0;
    }

    /** A MemoChat that shows messages itself (for WuOS's bands): they go to it as data. */
    private static boolean showsMessages(AppDevice app) {
        return AppDevice.MEMOCHAT.equals(app.getApp()) && app.hasNativeMessages();
    }

    /** What a notification says, as data for MemoChat's own code (see docs/bandes-wuos.md). */
    static Map<String, String> messageData(PushPayload payload) {
        Map<String, String> data = new HashMap<>();
        data.put("type", "message");
        data.put("title", payload.title() == null ? "" : payload.title());
        data.put("body", payload.body() == null ? "" : payload.body());
        if (payload.url() != null) data.put("url", payload.url());
        if (payload.tag() != null) data.put("tag", payload.tag());
        return data;
    }

    private static void count(int[] tally, WebPushSender.Outcome outcome, Runnable drop) {
        if (outcome == WebPushSender.Outcome.DELIVERED) {
            tally[0]++;
        } else if (outcome == WebPushSender.Outcome.GONE) {
            drop.run();
            tally[1]++;
        } else {
            tally[2]++;
        }
    }

    /** The recipient's apps (MemoChat, MemoCat), none while Firebase is not configured. */
    private List<AppDevice> appsOf(User recipient) {
        return fcm.isEnabled() ? appDevices.findByUserIdOrderByCreatedAtAsc(recipient.getId()) : List.of();
    }

    /** Somewhere a notification can ring: some browsers (the site, its installed version) or some apps of one kind. */
    record Place(String name, List<PushSubscription> browsers, List<AppDevice> apps) {

        int size() {
            return browsers.size() + apps.size();
        }
    }

    /**
     * Where a notification rings, in order: the first place this person has, never two (no double
     * notification). The conversation: MemoChat, else the MemoCat app, else the site; the rest:
     * the MemoCat app, else the site, else MemoChat. So nothing is lost when one is missing.
     */
    static List<Place> places(Side side, List<PushSubscription> browsers, List<AppDevice> apps) { // (CHAT or MEMOCAT)
        Place chat = new Place("memochat", List.of(), apps.stream().filter(a -> AppDevice.MEMOCHAT.equals(a.getApp())).toList());
        Place cat = new Place("memocat", List.of(), apps.stream().filter(a -> AppDevice.MEMOCAT.equals(a.getApp())).toList());
        Place site = new Place("site", browsers, List.of());
        List<Place> order = side == Side.CHAT ? List.of(chat, cat, site) : List.of(cat, site, chat);
        return order.stream().filter(p -> p.size() > 0).toList();
    }

    /** How long a test notification waits: time to leave the app or lock the phone. */
    static final Duration TEST_AFTER = Duration.ofSeconds(10);

    /**
     * 🔔 A test notification to my own devices a little later, looked at or not:
     * checks the whole way to the phone.
     * @return how many devices it will be sent to
     */
    public int test(User me) {
        Alert alert = alert("🔔 Test : les notifications arrivent bien sur ce téléphone.", "/messages", "test").inChat();
        int devices = places(Side.CHAT, subscriptions.findByUserIdOrderByCreatedAtAsc(me.getId()), appsOf(me)).stream()
                .findFirst().map(Place::size).orElse(0);
        later.accept(TEST_AFTER, () -> push(me, alert, true));
        return devices;
    }
}
