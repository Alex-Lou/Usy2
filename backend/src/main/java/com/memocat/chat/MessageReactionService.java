package com.memocat.chat;

import com.memocat.chat.dto.MessageReactionDto;
import com.memocat.domain.Message;
import com.memocat.domain.MessageReaction;
import com.memocat.domain.User;
import com.memocat.feed.ReactionAdded;
import com.memocat.mojilab.MojilabSentService;
import com.memocat.repository.MessageReactionRepository;
import com.memocat.repository.MessageRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.CommonError;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ResourceNotFoundException;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

/**
 * Emoji reactions on chat messages, one per person (like WhatsApp): another
 * emoji replaces mine, the same emoji again (or none) removes it.
 */
@Service
public class MessageReactionService {

    private final MessageReactionRepository reactions;
    private final MessageRepository messages;
    private final UserRepository users;
    private final ApplicationEventPublisher events;
    private final CalmService calm;
    /** (⚗) A Mojilab sticker's code is reacted with only by the one who made it. */
    private final MojilabSentService mojilab;

    public MessageReactionService(MessageReactionRepository reactions, MessageRepository messages,
                                  UserRepository users, ApplicationEventPublisher events, CalmService calm,
                                  MojilabSentService mojilab) {
        this.reactions = reactions;
        this.messages = messages;
        this.users = users;
        this.events = events;
        this.calm = calm;
        this.mojilab = mojilab;
    }

    @Transactional
    public MessageReactionsChanged react(String username, Long messageId, String emoji) {
        calm.requireOpen(); // 🕊️ « Calmer le jeu »: nobody reacts meanwhile
        User user = users.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
        Message message = messages.findById(messageId)
                .orElseThrow(() -> new ResourceNotFoundException(ChatError.MESSAGE_NOT_FOUND));
        if (message.getDeletedAt() != null) {
            throw new ContentValidationException(ChatError.REACTION_ON_DELETED); // 🗑️ nothing left to react to
        }
        String wanted = emoji == null || emoji.isBlank() ? null : emoji;
        if (wanted != null && !MessageEmoji.isValid(wanted)) {
            throw new ContentValidationException(ChatError.REACTION_NOT_ALLOWED);
        }
        if (wanted != null) {
            mojilab.requireOwn(user, wanted);
        }

        Optional<MessageReaction> mine = reactions.findByMessageIdAndUserId(messageId, user.getId());
        boolean added = false; // a removal tells nobody
        if (wanted == null || mine.map(r -> r.getEmoji().equals(wanted)).orElse(false)) {
            mine.ifPresent(reactions::delete);
        } else if (mine.isPresent()) {
            mine.get().setEmoji(wanted);
            added = true;
        } else {
            reactions.save(new MessageReaction(messageId, user.getId(), wanted));
            added = true;
        }
        reactions.flush();

        List<MessageReactionDto> now = reactions.findByMessageIdOrderByCreatedAtAsc(messageId).stream()
                .map(MessageReactionDto::from)
                .toList();
        MessageReactionsChanged change = new MessageReactionsChanged(messageId, now);
        events.publishEvent(change);
        Long ownerId = message.getSender().getId();
        if (added && !ownerId.equals(user.getId())) {
            events.publishEvent(new ReactionAdded(ReactionAdded.MESSAGE, user.getId(), user.getDisplayName(), ownerId,
                    wanted, messageId, null));
        }
        return change;
    }
}
