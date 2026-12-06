package com.memocat.chat;

import com.memocat.chat.dto.MessageDto;
import com.memocat.domain.Asset;
import com.memocat.domain.Message;
import com.memocat.domain.User;
import com.memocat.repository.AssetRepository;
import com.memocat.repository.MessageRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.ContentValidationException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MessageServiceTest {

    @Mock private MessageRepository messageRepository;
    @Mock private UserRepository userRepository;
    @Mock private AssetRepository assetRepository;
    @Mock private com.memocat.repository.MessageReactionRepository reactionRepository;
    @Mock private com.memocat.repository.MessageExtraAttachmentRepository extraRepository;
    @Mock private ApplicationEventPublisher events;
    @Mock private CalmService calm; // 🕊️ off unless a test turns it on
    @Mock private com.memocat.mojilab.MojilabSentService mojilab;

    @InjectMocks private MessageService messageService;

    @Test
    void sendPersistsValidMessage() {
        User sender = new User("lou", "h", "Lou");
        when(userRepository.findByUsername("lou")).thenReturn(Optional.of(sender));
        when(messageRepository.save(any(Message.class))).thenAnswer(inv -> inv.getArgument(0));

        MessageDto dto = messageService.send("lou", "Coucou 💕", null);

        assertThat(dto.content()).isEqualTo("Coucou 💕");
        assertThat(dto.sender().username()).isEqualTo("lou");
        verify(messageRepository).save(any(Message.class));
        verify(events).publishEvent(new ChatMessageSent(null, "Lou", null));
    }

    @Test
    void calmingThingsDownPausesWritingForBoth() {
        org.mockito.Mockito.doThrow(new com.memocat.web.ForbiddenException(ChatError.CALM_NOT_NOW)).when(calm).requireOpen();

        assertThatThrownBy(() -> messageService.send("lou", "Coucou", null)).isInstanceOf(com.memocat.web.ForbiddenException.class);
        assertThatThrownBy(() -> messageService.edit("sam", 4L, "Pardon")).isInstanceOf(com.memocat.web.ForbiddenException.class);
        assertThatThrownBy(() -> messageService.answerThought("sam", 4L)).isInstanceOf(com.memocat.web.ForbiddenException.class);
        assertThatThrownBy(() -> messageService.sendThought(new User("sam", "h", "Sam"))).isInstanceOf(com.memocat.web.ForbiddenException.class);
        verify(messageRepository, never()).save(any());
        verify(events, never()).publishEvent(any());
    }

    @Test
    void calmingThingsDownTheOneWhoStartedItSeemsAwayNothingIsSeen() {
        User sam = new User("sam", "h", "Anya");
        org.springframework.test.util.ReflectionTestUtils.setField(sam, "id", 2L);
        when(calm.isStartedBy(2L)).thenReturn(true);
        when(userRepository.findByUsername("sam")).thenReturn(Optional.of(sam));

        assertThat(messageService.markRead("sam", 40L)).isNull();
        verify(messageRepository, never()).markReadUpTo(any(), any(), any());
    }

    @Test
    void sendRejectsBlankContent() {
        User sender = new User("lou", "h", "Lou");
        when(userRepository.findByUsername("lou")).thenReturn(Optional.of(sender));

        assertThatThrownBy(() -> messageService.send("lou", "   ", null))
                .isInstanceOf(ContentValidationException.class);
        verify(messageRepository, never()).save(any());
        verify(events, never()).publishEvent(any());
    }

    @Test
    void sendRejectsTooLongContent() {
        User sender = new User("lou", "h", "Lou");
        when(userRepository.findByUsername("lou")).thenReturn(Optional.of(sender));

        assertThatThrownBy(() -> messageService.send("lou", "x".repeat(2001), null))
                .isInstanceOf(ContentValidationException.class);
        verify(messageRepository, never()).save(any());
    }

    private static User user(long id, String username) {
        User u = new User(username, "h", username);
        ReflectionTestUtils.setField(u, "id", id);
        return u;
    }

    @Test
    void aPhotoAloneIsAValidMessage() {
        User lou = user(1, "lou");
        Asset photo = new Asset("k.jpg", "plage.jpg", "image/jpeg", 10, lou);
        ReflectionTestUtils.setField(photo, "id", 7L);
        when(userRepository.findByUsername("lou")).thenReturn(Optional.of(lou));
        when(assetRepository.findById(7L)).thenReturn(Optional.of(photo));
        when(messageRepository.save(any(Message.class))).thenAnswer(inv -> inv.getArgument(0));

        MessageDto dto = messageService.send("lou", "  ", 7L);

        assertThat(dto.content()).isEmpty();
        assertThat(dto.attachment().id()).isEqualTo(7L);
        assertThat(dto.attachment().originalFilename()).isEqualTo("plage.jpg");
    }

    @Test
    void severalPhotosGoTogetherInOrder() {
        User lou = user(1, "lou");
        when(userRepository.findByUsername("lou")).thenReturn(Optional.of(lou));
        for (long id = 11; id <= 13; id++) {
            Asset photo = new Asset("k" + id + ".jpg", "p" + id + ".jpg", "image/jpeg", 10, lou);
            ReflectionTestUtils.setField(photo, "id", id);
            when(assetRepository.findById(id)).thenReturn(Optional.of(photo));
        }
        when(messageRepository.save(any(Message.class))).thenAnswer(inv -> {
            Message m = inv.getArgument(0);
            ReflectionTestUtils.setField(m, "id", 50L);
            return m;
        });

        MessageDto dto = messageService.sendWithFiles("lou", "", java.util.List.of(12L, 11L, 13L, 11L), null, null, null);

        assertThat(dto.attachment().id()).isEqualTo(12L); // the first picked, for older apps
        assertThat(dto.attachments()).extracting(a -> a.id()).containsExactly(12L, 11L, 13L); // all, in order, once
        org.mockito.ArgumentCaptor<com.memocat.domain.MessageExtraAttachment> extra =
                org.mockito.ArgumentCaptor.forClass(com.memocat.domain.MessageExtraAttachment.class);
        verify(extraRepository, org.mockito.Mockito.times(2)).save(extra.capture());
        assertThat(extra.getAllValues()).extracting(e -> e.getAsset().getId()).containsExactly(11L, 13L);
        assertThat(extra.getAllValues()).extracting(e -> e.getPosition()).containsExactly(1, 2);
        assertThat(extra.getAllValues()).extracting(e -> e.getMessageId()).containsOnly(50L);
    }

    @Test
    void elevenFilesAreTooMany() {
        when(userRepository.findByUsername("lou")).thenReturn(Optional.of(user(1, "lou")));
        java.util.List<Long> eleven = java.util.stream.LongStream.rangeClosed(1, 11).boxed().toList();

        assertThatThrownBy(() -> messageService.sendWithFiles("lou", "", eleven, null, null, null))
                .isInstanceOfSatisfying(ContentValidationException.class, e -> {
                    assertThat(e.code()).isEqualTo(ChatError.MESSAGE_TOO_MANY_FILES);
                    assertThat(e.args()).containsExactly(10);
                });
        verify(messageRepository, never()).save(any());
    }

    @Test
    void onlyYourOwnUploadCanBeAttached() {
        User lou = user(1, "lou");
        Asset samsFile = new Asset("k.pdf", "a.pdf", "application/pdf", 10, user(2, "sam"));
        when(userRepository.findByUsername("lou")).thenReturn(Optional.of(lou));
        when(assetRepository.findById(9L)).thenReturn(Optional.of(samsFile));
        when(assetRepository.findById(10L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> messageService.send("lou", "tiens", 9L)).isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> messageService.send("lou", "tiens", 10L)).isInstanceOf(ContentValidationException.class);
        verify(messageRepository, never()).save(any());
    }

    @Test
    void historyCarriesEachMessageReactions() {
        User lou = new User("lou", "h", "Lou");
        org.springframework.test.util.ReflectionTestUtils.setField(lou, "id", 1L);
        Message a = new Message(lou, "coucou", null);
        Message b = new Message(lou, "ça va ?", null);
        org.springframework.test.util.ReflectionTestUtils.setField(a, "id", 10L);
        org.springframework.test.util.ReflectionTestUtils.setField(b, "id", 11L);
        when(messageRepository.findAllByOrderByCreatedAtDesc(any()))
                .thenReturn(new org.springframework.data.domain.PageImpl<>(java.util.List.of(b, a)));
        when(reactionRepository.findByMessageIdInOrderByCreatedAtAsc(java.util.List.of(11L, 10L)))
                .thenReturn(java.util.List.of(new com.memocat.domain.MessageReaction(10L, 2L, "❤️")));

        var page = messageService.history(0, 30);

        assertThat(page.content()).hasSize(2);
        assertThat(page.content().get(0).reactions()).isEmpty();
        assertThat(page.content().get(1).reactions()).extracting("emoji").containsExactly("❤️");
    }

    @Test
    void replyQuotesTheEarlierMessage() {
        User lou = new User("lou", "h", "Lou");
        org.springframework.test.util.ReflectionTestUtils.setField(lou, "id", 1L);
        Message earlier = new Message(lou, "On se voit à 20h ?", null);
        org.springframework.test.util.ReflectionTestUtils.setField(earlier, "id", 5L);
        when(userRepository.findByUsername("lou")).thenReturn(java.util.Optional.of(lou));
        when(messageRepository.findById(5L)).thenReturn(java.util.Optional.of(earlier));
        when(messageRepository.save(any(Message.class))).thenAnswer(inv -> inv.getArgument(0));

        var dto = messageService.send("lou", "Oui !", null, 5L);

        assertThat(dto.replyTo().id()).isEqualTo(5L);
        assertThat(dto.replyTo().senderName()).isEqualTo("Lou");
        assertThat(dto.replyTo().excerpt()).isEqualTo("On se voit à 20h ?");
        assertThat(dto.replyTo().attachment()).isNull();
    }

    @Test
    void replyToAMissingMessageIsRefused() {
        User lou = new User("lou", "h", "Lou");
        when(userRepository.findByUsername("lou")).thenReturn(java.util.Optional.of(lou));
        when(messageRepository.findById(99L)).thenReturn(java.util.Optional.empty());

        org.assertj.core.api.Assertions.assertThatThrownBy(() -> messageService.send("lou", "Oui", null, 99L))
                .isInstanceOf(ContentValidationException.class);
    }

    @Test
    void longQuotesAreShortened() {
        User lou = new User("lou", "h", "Lou");
        Message m = new Message(lou, "x".repeat(500), null);
        assertThat(com.memocat.chat.dto.ReplyPreviewDto.from(m).excerpt()).hasSize(140).endsWith("…");
    }

    @Test
    void quotedVoiceMessageSaysSo() {
        User lou = new User("lou", "h", "Lou");
        com.memocat.domain.Asset voice = new com.memocat.domain.Asset("k.webm", "vocal.webm", "audio/webm", 10, lou);
        assertThat(com.memocat.chat.dto.ReplyPreviewDto.from(new Message(lou, "", voice)).attachment()).isEqualTo("audio");
    }

    @Test
    void aMessageCanBeSentWithABubbleStyleAndAScreenEffect() {
        User sender = new User("lou", "h", "Lou");
        when(userRepository.findByUsername("lou")).thenReturn(Optional.of(sender));
        when(messageRepository.save(any(Message.class))).thenAnswer(inv -> inv.getArgument(0));

        MessageDto dto = messageService.send("lou", "JE T'AIME", null, null, "shout", "hearts");
        assertThat(dto.style()).isEqualTo("shout");
        assertThat(dto.effect()).isEqualTo("hearts");

        MessageDto plain = messageService.send("lou", "coucou", null, null, "", null);
        assertThat(plain.style()).isNull();
        assertThat(plain.effect()).isNull();
    }

    @Test
    void unknownStylesAndEffectsAreRefusedBeforeAnythingIsSaved() {
        assertThatThrownBy(() -> messageService.send("lou", "x", null, null, "scream", null))
                .isInstanceOf(ContentValidationException.class);
        assertThatThrownBy(() -> messageService.send("lou", "x", null, null, null, "<script>"))
                .isInstanceOf(ContentValidationException.class);
        verify(messageRepository, never()).save(any());
    }

    @Test
    void seeingTheConversationMarksTheOtherOnesMessagesRead() {
        User sam = new User("sam", "h", "Sam");
        org.springframework.test.util.ReflectionTestUtils.setField(sam, "id", 2L);
        when(userRepository.findByUsername("sam")).thenReturn(Optional.of(sam));
        when(messageRepository.markReadUpTo(org.mockito.ArgumentMatchers.eq(2L), org.mockito.ArgumentMatchers.eq(40L), any()))
                .thenReturn(3);

        var read = messageService.markRead("sam", 40L);

        assertThat(read.readerId()).isEqualTo(2L);
        assertThat(read.upToId()).isEqualTo(40L);
        assertThat(read.readAt()).isNotNull();
        verify(events).publishEvent(new ConversationRead(2L)); // the bell follows
    }

    @Test
    void nothingNewSeenTellsNothing() {
        User sam = new User("sam", "h", "Sam");
        when(userRepository.findByUsername("sam")).thenReturn(Optional.of(sam));
        when(messageRepository.markReadUpTo(any(), any(), any())).thenReturn(0);

        assertThat(messageService.markRead("sam", 40L)).isNull();
        assertThat(messageService.markRead("sam", null)).isNull();
        verify(events, never()).publishEvent(any());
    }

    @Test
    void unreadCountsOnlyTheOtherOnesUnseenMessages() {
        User sam = new User("sam", "h", "Sam");
        org.springframework.test.util.ReflectionTestUtils.setField(sam, "id", 2L);
        when(userRepository.findByUsername("sam")).thenReturn(Optional.of(sam));
        when(messageRepository.countUnreadFor(2L)).thenReturn(3L);

        assertThat(messageService.unreadCount("sam")).isEqualTo(3L);
    }

    @Test
    void iCanRewriteMyOwnMessageAndItSaysSo() {
        User lou = new User("lou", "h", "Lou");
        org.springframework.test.util.ReflectionTestUtils.setField(lou, "id", 1L);
        Message message = new Message(lou, "Coucou", null);
        when(userRepository.findByUsername("lou")).thenReturn(Optional.of(lou));
        when(messageRepository.findById(9L)).thenReturn(Optional.of(message));

        MessageDto dto = messageService.edit("lou", 9L, "Coucou toi 💕");

        assertThat(dto.content()).isEqualTo("Coucou toi 💕");
        assertThat(dto.editedAt()).isNotNull();
    }

    @Test
    void neverSomeoneElsesMessageNorAnEmptyOne() {
        User lou = new User("lou", "h", "Lou");
        org.springframework.test.util.ReflectionTestUtils.setField(lou, "id", 1L);
        User sam = new User("sam", "h", "Sam");
        org.springframework.test.util.ReflectionTestUtils.setField(sam, "id", 2L);
        when(userRepository.findByUsername("sam")).thenReturn(Optional.of(sam));
        when(userRepository.findByUsername("lou")).thenReturn(Optional.of(lou));
        when(messageRepository.findById(9L)).thenReturn(Optional.of(new Message(lou, "Coucou", null)));

        assertThatThrownBy(() -> messageService.edit("sam", 9L, "piraté"))
                .isInstanceOf(com.memocat.web.ForbiddenException.class);
        assertThatThrownBy(() -> messageService.edit("lou", 9L, "   "))
                .isInstanceOf(com.memocat.web.ContentValidationException.class);
    }

    @Test
    void meTooAnswersTheOthersCloudOnce() {
        User lou = user(1, "lou");
        User sam = user(2, "sam");
        Message cloud = Message.thought(lou);
        ReflectionTestUtils.setField(cloud, "id", 70L);
        when(userRepository.findByUsername("sam")).thenReturn(Optional.of(sam));
        when(messageRepository.findById(70L)).thenReturn(Optional.of(cloud));

        MessageDto answered = messageService.answerThought("sam", 70L);
        java.time.Instant first = answered.answeredAt();
        assertThat(first).isNotNull();
        verify(events).publishEvent(new ThoughtAnswered(2L, "sam", 70L));

        assertThat(messageService.answerThought("sam", 70L).answeredAt()).isEqualTo(first); // again: nothing new
        verify(events, org.mockito.Mockito.times(1)).publishEvent(any(ThoughtAnswered.class));
    }

    @Test
    void anAnswerToChooseIsKeptOnTheCloudAndToldWithItsWords() {
        User lou = user(1, "lou");
        User sam = user(2, "sam");
        Message cloud = Message.thought(lou);
        ReflectionTestUtils.setField(cloud, "id", 72L);
        when(userRepository.findByUsername("sam")).thenReturn(Optional.of(sam));
        when(messageRepository.findById(72L)).thenReturn(Optional.of(cloud));

        MessageDto answered = messageService.answerThought("sam", 72L, "own", " Je file te rejoindre ");

        assertThat(answered.thoughtReply()).isEqualTo("own");
        assertThat(answered.thoughtText()).isEqualTo("Je file te rejoindre");
        verify(events).publishEvent(new ThoughtAnswered(2L, "sam", 72L, "Je file te rejoindre"));

        // Once per cloud: another answer afterwards changes nothing.
        assertThat(messageService.answerThought("sam", 72L, "glad", null).thoughtReply()).isEqualTo("own");
        assertThatThrownBy(() -> messageService.answerThought("sam", 72L, "bisou", null)).isInstanceOf(ContentValidationException.class);
        verify(events, org.mockito.Mockito.times(1)).publishEvent(any(ThoughtAnswered.class));
    }

    @Test
    void onlyTheOtherOneAnswersAndOnlyACloud() {
        User lou = user(1, "lou");
        Message cloud = Message.thought(lou);
        Message words = new Message(lou, "Coucou", null);
        when(userRepository.findByUsername("lou")).thenReturn(Optional.of(lou));
        when(messageRepository.findById(70L)).thenReturn(Optional.of(cloud));
        when(messageRepository.findById(71L)).thenReturn(Optional.of(words));

        assertThatThrownBy(() -> messageService.answerThought("lou", 70L)).isInstanceOf(com.memocat.web.ForbiddenException.class);
        assertThatThrownBy(() -> messageService.answerThought("lou", 71L)).isInstanceOf(ContentValidationException.class);
        verify(events, never()).publishEvent(any(ThoughtAnswered.class));
    }
}
