package com.memocat.chat;

import com.memocat.domain.ChatQuiet;
import com.memocat.domain.User;
import com.memocat.repository.ChatQuietRepository;
import com.memocat.web.CommonError;
import com.memocat.web.ContentValidationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

/**
 * 🔕 MemoChat's sourdine, for the guardian alone (account n°1): off unless he turns it on, kept
 * here for all his devices. On, the conversation stops notifying him (push/PushNotifier); calls
 * still ring. For any other account it does not exist: reading or changing it answers « not found ».
 */
@Service
public class ChatQuietService {

    private final ChatQuietRepository quiet;
    private final GuardianOnly guardian;

    public ChatQuietService(ChatQuietRepository quiet, GuardianOnly guardian) {
        this.quiet = quiet;
        this.guardian = guardian;
    }

    public record QuietDto(boolean muted) {
    }

    /** Whether the conversation must stay silent for this person. */
    @Transactional(readOnly = true)
    public boolean isMuted(Long userId) {
        return userId != null && quiet.existsById(userId);
    }

    @Transactional(readOnly = true)
    public QuietDto get(String username) {
        return new QuietDto(quiet.existsById(guardian.require(username).getId()));
    }

    @Transactional
    public QuietDto set(String username, Boolean muted) {
        User me = guardian.require(username);
        if (muted == null) {
            throw new ContentValidationException(CommonError.FIELD_REQUIRED, "muted");
        }
        if (!muted) {
            quiet.deleteById(me.getId());
        } else if (!quiet.existsById(me.getId())) {
            quiet.save(new ChatQuiet(me.getId(), Instant.now()));
        }
        return new QuietDto(muted);
    }
}
