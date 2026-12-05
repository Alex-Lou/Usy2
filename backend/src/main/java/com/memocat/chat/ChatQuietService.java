package com.memocat.chat;

import com.memocat.domain.ChatQuiet;
import com.memocat.domain.User;
import com.memocat.repository.ChatQuietRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ResourceNotFoundException;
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
    private final UserRepository users;

    public ChatQuietService(ChatQuietRepository quiet, UserRepository users) {
        this.quiet = quiet;
        this.users = users;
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
        return new QuietDto(quiet.existsById(guardian(username).getId()));
    }

    @Transactional
    public QuietDto set(String username, Boolean muted) {
        User me = guardian(username);
        if (muted == null) {
            throw new ContentValidationException("muted est requis");
        }
        if (!muted) {
            quiet.deleteById(me.getId());
        } else if (!quiet.existsById(me.getId())) {
            quiet.save(new ChatQuiet(me.getId(), Instant.now()));
        }
        return new QuietDto(muted);
    }

    /** The guardian (account n°1), the only one this exists for. */
    private User guardian(String username) {
        User first = users.findFirstByOrderByIdAsc().orElseThrow(() -> new ResourceNotFoundException("Not found"));
        if (username == null || !username.equals(first.getUsername())) {
            throw new ResourceNotFoundException("Not found");
        }
        return first;
    }
}
