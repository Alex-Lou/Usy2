package com.memocat.chat;

import com.memocat.domain.User;
import com.memocat.repository.UserRepository;
import com.memocat.web.CommonError;
import com.memocat.web.ResourceNotFoundException;
import org.springframework.stereotype.Component;

/**
 * MemoChat's tools for the guardian alone (account n°1, Ilya): the sourdine, the sandbox. For any
 * other account they do not exist: asking for one answers « not found », nothing is read or changed.
 */
@Component
public class GuardianOnly {

    private final UserRepository users;

    public GuardianOnly(UserRepository users) {
        this.users = users;
    }

    /** The guardian, when it is him asking; « not found » for anyone else. */
    public User require(String username) {
        User first = users.findFirstByOrderByIdAsc().orElseThrow(() -> new ResourceNotFoundException(CommonError.NOT_FOUND));
        if (username == null || !username.equals(first.getUsername())) {
            throw new ResourceNotFoundException(CommonError.NOT_FOUND);
        }
        return first;
    }
}
