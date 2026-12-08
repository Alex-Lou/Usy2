package com.memocat.push;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import com.memocat.call.CallMissed;
import com.memocat.call.CallRinging;
import com.memocat.chat.ChatMessageSent;
import com.memocat.chat.ThoughtAnswered;
import com.memocat.couple.CoupleActivity;
import com.memocat.couple.EventReminder;
import com.memocat.domain.AppDevice;
import com.memocat.domain.PushSubscription;
import com.memocat.domain.User;
import com.memocat.feed.FeedActivity;
import com.memocat.feed.ReactionAdded;
import com.memocat.push.dto.PushPayload;
import com.memocat.repository.AppDeviceRepository;
import com.memocat.repository.PushSubscriptionRepository;
import com.memocat.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PushNotifierTest {

    @Mock private PushSubscriptionRepository subscriptions;
    @Mock private AppDeviceRepository appDevices;
    @Mock private FcmSender fcm; // off unless a test turns it on
    @Mock private UserRepository users;
    @Mock private WebPushSender sender;
    @Mock private Previews previews; // no excerpt unless a test says so
    @Mock private com.memocat.notification.NotificationService notifications;
    @Mock private com.memocat.chat.ChatReceipts receipts;
    @Mock private com.memocat.chat.ChatQuietService quiet; // 🔕 off unless a test turns it on

    private final PresenceRegistry presence = new PresenceRegistry();
    private final ObjectMapper json = new ObjectMapper();
    private PushNotifier notifier;

    private final User lou = user(1, "lou", "Lou");
    private final User sam = user(2, "sam", "Sam");
    private final PushSubscription phone = new PushSubscription(sam, "https://fcm.googleapis.com/a", "k", "s");
    private final PushSubscription oldLaptop = new PushSubscription(sam, "https://fcm.googleapis.com/b", "k", "s");

    private static User user(long id, String username, String name) {
        User u = new User(username, "hash", name);
        ReflectionTestUtils.setField(u, "id", id);
        return u;
    }

    @BeforeEach
    void setUp() {
        notifier = new PushNotifier(subscriptions, appDevices, users, presence, sender, fcm, previews, notifications, receipts, quiet, json);
        lenient().when(users.findAll()).thenReturn(List.of(lou, sam));
        lenient().when(subscriptions.findByUserIdOrderByCreatedAtAsc(2L)).thenReturn(List.of(phone, oldLaptop));
    }

    private JsonNode sentPayload(PushSubscription device) throws Exception {
        ArgumentCaptor<byte[]> body = ArgumentCaptor.forClass(byte[].class);
        verify(sender).send(eq(device), body.capture(), anyBoolean());
        return json.readTree(body.getValue());
    }

    @Test
    void chatMessageReachesTheOtherPersonsDevicesAndDropsDeadOnes() throws Exception {
        when(sender.send(eq(phone), any(), eq(true))).thenReturn(WebPushSender.Outcome.DELIVERED);
        when(sender.send(eq(oldLaptop), any(), eq(true))).thenReturn(WebPushSender.Outcome.GONE);

        notifier.onChatMessage(new ChatMessageSent(1L, "Lou", 40L));

        JsonNode payload = sentPayload(phone);
        assertThat(payload.get("title").asText()).isEqualTo("MemoCat");
        assertThat(payload.get("body").asText()).isEqualTo("Lou t'a envoyé un message 💬");
        assertThat(payload.get("url").asText()).isEqualTo("/chat");
        verify(subscriptions).delete(oldLaptop);
        verify(subscriptions, never()).delete(phone);
        verify(subscriptions, never()).findByUserIdOrderByCreatedAtAsc(1L); // never notify the sender
    }

    private final AppDevice memoChat = new AppDevice(sam, "token-chat", AppDevice.MEMOCHAT);
    private final AppDevice memoCat = new AppDevice(sam, "token-cat", AppDevice.MEMOCAT);

    /** Sam's apps (Firebase on), every push accepted. */
    private void samHas(AppDevice... apps) {
        lenient().when(fcm.isEnabled()).thenReturn(true);
        lenient().when(appDevices.findByUserIdOrderByCreatedAtAsc(2L)).thenReturn(List.of(apps));
        lenient().when(fcm.send(any(), any(), anyBoolean())).thenReturn(WebPushSender.Outcome.DELIVERED);
        lenient().when(sender.send(any(), any(), anyBoolean())).thenReturn(WebPushSender.Outcome.DELIVERED);
    }

    @Test
    void aMessageRingsOnlyInMemoChatNotAlsoOnTheSite() {
        samHas(memoChat, memoCat); // and the site on two browsers (setUp)

        notifier.onChatMessage(new ChatMessageSent(1L, "Lou", 40L));

        ArgumentCaptor<PushPayload> sent = ArgumentCaptor.forClass(PushPayload.class);
        verify(fcm).send(eq("token-chat"), sent.capture(), eq(true));
        assertThat(sent.getValue()).isEqualTo(new PushPayload("MemoCat", "Lou t'a envoyé un message 💬", "/chat", "chat"));
        verify(fcm, never()).send(eq("token-cat"), any(), anyBoolean());
        verify(sender, never()).send(any(), any(), anyBoolean()); // no second notification from the site
        verify(appDevices, never()).findByUserIdOrderByCreatedAtAsc(1L); // never notify the sender
    }

    @Test
    void aCallRingsOnlyInMemoChatAndItsMissedCallToo() {
        samHas(memoChat, memoCat);

        notifier.onCallRinging(new CallRinging(1L, "Lou", 7L, false));
        notifier.onCallMissed(new CallMissed(1L, "Lou", 7L, false));

        verify(fcm, times(2)).send(eq("token-chat"), any(), anyBoolean());
        verify(fcm, never()).send(eq("token-cat"), any(), anyBoolean());
        verify(sender, never()).send(any(), any(), anyBoolean());
    }

    @Test
    void aMemoChatShowingCallsItselfGetsTheCallAsDataTheOthersANotification() {
        AppDevice native_ = new AppDevice(sam, "token-native", AppDevice.MEMOCHAT);
        native_.setNativeCalls(true);
        samHas(native_, memoChat);
        lenient().when(fcm.sendData(any(), any(), any())).thenReturn(WebPushSender.Outcome.DELIVERED);

        notifier.onCallRinging(new CallRinging(1L, "Lou", 7L, true));

        @SuppressWarnings("unchecked")
        ArgumentCaptor<java.util.Map<String, String>> data = ArgumentCaptor.forClass(java.util.Map.class);
        verify(fcm).sendData(eq("token-native"), data.capture(), eq(PushNotifier.CALL_TTL));
        assertThat(data.getValue()).containsEntry("type", "call").containsEntry("callId", "7").containsEntry("caller", "Lou")
                .containsEntry("video", "true").containsEntry("path", "/messages?call=7");
        verify(fcm, never()).send(eq("token-native"), any(), anyBoolean());
        verify(fcm).send(eq("token-chat"), any(), eq(true)); // an older MemoChat: the plain notification
    }

    @Test
    void aMemoChatShowingMessagesItselfGetsThemAsDataTheOthersANotification() {
        AppDevice native_ = new AppDevice(sam, "token-native", AppDevice.MEMOCHAT);
        native_.setNativeMessages(true);
        samHas(native_, memoChat);
        lenient().when(fcm.sendData(any(), any(), any(), anyBoolean())).thenReturn(WebPushSender.Outcome.DELIVERED);

        notifier.onCallMissed(new CallMissed(1L, "Lou", 7L, false));

        @SuppressWarnings("unchecked")
        ArgumentCaptor<java.util.Map<String, String>> data = ArgumentCaptor.forClass(java.util.Map.class);
        verify(fcm).sendData(eq("token-native"), data.capture(), eq(PushNotifier.MESSAGE_TTL), anyBoolean());
        assertThat(data.getValue()).containsEntry("type", "message").containsKey("title").containsKey("body");
        verify(fcm, never()).send(eq("token-native"), any(), anyBoolean());
        verify(fcm).send(eq("token-chat"), any(), anyBoolean()); // an older MemoChat: the notification Android shows
    }

    @Test
    void someoneWaitingToComeInRingsTheGuardiansMemoChatLikeAnAlarmThenStops() {
        AppDevice native_ = new AppDevice(sam, "token-native", AppDevice.MEMOCHAT);
        native_.setNativeCalls(true);
        samHas(native_, memoChat);
        lenient().when(users.findById(2L)).thenReturn(java.util.Optional.of(sam));
        lenient().when(fcm.sendData(any(), any(), any())).thenReturn(WebPushSender.Outcome.DELIVERED);
        java.time.Instant until = java.time.Instant.now().plus(java.time.Duration.ofMinutes(9));

        notifier.onEntryAsked(new com.memocat.auth.Devices.EntryAsked(12L, 2L, "Anya veut entrer",
                "MemoChat · Android · adresse bannie", until));

        @SuppressWarnings("unchecked")
        ArgumentCaptor<java.util.Map<String, String>> data = ArgumentCaptor.forClass(java.util.Map.class);
        ArgumentCaptor<java.time.Duration> ttl = ArgumentCaptor.forClass(java.time.Duration.class);
        verify(fcm).sendData(eq("token-native"), data.capture(), ttl.capture());
        assertThat(data.getValue()).containsEntry("type", "entry").containsEntry("requestId", "12")
                .containsEntry("title", "Anya veut entrer").containsEntry("until", String.valueOf(until.toEpochMilli()));
        assertThat(ttl.getValue()).as("never longer than the request waits").isLessThanOrEqualTo(java.time.Duration.ofMinutes(9));
        verify(fcm, never()).sendData(eq("token-chat"), any(), any()); // an older MemoChat: the notice only

        notifier.onEntryClosed(new com.memocat.auth.Devices.EntryClosed(12L, 2L));
        verify(fcm).sendData("token-native", java.util.Map.of("type", "entry-stop", "requestId", "12"), PushNotifier.ENTRY_TTL);

        notifier.onEntryAsked(new com.memocat.auth.Devices.EntryAsked(13L, 2L, "x", "y", java.time.Instant.now().minusSeconds(1)));
        verify(fcm, never()).sendData(any(), org.mockito.ArgumentMatchers.argThat(m -> "13".equals(m.get("requestId"))), any());
    }

    @Test
    void aCallThatStopsRingingStopsTheRingOnTheOtherOnesPhones() {
        AppDevice native_ = new AppDevice(sam, "token-native", AppDevice.MEMOCHAT);
        native_.setNativeCalls(true);
        samHas(native_, memoChat);
        lenient().when(fcm.sendData(any(), any(), any())).thenReturn(WebPushSender.Outcome.DELIVERED);

        notifier.onCallChanged(new com.memocat.call.CallChanged(call(7L, "ringing"), true));
        notifier.onCallChanged(new com.memocat.call.CallChanged(call(7L, "ringing"), false));
        verify(fcm, never()).sendData(any(), any(), any()); // still ringing: nothing to stop
        verify(notifications, never()).withdraw(any(), any(), any(), anyBoolean()); // « … t'appelle » still true

        notifier.onCallChanged(new com.memocat.call.CallChanged(call(7L, "ongoing"), false));
        verify(fcm).sendData("token-native", java.util.Map.of("type", "call-stop", "callId", "7"), PushNotifier.CALL_TTL);
        verify(fcm, never()).sendData(eq("token-chat"), any(), any()); // an older one has nothing ringing by itself
        verify(appDevices, never()).findByUserIdOrderByCreatedAtAsc(1L); // the caller's phones are not ringing
        verify(notifications).withdraw(sam, "call", "/messages?call=7", true); // picked up: out of the bell and the shades
    }

    @Test
    void aCallOverLeavesTheBellItsBannersOnlyWhenNotMissed() {
        samHas(memoChat);

        notifier.onCallChanged(new com.memocat.call.CallChanged(call(7L, "declined"), false));
        notifier.onCallChanged(new com.memocat.call.CallChanged(call(8L, "missed"), false));
        notifier.onCallChanged(new com.memocat.call.CallChanged(call(9L, "ended"), false));

        verify(notifications).withdraw(sam, "call", "/messages?call=7", true);
        verify(notifications).withdraw(sam, "call", "/messages?call=8", false); // « Appel manqué » keeps the banner
        verify(notifications).withdraw(sam, "call", "/messages?call=9", false); // after a pick-up: its banner already went
    }

    /** A call message from Lou in that state. */
    private static com.memocat.chat.dto.MessageDto call(long id, String state) {
        com.memocat.auth.dto.UserDto lou = new com.memocat.auth.dto.UserDto(1L, "lou", "Lou", null, "cat", null);
        return new com.memocat.chat.dto.MessageDto(id, lou, null, null, Instant.now(), List.of(), null, null, null, null, null, null,
                "call", List.of(), null, List.of(), false, state, null);
    }

    @Test
    void aDeletedMessagesNotificationGoesOnlyForTheOtherOne() {
        notifier.onMessageDeleted(new com.memocat.chat.MessageService.MessageDeleted(40L, 1L, true));

        verify(notifications).withdrawMessage(sam, 40L, true);
        verify(notifications, never()).withdrawMessage(eq(lou), any(), anyBoolean());
    }

    // 🔕 The sourdine (whoever has it on here; the service keeps it for the guardian alone).

    @Test
    void sourdineAMessageNotifiesNowhereButShowsDeliveredAsAlways() {
        samHas(memoChat, memoCat);
        when(quiet.isMuted(2L)).thenReturn(true);

        notifier.onChatMessage(new ChatMessageSent(1L, "Lou", 40L));

        verify(notifications, never()).record(any(), any(), any(), any(), any()); // not even in the bell
        verify(notifications, never()).publish(any(), any());
        verify(fcm, never()).send(any(), any(), anyBoolean());
        verify(sender, never()).send(any(), any(), anyBoolean());
        verify(receipts).delivered(2L, 40L); // ✓✓ for her, as when it reaches a phone
    }

    @Test
    void sourdineWithNoDeviceAndNotConnectedStaysSentLikeAPhoneOff() {
        when(quiet.isMuted(2L)).thenReturn(true);
        when(subscriptions.findByUserIdOrderByCreatedAtAsc(2L)).thenReturn(List.of());

        notifier.onChatMessage(new ChatMessageSent(1L, "Lou", 40L));

        verify(receipts, never()).delivered(any(), any());
    }

    @Test
    void sourdineWhileLookingSchedulesNoPushLater() {
        java.util.List<Runnable> scheduled = new java.util.ArrayList<>();
        PushNotifier withLater = new PushNotifier(subscriptions, appDevices, users, presence, sender, fcm, previews, notifications, receipts,
                quiet, json, java.time.Clock.systemUTC(), (delay, task) -> scheduled.add(task));
        presence.report("session", "sam", true);
        when(quiet.isMuted(2L)).thenReturn(true);

        withLater.onChatMessage(new ChatMessageSent(1L, "Lou", 40L));

        assertThat(scheduled).isEmpty();
        verify(receipts).delivered(2L, 40L); // connected: it reached his screen
    }

    @Test
    void sourdineSilencesTheWholeConversationButCallsStillRing() {
        samHas(memoChat, memoCat);
        when(quiet.isMuted(2L)).thenReturn(true);

        notifier.onReactionAdded(new ReactionAdded(ReactionAdded.MESSAGE, 1L, "Lou", 2L, "❤️", 40L, null));
        notifier.onCoupleActivity(new CoupleActivity(CoupleActivity.THINKING, 1L, "Lou", null, null));
        notifier.onThoughtAnswered(new ThoughtAnswered(1L, "Lou", 40L));
        verify(notifications, never()).record(any(), any(), any(), any(), any());
        verify(fcm, never()).send(any(), any(), anyBoolean());

        notifier.onCallRinging(new CallRinging(1L, "Lou", 7L, false));
        notifier.onCallMissed(new CallMissed(1L, "Lou", 7L, false));
        verify(fcm, times(2)).send(eq("token-chat"), any(), anyBoolean());
        verify(notifications).record(eq(2L), eq("📞 Lou t'appelle"), any(), any(), eq("call"));
        verify(notifications).record(eq(2L), eq("Appel manqué de Lou"), any(), any(), eq("call"));
    }

    @Test
    void sourdineLeavesTheRestOfMemoCatAsItIs() {
        samHas(memoChat, memoCat);
        lenient().when(quiet.isMuted(2L)).thenReturn(true); // never even asked: none of it is the conversation

        notifier.onFeedActivity(new FeedActivity(FeedActivity.POST, 1L, "Lou", 12L, 1L, null));
        notifier.onReactionAdded(new ReactionAdded(ReactionAdded.COMMENT, 1L, "Lou", 2L, "😂", 41L, 9L));
        notifier.onCoupleActivity(new CoupleActivity(CoupleActivity.NOTE, 1L, "Lou", null, 3L));

        verify(fcm, times(3)).send(eq("token-cat"), any(), anyBoolean());
    }

    @Test
    void aReactionToAMessageRingsInMemoChatToACommentInMemoCat() {
        samHas(memoChat, memoCat);

        notifier.onReactionAdded(new ReactionAdded(ReactionAdded.MESSAGE, 1L, "Lou", 2L, "❤️", 40L, null));
        verify(fcm).send(eq("token-chat"), any(), anyBoolean());
        notifier.onReactionAdded(new ReactionAdded(ReactionAdded.COMMENT, 1L, "Lou", 2L, "😂", 41L, 9L));
        verify(fcm).send(eq("token-cat"), any(), anyBoolean());
        verify(sender, never()).send(any(), any(), anyBoolean());
    }

    @Test
    void theRestRingsInMemoCatNeverInMemoChat() {
        samHas(memoChat, memoCat);

        notifier.onFeedActivity(new FeedActivity(FeedActivity.POST, 1L, "Lou", 12L, 1L, null));
        notifier.onCoupleActivity(new CoupleActivity(CoupleActivity.NOTE, 1L, "Lou", null, 3L));

        verify(fcm, times(2)).send(eq("token-cat"), any(), anyBoolean());
        verify(fcm, never()).send(eq("token-chat"), any(), anyBoolean());
        verify(sender, never()).send(any(), any(), anyBoolean());
    }

    @Test
    void thinkingOfYouRingsInBothOnceEach() {
        samHas(memoChat, memoCat);

        notifier.onCoupleActivity(new CoupleActivity(CoupleActivity.THINKING, 1L, "Lou", null, null));
        notifier.onThoughtAnswered(new ThoughtAnswered(1L, "Lou", 40L));

        verify(fcm, times(2)).send(eq("token-chat"), any(), anyBoolean());
        verify(fcm, times(2)).send(eq("token-cat"), any(), anyBoolean());
        verify(sender, never()).send(any(), any(), anyBoolean());
    }

    @Test
    void thinkingOfYouWithMemoChatAndTheSiteRingsInBoth() {
        samHas(memoChat); // Anya

        notifier.onCoupleActivity(new CoupleActivity(CoupleActivity.THINKING, 1L, "Lou", null, null));

        verify(fcm).send(eq("token-chat"), any(), anyBoolean());
        verify(sender).send(eq(phone), any(), anyBoolean());
    }

    @Test
    void thinkingOfYouWithASingleWayRingsThereOnce() {
        notifier.onCoupleActivity(new CoupleActivity(CoupleActivity.THINKING, 1L, "Lou", null, null));

        verify(sender, times(1)).send(eq(phone), any(), anyBoolean()); // the site only: once, not once per side
    }

    @Test
    void withMemoChatAndTheSiteMemoCatThingsGoToTheSite() {
        samHas(memoChat); // Anya: MemoChat for the messages, the installed site for the rest

        notifier.onFeedActivity(new FeedActivity(FeedActivity.POST, 1L, "Lou", 12L, 1L, null));

        verify(sender).send(eq(phone), any(), anyBoolean());
        verify(sender).send(eq(oldLaptop), any(), anyBoolean());
        verify(fcm, never()).send(any(), any(), anyBoolean());
    }

    @Test
    void withOnlyOneOfThemNothingIsLost() {
        when(subscriptions.findByUserIdOrderByCreatedAtAsc(2L)).thenReturn(List.of());
        samHas(memoChat); // MemoChat only: MemoCat's things come there

        notifier.onFeedActivity(new FeedActivity(FeedActivity.POST, 1L, "Lou", 12L, 1L, null));

        verify(fcm).send(eq("token-chat"), any(), anyBoolean());
    }

    @Test
    void whenTheChosenAppIsUninstalledTheNextPlaceGetsItAtOnce() {
        samHas(memoChat, memoCat);
        when(fcm.send(eq("token-chat"), any(), anyBoolean())).thenReturn(WebPushSender.Outcome.GONE);

        notifier.onChatMessage(new ChatMessageSent(1L, "Lou", 40L));

        verify(appDevices).delete(memoChat);
        verify(fcm).send(eq("token-cat"), any(), anyBoolean()); // then the MemoCat app, not the site as well
        verify(sender, never()).send(any(), any(), anyBoolean());
    }

    @Test
    void aFailureIsNotRetriedElsewhereSoNeverTwice() {
        samHas(memoChat, memoCat);
        when(fcm.send(eq("token-chat"), any(), anyBoolean())).thenReturn(WebPushSender.Outcome.FAILED);

        notifier.onChatMessage(new ChatMessageSent(1L, "Lou", 40L));

        verify(fcm, never()).send(eq("token-cat"), any(), anyBoolean());
        verify(sender, never()).send(any(), any(), anyBoolean());
    }

    @Test
    void eachSideHasItsOrder() {
        List<PushSubscription> site = List.of(phone);
        List<AppDevice> both = List.of(memoCat, memoChat);
        assertThat(PushNotifier.places(PushNotifier.Side.CHAT, site, both)).extracting(PushNotifier.Place::name)
                .containsExactly("memochat", "memocat", "site");
        assertThat(PushNotifier.places(PushNotifier.Side.MEMOCAT, site, both)).extracting(PushNotifier.Place::name)
                .containsExactly("memocat", "site", "memochat");
        assertThat(PushNotifier.places(PushNotifier.Side.CHAT, site, List.of())).extracting(PushNotifier.Place::name)
                .containsExactly("site");
        assertThat(PushNotifier.places(PushNotifier.Side.MEMOCAT, List.of(), List.of())).isEmpty();
    }

    @Test
    void withoutAFirebaseKeyTheAppsAreLeftAlone() {
        when(sender.send(any(), any(), eq(true))).thenReturn(WebPushSender.Outcome.DELIVERED);

        notifier.onChatMessage(new ChatMessageSent(1L, "Lou", 40L));

        verify(appDevices, never()).findByUserIdOrderByCreatedAtAsc(any());
        verify(fcm, never()).send(any(), any(), anyBoolean());
    }

    @Test
    void theTestCountsWhereAMessageWouldRing() {
        assertThat(notifier.test(sam)).isEqualTo(2); // no app: the site, on two browsers
        samHas(memoChat, memoCat);
        assertThat(notifier.test(sam)).isEqualTo(1); // MemoChat only
    }

    @Test
    void aMessageShowsWhoThenWhatTheyWroteAndOpensIt() throws Exception {
        when(previews.message(40L)).thenReturn("On se voit ce soir ?");
        when(sender.send(any(), any(), eq(true))).thenReturn(WebPushSender.Outcome.DELIVERED);

        notifier.onChatMessage(new ChatMessageSent(1L, "Lou", 40L));

        JsonNode payload = sentPayload(phone);
        assertThat(payload.get("title").asText()).isEqualTo("Lou 💬");
        assertThat(payload.get("body").asText()).isEqualTo("On se voit ce soir ?");
        assertThat(payload.get("url").asText()).isEqualTo("/chat?m=40");
        verify(notifications).record(2L, "Lou t'a envoyé un message 💬", "On se voit ce soir ?", "/chat?m=40", "chat");
        verify(notifications, never()).record(eq(1L), any(), any(), any(), any()); // never the sender's own bell
    }

    @Test
    void aCommentShowsItsTextUnderTheSentence() throws Exception {
        when(previews.comment(51L)).thenReturn("Trop beau 😍");
        when(sender.send(any(), any(), eq(true))).thenReturn(WebPushSender.Outcome.DELIVERED);

        notifier.onFeedActivity(new FeedActivity(FeedActivity.COMMENT, 1L, "Lou", 8L, 2L, null, List.of(), 51L, null));

        JsonNode payload = sentPayload(phone);
        assertThat(payload.get("title").asText()).isEqualTo("Lou a commenté ton post 💬");
        assertThat(payload.get("body").asText()).isEqualTo("Trop beau 😍");
    }

    @Test
    void skipsSomeoneAlreadyLookingAtTheApp() {
        presence.report("session", "sam", true);

        notifier.onChatMessage(new ChatMessageSent(1L, "Lou", 40L));

        verify(sender, never()).send(any(), any(), anyBoolean());
        // …but it still goes into the bell, shared by all their devices.
        verify(notifications).record(2L, "Lou t'a envoyé un message 💬", null, "/chat", "chat");
    }

    @Test
    void lookingButStillUnreadALittleLaterRingsAnyway() throws Exception {
        java.util.List<Runnable> scheduled = new java.util.ArrayList<>();
        PushNotifier withLater = new PushNotifier(subscriptions, appDevices, users, presence, sender, fcm, previews, notifications, receipts,
                quiet, json, java.time.Clock.systemUTC(), (delay, task) -> {
                    assertThat(delay).isEqualTo(PushNotifier.UNSEEN_AFTER);
                    scheduled.add(task);
                });
        presence.report("frozen-page", "sam", true); // said "visible", then Android froze it
        when(sender.send(any(), any(), eq(true))).thenReturn(WebPushSender.Outcome.DELIVERED);
        when(receipts.isUnread(40L)).thenReturn(true);

        withLater.onChatMessage(new ChatMessageSent(1L, "Lou", 40L));
        verify(sender, never()).send(any(), any(), anyBoolean()); // not at once: maybe really looking

        scheduled.forEach(Runnable::run); // 15 s later, still not seen
        assertThat(sentPayload(phone).get("tag").asText()).isEqualTo("chat");
        verify(receipts, org.mockito.Mockito.atLeastOnce()).delivered(2L, 40L);
    }

    @Test
    void aTestReachesMyOwnDevicesALittleLaterEvenWhileLooking() throws Exception {
        java.util.List<Runnable> scheduled = new java.util.ArrayList<>();
        PushNotifier withLater = new PushNotifier(subscriptions, appDevices, users, presence, sender, fcm, previews, notifications, receipts,
                quiet, json, java.time.Clock.systemUTC(), (delay, task) -> {
                    assertThat(delay).isEqualTo(PushNotifier.TEST_AFTER);
                    scheduled.add(task);
                });
        presence.report("session", "sam", true); // the test is about the phone: sent anyway
        when(sender.send(any(), any(), eq(true))).thenReturn(WebPushSender.Outcome.DELIVERED);

        assertThat(withLater.test(sam)).isEqualTo(2);
        verify(sender, never()).send(any(), any(), anyBoolean());

        scheduled.forEach(Runnable::run);
        assertThat(sentPayload(phone).get("tag").asText()).isEqualTo("test");
    }

    @Test
    void lookingAndReadMeansNoPushLater() {
        java.util.List<Runnable> scheduled = new java.util.ArrayList<>();
        PushNotifier withLater = new PushNotifier(subscriptions, appDevices, users, presence, sender, fcm, previews, notifications, receipts,
                quiet, json, java.time.Clock.systemUTC(), (delay, task) -> scheduled.add(task));
        presence.report("session", "sam", true);
        when(receipts.isUnread(40L)).thenReturn(false); // seen on screen meanwhile

        withLater.onChatMessage(new ChatMessageSent(1L, "Lou", 40L));
        scheduled.forEach(Runnable::run);

        verify(sender, never()).send(any(), any(), anyBoolean());
    }

    @Test
    void reactionNotifiesOnlyThePostAuthor() throws Exception {
        notifier.onFeedActivity(new FeedActivity(FeedActivity.REACTION, 1L, "Lou", 7L, 1L, "😍")); // Lou's own post
        verify(sender, never()).send(any(), any(), anyBoolean());

        when(sender.send(any(), any(), eq(true))).thenReturn(WebPushSender.Outcome.DELIVERED);
        notifier.onFeedActivity(new FeedActivity(FeedActivity.REACTION, 1L, "Lou", 8L, 2L, "😍")); // Sam's post

        JsonNode payload = sentPayload(phone);
        assertThat(payload.get("body").asText()).isEqualTo("Lou a réagi 😍 à ton post");
        assertThat(payload.get("tag").asText()).isEqualTo("post-8-reactions"); // never replaces a comment
        assertThat(payload.get("url").asText()).isEqualTo("/posts/8"); // opens that very post
    }

    @Test
    void commentSaysWhosePostItIs() throws Exception {
        when(sender.send(any(), any(), eq(true))).thenReturn(WebPushSender.Outcome.DELIVERED);

        notifier.onFeedActivity(new FeedActivity(FeedActivity.COMMENT, 1L, "Lou", 8L, 2L, null));

        assertThat(sentPayload(phone).get("body").asText()).isEqualTo("Lou a commenté ton post 💬");
        assertThat(sentPayload(phone).get("url").asText()).isEqualTo("/posts/8?comments=1"); // with its comments open
    }

    @Test
    void aReplyOrATagSaysSoAndOpensTheVeryComment() throws Exception {
        when(sender.send(any(), any(), eq(true))).thenReturn(WebPushSender.Outcome.DELIVERED);

        notifier.onFeedActivity(new FeedActivity(FeedActivity.COMMENT, 1L, "Lou", 8L, 1L, null, java.util.List.of(2L), 51L, 2L));
        assertThat(sentPayload(phone).get("body").asText()).isEqualTo("Lou a répondu à ton commentaire 💬");
        assertThat(sentPayload(phone).get("url").asText()).isEqualTo("/posts/8?comments=1&comment=51");
    }

    @Test
    void aTagInAPostSaysSo() throws Exception {
        when(sender.send(any(), any(), eq(true))).thenReturn(WebPushSender.Outcome.DELIVERED);

        notifier.onFeedActivity(new FeedActivity(FeedActivity.POST, 1L, "Lou", 8L, 1L, null, java.util.List.of(2L), null, null));
        assertThat(sentPayload(phone).get("body").asText()).isEqualTo("Lou t'a identifié·e dans un post 🏷️");
    }

    @Test
    void reactionsOpenTheVeryMessageOrComment() throws Exception {
        when(sender.send(any(), any(), eq(true))).thenReturn(WebPushSender.Outcome.DELIVERED);

        notifier.onReactionAdded(new ReactionAdded(ReactionAdded.MESSAGE, 1L, "Lou", 2L, "😂", 40L, null));
        JsonNode payload = sentPayload(phone);
        assertThat(payload.get("body").asText()).isEqualTo("Lou a réagi 😂 à ton message");
        assertThat(payload.get("url").asText()).isEqualTo("/chat?m=40");
    }

    @Test
    void commentReactionLinksToTheCommentInItsPost() throws Exception {
        when(sender.send(any(), any(), eq(true))).thenReturn(WebPushSender.Outcome.DELIVERED);

        notifier.onReactionAdded(new ReactionAdded(ReactionAdded.COMMENT, 1L, "Lou", 2L, "❤️", 9L, 8L));
        JsonNode payload = sentPayload(phone);
        assertThat(payload.get("body").asText()).isEqualTo("Lou a réagi ❤️ à ton commentaire");
        assertThat(payload.get("url").asText()).isEqualTo("/posts/8?comments=1&comment=9");
    }

    @Test
    void listNotificationOpensThatList() throws Exception {
        when(sender.send(any(), any(), eq(true))).thenReturn(WebPushSender.Outcome.DELIVERED);

        notifier.onCoupleActivity(new CoupleActivity(CoupleActivity.LIST, 1L, "Lou", "Courses", 3L));
        assertThat(sentPayload(phone).get("url").asText()).isEqualTo("/profile/nous?list=3");
    }

    @Test
    void coupleChangesUseShortNeutralTexts() throws Exception {
        when(sender.send(any(), any(), eq(true))).thenReturn(WebPushSender.Outcome.DELIVERED);

        notifier.onCoupleActivity(new CoupleActivity(CoupleActivity.MOOD, 1L, "Lou", "😴", null));
        assertThat(sentPayload(phone).get("body").asText()).isEqualTo("Lou a changé d'humeur : 😴");
    }

    @Test
    void aNoteShowsItsTextAndOpensTheNousSpace() throws Exception {
        when(previews.note(5L)).thenReturn("Bonne journée mon chat");
        when(sender.send(any(), any(), eq(true))).thenReturn(WebPushSender.Outcome.DELIVERED);

        notifier.onCoupleActivity(new CoupleActivity(CoupleActivity.NOTE, 1L, "Lou", null, 5L));

        JsonNode payload = sentPayload(phone);
        assertThat(payload.get("title").asText()).isEqualTo("Lou t'a laissé un mot 💌");
        assertThat(payload.get("body").asText()).isEqualTo("Bonne journée mon chat");
        assertThat(payload.get("url").asText()).isEqualTo("/profile/nous");
        assertThat(payload.get("tag").asText()).isEqualTo("note");
    }

    @Test
    void aMoodCarriesItsFewWords() throws Exception {
        when(previews.moodLabel(1L)).thenReturn("crevée");
        when(sender.send(any(), any(), eq(true))).thenReturn(WebPushSender.Outcome.DELIVERED);

        notifier.onCoupleActivity(new CoupleActivity(CoupleActivity.MOOD, 1L, "Lou", "😴", null));

        JsonNode payload = sentPayload(phone);
        assertThat(payload.get("title").asText()).isEqualTo("Lou a changé d'humeur : 😴");
        assertThat(payload.get("body").asText()).isEqualTo("crevée");
    }

    @Test
    void aNewDateTellsWhatAndWhenAndOpensIt() throws Exception {
        when(sender.send(any(), any(), eq(true))).thenReturn(WebPushSender.Outcome.DELIVERED);

        notifier.onEventAdded(new com.memocat.couple.EventAdded(4L, 1L, "Lou", "Resto", "🍝",
                java.time.LocalDate.of(2026, 10, 10), LocalTime.of(20, 30)));

        JsonNode payload = sentPayload(phone);
        assertThat(payload.get("title").asText()).isEqualTo("Lou a ajouté une date 📅");
        assertThat(payload.get("body").asText()).isEqualTo("🍝 Resto · sam. 10 oct. à 20h30");
        assertThat(payload.get("url").asText()).isEqualTo("/dates?event=4");
    }

    @Test
    void thinkingOfYouReachesTheOtherPerson() throws Exception {
        when(sender.send(any(), any(), eq(true))).thenReturn(WebPushSender.Outcome.DELIVERED);

        notifier.onCoupleActivity(new CoupleActivity(CoupleActivity.THINKING, 1L, "Lou", null, 42L));

        JsonNode payload = sentPayload(phone);
        assertThat(payload.get("body").asText()).isEqualTo("Lou pense à toi 💭");
        assertThat(payload.get("tag").asText()).isEqualTo("thinking");
        assertThat(payload.get("url").asText()).isEqualTo("/messages?m=42"); // opens the cloud in the conversation
    }

    @Test
    void meTooReachesWhoThoughtOfThem() throws Exception {
        when(sender.send(any(), any(), eq(true))).thenReturn(WebPushSender.Outcome.DELIVERED);

        notifier.onThoughtAnswered(new com.memocat.chat.ThoughtAnswered(1L, "Lou", 70L));

        JsonNode payload = sentPayload(phone);
        assertThat(payload.get("body").asText()).isEqualTo("Lou pense à toi aussi 💞");
        assertThat(payload.get("url").asText()).isEqualTo("/messages?m=70");
    }

    @Test
    void anAnswerToChooseIsHeardWithItsWords() throws Exception {
        when(sender.send(any(), any(), eq(true))).thenReturn(WebPushSender.Outcome.DELIVERED);

        notifier.onThoughtAnswered(new com.memocat.chat.ThoughtAnswered(1L, "Lou", 70L, "Ça me donne le sourire"));

        JsonNode payload = sentPayload(phone);
        assertThat(payload.get("body").asText()).isEqualTo("💭 Lou : Ça me donne le sourire");
        assertThat(payload.get("url").asText()).isEqualTo("/messages?m=70");
    }

    @Test
    void listBurstNotifiesOnceThenAgainAfterAQuietWhile() {
        MutableClock clock = new MutableClock(Instant.parse("2026-09-23T10:00:00Z"));
        PushNotifier throttled = new PushNotifier(subscriptions, appDevices, users, presence, sender, fcm, previews, notifications, receipts, quiet, json, clock);
        when(sender.send(any(), any(), eq(true))).thenReturn(WebPushSender.Outcome.DELIVERED);
        CoupleActivity added = new CoupleActivity(CoupleActivity.LIST, 1L, "Lou", "Courses", 3L);

        throttled.onCoupleActivity(added);
        clock.now = clock.now.plusSeconds(60);
        throttled.onCoupleActivity(added); // same burst: silent
        verify(sender, times(1)).send(eq(phone), any(), eq(true));

        clock.now = clock.now.plus(PushNotifier.LIST_QUIET);
        throttled.onCoupleActivity(added);
        verify(sender, times(2)).send(eq(phone), any(), eq(true));
    }

    @Test
    void checkingItemsOffIsSyncOnly() {
        notifier.onCoupleActivity(new CoupleActivity(CoupleActivity.LIST_CHANGE, 1L, "Lou", "Courses", 3L));
        notifier.onCoupleActivity(new CoupleActivity(CoupleActivity.TOGETHER, 1L, "Lou", null, null));

        verify(sender, never()).send(any(), any(), anyBoolean());
    }

    @Test
    void aResetForBothAsksTheOtherOneAndTellsTheAnswer() throws Exception {
        when(sender.send(any(), any(), eq(true))).thenReturn(WebPushSender.Outcome.DELIVERED);

        notifier.onCoupleActivity(new CoupleActivity(CoupleActivity.NOUS_RESET_ASK, 1L, "Lou", "💗 Tendres & souvenirs", null));
        assertThat(sentPayload(phone).get("body").asText())
                .isEqualTo("Lou propose de repartir de zéro dans 💞 Nous deux (💗 Tendres & souvenirs) : d'accord ?");
    }

    @Test
    void startingOnesOwnAnswersAgainOrTakingBackAProposalIsSyncOnly() {
        notifier.onCoupleActivity(new CoupleActivity(CoupleActivity.NOUS_RESET, 1L, "Lou", "mine", null));
        notifier.onCoupleActivity(new CoupleActivity(CoupleActivity.NOUS_RESET, 1L, "Lou", "cancelled", null));

        verify(sender, never()).send(any(), any(), anyBoolean());
    }

    @Test
    void dateReminderReachesBothEvenWithTheAppOpen() throws Exception {
        PushSubscription louPhone = new PushSubscription(lou, "https://fcm.googleapis.com/c", "k", "s");
        when(subscriptions.findByUserIdOrderByCreatedAtAsc(1L)).thenReturn(List.of(louPhone));
        presence.report("session", "sam", true);

        notifier.onEventReminder(new EventReminder(4L, "Resto", "🍝", LocalTime.of(20, 30)));

        verify(sender).send(eq(louPhone), any(), eq(false));
        JsonNode payload = sentPayload(phone);
        assertThat(payload.get("body").asText()).isEqualTo("Demain : 🍝 Resto à 20h30");
        assertThat(payload.get("url").asText()).isEqualTo("/dates?event=4");
        assertThat(payload.get("tag").asText()).isEqualTo("event-4");
    }

    @Test
    void aMessageAcceptedByTheirPhoneCountsAsReceived() {
        when(sender.send(any(), any(), eq(true))).thenReturn(WebPushSender.Outcome.DELIVERED);

        notifier.onChatMessage(new ChatMessageSent(1L, "Lou", 40L));

        verify(receipts).delivered(2L, 40L);
    }

    @Test
    void aMessageToAnOpenAppCountsAsReceivedWithoutPush() {
        presence.report("session", "sam", true); // looking at the app: no push, but it arrives live

        notifier.onChatMessage(new ChatMessageSent(1L, "Lou", 40L));

        verify(receipts).delivered(2L, 40L);
    }

    @Test
    void nowhereToArriveStaysSent() {
        when(sender.send(any(), any(), eq(true))).thenReturn(WebPushSender.Outcome.FAILED);

        notifier.onChatMessage(new ChatMessageSent(1L, "Lou", 40L));

        verify(receipts, never()).delivered(any(), any());
    }

    @Test
    void whatTheOtherOneDoesWakesTheSleepingPhone() {
        notifier.onFeedActivity(new FeedActivity(FeedActivity.COMMENT, 1L, "Lou", 8L, 2L, null));
        notifier.onCoupleActivity(new CoupleActivity(CoupleActivity.NOTE, 1L, "Lou", null, 5L));

        verify(sender, times(2)).send(eq(phone), any(), eq(true)); // "Urgency: high", never held back by Doze
        verify(sender, never()).send(any(), any(), eq(false));
    }

    private static final class MutableClock extends Clock {
        Instant now;

        MutableClock(Instant now) {
            this.now = now;
        }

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
    }
}
