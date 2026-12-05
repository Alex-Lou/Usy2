package com.memocat.chat;

import com.memocat.domain.Asset;
import com.memocat.domain.Message;
import com.memocat.domain.MessageExtraAttachment;
import com.memocat.repository.AssetRepository;
import com.memocat.repository.MessageExtraAttachmentRepository;
import com.memocat.repository.MessageReactionRepository;
import com.memocat.repository.MessageRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * 🗑️ A deleted message whose time to take it back is over ({@link MessageService#UNDO}): its words,
 * its files (erased unless something else uses them, see ChatMediaQueries) and its reactions go
 * for good; only « Message supprimé » stays in its place. Checked every few seconds, so a restart
 * in between changes nothing.
 */
@Component
public class MessageWiper {

    private static final Logger log = LoggerFactory.getLogger(MessageWiper.class);

    private final MessageRepository messages;
    private final MessageExtraAttachmentRepository extras;
    private final MessageReactionRepository reactions;
    private final AssetRepository assets;
    private final ChatMediaQueries media;
    private final Clock clock;

    @Autowired
    public MessageWiper(MessageRepository messages, MessageExtraAttachmentRepository extras, MessageReactionRepository reactions,
                        AssetRepository assets, ChatMediaQueries media) {
        this(messages, extras, reactions, assets, media, Clock.systemUTC());
    }

    MessageWiper(MessageRepository messages, MessageExtraAttachmentRepository extras, MessageReactionRepository reactions,
                 AssetRepository assets, ChatMediaQueries media, Clock clock) {
        this.messages = messages;
        this.extras = extras;
        this.reactions = reactions;
        this.assets = assets;
        this.media = media;
        this.clock = clock;
    }

    @Scheduled(fixedDelay = 5_000, initialDelay = 20_000)
    @Transactional
    public void wipeDue() {
        Instant over = clock.instant().minus(MessageService.UNDO);
        List<Message> due = messages.findByDeletedAtBeforeAndWipedFalse(over);
        if (due.isEmpty()) {
            return;
        }
        List<Long> ids = due.stream().map(Message::getId).toList();
        Set<Long> files = new LinkedHashSet<>();
        for (Message m : due) {
            if (m.getAttachment() != null) {
                files.add(m.getAttachment().getId());
            }
            m.wipe();
        }
        List<MessageExtraAttachment> withThem = extras.findByMessageIdInOrderByMessageIdAscPositionAsc(ids);
        withThem.stream().map(MessageExtraAttachment::getAsset).map(Asset::getId).forEach(files::add);
        extras.deleteAll(withThem);
        reactions.deleteAll(reactions.findByMessageIdInOrderByCreatedAtAsc(ids));
        messages.flush(); // the check below reads the database
        int erased = 0;
        for (Long id : files) {
            if (!media.usedAnywhere(id)) {
                assets.deleteById(id); // its bytes go with it (on delete cascade)
                erased++;
            }
        }
        log.info("wiped {} deleted message(s), {} file(s) erased", due.size(), erased);
    }
}
