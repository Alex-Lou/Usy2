package com.memocat.game;

import com.memocat.domain.SnakeBest;
import com.memocat.domain.User;
import com.memocat.repository.SnakeBestRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.CommonError;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ResourceNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;

/** 🐍 Our bests at Snake: mine and the other one's, side by side on the Jeux page. */
@Service
public class SnakeService {

    /** Far above any real game (a 20×20 board): anything more is not a score. */
    static final int MAX = 100_000;

    public record Bests(int mine, Integer theirs, String theirName) {
    }

    private final SnakeBestRepository bests;
    private final UserRepository users;

    public SnakeService(SnakeBestRepository bests, UserRepository users) {
        this.bests = bests;
        this.users = users;
    }

    @Transactional(readOnly = true)
    public Bests bests(String username) {
        User me = user(username);
        Optional<User> other = partner(me);
        Integer theirs = other.flatMap(u -> bests.findById(u.getId())).map(SnakeBest::getBest).orElse(null);
        int mine = bests.findById(me.getId()).map(SnakeBest::getBest).orElse(0);
        return new Bests(mine, theirs, other.map(User::getDisplayName).orElse(null));
    }

    /** A game ended with that score: kept if it is my best. */
    @Transactional
    public Bests record(String username, int score) {
        if (score < 0 || score > MAX) throw new ContentValidationException(CommonError.INVALID_FIELD, "score");
        User me = user(username);
        SnakeBest mine = bests.findById(me.getId()).orElseGet(() -> new SnakeBest(me.getId()));
        if (mine.raise(score)) bests.save(mine);
        return bests(username);
    }

    private Optional<User> partner(User me) {
        return users.findAll().stream().filter(u -> !u.getId().equals(me.getId())).findFirst();
    }

    private User user(String username) {
        return users.findByUsername(username).orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
    }
}
