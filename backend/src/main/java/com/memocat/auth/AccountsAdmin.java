package com.memocat.auth;

import com.memocat.chat.GuardianOnly;
import com.memocat.domain.User;
import com.memocat.repository.UserRepository;
import com.memocat.security.TokenGate;
import com.memocat.web.ConflictException;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ResourceNotFoundException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Instant;
import java.util.List;

/**
 * Réglages › Comptes, for account n°1 alone (anyone else: « not found », see GuardianOnly): the
 * other accounts, each blocked or not. Blocking ends every connection of the account at once
 * (its devices, its live connection, its notifications: as « Zone rouge ») and refuses any new
 * one, in MemoCat and MemoChat alike (TokenGate, AuthService). Unblocking opens it again, at its
 * next login; never once blocked for good. Nothing of the account's data is changed or deleted.
 */
@Service
public class AccountsAdmin {

    private static final Logger log = LoggerFactory.getLogger(AccountsAdmin.class);

    /** One account as the list shows it ({@code blockedAt} null: open). */
    public record AccountView(long id, String username, String displayName, Instant blockedAt, boolean blockedForGood) {
        static AccountView of(User user) {
            return new AccountView(user.getId(), user.getUsername(), user.getDisplayName(), user.getBlockedAt(),
                    user.isBlockedForGood());
        }
    }

    private final GuardianOnly guardianOnly;
    private final UserRepository users;
    private final TokenGate tokenGate;
    private final AuthService auth;
    private final Clock clock;

    @Autowired
    public AccountsAdmin(GuardianOnly guardianOnly, UserRepository users, TokenGate tokenGate, AuthService auth) {
        this(guardianOnly, users, tokenGate, auth, Clock.systemUTC());
    }

    AccountsAdmin(GuardianOnly guardianOnly, UserRepository users, TokenGate tokenGate, AuthService auth, Clock clock) {
        this.guardianOnly = guardianOnly;
        this.users = users;
        this.tokenGate = tokenGate;
        this.auth = auth;
        this.clock = clock;
    }

    /** Every account but mine, oldest first. */
    public List<AccountView> list(String me) {
        User guardian = guardianOnly.require(me);
        return users.findAll(Sort.by("id")).stream()
                .filter(u -> !u.getId().equals(guardian.getId()))
                .map(AccountView::of)
                .toList();
    }

    /**
     * Blocks it (for good: never undone from the app), then ends all its connections. Blocked
     * first, so a device reconnecting at once is refused. Again on a blocked one: it stays so.
     */
    public List<AccountView> block(String me, long id, boolean forGood) {
        User target = other(me, id);
        target.block(clock.instant(), forGood);
        users.save(target);
        tokenGate.setBlocked(target.getUsername(), true);
        auth.logoutEverywhere(target.getUsername());
        log.info("Account {} blocked{}", id, forGood ? " for good" : "");
        return list(me);
    }

    /** Open again (its devices log in again with its password); refused once blocked for good. */
    public List<AccountView> unblock(String me, long id) {
        User target = other(me, id);
        if (target.isBlockedForGood()) {
            throw new ConflictException(AuthError.ACCOUNT_BLOCKED_FOR_GOOD);
        }
        target.unblock();
        users.save(target);
        tokenGate.setBlocked(target.getUsername(), false);
        log.info("Account {} unblocked", id);
        return list(me);
    }

    /** Another account than mine (me: account n°1, checked). */
    private User other(String me, long id) {
        User guardian = guardianOnly.require(me);
        if (guardian.getId() == id) {
            throw new ContentValidationException(AuthError.OWN_ACCOUNT);
        }
        return users.findById(id).orElseThrow(() -> new ResourceNotFoundException(AuthError.ACCOUNT_NOT_FOUND));
    }
}
